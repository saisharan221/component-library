// Client-importable server functions for the `/agent/claim` human confirmation page.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  confirmAgentClaim as confirmAgentClaimImpl,
  getAgentClaimStatus as getAgentClaimStatusImpl,
} from "./agent-auth.server.ts";

const claimStatusInput = z.object({
  token: z.string().min(1).max(200),
});

const confirmClaimInput = z.object({
  attemptToken: z.string().min(1).max(200),
  userCode: z.string().min(6).max(16),
});

export const getAgentClaimStatus = createServerFn({ method: "GET" })
  .validator(claimStatusInput)
  .handler(({ data }) => getAgentClaimStatusImpl(data.token));

export const confirmAgentClaim = createServerFn({ method: "POST" })
  .validator(confirmClaimInput)
  .handler(({ data }) => confirmAgentClaimImpl(data));
