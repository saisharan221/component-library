// The bookend: the last headline, and under it the brand's mark made real (two glass panels, one
// picked; one image per theme). The image fades into the page at every edge, so it holds up from
// phone to ultrawide.
import { button, buttonRow, cn, Icon } from "@cc/ui";
import { Link } from "@tanstack/react-router";
import { useReveal } from "../../lib/reveal.ts";
import { SplitText } from "./primitives.tsx";

export function ClosingCta() {
  const ref = useReveal<HTMLElement>();
  return (
    <section
      ref={ref}
      className="closing relative isolate overflow-hidden pt-28 md:pt-36"
      aria-labelledby="cta-title"
    >
      <div className="frame relative z-10 flex flex-col items-center text-center">
        <SplitText
          id="cta-title"
          className="display-title max-w-[16ch]"
          lines={["Pick your next component in a minute."]}
        />
        <div
          className={cn("mt-10 justify-center", buttonRow)}
          data-reveal=""
          data-reveal-delay="0.35"
        >
          <Link to="/compare" className={button("primary", "xl")}>
            Start comparing
            <Icon name="arrowRight" size={18} />
          </Link>
          <Link to="/libraries" className={button("secondary", "xl")}>
            Browse libraries
          </Link>
        </div>
      </div>
      <div className="closing-stage" data-reveal="lead">
        <img
          src="/media/slabs.webp"
          alt=""
          loading="lazy"
          decoding="async"
          width={1280}
          height={720}
          className="closing-shot closing-only-dark"
        />
        <img
          src="/media/slabs-light.webp"
          alt=""
          loading="lazy"
          decoding="async"
          width={1280}
          height={720}
          className="closing-shot closing-only-light"
        />
      </div>
    </section>
  );
}
