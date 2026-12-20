// Display preferences only. No credentials or service secrets belong here.
import defaults from "../config/example.json";
const local = import.meta.glob("../config/local.json", {
  eager: true,
  import: "default",
});
const config = /** @type {typeof defaults} */ (
  Object.values(local)[0] || defaults
);
export default config;
