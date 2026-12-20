import type { CSSProperties } from "react";
import { personTheme } from "../../js/people-theme.js";
import displayConfig from "../../js/display-config.js";
import type { Member } from "./types";
export function profileStyle(
  member: Pick<Member, "display_name">,
): CSSProperties {
  const theme = personTheme(member.display_name, displayConfig.peopleNames);
  return {
    "--c": theme.color,
    "--c-rgb": theme.rgb.split(" ").join(", "),
    "--c-ink": theme.ink,
  } as CSSProperties;
}
