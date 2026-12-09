import { afterEach, beforeEach, vi, describe, expect, it } from "vitest";
import { stubLocalStorage } from "../test/storage";
import { THEME_KEY, chooseTheme, readTheme, startTheme } from "./theme";

const pageTheme = () => document.documentElement.dataset.theme;

beforeEach(stubLocalStorage);
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("R-DARK-2 the saved theme", () => {
  it("is light when nothing is stored", () => {
    expect(readTheme()).toBe("light");
  });

  it("ignores a stored value that is not light or dark", () => {
    localStorage.setItem(THEME_KEY, "purple");
    expect(readTheme()).toBe("light");
  });

  it("starting up applies the stored choice to the page", () => {
    localStorage.setItem(THEME_KEY, "dark");
    startTheme();
    expect(pageTheme()).toBe("dark");
  });

  it("starting up with nothing stored applies light", () => {
    startTheme();
    expect(pageTheme()).toBe("light");
  });
});

describe("R-DARK-1 choosing a theme", () => {
  it("dark is saved and set on the page, and light sets it back", () => {
    chooseTheme("dark");
    expect(pageTheme()).toBe("dark");
    expect(readTheme()).toBe("dark");

    chooseTheme("light");
    expect(pageTheme()).toBe("light");
    expect(readTheme()).toBe("light");
  });
});
