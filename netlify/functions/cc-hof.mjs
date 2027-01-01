// CROSS-CHECK Hall of Fame – v2 (24.12.2026): + months (aylık XP – "Top Pilot of the Month")
// v3 (24.12.2026): HOF_STAFF env'deki pilotlar staff:true – yarışma dışı (liste ve kazanan hesabında)
// v4 (01.01.2027): VW Miles (CROSS-CHECK 1.2) – miles, milesEarned, lowcost, premium, profit, bestSales, bestProfit;
//   son uçuşlarda svc, profit, sales, miles; aylık mil (months[ay].miles). Ocak 2027'den itibaren Ayın Pilotu aylık mile göre.
//   Hall of Fame'de isim "Ad S." olarak gösterilir.
// POST /api/cc/hof  : program kariyer özetini gönderir (pilotId + secret). İlk gönderen pilotId'yi sahiplenir (secret'ın SHA-256'sı saklanır).
// GET  /api/cc/hof  : bütün pilotların özetini döner (Hall of Fame sayfası için). E-posta / seri / IP saklanmaz.
// NOT (Netlify sohbetine): /api/cc/profile fonksiyonunda "lic" alanı nasıl doğrulanıyorsa aynısını aşağıdaki checkLic() içine koy.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import { checkLic as sharedCheckLic, LIC_STORE } from "../lib/lic.mjs";

const json = (o, status = 200, extra = {}) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*", ...extra } });

