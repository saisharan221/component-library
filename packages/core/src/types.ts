import { z } from "zod";

export const ADAPTERS = ["registry", "npm", "html", "source", "index-only"] as const;
export type Adapter = (typeof ADAPTERS)[number];

export const LICENCE_CLASSES = ["osi", "allowlisted", "not-stated", "other"] as const;
export type LicenceClass = (typeof LICENCE_CLASSES)[number];

export const SUBMISSION_KINDS = ["submit", "opt_out", "claim"] as const;
export type SubmissionKind = (typeof SUBMISSION_KINDS)[number];

export const SUBMISSION_STATUSES = ["pending", "approved", "rejected"] as const;
export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export interface PreviewFacts {
  primitives: string[];
  engines: string[];
  packages: string[];
  versions: Record<string, string>;
  filesAdded: number;
}

export interface PreviewCredit {
  library: string;
  author: string | null;
  licence: string;
  sourceUrl: string | null;
  repo: string | null;
}

export interface PreviewTone {
  light: string;
  dark: string;
}

export const ADAPTER_LABELS: Record<Adapter, string> = {
  registry: "shadcn registry",
  npm: "npm package",
  html: "HTML/CSS",
  source: "Source",
  "index-only": "Listed",
};

export const compareSearchSchema = z.object({
  view: z.enum(["desktop", "phone"]).catch("desktop"),
  mode: z.enum(["light", "dark"]).catch("light"),
  filter: z.enum(["all", "registry", "npm", "html"]).catch("all"),
  pick: z.string().optional(),
  only: z.boolean().catch(false),
});

export type CompareSearchParams = z.infer<typeof compareSearchSchema>;
