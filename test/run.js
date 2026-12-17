// Quick self-test: talks to the connector the same way Claude does.
import worker from "../src/index.js";
const env = { ACCESS_KEY: "test-key-1234567890", YOUTUBE_API_KEY: process.env.YOUTUBE_API_KEY, BRAND_NOTES: process.env.BRAND_NOTES };
const call = async (body, key = env.ACCESS_KEY) => {
  const res = await worker.fetch(new Request(`https://x.dev/mcp/${key}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), env);
  return { status: res.status, body: res.status === 202 ? null : await res.json() };
};
const show = (label, r) => console.log(`\n== ${label} [${r.status}]\n` + String(JSON.stringify(r.body, null, 1)).slice(0, 1500));
show("wrong key", await call({ jsonrpc: "2.0", id: 0, method: "ping" }, "nope").catch(() => ({status: 404})));
show("initialize", await call({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }));
show("initialized notification", await call({ jsonrpc: "2.0", method: "notifications/initialized" }));
const list = await call({ jsonrpc: "2.0", id: 2, method: "tools/list" });
console.log("\n== tools:", list.body.result.tools.map((t) => t.name).join(", "));
for (const [name, args] of JSON.parse(process.argv[2] || "[]")) {
  const r = await call({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name, arguments: args } });
  console.log(`\n== ${name} ${JSON.stringify(args)} isError=${r.body.result?.isError}`);
  console.log((r.body.result?.content?.[0]?.text || JSON.stringify(r.body)).slice(0, 2500));
}
