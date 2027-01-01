// node scripts/test-messages.mjs — 보낼 메시지 목록 계산 확인
import assert from "node:assert/strict";
import { messagesFor, checkDocId, addDays } from "../src/messages.js";

const P = [{ id: "daol" }, { id: "arangjae-ara" }, { id: "arangjae-maru" }];
const run = (date, prop, b, { checks = {}, isToday = false } = {}) => {
  const bookingsMap = Object.fromEntries(P.map((p) => [p.id, { bookings: p.id === prop ? [{ id: "x", ...b }] : [] }]));
  return messagesFor(date, { properties: P, bookingsMap, checks, isToday });
};
const keys = (r) => r.groups.flatMap((g) => g.items.map((i) => i.key)).join();

assert.equal(addDays("2026-12-31", 1), "2027-01-01");
assert.equal(addDays("2027-03-01", -1), "2027-02-28");

const bk = { channel: "booking", checkIn: "2027-01-10", checkOut: "2027-01-12" };
const ab = { ...bk, channel: "airbnb" };
// 부킹 아라
assert.equal(keys(run("2027-01-09", "arangjae-ara", bk)), "dayBefore");
assert.equal(keys(run("2027-01-10", "arangjae-ara", bk)), "doorCode,photo,guide,coupon,heatMat");
assert.equal(keys(run("2027-01-11", "arangjae-ara", bk)), "firstMorning");
assert.equal(keys(run("2027-01-12", "arangjae-ara", bk)), "checkOut");
assert.equal(keys(run("2027-01-13", "arangjae-ara", bk)), "review");
assert.equal(keys(run("2027-01-14", "arangjae-ara", bk)), "");
// 부킹 다올
assert.equal(keys(run("2027-01-10", "daol", bk)), "doorCode,photo,rules,heatMat");
// 에어비앤비: 자동으로 나가는 것은 없다
for (const d of ["2027-01-09", "2027-01-11", "2027-01-12"]) assert.equal(keys(run(d, "arangjae-maru", ab)), "");
assert.equal(keys(run("2027-01-10", "arangjae-maru", ab)), "doorCode,photo,guide,coupon,heatMat");
assert.equal(keys(run("2027-01-13", "arangjae-maru", ab)), "");
assert.equal(keys(run("2027-01-13", "daol", ab)), "review");
// 1박은 안부 없음, 여름은 온열매트 없음, 다른 채널은 없음
assert.equal(keys(run("2027-01-11", "daol", { ...bk, checkOut: "2027-01-11" })), "checkOut");
assert.ok(!keys(run("2027-07-10", "daol", { ...bk, checkIn: "2027-07-10", checkOut: "2027-07-12" })).includes("heatMat"));
assert.equal(keys(run("2027-01-10", "daol", { ...bk, channel: "naver" })), "");
// 밀린 것: 오늘 볼 때만, 안 보낸 필수만
let r = run("2027-01-11", "arangjae-ara", bk, { isToday: true });
assert.equal(keys(r), "doorCode,photo,guide,firstMorning");
assert.deepEqual([r.total, r.left, r.overdue], [4, 4, 3]);
const checks = { [checkDocId("arangjae-ara", "x")]: { doorCode: "2027-01-10T09:00:00", photo: "2027-01-10T09:00:00", guide: "2027-01-10T09:00:00" } };
r = run("2027-01-11", "arangjae-ara", bk, { isToday: true, checks });
assert.equal(keys(r), "firstMorning");
r = run("2027-01-10", "arangjae-ara", bk, { isToday: true, checks });
assert.deepEqual([r.total, r.left, r.overdue], [4, 1, 1]); // 전날 안내만 밀림
// 밀린 것을 오늘 체크하면 오늘은 체크된 채 남는다
r = run("2027-01-10", "arangjae-ara", bk, { isToday: true, checks: { [checkDocId("arangjae-ara", "x")]: { dayBefore: "2027-01-10T08:00:00" } } });
assert.ok(keys(r).includes("dayBefore"));
assert.equal(r.overdue, 0);
// 시작일 전 것은 밀린 것으로 안 뜬다
assert.equal(keys(run("2027-01-02", "daol", { ...bk, checkIn: "2026-12-30", checkOut: "2027-01-01" }, { isToday: true })), "review");
// 문구: 층·날짜·퇴실 시간, 비밀번호와 전화번호는 비어 있다
const text = (d, p, k) => run(d, p, bk).groups[0].items.find((i) => i.key === k).text;
assert.match(text("2027-01-09", "arangjae-ara", "dayBefore"), /2027년 1월 10일 \(일\)[\s\S]*아랑재 2층/);
assert.match(text("2027-01-09", "arangjae-maru", "dayBefore"), /아랑재 3층/);
assert.match(text("2027-01-12", "daol", "checkOut"), /12시 입니다/);
assert.match(text("2027-01-12", "arangjae-maru", "checkOut"), /11시 입니다/);
for (const p of P) for (const d of [9, 10, 11, 12, 13]) for (const g of run(`2027-01-${String(d).padStart(2, "0")}`, p.id, bk).groups)
  for (const i of g.items) assert.ok(!/\d{4}\*|010-|undefined/.test(i.text), i.key);
console.log("ok");
