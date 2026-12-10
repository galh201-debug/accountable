import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { api, setApiAuth } from "../api/client";
import { ErrorState, Loading } from "../components/States";
import { SessionContext } from "./session";
import { SignInScreen } from "./SignInScreen";
import { connectSupabase, type PublicConfig, type SupabaseAuth } from "./supabase";
import "./auth.css";

interface User {
  id: string;
  email: string;
}

// This device only: signing out here leaves the person's other devices signed in.
const signOutHere = (auth: SupabaseAuth) => async () => {
  await auth.signOut({ scope: "local" });
};

async function accessToken(auth: SupabaseAuth) {
  const { data } = await auth.getSession();
  return data.session?.access_token ?? null;
}

/** Ask the server where Supabase is, once, and connect to it. */
function useSupabase() {
  const [auth, setAuth] = useState<SupabaseAuth>();
  const [error, setError] = useState<unknown>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    async function connect() {
      const config = await api<PublicConfig>("GET", "/config");
      if (!current) return;
      const connected = connectSupabase(config);
      setApiAuth({ token: () => accessToken(connected), rejected: signOutHere(connected) });
      setAuth(connected);
    }
    connect().catch((reason) => current && setError(reason));
    return () => {
      current = false;
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setError(undefined);
    setAttempt((n) => n + 1);
  }, []);
  return { auth, error, retry };
}

/** The signed-in user: undefined while we look, null when nobody is. */
function useUser(auth: SupabaseAuth | undefined) {
  const client = useQueryClient();
  const [user, setUser] = useState<User | null>();
  const shownFor = useRef<string>(undefined);

  useEffect(() => {
    if (!auth) return;
    const { data } = auth.onAuthStateChange((_event, session) => {
      const id = session?.user.id;
      // Nothing loaded for one person may stay on screen for the next.
      if (shownFor.current && shownFor.current !== id) client.clear();
      shownFor.current = id;
      setUser(session ? { id: session.user.id, email: session.user.email ?? "" } : null);
    });
    return () => data.subscription.unsubscribe();
  }, [auth, client]);

  return user;
}

function SignedIn({ auth, user, children }: { auth: SupabaseAuth; user: User; children: ReactNode }) {
  const me = useQuery({ queryKey: ["me", user.id], queryFn: () => api<{ name: string; email: string }>("GET", "/me") });
  const session = {
    name: me.data?.name ?? user.email,
    email: me.data?.email ?? user.email,
    signOut: signOutHere(auth),
  };
  return <SessionContext.Provider value={session}>{children}</SessionContext.Provider>;
}

/** Shows the sign-in screen, at any address, to anyone signed out. */
export function AuthGate({ children }: { children: ReactNode }) {
  const { auth, error, retry } = useSupabase();
  const user = useUser(auth);

  if (error) {
    return (
      <div className="gate">
        <ErrorState error={error} retry={retry} />
      </div>
    );
  }
  if (!auth || user === undefined) {
    return (
      <div className="gate">
        <Loading />
      </div>
    );
  }
  if (!user) return <SignInScreen auth={auth} />;
  return (
    <SignedIn key={user.id} auth={auth} user={user}>
      {children}
    </SignedIn>
  );
}
