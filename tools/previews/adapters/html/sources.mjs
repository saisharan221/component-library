// 03.8 html adapter sources: each extractor reads a cloned repo and returns preview items.
// item: { name, componentType, title, description, html, darkHtml?, css?, wrapClass?, sources: [{path, content}] }
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const hash = (s) => crypto.createHash("sha1").update(s).digest("hex");
const PRIORITY = [
  "date-picker",
  "calendar",
  "combobox",
  "select",
  "dialog",
  "toast",
  "tabs",
  "accordion",
  "button",
  "switch",
  "slider",
  "checkbox",
  "tooltip",
  "data-table",
  "input",
  "card",
  "loader",
];
const rank = (t) => (PRIORITY.includes(t) ? PRIORITY.indexOf(t) : PRIORITY.length);

/** Take up to `cap` items, round-robin across types in priority order, so every type gets some. */
function spread(items, cap, perType = {}) {
  const byType = new Map();
  for (const it of items)
    byType.set(it.componentType, [...(byType.get(it.componentType) ?? []), it]);
  const types = [...byType.keys()].sort((a, b) => rank(a) - rank(b));
  const out = [];
  const taken = Object.fromEntries(types.map((t) => [t, 0]));
  while (out.length < cap) {
    let added = false;
    for (const t of types) {
      const list = byType.get(t);
      if (taken[t] >= list.length || taken[t] >= (perType[t] ?? Infinity) || out.length >= cap)
        continue;
      out.push(list[taken[t]++]);
      added = true;
    }
    if (!added) break;
  }
  return out;
}

// --------------------------------------------------------------------------------------------
// Uiverse (github.com/uiverse-io/galaxy, MIT): one file per element, HTML plus a <style> block.
const UIVERSE_TYPES = {
  Buttons: "button",
  Cards: "card",
  Checkboxes: "checkbox",
  Inputs: "input",
  "Toggle-switches": "switch",
  loaders: "loader",
  Tooltips: "tooltip",
  Notifications: "toast",
  Patterns: "background",
};
const UIVERSE_QUOTA = {
  button: 60,
  switch: 40,
  loader: 70,
  card: 35,
  input: 35,
  checkbox: 30,
  tooltip: 20,
  toast: 10,
  background: 25,
};

