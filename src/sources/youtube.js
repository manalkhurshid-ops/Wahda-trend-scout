// YouTube Data API v3 (free key, 10,000 units/day).
// mostPopular costs 1 unit; search costs 100 units — results are cached.
import { cachedFetchJson } from "../util.js";

const API = "https://www.googleapis.com/youtube/v3";

function secs(iso) {
  const m = (iso || "").match(/PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/);
  if (!m) return 0;
  return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
}

function shape(v, country) {
  const s = v.snippet || {};
  const st = v.statistics || {};
  const len = secs(v.contentDetails?.duration);
  const short = len > 0 && len <= 180;
  return {
    source: "YouTube",
    country,
    trend: s.title,
    channel: s.channelTitle,
    published: s.publishedAt,
    views: st.viewCount ? Number(st.viewCount) : null,
    likes: st.likeCount ? Number(st.likeCount) : null,
    comments: st.commentCount ? Number(st.commentCount) : null,
    length_seconds: len,
    is_short: short,
    tags: (s.tags || []).slice(0, 10),
    description: (s.description || "").slice(0, 300),
    link: short ? `https://www.youtube.com/shorts/${v.id}` : `https://www.youtube.com/watch?v=${v.id}`,
  };
}

function needKey(env) {
  if (!env.YOUTUBE_API_KEY) {
    throw new Error("YouTube is not set up yet: the YOUTUBE_API_KEY secret is missing in Cloudflare.");
  }
  return env.YOUTUBE_API_KEY;
}

// Videos trending on YouTube in a country right now.
export async function youtubeTrending(env, country, limit = 15) {
  const key = needKey(env);
  const url =
    `${API}/videos?part=snippet,statistics,contentDetails&chart=mostPopular` +
    `&regionCode=${country}&maxResults=${Math.min(limit, 50)}&key=${key}`;
  const data = await cachedFetchJson(url, { ttl: 3600, cacheKey: url.replace(key, "KEY") });
  return (data.items || []).map((v) => shape(v, country));
}

// Most-viewed recent videos for a topic in a country (e.g. "رمضان", "Bahrain food").
export async function youtubeSearch(env, { query, country = "SA", days = 7, shortsOnly = true, limit = 15 }) {
  const key = needKey(env);
  const after = new Date(Date.now() - days * 86400000).toISOString();
  const searchUrl =
    `${API}/search?part=id&type=video&order=viewCount&maxResults=${Math.min(limit, 50)}` +
    `&regionCode=${country}&relevanceLanguage=ar&publishedAfter=${encodeURIComponent(after.slice(0, 13) + ":00:00Z")}` +
    (shortsOnly ? "&videoDuration=short" : "") +
    `&q=${encodeURIComponent(query)}&key=${key}`;
  const found = await cachedFetchJson(searchUrl, { ttl: 6 * 3600, cacheKey: searchUrl.replace(key, "KEY") });
  const ids = (found.items || []).map((i) => i.id?.videoId).filter(Boolean);
  if (!ids.length) return [];
  const vidsUrl = `${API}/videos?part=snippet,statistics,contentDetails&id=${ids.join(",")}&key=${key}`;
  const vids = await cachedFetchJson(vidsUrl, { ttl: 6 * 3600, cacheKey: vidsUrl.replace(key, "KEY") });
  return (vids.items || []).map((v) => shape(v, country)).sort((a, b) => (b.views || 0) - (a.views || 0));
}
