// Online lessons: who may join which call. Added 2 Dec 2026, before online lessons switch on (8 March 2027).
//
// A lesson code is made here for ONE lesson (it expires after 8 hours) and signed, so nobody can make or alter one.
// The video channel's name is never in a link: this endpoint hands it out only to the two people the lesson is for,
// after checking who they are with Supabase (their sign-in, and the database's own row-level security):
//   - the teacher: signed in as the teacher of the pupil's studio;
//   - the pupil: signed in as the family account that pupil belongs to.
// Anyone else, including someone holding a forwarded link, is refused.
import crypto from "node:crypto";
import { whoAmI, readJson } from "./_auth.js";
import { cors } from "./_cors.js";

const LIFETIME_MS = 8 * 3600e3;
const secret = () => process.env.LESSON_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const b64u = (buf) => Buffer.from(buf).toString("base64url");
const mac = (s) => crypto.createHmac("sha256", crypto.createHash("sha256").update("stuckato-lesson-v1|" + secret()).digest()).update(s).digest();

export function makeRoom(pupil, studio, now = Date.now()) {
  const body = b64u(JSON.stringify({ u: pupil, st: studio, n: b64u(crypto.randomBytes(16)), exp: now + LIFETIME_MS }));
  return body + "." + b64u(mac("room|" + body));
}
export function readRoom(token, now = Date.now()) {
  if (typeof token !== "string" || token.length > 600) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = mac("room|" + body), got = Buffer.from(sig, "base64url");
  if (got.length !== want.length || !crypto.timingSafeEqual(got, want)) return null;
  let p; try { p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); } catch { return null; }
  if (!p || !p.u || !p.st || !p.n || !(p.exp > now)) return null;
  return p;
}
export const channelFor = (p) => "lesson-" + mac("chan|" + p.n).toString("hex").slice(0, 40);

async function studentRow(token, userId) {
  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_ANON_KEY;
  // Runs as the caller: row-level security only returns the row to that pupil or to the teacher of their studio.
  const r = await fetch(`${url}/rest/v1/practicigo_students?user_id=eq.${encodeURIComponent(userId)}&select=user_id,studio_id,data`, { headers: { apikey: key, authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const rows = await r.json();
  return rows && rows[0] ? rows[0] : null;
}

export default async function handler(req, res) {
  if (cors(req, res)) return;
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!secret()) return res.status(503).json({ error: "Online lessons aren't set up on this server." });
  const who = await whoAmI(req);
  if (!who || !who.user || !who.me) return res.status(401).json({ error: "Sign in to Stuckato to join a lesson." });
  const { user, me, token } = who;
  const body = readJson(req);

  // Teacher: make a fresh code for one pupil's lesson.
  if (body.action === "create") {
    if (me.role !== "teacher") return res.status(403).json({ error: "Only the teacher can start a lesson." });
    const row = await studentRow(token, String(body.pupil || ""));
    if (!row || row.studio_id !== me.studio_id) return res.status(403).json({ error: "That pupil isn't in your studio." });
    const room = makeRoom(row.user_id, row.studio_id);
    return res.status(200).json({ room, exp: readRoom(room).exp });
  }

  // Join: the teacher arrives with the code; the pupil arrives with nothing and is given their current lesson.
  if (body.action === "join") {
    let p = null, row = null;
    if (body.room) {
      p = readRoom(body.room);
      if (!p) return res.status(410).json({ error: "This lesson link has expired. Start the lesson again from the pupil's page." });
      row = await studentRow(token, p.u);
    } else {
      if (me.role === "teacher") return res.status(400).json({ error: "Start the lesson from the pupil's page in Stuckato." });
      row = await studentRow(token, user.id);
      const current = row && row.data && row.data.lessonRoom;
      p = current ? readRoom(current) : null;
      if (!p) return res.status(200).json({ waiting: true, teacher: (row && row.data && row.data.teacherName) || "" });
    }
    if (!row || row.user_id !== p.u || row.studio_id !== p.st) return res.status(403).json({ error: "This lesson isn't yours." });
    const isTeacher = me.role === "teacher" && me.studio_id === p.st;
    const isPupil = user.id === p.u;
    if (!isTeacher && !isPupil) return res.status(403).json({ error: "This lesson isn't yours." });
    const pupilName = (row.data && row.data.profile && row.data.profile.name) || "your pupil";
    const teacherName = isTeacher ? me.name || "Teacher" : (row.data && row.data.teacherName) || "your teacher";
    return res.status(200).json({ role: isTeacher ? "teacher" : "pupil", channel: channelFor(p), exp: p.exp, name: isTeacher ? teacherName : pupilName, pupil: pupilName, teacher: teacherName });
  }

  return res.status(400).json({ error: "Unknown action." });
}
