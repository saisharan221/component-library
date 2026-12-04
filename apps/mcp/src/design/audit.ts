// The dependency-free DOM audit the agent runs on its own rendered page (Playwright
// `page.evaluate`, Chrome DevTools, any console). A Worker cannot render pages, so measuring
// happens in the agent's browser and `check_design` only scores the JSON string this returns.
//
// Authored as a plain string (not a TS function + `.toString()`) so no bundler can inject helpers
// like `__name()` into code that runs in someone else's browser. It lives inside String.raw: no
// template literals, no `${`. Bump AUDIT_VERSION whenever the output shape changes; checks.ts
// reads the same shape (AuditReport).

export const AUDIT_VERSION = "kesai-audit/7";

const SOURCE = String.raw`(() => {
  const VERSION = "kesai-audit/7";
  const W = innerWidth, H = innerHeight;
  const root = document.documentElement;
  const pageW = Math.max(root.scrollWidth, W), pageH = Math.max(root.scrollHeight, H);
  const pageArea = pageW * pageH;
  const all = Array.from(document.body ? document.body.getElementsByTagName("*") : []);
  const MAX = 8000;
  const styles = new Map();
  const st = (el) => { let s = styles.get(el); if (!s) { s = getComputedStyle(el); styles.set(el, s); } return s; };
  const px = (v) => { const n = parseFloat(v); return Number.isFinite(n) ? n : 0; };
  const r1 = (n) => Math.round(n * 10) / 10;
  const per = (a, b) => r1((a / Math.max(b, 1)) * 1000);
  const bump = (m, k, by) => m.set(k, (m.get(k) || 0) + (by === undefined ? 1 : by));
  const top = (m, n) => Array.from(m.entries()).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, c]) => [k, Math.round(c)]);
  const clip = (t, n) => (t || "").trim().replace(/\s+/g, " ").slice(0, n);
  const desc = (el) => {
    if (!el) return "";
    const t = clip(el.innerText || el.getAttribute("aria-label"), 36);
    const cls = typeof el.className === "string" && el.className.trim() ? "." + el.className.trim().split(/\s+/)[0].slice(0, 24) : "";
    return el.tagName.toLowerCase() + (el.id ? "#" + el.id : cls) + (t ? " " + JSON.stringify(t) : "");
  };
  const ex = (arr, el) => { if (arr.length < 3) arr.push(typeof el === "string" ? el : desc(el)); };

  // Colour: normalise any CSS colour syntax (oklch, color-mix, hsl...) through a 1px canvas.
  const cv = document.createElement("canvas"); cv.width = cv.height = 1;
  const cx = cv.getContext("2d", { willReadFrequently: true });
  const ccache = new Map();
  const rgba = (s) => {
    if (!s || s === "transparent" || s === "none") return null;
    if (ccache.has(s)) return ccache.get(s);
    cx.clearRect(0, 0, 1, 1); cx.fillStyle = "rgba(0,0,0,0)"; cx.fillStyle = s; cx.fillRect(0, 0, 1, 1);
    const d = cx.getImageData(0, 0, 1, 1).data;
    const c = d[3] === 0 ? null : { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    ccache.set(s, c); return c;
  };
  const hsl = (c) => {
    const r = c.r / 255, g = c.g / 255, b = c.b / 255;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
    let h = 0;
    if (d) { h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h = (h * 60 + 360) % 360; }
    return { h, s: d ? d / (1 - Math.abs(2 * l - 1)) : 0, l, chroma: d };
  };
  const FAM = [[15, "red"], [40, "orange"], [65, "yellow"], [90, "lime"], [165, "green"], [200, "teal"], [235, "blue"], [262, "indigo"], [300, "violet"], [345, "pink"], [361, "red"]];
  const family = (c) => {
    if (!c || c.a < 0.15) return null;
    const x = hsl(c);
    if (x.chroma < 0.14 || x.s < 0.22 || x.l < 0.1 || x.l > 0.93) return null;
    for (const [lim, name] of FAM) if (x.h < lim) return name;
    return "red";
  };
  const tint = (c) => c && hsl(c).s >= 0.15 && hsl(c).chroma >= 0.03;
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const over = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const effBg = (el) => {
    const layers = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const s = st(n);
      if (s.backgroundImage && s.backgroundImage !== "none" && n !== el) return null;
      const c = rgba(s.backgroundColor);
      if (c) { layers.push(c); if (c.a >= 0.99) break; }
    }
    let bg = { r: 255, g: 255, b: 255, a: 1 };
    for (let i = layers.length - 1; i >= 0; i--) bg = over(layers[i], bg);
    return bg;
  };
  const colorRe = /(rgba?\([^)]*\)|hsla?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|lab\([^)]*\)|lch\([^)]*\)|color\([^)]*\)|#[0-9a-fA-F]{3,8}\b)/g;

  // Visible elements -----------------------------------------------------------------------------
  const skipTag = /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|META|LINK|BR|WBR|IMG|VIDEO|CANVAS|IFRAME|PICTURE|SOURCE|OPTION)$/;
  const QUOTED = "code,pre,samp,kbd,q";
  const visible = [], rects = new Map();
  let revealHidden = 0;
  for (const el of all.slice(0, MAX)) {
    if (skipTag.test(el.tagName) || el instanceof SVGElement) continue;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) continue;
    // Visually hidden (sr-only: a skip link, a table caption): read by assistive tech, not seen.
    if (r.width <= 1 && r.height <= 1) continue;
    // Inside a closed <details> (but not its summary): laid out by Chrome, never shown.
    if (el.closest("details:not([open]) > :not(summary)")) continue;
    const s = st(el);
    if (s.visibility === "hidden") continue;
    if (px(s.opacity) < 0.05) { if (r.width >= 100 && r.height >= 30 && clip(el.textContent, 40).length > 10 && !el.closest("[aria-hidden=true],[hidden],dialog:not([open])")) revealHidden++; continue; }
    visible.push(el); rects.set(el, r);
  }
  const absTop = (el) => rects.get(el).top + scrollY;
  const inFold = (el) => { const r = rects.get(el); return r && r.top + scrollY < H && r.bottom + scrollY > 0; };
  const directText = (el) => { let t = ""; for (const n of el.childNodes) if (n.nodeType === 3) t += n.nodeValue; return t.replace(/\s+/g, " ").trim(); };
  const isHeading = (el) => el && (/^H[1-3]$/.test(el.tagName) || (rects.has(el) && px(st(el).fontSize) >= 24 && px(st(el).fontWeight) >= 500));
  const inTabs = (el) => !!el.closest("[role=tab],[role=tablist],[aria-selected=true],[aria-current],progress,meter,[role=progressbar],[role=slider],nav");
  const words = (t) => (t || "").toLowerCase().match(/[a-z0-9]+/g) || [];
  const inScrollX = (el) => { for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (/auto|scroll/.test(st(a).overflowX)) return true; return false; };

  // Text: type roles, colour, contrast, copy marks -------------------------------------------------
  const SERIF = /serif|playfair|fraunces|garamond|cormorant|lora|newsreader|baskerville|crimson|tiempos|sectra|canela|instrument serif|dm serif|merriweather|caslon|georgia|times|recoleta|ivar|editorial/i;
  const sizes = new Map(), weights = new Map(), fams = new Map();
  const famUse = new Map(), famArea = new Map(), famText = new Map();
  let textChars = 0, smallChars = 0, upperChars = 0, monoChars = 0, headChars = 0, serifHead = 0, tightBody = 0;
  let centered = 0, flush = 0, tightLeading = 0, greyOnTint = 0, italicDisplay = 0, titleCase = 0, titleCands = 0, slogans = 0, arrowLinks = 0;
  let checked = 0, fails = 0, longLines = 0, sepDots = 0, bareDeltas = 0, emoji = 0, eyebrows = 0, indices = 0, paragraphs = 0;
  const worst = [], smallEx = [], eyebrowEx = [], deltaEx = [], emojiEx = [];
  const emojiRe = /\p{Extended_Pictographic}/u;
  const deltaRe = /^[↑↓▲▼↗↘⬆⬇]\s?[+−-]?\d|^[+−-]\d+(?:[.,]\d+)?\s?%$/;
  for (const el of visible) {
    const t = directText(el);
    if (!t) continue;
    const s = st(el), n = t.length, size = r1(px(s.fontSize)), weight = Number(s.fontWeight) || 400;
    const fam0 = (s.fontFamily.split(",")[0] || "").replace(/["']/g, "").trim();
    textChars += n; bump(sizes, size, n); bump(weights, weight, n); bump(fams, fam0, n);
    if (size < 12 && !el.closest("sup,sub,kbd,code,pre,svg")) { smallChars += n; ex(smallEx, size + "px " + JSON.stringify(t.slice(0, 24))); }
    if (/mono|menlo|consolas|courier/i.test(fam0) && !el.closest("code,pre,kbd,samp,table,[role=grid],[role=table]")) monoChars += n;
    if (isHeading(el)) { headChars += n; if (SERIF.test(fam0) && !/sans/i.test(fam0)) serifHead += n; }
    else if (size <= 18 && px(s.letterSpacing) < -0.2 && n > 40) tightBody++;
    const fg = rgba(s.color), f = family(fg);
    if (f) { bump(famText, f, n); bump(famUse, f); }
    const upper = s.textTransform === "uppercase" || (t.length >= 4 && t === t.toUpperCase() && /[A-Z]{3}/.test(t));
    if (upper) upperChars += n;
    // eyebrow / kicker: short label right above a heading
    const next = el.nextElementSibling || (el.parentElement && el.parentElement.children.length <= 2 ? el.parentElement.nextElementSibling : null);
    if (n <= 40 && !isHeading(el) && next && isHeading(next)) {
      const kicker = upper || px(s.letterSpacing) >= 0.05 * px(s.fontSize) || /^(\d{1,2}\s*[\/.)—–-]|[—–-]\s|\(\d)/.test(t);
      if (kicker) { eyebrows++; ex(eyebrowEx, el); }
    }
    if (/^0\d(\s|$|\s*[\/.—–-])/.test(t) && n <= 40) indices++;
    if (!el.closest(QUOTED)) sepDots += Math.max(0, (t.match(/[·•∙]/g) || []).length - (/^[·•∙]/.test(t) ? 1 : 0));
    if (deltaRe.test(t) && f && !rgba(s.backgroundColor) && !(el.parentElement && rgba(st(el.parentElement).backgroundColor) && rects.get(el.parentElement).height <= 32)) { bareDeltas++; ex(deltaEx, el); }
    if (emojiRe.test(t) && el.closest("h1,h2,h3,h4,h5,h6,button,a,label,th,summary,legend,nav,[role=button],[role=tab]")) { emoji++; ex(emojiEx, el); }
    if (el.tagName === "P" && words(t).length >= 20) paragraphs++;
    if (s.textAlign === "center" && n > 20) centered += n;
    const rr = rects.get(el);
    if (n > 20 && (rr.left < 6 || rr.right > W - 6) && rr.width < W - 12 && !inScrollX(el)) flush++;
    if (el.tagName === "P" && n > 80 && px(s.lineHeight) > 0 && px(s.lineHeight) / px(s.fontSize) < 1.3) tightLeading++;
    if (isHeading(el) && s.fontStyle === "italic") italicDisplay++;
    if (el.closest("h1,h2,h3,button,[role=button]")) {
      const ws = t.split(/\s+/).filter((w) => /^[A-Za-z]{3,}/.test(w));
      if (ws.length >= 3) { titleCands++; if (ws.every((w) => /^[A-Z]/.test(w))) titleCase++; }
    }
    if (isHeading(el) && /^[A-Z][\w' ]{2,24}\.\s+[A-Z][\w' ]{2,24}\.?$/.test(t)) slogans++;
    if (el.closest("a,button") && /(→|›|»|->)\s*$/.test(t)) arrowLinks++;
    if ((el.tagName === "P" || el.tagName === "LI") && n >= 120 && rects.get(el).width / (px(s.fontSize) * 0.5) > 90) longLines++;
    if (fg && !el.closest("[disabled],[aria-disabled=true]")) {
      const bg = effBg(el);
      if (bg) {
        checked++;
        const v = ratio(over(fg, bg), bg);
        if (v < (size >= 24 || (size >= 18.6 && weight >= 700) ? 3 : 4.5)) { fails++; worst.push({ t: t.slice(0, 28), r: r1(v), px: size }); }
        if (!f && tint(bg) && hsl(fg).s < 0.12 && hsl(bg).l > 0.15 && hsl(bg).l < 0.97) greyOnTint++;
      }
    }
  }
  worst.sort((a, b) => a.r - b.r);

  // Heading blocks: subtitle stacks and echoes ---------------------------------------------------
  let subStacks = 0, echoes = 0, twoTone = 0, accentWord = 0, explainers = 0; const subEx = [], explEx = [];
  for (const h of visible.filter((el) => /^H[1-3]$/.test(el.tagName))) {
    const hw = new Set(words(h.innerText).filter((w) => w.length > 3));
    let subs = 0;
    for (let sib = h.nextElementSibling; sib && !/^H[1-6]$/.test(sib.tagName) && subs < 4; sib = sib.nextElementSibling) {
      if (!rects.has(sib) || sib.matches("button,a[href],input,table,ul,ol,img,svg,canvas,figure") || sib.querySelector("button,a[href],input,table,ul,ol,img,svg,canvas")) break;
      const tw = words(sib.innerText);
      if (!tw.length || tw.length > 60) break;
      if (!subs && h.tagName !== "H1" && tw.length >= 5 && tw.length <= 30 && Array.from(sib.children).every((c) => st(c).display.startsWith("inline"))) { explainers++; ex(explEx, h); }
      subs++;
      if (hw.size >= 2 && tw.filter((w) => hw.has(w)).length / hw.size >= 0.6) { echoes++; ex(subEx, h); }
    }
    if (subs >= 2) { subStacks++; ex(subEx, h); }
    const spans = Array.from(h.children).filter((c) => rects.has(c) && directText(c));
    if (spans.length && spans.some((c) => st(c).color !== st(h).color) && !spans.some((c) => family(rgba(st(c).color)))) twoTone++;
    if (spans.some((c) => !rgba(st(c).backgroundColor) && ((family(rgba(st(c).color)) && st(c).color !== st(h).color) || (st(c).fontStyle === "italic" && st(h).fontStyle !== "italic") || /gradient/.test(st(c).backgroundImage)))) accentWord++;
  }

  // Surfaces: colour, gradients, effects, radius, spacing, frames, marks -------------------------
  const radii = new Map(), spacing = new Map(), shadowSet = new Set(), gradFams = new Set();
  let surfaces = 0, pills = 0, shadows = 0, glows = 0, glass = 0, textGlow = 0, blobs = 0, patternBg = 0, gradN = 0, gradArea = 0, gradText = 0, gradPurple = false;
  let borderShadow = 0, hardShadows = 0, loops = 0;
  let infinite = 0, entrance = 0, slowT = 0, statusDots = 0, bareDots = 0, stripes = 0, hairlines = 0, iconTiles = 0, steppers = 0, badges = 0, rowBadges = 0, hypePills = 0, bulletIcons = 0;
  const badgeFams = new Set(), dotEx = [], stripeEx = [], tileEx = [], badgeEx = [];
  const frames = new Set();
  const shapeEls = new Map();
  const HYPE = /^(new|beta|alpha|pro|hot|soon|coming soon|preview|v\d[\w.]*|ai|✨.*)$/i;
  for (const el of visible) {
    const s = st(el), r = rects.get(el), area = r.width * r.height;
    const bg = rgba(s.backgroundColor), bgF = family(bg);
    if (bgF) { bump(famArea, bgF, area); bump(famUse, bgF); }
    const bw = [px(s.borderTopWidth), px(s.borderRightWidth), px(s.borderBottomWidth), px(s.borderLeftWidth)];
    const bc = [s.borderTopColor, s.borderRightColor, s.borderBottomColor, s.borderLeftColor].map(rgba);
    const side = (i) => bw[i] >= 1 && bc[i] && bc[i].a >= 0.08 && s.borderStyle !== "none";
    const allSides = side(0) && side(1) && side(2) && side(3);
    const ring = /(^|,\s*)(rgba?\([^)]*\)\s+)?0px 0px 0px [0-9.]+px/.test(s.boxShadow);
    for (let i = 0; i < 4; i++) if (side(i)) { const f = family(bc[i]); if (f) bump(famUse, f); }
    // one coloured side (left/right/top) thicker than the rest: the accent stripe
    for (const [i, j] of [[3, 1], [1, 3], [0, 2]]) {
      if (bw[i] >= 2 && bw[i] <= 8 && family(bc[i]) && (!side(j) || bw[j] < bw[i]) && r.height >= 20 && r.width >= 40 && !inTabs(el)) { stripes++; ex(stripeEx, el); break; }
    }
    if (r.height <= 3 && r.width >= 24 && (bgF || /gradient/.test(s.backgroundImage)) && !inTabs(el) && el.tagName !== "HR") hairlines++;
    const rad = px(s.borderTopLeftRadius);
    const surface = !!(bg || allSides || ring || s.boxShadow !== "none");
    if (surface && r.width >= 24 && r.height >= 16) {
      surfaces++;
      const pill = rad >= Math.min(r.width, r.height) / 2 - 1;
      if (pill) pills++; else bump(radii, Math.round(rad));
      // Role (full-width bars are structure, not shapes)
      const ctl = el.matches("a,button,input,select,textarea,[role=button],[role=tab]") && r.height <= 56 && r.width <= 420;
      const role = r.width >= 0.9 * W ? "" : ctl ? "control" : r.width >= 120 && r.height >= 48 ? "container" : "";
      shapeEls.set(el, [Math.round(rad), pill, role]);
    }
    const dataEl = el.matches("table,[role=table],[role=grid],ul,ol,[role=list]");
    if ((allSides || ring || (s.boxShadow !== "none" && bg)) && r.width >= 160 && r.height >= (dataEl ? 36 : 64) && !/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(el.tagName)) frames.add(el);
    const txt = clip(el.innerText, 60);
    // tiny filled circles: status dots
    if (r.width >= 4 && r.width <= 12 && Math.abs(r.width - r.height) <= 1 && rad >= r.width / 2 - 1 && bg && !el.textContent.trim() && !el.children.length) {
      statusDots++;
      const label = clip(el.parentElement && el.parentElement.innerText, 40);
      if (!label && !el.getAttribute("aria-label") && !el.getAttribute("title")) bareDots++;
      ex(dotEx, el.parentElement || el);
    }
    if (r.width >= 18 && r.width <= 44 && Math.abs(r.width - r.height) <= 2 && rad >= r.width / 2 - 1 && /^\d{1,2}$/.test(txt) && (bg || allSides)) steppers++;
    // icon in a tinted square / ringed circle
    if (r.width >= 26 && r.width <= 64 && Math.abs(r.width - r.height) <= 2 && rad >= 6 && !txt && el.querySelector("svg,img,i,[class*=icon]") && (tint(bg) || (allSides && family(bc[0])))) {
      const pbg = el.parentElement ? effBg(el.parentElement) : null;
      if (!bg || !pbg || Math.abs(lum(over(bg, pbg)) - lum(pbg)) > 0.003 || allSides) { iconTiles++; ex(tileEx, el.parentElement || el); }
    }
    if (el.tagName === "LI" && Array.from(el.children).some((c) => { const cr = rects.get(c); return cr && cr.width <= 28 && Math.abs(cr.width - cr.height) <= 2 && rgba(st(c).backgroundColor) && c.querySelector("svg"); })) bulletIcons++;
    // badges / pills with short static text
    if (r.height <= 28 && r.height >= 14 && r.width > r.height + 6 && txt && txt.length <= 24 && (bg || allSides) && rad >= 4 && !el.matches("button,a,[role=button],input") && !el.querySelector("button,input")) {
      badges++;
      const bf = bgF || family(rgba(s.color)) || (allSides && family(bc[0]));
      if (bf) badgeFams.add(bf);
      if (el.closest("tr,[role=row],li")) rowBadges++;
      if (HYPE.test(txt)) hypePills++;
      ex(badgeEx, el);
    }
    // gradients, patterns, glow
    if (s.backgroundImage && s.backgroundImage.indexOf("gradient(") >= 0) {
      const size0 = px((s.backgroundSize || "").split(" ")[0]);
      if ((/radial-gradient/.test(s.backgroundImage) && size0 > 0 && size0 <= 48) || (/linear-gradient/.test(s.backgroundImage) && size0 > 0 && size0 <= 80 && /repeat/.test(s.backgroundRepeat))) patternBg++;
      else {
        gradN++; gradArea += area;
        const clipText = s.backgroundClip === "text" || s.webkitBackgroundClip === "text";
        if (clipText) gradText++;
        const fs = new Set();
        for (const m of s.backgroundImage.match(colorRe) || []) { const f = family(rgba(m)); if (f) { fs.add(f); gradFams.add(f); } }
        for (const f of fs) { bump(famUse, f); bump(famArea, f, area / fs.size); }
        if ((fs.has("indigo") || fs.has("violet") || (fs.has("pink") && fs.has("blue"))) && fs.size >= 2 && (clipText || area >= 4000)) gradPurple = true;
      }
    }
    if (s.boxShadow && s.boxShadow !== "none") {
      shadows++; shadowSet.add(s.boxShadow);
      const blurs = s.boxShadow.split(/,(?![^(]*\))/).map((part) => (part.replace(colorRe, "").match(/-?\d+(?:\.\d+)?px/g) || []).map(px));
      if (allSides && r.width >= 120 && blurs.some((b) => (b[2] || 0) >= 16)) borderShadow++;
      if (blurs.some((b) => (b[2] || 0) === 0 && (Math.abs(b[0] || 0) >= 3 || Math.abs(b[1] || 0) >= 3) && !(b[3] > 0 && !b[0] && !b[1]))) hardShadows++;
      for (const part of s.boxShadow.split(/,(?![^(]*\))/)) {
        const c = rgba((part.match(colorRe) || [])[0]);
        const nums = (part.replace(colorRe, "").match(/-?\d+(?:\.\d+)?px/g) || []).map(px);
        if (c && family(c) && c.a >= 0.2 && (nums[2] || 0) >= 8) { glows++; break; }
      }
    }
    if (/blur\((\d+)/.test(s.filter) && px(s.filter.split("blur(")[1]) >= 16 && area >= 10000 && (bgF || /gradient/.test(s.backgroundImage))) blobs++;
    if (s.textShadow && s.textShadow !== "none" && family(rgba((s.textShadow.match(colorRe) || [])[0]))) textGlow++;
    if (/blur\(/.test(s.backdropFilter || s.webkitBackdropFilter || "")) glass++;
    if (s.animationName !== "none") {
      if (s.animationIterationCount === "infinite") {
        const busy = el.closest("[aria-busy=true],[role=progressbar],[role=status]") || /spin|rotat|loader|progress/i.test(s.animationName);
        if (!busy) { loops++; if (r.width > 48) infinite++; }
      }
      else entrance++;
    }
    if (/^(A|BUTTON)$/.test(el.tagName) && Math.max(0, ...s.transitionDuration.split(",").map((d) => px(d) * (d.indexOf("ms") >= 0 ? 1 : 1000))) > 400) slowT++;
    for (const k of ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "marginTop", "marginBottom", "rowGap", "columnGap"]) {
      const v = Math.round(px(s[k])); if (v > 0 && v < 200) bump(spacing, v);
    }
  }

  // Frames: frame inside a frame, carded share, one field per card -------------------------------
  let nested = 0, nestedData = 0, fieldCards = 0, cardedArea = 0; const nestedEx = [];
  const frameParent = (el) => { let a = el.parentElement; while (a && !frames.has(a)) a = a.parentElement; return a; };
  for (const el of frames) {
    const a = frameParent(el), re = rects.get(el);
    if (!a) { if (re.width * re.height < 0.85 * pageW * H) cardedArea += re.width * re.height; }
    if (el.querySelectorAll("input,select,textarea,[role=switch],[role=checkbox]").length === 1 && re.height <= 200) fieldCards++;
    if (!a) continue;
    const ra = rects.get(a);
    if (ra.width * ra.height > 0.85 * pageW * H || re.width < 0.5 * ra.width) continue;
    const data = el.matches("table,[role=table],[role=grid],ul,ol,[role=list]") || !!el.querySelector(":scope > table, :scope > [role=table], :scope > [role=grid], :scope > ul, :scope > ol, :scope > div > table");
    nested++; if (data) nestedData++;
    ex(nestedEx, desc(el) + " in " + desc(a));
  }
  const mainEl = document.querySelector("main,[role=main]") || document.body;
  const mr = mainEl.getBoundingClientRect();

  // Rows of same-size cards, and dead bands inside them ----------------------------------------
  const grids = []; let deadBand = 0, deadPx = 0;
  for (const p of visible) {
    const kids = Array.from(p.children).filter((k) => rects.has(k));
    if (kids.length < 3) continue;
    const cards = kids.filter((k) => { const s = st(k), r = rects.get(k); return r.width * r.height >= 8000 && px(s.borderTopLeftRadius) >= 4 && (frames.has(k) || rgba(s.backgroundColor) || s.boxShadow !== "none"); });
    if (cards.length < 3) continue;
    const r0 = rects.get(cards[0]);
    const same = cards.filter((k) => { const r = rects.get(k); return Math.abs(r.width - r0.width) <= 4 && Math.abs(r.height - r0.height) <= 4; });
    if (same.length < 3) continue;
    const icon = same.filter((k) => k.querySelector("svg,img")).length >= same.length - 1;
    const big = same.filter((k) => Array.from(k.querySelectorAll("*")).some((d) => rects.has(d) && (px(st(d).fontSize) >= 20 || /^H[2-4]$/.test(d.tagName)) && /\d/.test(directText(d)) && /^[\s$€£¥%+\-−0-9.,:kKmMbB]+$/.test(directText(d)))).length >= same.length - 1;
    for (const k of same) {
      const kr = rects.get(k); if (kr.height < 120) continue;
      const spans = Array.from(k.querySelectorAll("*")).filter((d) => rects.has(d) && d.children.length === 0 && (directText(d) || d.tagName === "svg")).map((d) => [rects.get(d).top, rects.get(d).bottom]).sort((a, b) => a[0] - b[0]);
      let cur = kr.top + px(st(k).paddingTop), gap = 0;
      for (const [a, b] of spans) { gap = Math.max(gap, a - cur); cur = Math.max(cur, b); }
      gap = Math.max(gap, kr.bottom - px(st(k).paddingBottom) - cur);
      if (gap / kr.height > deadBand) { deadBand = gap / kr.height; deadPx = gap; }
    }
    grids.push({ el: p, n: same.length, w: Math.round(r0.width), h: Math.round(r0.height), kind: big ? "kpi" : icon ? "feature" : "card", fold: inFold(p) });
    if (grids.length >= 8) break;
  }

  // Buttons -------------------------------------------------------------------------------------
  const btns = visible.filter((el) => {
    if (el.matches("button,[role=button],input[type=submit],input[type=button]")) return true;
    if (el.tagName !== "A") return false;
    const s = st(el);
    return !!(rgba(s.backgroundColor) || px(s.borderTopWidth) >= 1) && px(s.paddingLeft) >= 8 && s.display !== "inline";
  });
  let maxWords = 0, unnamed = 0, pairs = 0; const long = [];
  const label = (b) => clip(b.getAttribute("aria-label") || b.innerText || b.value || b.title, 60);
  for (const b of btns) {
    // Key hints (⌘ K) aren't words of the label.
    let shown = b.innerText || b.value || "";
    for (const k of b.querySelectorAll("kbd")) shown = shown.replace(k.innerText, " ");
    const l = label(b), vis = clip(shown, 80);
    if (!l) { unnamed++; continue; }
    const n = vis ? vis.split(" ").length : 0;
    maxWords = Math.max(maxWords, n);
    if (n > 4 || /[.!]$/.test(vis)) { if (long.length < 4) long.push(l); }
  }
  const generic = /^(get started|learn more|try (it )?(for )?free|start (for )?free|book a demo|see how it works)$/i;
  const btnText = btns.map((b) => clip(b.innerText, 30).toLowerCase());
  if (btnText.filter((t) => generic.test(t)).length >= 2) pairs = btnText.filter((t) => generic.test(t)).length;

  // Numeric table cells -------------------------------------------------------------------------
  let numeric = 0, tabular = 0, mixedCols = 0;
  const numRe = /^[-+−]?[$€£¥]?\s?\d[\d,.\s]*\s?(?:%|[kKmMbB]|ms|s|x)?$/;
  for (const t of document.querySelectorAll("table,[role=table],[role=grid]")) {
    const cols = new Map();
    const rows = t.matches("table") ? t.querySelectorAll("tr") : t.querySelectorAll("[role=row]");
    for (const row of rows) {
      const cells = row.matches("tr") ? Array.from(row.children) : Array.from(row.querySelectorAll("[role=cell],[role=gridcell],[role=columnheader],[role=rowheader]"));
      cells.forEach((c, i) => {
        const txt = clip(c.innerText, 30);
        if (!txt || txt.length > 20 || !numRe.test(txt)) return;
        numeric++;
        const s = st(c), inner = c.querySelector("*") ? st(c.querySelector("*")) : s;
        if (/tabular-nums/.test(s.fontVariantNumeric + " " + inner.fontVariantNumeric) || /tnum/.test(s.fontFeatureSettings + inner.fontFeatureSettings) || /mono|menlo|consolas|courier/i.test(s.fontFamily)) tabular++;
        const ta = s.textAlign, al = ta === "start" || ta === "left" ? "start" : ta === "end" || ta === "right" ? "end" : ta;
        const set = cols.get(i) || new Set(); set.add(s.display.indexOf("flex") >= 0 ? al + ":" + s.justifyContent : al); cols.set(i, set);
      });
    }
    for (const set of cols.values()) if (set.size > 1) mixedCols++;
  }

  // Targets -------------------------------------------------------------------------------------
  const interactive = visible.filter((el) => el.matches("a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=link],[role=checkbox],[role=switch],[role=tab],[role=menuitem],[tabindex]:not([tabindex='-1'])"));
  let under24 = 0, under44 = 0; const targetEx = [];
  for (const el of interactive) {
    const r = rects.get(el), s = st(el);
    const inline = el.tagName === "A" && s.display === "inline" && clip(el.parentElement && el.parentElement.innerText, 400).length > clip(el.innerText, 400).length + 10;
    if (inline || ((el.type === "checkbox" || el.type === "radio") && el.closest("label"))) continue;
    if (r.width < 24 || r.height < 24) { under24++; ex(targetEx, Math.round(r.width) + "×" + Math.round(r.height) + " " + desc(el)); }
    else if (r.width < 44 || r.height < 44) under44++;
  }

  // Copy ----------------------------------------------------------------------------------------
  // The page's own voice: quoted or literal text (q, code, samp, kbd, pre) is left out, so a page
  // that quotes examples of generated copy isn't scored as writing it.
  let text = (document.body ? document.body.innerText : "").slice(0, 200000);
  for (const q of document.querySelectorAll(QUOTED)) {
    if (q.parentElement && q.parentElement.closest(QUOTED)) continue;
    const qt = q.innerText;
    if (qt) text = text.replace(qt, " ");
  }
  const low = text.toLowerCase();
  const HYPEW = ["unlock", "supercharge", "seamless", "effortless", "elevate", "revolutioniz", "game-changer", "game changer", "all-in-one", "next-level", "streamline", "empower", "cutting-edge", "harness the power", "to the next level", "blazing fast", "lightning fast", "transform your", "robust", "delve", "world-class", "reimagin", "in today's", "fast-paced", "not just", "look no further", "say goodbye to"];
  const FAKE = ["lorem ipsum", "john doe", "jane doe", "acme", "your company", "company name", "$xx", "xx%", "welcome back", "trusted by", "loved by", "join thousands", "10,000+", "10k+", "99.9%"];
  const wordCount = Math.max(1, (low.match(/[a-z]+/g) || []).length);
  const copy = {
    hype: HYPEW.filter((p) => low.indexOf(p) >= 0),
    fake: FAKE.filter((p) => low.indexOf(p) >= 0),
    emDash: per((text.match(/—/g) || []).length, wordCount),
    words: wordCount,
  };

  // Icons, imagery, page templates --------------------------------------------------------------
  const svgs = Array.from(document.querySelectorAll("svg")).filter((g) => { const r = g.getBoundingClientRect(); return r.width > 0 && r.width <= 40; });
  const cls = (g) => (g.getAttribute("class") || "") + " " + (g.getAttribute("data-icon") || "");
  const sparkles = svgs.filter((g) => /sparkle|wand|magic/i.test(cls(g))).length + (text.match(/✨|🪄/g) || []).length;
  const bigImages = Array.from(document.querySelectorAll("img,picture,video")).filter((m) => { const r = m.getBoundingClientRect(); return r.width * r.height >= 0.15 * W * H; }).length;
  const bodyBg = effBg(document.body) || { r: 255, g: 255, b: 255, a: 1 };
  const bx = hsl(bodyBg);
  const warmNeutral = bx.h >= 20 && bx.h <= 60 && bx.s >= 0.12 && bx.l >= 0.84 && bx.l <= 0.97;
  const heads = Array.from(document.querySelectorAll("h1,h2,h3")).map((h) => h.innerText.toLowerCase());
  const has = (re) => re.test(low);
  const logoStrip = visible.some((p) => { const k = Array.from(p.children).filter((c) => rects.has(c) || c.tagName === "IMG" || c.tagName === "svg"); return k.length >= 5 && k.every((c) => c.tagName === "IMG" || c.tagName === "svg" || c.querySelector("img,svg")) && k.every((c) => !clip(c.innerText, 2)); });
  const firstFold = visible.filter(inFold);
  const pillEl = firstFold.find((el) => { const r = rects.get(el), s = st(el); return r.height <= 34 && px(s.borderTopLeftRadius) >= r.height / 2 - 1 && (rgba(s.backgroundColor) || px(s.borderTopWidth) >= 1) && clip(el.innerText, 80).length > 6 && !el.matches("button,a,[role=button],input"); }), heroPill = !!pillEl;
  const landing = [
    heroPill, btns.filter(inFold).length >= 2, logoStrip, grids.some((g) => g.kind === "feature"),
    has(/most popular|per month|\/mo\b/), !!document.querySelector("details,summary") || heads.some((h) => /faq|frequently asked/.test(h)),
    has(/testimonial|what (our )?(customers|users) say|“/), gradText > 0 || gradPurple,
  ].filter(Boolean).length;
  const dashboard = [
    has(/welcome back/), grids.some((g) => g.kind === "kpi" && g.n === 4), iconTiles >= 3 && grids.some((g) => g.kind === "kpi"),
    bareDeltas >= 2, heads.some((h) => /recent activity/.test(h)), has(/upgrade to pro|upgrade plan/), has(/john doe|jane doe/),
  ].filter(Boolean).length;

  // First viewport: does the main job show up before decoration? ---------------------------------
  const foldBtns = btns.filter(inFold);
  const filled = foldBtns.filter((b) => { const c = rgba(st(b).backgroundColor); return c && c.a > 0.5 && !!(family(c) || lum(c) < 0.06 || lum(c) > 0.9); });
  let summaryH = 0, gradFold = 0;
  for (const g of grids) if (g.fold && g.kind !== "card") { const r = rects.get(g.el); summaryH = Math.max(summaryH, Math.min(r.bottom + scrollY, H) - Math.max(r.top + scrollY, 0)); }
  for (const el of firstFold) { if (st(el).backgroundImage.indexOf("gradient(") >= 0) { const r = rects.get(el); gradFold = Math.max(gradFold, (Math.min(r.bottom + scrollY, H) - Math.max(r.top + scrollY, 0)) * Math.min(r.width, W)); } }
  const work = interactive.filter((el) => !el.closest("nav,header,footer,aside,[role=navigation],[role=banner],[role=complementary]"));
  const firstControlY = Math.round(Math.min(pageH, ...work.map(absTop)));

  // Focus visibility (last: it moves focus) ------------------------------------------------------
  const snap = (el) => { const s = getComputedStyle(el); return [s.outlineStyle, s.outlineWidth, s.outlineColor, s.boxShadow, s.borderTopColor, s.backgroundColor, s.textDecorationLine].join("|"); };
  const prev = document.activeElement, sx = scrollX, sy = scrollY;
  let tested = 0, noRing = 0, fv = false; const focusEx = [];
  for (const el of interactive.slice(0, 40)) {
    const parent = el.parentElement, b0 = snap(el), p0 = parent ? snap(parent) : "";
    el.focus({ preventScroll: true });
    if (document.activeElement !== el) continue;
    tested++;
    if (el.matches(":focus-visible")) fv = true;
    if (snap(el) === b0 && (!parent || snap(parent) === p0)) { noRing++; ex(focusEx, el); }
    el.blur();
  }
  if (prev && prev.focus) prev.focus({ preventScroll: true });
  scrollTo(sx, sy);

  // Overlap, occlusion and clipping ---------------------------------------------------------------
  // Evidence uses short CSS paths and page-coordinate rects [x,y w×h] so the agent can find the node.
  const esc = (v) => (window.CSS && CSS.escape ? CSS.escape(v) : v);
  const sel = (el) => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== document.body && n !== root && parts.length < 4; n = n.parentElement) {
      let p = n.tagName.toLowerCase();
      if (n.id) { parts.unshift(p + "#" + esc(n.id).slice(0, 32)); break; }
      const c = typeof n.className === "string" && n.className.trim() ? n.className.trim().split(/\s+/)[0] : "";
      if (c) p += "." + esc(c).slice(0, 28);
      else if (n.parentElement) { const same = Array.from(n.parentElement.children).filter((k) => k.tagName === n.tagName); if (same.length > 1) p += ":nth-of-type(" + (same.indexOf(n) + 1) + ")"; }
      parts.unshift(p);
    }
    return parts.join(" > ") || el.tagName.toLowerCase();
  };
  const box = (r) => "[" + Math.round(r.left + scrollX) + "," + Math.round(r.top + scrollY) + " " + Math.round(r.width) + "×" + Math.round(r.height) + "]";
  const at = (el) => sel(el) + " " + box(el.getBoundingClientRect());
  const ex2 = (arr, s) => { if (arr.length < 3) arr.push(s.slice(0, 220)); };
  const LAYER = "dialog[open],[role=dialog],[role=alertdialog],[aria-modal=true],[role=menu],[role=menubar] [aria-expanded=true]+*,[role=listbox],[role=tooltip],[popover],[data-state=open],[data-open],[data-headlessui-state~=open],[class*=dropdown],[class*=popover],[class*=tooltip],[class*=toast],[class*=menu-panel]";
  const layerSet = new Set();
  for (const t of document.querySelectorAll("[aria-expanded=true]")) {
    for (const id of ((t.getAttribute("aria-controls") || "") + " " + (t.getAttribute("aria-owns") || "")).split(/\s+/)) { const n = id && document.getElementById(id); if (n) layerSet.add(n); }
    const sib = t.nextElementSibling; if (sib && /absolute|fixed/.test(st(sib).position)) layerSet.add(sib);
  }
  const layered = (el) => { for (let n = el; n && n.nodeType === 1; n = n.parentElement) if (layerSet.has(n)) return true; return !!el.closest(LAYER); };
  const pinned = (el) => { for (let n = el; n && n.nodeType === 1 && n !== root; n = n.parentElement) { const p = st(n).position; if (p === "fixed" || p === "sticky") return n; } return null; };
  const rotated = (el, stop) => { for (let n = el; n && n !== stop && n.nodeType === 1; n = n.parentElement) { const t = st(n).transform; if (/matrix3d/.test(t)) return true; const m = /matrix\(([^)]+)\)/.exec(t); if (m) { const v = m[1].split(",").map(Number); if (Math.abs(v[1]) > 0.01 || Math.abs(v[2]) > 0.01) return true; } } return false; };
  const placed = (el, stop) => { for (let n = el; n && n !== stop && n.nodeType === 1; n = n.parentElement) if (/absolute|fixed/.test(st(n).position)) return true; return false; };
  const circle = (el) => { const r = el.getBoundingClientRect(); return px(st(el).borderTopLeftRadius) >= Math.min(r.width, r.height) / 2 - 1 && Math.abs(r.width - r.height) <= 4; };
  const pseudoPaint = (el) => { for (const p of ["::before", "::after"]) { const ps = getComputedStyle(el, p); if (ps.content !== "none" && ps.content !== "normal") { const c = rgba(ps.backgroundColor); if ((c && c.a >= 0.35) || ps.backgroundImage !== "none") return true; } } return false; };
  const paints = (el) => {
    if (el instanceof SVGElement || /^(IMG|VIDEO|CANVAS|IFRAME|INPUT|SELECT|TEXTAREA|PICTURE)$/.test(el.tagName)) return true;
    const s = st(el), c = rgba(s.backgroundColor);
    return !!((c && c.a >= 0.35) || (s.backgroundImage && s.backgroundImage !== "none") || pseudoPaint(el));
  };
  // The part of an element that can show: its box cut by every overflow-clipping ancestor.
  const vrCache = new Map();
  const visRect = (el) => {
    if (vrCache.has(el)) return vrCache.get(el);
    const r = el.getBoundingClientRect();
    let l = r.left, t = r.top, rr = r.right, b = r.bottom;
    for (let n = el.parentElement; n && n !== root && n !== document.body; n = n.parentElement) {
      const ns = st(n);
      if (ns.overflowX === "visible" && ns.overflowY === "visible" && ns.clipPath === "none") continue;
      const q = n.getBoundingClientRect();
      if (ns.overflowX !== "visible" || ns.clipPath !== "none") { l = Math.max(l, q.left); rr = Math.min(rr, q.right); }
      if (ns.overflowY !== "visible" || ns.clipPath !== "none") { t = Math.max(t, q.top); b = Math.min(b, q.bottom); }
    }
    const out = rr - l >= 1 && b - t >= 1 ? { left: l, top: t, right: rr, bottom: b, width: rr - l, height: b - t, whole: l === r.left && t === r.top && rr === r.right && b === r.bottom } : null;
    vrCache.set(el, out); return out;
  };
  const lineRects = new Map();
  const glyphs = (el) => {
    let out = lineRects.get(el);
    if (out) return out;
    out = [];
    for (const n of el.childNodes) {
      if (n.nodeType !== 3 || !n.nodeValue.trim()) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      for (const q of rg.getClientRects()) if (q.width >= 4 && q.height >= 4 && out.length < 12) out.push(q);
    }
    lineRects.set(el, out); return out;
  };

  // 1) Text covered by something else: sample points on each text line with elementFromPoint,
  // scrolling in half-viewport steps. Pointer-events are forced on so decorative overlays count.
  const occl = new Map(), occlEx = [], floatingBars = new Set();
  let sampled = 0;
  const shown = (el) => !el.checkVisibility || el.checkVisibility({ visibilityProperty: true, opacityProperty: true });
  const textEls = visible.filter((el) => directText(el).length >= 2 && shown(el) && visRect(el) && !pinned(el) && !layered(el)).slice(0, 1500);
  const maxY = Math.max(0, Math.min(pageH - H, H * 8));
  const steps = []; for (let y = 0; y < maxY; y += Math.round(H / 2)) steps.push(y); steps.push(maxY);
  const stepOf = (el) => { const y = absTop(el); let best = 0, d = Infinity; steps.forEach((s, i) => { const k = y - s; if (k >= 0 && k < H) { const dd = Math.abs(k - H * 0.4); if (dd < d) { d = dd; best = i; } } }); return d === Infinity ? -1 : best; };
  const byStep = steps.map(() => []);
  for (const el of textEls) { const i = stepOf(el); if (i >= 0) byStep[i].push(el); }
  const force = document.createElement("style");
  force.textContent = "*,*::before,*::after{pointer-events:auto!important;scroll-behavior:auto!important}";
  (document.head || root).appendChild(force);
  const sx0 = scrollX, sy0 = scrollY;
  try {
    steps.forEach((y, i) => {
      if (!byStep[i].length) return;
      scrollTo(0, y);
      lineRects.clear();
      for (const el of byStep[i]) {
        let pts = 0, hit = 0, by = null;
        // Only sample where the text can show: inside every clipping ancestor (ellipsis, line-clamp).
        let cl = 0, ct = 0, cr = W, cb = H;
        for (let n = el; n && n !== root && n !== document.body; n = n.parentElement) {
          const ns = st(n);
          if (ns.overflowX !== "visible" || ns.overflowY !== "visible") { const b = n.getBoundingClientRect(); if (ns.overflowX !== "visible") { cl = Math.max(cl, b.left); cr = Math.min(cr, b.right); } if (ns.overflowY !== "visible") { ct = Math.max(ct, b.top); cb = Math.min(cb, b.bottom); } }
        }
        for (const q of glyphs(el).slice(0, 4)) {
          for (const f of [0.2, 0.5, 0.8]) {
            const x = q.left + q.width * f, yy = q.top + q.height / 2;
            if (x < Math.max(1, cl + 1) || yy < Math.max(1, ct + 1) || x > Math.min(W, cr) - 1 || yy > Math.min(H, cb) - 1) continue;
            pts++;
            const h = document.elementFromPoint(x, yy);
            if (!h || h === el || el.contains(h) || h.contains(el)) continue;
            // Walk from the hit up to the shared ancestor: does anything on that path paint here?
            let o = null;
            for (let n = h; n && !n.contains(el); n = n.parentElement) {
              if (paints(n)) { o = n; break; }
              if (directText(n) && glyphs(n).some((g) => x >= g.left && x <= g.right && yy >= g.top && yy <= g.bottom)) { o = n; break; }
            }
            if (!o || layered(o)) continue;
            let op = 1; for (let n = o; n && n.nodeType === 1; n = n.parentElement) op *= px(st(n).opacity);
            if (op < 0.3) continue; // a faint wash, text still reads
            const pin = pinned(o);
            if (pin) {
              const pr = pin.getBoundingClientRect(), mid = (pr.top + pr.bottom) / 2;
              // A bar anchored to a viewport edge only hides what can never scroll out from under it
              // (first or last screen); a bar floating mid-screen covers whatever passes under it.
              const anchored = pr.top <= 8 || pr.bottom >= H - 8 || pr.height >= H * 0.6;
              if (anchored && !((i === 0 && mid < H / 2) || (i === steps.length - 1 && mid >= H / 2))) continue;
              if (!anchored) floatingBars.add(pin);
            }
            let host = el; while (host && !paints(host)) host = host.parentElement;
            if (host && circle(host) && circle(o)) continue; // stacked avatars
            hit++; by = o;
          }
        }
        sampled += pts;
        if (hit && pts && hit / pts >= 0.25) occl.set(el, by);
      }
    });
  } finally {
    force.remove();
    scrollTo(sx0, sy0);
    lineRects.clear();
  }
  for (const [el, o] of occl) ex2(occlEx, sel(el) + " " + JSON.stringify(clip(directText(el), 30)) + " covered by " + at(o) + (pinned(o) ? " (" + st(pinned(o)).position + ")" : ""));

  // 2) Blocks that collide: cards and controls whose boxes intersect without being nested.
  const block = (el) => {
    const r = rects.get(el);
    if (!r || (r.left <= 1 && r.right >= W - 1) || pinned(el) || layered(el) || !shown(el) || el.closest("[aria-hidden=true],[inert]")) return false; // full-bleed bands are backdrops; aria-hidden is decoration
    if (el.matches("button,input,select,textarea,[role=button]")) return r.width >= 12 && r.height >= 12;
    if (r.width * r.height < 2500 || !(clip(el.textContent, 2) || el.querySelector("img,svg,video,canvas,input,button,select,textarea"))) return false; // empty boxes are decoration
    const s = st(el), c = rgba(s.backgroundColor);
    const bordered = px(s.borderTopWidth) >= 1 && px(s.borderBottomWidth) >= 1 && px(s.borderLeftWidth) >= 1 && px(s.borderRightWidth) >= 1;
    return !!((c && c.a >= 0.35) || bordered || s.boxShadow !== "none");
  };
  const blocks = visible.filter(block).slice(0, 700).map((el) => { const r = visRect(el); return r && { el, l: r.left, t: r.top + scrollY, r: r.right, b: r.bottom + scrollY }; }).filter(Boolean).sort((a, b) => a.l - b.l);
  let collisions = 0; const collEx = [];
  for (let i = 0; i < blocks.length; i++) {
    const A = blocks[i];
    for (let j = i + 1; j < blocks.length && blocks[j].l < A.r - 3; j++) {
      const B = blocks[j];
      const ix = Math.min(A.r, B.r) - Math.max(A.l, B.l), iy = Math.min(A.b, B.b) - Math.max(A.t, B.t);
      if (ix < 3 || iy < 3 || A.el.contains(B.el) || B.el.contains(A.el)) continue;
      const aa = (A.r - A.l) * (A.b - A.t), ba = (B.r - B.l) * (B.b - B.t), small = Math.min(aa, ba);
      const inside = (P, Q) => P.l >= Q.l - 1 && P.r <= Q.r + 1 && P.t >= Q.t - 1 && P.b <= Q.b + 1;
      if ((inside(A, B) || inside(B, A)) && Math.max(aa, ba) >= 3 * small) continue; // placed on top on purpose
      if (circle(A.el) && circle(B.el)) continue; // avatar stack
      const ra = rects.get(A.el), rb = rects.get(B.el);
      if (Math.abs(ra.width - rb.width) <= 4 && Math.abs(ra.height - rb.height) <= 4 && Math.abs(ra.left - rb.left) >= 3 && Math.abs(ra.top - rb.top) >= 3) continue; // a deliberate stack of identical sheets
      let common = A.el.parentElement; while (common && !common.contains(B.el)) common = common.parentElement;
      if (rotated(A.el, common) || rotated(B.el, common)) continue; // fanned / tilted compositions
      if (placed(A.el, common) || placed(B.el, common)) continue; // absolute layering is deliberate; covered text is caught above
      const sa = st(A.el), sb = st(B.el);
      if (sa.gridRowStart !== "auto" && sa.gridRowStart === sb.gridRowStart && sa.gridColumnStart === sb.gridColumnStart) continue; // stacked in one grid cell
      collisions++;
      ex2(collEx, at(A.el) + " overlaps " + at(B.el) + " by " + Math.round(ix) + "×" + Math.round(iy));
    }
  }

  // 3) Joined surfaces with offset edges: neighbours that share an edge (no gap, square seam) but
  // one sticks out 3–48px past the other. It reads as one card lying on top of the next.
  let seams = 0; const seamEx = [];
  const square = (s, side) => side === "r" ? px(s.borderTopRightRadius) + px(s.borderBottomRightRadius) === 0 : side === "l" ? px(s.borderTopLeftRadius) + px(s.borderBottomLeftRadius) === 0 : side === "b" ? px(s.borderBottomLeftRadius) + px(s.borderBottomRightRadius) === 0 : px(s.borderTopLeftRadius) + px(s.borderTopRightRadius) === 0;
  const rounded = (s) => px(s.borderTopLeftRadius) + px(s.borderTopRightRadius) + px(s.borderBottomLeftRadius) + px(s.borderBottomRightRadius) > 0;
  const surf = (el) => { const r = rects.get(el); if (!r || r.width * r.height < 8000 || (r.left <= 1 && r.right >= W - 1) || !shown(el) || !(visRect(el) || {}).whole) return false; const s = st(el), c = rgba(s.backgroundColor); return !!((c && c.a >= 0.35) || px(s.borderTopWidth) >= 1 || px(s.borderLeftWidth) >= 1 || s.boxShadow !== "none"); };
  for (const p of visible) {
    const kids = Array.from(p.children).filter(surf);
    if (kids.length < 2 || kids.length > 12) continue;
    for (let i = 0; i < kids.length; i++) for (let j = 0; j < kids.length; j++) {
      if (i === j) continue;
      const a = kids[i], b = kids[j], ra = rects.get(a), rb = rects.get(b), sa = st(a), sb = st(b);
      let off = 0;
      if (Math.abs(ra.right - rb.left) <= 1) {
        const ov = Math.min(ra.bottom, rb.bottom) - Math.max(ra.top, rb.top);
        if (ov < 0.6 * Math.min(ra.height, rb.height)) continue;
        if (!(square(sa, "r") && (rounded(sa) || px(sa.borderRightWidth) === 0)) && !(square(sb, "l") && (rounded(sb) || px(sb.borderLeftWidth) === 0))) continue;
        off = Math.max(Math.abs(ra.top - rb.top), Math.abs(ra.bottom - rb.bottom));
      } else if (Math.abs(ra.bottom - rb.top) <= 1) {
        const ov = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
        if (ov < 0.6 * Math.min(ra.width, rb.width)) continue;
        if (!(square(sa, "b") && (rounded(sa) || px(sa.borderBottomWidth) === 0)) && !(square(sb, "t") && (rounded(sb) || px(sb.borderTopWidth) === 0))) continue;
        off = Math.max(Math.abs(ra.left - rb.left), Math.abs(ra.right - rb.right));
      } else continue;
      if (off >= 3 && off <= 48) { seams++; ex2(seamEx, at(a) + " joins " + at(b) + " with edges offset " + Math.round(off) + "px"); }
    }
  }

  // 4) Text cut off by an overflow:hidden/clip box (not ellipsis or line-clamp, not a carousel).
  const cutText = new Set(); const cutEx = [];
  const CAROUSEL = /carousel|slider|swiper|marquee|ticker|splide|embla|slick|glide|flickity|keen-slider/i;
  for (const el of visible) {
    const s = st(el);
    const hx = s.overflowX === "hidden" || s.overflowX === "clip", hy = (s.overflowY === "hidden" || s.overflowY === "clip") && el !== document.body;
    if (!hx && !hy) continue;
    const r = rects.get(el);
    if (r.width < 24 || r.height < 12) continue; // visually-hidden helpers
    if ((!hx || el.scrollWidth <= el.clientWidth + 1) && (!hy || el.scrollHeight <= el.clientHeight + 1)) continue;
    if (s.textOverflow === "ellipsis" || (s.webkitLineClamp && s.webkitLineClamp !== "none")) continue;
    if (/gradient/.test((s.maskImage || "") + (s.webkitMaskImage || "")) || pseudoPaint(el)) continue; // faded on purpose
    if (CAROUSEL.test((typeof el.className === "string" ? el.className : "") + " " + (el.getAttribute("aria-roledescription") || "")) || s.scrollSnapType !== "none" || Array.from(el.children).some((k) => st(k).transform !== "none" && Array.from(k.children).length >= 2)) continue;
    const more = el.parentElement && Array.from(el.parentElement.querySelectorAll("button,[aria-expanded=false],summary,a")).some((b) => b.getAttribute("aria-expanded") === "false" || /show more|read more|see more|show all|expand/i.test(clip(b.innerText || b.getAttribute("aria-label"), 40)));
    if (more) continue;
    const cl = r.left + px(s.borderLeftWidth), cr = r.right - px(s.borderRightWidth), ct = r.top + px(s.borderTopWidth), cb = r.bottom - px(s.borderBottomWidth);
    const kids = [el, ...Array.from(el.querySelectorAll("*")).slice(0, 1500)];
    for (const t of kids) {
      if (cutText.has(t) || !rects.has(t) || !directText(t) || !shown(t)) continue;
      // Only text that belongs to this box: a surface or absolutely placed layer in between means a
      // mock or composition cropped by a frame (deliberate), unless it is an open popover/menu.
      let scroller = false, ell = false, nested = false;
      for (let n = t; n && n !== el; n = n.parentElement) {
        const ns = st(n);
        if (/auto|scroll/.test(ns.overflowX + ns.overflowY)) scroller = true;
        if (ns.textOverflow === "ellipsis" || (ns.webkitLineClamp && ns.webkitLineClamp !== "none")) ell = true;
        if (n !== t && (paints(n) || /absolute|fixed/.test(ns.position))) nested = true;
        if (ns.pointerEvents === "none" || n.getAttribute("aria-hidden") === "true") nested = true;
      }
      if (scroller || ell || (nested && !layered(t)) || rotated(t, el)) continue;
      let inside = 0, cut = 0, gone = 0, lost = 0;
      for (const q of glyphs(t)) {
        const outX = hx ? Math.max(0, q.right - cr, cl - q.left) : 0, outY = hy ? Math.max(0, q.bottom - cb, ct - q.top) : 0;
        if ((hx && (q.left >= cr || q.right <= cl)) || (hy && (q.top >= cb || q.bottom <= ct))) gone++;
        else if (outX > 2 || outY > q.height * 0.5) { cut++; lost = Math.max(lost, outX); }
        else inside++;
      }
      if (cut || (inside && gone)) {
        cutText.add(t);
        ex2(cutEx, sel(t) + " " + JSON.stringify(clip(directText(t), 30)) + " cut by " + at(el) + " overflow:" + (hx ? s.overflowX : s.overflowY) + (lost ? ", " + Math.round(lost) + "px hidden" : gone ? ", " + gone + " lines hidden" : ""));
      }
    }
  }

  // 5) Horizontal scrollers holding a table with no visible sign that they scroll.
  let scrollNoCue = 0, scrollCued = 0; const scrollEx = [];
  const fade = (n) => {
    if (!n || n.nodeType !== 1) return false;
    const s = st(n);
    if (/gradient/.test((s.maskImage || "") + (s.webkitMaskImage || ""))) return true;
    if (/inset/.test(s.boxShadow) || /local/.test(s.backgroundAttachment)) return true;
    for (const p of ["::before", "::after"]) { const ps = getComputedStyle(n, p); if (ps.content !== "none" && ps.content !== "normal" && (/gradient/.test(ps.backgroundImage) || /absolute|sticky|fixed/.test(ps.position) && ps.boxShadow !== "none")) return true; }
    return false;
  };
  const HINT = /scroll|swipe|drag|slide|→|⟶|⇢|›|more columns/i;
  for (const el of visible) {
    const s = st(el);
    if (!/auto|scroll/.test(s.overflowX)) continue;
    const hidden = el.scrollWidth - el.clientWidth;
    if (hidden < 16 || !(el.matches("table,[role=table],[role=grid]") || el.querySelector("table,[role=table],[role=grid]"))) continue;
    const bar = el.offsetHeight - el.clientHeight - px(s.borderTopWidth) - px(s.borderBottomWidth) > 2;
    const par = el.parentElement;
    const sibs = par ? Array.from(par.children).filter((k) => k !== el) : [];
    const overlay = sibs.some((k) => /absolute|sticky/.test(st(k).position) && (/gradient/.test(st(k).backgroundImage) || st(k).boxShadow !== "none"));
    const hint = [...sibs, ...(par && par.parentElement ? Array.from(par.parentElement.children).filter((k) => k !== par) : [])].some((k) => { const t = clip(k.innerText || k.getAttribute("aria-label"), 90); return t && t.length <= 80 && HINT.test(t); }) || !!el.querySelector("[aria-label*=scroll i]") || HINT.test(el.getAttribute("aria-label") || "");
    if (bar || fade(el) || fade(par) || overlay || hint) { scrollCued++; continue; }
    scrollNoCue++;
    const r = rects.get(el), edge = r.right - px(s.borderRightWidth);
    const cell = Array.from(el.querySelectorAll("th,td,[role=cell],[role=gridcell],[role=columnheader]")).find((c) => { const q = c.getBoundingClientRect(); return q.left < edge - 4 && q.right > edge + 2 && clip(c.innerText, 2); });
    ex2(scrollEx, at(el) + " hides " + Math.round(hidden) + " of " + el.scrollWidth + "px (" + Math.round((hidden / el.scrollWidth) * 100) + "%) with no scroll cue" + (cell ? "; cut at the edge: " + JSON.stringify(clip(cell.innerText, 24)) : ""));
  }

  // 6) Truncated text with no way to read it: ellipsis or line-clamp that actually cuts, with no
  // title, aria-label, tooltip or link to the full value. In a row's first column (the name that
  // identifies the row) it fails; elsewhere it warns.
  let truncated = 0, truncatedIdentity = 0; const truncEx = [];
  const CELL = "td,th,[role=cell],[role=gridcell],[role=rowheader]";
  for (const el of visible) {
    const s = st(el);
    const ellipsis = s.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1;
    const clamp = s.webkitLineClamp && s.webkitLineClamp !== "none" && el.scrollHeight > el.clientHeight + 1;
    if ((!ellipsis && !clamp) || !clip(el.textContent, 2) || !shown(el)) continue;
    const row = el.closest("tr,[role=row],li,[role=listitem],[role=option]");
    let full = !!el.querySelector("[title],a[href]");
    for (let n = el; n && n.nodeType === 1 && !full; n = n.parentElement) {
      if (n.getAttribute("title") || n.getAttribute("aria-label") || n.getAttribute("aria-describedby") || n.hasAttribute("data-tip") || n.hasAttribute("data-tooltip") || (n.tagName === "A" && n.getAttribute("href"))) full = true;
      if (n === row || n === document.body) break;
    }
    if (full) continue;
    truncated++;
    const cell = el.closest(CELL), first = row && row.querySelector(CELL);
    const identity = !!row && (!cell || cell === first);
    if (identity) truncatedIdentity++;
    ex2(truncEx, at(el) + " " + JSON.stringify(clip(el.textContent, 40)) + " truncated" + (identity ? " in the row's first column" : "") + ", no title or tooltip");
  }
  // Chart labels: SVG text cut by the chart's bounds (fails) or within 2px of its edge (warns).
  let chartCut = 0, chartEdge = 0; const chartEx = [];
  for (const t of document.querySelectorAll("svg text")) {
    if (!clip(t.textContent, 1)) continue;
    const r = t.getBoundingClientRect();
    if (r.width < 2 || r.height < 2) continue;
    const svg = t.ownerSVGElement; if (!svg) continue;
    const sr = svg.getBoundingClientRect(), v = visRect(t);
    if (!v || r.width - v.width > 1 || r.height - v.height > 1) { chartCut++; ex2(chartEx, at(svg) + " label " + JSON.stringify(clip(t.textContent, 20)) + " cut by the chart edge"); continue; }
    const gap = Math.min(r.left - sr.left, sr.right - r.right, r.top - sr.top, sr.bottom - r.bottom);
    if (gap < 2 && st(svg).overflow !== "visible") { chartEdge++; ex2(chartEx, at(svg) + " label " + JSON.stringify(clip(t.textContent, 20)) + " " + Math.max(0, Math.round(gap * 10) / 10) + "px from the chart edge"); }
  }
  // Chart labels that collide: two labels overlapping, or a label sitting on a plotted data line.
  let chartCollide = 0, chartOnLine = 0;
  for (const svg of document.querySelectorAll("svg")) {
    const ts = Array.from(svg.querySelectorAll("text")).filter((t) => clip(t.textContent, 1)).map((t) => [t, t.getBoundingClientRect()]).filter(([, r]) => r.width > 2);
    for (let i = 0; i < ts.length; i++) for (let j = i + 1; j < ts.length; j++) {
      const a = ts[i][1], b = ts[j][1], w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 2 && h > 2) { chartCollide++; ex2(chartEx, at(svg) + " labels " + JSON.stringify(clip(ts[i][0].textContent, 16)) + " and " + JSON.stringify(clip(ts[j][0].textContent, 16)) + " overlap"); }
    }
    const lines = Array.from(svg.querySelectorAll("path,polyline")).filter((l) => l.isPointInStroke && st(l).stroke !== "none" && px(st(l).strokeWidth) >= 1);
    if (!lines.length) continue;
    const pt = svg.createSVGPoint();
    for (const [t] of ts) {
      let b; try { b = t.getBBox(); } catch { continue; }
      let hit = false;
      for (let x = 1; x < 5 && !hit; x++) for (let y = 1; y < 3 && !hit; y++) { pt.x = b.x + b.width * x / 5; pt.y = b.y + b.height * y / 3; hit = lines.some((l) => l.isPointInStroke(pt)); }
      if (hit) { chartOnLine++; ex2(chartEx, at(svg) + " label " + JSON.stringify(clip(t.textContent, 20)) + " sits on a plotted line"); }
    }
  }
  // Chart graphics (bars, axes, labels) drawn past their card: an SVG or canvas wider than the
  // box that holds it. Measured on what shows: SVG shapes clipped to the SVG unless it overflows.
  let chartSpill = 0;
  for (const g of document.querySelectorAll("svg,canvas")) {
    const gr = g.getBoundingClientRect();
    if (gr.width < 40 || gr.height < 24 || g.parentElement.closest("svg")) continue;
    let p = g.parentElement;
    while (p && !(shapeEls.has(p) && rects.get(p).width < 0.98 * W)) p = p.parentElement;
    if (!p) continue;
    const pr = rects.get(p), open = st(g).overflow === "visible";
    let l = 1e9, r = -1e9;
    for (const k of g.tagName === "CANVAS" ? [g] : g.querySelectorAll("rect,line,path,circle,polyline,polygon,text")) {
      const b = k.getBoundingClientRect();
      if (b.width || b.height) { l = Math.min(l, open ? b.left : Math.max(b.left, gr.left)); r = Math.max(r, open ? b.right : Math.min(b.right, gr.right)); }
    }
    const d = Math.max(r - pr.right, pr.left - l);
    if (d > 2) { chartSpill++; ex2(chartEx, at(g) + " drawn " + Math.round(d) + "px past its card " + at(p)); }
  }
  // Lists of entities (customers, channels, apps, people) with no visual mark on any row.
  const ENT = /customer|client|compan|account|integration|\bapps?\b|channel|member|agent|assignee|people|vendor|merchant|supplier/i;
  const isBadge = (k) => { const b = rects.get(k); return b && b.width >= 16 && b.width <= 48 && Math.abs(b.width - b.height) <= 2 && rgba(st(k).backgroundColor) && /^[A-Z0-9]{1,3}$/.test(clip(k.innerText, 4)); };
  // Initials badges anywhere: 6+ in only 1-2 colours read as placeholders, not marks.
  const allBadges = visible.filter(isBadge), badgeCols = new Set(allBadges.map((k) => st(k).backgroundColor));
  const sameMarks = allBadges.length >= 6 && badgeCols.size <= 2 ? allBadges.length : 0;
  let unmarked = 0; const unmarkedEx = [];
  for (const box of visible.filter((el) => el.matches("table,ul,ol,[role=list],[role=table],[role=grid]"))) {
    const rows = Array.from(box.querySelectorAll("tbody > tr, :scope > li, [role=row], [role=listitem]")).filter((r) => rects.has(r) && !r.querySelector("th"));
    if (rows.length < 4) continue;
    let h = box, head = "";
    for (let i = 0; i < 4 && h && !head; i++, h = h.parentElement) { const x = h.querySelector("h1,h2,h3,h4,caption,thead"); head = x ? x.innerText : ""; }
    if (!ENT.test((box.getAttribute("aria-label") || "") + " " + head)) continue;
    if (!rows.some((r) => r.querySelector("img,svg,canvas,[role=img]") || Array.from(r.querySelectorAll("*")).some(isBadge))) { unmarked++; ex(unmarkedEx, desc(box) + " " + rows.length + " rows"); }
  }
  // Price figures (a currency amount at ≥22px, or a large number next to a currency sign), with
  // their page position and size, for checking that pricing plans sit side by side.
  const prices = [];
  const PRICE = /^[$€£¥]\s?\d[\d,.]*$/, NUMBER = /^\d[\d,.]*$/;
  for (const el of visible) {
    const t = clip(directText(el), 16);
    if (!t || prices.length >= 12) continue;
    const size = px(st(el).fontSize);
    if (size < 22 || !shown(el)) continue;
    const ctx = clip(el.parentElement && el.parentElement.innerText, 24);
    if (!PRICE.test(t) && !(NUMBER.test(t) && /[$€£¥]\s?\d/.test(ctx))) continue;
    const r = rects.get(el);
    prices.push([Math.round(r.left), Math.round(r.top + scrollY), r1(size), clip(ctx || t, 16)]);
  }

  // The largest type on the page and what it says, for checking a committed hero figure.
  const largest = visible.filter((el) => directText(el) && shown(el)).map((el) => [r1(px(st(el).fontSize)), clip(directText(el), 60)]).sort((a, b) => b[0] - a[0]).slice(0, 5);

  // 7) Page overflow source, images, failed requests.
  const overXEx = [];
  if (root.scrollWidth > W + 1) {
    for (const el of visible) {
      const r = rects.get(el);
      if (r.right <= W + 1 || pinned(el)) continue;
      const p = el.parentElement, pr = p && rects.get(p);
      if (pr && pr.right > W + 1 && p !== document.body) continue;
      let inScroller = false; for (let n = p; n && n !== document.body; n = n.parentElement) if (/auto|scroll|hidden|clip/.test(st(n).overflowX)) inScroller = true;
      if (inScroller) continue;
      ex2(overXEx, at(el) + " ends at x=" + Math.round(r.right) + " (viewport " + W + ")");
    }
  }
  const overTextEx = [];
  for (const el of visible) { const s = st(el); if (directText(el) && s.overflow === "visible" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) ex2(overTextEx, at(el) + " content " + el.scrollWidth + "px in " + el.clientWidth + "px"); }
  const tail = (u) => (u || "").split(/[?#]/)[0].split("/").slice(-2).join("/").slice(-60);
  const brokenEx = [], distortEx = [], cropEx = [];
  let distorted = 0, cropped = 0;
  for (const im of Array.from(document.images)) {
    const r = im.getBoundingClientRect();
    if (r.width < 1 || st(im).visibility === "hidden") continue;
    if (im.complete && im.naturalWidth === 0) { ex2(brokenEx, sel(im) + " " + box(r) + " src " + tail(im.currentSrc || im.src)); continue; }
    if (!im.complete || !im.naturalWidth || r.width < 24 || r.height < 24 || /\.svg(\?|$)/i.test(im.currentSrc || im.src)) continue;
    const s = st(im);
    const cw = r.width - px(s.paddingLeft) - px(s.paddingRight) - px(s.borderLeftWidth) - px(s.borderRightWidth);
    const ch = r.height - px(s.paddingTop) - px(s.paddingBottom) - px(s.borderTopWidth) - px(s.borderBottomWidth);
    if (cw < 8 || ch < 8) continue;
    const nr = im.naturalWidth / im.naturalHeight, rr = cw / ch;
    if (s.objectFit === "fill" && Math.abs(Math.log(rr / nr)) > 0.06) { distorted++; ex2(distortEx, sel(im) + " " + box(r) + " drawn " + r1(rr) + ":1, image " + r1(nr) + ":1"); }
    else if (s.objectFit === "cover" && Math.min(rr / nr, nr / rr) < 0.4) { cropped++; ex2(cropEx, sel(im) + " " + box(r) + " shows " + Math.round(Math.min(rr / nr, nr / rr) * 100) + "% of the image"); }
  }
  const failedRes = (performance.getEntriesByType ? performance.getEntriesByType("resource") : []).filter((e) => e.responseStatus >= 400 && !/favicon/i.test(e.name));
  const resEx = failedRes.slice(0, 3).map((e) => e.responseStatus + " " + e.initiatorType + " " + tail(e.name));

  const sumSp = Array.from(spacing.values()).reduce((a, c) => a + c, 0);
  const famRows = Array.from(new Set([...famUse.keys(), ...famArea.keys(), ...famText.keys()]))
    .map((f) => ({ f, uses: famUse.get(f) || 0, area: per(famArea.get(f) || 0, pageArea), text: per(famText.get(f) || 0, textChars) }))
    .sort((a, b) => b.uses - a.uses);
  const radiusTop = top(radii, 8);
  // Radius by role; children in a parent's tight corner with a non-concentric radius.
  const roleR = { control: new Map(), container: new Map() }, roleN = { control: [0, 0], container: [0, 0] }, cornerEx = [];
  let offCorner = 0;
  for (const [el, [rad, pill, role]] of shapeEls) {
    if (role) { roleN[role][0]++; if (pill) roleN[role][1]++; else bump(roleR[role], rad); }
    let p = el.parentElement;
    while (p && !shapeEls.has(p)) p = p.parentElement;
    if (!p || pill || rad < 2) continue;
    const [prad, ppill] = shapeEls.get(p), r = rects.get(el), pr = rects.get(p);
    const d = Math.min(r.left - pr.left, pr.right - r.right, r.top - pr.top, pr.bottom - r.bottom);
    if (!ppill && d >= 0 && d <= prad / 2 && rad > prad - d + 4) { offCorner++; ex(cornerEx, desc(el) + " " + rad + "px in " + prad + "px"); }
  }
  // Headings: level skips, rhythm, stragglers; polish details -------------------------------------
  let skipped = 0, rhythm = 0, stragglers = 0, prevLevel = 0;
  for (const h of visible.filter((el) => /^H[1-6]$/.test(el.tagName))) {
    const lvl = Number(h.tagName[1]);
    if (prevLevel && lvl > prevLevel + 1) skipped++;
    prevLevel = lvl;
    if (lvl <= 3) {
      const prevEl = h.previousElementSibling, nextEl = h.nextElementSibling, hr = rects.get(h);
      if (prevEl && nextEl && rects.has(prevEl) && rects.has(nextEl)) {
        const above = hr.top - rects.get(prevEl).bottom, below = rects.get(nextEl).top - hr.bottom;
        if (above >= 0 && below > 0 && above < below) rhythm++;
      }
      const tn = Array.from(h.childNodes).filter((n) => n.nodeType === 3 && n.nodeValue.trim()).pop();
      if (tn) { const rg = document.createRange(); rg.selectNodeContents(tn); const lines = Array.from(rg.getClientRects()); const last = lines[lines.length - 1]; if (lines.length >= 2 && last && last.width < 0.18 * hr.width && !/\s/.test(tn.nodeValue.trim().slice(-Math.ceil(tn.nodeValue.trim().length * 0.25)).trim())) stragglers++; }
    }
  }
  let crushed = 0; const crushedEx = [];
  let justified = 0, cramped = 0, bounce = 0, wideTrack = 0, overflowText = 0, halos = 0, blobShapes = 0, flushCards = 0;
  for (const el of visible) {
    const s = st(el), r = rects.get(el);
    if (s.textAlign === "justify" && directText(el).length > 40) justified++;
    if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth < 56 && (s.textOverflow === "ellipsis" || s.overflow !== "visible") && clip(el.textContent, 40).length >= 4) { crushed++; ex(crushedEx, el); }
    if (/^(BUTTON|A)$/.test(el.tagName) && rgba(s.backgroundColor) && (px(s.paddingLeft) < 8 || r.height < 26) && clip(el.innerText, 2) && !(el.querySelector("svg,img") && /^\d{1,3}\+?$/.test(clip(el.innerText, 8)))) cramped++; // icon buttons with a count badge aren't cramped text
    if (/cubic-bezier\([^)]*,\s*(1\.[1-9]|[2-9])/.test(s.transitionTimingFunction + s.animationTimingFunction)) bounce++;
    if (s.textTransform !== "uppercase" && px(s.letterSpacing) > 0.1 * px(s.fontSize) && directText(el).length > 12) wideTrack++;
    if (directText(el) && s.overflow === "visible" && el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && !/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) overflowText++;
    if (/radial-gradient/.test(s.backgroundImage) && r.width * r.height >= 40000 && (s.backgroundImage.match(colorRe) || []).some((m) => family(rgba(m)))) halos++;
    if (/path\(|polygon\(.{40,}/.test(s.clipPath) || /%.*%.*\/.*%/.test(s.borderRadius)) blobShapes++;
    if (frames.has(el) && (r.left < 2 || r.right > W - 2) && r.width < W - 4) flushCards++;
  }
  const brokenImages = Array.from(document.images).filter((im) => im.complete && im.naturalWidth === 0 && im.getBoundingClientRect().width > 0).length;

  const h1 = document.querySelector("h1");
  const h1Share = h1 && rects.has(h1) ? per(rects.get(h1).height, H) : 0;
  const pillText = pillEl ? clip(pillEl.innerText, 40) : null;
  return JSON.stringify({
    v: VERSION, url: location.href.slice(0, 160), title: document.title.slice(0, 80),
    vp: { w: W, h: H }, page: { h: pageH }, theme: lum(bodyBg) < 0.18 ? "dark" : "light",
    elements: all.length, truncated: all.length > MAX, textChars,
    type: { sizes: top(sizes, 16), weights: top(weights, 6), families: top(fams, 5), bodyPx: (top(sizes, 1)[0] || [null])[0], h1Px: h1 && rects.has(h1) ? r1(px(st(h1).fontSize)) : null,
      small: per(smallChars, textChars), smallExamples: smallEx, upper: per(upperChars, textChars), mono: per(monoChars, textChars), serifHeadings: per(serifHead, headChars), italicDisplay, tightBody, tightLeading, twoTone, accentWord, h1Share, titleCase: per(titleCase, titleCands), largest },
    text: { centered: per(centered, textChars), flush, slogans, arrowLinks, heroPill: pillText, eyebrows, eyebrowExamples: eyebrowEx, indices, subStacks, subExamples: subEx, echoes, explainers, explainerExamples: explEx, paragraphs, longLines, ...copy },
    color: { families: famRows.slice(0, 10) },
    gradients: { n: gradN, area: per(gradArea, pageArea), text: gradText, purple: gradPurple, families: Array.from(gradFams) },
    effects: { borderShadow, hardShadows, loops, shadows, distinctShadows: shadowSet.size, glows, glass, textGlow, blobs, patternBg, infinite, entrance, revealHidden, slowTransitions: slowT },
    shape: { surfaces, pills, radius: radiusTop, topRadiusShare: surfaces ? per(radiusTop.length ? radiusTop[0][1] : 0, surfaces - pills) : 0,
      roles: { controls: top(roleR.control, 5), containers: top(roleR.container, 5), ctl: roleN.control, box: roleN.container }, offCorner, cornerEx },
    spacing: { values: top(spacing, 14), distinct: spacing.size, off4: per(Array.from(spacing.entries()).filter(([v]) => v > 2 && v % 4 !== 0).reduce((a, [, c]) => a + c, 0), sumSp) },
    frames: { n: frames.size, nested, nestedData, examples: nestedEx, cardedShare: per(cardedArea, Math.max(mr.width * Math.max(mr.height, H), 1)), fieldCards },
    marks: { sepDots, statusDots, bareDots, dotExamples: dotEx, stripes, stripeExamples: stripeEx, hairlines, iconTiles, tileExamples: tileEx, bulletIcons, steppers, bareDeltas, deltaExamples: deltaEx, emoji, emojiExamples: emojiEx, sparkles },
    badges: { n: badges, hues: badgeFams.size, inRows: rowBadges, hype: hypePills, examples: badgeEx },
    grids: grids.map(({ el, ...g }) => g), deadBand: { share: Math.round(deadBand * 100) / 100, px: Math.round(deadPx) },
    buttons: { n: btns.length, maxWords, long, unnamed, genericCtas: pairs },
    tables: { numeric, tabular, mixedCols },
    contrast: { checked, fails, greyOnTint, worst: worst.slice(0, 4) },
    targets: { n: interactive.length, under24, under44, examples: targetEx },
    focus: { tested, none: noRing, fv, examples: focusEx },
    fold: { buttons: foldBtns.slice(0, 8).map(label).filter(Boolean), filled: filled.length, headings: firstFold.filter((el) => /^H[1-3]$/.test(el.tagName)).slice(0, 4).map((el) => clip(el.innerText, 60)), firstControlY, summaryCardsH: Math.round(summaryH), gradientShare: per(gradFold, W * H) },
    style: { warmNeutralBg: warmNeutral, bigImages, lucide: svgs.filter((g) => /lucide/.test(cls(g))).length, svgIcons: svgs.length, landingTemplate: landing, dashboardTemplate: dashboard },
    layout: { overflowX: root.scrollWidth > W + 1, overflowXBy: Math.max(0, root.scrollWidth - W), overflowXExamples: overXEx, overflowText, overflowTextExamples: overTextEx, flushCards, brokenImages, brokenImageExamples: brokenEx, distorted, distortedExamples: distortEx, cropped, croppedExamples: cropEx, crushed, crushedExamples: crushedEx },
    overlap: { sampled, text: occl.size, textExamples: occlEx, floatingBars: floatingBars.size, boxes: collisions, boxExamples: collEx, seams, seamExamples: seamEx },
    clip: { text: cutText.size, textExamples: cutEx, scrollNoCue, scrollCued, scrollExamples: scrollEx, chartCut, chartEdge, chartSpill, chartCollide, chartOnLine, chartExamples: chartEx },
    entities: { unmarked, same: sameMarks, colours: badgeCols.size, examples: unmarkedEx },
    truncation: { n: truncated, identity: truncatedIdentity, examples: truncEx },
    prices,
    resources: { failed: failedRes.length, examples: resEx },
    headings: { skipped, rhythm, stragglers },
    polish: { justified, cramped, bounce, wideTrack, halos, blobShapes },
  });
})()`;

/** The audit as served: indentation stripped (~20% smaller), still readable. */
export const AUDIT_SCRIPT = SOURCE.split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("//"))
  .join("\n");

/** Public URL path of the script on the MCP origin (see app.ts). */
export const AUDIT_PATH = "/design/audit.js";