export function uiverse(repo, cap = 300) {
  const items = [];
  for (const [folder, type] of Object.entries(UIVERSE_TYPES)) {
    const dir = path.join(repo, folder);
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith(".html"))
      .sort((a, b) => hash(a).localeCompare(hash(b)));
    let n = 0;
    for (const f of files) {
      if (n >= UIVERSE_QUOTA[type]) break;
      const raw = fs.readFileSync(path.join(dir, f), "utf8");
      const m = raw.match(/^([\s\S]*?)<style>([\s\S]*)<\/style>\s*$/);
      if (!m) continue; // Tailwind-only items need a per-item build; plain CSS items are plenty
      const [, html, css] = m;
      // Self-contained only: no remote fonts, images or scripts, nothing huge.
      if (
        /@import|url\(\s*["']?(https?:|\/\/)|<img|<script|<link|<iframe|\son\w+=/i.test(raw) ||
        raw.length > 14_000 ||
        !html.trim()
      )
        continue;
      const credit = css.match(/From Uiverse\.io by ([^\s*]+)(?:\s*-\s*Tags:\s*([^*]*))?/);
      const author = credit?.[1] ?? f.split("_")[0];
      const tags = (credit?.[2] ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean)
        .slice(0, 6);
      const slugPart = f.replace(/\.html$/, "");
      const label = {
        button: "Button",
        card: "Card",
        checkbox: "Checkbox",
        input: "Input",
        switch: "Toggle switch",
        loader: "Loader",
        tooltip: "Tooltip",
        toast: "Notification",
        background: "Pattern",
      }[type];
      items.push({
        name: `${type}-${slugPart}`.toLowerCase(),
        componentType: type,
        title: `${label} by ${author}`,
        description: `${label} by ${author} on Uiverse.io${tags.length ? ` (${tags.join(", ")})` : ""}. Source: github.com/uiverse-io/galaxy/blob/main/${folder}/${f}`,
        html: html.trim(),
        css: css.trim(),
        wrapClass: type === "background" ? "cmp-pattern" : "",
        sources: [
          { path: "index.html", content: html.trim() },
          { path: "style.css", content: css.trim() },
        ],
      });
      n++;
    }
  }
  return items.slice(0, cap);
}

// --------------------------------------------------------------------------------------------
// HyperUI (github.com/markmead/hyperui, MIT): Tailwind v4 HTML, each example has a -dark twin.
const HYPERUI_TYPES = {
  "application/accordions": "accordion",
  "application/badges": "badge",
  "application/checkboxes": "checkbox",
  "application/dropdown": "dropdown-menu",
  "application/file-uploaders": "file-upload",
  "application/inputs": "input",
  "application/loaders": "loader",
  "application/modals": "dialog",
  "application/selects": "select",
  "application/steps": "stepper",
  "application/tables": "data-table",
  "application/tabs": "tabs",
  "application/timelines": "timeline",
  "application/toasts": "toast",
  "application/toggles": "switch",
  "application/avatars": "avatar",
  "application/progress-bars": "loader",
  "application/side-menu": "sidebar",
  "application/radio-groups": "checkbox",
  "marketing/buttons": "button",
  "marketing/cards": "card",
  "marketing/product-cards": "card",
  "marketing/blog-cards": "card",
  "marketing/pricing": "pricing",
  "marketing/footers": "footer",
  "marketing/headers": "navbar",
  "marketing/faqs": "accordion",
  "neobrutalism/accordions": "accordion",
  "neobrutalism/badges": "badge",
  "neobrutalism/buttons": "button",
  "neobrutalism/cards": "card",
  "neobrutalism/checkboxes": "checkbox",
  "neobrutalism/inputs": "input",
  "neobrutalism/selects": "select",
};

const body = (doc) => {
  const m = doc.match(/<body([^>]*)>([\s\S]*)<\/body>/);
  return m ? { attrs: m[1], html: m[2].trim() } : null;
};

export function hyperui(repo, cap = 80) {
  const items = [];
  for (const [cat, type] of Object.entries(HYPERUI_TYPES)) {
    const dir = path.join(repo, "public/examples", cat);
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => /^\d+\.html$/.test(f))
      .sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
    for (const f of files) {
      const doc = fs.readFileSync(path.join(dir, f), "utf8");
      const darkFile = path.join(dir, f.replace(".html", "-dark.html"));
      const light = body(doc);
      // Remote photos break offline previews; small inline scripts (modals, tabs) are part of the component.
      if (!light || /<img|<script[^>]*\ssrc=/i.test(light.html)) continue;
      const dark = fs.existsSync(darkFile) ? body(fs.readFileSync(darkFile, "utf8")) : null;
      const title = (doc.match(/<title>([^<]*)<\/title>/)?.[1] ?? "").split(" - ")[0].trim();
      const group = cat.split("/")[1].replace(/-/g, " ");
      const n = f.replace(".html", "");
      items.push({
        name: `${cat.replace("/", "-")}-${n}`,
        componentType: type,
        title: `${title || group} (${group.replace(/s$/, "")})`,
        description: `HyperUI ${cat.split("/")[0]} ${group} #${n}. Source: github.com/markmead/hyperui/blob/main/public/examples/${cat}/${f}`,
        html: light.html,
        darkHtml: dark?.html,
        sources: [
          { path: "index.html", content: light.html },
          ...(dark ? [{ path: "index-dark.html", content: dark.html }] : []),
        ],
      });
    }
  }
  return spread(items, cap, {
    card: 10,
    button: 8,
    accordion: 6,
    "data-table": 4,
    input: 8,
    checkbox: 6,
  });
}

// --------------------------------------------------------------------------------------------
// daisyUI (github.com/saadeghi/daisyui, MIT): examples are ```html blocks in the docs pages.
const DAISY_TYPES = {
  accordion: "accordion",
  collapse: "accordion",
  avatar: "avatar",
  badge: "badge",
  button: "button",
  calendar: "calendar",
  card: "card",
  carousel: "carousel",
  chat: "chat",
  checkbox: "checkbox",
  drawer: "drawer",
  dropdown: "dropdown-menu",
  "file-input": "file-upload",
  footer: "footer",
  hero: "hero",
  input: "input",
  loading: "loader",
  modal: "dialog",
  navbar: "navbar",
  progress: "loader",
  "radial-progress": "loader",
  skeleton: "loader",
  range: "slider",
  rating: "rating",
  select: "select",
  steps: "stepper",
  tab: "tabs",
  table: "data-table",
  textarea: "textarea",
  timeline: "timeline",
  toast: "toast",
  toggle: "switch",
  tooltip: "tooltip",
  otp: "otp-input",
};

