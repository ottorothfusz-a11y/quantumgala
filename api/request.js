// Quantum Gala: stores a seat request and sends a branded confirmation email.
// Runs as a Vercel serverless function at /api/request. No npm packages needed.
//
// Environment variables (Vercel > Project > Settings > Environment Variables):
//   SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY  (already set via the Supabase integration)
//   RESEND_API_KEY   set by the Resend integration (quantumgala-mail). Without it no email is sent.
//   MAIL_FROM        e.g. Quantum Gala <gala@quantumgala.nl>  (domain must be verified in Resend)
//   NOTIFY_EMAIL     where you get a short "new request" email (optional)
//   SITE_URL         e.g. https://www.quantumgala.nl (used for the images in the email)

const SITE = (process.env.SITE_URL || "https://www.quantumgala.nl").replace(/\/$/, "");

function esc(s) {
  return String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// kind: "site" (aanvraag niet-lid), "member" (member checkout), "sponsor"
const COPY = {
  site: {
    subject: f => `Je staat op de lijst, ${f}`,
    title: f => `Je staat op de lijst, ${f}.`,
    intro: "We hebben je aanvraag voor het Quantum Gala ontvangen. Er zijn maar 10 plekken voor mensen buiten Quantum, dus we bekijken elke aanvraag persoonlijk.",
    steps: [
      ["We bekijken je aanvraag", "Binnen 48 uur."],
      ["Sophie stuurt je een WhatsApp", "Om kennis te maken en je vragen te beantwoorden."],
      ["Je zet je plek vast", "Daarna krijg je de locatie en alle details."],
    ],
    button: null,
  },
  member: {
    subject: f => `Je member-plek voor het gala, ${f}`,
    title: f => `Bijna klaar, ${f}.`,
    intro: "Je gegevens voor het Quantum Gala zijn binnen, met het member-tarief van €300 excl. btw. Heb je de betaling al afgerond? Dan staat je plek vast.",
    steps: [
      ["Betaling", "Nog niet afgerond? Gebruik de knop hieronder."],
      ["Bevestiging", "Na je betaling krijg je een bevestiging van ons en een betaalbewijs van Stripe."],
      ["Locatie en programma", "Die ontvang je voor 19 december per e-mail."],
    ],
    button: ["Betaling afronden", `${SITE}/member`],
  },
  checkout: {
    subject: f => `Je plek voor het gala, ${f}`,
    title: f => `Bijna klaar, ${f}.`,
    intro: "Je gegevens voor het Quantum Gala zijn binnen. Heb je de betaling al afgerond? Dan staat je plek vast.",
    steps: [
      ["Betaling", "Nog niet afgerond? Gebruik de knop hieronder."],
      ["Bevestiging", "Na je betaling krijg je een bevestiging van ons en een betaalbewijs van Stripe."],
      ["Locatie en programma", "Die ontvang je voor 19 december per e-mail."],
    ],
    button: ["Betaling afronden", `${SITE}/checkout`],
  },
  paid: {
    subject: f => `Je plek staat vast, ${f}`,
    title: f => `Je plek staat vast, ${f}.`,
    intro: "Je betaling voor het Quantum Gala is binnen. Welkom aan tafel op 19 december.",
    steps: [
      ["Betaalbewijs", "Die heb je los van Stripe ontvangen."],
      ["Locatie en programma", "Die ontvang je voor 19 december per e-mail."],
      ["Dresscode", "Black tie."],
    ],
    button: null,
  },
  sponsor: {
    subject: f => `Je partneraanvraag, ${f}`,
    title: f => `Bedankt, ${f}.`,
    intro: "We hebben je aanvraag ontvangen om partner te worden van het Quantum Gala op 19 december 2026.",
    steps: [
      ["We nemen contact op via WhatsApp", "Binnen 48 uur, om het door te spreken."],
      ["Je krijgt het voorstel", "Zichtbaarheid, tickets en content, op papier."],
      ["Je merk gaat live", "Branding, reels en promotie voor de avond."],
    ],
    button: null,
  },
};

function kindOf(source) {
  if (source === "sponsor") return "sponsor";
  if (String(source).startsWith("member")) return "member";
  if (String(source).startsWith("checkout")) return "checkout";
  return "site";
}

function confirmationHtml(first, kind) {
  const c = COPY[kind] || COPY.site;
  const step = (n, title, sub) => `
          <tr><td style="padding:16px 0;border-top:1px solid #222222">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
              <td width="34" valign="top" style="font-family:Helvetica,Arial,sans-serif;font-size:13px;font-weight:600;color:#8a8a8a;padding-top:2px">0${n}</td>
              <td style="font-family:Helvetica,Arial,sans-serif;font-size:16px;font-weight:600;color:#f2f2f2">${title}
                <div style="font-size:14px;font-weight:400;color:#8a8a8a;margin-top:3px;line-height:1.45">${sub}</div></td>
            </tr></table></td></tr>`;
  const btn = c.button ? `
          <tr><td style="padding:28px 0 0">
            <a href="${c.button[1]}" style="display:inline-block;background:#f2f2f2;color:#000000;font-family:Helvetica,Arial,sans-serif;font-size:15px;font-weight:600;text-decoration:none;padding:14px 26px;border-radius:999px">${c.button[0]}</a>
          </td></tr>` : "";
  return `<!doctype html><html lang="nl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><meta name="supported-color-schemes" content="dark"><title>Quantum Gala</title></head>
<body style="margin:0;padding:0;background:#000000">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(c.intro)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#000000"><tr><td align="center" style="padding:32px 16px 40px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:520px">
    <tr><td align="center" style="padding-bottom:28px">
      <img src="${SITE}/email-logo.png" width="180" alt="QUANTUM" style="display:block;width:180px;height:auto;border:0">
    </td></tr>
    <tr><td style="padding-bottom:28px">
      <img src="${SITE}/email-hero.jpg" width="520" alt="" style="display:block;width:100%;max-width:520px;height:auto;border:0;border-radius:16px">
    </td></tr>
    <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:12px;font-weight:600;letter-spacing:2px;color:#8a8a8a;padding-bottom:12px">19 DECEMBER 2026 &middot; BLACK TIE</td></tr>
    <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:30px;font-weight:600;letter-spacing:-0.6px;color:#f2f2f2;line-height:1.15">${esc(c.title(first))}</td></tr>
    <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:16px;color:#c7c7c7;line-height:1.55;padding:12px 0 24px">${esc(c.intro)}</td></tr>
    <tr><td><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">${c.steps.map((s, i) => step(i + 1, esc(s[0]), esc(s[1]))).join("")}
    </table></td></tr>${btn}
    <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:14px;color:#8a8a8a;line-height:1.55;padding:32px 0 0">
      Vragen? Stuur ons een bericht via <a href="https://wa.me/31681609726" style="color:#f2f2f2;text-decoration:underline">WhatsApp</a> of volg Quantum op <a href="https://www.instagram.com/quantumagecapital" style="color:#f2f2f2;text-decoration:underline">Instagram</a>.
    </td></tr>
    <tr><td style="font-family:Helvetica,Arial,sans-serif;font-size:12px;color:#5e5e5e;line-height:1.5;padding-top:32px;margin-top:32px;border-top:1px solid #1a1a1a">
      <div style="padding-top:20px">Quantum Gala &middot; Quantum Age Capital<br>Je krijgt deze e-mail omdat je je hebt aangemeld op quantumgala.nl.</div></td></tr>
  </table>
</td></tr></table></body></html>`;
}

function confirmationText(first, kind) {
  const c = COPY[kind] || COPY.site;
  return `${c.title(first)}

${c.intro}

${c.steps.map((s, i) => `${i + 1}. ${s[0]}: ${s[1]}`).join("\n")}
${c.button ? `\n${c.button[0]}: ${c.button[1]}\n` : ""}
Vragen? WhatsApp: https://wa.me/31681609726

Quantum Gala · Quantum Age Capital`;
}

async function sendEmail(payload) {
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!r.ok) throw new Error("resend " + r.status + " " + (await r.text()));
}

