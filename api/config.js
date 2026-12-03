import { cors } from "./_cors.js";
// Public configuration for the page. The Supabase anon key is public by design; row-level security protects the data.
export default function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader("Cache-Control", "no-store");
  res.status(200).json({
    supabaseUrl: process.env.SUPABASE_URL || null,
    supabaseAnonKey: process.env.SUPABASE_ANON_KEY || null,
    plan: Boolean(process.env.ANTHROPIC_API_KEY),
    voice: Boolean(process.env.ELEVENLABS_API_KEY),
    vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    email: Boolean(process.env.RESEND_API_KEY),
    // Online lessons: optional TURN relay for networks that block direct video (TURN_URLS comma-separated).
    // TURN credentials are meant to be handed to browsers; use a provider's time-limited ones in production.
    iceServers: process.env.TURN_URLS
      ? [{ urls: ["stun:stun.l.google.com:19302"] }, { urls: process.env.TURN_URLS.split(",").map((u) => u.trim()), username: process.env.TURN_USERNAME || undefined, credential: process.env.TURN_CREDENTIAL || undefined }]
      : null,
  });
}
