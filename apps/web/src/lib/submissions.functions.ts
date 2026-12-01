// Client-importable server function for the Submit / Claim / Opt-out form.
import { createServerFn } from "@tanstack/react-start";
import { submissionInput } from "./schemas.ts";
import { createSubmission as createSubmissionImpl } from "./submissions.server.ts";

export const createSubmission = createServerFn({ method: "POST" })
  .validator(submissionInput)
  .handler(({ data }) => createSubmissionImpl(data));
