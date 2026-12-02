import { count, possessive } from "./text";

describe("count", () => {
  it("takes the singular only for exactly one", () => {
    expect([0, 1, 2].map((n) => count(n, "add", "adds"))).toEqual(["0 adds", "1 add", "2 adds"]);
  });
});

describe("possessive", () => {
  it("handles names that end in s, trailing space and empty", () => {
    expect(possessive("Chris")).toBe("Chris'");
    expect(possessive("Eli")).toBe("Eli's");
    expect(possessive("Chris ")).toBe("Chris'");
    expect(possessive("")).toBe("");
  });
});
