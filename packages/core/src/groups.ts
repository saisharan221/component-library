// Component types grouped the way people look for them. One source for the compare explorer,
// the components hub and the landing page, so the same type never sits in two groups.

export interface TypeGroup {
  id: string;
  label: string;
  types: string[];
}

export const TYPE_GROUPS: readonly TypeGroup[] = [
  {
    id: "forms",
    label: "Forms and inputs",
    types: [
      "button",
      "input",
      "textarea",
      "select",
      "combobox",
      "checkbox",
      "switch",
      "slider",
      "rating",
      "date-picker",
      "date-range-picker",
      "calendar",
      "otp-input",
      "file-upload",
      "form",
    ],
  },
  {
    id: "overlays",
    label: "Overlays",
    types: ["dialog", "drawer", "popover", "tooltip", "dropdown-menu", "command-menu", "toast"],
  },
  {
    id: "data",
    label: "Data display",
    types: [
      "data-table",
      "chart",
      "card",
      "avatar",
      "badge",
      "timeline",
      "kanban",
      "carousel",
      "chat",
    ],
  },
  {
    id: "navigation",
    label: "Navigation",
    types: ["navbar", "sidebar", "tabs", "accordion", "stepper", "footer"],
  },
  {
    id: "motion",
    label: "Motion and sections",
    types: ["text-effect", "background", "marquee", "hero", "pricing", "loader"],
  },
];

/** Most-searched comparisons; they lead wherever types are listed. */
export const LEAD_TYPES: readonly string[] = [
  "date-picker",
  "data-table",
  "form",
  "calendar",
  "combobox",
  "dialog",
  "toast",
  "command-menu",
  "text-effect",
  "button",
];

const GROUP_OF: ReadonlyMap<string, string> = new Map(
  TYPE_GROUPS.flatMap((group) => group.types.map((type) => [type, group.id] as const)),
);

/** The group id a type belongs to, or "other". */
export function typeGroup(type: string): string {
  return GROUP_OF.get(type) ?? "other";
}

/** Groups with only the given types, in group order; types not in any group land in "More". */
export function groupTypes<T extends { type: string }>(
  items: readonly T[],
): { group: TypeGroup; items: T[] }[] {
  const byType = new Map<string, T>();
  for (const item of items) if (!byType.has(item.type)) byType.set(item.type, item);
  const out = TYPE_GROUPS.map((group) => ({
    group,
    items: group.types.flatMap((type) => {
      const item = byType.get(type);
      return item ? [item] : [];
    }),
  }));
  const rest = items.filter((item) => !GROUP_OF.has(item.type));
  if (rest.length) {
    out.push({
      group: { id: "more", label: "More", types: rest.map((item) => item.type) },
      items: rest,
    });
  }
  return out.filter((entry) => entry.items.length > 0);
}
