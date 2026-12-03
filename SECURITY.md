# Security Policy

We take the security of **Kesai** (`kesai.dev`, `mcp.kesai.dev`, `previews.kesai.dev`) and our users seriously. Thank you for responsibly disclosing potential vulnerabilities.

## Supported Versions

Kesai deploys continuously from `main`. Security fixes are shipped directly to `main` and rolled out to production.

| Version / Target                                            | Supported |
| ----------------------------------------------------------- | --------- |
| `main` (`kesai.dev`, `mcp.kesai.dev`, `previews.kesai.dev`) | Yes       |
| Older commits / forks                                       | No        |

## Reporting a Vulnerability

Please **do not** report security vulnerabilities through public GitHub issues, pull requests, or discussions.

Instead, submit a private report through GitHub Security Advisories:

- **Private Security Advisory:** https://github.com/saisharan221/kesai/security/advisories/new

To help us reproduce and resolve the issue quickly, please include:

- Affected package or surface (`apps/web`, `apps/mcp`, `tools/previews`, `tools/registry`, `packages/*`, or a live domain)
- Clear reproduction steps or a minimal proof of concept
- Expected impact and any suggested remediation

### Response & Disclosure Timeline

- **Acknowledgment:** Within **48 hours** of receipt
- **Initial triage & severity assessment:** Within **5 business days**
- **Remediation & coordinated disclosure:** We will keep you updated as we ship a fix and agree on a responsible disclosure date (typically within 30 days for high/critical issues)

### Safe Harbor

We will not pursue legal action against researchers who conduct good-faith security testing against Kesai infrastructure, provided you:

- Avoid accessing, modifying, or exfiltrating other users' private data (such as private shortlists or auth tokens)
- Avoid denial-of-service, volumetric load testing, or automated scanning that degrades service availability
- Report findings promptly via our private advisory channel and allow reasonable time to remediate before public disclosure

## Security Architecture & Trust Boundaries

Kesai enforces defence-in-depth across four explicit boundaries:

1. **Isolated Third-Party Preview Sandbox (`tools/previews` → `previews.kesai.dev`):**
   - Upstream UI component bundles are compiled in credential-free GitHub Actions jobs (`.github/workflows/build-previews.yml`).
   - Built previews are hosted on a separate origin (`https://previews.kesai.dev`) and rendered inside sandboxed iframes — never executed on the `kesai.dev` origin.
2. **Hardened Remote MCP Server (`apps/mcp` → `mcp.kesai.dev`):**
   - OAuth 2.1 Bearer authentication via Clerk (`https://clerk.kesai.dev`) with RS256 JWKS verification and RFC 9728 / RFC 8414 metadata.
   - Strict `Origin` header allowlist (HTTP `403` on disallowed browser origins), per-IP rate limiting before body buffering, `256 KiB` request body cap, single-message JSON-RPC enforcement, and origin-pinned, redirect-disabled, byte-capped source fetches.
3. **Web Application & Privacy Headers (`apps/web` → `kesai.dev`):**
   - Strict Content-Security-Policy (`frame-ancestors 'none'`, `object-src 'none'`, explicit host allowlists), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, and `Permissions-Policy`.
   - First-party Google Consent Mode v2 (`default: denied`), keeping analytics cookieless until explicit opt-in.
4. **Database & Supply-Chain Controls (`packages/db`, `.github/`):**
   - All application tables live in the private `app` Postgres schema (never `public`) with least-privilege DB roles (`packages/db/sql/001_least_privilege.sql`) and CI-verified Drizzle migrations.
   - Automated CodeQL static analysis, Dependency Review, Dependabot security & version updates, GitHub Secret Scanning with Push Protection, and OpenSSF Scorecard monitoring.
