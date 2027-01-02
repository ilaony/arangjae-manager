// GET /api/morning — 매일 아침 오늘 챙길 것(청소 카톡·직접 보낼 게스트 메시지)을 텔레그램으로 보낸다.
// Vercel 크론(vercel.json)이 22:00 UTC = 07:00 KST에 부른다. 무료 요금제는 그 시간 안에서 최대 59분 늦는다.
// 주소를 아는 사람이 불러도 문제없게, 아침(6~9시대)에만 · 하루 한 번만 보내고 응답에는 내용을 싣지 않는다.

import { PROPERTIES } from "../src/properties.js";
import { messagesFor, checkDocId } from "../src/messages.js";
import { cleaningMessagesFor, pendingRequest, requestLabel } from "../src/cleaning-message.js";

const BASE = "https://firestore.googleapis.com/v1/projects/arangjae-manager/databases/(default)/documents";
const APP = "https://arangjae-manager.vercel.app";
const val = (v) => ("integerValue" in v ? Number(v.integerValue) : "booleanValue" in v ? v.booleanValue : v.stringValue ?? null);

async function list(col, key) {
  const out = [];
  let token = "";
  do {
    const r = await fetch(`${BASE}/${col}?key=${key}&pageSize=300${token ? `&pageToken=${token}` : ""}`);
    if (!r.ok) throw new Error(`Firestore ${col}: ${r.status}`);
    const j = await r.json();
    for (const d of j.documents || [])
      out.push({ id: d.name.split("/").pop(), ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, v]) => [k, val(v)])) });
    token = j.nextPageToken || "";
  } while (token);
  return out;
}

export function morningText(date, data) {
  const { bookingsMap, requests } = data;
  const lines = [];
  let count = 0;
  for (const c of cleaningMessagesFor(date, { properties: PROPERTIES, ...data })) {
    if (c.doneAt) continue;
    count++;
    lines.push(`🧹 청소 카톡 · ${c.cleaner || "담당자 미정 ⚠️"} (${c.parts.map((p) => p.prop.name).join(", ")})`);
    for (const p of c.parts) for (const n of p.notes) lines.push(`   └ ${n}`);
  }
  const { groups } = messagesFor(date, { properties: PROPERTIES, ...data, isToday: true });
  for (const g of groups) {
    const items = g.items.filter((i) => !i.doneAt && !i.optional);
    if (!items.length) continue;
    count += items.length;
    lines.push(`💬 ${g.prop.name} · ${g.booking.guestName}: ${items.map((i) => (i.overdue ? `(어제) ${i.label}` : i.label)).join(", ")}`);
  }
  for (const prop of PROPERTIES) for (const b of bookingsMap[prop.id].bookings) {
    if (b.checkIn !== date && b.checkOut !== date) continue;
    const r = pendingRequest(requests[checkDocId(prop.id, b.id)], b);
    if (r) lines.push(`❓ ${prop.name} · ${b.guestName}: ${requestLabel(r)} 이야기가 있었습니다. 확정이면 예약에 입력해 주세요`);
  }
  const head = count ? `☀️ 오늘 챙길 것 ${count}건` : "☀️ 오늘은 보낼 메시지가 없습니다";
  return [head, ...lines, ...(lines.length ? [APP] : [])].join("\n");
}

export default async function handler(req, res) {
  const kst = new Date(Date.now() + 9 * 3600e3);
  const hour = kst.getUTCHours();
  if (hour < 6 || hour > 9) return res.status(200).json({ ok: true, sent: false, reason: "not morning" });
  const key = process.env.FIREBASE_API_KEY, token = process.env.TELEGRAM_BOT_TOKEN, chat = process.env.TELEGRAM_CHAT_ID;
  if (!key || !token || !chat) return res.status(500).json({ ok: false, error: "env" });
  const date = kst.toISOString().slice(0, 10);
  const lock = `${BASE}/morning-log/${date}?key=${key}`;
  let locked = false;
  try {
    // 이미 있으면 실패하는 쓰기 — 오늘 보냈으면 여기서 끝난다
    const l = await fetch(`${lock}&currentDocument.exists=false`, {
      method: "PATCH", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { at: { stringValue: new Date().toISOString() } } }),
    });
    if (l.status === 409 || l.status === 412) return res.status(200).json({ ok: true, sent: false, reason: "already" });
    if (!l.ok) throw new Error(`lock ${l.status}`);
    locked = true;

    const ids = PROPERTIES.map((p) => p.id);
    const [checks, requests, ...rest] = await Promise.all([
      list("msgcheck", key), list("guestreq", key),
      ...ids.map((p) => list(`bookings-${p}`, key)), ...ids.map((p) => list(`cleaning-${p}`, key)),
    ]);
    const byId = (rows) => Object.fromEntries(rows.map(({ id, ...d }) => [id, d]));
    const text = morningText(date, {
      checks: byId(checks), requests: byId(requests),
      bookingsMap: Object.fromEntries(ids.map((p, i) => [p, { bookings: rest[i] }])),
      cleaningMap: Object.fromEntries(ids.map((p, i) => [p, { cleaning: rest[i + ids.length].map((c) => ({ ...c, date: c.id })) }])),
    });
    const t = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text, disable_web_page_preview: true }),
    });
    if (!t.ok) throw new Error(`telegram ${t.status}`);
    return res.status(200).json({ ok: true, sent: true });
  } catch (e) {
    console.error(e);
    if (locked) await fetch(lock, { method: "DELETE" }).catch(() => {}); // 못 보냈으면 다시 부를 수 있게 푼다
    return res.status(500).json({ ok: false, error: "failed" });
  }
}
