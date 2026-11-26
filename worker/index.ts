/**
 * Worker entry for timething.
 *
 * The app is entirely client-side: the Worker serves the Vite-built SPA
 * through the ASSETS binding (configured in wrangler.toml) plus one tiny
 * endpoint:
 *
 *   GET /api/health  — liveness check, returns {status, version}
 *
 * PDFs are generated in the browser (src/lib/export.tsx). A server-side
 * Browser Rendering path used to live here; it was removed because the
 * in-browser PDF is better, and it sent the user's zones to the server.
 */

interface Env {
  ASSETS: Fetcher;
  VERSION?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ status: "ok", version: env.VERSION ?? "dev" });
    }

    // Everything else: static assets (SPA fallback is configured in wrangler.toml).
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
