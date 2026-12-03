// Lets the iPhone app (origin capacitor://localhost) call the /api functions.
// Browsers on stuckato.app are same-origin and never need this.
export const config = { matcher: "/api/:path*" };
const APP_ORIGIN = "capacitor://localhost";
export default function middleware(request) {
  if (request.method === "OPTIONS" && request.headers.get("origin") === APP_ORIGIN) {
    return new Response(null, { status: 204, headers: {
      "access-control-allow-origin": APP_ORIGIN,
      "access-control-allow-methods": "GET, POST, OPTIONS",
      "access-control-allow-headers": "authorization, content-type",
      "access-control-max-age": "86400" } });
  }
}
