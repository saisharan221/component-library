// Component types and classification rules. Rules match whole words in an item's name and title.

export const TYPES = [
  "date-picker",
  "date-range-picker",
  "data-table",
  "combobox",
  "select",
  "dialog",
  "drawer",
  "toast",
  "command-menu",
  "tabs",
  "accordion",
  "button",
  "input",
  "textarea",
  "checkbox",
  "switch",
  "slider",
  "calendar",
  "carousel",
  "pricing",
  "hero",
  "navbar",
  "sidebar",
  "footer",
  "card",
  "avatar",
  "badge",
  "tooltip",
  "popover",
  "dropdown-menu",
  "file-upload",
  "form",
  "chart",
  "text-effect",
  "background",
  "marquee",
  "otp-input",
  "rating",
  "stepper",
  "timeline",
  "kanban",
  "chat",
  "loader",
] as const;

export type ComponentType = (typeof TYPES)[number];
/** A classified type, or "other" when no rule matched. */
export type ClassifiedType = ComponentType | "other";

const TYPE_SET: ReadonlySet<string> = new Set(TYPES);

export function isComponentType(value: string): value is ComponentType {
  return TYPE_SET.has(value);
}

// Ordered: the first rule that matches wins, so specific phrases come before generic words.
export const TYPE_RULES: ReadonlyArray<readonly [ComponentType, readonly string[]]> = [
  // Before date-picker, so "date-range-picker" / "date-picker-with-range" get their own type.
  [
    "date-range-picker",
    [
      "date range picker",
      "date range",
      "daterangepicker",
      "date picker with range",
      "datepicker with range",
      "range date picker",
    ],
  ],
  [
    "date-picker",
    ["date picker", "datepicker", "date time picker", "datetime picker", "date input"],
  ],
  ["data-table", ["data table", "datatable", "data grid", "datagrid", "table"]],
  ["command-menu", ["command menu", "command palette", "command", "cmdk", "spotlight", "cmd k"]],
  ["otp-input", ["otp", "input otp", "pin input", "one time password"]],
  ["file-upload", ["file upload", "file uploader", "dropzone", "file input", "upload", "uploader"]],
  ["dropdown-menu", ["dropdown menu", "dropdown", "context menu", "menubar"]],
  [
    "combobox",
    [
      "combobox",
      "combo box",
      "autocomplete",
      "auto complete",
      "multi select",
      "multiselect",
      "tags input",
      "tag input",
    ],
  ],
  ["select", ["select", "listbox"]],
  ["dialog", ["dialog", "modal", "alert dialog", "lightbox"]],
  ["drawer", ["drawer", "sheet", "bottom sheet", "vaul"]],
  ["toast", ["toast", "sonner", "toaster", "snackbar", "notification"]],
  ["tabs", ["tabs", "tab", "segmented control", "segmented"]],
  ["accordion", ["accordion", "collapsible", "disclosure", "faq"]],
  ["textarea", ["textarea", "text area", "prompt input", "ai input"]],
  ["checkbox", ["checkbox", "check box"]],
  ["switch", ["switch", "toggle"]],
  ["slider", ["slider", "range slider", "range"]],
  ["calendar", ["calendar", "scheduler", "event calendar"]],
  ["carousel", ["carousel", "slideshow", "swiper", "gallery"]],
  ["pricing", ["pricing", "price", "plans", "pricing table"]],
  ["hero", ["hero", "header section", "landing hero"]],
  [
    "navbar",
    ["navbar", "nav bar", "navigation menu", "navigation", "header", "nav", "dock", "menu bar"],
  ],
  ["sidebar", ["sidebar", "side bar", "side nav", "sidenav"]],
  ["footer", ["footer"]],
  ["chat", ["chat", "message list", "conversation", "chatbot", "messages", "ai chat"]],
  ["kanban", ["kanban", "board"]],
  ["timeline", ["timeline"]],
  ["stepper", ["stepper", "steps", "wizard", "progress steps"]],
  ["rating", ["rating", "stars", "star rating"]],
  ["avatar", ["avatar", "avatars", "avatar group"]],
  ["badge", ["badge", "chip", "tag", "pill"]],
  ["tooltip", ["tooltip", "hover card", "hovercard"]],
  ["popover", ["popover"]],
  [
    "chart",
    [
      "chart",
      "charts",
      "graph",
      "sparkline",
      "heatmap",
      "area chart",
      "bar chart",
      "line chart",
      "pie chart",
      "radar",
    ],
  ],
  ["marquee", ["marquee", "ticker", "logo cloud", "infinite scroll", "scroll velocity"]],
  ["loader", ["loader", "spinner", "loading", "skeleton", "progress"]],
  [
    "text-effect",
    [
      "text effect",
      "text animation",
      "typewriter",
      "typing",
      "text reveal",
      "shimmer text",
      "animated text",
      "word rotate",
      "gradient text",
      "text shimmer",
      "shiny text",
      "text morph",
      "text scramble",
      "decrypted text",
      "hyper text",
      "split text",
      "blur text",
      "number ticker",
      "number counter",
      "animated counter",
      "scramble",
      "morphing text",
      "glitch",
    ],
  ],
  [
    "background",
    [
      "background",
      "backgrounds",
      "bg",
      "grid pattern",
      "dot pattern",
      "aurora",
      "particles",
      "beams",
      "gradient",
      "noise",
      "shader",
      "waves",
      "meteors",
      "ripple",
      "spotlight",
      "globe",
      "stars background",
      "squares",
    ],
  ],
  ["button", ["button", "buttons", "cta", "shiny button", "magnetic button"]],
  [
    "input",
    ["input", "text field", "textfield", "search input", "search bar", "password", "email input"],
  ],
  // After every specific control, so "form input" / "form textarea" keep their control type
  // and "login form" / "contact form" / "form demo" land here.
  ["form", ["form", "forms"]],
  ["card", ["card", "cards", "bento", "tile", "feature card"]],
];

