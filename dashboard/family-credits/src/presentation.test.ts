import { describe, it, expect } from "vitest";
import { personTheme, PEOPLE_THEME } from "../../js/people-theme.js";
import { profileStyle } from "./presentation";
describe("shared dashboard person theme", () => {
  it("keeps Harvey green and Frankie amber regardless of profile order", () => {
    expect(profileStyle({ display_name: "Harvey" })).toEqual({
      "--c": PEOPLE_THEME.harvey.color,
      "--c-rgb": "0, 163, 108",
      "--c-ink": "#FFFFFF",
    });
    expect(profileStyle({ display_name: "Frankie" })).toEqual({
      "--c": PEOPLE_THEME.frankie.color,
      "--c-rgb": "255, 176, 0",
      "--c-ink": "#111111",
    });
  });
  it("supports configured dashboard names and casing", () => {
    expect(personTheme("  ROBIN  ", { harvey: "Robin" })).toBe(
      PEOPLE_THEME.harvey,
    );
    expect(personTheme("nadine")).toBe(PEOPLE_THEME.nadine);
  });
  it("uses neutral styling for an unknown profile instead of assigning another child’s colour", () => {
    expect(personTheme("New person")).toBe(PEOPLE_THEME.family);
    expect(personTheme("")).toBe(PEOPLE_THEME.family);
  });
});
