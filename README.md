# WAHDA Trend Scout

An MCP connector for Claude that finds what's trending right now in Bahrain, Saudi Arabia and the GCC.

**Sources (all free):**
- Google Trends "Trending now" feed (BH, SA, AE, KW, QA, OM), with no key needed
- YouTube trending chart and topic search, which needs a free YouTube Data API key
- TikTok and Instagram: one-tap search links for each trend (neither offers a free, allowed way to list trending videos)

**Tools:** `scout_trends`, `google_trends_now`, `youtube_trending`, `youtube_search`

Runs on Cloudflare Workers (free plan). Claude connects to `https://<worker>.workers.dev/mcp/<ACCESS_KEY>`.

Secrets set in Cloudflare (never in this code):
- `ACCESS_KEY`: a long random password that's part of the connector address
- `YOUTUBE_API_KEY`: a YouTube Data API v3 key
- `BRAND_NOTES` (optional): a short description of WAHDA so the hooks fit the brand
