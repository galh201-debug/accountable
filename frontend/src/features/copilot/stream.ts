import { requestHeaders, sessionRejected } from "../../api/client";
import type { CopilotEvent } from "../../api/types";

export const SESSION_ENDED = "Your session has ended. Sign in again.";
const UNREACHABLE = "Can't reach the server. Check that Accountable is running, then try again.";
const BROKEN = "The Copilot couldn't answer. Try again.";

type Problem = Extract<CopilotEvent, { type: "problem" }>;

const problem = (kind: string, message: string): Problem => ({ type: "problem", kind, message });

/**
 * Send a message (path "") or a confirmed card ("/confirm") and call `onEvent` for each event of the reply.
 * Every failure arrives as a problem event, so the caller has one path for them. Stop aborts through `signal`.
 */
export async function streamCopilot(
  path: "" | "/confirm",
  body: unknown,
  onEvent: (event: CopilotEvent) => void,
  signal: AbortSignal,
): Promise<void> {
  let response: Response;
  try {
    response = await fetch(`/api/copilot${path}`, {
      method: "POST",
      headers: await requestHeaders(true),
      body: JSON.stringify(body),
      signal,
    });
  } catch {
    if (!signal.aborted) onEvent(problem("unreachable_server", UNREACHABLE));
    return;
  }
  if (response.status === 401) {
    onEvent(problem("session_ended", SESSION_ENDED));
    await sessionRejected();
    return;
  }
  if (!response.ok || !response.body) {
    onEvent(problem("refused", await detail(response)));
    return;
  }
  await readLines(response.body, onEvent, signal);
}

async function detail(response: Response): Promise<string> {
  try {
    const payload = (await response.json()) as { detail?: string };
    return payload.detail ?? BROKEN;
  } catch {
    return BROKEN;
  }
}

/** Newline-delimited JSON. A reply cut off before its last event is a problem, unless Stop cut it. */
async function readLines(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: CopilotEvent) => void,
  signal: AbortSignal,
) {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let finished = false;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      for (const line of lines.filter(Boolean)) {
        const event = JSON.parse(line) as CopilotEvent;
        finished ||= event.type === "history" || event.type === "problem";
        onEvent(event);
      }
    }
  } catch {
    // A dropped connection or a broken line: told below, unless Stop caused it.
  }
  if (!finished && !signal.aborted) onEvent(problem("other", BROKEN));
}
