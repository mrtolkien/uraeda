import { deepEqual, ok } from "node:assert/strict";
import { test } from "node:test";
import { BLURS } from "../client/blurs.ts";
import { channels, type Channels, contrast, over } from "../client/color.ts";
import { FONTS } from "../client/fonts.ts";
import { FAINT, LIFT, PALER, PILLS, sheenOf, tintOf, tooFaint } from "../client/glass.ts";
import { PALETTES } from "../client/palettes.ts";
import { sheet } from "../client/skin.ts";
import { answerWalls } from "../server/wallpaper.ts";
import type { Paseo } from "../server/store.ts";
import { readWall } from "../shared/wallpaper.ts";
import { fakeServer } from "./server.ts";

/** Pictures that a user could pick: the glass gets thicker until the words can be read. */
const PICTURES = {
  white: ["#ffffff"],
  black: ["#000000"],
  "black and white": ["#000000", "#ffffff"],
  loud: ["#ff0000", "#00ff00", "#0000ff", "#ffff00", "#00ffff", "#ff00ff"],
};

for (const palette of PALETTES) {
  const { spots, data } = BLURS[palette.id];

  test(`${palette.name}: every word can be read on its glass`, () => {
    const tint = tintOf(palette, spots);
    deepEqual(tooFaint(palette, spots, tint), []);
    ok(tint <= 0.8, `the wallpaper is seen through the glass: ${tint}`);
  });

  test(`${palette.name}: every word can be read over the user's own picture`, () => {
    for (const [name, colors] of Object.entries(PICTURES)) {
      const tint = tintOf(palette, colors);
      deepEqual(tooFaint(palette, colors, tint), [], name);
      ok(tint < 1, `the ${name} picture is seen through the glass: ${tint}`);
    }
  });

  test(`${palette.name}: a session that works can be read, also under the pointer and open`, () => {
    const { appearance, colors, lit, status } = palette;
    const at = (color: string) => channels(color) as Channels;
    const dark = appearance === "dark";
    // As `failedInk` does.
    const red = at(status.failed);
    const failed = dark ? over([255, 255, 255], PALER, red) : red.map((part) => part * 0.66);
    const panes = [spots, ...Object.values(PICTURES)].flatMap((picture) =>
      picture.map((spot) => over(at(lit.glass), tintOf(palette, picture), at(spot))),
    );
    for (const glass of panes.flatMap((pane) => [
      pane,
      over([255, 255, 255], sheenOf(palette), pane),
    ])) {
      const second = over(at(colors.mutedForeground), dark ? FAINT : 1, glass);
      ok(contrast(second, glass) >= 4.5, `its second line: ${contrast(second, glass)}`);
      for (const more of [0, LIFT.over, LIFT.open]) {
        const row = over(at(colors.foreground), more, glass);
        for (const words of [at(colors.mutedForeground), failed])
          ok(contrast(words, row) >= 4.5, `${words} at ${more}: ${contrast(words, row)}`);
      }
    }
  });

  test(`${palette.name}: a pill can be read over the words that pass under it`, () => {
    const { colors, lit } = palette;
    const at = (color: string) => channels(color) as Channels;
    // Blurred, a dense line of text is halfway between its own colour and the glass.
    const words = over(at(colors.foreground), 0.5, at(lit.glass));
    const pill = over(at(colors.raised), PILLS, words);
    ok(contrast(at(colors.mutedForeground), pill) >= 4.5);
  });

  test(`${palette.name}: its font and its wallpaper are there`, async () => {
    ok(FONTS[palette.lit.font].startsWith("d09GMg"), "a woff2 file");
    ok(Buffer.from(data, "base64").toString("latin1", 8, 12) === "WEBP", "a blurred copy");
    const { server, ask } = fakeServer({} as Paseo);
    answerWalls(server);
    const { uri } = await ask(readWall, { theme: palette.id });
    ok(uri?.startsWith("data:image/webp;base64,UklGR"), "a wallpaper");
  });
}

test("the glass is counted as it is drawn: thin glass over white hides the words of a dark theme", () => {
  const [mocha] = PALETTES;
  ok(tooFaint(mocha!, ["#ffffff"], 0.3).length > 5);
});

test("no two themes share the colour that tells them apart", () => {
  deepEqual(new Set(PALETTES.map(({ colors }) => colors.background)).size, PALETTES.length);
});

/** The parts of a selector or of a list of them, outside every bracket. */
function parts(text: string, between: RegExp): string[] {
  const found = [""];
  let depth = 0;
  for (const letter of text) {
    if ("([".includes(letter)) depth += 1;
    if (")]".includes(letter)) depth -= 1;
    if (!depth && between.test(letter)) found.push("");
    else found[found.length - 1] += letter;
  }
  return found.map((part) => part.trim()).filter(Boolean);
}

/** A `:has()` on a box around what is styled, also inside an `:is()`. */
function looksAround(selector: string): boolean {
  return parts(selector, /,/).some((one) => {
    const boxes = parts(one.replace(/\s*([~+])\s*/g, "$1"), /[\s>]/);
    const inside = [...one.matchAll(/:(?:is|not|where)\(/g)].map(({ index }) => {
      const [first = ""] = parts(one.slice(one.indexOf("(", index)), /[\s>:]/);
      return first.slice(1, -1);
    });
    return boxes.slice(0, -1).some((box) => box.includes(":has(")) || inside.some(looksAround);
  });
}

test("a word that comes on the page never makes it draw the whole page again", () => {
  ok(looksAround("div:has(a) > b") && looksAround(":is(p, div:has(a) b)"), "a slow one is seen");
  ok(!looksAround("div > b:has(> a, i b) ~ p"), "a quick one passes");
  const rules = sheet().replace(/\/\*.*?\*\/|"[^"]*"/gs, '""');
  const selectors = [...rules.matchAll(/([^{};]+)\{/g)].map(([, selector = ""]) => selector.trim());
  ok(selectors.length > 50, "the sheet is read");
  deepEqual(
    selectors.filter((selector) => !selector.startsWith("@") && looksAround(selector)),
    [],
  );
});
