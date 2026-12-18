// POST /api/login {user, password, remember} → sets the signed login cookie. Vercel Edge Function.
import { COOKIE, makeToken, safeEqual } from "../lib-server/auth.js";

export const config = { runtime: "edge" };

const DAY = 24 * 60 * 60 * 1000;
const json = (status, body, headers = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers } });

export default async function handler(request) {
  if (request.method !== "POST") return json(405, { error: "method" });
  const PASSWORD = process.env.WINO_LOGIN_PASSWORD;
  const SECRET = process.env.WINO_LOGIN_SECRET;
  const USER = process.env.WINO_LOGIN_USER;
  if (!PASSWORD || !SECRET) return json(503, { error: "not-configured" });

  let body;
  try {
    body = await request.json();
  } catch {
    return json(400, { error: "body" });
  }
  const user = String(body?.user ?? "").trim().toLowerCase();
  const password = String(body?.password ?? "");
  const userOk = USER ? await safeEqual(user, USER.trim().toLowerCase(), SECRET) : true;
  const passwordOk = await safeEqual(password, PASSWORD, SECRET);
  if (!userOk || !passwordOk) {
    // Slows down guessing (no state on the edge, so no lockout).
    await new Promise((r) => setTimeout(r, 900));
    return json(401, { error: "wrong" });
  }

  const remember = Boolean(body?.remember);
  const ttl = remember ? 30 * DAY : 12 * 60 * 60 * 1000;
  const token = await makeToken(Date.now() + ttl, SECRET);
  const cookie = [`${COOKIE}=${encodeURIComponent(token)}`, "Path=/", "HttpOnly", "Secure", "SameSite=Lax", remember ? `Max-Age=${ttl / 1000}` : ""]
    .filter(Boolean)
    .join("; ");
  return json(200, { ok: true }, { "Set-Cookie": cookie });
}
