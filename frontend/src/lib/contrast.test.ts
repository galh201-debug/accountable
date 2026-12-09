import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// Reads the color tokens straight from base.css, so the test and the app can't disagree.

type Tokens = Record<string, string>;
type Rgb = [number, number, number];

const css = readFileSync(resolve(process.cwd(), "src/styles/base.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function tokensOf(selector: string): Tokens {
  const start = css.indexOf(selector + " {");
  const body = css.slice(start + selector.length + 2, css.indexOf("}", start));
  return Object.fromEntries([...body.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
}

const light = tokensOf(":root");
const dark = { ...light, ...tokensOf(':root[data-theme="dark"]') };
const darkOnly = tokensOf(':root[data-theme="dark"]');

function parse(value: string): { rgb: Rgb; alpha: number } {
  const hex = value.match(/^#([0-9a-f]{6})$/i);
  if (hex) {
    const n = parseInt(hex[1], 16);
    return { rgb: [n >> 16, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const rgba = value.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  if (!rgba) throw new Error(`Not a plain color: ${value}`);
  return { rgb: [+rgba[1], +rgba[2], +rgba[3]], alpha: +rgba[4] };
}

/** The color you see when `value` is painted over `under`. */
function over(value: string, under: string): Rgb {
  const top = parse(value);
  const bottom = parse(under).rgb;
  return top.rgb.map((c, i) => c * top.alpha + bottom[i] * (1 - top.alpha)) as Rgb;
}

function luminance([r, g, b]: Rgb) {
  const [lr, lg, lb] = [r, g, b].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function ratio(a: Rgb, b: Rgb) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

type Pair = [text: string, background: string, under?: string];

/** Text on a background token. A translucent background is mixed over `under`, the surface it sits on. */
const TEXT_PAIRS: Pair[] = [
  ...["--page", "--panel", "--raised"].flatMap((surface): Pair[] =>
    ["--ink", "--muted", "--sea-green-ink", "--marigold-ink", "--coral-ink", "--cerulean-ink", "--raspberry-ink"].map(
      (text): Pair => [text, surface],
    ),
  ),
  ["--on-inverse", "--inverse"],
  ["--sea-mist", "--inverse"],
  ["--sea-mist", "--rail-hover", "--inverse"],
  ["--on-strong", "--danger"],
  ["--on-strong", "--danger-hover"],
  ["--on-strong", "--info"],
  ["--midnight", "--sea-green"],
  ["--midnight", "--primary-hover"],
  ["--ink", "--quiet-hover"],
  ["--ink", "--field-focus"],
  ["--ink", "--wash-green", "--panel"],
  ["--ink", "--faint", "--panel"],
  ["--muted", "--faint", "--page"],
  ["--muted", "--faint", "--panel"],
  ["--sea-green-ink", "--wash-green-tag", "--panel"],
  ["--sea-green-ink", "--wash-green", "--panel"],
  ["--marigold-ink", "--wash-marigold", "--panel"],
  ["--cerulean-ink", "--wash-cerulean", "--panel"],
  ["--coral-ink", "--wash-coral", "--panel"],
  ["--raspberry-ink", "--wash-danger-tag", "--panel"],
  ["--raspberry-ink", "--wash-danger-message", "--raised"],
  ["--raspberry-ink", "--wash-danger-message", "--panel"],
  ["--raspberry-ink", "--wash-danger-row", "--panel"],
  ["--muted", "--wash-danger-row", "--panel"],
  ["--raspberry-ink", "--wash-danger-hover", "--page"],
  ...["new", "qualified", "proposal", "negotiation", "won", "lost"].flatMap((stage): Pair[] => [
    [`--stage-${stage}-ink`, `--stage-${stage}-bg`],
    [`--stage-${stage}-ink`, `--stage-${stage}-bar`], // the funnel writes the amount on the bar
  ]),
];

/** Icons, outlines and chart marks: 3:1 against what is behind them. */
const GRAPHIC_PAIRS: Pair[] = [
  ["--grip", "--panel"],
  ["--cerulean", "--page"],
  ["--cerulean", "--panel"],
  ["--cerulean", "--raised"],
  ["--raspberry", "--page"], // border of a field with an error
  ["--sea-green", "--panel"],
  ["--drop-outline", "--page"],
  ...["--sea-green", "--marigold", "--coral", "--cerulean"].map((mark): Pair => [mark, "--inverse"]), // tile dots and sparklines
  ...["new", "qualified", "proposal", "negotiation", "won", "lost"].flatMap((stage): Pair[] => [
    [`--stage-${stage}-bar`, "--panel"],
  ]),
];

function failures(tokens: Tokens, pairs: Pair[], minimum: number) {
  return pairs.flatMap(([fg, bg, under]) => {
    const background = under ? over(tokens[bg], tokens[under]) : parse(tokens[bg]).rgb;
    const found = ratio(over(tokens[fg], tokens[under ?? bg]), background);
    return found >= minimum ? [] : [`${fg} on ${bg}${under ? ` over ${under}` : ""}: ${found.toFixed(2)}:1`];
  });
}

describe("R-DARK-4 contrast in dark mode", () => {
  it("every text pair is at least 4.5:1", () => {
    expect(failures(dark, TEXT_PAIRS, 4.5)).toEqual([]);
  });

  it("every icon, outline and chart mark is at least 3:1 against its background", () => {
    expect(failures(dark, GRAPHIC_PAIRS, 3)).toEqual([]);
  });
});

/** Tokens that are the same in both modes, so the dark block leaves them out. */
const SAME_IN_BOTH = [
  "--sea-green",
  "--marigold",
  "--coral",
  "--cerulean",
  "--raspberry",
  "--midnight",
  "--sea-mist",
  "--sans",
  "--serif",
  "--mono",
  "--on-strong",
  "--inverse",
  "--on-inverse",
  "--primary-hover",
  "--grip",
  "--rail-hover",
  "--chip-count",
  "--chip-track",
  "--chip-fill",
  "--drop-outline",
];
const stageTokensSameInBoth = Object.keys(light).filter((name) => name.startsWith("--stage-") && !(name in darkOnly));

describe("R-DARK-3 nothing is left unset in dark mode", () => {
  it("every token light mode defines is either set in the dark block or listed as the same in both", () => {
    const unset = Object.keys(light).filter(
      (name) => !(name in darkOnly) && !SAME_IN_BOTH.includes(name) && !stageTokensSameInBoth.includes(name),
    );
    expect(unset).toEqual([]);
  });

  it("the dark block sets no token that light mode does not have, and none of the same-in-both ones", () => {
    const stray = Object.keys(darkOnly).filter((name) => !(name in light) || SAME_IN_BOTH.includes(name));
    expect(stray).toEqual([]);
  });
});

/** Light mode as it was before dark mode, recorded in Phase 0 of docs/changes/dark-mode/plan.md. */
const LIGHT_BEFORE_DARK_MODE: Tokens = {
  "--sea-green": "#06d6a0",
  "--marigold": "#ffc145",
  "--coral": "#f78c6b",
  "--cerulean": "#118ab2",
  "--raspberry": "#ef476f",
  "--midnight": "#073b4c",
  "--sea-mist": "#cdd8db",
  "--sea-green-ink": "#04785b",
  "--marigold-ink": "#8a5a00",
  "--coral-ink": "#b4492a",
  "--cerulean-ink": "#0e6f90",
  "--raspberry-ink": "#c42a52",
  "--page": "#f0f4f5",
  "--panel": "#ffffff",
  "--muted": "#5b7782",
  "--grid": "#e3eaec",
  "--ink": "#073b4c",
  "--on-strong": "#ffffff",
  "--inverse": "#073b4c",
  "--danger": "#ef476f",
  "--danger-hover": "#dd3a61",
  "--info": "#118ab2",
  "--primary-hover": "#05c291",
  "--field-focus": "#ffffff",
  "--grip": "#7f98a1",
  "--stage-new-bg": "#9fb4bc",
  "--stage-qualified-bg": "#118ab2",
  "--stage-proposal-bar": "#e0a020",
  "--stage-lost-bg": "#ef476f",
  "--stage-lost-ink": "#ffffff",
  "--skeleton-shine": "#f4f8f9",
};

describe("R-DARK-5 light mode is unchanged", () => {
  it("the light tokens have the values they had before dark mode", () => {
    const now = Object.fromEntries(Object.keys(LIGHT_BEFORE_DARK_MODE).map((name) => [name, light[name]]));
    expect(now).toEqual(LIGHT_BEFORE_DARK_MODE);
  });

  it("the raised surface is the same white as the panel", () => {
    expect(light["--raised"]).toBe(light["--panel"]);
  });
});
