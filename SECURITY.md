# Security Policy

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues.

Instead, open a private security advisory using GitHub's built-in reporting flow:

- https://github.com/saisharan221/component-library/security/advisories/new

Include as much detail as possible:

- Affected component (`apps/web`, `apps/mcp`, `tools/previews`, `tools/registry`, or `packages/*`)
- Reproduction steps or proof-of-concept
- Potential impact

We aim to acknowledge reports within 48 hours and provide a timeline for remediation.

## Scope & Security Model

Kesai's security boundaries include:

- **Preview sandbox isolation:** Third-party component code is built in credential-free CI jobs (`.github/workflows/build-previews.yml`) and served from a separate origin (`https://previews.kesai.dev`) inside sandboxed iframes.
- **MCP transport hardening (`apps/mcp`):** Strict `Origin` validation (HTTP `403` for disallowed browser origins), per-IP rate limiting prior to body buffering, 256 KiB request body caps, single-message JSON-RPC enforcement, and origin-pinned, redirect-disabled, byte-capped source fetches.
- **Database schema isolation:** All application tables reside in the private `app` Postgres schema rather than `public`, and server-only tables (`shortlists`, `submissions`) are never exposed publicly without explicit `isPublic` filtering.
