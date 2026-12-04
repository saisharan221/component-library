// How the tells catalogue is grouped and labelled, shared by /design/tells and the /design teaser.
// The tells themselves come from @cc/core (the same list get_design_playbook serves).
import { TELLS, type Tell } from "@cc/core/design-playbook";

export const TELL_GROUPS: readonly { id: Tell["group"]; label: string }[] = [
  { id: "text", label: "Copy" },
  { id: "marks", label: "Marks" },
  { id: "structure", label: "Structure" },
  { id: "effects", label: "Effects" },
  { id: "template", label: "Templates" },
  { id: "type-colour", label: "Type and colour" },
  { id: "motion", label: "Motion" },
];

/** The page and anchor for one tell. */
export const TELLS_PATH = "/design/tells";
export const tellAnchor = (id: string) => `tell-${id}`;

/** The first sentence of a playbook text, for one-line rows. */
export const firstSentence = (text: string) => text.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? text;

export const MEASURED = TELLS.filter((t) => t.checks.length > 0).length;
