// Small helpers shared by all sources.

const UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";

// Fetch a URL as text, keeping a copy in Cloudflare's cache for `ttl` seconds
// so repeated questions don't hammer the source (or use up YouTube quota).
export async function cachedFetchText(url, { ttl = 1800, headers = {}, cacheKey } = {}) {
  const cache = globalThis.caches?.default;
  const keyReq = new Request(cacheKey || url);
  if (cache) {
    const hit = await cache.match(keyReq);
    if (hit) return hit.text();
  }
  const res = await fetch(url, { headers: { "user-agent": UA, "accept-language": "en,ar;q=0.8", ...headers } });
  const body = await res.text();
  if (!res.ok) {
    const err = new Error(`${new URL(url).hostname} answered ${res.status}: ${body.slice(0, 300)}`);
    err.status = res.status;
    throw err;
  }
  if (cache) {
    await cache.put(keyReq, new Response(body, { headers: { "cache-control": `public, max-age=${ttl}` } }));
  }
  return body;
}

export async function cachedFetchJson(url, opts) {
  return JSON.parse(await cachedFetchText(url, opts));
}

export const GCC = {
  BH: "Bahrain",
  SA: "Saudi Arabia",
  AE: "United Arab Emirates",
  KW: "Kuwait",
  QA: "Qatar",
  OM: "Oman",
};

export function normCountries(list) {
  const all = Object.keys(GCC);
  if (!list || !list.length) return ["BH", "SA"];
  const out = [];
  for (const c of list) {
    const up = String(c).trim().toUpperCase();
    if (up === "GCC" || up === "ALL") out.push(...all);
    else if (GCC[up]) out.push(up);
    else {
      const byName = all.find((k) => GCC[k].toUpperCase() === up);
      if (byName) out.push(byName);
    }
  }
  return [...new Set(out)];
}
