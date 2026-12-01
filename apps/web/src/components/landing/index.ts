// The Kesai landing page sections. The home route links `landingStylesheet` in its head and passes
// each section the data typed in ./types.ts.
export { default as landingStylesheet } from "../../styles/landing.css?url";
export { BoardStage, type BoardStageProps } from "./BoardStage.tsx";
export { ClosingCta } from "./ClosingCta.tsx";
export { CommandDemo, type CommandDemoProps } from "./CommandDemo.tsx";
export { Faq, type FaqProps } from "./Faq.tsx";
export { Features, type FeaturesProps } from "./Features.tsx";
export { ForAi } from "./ForAi.tsx";
export { Hero, type HeroProps } from "./Hero.tsx";
export { LibraryStrip, type LibraryStripProps } from "./LibraryStrip.tsx";
export { LibraryWall, type LibraryWallProps } from "./LibraryWall.tsx";
export { Proof, type ProofProps } from "./Proof.tsx";
export { SwipeCompare, type SwipeCompareProps } from "./SwipeCompare.tsx";
export { TypeExplorer, type TypeExplorerProps } from "./TypeExplorer.tsx";
export type * from "./types.ts";
