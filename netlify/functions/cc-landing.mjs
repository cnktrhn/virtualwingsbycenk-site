// CROSS-CHECK – Discord iniş paylaşımı (24.12.2026)
// POST /api/cc/landing : program, pilot izin verdiyse uçuş sonunda iniş kartını (JPEG, base64) ve özetini gönderir.
// Fonksiyon pilotu Hall of Fame kaydındaki secret ile doğrular, sonra Discord kanalına (webhook) kartlı bir mesaj atar.
// Webhook adresi programda YOK – yalnız burada, Netlify ortam değişkeninde: DISCORD_LANDINGS_WEBHOOK
// Sınırlar: pilot başına 10 dakikada 1, günde 20 paylaşım; resim en çok 3 MB.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";

const json = (o, status = 200) =>
  new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json; charset=utf-8", "access-control-allow-origin": "*" } });
const s = (v, n) => (typeof v === "string" ? v.replace(/[@`]/g, "").slice(0, n) : "");
const num = (v, lo, hi) => (typeof v === "number" && isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null);
const sha = (t) => createHash("sha256").update(String(t)).digest("hex");

const COLORS = { "A+": 0x2ecc8f, A: 0x2ecc8f, B: 0x58a6ff, C: 0xf2c14e, D: 0xf0975d, F: 0xf05d5d };

export default async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const hook = process.env.DISCORD_LANDINGS_WEBHOOK;
  if (!hook) return json({ error: "not configured" }, 503);

  const raw = await req.text();
  if (raw.length > 4_500_000) return json({ error: "too large" }, 413);
  let b; try { b = JSON.parse(raw); } catch { return json({ error: "json" }, 400); }
  if (!/^[A-Z2-9]{8}$/.test(b?.pilotId || "") || !/^[0-9a-f]{32}$/.test(b?.secret || "")) return json({ error: "id" }, 400);

  // pilot doğrulama: Hall of Fame kaydı (program açılışta gönderir)
  const hof = getStore("cc-hof");
  const pilot = await hof.get(b.pilotId, { type: "json" }).catch(() => null);
  if (!pilot || !pilot.secretHash || pilot.secretHash !== sha(b.secret)) return json({ error: "pilot" }, 403);

  // sınırlar
  const lim = getStore("cc-landing-limits");
  const now = Date.now(), day = new Date().toISOString().slice(0, 10);
  const l = (await lim.get(b.pilotId, { type: "json" }).catch(() => null)) || {};
  if (l.last && now - l.last < 10 * 60 * 1000) return json({ error: "too soon" }, 429);
  const count = l.day === day ? l.count || 0 : 0;
  if (count >= 20) return json({ error: "daily limit" }, 429);
  if (b.flightId && l.lastFlight === b.flightId) return json({ ok: true, dup: true });

  const name = s(b.name, 40) || "A CROSS-CHECK pilot";
  const dep = s(b.dep, 4).toUpperCase(), arr = s(b.arr, 4).toUpperCase();
  const fpm = num(b.fpm, 0, 5000), g = num(b.g, 0, 10), score = num(b.score, 0, 100);
  const grade = s(b.grade, 2);
  const fields = [
    { name: "Landing", value: fpm != null ? `${Math.round(fpm)} fpm${g != null ? ` · ${g.toFixed(2)} G` : ""}` : "—", inline: true },
    { name: "Grade", value: grade ? `${grade}${score != null ? ` · ${Math.round(score)}%` : ""}` : "—", inline: true },
    { name: "Aircraft", value: s(b.aircraft, 30) || "—", inline: true },
    { name: "Block time", value: s(b.block, 8) || "—", inline: true },
  ];
  if (s(b.flight, 12)) fields.push({ name: "Flight", value: `${s(b.flight, 12)}${s(b.airline, 40) ? ` · ${s(b.airline, 40)}` : ""}`, inline: true });
  if (s(b.rank, 30)) fields.push({ name: "Rank", value: s(b.rank, 30), inline: true });

  const embed = {
    title: `✈ ${name} – ${dep} → ${arr}`,
    description: s(b.route, 120) || undefined,
    color: COLORS[grade] ?? 0x34d399,
    fields,
    footer: { text: "CROSS-CHECK by Virtual Wings · virtualwingsbycenk.com" },
    timestamp: new Date().toISOString(),
  };

  const form = new FormData();
  let hasImg = false;
  if (typeof b.image === "string" && b.image.length > 100 && b.image.length < 4_200_000) {
    const bytes = Buffer.from(b.image, "base64");
    if (bytes[0] === 0xff && bytes[1] === 0xd8) {   // yalnız JPEG
      form.append("files[0]", new Blob([bytes], { type: "image/jpeg" }), "landing.jpg");
      embed.image = { url: "attachment://landing.jpg" };
      hasImg = true;
    }
  }
  form.append("payload_json", JSON.stringify({ username: "CROSS-CHECK Landings", embeds: [embed], allowed_mentions: { parse: [] } }));

  const r = await fetch(hook, { method: "POST", body: form });
  if (!r.ok) return json({ error: "discord " + r.status }, 502);

  await lim.setJSON(b.pilotId, { last: now, day, count: count + 1, lastFlight: s(b.flightId, 40) });
  return json({ ok: true, image: hasImg });
};

export const config = { path: "/api/cc/landing" };
