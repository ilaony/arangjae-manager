// 청소가 있는 날 아침 담당자(실장님)에게 보내는 카카오톡. 청소 일정과 예약에서 계산하고, 보냈는지만 msgcheck에 남긴다.
import { LIST_START } from "./messages.js";

export const CLEANING_KEY = "kakao";
const SELF = "셀프";

export function timeText(t) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(t || "");
  if (!m) return "";
  return `${Number(m[1])}시${Number(m[2]) ? ` ${Number(m[2])}분` : ""}`;
}

// 예약에 체크된 얼리체크인·짐보관·레이트를 담당자에게 전할 문장으로 바꾼다.
function staffNotes(outs, ins) {
  const notes = [];
  for (const b of outs) {
    const late = timeText(b.lateCheckOutTime), bag = timeText(b.luggageAfterTime);
    if (b.lateCheckOut) notes.push(late ? `퇴실이 ${late}쯤으로 늦어질 예정입니다. 참고 부탁드려요` : "레이트 체크아웃이 있습니다. 참고 부탁드려요");
    if (b.luggageAfter) notes.push(bag ? `퇴실하신 분이 ${bag}쯤 짐 찾으러 온다고 합니다. 보관 부탁드려요` : "퇴실하신 분이 짐을 맡기고 간다고 합니다. 보관 부탁드려요");
  }
  for (const b of ins) {
    const bag = timeText(b.luggageBeforeTime), early = timeText(b.earlyCheckInTime);
    if (b.luggageBefore) notes.push(`${bag ? `${bag}쯤` : "입실 전에"} 짐보관 하러 온다고 합니다. 안내 부탁드려요`);
    if (b.earlyCheckIn) notes.push(early ? `${early}쯤 얼리체크인 예정입니다. 참고 부탁드려요` : "얼리체크인이 있습니다. 참고 부탁드려요");
  }
  return notes;
}

const people = (b) => (Number(b.guests) > 0 ? `${Number(b.guests)}명` : "인원 미정");

function propLine(prop, date, ins, bookings) {
  if (ins.length) return `오늘 ${prop.name}는 ${ins.map(people).join(", ")} 입실입니다`;
  const next = bookings.filter((b) => b.checkIn > date).sort((a, b) => (a.checkIn < b.checkIn ? -1 : 1))[0];
  const tail = next ? ` (다음 입실 ${Number(next.checkIn.slice(5, 7))}월 ${Number(next.checkIn.slice(8))}일 ${people(next)})` : "";
  return `오늘 ${prop.name}는 퇴실 청소만 있습니다${tail}`;
}

// 그날 보낼 청소 카톡을 담당자별로 묶는다. 셀프 청소와 이미 끝난 청소는 뺀다(보낸 기록이 있으면 남긴다).
export function cleaningMessagesFor(date, { properties, bookingsMap, cleaningMap, checks }) {
  if (date < LIST_START) return [];
  const byCleaner = new Map();
  for (const prop of properties) {
    const entry = cleaningMap[prop.id].cleaning.find((c) => c.date === date);
    if (!entry || !entry.status || entry.status === "none") continue;
    const cleaner = (entry.cleaner || "").trim();
    if (cleaner === SELF) continue;
    const bookings = bookingsMap[prop.id].bookings;
    const outs = bookings.filter((b) => b.checkOut === date);
    const ins = bookings.filter((b) => b.checkIn === date);
    // 담당자가 비어 있으면 같은 사람인지 알 수 없으므로 숙소별로 따로 둔다
    const key = cleaner || `?${prop.id}`;
    if (!byCleaner.has(key)) byCleaner.set(key, { cleaner, parts: [] });
    byCleaner.get(key).parts.push({
      prop, outs, ins, done: entry.status === "done",
      line: propLine(prop, date, ins, bookings), notes: staffNotes(outs, ins),
    });
  }
  const out = [];
  for (const [key, { cleaner, parts }] of byCleaner) {
    // 숙소가 더 배정되면 다시 보내야 하므로 숙소 목록까지 문서 이름에 넣는다
    const docId = `clean__${date}__${encodeURIComponent(key)}__${parts.map((p) => p.prop.id).join("+")}`;
    const doneAt = (checks[docId] || {})[CLEANING_KEY] || "";
    if (!doneAt && parts.every((p) => p.done)) continue;
    out.push({
      docId, cleaner, parts, doneAt,
      text: ["실장님 좋은 아침입니다", ...parts.flatMap((p) => [p.line, ...p.notes]), "오늘도 잘 부탁드립니다:)"].join("\n"),
    });
  }
  return out;
}

// ── 게스트 메시지에서 짐보관·얼리체크인 이야기 찾기 ──
// 확정인지는 글만 보고 알 수 없어 후보로만 쓴다. 메시지 원문은 저장하지 않는다(앱 데이터는 공개돼 있다).
const LUGGAGE = /(?:^|[^가-힣])짐(?!작)|캐리어|수하물|luggage|baggage|suitcase|\bbags?\b|荷物|スーツケース|行李/i;
const EARLY = /얼리|일찍|early|earlier|アーリー|早め|早く|提前|提早|早点|早點/i;

function findTime(s) {
  const fix = (h, m, ap) => {
    h = Number(h); m = Number(m || 0);
    if (/pm|오후|午後|下午/i.test(ap || "") && h < 12) h += 12;
    else if (!ap && h >= 1 && h <= 7) h += 12; // "3시쯤"은 오후로 본다
    return h < 24 && m < 60 ? `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}` : "";
  };
  let m;
  if ((m = s.match(/(오전|오후|午前|午後|上午|下午)?\s*(\d{1,2})\s*(?:시(?!간)|時(?!間)|点|點)\s*(?:(\d{1,2})\s*[분分]|(반|半))?/))) return fix(m[2], m[4] ? 30 : m[3], m[1]);
  if ((m = s.match(/\b(\d{1,2}):(\d{2})\s*([ap]m)?/i))) return fix(m[1], m[2], m[3]);
  if ((m = s.match(/\b(\d{1,2})\s*([ap]m)\b/i))) return fix(m[1], 0, m[2]);
  return "";
}

export function detectRequest(text) {
  const s = String(text || "");
  const luggage = LUGGAGE.test(s), early = EARLY.test(s);
  return luggage || early ? { luggage, early, time: findTime(s) } : null;
}

export const requestLabel = (r) =>
  [r.luggage && "짐보관", r.early && "얼리체크인"].filter(Boolean).join("·") + (r.time ? ` (${timeText(r.time)}?)` : "");

// 아직 예약에 반영하지 않은 후보만
export function pendingRequest(r, b) {
  if (!r || r.dismissed) return null;
  const luggage = !!r.luggage && !b.luggageBefore && !b.luggageAfter;
  const early = !!r.early && !b.earlyCheckIn;
  return luggage || early ? { luggage, early, time: r.time || "" } : null;
}
