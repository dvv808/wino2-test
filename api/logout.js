// GET /api/logout → clears the login cookie and sends the browser to the login page. Vercel Edge Function.
import { COOKIE } from "../lib-server/auth.js";

export const config = { runtime: "edge" };

export default function handler(request) {
  const login = new URL("/login/", request.url);
  return new Response(null, {
    status: 302,
    headers: {
      Location: login.toString(),
      "Cache-Control": "no-store",
      "Set-Cookie": `${COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`,
    },
  });
}
