import { api } from "../../../server";
import type { NextRequest } from "next/server";
async function proxy(r: NextRequest) {
  const { pathname, search } = r.nextUrl;
  if (
    !pathname.startsWith("/api/v1/") ||
    r.headers.get("sec-fetch-site") === "cross-site" ||
    (r.headers.has("origin") &&
      (!URL.canParse(r.headers.get("origin")!) ||
        new URL(r.headers.get("origin")!).host !== r.headers.get("host")))
  )
    return new Response(null, { status: 403 });
  const headers = new Headers();
  const cookies = r.cookies
    .getAll()
    .filter((c) => ["session", "vse_po_99_guest"].includes(c.name))
    .map((c) => c.name + "=" + encodeURIComponent(c.value));
  if (cookies.length) headers.set("cookie", cookies.join("; "));
  for (const k of ["content-type", "idempotency-key", "user-agent", "accept"])
    if (r.headers.has(k)) headers.set(k, r.headers.get(k)!);
  const upstream = await fetch(api + pathname.slice(7) + search, {
    method: r.method,
    headers,
    cache: "no-store",
    redirect: "manual",
    body: r.body ? await r.arrayBuffer() : undefined,
    signal: r.signal,
  });
  const out = new Headers({
    "Cache-Control": "private, no-store, no-transform",
    "X-Accel-Buffering": "no",
    "Content-Type": upstream.headers.get("content-type") || "application/json",
  });
  for (const c of upstream.headers.getSetCookie()) out.append("Set-Cookie", c);
  return new Response(upstream.body, { status: upstream.status, headers: out });
}
export {
  proxy as GET,
  proxy as POST,
  proxy as DELETE,
  proxy as PUT,
  proxy as PATCH,
};