const s = (v, n) => (typeof v === "string" ? v.slice(0, n) : "");
const num = (v, lo, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const sha = (t) => createHash("sha256").update(String(t)).digest("hex");

// Lisans: /api/cc/profile ile aynı kontrol (netlify/lib/lic.mjs → checkLic). Bilet, lisans fonksiyonunun anahtarıyla
// imzalı olmalı; seri CROSS-CHECK listesinde kayıtlı ve iptal edilmemiş olmalı. Deneme bileti de kabul edilir.
// Bozuk / iptal edilmiş / bilet yok → 403.
async function checkLic(lic) {
  const r = await sharedCheckLic(lic, getStore(LIC_STORE)).catch(() => null);
  return !!r && (r.licStatus === "licensed" || r.licStatus === "trial");
}

// Eski pilotlar: /api/cc/profile profilleri "crosscheck" deposunda "pilot/<pilotId>" anahtarıyla saklar
// (aynı depoda live/ ve auth/ kayıtları da var, bu yüzden yalnız "pilot/" öneki okunur).
// Kayıt alanları: pilotId, name, rank (rütbe kimliği, ör. "captain"), xp, flights, hours, badges (rozet kimlikleri, küçük harf),
// updated (unix sn), provisional (yalnız canlı haritadan oluşturulmuş geçici kayıt), licStatus.
const LEGACY_STORE = "crosscheck";
const LEGACY_PREFIX = "pilot/";
// Rütbe ve rozet adları /crosscheck/rozetler.json'dan: kimlik → [EN, TR, şerit] / [EN, TR, seviye, kategori]
const RANKS = {
  cadet: ["Cadet", "Öğrenci Pilot", 0],
  second_officer: ["Second Officer", "İkinci Pilot", 1],
  first_officer: ["First Officer", "Yardımcı Pilot", 2],
  senior_fo: ["Senior First Officer", "Kıdemli Yardımcı Pilot", 3],
  captain: ["Captain", "Kaptan", 4],
  senior_captain: ["Senior Captain", "Kıdemli Kaptan", 4],
  training_captain: ["Training Captain", "Eğitmen Kaptan", 4],
  chief_pilot: ["Chief Pilot", "Baş Pilot", 4],
};
const BADGES = {
  butter: ["Butter", "Tereyağı", "bronze", "İniş"],
  greaser_streak: ["Greaser Streak", "Yumuşak Seri", "silver", "İniş"],
  standing_ovation: ["Standing Ovation", "Ayakta Alkış", "bronze", "İniş"],
  crosswind_king: ["Crosswind King", "Yan Rüzgâr Ustası", "silver", "İniş"],
  happy_cabin: ["Happy Cabin", "Mutlu Kabin", "silver", "Yolcu"],
  silver_tongue: ["Silver Tongue", "Tatlı Dil", "silver", "Yolcu"],
  night_owl: ["Night Owl", "Gece Kuşu", "bronze", "Yolcu"],
  birthday: ["Happy Birthday", "İyi ki Doğdun", "bronze", "Yolcu"],
  proposal: ["She Said Yes", "Evet Dedi", "silver", "Yolcu"],
  full_service: ["Full Service", "Eksiksiz Servis", "bronze", "Yolcu"],
  on_time: ["On Time", "Dakik", "bronze", "Operasyon"],
  on_time_10: ["Swiss Watch", "İsviçre Saati", "gold", "Operasyon"],
  clean_sheet: ["Clean Sheet", "Temiz Sayfa", "silver", "Operasyon"],
  by_the_book: ["By the Book", "Kitabına Uygun", "gold", "Operasyon"],
  cross_check_master: ["Cross-Check Master", "Cross-Check Ustası", "silver", "Operasyon"],
  fuel_watcher: ["Fuel Watcher", "Yakıt Takipçisi", "bronze", "Operasyon"],
  turnaround_day: ["Full Duty Day", "Dolu Gün", "silver", "Operasyon"],
  real_ops: ["Real Ops", "Gerçek Operasyon", "gold", "Operasyon"],
  doctor_on_board: ["Doctor on Board", "Uçakta Doktor Var", "silver", "Acil durum"],
  born_on_board: ["Born on Board", "Uçakta Doğdu", "legend", "Acil durum"],
  engine_out: ["Engine Out", "Tek Motor", "gold", "Acil durum"],
  under_pressure: ["Under Pressure", "Basınç Altında", "gold", "Acil durum"],
  firefighter: ["Firefighter", "İtfaiyeci", "gold", "Acil durum"],
  safe_divert: ["Safe Divert", "Güvenli Divert", "bronze", "Acil durum"],
  keep_calm: ["Keep Calm", "Sakin Ol", "silver", "Acil durum"],
  first_stamp: ["First Stamp", "İlk Damga", "bronze", "Pasaport"],
  countries_10: ["Traveller", "Gezgin", "bronze", "Pasaport"],
  countries_25: ["Globetrotter", "Dünya Gezgini", "silver", "Pasaport"],
  countries_50: ["Ambassador", "Büyükelçi", "gold", "Pasaport"],
  continents_6: ["Six Continents", "Altı Kıta", "legend", "Pasaport"],
  long_haul: ["Long Haul", "Uzun Yol", "silver", "Pasaport"],
  ultra_long_haul: ["Ultra Long Haul", "Çok Uzun Yol", "gold", "Pasaport"],
  home_base: ["Home Base", "Ana Üs", "bronze", "Pasaport"],
  hours_100: ["100 Hours", "100 Saat", "silver", "Pasaport"],
  hours_1000: ["1000 Hours", "1000 Saat", "legend", "Pasaport"],
  oops_slide: ["Oops!", "Hoppala!", "fun", "Eğlence"],
  ding_ding: ["Ding-Ding", "Ding-Ding", "fun", "Eğlence"],
  comedian: ["Comedian", "Komedyen", "fun", "Eğlence"],
  spilled_coffee: ["Spilled Coffee", "Dökülen Kahve", "fun", "Eğlence"],
};
async function legacyProfiles() {
  try {
    const st = getStore(LEGACY_STORE);
    const { blobs } = await st.list({ prefix: LEGACY_PREFIX });
    const out = [];
    for (const b of blobs) {
      const p = await st.get(b.key, { type: "json" }).catch(() => null);
      if (!p || typeof p !== "object") continue;
      if (p.licStatus === "revoked" || p.licStatus === "invalid") continue;   // hof POST'un reddettiği lisanslar burada da görünmez
      const id = s(p.pilotId || b.key.slice(LEGACY_PREFIX.length), 8), rid = s(p.rank, 32), r = RANKS[rid] || [rid || "Pilot", rid || "Pilot", 0];
      out.push({
        pilotId: id, name: s(p.name, 40) || "Pilot", base: "", country: "", color: "#34D399",
        initials: (s(p.name, 40) || "VW").split(/\s+/).map((w) => w[0] || "").join("").slice(0, 2).toUpperCase(),
        rank: s(p.rank, 30), rankEn: r[0], rankTr: r[1], stripes: r[2], xp: num(p.xp, 0, 1e7) ?? 0, flights: num(p.flights, 0, 1e5) ?? 0,
        hours: num(p.hours, 0, 1e5) ?? 0, avgScore: null, bestFpm: null, countries: 0, airports: 0, nm: 0, rfDone: 0,
        badges: Array.isArray(p.badges) ? p.badges.slice(0, 60).map((x) => { const id = s(x, 40), d = BADGES[id] || [id.replace(/_/g, " "), id.replace(/_/g, " "), "", ""]; return { id, en: d[0], tr: d[1], tier: d[2], cat: d[3], date: "" }; }) : [],
        last: [], since: "", updated: num(p.updated, 0, 1e11) ?? 0, legacy: true,
      });
    }
    return out;
  } catch { return []; }
}

// Aylık: { "2026-12": { xp, flights, miles? } } – en fazla son 13 ay. miles yalnız program gönderdiyse vardır.
function cleanMonths(m) {
  const out = {};
  if (!m || typeof m !== "object") return out;
  for (const k of Object.keys(m).filter((k) => /^\d{4}-\d{2}$/.test(k)).sort().slice(-13)) {
    out[k] = { xp: num(m[k]?.xp, 0, 1e6) ?? 0, flights: num(m[k]?.flights, 0, 1e4) ?? 0 };
    const mi = num(m[k]?.miles, 0, 1e7); if (mi != null) out[k].miles = mi;
  }
  return out;
}

// Aylık mil: program months[ay].miles gönderdiyse o kullanılır; göndermediyse bu ayın mili,
// toplam kazanılan mildeki (milesEarned) artıştan hesaplanır ve kayıtta saklanır.
function monthMiles(rec, prev, now = new Date()) {
  const K = now.toISOString().slice(0, 7);
  if (rec.months[K] && rec.months[K].miles != null) return;
  // önceki aylarda hesaplanan mil değerleri korunur
  for (const [k, v] of Object.entries(prev?.months || {})) if (v && v.miles != null && rec.months[k] && rec.months[k].miles == null) rec.months[k].miles = v.miles;
  if (rec.milesEarned == null) return;
  const before = typeof prev?.milesEarned === "number" ? prev.milesEarned : 0;
  const delta = Math.max(0, rec.milesEarned - before);
  const cur = num(prev?.months?.[K]?.miles, 0, 1e7) ?? 0;
  if (!rec.months[K]) rec.months[K] = { xp: 0, flights: 0 };
  rec.months[K].miles = cur + delta;
}

// "Cenk Tarhan" → "Cenk T." (tek kelimelik takma adlar olduğu gibi kalır)
function shortName(n) {
  const w = String(n || "").trim().split(/\s+/).filter(Boolean);
  return w.length < 2 ? (w[0] || "Pilot") : `${w[0]} ${w[w.length - 1][0].toLocaleUpperCase("tr-TR")}.`;
}

function clean(b) {
  const badges = Array.isArray(b.badges) ? b.badges.slice(0, 60).map((x) => ({
    id: s(x?.id, 40), en: s(x?.en, 60), tr: s(x?.tr, 60), tier: s(x?.tier, 20), cat: s(x?.cat, 30), date: s(x?.date, 10),
  })) : [];
  const last = Array.isArray(b.last) ? b.last.slice(0, 10).map((f) => ({
    date: s(f?.date, 10), dep: s(f?.dep, 4), arr: s(f?.arr, 4), flight: s(f?.flight, 12), airline: s(f?.airline, 40),
    aircraft: s(f?.aircraft, 24), score: num(f?.score, 0, 100), grade: s(f?.grade, 2), fpm: num(f?.fpm, 0, 5000),
    blockMin: num(f?.blockMin, 0, 2000), rf: !!f?.rf,
    svc: s(f?.svc, 12), profit: num(f?.profit, -1e9, 1e9), sales: num(f?.sales, 0, 1e9), miles: num(f?.miles, 0, 1e6),
  })) : [];
  return {
    pilotId: s(b.pilotId, 8), name: s(b.name, 40) || "Pilot", base: s(b.base, 4), country: s(b.country, 2),
    color: /^#[0-9a-fA-F]{6}$/.test(b.color || "") ? b.color : "#34D399", initials: s(b.initials, 3),
    rank: s(b.rank, 30), rankEn: s(b.rankEn, 40), rankTr: s(b.rankTr, 40), stripes: num(b.stripes, 0, 4) ?? 0,
    xp: num(b.xp, 0, 1e7) ?? 0, flights: num(b.flights, 0, 1e5) ?? 0, hours: num(b.hours, 0, 1e5) ?? 0,
    avgScore: num(b.avgScore, 0, 100) ?? 0, bestFpm: num(b.bestFpm, 0, 5000), countries: num(b.countries, 0, 300) ?? 0,
    airports: num(b.airports, 0, 1e5) ?? 0, nm: num(b.nm, 0, 1e8) ?? 0, rfDone: num(b.rfDone, 0, 1e5) ?? 0,
    since: s(b.since, 10), badges, last, months: cleanMonths(b.months), updated: Math.floor(Date.now() / 1000),
    // VW Miles (1.2): gönderilmediyse null kalır, sayfa "—" yazar
    miles: num(b.miles, 0, 1e8), milesEarned: num(b.milesEarned, 0, 1e8), lowcost: num(b.lowcost, 0, 1e5), premium: num(b.premium, 0, 1e5),
    profit: num(b.profit, -1e10, 1e10), bestSales: num(b.bestSales, 0, 1e9), bestProfit: num(b.bestProfit, -1e9, 1e9),
  };
}

export default async (req) => {
  const store = getStore("cc-hof");
  if (req.method === "OPTIONS") return json({}, 204, { "access-control-allow-methods": "GET,POST", "access-control-allow-headers": "content-type" });

  if (req.method === "GET") {
    const { blobs } = await store.list();
    const all = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" }).catch(() => null)))).filter(Boolean);
    all.forEach((p) => delete p.secretHash);
    // Eski pilotlar: /api/cc/profile'ın daha önce kaydettiği profiller (ad, rütbe, XP, uçuş, saat, rozet) – hof kaydı olmayanlar listeye eklenir,
    // böylece yeni sürümü henüz açmamış kaptanlar da görünür. Yeni sürümü açınca kendi tam özetleri bunun yerine geçer.
    const have = new Set(all.map((p) => p.pilotId));
    for (const p of await legacyProfiles()) if (p && p.pilotId && !have.has(p.pilotId)) all.push(p);
    // v3 (24.12.2026): Virtual Wings ekibi "Top Pilot of the Month" yarışmasına katılmaz – Netlify env HOF_STAFF = pilot kimlikleri (virgülle)
    const STAFF = new Set(String(process.env.HOF_STAFF || "").toUpperCase().split(/[\s,;]+/).filter(Boolean));
    all.forEach((p) => { if (STAFF.has(String(p.pilotId).toUpperCase())) p.staff = true; else delete p.staff; p.name = shortName(p.name); });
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
  monthMiles(rec, prev);
  await store.setJSON(b.pilotId, rec);
  return json({ ok: true });
};

export const config = { path: "/api/cc/hof" };
