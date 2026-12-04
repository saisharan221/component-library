// Every tell's example pair, keyed by the tell's id in @cc/core/design-playbook (TELLS).
// examples.test.ts fails when a tell has no pair, so a new tell can't ship without one.
import { effects } from "./effects.tsx";
import { marks } from "./marks.tsx";
import { structure } from "./structure.tsx";
import { template } from "./template.tsx";
import { text } from "./text.tsx";
import { motion, typeColour } from "./type-colour.tsx";
import type { TellExample } from "./types.ts";

export type { TellExample } from "./types.ts";

export const EXAMPLES: Record<string, TellExample> = {
  ...text,
  ...marks,
  ...structure,
  ...effects,
  ...template,
  ...typeColour,
  ...motion,
};
