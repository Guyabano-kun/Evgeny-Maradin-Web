// Pages serves static files whole, but Safari on iPhone plays a video only from a server that answers Range requests with 206.
export async function onRequest({ request, env, next }) {
  if (request.method !== "GET" && request.method !== "HEAD") return next();
  const url = new URL(request.url), file = await env.ASSETS.fetch(new Request(url, { headers: { Accept: "*/*" } }));
  if (!file.ok || !url.pathname.endsWith(".mp4")) return file;
  const body = await file.arrayBuffer(), size = body.byteLength, h = new Headers(file.headers);
  h.set("Content-Type", "video/mp4"); h.set("Accept-Ranges", "bytes"); h.set("Cache-Control", "public, max-age=604800"); h.delete("Content-Encoding");
  const head = request.method === "HEAD", m = /^bytes=(\d*)-(\d*)$/.exec(request.headers.get("Range") ?? "");
  if (!m || (!m[1] && !m[2])) { h.set("Content-Length", String(size)); return new Response(head ? null : body, { status: 200, headers: h }); }
  const a = m[1] ? +m[1] : Math.max(0, size - +m[2]), b = m[1] && m[2] ? Math.min(+m[2], size - 1) : size - 1;
  if (a > b || a >= size) { h.set("Content-Range", `bytes */${size}`); return new Response(null, { status: 416, headers: h }); }
  h.set("Content-Range", `bytes ${a}-${b}/${size}`); h.set("Content-Length", String(b - a + 1));
  return new Response(head ? null : body.slice(a, b + 1), { status: 206, headers: h });
}
