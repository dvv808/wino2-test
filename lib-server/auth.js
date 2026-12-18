// Shared by middleware.js and api/login.js (Vercel, Edge runtime: Web Crypto only).
// Nothing secret lives here: the user name, password and signing key come from the Vercel environment variables
// WINO_LOGIN_USER (optional), WINO_LOGIN_PASSWORD and WINO_LOGIN_SECRET.

export const COOKIE = "wino_auth";
const enc = new TextEncoder();

async function hmacHex(message, secret) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Compares two strings without leaking where they differ (both are HMAC'd first, so lengths match). */
export async function safeEqual(a, b, secret) {
  const [x, y] = await Promise.all([hmacHex(String(a), secret), hmacHex(String(b), secret)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/** Token = "<expires ms>.<HMAC of it>". */
export async function makeToken(expires, secret) {
  return `${expires}.${await hmacHex(`wino-login:${expires}`, secret)}`;
}

export async function validToken(token, secret) {
  if (!token || !secret) return false;
  const [expires, sig] = token.split(".");
  if (!expires || !sig || !/^\d+$/.test(expires) || Number(expires) < Date.now()) return false;
  return safeEqual(sig, await hmacHex(`wino-login:${expires}`, secret), secret);
}

export function cookieOf(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i > 0 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}
