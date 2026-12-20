// One presentation palette for the dashboard, Chores and Family Credits.
// These names/aliases affect appearance only, never authorisation or balances.
export const PEOPLE_THEME = Object.freeze({
  darren: Object.freeze({ color: "#2D5BFF", rgb: "45 91 255", ink: "#FFFFFF" }),
  nadine: Object.freeze({ color: "#E4007C", rgb: "228 0 124", ink: "#FFFFFF" }),
  frankie: Object.freeze({
    color: "#FFB000",
    rgb: "255 176 0",
    ink: "#111111",
  }),
  harvey: Object.freeze({ color: "#00A36C", rgb: "0 163 108", ink: "#FFFFFF" }),
  family: Object.freeze({ color: "#111111", rgb: "17 17 17", ink: "#FFFFFF" }),
});
export function personTheme(name, aliases = {}) {
  const normalized = String(name || "")
    .trim()
    .toLowerCase();
  const id = Object.keys(PEOPLE_THEME).find(
    (id) =>
      id === normalized ||
      (String(aliases[id] || "")
        .trim()
        .toLowerCase() === normalized &&
        normalized !== ""),
  );
  return PEOPLE_THEME[id || "family"];
}
