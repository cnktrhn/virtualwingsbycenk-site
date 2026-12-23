// CROSS-CHECK Hall of Fame – v1 (23.12.2026)
// POST /api/cc/hof  : program kariyer özetini gönderir (pilotId + secret). İlk gönderen pilotId'yi sahiplenir (secret'ın SHA-256'sı saklanır).
// GET  /api/cc/hof  : bütün pilotların özetini döner (Hall of Fame sayfası için). E-posta / seri / IP saklanmaz.
// Lisans kontrolü /api/cc/profile ile aynı: netlify/lib/lic.mjs
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import { checkLic as sharedCheckLic, LIC_STORE } from "../lib/lic.mjs";

const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", ...extra } });

const s = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const num = (v, lo, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const sha = (t) => createHash("sha256").update(String(t)).digest("hex");

// Lisans: /api/cc/profile ile aynı kontrol (netlify/lib/lic.mjs → checkLic). Bilet, lisans fonksiyonunun anahtarıyla
// imzalı olmalı; seri CROSS-CHECK listesinde kayıtlı ve iptal edilmemiş olmalı. Deneme bileti de kabul edilir
// (deneme sürümündeki kaptanlar da listede görünür). Bozuk / iptal edilmiş / bilet yok → 403.
async function checkLic(lic) {
  const r = await sharedCheckLic(lic, getStore(LIC_STORE)).catch(() => null);
  return !!r && (r.licStatus === "licensed" || r.licStatus === "trial");
}

function clean(b) {
  const badges = Array.isArray(b.badges) ? b.badges.slice(0, 60).map((x) => ({
    id: s(x?.id, 40), en: s(x?.en, 60), tr: s(x?.tr, 60), tier: s(x?.tier, 20), cat: s(x?.cat, 30), date: s(x?.date, 10),
  })) : [];
  const last = Array.isArray(b.last) ? b.last.slice(0, 10).map((f) => ({
    date: s(f?.date, 10), dep: s(f?.dep, 4), arr: s(f?.arr, 4), flight: s(f?.flight, 12), airline: s(f?.airline, 40),
    aircraft: s(f?.aircraft, 24), score: num(f?.score, 0, 100), grade: s(f?.grade, 2), fpm: num(f?.fpm, 0, 5000),
    blockMin: num(f?.blockMin, 0, 2000), rf: !!f?.rf,
  })) : [];
  return {
    pilotId: s(b.pilotId, 8), name: s(b.name, 40) || "Pilot", base: s(b.base, 4), country: s(b.country, 2),
    color: /^#[0-9a-fA-F]{6}$/.test(b.color || "") ? b.color : "#34D399", initials: s(b.initials, 3),
    rank: s(b.rank, 30), rankEn: s(b.rankEn, 40), rankTr: s(b.rankTr, 40), stripes: num(b.stripes, 0, 4) ?? 0,
    xp: num(b.xp, 0, 1e7) ?? 0, flights: num(b.flights, 0, 1e5) ?? 0, hours: num(b.hours, 0, 1e5) ?? 0,
    avgScore: num(b.avgScore, 0, 100) ?? 0, bestFpm: num(b.bestFpm, 0, 5000), countries: num(b.countries, 0, 300) ?? 0,
    airports: num(b.airports, 0, 1e5) ?? 0, nm: num(b.nm, 0, 1e8) ?? 0, rfDone: num(b.rfDone, 0, 1e5) ?? 0,
    since: s(b.since, 10), badges, last, updated: Math.floor(Date.now() / 1000),
  };
}

export default async (req) => {
  const store = getStore("cc-hof");
  if (req.method === "OPTIONS") return json({}, 204, { "access-control-allow-methods": "GET,POST", "access-control-allow-headers": "content-type" });

  if (req.method === "GET") {
    const { blobs } = await store.list();
    const all = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean);
    all.forEach((p) => delete p.secretHash);
    return json({ pilots: all, count: all.length }, 200, { "cache-control": "public, max-age=120" });
  }

  if (req.method !== "POST") return json({ error: "method" }, 405);
  const raw = await req.text();
  if (raw.length > 40000) return json({ error: "too large" }, 413);
  let b; try { b = JSON.parse(raw); } catch { return json({ error: "json" }, 400); }
  if (!/^[A-Z2-9]{8}$/.test(b?.pilotId || "") || !/^[0-9a-f]{32}$/.test(b?.secret || "")) return json({ error: "id" }, 400);
  if (!(await checkLic(b.lic))) return json({ error: "licence" }, 403);
  const prev = await store.get(b.pilotId, { type: "json" }).catch(() => null);
  const h = sha(b.secret);
  if (prev && prev.secretHash && prev.secretHash !== h) return json({ error: "secret" }, 403);
  const rec = { ...clean(b), secretHash: h };
  await store.setJSON(b.pilotId, rec);
  return json({ ok: true });
};

export const config = { path: "/api/cc/hof" };
