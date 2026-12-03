import type { PartBox } from "@cc/core/sites";
import { Link } from "@tanstack/react-router";
import type { SeenInPart } from "../../lib/sites.server.ts";

const FRAME = { w: 16, h: 10 };

/**
 * One part cropped out of its screenshot with CSS: the whole image is scaled so the part fits the
 * 16:10 frame with a little room around it, and centred on the part. No extra image is requested.
 */
export function cropStyle(box: PartBox, width: number, height: number, maxZoom = 9) {
  const bw = box.w * width;
  const bh = box.h * height;
  // Frame units per image pixel, leaving ~12% room around the part; never zoom past `maxZoom`
  // frame widths, so a tiny control shows with some context instead of as a blur.
  const s = Math.min(Math.min(FRAME.w / bw, FRAME.h / bh) * 0.88, (FRAME.w * maxZoom) / width);
  const cx = (box.x + box.w / 2) * width * s;
  const cy = (box.y + box.h / 2) * height * s;
  return {
    width: `${((width * s) / FRAME.w) * 100}%`,
    left: `${50 - (cx / FRAME.w) * 100}%`,
    top: `${50 - (cy / FRAME.h) * 100}%`,
  };
}

/** "Seen in real products": parts of this type on /sites, linking straight to the part. */
export function SeenIn({ parts, typeLabel }: { parts: readonly SeenInPart[]; typeLabel: string }) {
  if (!parts.length) return null;
  return (
    <section
      aria-labelledby="seen-in"
      className="frame mt-20 grid gap-x-12 gap-y-6 md:grid-cols-[14rem_1fr]"
    >
      <div>
        <h2 id="seen-in" className="text-xl font-semibold tracking-[-0.025em]">
          Seen in real products
        </h2>
        <Link to="/sites" className="mt-2 inline-block text-meta text-fg-muted hover:text-fg">
          All sites
        </Link>
      </div>
      <ul className="grid gap-x-5 gap-y-8 sm:grid-cols-2 xl:grid-cols-4">
        {parts.map((p) => {
          const [screen, part] = p.key.split("/");
          const crop = cropStyle(p.box, p.width, p.height);
          // The 960px card image is sharp up to ~4 frame widths; past that use the full capture.
          const sharpEnough = Number.parseFloat(crop.width) <= 400;
          return (
            <li key={`${p.site}/${p.key}`} className="min-w-0">
              <Link
                to="/sites/$slug"
                params={{ slug: p.site }}
                search={{ part: `${screen}/${part}` }}
                className="group flex flex-col gap-3 rounded-card outline-none"
              >
                <span className="relative block aspect-[16/10] overflow-hidden rounded-card bg-stage shadow-tile ring-1 ring-transparent transition-[box-shadow] duration-200 group-hover:shadow-lift group-hover:ring-line-strong group-focus-visible:ring-2 group-focus-visible:ring-accent">
                  <img
                    src={sharpEnough ? p.thumb : p.image}
                    alt={`${typeLabel} in ${p.siteName}: ${p.label}`}
                    loading="lazy"
                    decoding="async"
                    width={p.width}
                    height={p.height}
                    className="absolute h-auto max-w-none"
                    style={crop}
                  />
                </span>
                <span className="min-w-0 px-1">
                  <span className="block truncate text-ui font-medium text-fg">{p.siteName}</span>
                  <span className="block truncate text-meta text-fg-subtle">{p.label}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
