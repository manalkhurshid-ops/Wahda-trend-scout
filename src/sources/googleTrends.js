// Google Trends "Trending now" — the public RSS feed per country. No key needed.
import { cachedFetchText } from "../util.js";

const FEED = (geo) => `https://trends.google.com/trending/rss?geo=${encodeURIComponent(geo)}`;

function decode(s) {
  return (s || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .trim();
}

function tag(block, name) {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`));
  return m ? decode(m[1]) : "";
}

export function parseTrendsRss(xml, geo) {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.map((item) => {
    const title = tag(item, "title");
    const news = (item.match(/<ht:news_item>[\s\S]*?<\/ht:news_item>/g) || []).map((n) => ({
      title: tag(n, "ht:news_item_title"),
      url: tag(n, "ht:news_item_url"),
      source: tag(n, "ht:news_item_source"),
    }));
    return {
      source: "Google Trends",
      country: geo,
      trend: title,
      approx_searches: tag(item, "ht:approx_traffic"),
      started: tag(item, "pubDate"),
      link: `https://trends.google.com/trends/explore?geo=${geo}&date=now%207-d&q=${encodeURIComponent(title)}`,
      news,
    };
  });
}

export async function googleTrendsNow(geo, limit = 15) {
  const xml = await cachedFetchText(FEED(geo), { ttl: 1800 });
  if (!xml.includes("<rss")) throw new Error(`Google Trends gave an unexpected reply for ${geo}`);
  return parseTrendsRss(xml, geo).slice(0, limit);
}
