import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, vi, describe, expect, it } from "vitest";
import { stubLocalStorage } from "../test/storage";
import { THEME_KEY } from "../lib/theme";
import { Shell } from "./Shell";
import { ThemeToggle } from "./ThemeToggle";

beforeEach(stubLocalStorage);
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("R-DARK-1 the theme toggle", () => {
  it("has a name, shows its state, and changes it from the keyboard", async () => {
    const user = userEvent.setup();
    render(<ThemeToggle />);
    const toggle = screen.getByRole("button", { name: "Dark mode" });
    expect(toggle).toHaveAttribute("aria-pressed", "false");

    await user.tab();
    expect(toggle).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(document.documentElement.dataset.theme).toBe("dark");

    await user.keyboard(" ");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(document.documentElement.dataset.theme).toBe("light");
  });

  it("starts pressed when dark mode was saved", () => {
    localStorage.setItem(THEME_KEY, "dark");
    render(<ThemeToggle />);
    expect(screen.getByRole("button", { name: "Dark mode" })).toHaveAttribute("aria-pressed", "true");
  });

  it.each(["/", "/organizations", "/contacts", "/deals", "/pipeline", "/deals/7"])(
    "is in the app shell on %s",
    (route) => {
      render(
        <MemoryRouter initialEntries={[route]}>
          <Routes>
            <Route element={<Shell />}>
              <Route path="*" element={null} />
            </Route>
          </Routes>
        </MemoryRouter>,
      );
      expect(screen.getByRole("button", { name: "Dark mode" })).toBeInTheDocument();
    },
  );
});
