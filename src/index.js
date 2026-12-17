// WAHDA Trend Scout — an MCP connector that runs on Cloudflare Workers.
// Claude connects to:  https://<your-worker>.workers.dev/mcp/<ACCESS_KEY>
import { googleTrendsNow } from "./sources/googleTrends.js";
import { youtubeTrending, youtubeSearch } from "./sources/youtube.js";
import { socialSearchLinks } from "./sources/tiktok.js";
import { GCC, normCountries } from "./util.js";

const SERVER = { name: "wahda-trend-scout", title: "WAHDA Trend Scout", version: "0.1.0" };
const PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];

const HOW_TO_PRESENT = `For every trend you show, give exactly these four parts:
1. What the trend is (one or two plain sentences, and why it's popular in the Gulf right now).
2. Original video / reference link (use the "link" field exactly as given; never invent links).
3. Suggested WAHDA hook (one short opening line, Arabic and/or English).
4. How WAHDA could adapt it (two or three concrete ideas).
Do NOT write full scripts. Only write a script after the user explicitly approves a specific trend.
Skip items that are clearly not usable for a brand (tragedies, crime, politics, adult content).`;

const SERVER_INSTRUCTIONS = `WAHDA Trend Scout finds what's trending right now in Bahrain, Saudi Arabia and the GCC. ${HOW_TO_PRESENT}`;

const countriesSchema = {
  type: "array",
  items: { type: "string" },
  description: `Country codes: ${Object.entries(GCC)
    .map(([k, v]) => `${k} (${v})`)
    .join(", ")}, or "GCC" for all. Default: BH and SA.`,
};

const withSocial = (items) => items.map((t) => ({ ...t, see_it_on_social: socialSearchLinks(t.trend) }));

