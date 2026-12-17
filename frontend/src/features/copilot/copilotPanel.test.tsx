import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { setApiAuth } from "../../api/client";
import { Shell } from "../../components/Shell";
import { answer, copilotServer, history, MOVE_CARD, ndjson, slowReply } from "../../test/copilot";
import { stubLocalStorage } from "../../test/storage";
import { renderApp } from "../../test/utils";
import { EXAMPLES, NO_KEY } from "./CopilotPanel";
import { formatAnswer } from "./formatAnswer";
import { SESSION_ENDED } from "./stream";

beforeEach(stubLocalStorage);
afterEach(() => {
  vi.unstubAllGlobals();
  setApiAuth({ token: async () => null, rejected: async () => {} });
});

describe("R-COP-16 formatAnswer", () => {
  const show = (text: string) => render(<div data-testid="answer">{formatAnswer(text)}</div>).getByTestId("answer");

  it("makes paragraphs, bulleted and numbered lists, and bold", () => {
    const answer = show(
      "Three deals close this month.\n\n- **Acme renewal**: $12,400 USD\n- Globex\n\n1. First\n2. Second",
    );
    expect(answer.querySelectorAll("p")).toHaveLength(1);
    expect(answer.querySelectorAll("ul li")).toHaveLength(2);
    expect(answer.querySelectorAll("ol li")).toHaveLength(2);
    expect(answer.querySelector("strong")).toHaveTextContent("Acme renewal");
    expect(answer.querySelector("ul li")).toHaveTextContent("Acme renewal: $12,400 USD");
  });

  it("keeps lines of one paragraph apart", () => {
    expect(show("One\nTwo").querySelector("p")?.innerHTML).toBe("One<br>Two");
  });

  it("shows HTML, links, images, headings and tables as typed", () => {
    const typed = [
      "<script>alert(1)</script>",
      '<img src="https://example.com/x.png">',
      "[a link](https://example.com)",
      "![an image](https://example.com/y.png)",
      "# A heading",
      "| a | b |",
      "<a href='https://example.com'>click</a>",
    ];
    const answer = show(typed.join("\n\n"));
    expect(answer.querySelectorAll("script, img, a, h1, table")).toHaveLength(0);
    for (const text of typed) expect(answer).toHaveTextContent(text, { normalizeWhitespace: false });
  });
});

function renderShell(route = "/") {
  renderApp(
    <Routes>
      <Route element={<Shell />}>
        <Route path="*" element={<p>The page</p>} />
      </Route>
    </Routes>,
    route,
  );
  return userEvent.setup();
}

const copilotButton = () => screen.getByRole("button", { name: "Copilot" });
const panel = () => screen.getByRole("complementary", { name: "Copilot" });
const box = () => screen.getByRole("textbox", { name: "Message the Copilot" });
const sendButton = () => screen.getByRole("button", { name: "Send" });

async function openPanel(route = "/") {
  const user = renderShell(route);
  await user.click(copilotButton());
  await screen.findByText(/go to openrouter\/free through OpenRouter/);
  return user;
}

describe("opening the panel", () => {
  it.each(["/", "/organizations", "/contacts", "/deals/3", "/pipeline"])(
    "R-COP-1 the button opens it beside the page on %s",
    async (route) => {
      copilotServer([]);
      await openPanel(route);
      expect(screen.getByText("The page")).toBeVisible();
      expect(copilotButton()).toHaveAttribute("aria-expanded", "true");
    },
  );

  it("R-COP-1 R-COP-22 opening puts focus in the box; Escape and Close put it back on the button", async () => {
    copilotServer([]);
    const user = await openPanel();
    expect(box()).toHaveFocus();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("complementary", { name: "Copilot" })).not.toBeInTheDocument();
    expect(copilotButton()).toHaveFocus();
    await user.click(copilotButton());
    await user.click(screen.getByRole("button", { name: "Close the Copilot" }));
    expect(copilotButton()).toHaveFocus();
    await user.click(copilotButton());
    await user.click(copilotButton());
    expect(screen.queryByRole("complementary", { name: "Copilot" })).not.toBeInTheDocument();
  });

  it("R-COP-21 R-COP-2 shows the privacy note with the model and the examples; an example fills the box", async () => {
    copilotServer([], { ready: true, model: "some/model" });
    const user = renderShell();
    await user.click(copilotButton());
    expect(
      await screen.findByText(
        "Questions, the records the Copilot reads to answer them, and your name, go to some/model through OpenRouter. It can get things wrong, so check anything important on its page.",
      ),
    ).toBeVisible();
    for (const example of EXAMPLES) expect(screen.getByRole("button", { name: example })).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Which deals close this month?" }));
    expect(box()).toHaveValue("Which deals close this month?");
    expect(box()).toHaveFocus();
  });

  it("R-COP-19 without a key the box and Send are off and say why", async () => {
    copilotServer([], { ready: false, model: "openrouter/free" });
    const user = renderShell();
    await user.click(copilotButton());
    expect(await screen.findByText(NO_KEY)).toBeVisible();
    expect(box()).toBeDisabled();
    expect(sendButton()).toBeDisabled();
    expect(screen.queryByRole("button", { name: EXAMPLES[0] })).not.toBeInTheDocument();
  });
});

