import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api } from "../api/client";
import { App, makeQueryClient } from "../App";
import { stubChartSize } from "../test/layout";
import { emptyDashboard } from "../test/records";
import { PASSWORD, TOKEN, failSignIn, isSignedIn, signInRoutes, startSignedIn, startSignedOut } from "../test/supabase";
import { boardOf, mockFetch } from "../test/utils";
import { AuthGate } from "./AuthGate";
import { useSession } from "./session";

vi.mock("@supabase/supabase-js", () => import("../test/supabase"));

const routes = {
  ...signInRoutes,
  "GET /dashboard": () => emptyDashboard(),
  "GET /organizations": () => [],
  "GET /contacts": () => [],
  "GET /deals": () => [],
  "GET /pipeline": () => boardOf([]),
};

beforeEach(() => {
  stubChartSize();
  startSignedIn();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  window.history.pushState({}, "", "/");
});

const signInButton = () => screen.findByRole("button", { name: "Sign in" });

/** Fill the boxes in one go: typing key by key is slow and proves nothing here. */
async function submit(password: string) {
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: "ada@example.com" } });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: password } });
  await userEvent.setup().click(screen.getByRole("button", { name: "Sign in" }));
}

describe("R-AUTH-7 signed out", () => {
  it.each(["/", "/organizations", "/contacts/1", "/deals", "/pipeline", "/nowhere"])(
    "%s shows only the sign-in screen",
    async (address) => {
      startSignedOut();
      const { calls } = mockFetch(routes);
      window.history.pushState({}, "", address);
      render(<App />);
      expect(await signInButton()).toBeInTheDocument();
      expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
      expect(calls.map((c) => c.path)).toEqual(["/config"]);
    },
  );

  async function signInWith(password: string) {
    startSignedOut();
    mockFetch(routes);
    render(<App />);
    await signInButton();
    await submit(password);
  }

  it("a wrong password says so", async () => {
    await signInWith("wrong");
    expect(await screen.findByRole("alert")).toHaveTextContent("don't match");
  });

  it("the right password opens the app", async () => {
    await signInWith(PASSWORD);
    expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
  });

  it("says to wait after too many tries", async () => {
    startSignedOut();
    failSignIn(429);
    mockFetch(routes);
    render(<App />);
    await signInButton();
    await submit(PASSWORD);
    expect(await screen.findByRole("alert")).toHaveTextContent("Wait a minute");
  });

  it("says when Supabase can't be reached", async () => {
    startSignedOut();
    failSignIn(0);
    mockFetch(routes);
    render(<App />);
    await signInButton();
    await submit(PASSWORD);
    expect(await screen.findByRole("alert")).toHaveTextContent("internet connection");
  });
});

describe("R-AUTH-8 signed in", () => {
  it("every request carries the token", async () => {
    const { fn } = mockFetch(routes);
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: "Dashboard" });
    const dashboard = fn.mock.calls.find(([url]) => url === "/api/dashboard");
    expect(dashboard?.[1]?.headers).toEqual({ Authorization: `Bearer ${TOKEN}` });
  });

  it("goes back to sign-in when the server refuses the token", async () => {
    mockFetch({ ...routes, "GET /dashboard": () => new Response("{}", { status: 401 }) });
    render(<App />);
    expect(await signInButton()).toBeInTheDocument();
    expect(isSignedIn()).toBe(false);
  });

  it("signing out clears everything that was loaded", async () => {
    mockFetch({ ...routes, "GET /organizations": () => ["Secret Ltd"] });
    function Probe() {
      const { name, signOut } = useSession();
      const list = useQuery({ queryKey: ["organizations"], queryFn: () => api<string[]>("GET", "/organizations") });
      return (
        <button type="button" onClick={() => void signOut()}>
          Sign out {name} {list.data}
        </button>
      );
    }
    const client = makeQueryClient();
    render(
      <QueryClientProvider client={client}>
        <AuthGate>
          <Probe />
        </AuthGate>
      </QueryClientProvider>,
    );
    await userEvent.setup().click(await screen.findByRole("button", { name: "Sign out Ada Admin Secret Ltd" }));
    expect(await signInButton()).toBeInTheDocument();
    expect(client.getQueryCache().getAll()).toEqual([]);
  });

  it("offers to try again when the sign-in settings can't be read", async () => {
    let up = false;
    mockFetch({
      ...routes,
      "GET /config": () => (up ? signInRoutes["GET /config"]() : new Response("{}", { status: 500 })),
    });
    render(<App />);
    const again = await screen.findByRole("button", { name: /try again/i });
    up = true;
    await userEvent.setup().click(again);
    expect(await screen.findByRole("heading", { level: 1, name: "Dashboard" })).toBeInTheDocument();
  });
});
