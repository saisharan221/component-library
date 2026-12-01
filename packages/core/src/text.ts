const TYPE_LABELS = new Map<string, string>([
  ["otp-input", "OTP input"],
  ["command-menu", "Command menu"],
  ["data-table", "Data table"],
  ["date-picker", "Date picker"],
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
