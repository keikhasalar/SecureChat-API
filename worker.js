const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Cache-Control": "no-store"
};
const json = (data, status=200, extra={}) => new Response(JSON.stringify(data), {
  status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", ...extra }
});
const fail = (message, status=502) => json({ ok:false, error:message, source:"aparat" }, status);
const now = () => new Date().toISOString();

export default {
  async fetch(request) {
    if (request.method === "OPTIONS") return new Response(null, { headers:CORS });
    const url = new URL(request.url);
    if (request.method !== "GET") return fail("Only GET requests are supported.", 405);

    if (url.pathname === "/" || url.pathname === "/api/health") {
      return json({ ok:true, name:"TrendAI API", version:"1.0.0", source:"Aparat", time:now() });
    }

    if (url.pathname !== "/api/trends" && url.pathname !== "/api/trendai/aparat/trends") {
      return fail("Route not found.", 404);
    }

    const category = url.searchParams.get("category") || "mostviewed";
    const page = Number(url.searchParams.get("page") || "1");
    const limit = Number(url.searchParams.get("limit") || "30");
    if (!/^[a-zA-Z0-9_-]{1,80}$/.test(category)) return fail("Invalid category.", 400);
    if (!Number.isInteger(page) || page < 1 || page > 100) return fail("Page must be between 1 and 100.", 400);
    if (!Number.isInteger(limit) || limit < 1 || limit > 40) return fail("Limit must be between 1 and 40.", 400);

    const upstream = new URL("https://www.aparat.com/etc/api/videoByCat/cat/" + encodeURIComponent(category));
    upstream.searchParams.set("page", String(page));
    upstream.searchParams.set("perpage", String(limit));

    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);
      let response;
      try {
        response = await fetch(upstream.toString(), {
          method:"GET",
          signal:controller.signal,
          headers:{
            "Accept":"application/json, text/plain, */*",
            "Referer":"https://www.aparat.com/",
            "User-Agent":"Mozilla/5.0 (compatible; TrendAI/1.0)"
          }
        });
      } finally {
        clearTimeout(timeout);
      }
      if (!response.ok) return fail("Aparat upstream returned HTTP " + response.status + ".", 502);
      const contentType = response.headers.get("content-type") || "";
      const raw = await response.text();
      let data;
      try { data = JSON.parse(raw); }
      catch { return fail("Aparat did not return valid JSON (content-type: " + contentType + ").", 502); }
      return json({
        ok:true,
        source:"aparat",
        category,
        page,
        limit,
        fetched_at:now(),
        data,
        notice:"Unofficial public Aparat endpoint. Its availability and response format may change."
      }, 200, { "Cache-Control":"public, max-age=30" });
    } catch (error) {
      const message = error && error.name === "AbortError"
        ? "Aparat request timed out."
        : "Could not connect to Aparat.";
      return fail(message, 502);
    }
  }
};