module.exports = async (req, res) => {
  if (req.method !== "POST") { res.setHeader("Allow", "POST"); return res.status(405).json({ ok: false }); }

  let b = req.body;
  if (typeof b === "string") { try { b = JSON.parse(b); } catch { b = {}; } }
  b = b || {};

  // Honeypot: real people never fill the hidden "website" field.
  if (b.website) return res.status(200).json({ ok: true });

  const name = String(b.name || "").trim().slice(0, 120);
  const phone = String(b.phone || "").replace(/[^\d+]/g, "").slice(0, 20);
  const email = String(b.email || "").trim().toLowerCase().slice(0, 200);
  const source = String(b.source || "site").slice(0, 40);
  const company = String(b.company || "").trim().slice(0, 160);
  const kind = kindOf(source);
  if (!name || phone.replace(/\D/g, "").length < 9 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ ok: false, error: "invalid" });
  }

  // 1. Save. Every lead is ALWAYS written to the Vercel log first (Vercel > project > Logs, search "GALA_LEAD"),
  //    so nothing is lost even before the database is connected.
  const lead = { name, phone, email, source, company: company || null, at: new Date().toISOString() };
  console.log("GALA_LEAD " + JSON.stringify(lead));
  let saved = false;
  const PG = process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || process.env.DATABASE_URL;
  if (PG) {
    try {
      const { Client } = require("pg");
      const db = new Client({ connectionString: PG.replace(/[?&]sslmode=[^&]*/, ""), ssl: { rejectUnauthorized: false } });
      await db.connect();
      await db.query(`create table if not exists public.gala_requests (
        id bigint generated always as identity primary key, created_at timestamptz not null default now(),
        name text not null, phone text not null, email text not null, source text, company text, user_agent text,
        status text not null default 'new')`);
      await db.query("alter table public.gala_requests add column if not exists company text");
      await db.query("alter table public.gala_requests enable row level security");
      await db.query("insert into public.gala_requests (name, phone, email, source, company, user_agent) values ($1,$2,$3,$4,$5,$6)",
        [name, phone, email, source, company || null, String(req.headers["user-agent"] || "").slice(0, 300)]);
      await db.end();
      saved = true;
    } catch (e) { console.error("pg save failed", e.message); }
  }
  const SB = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").replace(/\/$/, "");
  const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!saved && SB && KEY) {
    try {
      const r = await fetch(`${SB}/rest/v1/gala_requests`, {
        method: "POST",
        headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json", Prefer: "return=minimal" },
        body: JSON.stringify({ name, phone, email, source, company: company || null, user_agent: String(req.headers["user-agent"] || "").slice(0, 300) }),
      });
      if (!r.ok) throw new Error("supabase " + r.status + " " + (await r.text()));
      saved = true;
    } catch (e) { console.error("rest save failed", e.message); }
  }
  if (!saved) console.warn("GALA_LEAD not in database yet (connect Supabase in Vercel > Storage). Lead is in this log line above.");

  // 2. Emails. A failed email never loses the request: it is already saved.
  const first = name.split(/\s+/)[0];
  const from = process.env.MAIL_FROM || "Quantum Gala <gala@quantumgala.nl>";
  const c = COPY[kind];
  const jobs = [];
  if (process.env.RESEND_API_KEY) {
    jobs.push(sendEmail({ from, to: [email], subject: c.subject(first), html: confirmationHtml(first, kind), text: confirmationText(first, kind) }));
    if (process.env.NOTIFY_EMAIL) {
      jobs.push(sendEmail({
        from, to: [process.env.NOTIFY_EMAIL], subject: `Nieuwe aanmelding (${source}): ${name}`,
        text: `Naam: ${name}\nBedrijf: ${company || "-"}\nWhatsApp: ${phone}\nE-mail: ${email}\nBron: ${source}\nWhatsApp-link: https://wa.me/${phone.replace(/\D/g, "")}`,
      }));
    }
  } else {
    console.warn("No RESEND_API_KEY set: confirmation email not sent.");
  }
  const results = await Promise.allSettled(jobs);
  results.forEach(r => { if (r.status === "rejected") console.error(r.reason); });

  return res.status(200).json({ ok: true });
};

module.exports.confirmationHtml = confirmationHtml;
module.exports.confirmationText = confirmationText;
module.exports.COPY = COPY;
module.exports.sendEmail = sendEmail;
