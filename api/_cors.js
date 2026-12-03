// Lets the iPhone app (its pages come from capacitor://localhost) call these functions.
// A browser on stuckato.app is same-origin and never needs this; no other origin is allowed.
const APP_ORIGIN = "capacitor://localhost";
// Call first in every handler: true means the request was a preflight and has been answered.
export function cors(req, res) {
  if ((req.headers.origin || "") !== APP_ORIGIN) return false;
  res.setHeader("Access-Control-Allow-Origin", APP_ORIGIN);
  res.setHeader("Vary", "Origin");
  if (req.method !== "OPTIONS") return false;
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "authorization, content-type");
  res.setHeader("Access-Control-Max-Age", "86400");
  res.status(204).end();
  return true;
}
