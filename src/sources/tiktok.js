// TikTok and Instagram have no free, allowed way to list trending videos.
// What we can do legitimately: give one-tap links that open TikTok and
// Instagram search for each trend, so the team sees real videos.
// Links that open TikTok / Instagram search for a topic, so the team can
// see real videos for any trend in one tap.
export function socialSearchLinks(topic) {
  const q = encodeURIComponent(topic);
  const tag = encodeURIComponent(topic.replace(/[\s#]+/g, "").toLowerCase());
  const links = { tiktok_search: `https://www.tiktok.com/search?q=${q}` };
  if (topic.trim().split(/\s+/).length <= 3) {
    links.tiktok_hashtag = `https://www.tiktok.com/tag/${tag}`;
    links.instagram_hashtag = `https://www.instagram.com/explore/tags/${tag}/`;
  }
  return links;
}
