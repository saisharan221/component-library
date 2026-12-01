// Component types grouped the way people look for them. One source for the compare explorer,
// the components hub and the landing page, so the same type never sits in two groups.
export interface TypeGroup {
  id: string;
  label: string;
  types: string[];
}

export const TYPE_GROUPS: TypeGroup[] = [
  { id: "forms", label: "Forms and inputs", types: ["button", "input", "textarea", "select", "combobox", "checkbox", "switch", "slider", "rating", "date-picker", "calendar", "otp-input", "file-upload"] },
  { id: "overlays", label: "Overlays", types: ["dialog", "drawer", "popover", "tooltip", "dropdown-menu", "command-menu", "toast"] },
  { id: "data", label: "Data display", types: ["data-table", "chart", "card", "avatar", "badge", "timeline", "kanban", "carousel", "chat"] },
  { id: "navigation", label: "Navigation", types: ["navbar", "sidebar", "tabs", "accordion", "stepper", "footer"] },
  { id: "motion", label: "Motion and sections", types: ["text-effect", "background", "marquee", "hero", "pricing", "loader"] },
];

/** Most-searched comparisons (PLAN.md); they lead wherever types are listed. */
export const LEAD_TYPES = ["date-picker", "data-table", "combobox", "dialog", "toast", "command-menu", "text-effect", "button"];

const groupOf = new Map(TYPE_GROUPS.flatMap((g) => g.types.map((t) => [t, g.id] as const)));
export const typeGroup = (type: string) => groupOf.get(type) ?? "other";

/** Groups with only the given types, in group order; types not in any group land in "More". */
export function groupTypes<T extends { type: string }>(items: T[]): { group: TypeGroup; items: T[] }[] {
  const out = TYPE_GROUPS.map((group) => ({ group, items: group.types.map((t) => items.find((i) => i.type === t)).filter((i): i is T => Boolean(i)) }));
  const rest = items.filter((i) => !groupOf.has(i.type));
  if (rest.length) out.push({ group: { id: "more", label: "More", types: rest.map((i) => i.type) }, items: rest });
  return out.filter((g) => g.items.length);
}
