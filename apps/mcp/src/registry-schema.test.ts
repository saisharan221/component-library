import { describe, expect, test } from "bun:test";
import { Validator } from "@cfworker/json-schema";
import { buildServerCard } from "./app.ts";
import { TEST_ENV } from "./testing.ts";

const SCHEMA_URL = "https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json";

describe("MCP registry schema", () => {
  test("server card matches the official 2025-12-11 server schema", async () => {
    const response = await fetch(SCHEMA_URL);
    expect(response.ok).toBe(true);
    const schema = await response.json();
    const card = buildServerCard(TEST_ENV, "https://mcp.kesai.dev/mcp");
    const validator = new Validator(schema, "7");
    const result = validator.validate(card);
    expect(result.valid, JSON.stringify(result.errors)).toBe(true);
    expect(card.description.length).toBeLessThanOrEqual(100);
    expect(card.description.length).toBeGreaterThan(0);
  });
});
