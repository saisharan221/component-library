// Input schemas shared by server functions (validated on the server) and forms (client).
import { SUBMISSION_KINDS } from "@cc/core";
import { z } from "zod";
import { MAX_SHORTLIST } from "./limits.ts";

const previewId = z.string().min(1).max(400);

export const saveShortlistInput = z.object({
  title: z.string().trim().min(1, "Give the shortlist a name").max(80),
  previewIds: z.array(previewId).min(1).max(MAX_SHORTLIST),
  isPublic: z.boolean().default(false),
});
export type SaveShortlistInput = z.input<typeof saveShortlistInput>;

export const deleteShortlistInput = z.object({ id: z.uuid() });
export const publicShortlistInput = z.object({ slug: z.string().trim().min(1).max(120) });
export const previewIdsInput = z.object({ ids: z.array(previewId).max(MAX_SHORTLIST) });

const emptyToUndefined = (value: unknown) =>
  typeof value === "string" && value.trim() === "" ? undefined : value;

export const submissionInput = z.object({
  kind: z.enum(SUBMISSION_KINDS),
  repoUrl: z
    .string()
    .trim()
    .max(500)
    .url("Enter a full URL, e.g. https://github.com/owner/repo")
    .refine((value) => /^https?:\/\//i.test(value), "Use an http or https URL"),
  librarySlug: z.preprocess(
    emptyToUndefined,
    z
      .string()
      .trim()
      .max(120)
      .regex(/^[a-z0-9][a-z0-9._-]*$/i, "Use the library's slug, e.g. magicui")
      .optional(),
  ),
  notes: z.preprocess(emptyToUndefined, z.string().trim().max(2000).optional()),
});
export type SubmissionInput = z.input<typeof submissionInput>;