const TOOLS = [
  {
    name: "scout_trends",
    title: "Scout GCC trends",
    description:
      "Main tool. Pulls what's trending right now in the chosen Gulf countries from Google Trends and YouTube, " +
      "so you can pick trends for WAHDA content. Google trends come with see_it_on_social links that open TikTok and Instagram search for that topic. " + HOW_TO_PRESENT,
    inputSchema: {
      type: "object",
      properties: {
        countries: countriesSchema,
        sources: {
          type: "array",
          items: { type: "string", enum: ["google_trends", "youtube"] },
          description: "Which sources to use. Default: all.",
        },
        per_source: { type: "integer", minimum: 1, maximum: 25, description: "Items per source per country. Default 10." },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "google_trends_now",
    title: "Google Trends: trending searches",
    description: "What people are searching for on Google right now in a Gulf country. " + HOW_TO_PRESENT,
    inputSchema: {
      type: "object",
      properties: { countries: countriesSchema, limit: { type: "integer", minimum: 1, maximum: 25 } },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "youtube_trending",
    title: "YouTube: trending videos",
    description: "YouTube's trending videos chart for a Gulf country. " + HOW_TO_PRESENT,
    inputSchema: {
      type: "object",
      properties: { countries: countriesSchema, limit: { type: "integer", minimum: 1, maximum: 25 } },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
  {
    name: "youtube_search",
    title: "YouTube: top recent videos on a topic",
    description:
      "Most-viewed recent YouTube videos (Shorts by default) about a topic in a Gulf country. " +
      "Good for checking whether a trend has real video examples, e.g. 'رمضان', 'Bahrain cafe', 'Saudi wedding'. " +
      HOW_TO_PRESENT,
    inputSchema: {
      type: "object",
      required: ["query"],
      properties: {
        query: { type: "string", description: "Topic or keyword, Arabic or English." },
        country: { type: "string", description: "One country code, e.g. SA. Default SA." },
        days: { type: "integer", minimum: 1, maximum: 60, description: "Only videos from the last N days. Default 7." },
        shorts_only: { type: "boolean", description: "Only short videos. Default true." },
        limit: { type: "integer", minimum: 1, maximum: 25 },
      },
    },
    annotations: { readOnlyHint: true, openWorldHint: true },
  },
];

// Runs one fetch per country, keeping errors instead of failing everything.
async function perCountry(countries, fn) {
  const results = [];
  const errors = [];
  await Promise.all(
    countries.map(async (c) => {
      try {
        results.push(...(await fn(c)));
      } catch (e) {
        errors.push(`${c}: ${e.message}`);
      }
    })
  );
  return { results, errors };
}

function packResult(items, errors, extra = {}) {
  const payload = {
    found: items.length,
    how_to_present: HOW_TO_PRESENT,
    brand_notes: extra.brandNotes || undefined,
    trends: items,
    problems: errors.length ? errors : undefined,
  };
  return {
    content: [{ type: "text", text: JSON.stringify(payload, null, 2) }],
    isError: items.length === 0 && errors.length > 0,
  };
}

async function callTool(name, args, env) {
  args = args || {};
  const brandNotes = env.BRAND_NOTES;
  switch (name) {
    case "google_trends_now": {
      const { results, errors } = await perCountry(normCountries(args.countries), (c) =>
        googleTrendsNow(c, args.limit || 15)
      );
      return packResult(withSocial(results), errors, { brandNotes });
    }
    case "youtube_trending": {
      const { results, errors } = await perCountry(normCountries(args.countries), (c) =>
        youtubeTrending(env, c, args.limit || 15)
      );
      return packResult(results, errors, { brandNotes });
    }
    case "youtube_search": {
      if (!args.query) return packResult([], ["Please give a query."]);
      const country = normCountries([args.country || "SA"])[0] || "SA";
      try {
        const items = await youtubeSearch(env, {
          query: args.query,
          country,
          days: args.days || 7,
          shortsOnly: args.shorts_only !== false,
          limit: args.limit || 15,
        });
        return packResult(items, [], { brandNotes });
      } catch (e) {
        return packResult([], [e.message]);
      }
    }
    case "scout_trends": {
      const countries = normCountries(args.countries);
      const sources = args.sources?.length ? args.sources : ["google_trends", "youtube"];
      const n = args.per_source || 10;
      const all = [];
      const errs = [];
      const jobs = [];
      if (sources.includes("google_trends"))
        jobs.push(perCountry(countries, async (c) => withSocial(await googleTrendsNow(c, n))));
      if (sources.includes("youtube")) jobs.push(perCountry(countries, (c) => youtubeTrending(env, c, n)));
      for (const { results, errors } of await Promise.all(jobs)) {
        all.push(...results);
        errs.push(...errors);
      }
      return packResult(all, errs, { brandNotes });
    }
    default:
      return null;
  }
}

// ---- MCP over HTTP (JSON-RPC) ----

const rpcError = (id, code, message) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

async function handleRpc(msg, env) {
  if (!msg || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return rpcError(msg?.id, -32600, "Invalid request");
  }
  const isNotification = msg.id === undefined || msg.id === null;
  const { id, method, params } = msg;
  if (isNotification) return null;

  switch (method) {
    case "initialize": {
      const asked = params?.protocolVersion;
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: SERVER,
          instructions: SERVER_INSTRUCTIONS,
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      try {
        const result = await callTool(params?.name, params?.arguments, env);
        if (!result) return rpcError(id, -32602, `Unknown tool: ${params?.name}`);
        return { jsonrpc: "2.0", id, result };
      } catch (e) {
        return {
          jsonrpc: "2.0",
          id,
          result: { content: [{ type: "text", text: `Something went wrong: ${e.message}` }], isError: true },
        };
      }
    }
    case "resources/list":
      return { jsonrpc: "2.0", id, result: { resources: [] } };
    case "prompts/list":
      return { jsonrpc: "2.0", id, result: { prompts: [] } };
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
}

function safeEqual(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const parts = url.pathname.split("/").filter(Boolean);

    if (parts.length === 0) {
      return new Response(
        `WAHDA Trend Scout is running.\n` +
          `Access key set: ${env.ACCESS_KEY ? "yes" : "NO — add the ACCESS_KEY secret"}\n` +
          `YouTube key set: ${env.YOUTUBE_API_KEY ? "yes" : "no"}\n`,
        { headers: { "content-type": "text/plain; charset=utf-8" } }
      );
    }

    if (parts[0] !== "mcp") return new Response("Not found", { status: 404 });
    if (!env.ACCESS_KEY || env.ACCESS_KEY.length < 16 || !safeEqual(parts[1] || "", env.ACCESS_KEY)) {
      return new Response("Not found", { status: 404 });
    }

    if (request.method === "GET") {
      // We don't push messages to Claude, so there's no stream to open.
      return new Response("Method not allowed", { status: 405, headers: { allow: "POST" } });
    }
    if (request.method === "DELETE") return new Response(null, { status: 204 });
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    let body;
    try {
      body = await request.json();
    } catch {
      return json(rpcError(null, -32700, "Parse error"), 400);
    }

    if (Array.isArray(body)) {
      const out = (await Promise.all(body.map((m) => handleRpc(m, env)))).filter(Boolean);
      return out.length ? json(out) : new Response(null, { status: 202 });
    }
    const out = await handleRpc(body, env);
    return out ? json(out) : new Response(null, { status: 202 });
  },
};
