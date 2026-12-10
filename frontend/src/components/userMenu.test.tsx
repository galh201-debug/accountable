import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SessionContext } from "../auth/session";
import { THEME_KEY } from "../lib/theme";
import { stubLocalStorage } from "../test/storage";
import { renderApp } from "../test/utils";
import { Shell } from "./Shell";
import { UserMenu } from "./UserMenu";

beforeEach(stubLocalStorage);
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

const signOut = vi.fn(async () => {});

function renderMenu(name = "Ada Admin") {
  render(
    <SessionContext.Provider value={{ name, email: "ada@example.com", signOut }}>
      <UserMenu />
      <button type="button">After</button>
    </SessionContext.Provider>,
  );
  return { user: userEvent.setup(), account: screen.getByRole("button", { name: /^Your account/ }) };
}

const item = (name: string) => screen.getByRole(name === "Sign out" ? "menuitem" : "menuitemradio", { name });

describe("R-MENU-1 the initials", () => {
  it("come from the name", () => {
    expect(renderMenu().account).toHaveTextContent("AA");
  });

  it("come from the email when there is no name", () => {
    expect(renderMenu("ada@example.com").account).toHaveTextContent("A");
  });

  it.each(["/", "/organizations", "/contacts", "/deals", "/pipeline", "/deals/7"])("are on %s", (route) => {
    renderApp(
      <Routes>
        <Route element={<Shell />}>
          <Route path="*" element={null} />
        </Route>
      </Routes>,
      route,
    );
    expect(screen.getByRole("button", { name: /^Your account/ })).toBeInTheDocument();
  });
});

describe("R-MENU-2 the menu", () => {
  it("opens from the keyboard on the current theme, and shows who is signed in", async () => {
    const { user, account } = renderMenu();
    await user.tab();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toHaveTextContent("Ada Adminada@example.com");
    expect(account).toHaveAttribute("aria-expanded", "true");
    expect(item("Light")).toHaveFocus();
  });

  it("arrows, Home and End move between the items", async () => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.keyboard("{ArrowDown}");
    expect(item("Dark")).toHaveFocus();
    await user.keyboard("{End}");
    expect(item("Sign out")).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(item("Light")).toHaveFocus();
    await user.keyboard("{ArrowUp}{Home}");
    expect(item("Light")).toHaveFocus();
  });

  it("Escape closes it and returns to the initials", async () => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(account).toHaveFocus();
  });

  it("Tab closes it and moves on", async () => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.tab();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "After" })).toHaveFocus();
  });

  it("a click elsewhere or on the initials closes it", async () => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.click(screen.getByRole("button", { name: "After" }));
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await user.click(account);
    await user.click(account);
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});

describe("R-DARK-1 the theme choices", () => {
  it.each([
    ["Dark", "dark", "dark"],
    ["System", "system", "light"],
    ["Light", "light", "light"],
  ])("%s is applied and remembered", async (label, saved, shown) => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.click(item(label));
    expect(localStorage.getItem(THEME_KEY)).toBe(saved);
    expect(document.documentElement.dataset.theme).toBe(shown);
    await user.click(account);
    expect(item(label)).toBeChecked();
  });
});

describe("R-MENU-3 sign out", () => {
  it("signs out", async () => {
    const { user, account } = renderMenu();
    await user.click(account);
    await user.click(item("Sign out"));
    expect(signOut).toHaveBeenCalledOnce();
  });
});
