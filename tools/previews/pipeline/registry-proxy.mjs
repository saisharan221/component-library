// Local registry proxy for libraries that list their own items as bare registryDependencies
// ("kanban" instead of "@diceui/kanban"). The shadcn CLI resolves bare names against shadcn's own
// registry and fails. The proxy serves each item from upstream with bare dependencies that exist in
// the library's own index rewritten to proxy URLs, so the CLI resolves them transitively.
// Opt-in per library: overrides/<lib>.json → { "proxyBareDeps": true }.
import http from "node:http";

export async function startRegistryProxy(resolveLibrary) {
  const server = http.createServer(async (req, res) => {
    const m = new URL(req.url, "http://x").pathname.match(/^\/r\/([^/]+)\/(.+)\.json$/);
    const lib = m && resolveLibrary(m[1]);
    if (!lib) return void res.writeHead(404).end();
    try {
      const upstream = lib.urlTemplate
        .replace("{style}", lib.style ?? "new-york-v4")
        .replace("{name}", m[2]);
      const r = await fetch(upstream, { signal: AbortSignal.timeout(15_000) });
      if (!r.ok) return void res.writeHead(r.status).end();
      const item = await r.json();
      item.registryDependencies = (item.registryDependencies ?? []).map((dep) =>
        typeof dep === "string" &&
        !dep.includes("/") &&
        !dep.startsWith("@") &&
        lib.ownItems.has(dep)
          ? `${origin}/r/${m[1]}/${dep}.json`
          : dep,
      );
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(item));
    } catch (error) {
      res.writeHead(502).end(String(error.message));
    }
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const origin = `http://127.0.0.1:${server.address().port}`;
  return { origin, close: () => new Promise((r) => server.close(r)) };
}
