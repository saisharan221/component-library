const TYPE_LABELS = new Map<string, string>([
  ["otp-input", "OTP input"],
  ["command-menu", "Command menu"],
  ["data-table", "Data table"],
  ["date-picker", "Date picker"],
  ["date-range-picker", "Date range picker"],
  ["dropdown-menu", "Dropdown menu"],
  ["file-upload", "File upload"],
  ["text-effect", "Text effect"],
]);

export function typeLabel(type: string): string {
  const known = TYPE_LABELS.get(type);
  if (known) return known;
  return type.replace(/-/g, " ").replace(/^\w/, (char) => char.toUpperCase());
}

export function humanizeSlug(slug: string): string {
  return slug
    .replace(/-(demo|example)(-\d+)?$/i, "")
    .replace(/-/g, " ")
    .replace(/^\w/, (char) => char.toUpperCase());
}

export function compactNumber(value: number): string {
  if (value >= 1000) {
    const formatted = (value / 1000).toFixed(value >= 10_000 ? 0 : 1).replace(/\.0$/, "");
    return `${formatted}K`;
  }
  return String(value);
}

export function stripEmoji(input: string): string {
  return input
    .replace(/(?:\p{Extended_Pictographic}|\u{FE0F}|\u{200D})+/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Cap text at `max` characters on a word boundary, with an ellipsis when cut. */
export function capText(text: string, max: number): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const at = cut.lastIndexOf(" ");
  return `${(at > max * 0.6 ? cut.slice(0, at) : cut).replace(/[\s,.;:·-]+$/, "")}…`;
}

/** Hostname without "www.", or the input unchanged when it isn't a URL. */
export function domainOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

// Type words registries glue together ("DatePicker", "DataTable"); only these are split, so brand
// names like "TanStack" or "HextaUI" stay intact.
const GLUED: ReadonlyMap<string, string> = new Map(
  [
    "date picker",
    "data table",
    "date range picker",
    "dropdown menu",
    "command menu",
    "file upload",
    "otp input",
    "time picker",
    "color picker",
    "range slider",
    "date input",
    "text effect",
    "input otp",
    "multi select",
    "context menu",
    "hover card",
    "toggle group",
    "radio group",
    "scroll area",
    "nav bar",
  ].map((phrase) => [phrase.replace(/ /g, ""), phrase] as const),
);

/**
 * A readable display name from a registry title or item slug: "DatePicker 1" → "Date picker",
 * "P date picker 1" → "Date picker", "date-picker-demo" → "Date picker".
 */
export function displayTitle(raw: string | null | undefined, item: string): string {
  let title = raw && !/^[a-z0-9]+([-_][a-z0-9]+)+$/.test(raw) ? raw : humanizeSlug(item);
  title = title.replace(/[A-Za-z]+/g, (word) => GLUED.get(word.toLowerCase()) ?? word);
  title = title
    .replace(/^[B-Z]\s+(?=[a-z])/, "") // stray single-letter prefixes ("P date picker")
    .replace(/[\s_-]+(demo|example|preview)(\s*\d+)?$/i, "")
    .replace(/\s+\d+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  if (!title) title = humanizeSlug(item);
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/** The minimum a preview needs for `uniqueTitles`. */
export interface TitledItem {
  id: string;
  item: string;
  title: string;
  componentType: string;
  credit: { library: string };
}

const MAX_TITLE = 60;

function countBy<T>(items: readonly T[], key: (item: T) => string): Map<string, number> {
  const counts = new Map<string, number>();
  for (const item of items) {
    const k = key(item);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return counts;
}

/**
 * Page titles that are unique across all the given items: "Title by Library", then add the type,
 * then a short tail of the item name, only where needed. Titles are capped at 60 characters;
 * any that collide again after capping are numbered. Returns id → title.
 */
export function uniqueTitles(items: readonly TitledItem[]): Map<string, string> {
  const base = (x: TitledItem) => `${x.title} by ${x.credit.library}`;
  const typed = (x: TitledItem) =>
    `${x.title} (${typeLabel(x.componentType)}) by ${x.credit.library}`;
  const tail = (x: TitledItem) => (x.item.split("_").pop() ?? x.item).replace(/-/g, " ");
  const baseCounts = countBy(items, base);
  const typedCounts = countBy(items, typed);

  const seen = new Map<string, number>();
  const out = new Map<string, string>();
  for (const x of items) {
    let title: string;
    if (baseCounts.get(base(x)) === 1) title = base(x);
    else if (typedCounts.get(typed(x)) === 1) title = typed(x);
    else title = `${x.title} ${tail(x)} by ${x.credit.library}`;
    if (title.length > MAX_TITLE) title = `${title.slice(0, 55).replace(/\s+\S*$/, "")}…`;
    const n = (seen.get(title) ?? 0) + 1;
    seen.set(title, n);
    out.set(x.id, n === 1 ? title : `${title} ${n}`);
  }
  return out;
}

/** The unique title for one item among `all`. Prefer `uniqueTitles` when titling many items. */
export function uniqueTitle(item: TitledItem, all: readonly TitledItem[]): string {
  return uniqueTitles(all).get(item.id) ?? `${item.title} by ${item.credit.library}`;
}
