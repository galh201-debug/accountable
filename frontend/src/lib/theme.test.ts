import { afterEach, beforeEach, vi, describe, expect, it } from "vitest";
import { stubDeviceTheme } from "../test/device";
import { stubLocalStorage } from "../test/storage";
import { THEME_KEY, chooseTheme, readTheme, startTheme } from "./theme";

const pageTheme = () => document.documentElement.dataset.theme;

beforeEach(stubLocalStorage);
afterEach(() => {
  vi.unstubAllGlobals();
  delete document.documentElement.dataset.theme;
});

describe("R-DARK-2 the saved theme", () => {
  it("is light when nothing is stored, even on a dark device", () => {
    stubDeviceTheme("dark");
    expect(readTheme()).toBe("light");
    startTheme();
    expect(pageTheme()).toBe("light");
  });

  it("ignores a stored value that is not a theme", () => {
    localStorage.setItem(THEME_KEY, "purple");
    expect(readTheme()).toBe("light");
  });

  it("starting up applies the stored choice to the page", () => {
    localStorage.setItem(THEME_KEY, "dark");
    startTheme();
    expect(pageTheme()).toBe("dark");
  });

  it("system follows the device, also when it changes while the app is open", () => {
    const device = stubDeviceTheme("dark");
    localStorage.setItem(THEME_KEY, "system");
    startTheme();
    expect(pageTheme()).toBe("dark");
    device.set("light");
    expect(pageTheme()).toBe("light");
    device.set("dark");
    expect(pageTheme()).toBe("dark");
  });

  it("a fixed choice does not follow the device", () => {
    const device = stubDeviceTheme("light");
    startTheme();
    chooseTheme("light");
    device.set("dark");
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

  it("still applies when storage is blocked", () => {
    vi.stubGlobal("localStorage", {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    chooseTheme("dark");
    expect(pageTheme()).toBe("dark");
    expect(readTheme()).toBe("light");
  });
});
