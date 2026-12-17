export class ApiError extends Error {
  status: number;
  fields: Record<string, string>;
  constructor(status: number, message: string, fields: Record<string, string> = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
  }
}

interface ApiAuth {
  /** The signed-in user's token, or null when nobody is signed in. */
  token: () => Promise<string | null>;
  /** Called when the server says the token is no good. */
  rejected: () => Promise<void>;
}

let auth: ApiAuth = { token: async () => null, rejected: async () => {} };

export function setApiAuth(next: ApiAuth) {
  auth = next;
}

/** The headers every API call sends, for code that can't use `api`, such as a streamed reply. */
export async function requestHeaders(hasBody: boolean) {
  const token = await auth.token();
  const headers: Record<string, string> = {};
  if (hasBody) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

/** The server said the token is no good: sign out here. */
export async function sessionRejected() {
  await auth.rejected();
}

export async function api<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const headers = await requestHeaders(body !== undefined);
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, "Can't reach the server. Check that Accountable is running, then try again.");
  }
  if (response.status === 401) await sessionRejected();
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  let payload: { detail?: string; fields?: Record<string, string> } | null = null;
  try {
    payload = text ? JSON.parse(text) : null;
  } catch {
    payload = null;
  }
  if (!response.ok) {
    throw new ApiError(response.status, payload?.detail ?? "Something went wrong. Try again.", payload?.fields ?? {});
  }
  return payload as T;
}
