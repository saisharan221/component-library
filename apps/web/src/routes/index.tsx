import { typeLabel } from "@cc/core";
import { createFileRoute } from "@tanstack/react-router";
import {
  BoardStage,
  ClosingCta,
  CommandDemo,
  Faq,
  Features,
  ForAi,
  Hero,
  LibraryStrip,
  LibraryWall,
  landingStylesheet,
  Proof,
  SwipeCompare,
  TypeExplorer,
} from "../components/landing/index.ts";
import { FAQ } from "../content/faq.ts";
import { fetchLandingData } from "../lib/catalog.functions.ts";
import { faqPageJsonLd, jsonLdScript, seo, webSiteJsonLd } from "../lib/seo.ts";
import { site } from "../lib/site.ts";

/** The board's type when nothing is published yet (the section shows its empty callout). */
const DEFAULT_STAGE_TYPE = "date-picker";

export const Route = createFileRoute("/")({
  loader: () => fetchLandingData(),
  head: () => {
    const meta = seo({
      siteUrl: site.SITE_URL,
      siteName: site.SITE_NAME,
      title: site.SITE_NAME,
      description: site.SITE_TAGLINE,
    });
    return {
      ...meta,
      links: [...meta.links, { rel: "stylesheet", href: landingStylesheet }],
      scripts: [
        jsonLdScript([
          webSiteJsonLd(site.SITE_URL, site.SITE_NAME, site.SITE_TAGLINE),
          faqPageJsonLd(FAQ),
        ]),
      ],
    };
  },
  component: Home,
});

function Home() {
  const data = Route.useLoaderData();
  const { stats, stage, featureTour } = data;
  const stageType = stage?.type ?? DEFAULT_STAGE_TYPE;
  const stageLabel = stage?.label ?? typeLabel(DEFAULT_STAGE_TYPE);

  return (
    <>
      <Hero
        tiles={data.heroTiles}
        libraryCount={stats.libraries}
        previewCount={stats.previews}
        previewLibraryCount={stats.previewLibraryCount}
      />
      <BoardStage
        entries={stage?.entries ?? []}
        type={stageType}
        label={stageLabel}
        total={stage?.totalCount ?? 0}
      />
      <LibraryStrip libraries={data.stripLibraries} />
      <ForAi />
      <Proof stats={stats} />
      <SwipeCompare pairs={data.swipePairs} />
      <TypeExplorer groups={data.explorerGroups} total={stats.compareSets} skipType={stageType} />
      <Features data={featureTour} factsType={stageType} factsLabel={stageLabel} />
      <CommandDemo previewCount={stats.previews} libraryCount={stats.libraries} />
      <LibraryWall libraries={data.wallLibraries} total={stats.libraries} />
      <Faq items={FAQ} />
      <ClosingCta />
    </>
  );
}
