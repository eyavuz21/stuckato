// The pilot agreement. stuckato.app/pilot posts here when a family presses "Send my agreement".
// It is saved first (practicigo_pilot_agreements, service-role key: the browser never writes to the table), then a
// copy is emailed to the addresses in practicigo_pilot_config. The family is told "sent" only once it is saved;
// if the email fails the row says emailed=false and it still shows in the teacher's list.
// Server-only secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, RESEND_API_KEY, REMINDER_FROM.
import { readJson } from "./_auth.js";

const clean = (v, n) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, n);

export function checkAgreement(b) {
  const who = b.who === "adult" ? "adult" : "parent";
  const signer = clean(b.name, 80), pupil = who === "adult" ? signer : clean(b.pupil, 40);
  if (who === "parent" && !pupil) return { error: "Please type the pupil's first name." };
  if (signer.split(" ").filter(Boolean).length < 2) return { error: "Please type your full name, first name and surname." };
  if (b.c1 !== true || b.c2 !== true) return { error: "Please tick the first two boxes. Without both, the pupil cannot take part." };
  return { row: { who, pupil_name: pupil, signer_name: signer, agree_taking_part: true, agree_recorded: true, agree_sound: b.c3 === true, page_version: clean(b.version, 40), source: "page" } };
}

export function agreementEmail(row, when) {
  const lines = [
    "STUCKATO PILOT: AGREEMENT RECEIVED",
    `Page version: ${row.page_version || "not given"}`,
    row.who === "adult" ? `Pupil (aged 18 or over): ${row.signer_name}` : `Pupil: ${row.pupil_name}`,
    row.who === "adult" ? null : `Agreed by: ${row.signer_name}, parent or guardian`,
    `Sent: ${when}`, "",
    "1. Taking part in the four-week pilot: YES",
    '2. Information under "What is recorded" collected and used without names: YES',
    `3. Sound recordings saved for the teacher (optional): ${row.agree_sound ? "YES" : "NO"}`, "",
    "Saved in Stuckato: the teacher sees it under Pilot agreements in the app.",
  ].filter((l) => l !== null);
  const subject = `Pilot agreement: ${row.who === "adult" ? row.signer_name : row.pupil_name}${row.agree_sound ? "" : " (no recordings)"}`;
  return { subject, text: lines.join("\n") };
}

export default async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  let body; try { body = readJson(req); } catch (e) { return res.status(400).json({ error: "Something went wrong reading the form. Please try again." }); }
  if (body.website) return res.status(200).json({ ok: true }); // the hidden field only a bot fills in
  const chk = checkAgreement(body); if (chk.error) return res.status(400).json({ error: chk.error });

  const url = process.env.SUPABASE_URL, key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) return res.status(503).json({ error: "Sending is not working right now. Please try again later, or reply to your teacher's message instead." });
  const h = { apikey: key, authorization: `Bearer ${key}`, "content-type": "application/json" };

  const cr = await fetch(`${url}/rest/v1/practicigo_pilot_config?select=studio_id,notify_to&id=eq.1`, { headers: h });
  const cfg = cr.ok ? (await cr.json())[0] : null;
  if (!cfg || !cfg.studio_id) return res.status(503).json({ error: "Sending is not working right now. Please try again later, or reply to your teacher's message instead." });

  const row = { ...chk.row, studio_id: cfg.studio_id };
  const ins = await fetch(`${url}/rest/v1/practicigo_pilot_agreements`, { method: "POST", headers: { ...h, prefer: "return=representation" }, body: JSON.stringify(row) });
  if (!ins.ok) return res.status(502).json({ error: "Your agreement was not sent. Please check your connection and press Send again." });
  const saved = (await ins.json())[0];

  const when = new Date().toLocaleString("en-GB", { day: "numeric", month: "long", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Europe/London" });
  let emailed = false, mail = { tried: 0 };
  const resend = process.env.RESEND_API_KEY, to = (cfg.notify_to || []).filter(Boolean);
  mail.key = !!resend; mail.to = to.length;
  if (resend && to.length) {
    const m = agreementEmail(row, when);
    for (let attempt = 0; attempt < 2 && !emailed; attempt++) {
      const r = await fetch("https://api.resend.com/emails", { method: "POST", headers: { authorization: `Bearer ${resend}`, "content-type": "application/json" },
        body: JSON.stringify({ from: ((process.env.REMINDER_FROM && !/resend\.dev/.test(process.env.REMINDER_FROM)) ? process.env.REMINDER_FROM : "Stuckato <hello@stuckato.app>"), to, subject: m.subject, text: m.text }) });
      emailed = r.ok; mail.tried++; mail.status = r.status;
      if (!r.ok) { try { const e = await r.json(); mail.error = String(e.message || e.name || "").slice(0, 200); } catch (e) { mail.error = "unreadable"; } }
    }
    if (emailed) await fetch(`${url}/rest/v1/practicigo_pilot_agreements?id=eq.${saved.id}`, { method: "PATCH", headers: h, body: JSON.stringify({ emailed: true }) });
  }
  return res.status(200).json({ ok: true, when, emailed, mail });
}