export function daisyui(repo, cap = 80) {
  const items = [];
  const root = path.join(repo, "packages/docs/src/routes/(routes)/components");
  for (const [comp, type] of Object.entries(DAISY_TYPES)) {
    const file = path.join(root, comp, "+page.md");
    if (!fs.existsSync(file)) continue;
    const md = fs.readFileSync(file, "utf8");
    let n = 0;
    for (const sec of md.split(/\n### ~/).slice(1)) {
      const heading = sec.split("\n")[0].trim();
      const code = sec.match(/```html\n([\s\S]*?)```/)?.[1];
      if (!code) continue;
      let html = code
        .replace(/<!--[\s\S]*?-->/g, "")
        .replace(/\$\$/g, "")
        .trim();
      html = html.replace(/\son:\w+=\{[^}]*\}\}?/g, ""); // Svelte handlers in the date picker demo
      if (!html || /\{[#/:@]|=\{|<img|src="\/|<script/i.test(html)) continue;
      const isPicker = type === "calendar" && /date picker/i.test(heading);
      items.push({
        name: `${comp}-${n + 1}`,
        componentType: isPicker ? "date-picker" : type,
        title: heading,
        description: `daisyUI ${comp} example "${heading}". Source: daisyui.com/components/${comp}/`,
        html,
        needsCally: /<calendar-/.test(html),
        sources: [{ path: "index.html", content: html }],
      });
      n++;
    }
  }
  return spread(items, cap, { button: 6, card: 5, "data-table": 3, loader: 6 });
}

// --------------------------------------------------------------------------------------------
// Flowbite (github.com/themesberg/flowbite, MIT): {{< example >}} blocks in the Hugo docs.
const FLOWBITE_TYPES = {
  "components/datepicker": "date-picker",
  "components/accordion": "accordion",
  "components/avatar": "avatar",
  "components/badge": "badge",
  "components/buttons": "button",
  "components/card": "card",
  "components/carousel": "carousel",
  "components/drawer": "drawer",
  "components/dropdowns": "dropdown-menu",
  "components/footer": "footer",
  "components/modal": "dialog",
  "components/navbar": "navbar",
  "components/popover": "popover",
  "components/progress": "loader",
  "components/rating": "rating",
  "components/sidebar": "sidebar",
  "components/spinner": "loader",
  "components/skeleton": "loader",
  "components/stepper": "stepper",
  "components/tables": "data-table",
  "components/tabs": "tabs",
  "components/timeline": "timeline",
  "components/toast": "toast",
  "components/tooltips": "tooltip",
  "forms/checkbox": "checkbox",
  "forms/file-input": "file-upload",
  "forms/input-field": "input",
  "forms/range": "slider",
  "forms/select": "select",
  "forms/textarea": "textarea",
  "forms/toggle": "switch",
  "forms/search-input": "input",
};

export function flowbite(repo, cap = 80) {
  const items = [];
  for (const [doc, type] of Object.entries(FLOWBITE_TYPES)) {
    const file = path.join(repo, "content", `${doc}.md`);
    if (!fs.existsSync(file)) continue;
    const md = fs.readFileSync(file, "utf8");
    const re =
      /(?:^|\n)##+ ([^\n]+)[\s\S]*?\{\{< example([^>]*)>\}\}\n([\s\S]*?)\{\{< \/example >\}\}/g;
    let n = 0;
    for (const m of md.matchAll(re)) {
      const [, heading, attrs, code] = m;
      const html = code.trim();
      // Skip examples with Hugo templating, local images or inline scripts.
      if (!html || /\{\{|<img|src="\/|<script|javascript:|\bhref="\/docs/i.test(html)) continue;
      const wrapClass = attrs.match(/class="([^"]*)"/)?.[1] ?? "";
      const name = `${doc.split("/")[1]}-${n + 1}`;
      items.push({
        name,
        componentType: type,
        title: heading.trim(),
        description: `Flowbite ${doc.split("/")[1].replace(/-/g, " ")} example "${heading.trim()}". Source: flowbite.com/docs/${doc}/`,
        html,
        wrapClass,
        sources: [{ path: "index.html", content: html }],
      });
      n++;
    }
  }
  return spread(items, cap, { "date-picker": 6, button: 6, card: 5, "data-table": 3, loader: 6 });
}
