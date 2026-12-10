/**
 * A stand-in for the Supabase library. A test file uses it with:
 * vi.mock("@supabase/supabase-js", () => import("./test/supabase"));
 */
export const PASSWORD = "right-password";
export const TOKEN = "test-token";

type Session = { access_token: string; user: { id: string; email: string } } | null;
type Listener = (event: string, session: Session) => void;

const ADA: Session = { access_token: TOKEN, user: { id: "user-ada", email: "ada@example.com" } };

let session: Session = ADA;
let signInError: { status: number } | null = null;
const listeners = new Set<Listener>();

function change(next: Session) {
  session = next;
  listeners.forEach((listener) => listener(next ? "SIGNED_IN" : "SIGNED_OUT", next));
}

export function startSignedIn() {
  session = ADA;
  signInError = null;
}

export function startSignedOut() {
  startSignedIn();
  session = null;
}

export function failSignIn(status: number) {
  signInError = { status };
}

export const isSignedIn = () => session !== null;

const auth = {
  getSession: async () => ({ data: { session } }),
  onAuthStateChange(listener: Listener) {
    listeners.add(listener);
    queueMicrotask(() => listener("INITIAL_SESSION", session));
    return { data: { subscription: { unsubscribe: () => listeners.delete(listener) } } };
  },
  async signInWithPassword({ password }: { email: string; password: string }) {
    if (signInError) return { error: signInError };
    if (password !== PASSWORD) return { error: { status: 400 } };
    change(ADA);
    return { error: null };
  },
  async signOut() {
    change(null);
    return { error: null };
  },
};

export const createClient = () => ({ auth });

/** The server's answers that signing in needs, for mockFetch. */
export const signInRoutes = {
  "GET /config": () => ({ supabase_url: "http://supabase.test", supabase_publishable_key: "publishable" }),
  "GET /me": () => ({ name: "Ada Admin", email: "ada@example.com" }),
};
