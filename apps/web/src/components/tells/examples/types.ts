import type { ReactNode } from "react";

/** The AI default: static HTML (and its CSS) rendered in a shadow root. */
export interface SlopMarkup {
  html: string;
  css?: string;
}

/** One tell, drawn as the AI default and as the fix, with the same content. */
export interface TellExample {
  slop: SlopMarkup;
  /** Real page markup, audited with the page. */
  fixed: ReactNode;
  /** The AI default animates once; the pair offers a replay. */
  replayable?: boolean;
}
