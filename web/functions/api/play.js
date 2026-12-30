// Cloudflare Pages Function: POST /api/play
// Anonymous step counter of the 3D demonstrator (/models/oilfield-shift/): page opened, loaded, shift started, finished...
// Stores daily totals only. No cookies, no IP address, no user agent, no visitor id.
// Needs a D1 binding named PLAYS (database "oilfield-shift-stats"); without it the function answers 204 and stores nothing.
// A new or changed binding takes effect only with the next deployment.

const STEPS = new Set(["open", "ready", "nogl", "fail", "film", "film_demo", "start", "demo", "order", "end_ok", "end_miss", "demo_ok", "demo_miss"]);
const LEVELS = new Set(["", "end", "skip", "slow", "error", "easy", "mid", "hard", "demo", "under10", "10to30", "30to60", "over60",
  "gpu_play", "gpu_menu", "black", "again", "load"]); // the last five: why the graphics failed
const SQL = `INSERT INTO steps (day, env, step, dev, lang, level, n) VALUES (?1, ?2, ?3, ?4, ?5, ?6, 1)
  ON CONFLICT (day, env, step, dev, lang, level) DO UPDATE SET n = n + 1`;

const done = (status = 204) => new Response(null, { status, headers: { "cache-control": "no-store" } });

export async function onRequestPost({ request, env }) {
  const url = new URL(request.url);
  let from = "";
  try { from = new URL(request.headers.get("origin") || "").host; } catch { /* no or bad Origin */ }
  if (from !== url.host) return done(403);
  const text = await request.text();
  if (text.length > 200) return done(400);
  let d;
  try { d = JSON.parse(text); } catch { return done(400); }
  if (!d || !STEPS.has(d.step) || !LEVELS.has(d.level ?? "")) return done(400);
  if (!env.PLAYS) return done();
  const where = url.hostname === "evgenymaradin.com" ? "prod" : "preview";
  try {
    await env.PLAYS.prepare(SQL)
      .bind(new Date().toISOString().slice(0, 10), where, d.step, d.dev === "phone" ? "phone" : "pc", d.lang === "ru" ? "ru" : "en", d.level ?? "")
      .run();
  } catch (e) { console.error("play counter", e.message); }
  return done();
}
