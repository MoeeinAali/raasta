import { describe, expect, it } from "vitest";
import { orderSides, type Address } from "../src/host/diff-sides.js";
import { toOffset, toPosition } from "../src/webview/scroll-sync.js";

const address = (scheme: string, path: string, query = ""): Address => ({
  scheme,
  path,
  query,
  toString: () => `${scheme}:${path}?${query}`,
});
const file = (path = "/a.md") => address("file", path);
const git = (ref: string, path = "/a.md") => address("git", path, JSON.stringify({ path, ref }));

describe("sides of a diff", () => {
  it.each([
    ["the last commit and the file", git("HEAD"), file()],
    ["the index and the file", git("~"), file()],
    ["the last commit and the index", git("HEAD"), git("")],
  ])("knows %s, in either order", (_, original, modified) => {
    expect(orderSides(original, modified, "")).toEqual({ original, modified });
    expect(orderSides(modified, original, "")).toEqual({ original, modified });
  });

  const [first, second] = ["1a2b3c4d5e6f", "9f8e7d6c5b4a"].map((ref) => git(ref)) as [Address, Address];

  it.each([
    ["two commits", first, second, "a.md (1a2b3c4) ↔ a.md (9f8e7d6)"],
    ["a newer and an older version", file(), first, "a.md (Working Tree) ↔ a.md (1a2b3c4)"],
    ["two files", file("/x/b.md"), file("/x/a.md"), "b.md ↔ a.md"],
    ["a file with an arrow in its name", file("/a ↔ b.md"), file("/c.md"), "a ↔ b.md ↔ c.md"],
  ])("reads the sides of %s from the title", (_, original, modified, title) => {
    expect(orderSides(original, modified, title)).toEqual({ original, modified });
    expect(orderSides(modified, original, title)).toEqual({ original, modified });
  });

  it("knows a renamed file", () => {
    const [original, modified] = [git("HEAD", "/a.md"), file("/b.md")];
    expect(orderSides(modified, original, "b.md (Working Tree)")).toEqual({ original, modified });
  });

  it.each([
    ["two commits without their hashes", first, second, "a.md"],
    ["two files with the same name", file("/x/a.md"), file("/y/a.md"), "a.md ↔ a.md"],
    ["the same document twice", file(), file(), "a.md ↔ a.md"],
    ["a file and a proposal for it", file(), address("proposal", "/a.md"), "Proposed changes to a.md"],
    ["a file and a version with an unreadable address", file(), address("git", "/a.md", "{"), "a.md"],
  ])("does not guess for %s", (_, a, b, title) => {
    expect(orderSides(a, b, title)).toBeNull();
    expect(orderSides(b, a, title)).toBeNull();
  });

  it.each([
    ["two files with the same name", file("/x/a.md"), file("/y/a.md"), "a.md ↔ a.md"],
    ["a file and an older version", file(), git("HEAD"), "a.md"],
    ["a file and a proposal for it", file(), address("proposal", "/a.md"), "Proposed changes to a.md"],
  ])("takes the sides of %s from the text diff it replaced", (_, original, modified, title) => {
    const text = { original, modified };
    expect(orderSides(original, modified, title, text)).toEqual(text);
    expect(orderSides(modified, original, title, text)).toEqual(text);
  });

  it("trusts the title over the text diff, and ignores a text diff of other documents", () => {
    const [a, b] = [file("/a.md"), file("/b.md")];
    expect(orderSides(a, b, "b.md ↔ a.md", { original: a, modified: b })).toEqual({ original: b, modified: a });
    expect(orderSides(a, b, "", { original: a, modified: file("/c.md") })).toBeNull();
  });
});

describe("scroll position", () => {
  const edges = [0, 50, 150, 150, 400];

  it.each([
    [0, 0],
    [25, 0.5],
    [50, 1],
    [100, 1.5],
    [275, 3.5],
    [400, 4],
    [-10, 0],
    [999, 4],
  ])("turns %d pixels into row %d", (offset, position) => expect(toPosition(edges, offset)).toBe(position));

  it("finds the same place where rows have other heights", () => {
    const narrow = [0, 80, 300, 320, 900];
    expect(toOffset(narrow, toPosition(edges, 100))).toBe(190);
    for (const offset of [0, 10, 80, 299, 500, 900])
      expect(toOffset(narrow, toPosition(narrow, offset))).toBeCloseTo(offset);
  });

  it("stays inside a page with fewer rows", () => expect(toOffset([0, 100], 7.5)).toBe(100));
});
