// Quantum Gala: leadscherm-API. Leest en schrijft de bestaande tabel public.gala_requests.
// Draait als Vercel serverless function op /api/leads. Geen npm-pakketten nodig.
//
// Gebruikt de env vars die de Supabase-integratie al heeft gezet:
//   SUPABASE_URL
//   SUPABASE_SERVICE_ROLE_KEY
//
// Eenmalig in Supabase > SQL Editor: zie supabase-leads.sql (voegt owner/note/texted/followed toe).

const URL_BASE = (process.env.SUPABASE_URL || "").replace(/\/$/, "");
const KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || "";
const TABLE = "gala_requests";

const COLS = "id,created_at,name,phone,email,source,status,owner,note,texted,followed,updated_at";
const EDITABLE = ["status", "owner", "note", "texted", "followed"];
const STATUSES = ["new", "contacted", "waiting", "confirmed", "paid", "invited", "declined", "unknown"];

function sb(path, opts = {}) {
  return fetch(`${URL_BASE}/rest/v1/${path}`, {
    ...opts,
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      "Content-Type": "application/json",
      ...(opts.headers || {}),
    },
  });
}

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");

  if (!URL_BASE || !KEY) {
    return res.status(501).json({ error: "no_store", hint: "SUPABASE_URL of SUPABASE_SERVICE_ROLE_KEY ontbreekt." });
  }

  try {
    if (req.method === "GET") {
      const r = await sb(`${TABLE}?select=${COLS}&order=created_at.desc&limit=500`);
      if (!r.ok) {
        const detail = await r.text();
        // Kolommen nog niet toegevoegd? Val terug op de basiskolommen.
        if (r.status === 400 && /column/i.test(detail)) {
          const r2 = await sb(`${TABLE}?select=id,created_at,name,phone,email,source,status&order=created_at.desc&limit=500`);
          if (!r2.ok) return res.status(502).json({ error: "read_failed" });
          return res.status(200).json({ rows: await r2.json(), migrated: false });
        }
        return res.status(502).json({ error: "read_failed" });
      }
      return res.status(200).json({ rows: await r.json(), migrated: true });
    }

    if (req.method === "POST" || req.method === "PATCH") {
      const body = typeof req.body === "string" ? JSON.parse(req.body) : req.body;
      const id = body && body.id;
      const patch = (body && body.patch) || {};
      if (!id) return res.status(400).json({ error: "missing_id" });

      const clean = {};
      for (const k of EDITABLE) {
        if (!(k in patch)) continue;
        if (k === "texted" || k === "followed") clean[k] = !!patch[k];
        else if (k === "status") {
          if (!STATUSES.includes(patch[k])) return res.status(400).json({ error: "bad_status" });
          clean[k] = patch[k];
        } else {
          clean[k] = String(patch[k] == null ? "" : patch[k]).slice(0, 2000);
        }
      }
      if (!Object.keys(clean).length) return res.status(400).json({ error: "nothing_to_update" });
      clean.updated_at = new Date().toISOString();

      const r = await sb(`${TABLE}?id=eq.${encodeURIComponent(id)}&select=${COLS}`, {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(clean),
      });
      if (!r.ok) return res.status(502).json({ error: "write_failed" });
      const rows = await r.json();
      return res.status(200).json({ ok: true, row: rows[0] || null });
    }

    res.setHeader("Allow", "GET, POST, PATCH");
    return res.status(405).json({ error: "method_not_allowed" });
  } catch (e) {
    return res.status(500).json({ error: "server_error" });
  }
};
