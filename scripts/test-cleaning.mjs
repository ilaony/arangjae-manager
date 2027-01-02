// node scripts/test-cleaning.mjs — 청소 카톡 문구, 짐보관·얼리 후보, 아침 알림 확인
import assert from "node:assert/strict";
import { cleaningMessagesFor, detectRequest, pendingRequest } from "../src/cleaning-message.js";
import { PROPERTIES as properties } from "../src/properties.js";
import handler, { morningText } from "../api/morning.js";

const D = "2027-01-10";
const out = { id: "o", channel: "airbnb", guestName: "나가는분", checkIn: "2027-01-08", checkOut: D, guests: "2" };
const inn = { id: "i", channel: "airbnb", guestName: "오는분", checkIn: D, checkOut: "2027-01-12", guests: "4" };
const data = ({ daol = [], ara = [], clean = {}, checks = {}, requests = {} }) => ({
  bookingsMap: { daol: { bookings: daol }, "arangjae-ara": { bookings: ara }, "arangjae-maru": { bookings: [] } },
  cleaningMap: Object.fromEntries(properties.map((p) => [p.id, { cleaning: clean[p.id] ? [{ date: D, status: "scheduled", ...clean[p.id] }] : [] }])),
  checks, requests,
});
const run = (o) => cleaningMessagesFor(D, { properties, ...data(o) });
const kim = { daol: { cleaner: "담당A" } };

// 호스트가 보내던 문구 그대로
assert.equal(run({ daol: [out, inn], clean: kim })[0].text, "실장님 좋은 아침입니다\n오늘 다올 교대는 4명 입실입니다\n오늘도 잘 부탁드립니다:)");
// 짐보관·얼리·레이트
const text = (o, i) => run({ daol: [{ ...out, ...o }, { ...inn, ...i }], clean: kim })[0].text;
assert.match(text({}, { luggageBefore: true, luggageBeforeTime: "12:30" }), /\n12시 30분쯤 짐보관 하러 온다고 합니다\. 안내 부탁드려요\n/);
assert.match(text({}, { luggageBefore: true }), /입실 전에 짐보관/);
assert.match(text({}, { earlyCheckIn: true, earlyCheckInTime: "14:00" }), /14시쯤 얼리체크인/);
assert.match(text({ lateCheckOut: true, lateCheckOutTime: "13:00", luggageAfter: true, luggageAfterTime: "17:00" }, {}), /13시쯤으로 늦어질[\s\S]*17시쯤 짐 찾으러/);
assert.ok(!/undefined|NaN/.test(text({}, { guests: 0 })));
// 당일 입실이 없을 때
assert.match(run({ daol: [out, { ...inn, id: "z", checkIn: "2027-01-20", guests: "9" }, { ...inn, checkIn: "2027-01-11" }], clean: kim })[0].text, /\n오늘 다올 교대는 4명 입실입니다\n/);
assert.match(run({ daol: [out], clean: kim })[0].text, /인원 미정 입실입니다/);
// 셀프·완료·청소 없음은 빠지고, 미정은 숙소별로 남는다
assert.equal(run({ daol: [out], clean: { daol: { cleaner: "셀프" } } }).length, 0);
assert.equal(run({ daol: [out], clean: { daol: { cleaner: "담당A", status: "done" } } }).length, 0);
assert.equal(run({ daol: [out] }).length, 0);
assert.equal(run({ clean: { daol: { cleaner: "" }, "arangjae-ara": { cleaner: "" } } }).length, 2);
// 같은 담당자는 한 건으로. 보낸 뒤 숙소가 늘면 다시 보낼 것이 된다
const one = run({ daol: [out], clean: kim })[0];
const checks = { [one.docId]: { kakao: "2027-01-10T08:00:00Z" } };
assert.ok(run({ daol: [out], clean: kim, checks })[0].doneAt);
const two = run({ clean: { ...kim, "arangjae-ara": { cleaner: "담당A" } }, checks });
assert.equal(two.length, 1);
assert.equal(two[0].parts.length, 2);
assert.equal(two[0].doneAt, "");

// 후보 찾기
for (const [s, want] of [
  ["12시 30분쯤 짐보관 가능할까요", [true, false, "12:30"]], ["3시쯤 얼리체크인 되나요?", [false, true, "15:00"]],
  ["Can we leave our bags at 11am?", [true, false, "11:00"]], ["荷物を13時に預けられますか", [true, false, "13:00"]],
  ["可以提前入住吗", [false, true, ""]], ["오후 1시 반에 짐 맡길게요", [true, false, "13:30"]], ["짐을 2시간만 맡길게요", [true, false, ""]],
]) { const r = detectRequest(s); assert.deepEqual([r.luggage, r.early, r.time], want, s); }
for (const s of ["안녕하세요", "느낌이 좋아요", "다짐했어요", "Thank you"]) assert.equal(detectRequest(s), null, s);
assert.equal(pendingRequest({ luggage: true }, { luggageBefore: true }), null);
assert.equal(pendingRequest({ luggage: true, dismissed: true }, {}), null);

// 아침 알림
const t = morningText(D, data({ daol: [out, { ...inn, luggageBefore: true, luggageBeforeTime: "12:30" }], clean: kim, requests: { daol__i: { early: true } } }));
assert.match(t, /^☀️ 오늘 챙길 것 3건\n🧹 청소 카톡 · 담당A \(다올 교대\)\n   └ 12시 30분쯤 짐보관/);
assert.match(t, /💬 다올 교대 · 오는분: 예약 전송 문구에 비밀번호 넣기, 건물 사진/);
assert.match(t, /❓ 다올 교대 · 오는분: 얼리체크인/);
assert.equal(morningText(D, data({})), "☀️ 오늘은 보낼 메시지가 없습니다");

// 발송: 아침에만, 하루 한 번, 실패하면 잠금을 푼다
const realNow = Date.now, realFetch = globalThis.fetch;
Object.assign(process.env, { FIREBASE_API_KEY: "k", TELEGRAM_BOT_TOKEN: "t", TELEGRAM_CHAT_ID: "c" });
let locked = false, sent = 0, telegramOk = true;
globalThis.fetch = async (url, o = {}) => {
  const R = (status, j = {}) => ({ ok: status < 300, status, json: async () => j });
  if (url.includes("telegram")) { if (telegramOk) sent++; return R(telegramOk ? 200 : 500); }
  if (o.method === "PATCH") { if (locked) return R(409); locked = true; return R(200); }
  if (o.method === "DELETE") { locked = false; return R(200); }
  return R(200);
};
const call = async () => { let out; await handler({}, { status: (code) => ({ json: (j) => { out = { code, ...j }; } }) }); return out; };
Date.now = () => Date.parse("2027-01-09T12:00:00Z");
assert.equal((await call()).reason, "not morning");
Date.now = () => Date.parse("2027-01-09T22:30:00Z");
telegramOk = false; const err = console.error; console.error = () => {};
assert.equal((await call()).code, 500); assert.equal(locked, false);
console.error = err; telegramOk = true;
assert.equal((await call()).sent, true);
assert.equal((await call()).reason, "already");
assert.equal(sent, 1);
Date.now = realNow; globalThis.fetch = realFetch;
console.log("ok");
