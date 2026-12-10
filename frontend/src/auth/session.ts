import { createContext, useContext } from "react";

export interface Session {
  name: string;
  email: string;
  signOut: () => Promise<void>;
}

export const SessionContext = createContext<Session>({ name: "", email: "", signOut: async () => {} });

/** Who is signed in, and how to sign out. */
export const useSession = () => useContext(SessionContext);
