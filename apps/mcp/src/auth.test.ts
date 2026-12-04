import { beforeEach, describe, expect, test } from "bun:test";
import { createApp } from "./app.ts";
import { clearJwksCache } from "./auth.ts";
import type { Env } from "./env.ts";
import { fakeFetch, fixtureCatalog, TEST_ENV } from "./testing.ts";

const ISSUER = "https://clerk.kesai.dev";
const ACCEPT = "application/json, text/event-stream";

function base64Url(input: Uint8Array | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function createRsaTestKey(kid = "test-kid-1") {
  const pair = await crypto.subtle.generateKey(
    {
      name: "RSASSA-PKCS1-v1_5",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["sign", "verify"],
  );
  const publicJwk = (await crypto.subtle.exportKey("jwk", pair.publicKey)) as JsonWebKey & {
    kid?: string;
    alg?: string;
    use?: string;
  };
  publicJwk.kid = kid;
  publicJwk.alg = "RS256";
  publicJwk.use = "sig";

  const signJwt = async (
    payload: Record<string, unknown>,
    headerOverrides: Record<string, unknown> = {},
  ) => {
    const header = { alg: "RS256", typ: "JWT", kid, ...headerOverrides };
    const encodedHeader = base64Url(JSON.stringify(header));
    const encodedPayload = base64Url(JSON.stringify(payload));
    const signingInput = new TextEncoder().encode(`${encodedHeader}.${encodedPayload}`);
    const sig = new Uint8Array(
      await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, signingInput),
    );
    return `${encodedHeader}.${encodedPayload}.${base64Url(sig)}`;
  };

  return { publicJwk, signJwt };
}

describe("MCP Clerk OAuth 2.1 authentication", () => {
  beforeEach(() => {
    clearJwksCache();
  });

  test("serves RFC 9728 protected resource metadata and RFC 8414 auth server metadata", async () => {
    const env: Env = { ...TEST_ENV, CLERK_ISSUER: ISSUER };
    const authFetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url === `${ISSUER}/.well-known/oauth-authorization-server`) {
        return Response.json({
          issuer: ISSUER,
          authorization_endpoint: `${ISSUER}/oauth/authorize`,
          token_endpoint: `${ISSUER}/oauth/token`,
          jwks_uri: `${ISSUER}/.well-known/jwks.json`,
          response_types_supported: ["code"],
          grant_types_supported: ["authorization_code", "refresh_token"],
        });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const app = createApp({ catalog: () => fixtureCatalog(), authFetch });

    for (const path of [
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
    ]) {
      const res = await app.request(`https://mcp.kesai.dev${path}`, {}, env);
      expect(res.status).toBe(200);
      expect(res.headers.get("access-control-allow-origin")).toBe("*");
      const body = (await res.json()) as {
        resource: string;
        authorization_servers: string[];
        bearer_methods_supported: string[];
      };
      expect(body.resource).toBe("https://mcp.kesai.dev/mcp");
      expect(body.authorization_servers).toEqual([ISSUER, TEST_ENV.SITE_URL]);
      expect(body.bearer_methods_supported).toContain("header");
    }

    const asRes = await app.request(
      "https://mcp.kesai.dev/.well-known/oauth-authorization-server",
      {},
      env,
    );
    expect(asRes.status).toBe(200);
    const asBody = (await asRes.json()) as { issuer: string; jwks_uri: string };
    expect(asBody.issuer).toBe(ISSUER);
    expect(asBody.jwks_uri).toBe(`${ISSUER}/.well-known/jwks.json`);
  });

  test("rejects unauthenticated POST /mcp with 401 and WWW-Authenticate resource_metadata", async () => {
    const env: Env = { ...TEST_ENV, CLERK_ISSUER: ISSUER };
    const app = createApp({ catalog: () => fixtureCatalog() });

    const res = await app.request(
      "https://mcp.kesai.dev/mcp",
      {
        method: "POST",
        headers: { "content-type": "application/json", accept: ACCEPT },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
      },
      env,
    );
    expect(res.status).toBe(401);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const wwwAuth = res.headers.get("www-authenticate") ?? "";
    expect(wwwAuth).toContain("Bearer");
    expect(wwwAuth).toContain(
      'resource_metadata="https://mcp.kesai.dev/.well-known/oauth-protected-resource"',
    );
  });

  test("accepts valid RS256 Clerk JWT and rejects tampered, expired, wrong-iss, wrong-aud, and alg:none tokens", async () => {
    const { publicJwk, signJwt } = await createRsaTestKey();
    const env: Env = { ...TEST_ENV, CLERK_ISSUER: ISSUER };
    const authFetch = (async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url === `${ISSUER}/.well-known/jwks.json`) {
        return Response.json({ keys: [publicJwk] });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const app = createApp({
      catalog: () => fixtureCatalog(),
      fetch: fakeFetch().fetch,
      authFetch,
    });
    const now = Math.floor(Date.now() / 1000);

    const postWithToken = (token: string) =>
      app.request(
        "https://mcp.kesai.dev/mcp",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            accept: ACCEPT,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        },
        env,
      );

    const validJwt = await signJwt({
      iss: ISSUER,
      sub: "user_123",
      aud: "https://mcp.kesai.dev/mcp",
      exp: now + 300,
      iat: now,
    });
    const okRes = await postWithToken(validJwt);
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as { result: { tools: unknown[] } };
    expect(okBody.result.tools.length).toBeGreaterThanOrEqual(6);

    // Tampered payload
    const [h, , s] = validJwt.split(".");
    const tampered = `${h}.${base64Url(JSON.stringify({ iss: ISSUER, sub: "user_evil", exp: now + 300 }))}.${s}`;
    expect((await postWithToken(tampered)).status).toBe(401);

    // Expired token
    const expired = await signJwt({ iss: ISSUER, sub: "user_123", exp: now - 60 });
    expect((await postWithToken(expired)).status).toBe(401);

    // Wrong issuer
    const wrongIss = await signJwt({
      iss: "https://evil.example.com",
      sub: "user_123",
      exp: now + 300,
    });
    expect((await postWithToken(wrongIss)).status).toBe(401);

    // Wrong audience
    const wrongAud = await signJwt({
      iss: ISSUER,
      sub: "user_123",
      aud: "https://other.example.com",
      exp: now + 300,
    });
    expect((await postWithToken(wrongAud)).status).toBe(401);

    // alg: none attack
    const algNone = `${base64Url(JSON.stringify({ alg: "none", typ: "JWT" }))}.${base64Url(JSON.stringify({ iss: ISSUER, sub: "user_123", exp: now + 300 }))}.sig`;
    expect((await postWithToken(algNone)).status).toBe(401);
  });

  test("verifies opaque Clerk OAuth 2.1 access tokens via Backend API", async () => {
    const env: Env = {
      ...TEST_ENV,
      CLERK_ISSUER: ISSUER,
      CLERK_SECRET_KEY: "sk_test_dummy",
      CLERK_API_URL: "https://api.clerk.test",
    };
    const authFetch = (async (input: string | URL | Request, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url === "https://api.clerk.test/v1/oauth_applications/access_tokens/verify") {
        const headers = new Headers(init?.headers);
        expect(headers.get("authorization")).toBe("Bearer sk_test_dummy");
        const parsed = JSON.parse(String(init?.body ?? "{}")) as { secret?: string };
        if (parsed.secret === "oat_valid_token") {
          return Response.json({
            active: true,
            subject: "user_oauth_42",
            client_id: "client_123",
            scopes: ["openid", "profile", "email"],
            expiration: Math.floor(Date.now() / 1000) + 600,
          });
        }
        if (parsed.secret === "oat_inactive_token") {
          return Response.json({ active: false, subject: "user_oauth_42" });
        }
        return Response.json(
          { errors: [{ code: "oauth_access_token_not_found" }] },
          { status: 404 },
        );
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;

    const app = createApp({ catalog: () => fixtureCatalog(), authFetch });

    const callWith = (token: string) =>
      app.request(
        "https://mcp.kesai.dev/mcp",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            accept: ACCEPT,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        },
        env,
      );

    expect((await callWith("oat_valid_token")).status).toBe(200);
    expect((await callWith("oat_inactive_token")).status).toBe(401);
    expect((await callWith("oat_unknown_token")).status).toBe(401);
  });

  test("accepts valid Auth.md agent tokens (ksm_*), caches lookup, and rejects revoked/expired tokens", async () => {
    const env: Env = { ...TEST_ENV, CLERK_ISSUER: ISSUER };
    const validToken = "ksm_valid_autonomous_agent_token_1234567890";
    const revokedToken = "ksm_revoked_autonomous_agent_token_1234567890";
    const expiredToken = "ksm_expired_autonomous_agent_token_1234567890";

    const hash = async (raw: string) => {
      const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
      return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, "0")).join("");
    };
    const [validHash, revokedHash, expiredHash] = await Promise.all([
      hash(validToken),
      hash(revokedToken),
      hash(expiredToken),
    ]);

    let lookupCount = 0;
    const app = createApp({
      catalog: () => fixtureCatalog(),
      agentTokenLookup: () => async (tokenHash) => {
        lookupCount += 1;
        if (tokenHash === validHash) {
          return {
            registrationId: "reg_agent_1",
            claimedByClerkUserId: null,
            scopes: ["mcp:read"],
            expiresAt: new Date(Date.now() + 3600_000),
            revoked: false,
          };
        }
        if (tokenHash === revokedHash) {
          return {
            registrationId: "reg_agent_2",
            claimedByClerkUserId: null,
            scopes: ["mcp:read"],
            expiresAt: new Date(Date.now() + 3600_000),
            revoked: true,
          };
        }
        if (tokenHash === expiredHash) {
          return {
            registrationId: "reg_agent_3",
            claimedByClerkUserId: null,
            scopes: ["mcp:read"],
            expiresAt: new Date(Date.now() - 1000),
            revoked: false,
          };
        }
        return null;
      },
    });

    const callWith = (token: string) =>
      app.request(
        "https://mcp.kesai.dev/mcp",
        {
          method: "POST",
          headers: {
            authorization: `Bearer ${token}`,
            "content-type": "application/json",
            accept: ACCEPT,
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list" }),
        },
        env,
      );

    expect((await callWith(validToken)).status).toBe(200);
    // Second call hits the 60s in-isolate cache (no extra DB/Hyperdrive query).
    expect((await callWith(validToken)).status).toBe(200);
    expect(lookupCount).toBe(1);

    expect((await callWith(revokedToken)).status).toBe(401);
    expect((await callWith(expiredToken)).status).toBe(401);
    expect((await callWith("ksm_unknown_token_1234567890")).status).toBe(401);
  });
});
