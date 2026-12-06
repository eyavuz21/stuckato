// Lets the phone apps call these functions: the iPhone app's pages come from
// capacitor://localhost, the Android app's from https://localhost.
// A browser on stuckato.app is same-origin and never needs this; no other origin is allowed.
const APP_ORIGINS = ["capacitor://localhost", "https://localhost"];
// Call first in every handler: true means the request was a preflight and has been answered.
export function cors(req, res) {
  const origin = req.headers.origin || "";
  if (!APP_ORIGINS.includes(origin)) return false;
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Vary", "Origin");
  if (req.method !== "OPTIONS") return false;
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
  res.setHeader("Access-Control-Max-Age", "86400");
  res.status(204).end();
  return true;
}
