import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("R-MENU-1 initials", () => {
  it.each([
    ["Ada Admin", "AA"],
    ["  gal   ben chouli ", "GC"],
    ["Cher", "C"],
    ["Élodie Özgür", "ÉÖ"],
    ["ada.king@example.com", "AK"],
    ["cat@example.com", "C"],
    ["", "?"],
  ])("of %j are %s", (name, letters) => {
    expect(initials(name)).toBe(letters);
  });
});
