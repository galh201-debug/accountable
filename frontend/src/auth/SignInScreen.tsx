import { useState, type FormEvent } from "react";
import type { SupabaseAuth } from "./supabase";

const WRONG_DETAILS = "That email and password don't match. Check them and try again.";
const TOO_MANY = "Too many tries. Wait a minute, then try again.";
const UNREACHABLE = "Can't sign in right now. Check your internet connection and try again.";
const MESSAGES: Record<number, string> = { 400: WRONG_DETAILS, 429: TOO_MANY };

export function SignInScreen({ auth }: { auth: SupabaseAuth }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setSending(true);
    setMessage("");
    const { error } = await auth.signInWithPassword({
      email: String(fields.get("email")),
      password: String(fields.get("password")),
    });
    // When it works, this screen is replaced by the app.
    if (error) {
      setMessage(MESSAGES[error.status ?? 0] ?? UNREACHABLE);
      setSending(false);
    }
  }

  return (
    <main className="gate">
      <div className="panel sign-in">
        <h1>Accountable</h1>
        <p className="mut">Sign in to your team's records.</p>
        <form onSubmit={signIn}>
          {message && (
            <div className="form-error" role="alert">
              {message}
            </div>
          )}
          <div className="field">
            <label htmlFor="sign-in-email">Email</label>
            <input id="sign-in-email" name="email" type="email" autoComplete="username" required />
          </div>
          <div className="field">
            <label htmlFor="sign-in-password">Password</label>
            <input id="sign-in-password" name="password" type="password" autoComplete="current-password" required />
          </div>
          <button type="submit" className="btn btn-primary" disabled={sending}>
            Sign in
          </button>
        </form>
      </div>
    </main>
  );
}
