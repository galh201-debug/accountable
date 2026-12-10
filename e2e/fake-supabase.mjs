// A small stand-in for Supabase's sign-in, for tests and `npm run dev:fake`. It only listens on this
// computer, its users are made up, and it signs tokens with a key created at each start.
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createServer } from "node:http";

const PORT = Number(process.env.FAKE_SUPABASE_PORT ?? "54329");
const HOUR = 3600;

const USERS = [
  { id: "11111111-1111-4111-8111-111111111111", email: "ada@example.com", full_name: "Ada Admin" },
  { id: "22222222-2222-4222-8222-222222222222", email: "ben@example.com", full_name: "Ben Builder" },
  { id: "33333333-3333-4333-8333-333333333333", email: "cat@example.com", full_name: "" },
];
// Made up, for this stand-in only. The same for every user.
const PASSWORD = "made-up-password";

const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "P-256" });
const KEY_ID = randomUUID();
const JWKS = { keys: [{ ...publicKey.export({ format: "jwk" }), kid: KEY_ID, alg: "ES256", use: "sig" }] };

/** Refresh tokens handed out and not yet signed out. */
const sessions = new Map();

const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");

function accessToken(user, expiresAt) {
  const header = { alg: "ES256", typ: "JWT", kid: KEY_ID };
  const claims = {
    sub: user.id,
    email: user.email,
    aud: "authenticated",
    role: "authenticated",
    exp: expiresAt,
    user_metadata: user.full_name ? { full_name: user.full_name } : {},
  };
  const body = `${encode(header)}.${encode(claims)}`;
  const signature = sign("sha256", Buffer.from(body), { key: privateKey, dsaEncoding: "ieee-p1363" });
  return `${body}.${signature.toString("base64url")}`;
}

function session(user) {
  const refresh_token = randomUUID();
  sessions.set(refresh_token, user);
  const expires_at = Math.floor(Date.now() / 1000) + HOUR;
  return {
    access_token: accessToken(user, expires_at),
    refresh_token,
    token_type: "bearer",
    expires_in: HOUR,
    expires_at,
    user: { id: user.id, email: user.email, aud: "authenticated", user_metadata: { full_name: user.full_name } },
  };
}

function signIn(grant, body) {
  if (grant === "refresh_token") return sessions.get(body.refresh_token);
  return USERS.find((user) => user.email === body.email && body.password === PASSWORD);
}

function answer(url, body) {
  if (url.pathname === "/auth/v1/.well-known/jwks.json") return [200, JWKS];
  if (url.pathname === "/auth/v1/logout") return [204, null];
  if (url.pathname === "/auth/v1/token") {
    const user = signIn(url.searchParams.get("grant_type"), body);
    if (user) return [200, session(user)];
    return [400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" }];
  }
  return [404, { msg: "Not found" }];
}

async function readBody(request) {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
}

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "*",
};

createServer(async (request, response) => {
  if (request.method === "OPTIONS") return response.writeHead(204, CORS).end();
  const [status, payload] = answer(new URL(request.url, "http://localhost"), await readBody(request));
  response.writeHead(status, { ...CORS, "Content-Type": "application/json" });
  response.end(payload ? JSON.stringify(payload) : undefined);
}).listen(PORT, "127.0.0.1", () => console.log(`Stand-in Supabase on http://127.0.0.1:${PORT}`));
