// Who can join an online lesson (api/lesson.js), with Supabase mocked: row-level security returns a pupil's row
// only to that pupil or to the teacher of their studio, as the real database does.
import test from "node:test";
import assert from "node:assert/strict";

process.env.SUPABASE_SERVICE_ROLE_KEY = "k".repeat(40); process.env.SUPABASE_URL = "https://x"; process.env.SUPABASE_ANON_KEY = "anon";
const users = { T: { id: "T", me: { role: "teacher", name: "Melisande", studio_id: "S1" } }, P: { id: "P", me: { role: "student", name: "Sam", studio_id: "S1" } },
  X: { id: "X", me: { role: "student", name: "Stranger", studio_id: "S2" } }, T2: { id: "T2", me: { role: "teacher", name: "Other", studio_id: "S2" } } };
const rows = { P: { user_id: "P", studio_id: "S1", data: { profile: { name: "Sam" }, teacherName: "Melisande" } } };
globalThis.fetch = async (url, opt) => {
  const u = users[(opt.headers.authorization || "").slice(7)]; const J = (o, ok = true) => ({ ok, json: async () => o });
  if (url.endsWith("/auth/v1/user")) return u ? J({ id: u.id }) : J({}, false);
  if (url.includes("practicigo_me")) return J(u.me);
  const row = rows[decodeURIComponent(url.match(/user_id=eq\.([^&]+)/)[1])];
  return J(row && (row.user_id === u.id || (u.me.role === "teacher" && u.me.studio_id === row.studio_id)) ? [row] : []);
};
const mod = await import("../api/lesson.js");
const call = async (tok, body) => { let st, js; const res = { setHeader() {}, status(c) { st = c; return this; }, json(o) { js = o; return this; } };
  await mod.default({ method: "POST", headers: tok ? { authorization: "Bearer " + tok } : {}, body }, res); return { st, js }; };

test("codes are signed, single-use secrets that expire", () => {
  const t = mod.makeRoom("P", "S1"), p = mod.readRoom(t);
  assert.ok(p); assert.equal(mod.readRoom(t, Date.now() + 9 * 3600e3), null);
  const forged = Buffer.from(JSON.stringify({ ...p, u: "X" })).toString("base64url") + "." + t.split(".")[1];
  assert.equal(mod.readRoom(forged), null);
  assert.notEqual(mod.channelFor(p), mod.channelFor(mod.readRoom(mod.makeRoom("P", "S1"))));
});
test("only the pupil's teacher can start a lesson", async () => {
  assert.equal((await call(null, { action: "create", pupil: "P" })).st, 401);
  assert.equal((await call("P", { action: "create", pupil: "P" })).st, 403);
  assert.equal((await call("T2", { action: "create", pupil: "P" })).st, 403);
  assert.equal((await call("T", { action: "create", pupil: "P" })).st, 200);
});
test("only the teacher and that pupil get the channel; a forwarded link gets nobody else in", async () => {
  delete rows.P.data.lessonRoom;
  assert.deepEqual((await call("P", { action: "join" })).js, { waiting: true, teacher: "Melisande" });
  const { js: { room } } = await call("T", { action: "create", pupil: "P" }); rows.P.data.lessonRoom = room;
  const t = await call("T", { action: "join", room }), p = await call("P", { action: "join" });
  assert.equal(t.js.role, "teacher"); assert.equal(p.js.role, "pupil"); assert.equal(t.js.channel, p.js.channel);
  assert.equal((await call("X", { action: "join", room })).st, 403);
  assert.equal((await call("T2", { action: "join", room })).st, 403);
  assert.equal((await call("X", { action: "join" })).js.waiting, true); // a stranger's own account has no lesson, and never sees Sam's
  assert.equal((await call("T", { action: "join", room: room.slice(0, -3) + "AAA" })).st, 410);
});
