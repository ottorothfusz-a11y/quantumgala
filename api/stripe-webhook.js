// Quantum Gala: Stripe webhook. Runs at /api/stripe-webhook.
// When someone really pays (checkout.session.completed, payment_status "paid"):
//   1. their row in gala_requests gets status "paid" (or a new row is added),
//   2. they get the "Je plek staat vast" email,
//   3. you get a short notification (if NOTIFY_EMAIL is set).
//
// Environment variables (Vercel > quantumgala > Settings > Environment Variables):
//   STRIPE_WEBHOOK_SECRET   Stripe > Developers > Webhooks > your endpoint > Signing secret (whsec_...)
//   RESEND_API_KEY, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (already set)
//   NOTIFY_EMAIL            optional

const crypto = require("crypto");
const { confirmationHtml, confirmationText, COPY, sendEmail } = require("./request.js");

function readRaw(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", c => chunks.push(typeof c === "string" ? Buffer.from(c) : c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function verify(payload, header, secret) {
  if (!header || !secret) return false;
  const parts = Object.fromEntries(header.split(",").map(p => p.split("=")).filter(p => p.length === 2).map(([k, v]) => [k, v]));
  const sigs = header.split(",").filter(p => p.startsWith("v1=")).map(p => p.slice(3));
  const t = parts.t;
  if (!t || !sigs.length) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false; // older than 10 min
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex");
  return sigs.some(s => s.length === expected.length && crypto.timingSafeEqual(Buffer.from(s), Buffer.from(expected)));
}

async function markPaid({ email, name, phone, amount, link }) {
  const SB = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!SB || !KEY) return;
  const h = { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" };
  const r = await fetch(`${SB}/rest/v1/gala_requests?email=eq.${encodeURIComponent(email)}`, {
    method: "PATCH", headers: { ...h, Prefer: "return=representation" }, body: JSON.stringify({ status: "paid" }),
  });
  const rows = r.ok ? await r.json() : [];
  if (!rows.length) {
    await fetch(`${SB}/rest/v1/gala_requests`, {
      method: "POST", headers: { ...h, Prefer: "return=minimal" },
      body: JSON.stringify({ name: name || email, phone: phone || "-", email, source: `stripe-${link}`, status: "paid", user_agent: `stripe ${amount}` }),
    });
  }
}

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).end(); }
  const payload = await readRaw(req);
  if (!verify(payload, req.headers["stripe-signature"], process.env.STRIPE_WEBHOOK_SECRET)) {
    console.warn("stripe-webhook: bad or missing signature");
    return res.status(400).json({ ok: false });
  }
  let ev; try { ev = JSON.parse(payload); } catch { return res.status(400).json({ ok: false }); }

  if (ev.type === "checkout.session.completed" && ev.data && ev.data.object && ev.data.object.payment_status === "paid") {
    const s = ev.data.object;
    const cd = s.customer_details || {};
    const email = String(cd.email || s.customer_email || "").toLowerCase();
    const name = String(cd.name || "").trim();
    const phone = String(cd.phone || "").replace(/[^\d+]/g, "");
    const amount = `${((s.amount_total || 0) / 100).toFixed(2)} ${String(s.currency || "eur").toUpperCase()}`;
    const link = (s.amount_total || 0) >= 50000 ? "regulier" : "member";
    console.log("GALA_PAID " + JSON.stringify({ email, name, amount, link, session: s.id }));
    if (email) {
      try { await markPaid({ email, name, phone, amount, link }); } catch (e) { console.error("mark paid failed", e.message); }
      const first = (name.split(/\s+/)[0]) || "daar";
      const from = process.env.MAIL_FROM || "Quantum Gala <gala@quantumgala.nl>";
      const jobs = [];
      if (process.env.RESEND_API_KEY) {
        jobs.push(sendEmail({ from, to: [email], subject: COPY.paid.subject(first), html: confirmationHtml(first, "paid"), text: confirmationText(first, "paid") }));
        if (process.env.NOTIFY_EMAIL) {
          jobs.push(sendEmail({ from, to: [process.env.NOTIFY_EMAIL], subject: `Betaald (${link}): ${name || email} · ${amount}`, text: `Naam: ${name}\nE-mail: ${email}\nTelefoon: ${phone || "-"}\nBedrag: ${amount}\nStripe sessie: ${s.id}` }));
        }
      }
      (await Promise.allSettled(jobs)).forEach(r => { if (r.status === "rejected") console.error(r.reason); });
    }
  }
  return res.status(200).json({ received: true });
};

module.exports.config = { api: { bodyParser: false } };
