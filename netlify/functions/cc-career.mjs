// CROSS-CHECK kariyer eşitleme (Netlify Function) – POST /api/cc/career
// Aynı seriyle etkinleştirilmiş bilgisayarlar (en fazla 2) tek kariyeri paylaşır.
// Kimlik: lisans bileti (cc-license.mjs'in imzaladığı; içinde seri YOK, sadece seri özetinin ilk 16 hanesi "kh" ve bilgisayar kimliği "m").
// op "get"  { token }                      → { ok, rev, updated, pc, data }   (kayıt yoksa rev 0, data null)
// op "put"  { token, baseRev, pc, data }   → { ok, rev }  ya da  { ok:false, error:"conflict", rev, updated, pc }
// Veri: Netlify Blobs "cc-career" deposu – anahtar = kh, değer = { rev, updated, pc, data }. data = career.json metni (kişisel veri yok:
// pilotun kendi verdiği takma ad, üs meydanı, uçuş defteri).
// Ortam değişkeni: CC_LICENSE_PRIVATE_KEY (cc-license.mjs ile AYNI – ayrıca bir şey girilmez). Bilet imzası bu anahtarın açık yarısıyla doğrulanır.
import crypto from "node:crypto";
import { getStore } from "@netlify/blobs";

const MAX_BYTES = 4 * 1024 * 1024;      // career.json üst sınırı
const GRACE_SEC = 14 * 86400;           // bilet süresi dolduktan sonra program 14 gün daha çalışıyor – eşitleme de
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const unb64 = (s) => Buffer.from(String(s).replace(/-/g, "+").replace(/_/g, "/"), "base64");

let _pub = null;
function pubKey() {
  if (_pub) return _pub;
  const raw = String(process.env.CC_LICENSE_PRIVATE_KEY || "");
  if (!raw.trim()) throw new Error("nokey");
  const body = raw.replace(/\\n/g, "\n").replace(/-----(BEGIN|END)[^-]*-----/g, "").replace(/[^A-Za-z0-9+/=]/g, "");
  const pem = "-----BEGIN PRIVATE KEY-----\n" + body.match(/.{1,64}/g).join("\n") + "\n-----END PRIVATE KEY-----\n";
  _pub = crypto.createPublicKey(crypto.createPrivateKey(pem));
  return _pub;
}

/** Bilet geçerliyse kh döner, değilse null. Deneme bileti (kh "trial") eşitlenmez. */
function verify(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2) return null;
  const payload = unb64(parts[0]), sig = unb64(parts[1]);
  let ok = false;
  try { ok = crypto.verify("sha256", payload, { key: pubKey(), dsaEncoding: "ieee-p1363" }, sig); } catch { return null; }
  if (!ok) return null;
  let t; try { t = JSON.parse(payload.toString("utf8")); } catch { return null; }
  if (!t || typeof t.kh !== "string" || !/^[0-9a-f]{16}$/.test(t.kh)) return null;
  if (Math.floor(Date.now() / 1000) > Number(t.exp || 0) + GRACE_SEC) return null;
  return t.kh;
}

export default async (req) => {
  try { return await handle(req); }
  catch (e) {
    const msg = String(e && e.message || e);
    console.error("cc-career:", msg);
    return json({ ok: false, error: msg === "nokey" ? "server_nokey" : /blob|store/i.test(msg) ? "server_store" : "server" }, 500);
  }
};

async function handle(req) {
  if (req.method !== "POST") return json({ ok: false, error: "method" }, 405);
  let b; try { b = await req.json(); } catch { return json({ ok: false, error: "bad" }, 400); }
  if (b.op === "health") {
    const r = { ok: true, key: false, store: false };
    try { pubKey(); r.key = true; } catch (e) { r.keyErr = String(e.message).slice(0, 80); }
    try { await getStore("cc-career").get("health-probe"); r.store = true; } catch (e) { r.storeErr = String(e.message).slice(0, 80); }
    return json(r);
  }
  const kh = verify(b.token);
  if (!kh) return json({ ok: false, error: "auth" }, 403);
  const store = getStore("cc-career");
  const cur = (await store.get(kh, { type: "json" })) || { rev: 0, updated: null, pc: "", data: null };

  if (b.op === "get") return json({ ok: true, rev: cur.rev, updated: cur.updated, pc: cur.pc, data: cur.data });

  if (b.op === "put") {
    const data = String(b.data || "");
    if (!data || Buffer.byteLength(data, "utf8") > MAX_BYTES) return json({ ok: false, error: "size" }, 400);
    try { const d = JSON.parse(data); if (!d || !Array.isArray(d.Flights)) throw 0; } catch { return json({ ok: false, error: "bad_data" }, 400); }
    if (Number(b.baseRev) !== cur.rev) return json({ ok: false, error: "conflict", rev: cur.rev, updated: cur.updated, pc: cur.pc });
    const rec = { rev: cur.rev + 1, updated: new Date().toISOString(), pc: String(b.pc || "").slice(0, 40), data };
    await store.setJSON(kh, rec);
    return json({ ok: true, rev: rec.rev });
  }
  return json({ ok: false, error: "op" }, 400);
}

export const config = { path: "/api/cc/career" };
