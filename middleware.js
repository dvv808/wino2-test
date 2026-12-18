// Vercel Routing Middleware: nothing of the prototype is served without a valid login cookie.
// Open without login: the login page and its images, the login endpoint, favicon and the link-preview image.
import { COOKIE, cookieOf, validToken } from "./lib-server/auth.js";

export const config = { matcher: "/:path*" };

const OPEN = [/^\/login(\/|$)/, /^\/api\/(login|logout)$/, /^\/(favicon\.png|apple-touch-icon\.png|og-image\.png|robots\.txt)$/];

export default async function middleware(request) {
  const url = new URL(request.url);
  if (OPEN.some((re) => re.test(url.pathname))) return new Response(null, { headers: { "x-middleware-next": "1" } });

  if (await validToken(cookieOf(request, COOKIE), process.env.WINO_LOGIN_SECRET)) {
    return new Response(null, { headers: { "x-middleware-next": "1" } });
  }

  // Pages go to the login (the browser keeps the #route across the redirect); files get a plain 401.
  const page = url.pathname === "/" || url.pathname.endsWith(".html") || !url.pathname.includes(".");
  if (!page) return new Response("Unauthorized", { status: 401, headers: { "Cache-Control": "no-store" } });
  const next = url.pathname + url.search;
  const login = new URL("/login/", url);
  if (next !== "/") login.searchParams.set("next", next);
  return new Response(null, { status: 302, headers: { Location: login.toString(), "Cache-Control": "no-store" } });
}