/** Lower-case words padded with spaces, so `includes(" phrase ")` matches whole words only. */
function words(value: unknown): string {
  const text = typeof value === "string" ? value : value == null ? "" : String(value);
  return ` ${text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

export interface ClassifiableItem {
  name: string;
  title?: string | null;
}

/** Pure icon and SVG-logo packs whose glyph names collide with UI component types (e.g. `chart-bar-decreasing`, `modal`, `textarea`). */
export const ICON_PACK_LIBRARIES: ReadonlySet<string> = new Set([
  "animateicons",
  "coolicons",
  "heroicons-animated",
  "hugeicons-animated",
  "iconaut",
  "logoforge",
  "lucide-animated",
  "svgl",
  "vadivam",
]);

/** True when `slug` is a pure icon or SVG-logo pack rather than a UI component library. */
export function isIconPackLibrary(slug: string | null | undefined): boolean {
  if (!slug) return false;
  return ICON_PACK_LIBRARIES.has(slug.trim().toLowerCase());
}

/** True for standalone SVG icon entries (e.g. `icons-hugeicons-chart-bar-decreasing`, `chart-icon`). */
export function isStandaloneIconItem(item: ClassifiableItem): boolean {
  const name = words(item.name);
  if (name.startsWith(" icons ")) return true;
  if (name.endsWith(" icon ") || name.endsWith(" icons ")) return true;
  const title = item.title ? words(item.title) : "";
  if (title.endsWith(" icon ") && !name.includes(" button ") && !name.includes(" input ")) {
    return true;
  }
  return false;
}

/** True for marketing hero video lightboxes (e.g. `hero-video-dialog-demo`) that aren't UI dialogs. */
export function isVideoLightboxItem(item: ClassifiableItem): boolean {
  const combined = words(`${item.name} ${item.title ?? ""}`);
  return (
    combined.includes(" hero video ") ||
    combined.includes(" video dialog ") ||
    combined.includes(" video modal ")
  );
}

/** True when a preview should be excluded from component-type comparisons (icon/logo packs, standalone icons, video lightboxes in dialog). */
export function isCompareExcluded(
  item: ClassifiableItem,
  type: string,
  librarySlug?: string | null,
): boolean {
  if (isIconPackLibrary(librarySlug)) return true;
  if (isStandaloneIconItem(item)) return true;
  if (type === "dialog" && isVideoLightboxItem(item)) return true;
  return false;
}

/** The component type of a registry item, from its name first, then name + title. */
export function classifyType(item: ClassifiableItem): ClassifiedType {
  if (isStandaloneIconItem(item)) return "other";
  if (isVideoLightboxItem(item)) return "hero";
  const name = words(item.name);
  const nameAndTitle = words(`${item.name} ${item.title ?? ""}`);
  for (const haystack of [name, nameAndTitle]) {
    for (const [type, phrases] of TYPE_RULES) {
      if (phrases.some((phrase) => haystack.includes(` ${phrase} `))) return type;
    }
  }
  return "other";
}

export type ItemRole = "demo" | "style" | "block" | "ui" | "other";

export interface RoleItem {
  name?: string | null;
  type?: string | null;
}

/** What an item is for: a demo of a component, a style/theme, a block, the component itself. */
export function classifyRole(item: RoleItem): ItemRole {
  const type = item.type ?? "";
  const name = item.name ?? "";
  if (type === "registry:example" || /-(demo|example)(-\d+)?$|^(demo|example)-/.test(name)) {
    return "demo";
  }
  if (
    type === "registry:style" ||
    type === "registry:theme" ||
    /^(base|foundation|setup|theme|styles?)$/.test(name)
  ) {
    return "style";
  }
  if (type === "registry:block" || type === "registry:page") return "block";
  if (type === "registry:ui" || type === "registry:component") return "ui";
  return "other";
}