describe("sending", () => {
  it("R-COP-2 Send is off while the box is empty; Enter sends and Shift+Enter starts a new line", async () => {
    const { posts } = copilotServer([() => ndjson(answer("Hello"))]);
    const user = await openPanel();
    expect(sendButton()).toBeDisabled();
    await user.type(box(), "   ");
    expect(sendButton()).toBeDisabled();
    await user.clear(box());
    await user.type(box(), "First line{Shift>}{Enter}{/Shift}second line");
    expect(box()).toHaveValue("First line\nsecond line");
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Hello")).toBeVisible();
    expect(posts[0].body.message).toBe("First line\nsecond line");
    expect(box()).toHaveValue("");
    expect(box()).toHaveAttribute("maxLength", "2000");
  });

  it("R-COP-2 a message typed before the panel has loaded still goes", async () => {
    let loaded: () => void = () => {};
    const status = new Promise<void>((resolve) => (loaded = resolve));
    const { posts, fetchMock } = copilotServer([() => ndjson(answer("Quick answer"))]);
    const post = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation(async (url, init) => {
      if ((init?.method ?? "GET") === "GET") await status;
      return post(url as string, init);
    });
    const user = renderShell();
    await user.click(copilotButton());
    await user.type(box(), "Fast typist{Enter}");
    expect(await screen.findByText("Quick answer")).toBeVisible();
    expect(posts[0].body.message).toBe("Fast typist");
    loaded();
  });

  it("R-COP-9 a step shows a spinner, then a check or the reason", async () => {
    let finish: () => void = () => {};
    copilotServer([
      () =>
        new Response(
          new ReadableStream({
            start(controller) {
              const send = (event: object) =>
                controller.enqueue(new TextEncoder().encode(JSON.stringify(event) + "\n"));
              send({ type: "step", id: "s1", words: "Reading the pipeline" });
              send({ type: "step", id: "s2", words: "Reading a deal" });
              finish = () => {
                send({ type: "step_done", id: "s1", words: "" });
                send({ type: "step_failed", id: "s2", reason: "Deal not found" });
                send({ type: "answer", text: "Here it is." });
                send(history("q", "Here it is."));
                controller.close();
              };
            },
          }),
        ),
    ]);
    const user = await openPanel();
    await user.type(box(), "What's in the pipeline?{Enter}");
    const step = (await screen.findByText("Reading the pipeline")).closest(".copilot-step")!;
    expect(step).toHaveClass("is-running");
    finish();
    await screen.findByText("Here it is.");
    expect(step).toHaveClass("is-done");
    expect(step).toHaveTextContent("Reading the pipeline (done)");
    expect(screen.getByText("Reading a deal").closest(".copilot-step")).toHaveTextContent(
      "Reading a deal: Deal not found",
    );
  });

  it("R-COP-24 while it works Send is Stop, and Stop stops it", async () => {
    copilotServer([(_body, signal) => slowReply(signal, [{ type: "step", id: "s1", words: "Reading the deals" }])]);
    const user = await openPanel();
    await user.type(box(), "Slow one{Enter}");
    await screen.findByText("Reading the deals");
    expect(screen.queryByRole("button", { name: "Send" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Stop" }));
    expect(await screen.findByText("Stopped.")).toBeVisible();
    expect(sendButton()).toBeInTheDocument();
  });
});

describe("change cards", () => {
  const cardServer = (...more: Parameters<typeof copilotServer>[0]) =>
    copilotServer([() => ndjson([{ type: "card", card: MOVE_CARD }, history("Move Acme renewal to Won")]), ...more]);

  it("R-COP-10 R-COP-25 shows the title, the fields, what else happens, and Confirm", async () => {
    const { posts } = cardServer(() =>
      ndjson([{ type: "card_result", status: "done", message: "Done." }, ...answer("Moved Acme renewal to Won.")]),
    );
    const user = await openPanel();
    await user.type(box(), "Move Acme renewal to Won{Enter}");
    const card = await screen.findByRole("region", { name: "Move Acme renewal to Won?" });
    expect(card).toHaveTextContent("Stage: from Proposal to Won");
    expect(card).toHaveTextContent("Probability: from 40% to 100%");
    expect(card).toHaveTextContent("The close date becomes today");
    expect(within(card).getByText("40%")).toHaveClass("mono"); // figures in the mono font (spec 2.4)
    expect(within(card).getByText("100%")).toHaveClass("mono");
    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("Moved Acme renewal to Won.")).toBeVisible();
    expect(within(card).queryByRole("button", { name: "Confirm" })).not.toBeInTheDocument();
    expect(card).toHaveTextContent("Done.");
    expect(posts[1].path).toBe("/api/copilot/confirm");
  });

  it("R-COP-26 Cancel says nothing changed; sending while a card waits cancels it", async () => {
    cardServer(
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () => ndjson(answer("OK.")),
    );
    const user = await openPanel();
    await user.type(box(), "Move Acme renewal to Won{Enter}");
    const first = await screen.findByRole("region", { name: "Move Acme renewal to Won?" });
    await user.click(within(first).getByRole("button", { name: "Cancel" }));
    expect(first).toHaveTextContent("Cancelled. Nothing was changed.");
    await user.type(box(), "Move it{Enter}");
    await waitFor(() => expect(screen.getAllByRole("region", { name: "Move Acme renewal to Won?" })).toHaveLength(2));
    await user.type(box(), "Something else{Enter}");
    await screen.findByText("OK.");
    const second = screen.getAllByRole("region", { name: "Move Acme renewal to Won?" })[1];
    expect(second).toHaveTextContent("Cancelled. Nothing was changed.");
  });

  it("R-COP-12 a card that no longer matches says so", async () => {
    const changed = "The record changed after this card was shown, so nothing was changed.";
    cardServer(() => ndjson([{ type: "card_result", status: "changed", message: changed }, history("Move it")]));
    const user = await openPanel();
    await user.type(box(), "Move it{Enter}");
    const card = await screen.findByRole("region", { name: "Move Acme renewal to Won?" });
    await user.click(within(card).getByRole("button", { name: "Confirm" }));
    expect(await within(card).findByText(changed)).toBeVisible();
  });
});

describe("the conversation", () => {
  it("R-COP-3 stays when the panel is closed and opened, and New chat clears it", async () => {
    copilotServer([() => ndjson(answer("Kept answer"))]);
    const user = await openPanel();
    await user.type(box(), "Keep this{Enter}");
    await screen.findByText("Kept answer");
    await user.click(screen.getByRole("button", { name: "Close the Copilot" }));
    await user.click(copilotButton());
    expect(screen.getByText("Kept answer")).toBeVisible();
    await user.click(within(panel()).getByRole("button", { name: "New chat" }));
    expect(screen.queryByText("Kept answer")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: EXAMPLES[0] })).toBeVisible();
  });

  it("R-COP-20 a problem shows its words, and Try again sends the same message again", async () => {
    const { posts } = copilotServer([
      () =>
        ndjson([
          {
            type: "problem",
            kind: "day_limit",
            message:
              "The Copilot has used today's free requests on OpenRouter. Try again tomorrow, or add credits to the OpenRouter account.",
          },
          history("Hi"),
        ]),
      () => ndjson(answer("Back again.")),
    ]);
    const user = await openPanel();
    await user.type(box(), "Hi{Enter}");
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The Copilot has used today's free requests on OpenRouter.",
    );
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Back again.")).toBeVisible();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(posts.map((p) => p.body.message)).toEqual(["Hi", "Hi"]);
  });

  it("R-COP-20 no Try again after a confirmed change", async () => {
    copilotServer([
      () => ndjson([{ type: "card", card: MOVE_CARD }, history("Move it")]),
      () =>
        ndjson([
          { type: "card_result", status: "done", message: "Done." },
          { type: "problem", kind: "timeout", message: "The model took too long to answer. Try again." },
          history("Move it"),
        ]),
    ]);
    const user = await openPanel();
    await user.type(box(), "Move it{Enter}");
    await user.click(await screen.findByRole("button", { name: "Confirm" }));
    expect(await screen.findByText("The model took too long to answer. Try again.")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("R-COP-20 an ended session says so and signs out", async () => {
    const rejected = vi.fn(async () => {});
    setApiAuth({ token: async () => "old-token", rejected });
    copilotServer([() => new Response("{}", { status: 401 })]);
    const user = await openPanel();
    await user.type(box(), "Hi{Enter}");
    expect(await screen.findByText(SESSION_ENDED)).toBeVisible();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
    expect(rejected).toHaveBeenCalled();
  });
});
