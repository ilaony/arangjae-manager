// 에어비앤비 호스트 달력에서 "최소 숙박" 때문에 예약 불가인 날을 찾는다.
// /아랑재동기화-aside §1-2에서 쓴다. 이 파일 내용을 mcp__aside__repl 에서 정의한 뒤, 숙소마다 REPL 호출을 나눠서
//   var stDaol = msState("daol"); await msOpen(stDaol);   // 호출 1: 달력 탭만 연다
//   await msScan(stDaol);                                 // 호출 2~: done=false 면 다시(한 호출 30초)
// 끝나면 st.minStay 가 그 숙소의 최소 숙박 날짜 배열(밤 기준 YYYY-MM-DD)이다.
// 탭 열기와 스캔을 한 호출에 묶으면 Aside가 꺼지기 쉽다(2026-12-03: 묶어서 4번 연속 꺼짐 → 나눠서 아라·마루 끊김 없이 완료).
//
// 동작: 달력을 1년치 아래로 훑으며 날짜 칸의 화면 낭독용 문구에서 "예약 불가"를 읽는다.
// 다 훑은 뒤, 그중 앱(Firestore)에 예약이 없는 날만 그 날짜의 편집 주소로 열어 오른쪽 패널의 이유를 읽는다
// ("최소 숙박 일수가 2박으로…"). 날짜 칸이든 버튼이든 아무것도 누르지 않는다 — "예약 가능으로 설정"을 누를 일이 없다.
// Aside가 재시작되면 정의가 사라지므로 다시 붙여 넣는다.

var MS_FB = "https://firestore.googleapis.com/v1/projects/arangjae-manager/databases/(default)/documents";
var MS_KEY = "AIzaSyDH1MxY5NGtem43kHunP-ObtViG0TDP8r4"; // src/firebase.js 의 공개 웹 키
var MS_LISTING = {
  "arangjae-ara": "1649288534400052206",
  "arangjae-maru": "1649530929908799202",
  daol: "979425845780379545",
};
var msToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
var msState = (prop) => ({ prop, listing: MS_LISTING[prop] });

// 앱 예약이 덮는 밤(체크인 ~ 체크아웃 전날)
var msCovered = async (prop) => {
  const j = await (await fetch(`${MS_FB}/bookings-${prop}?key=${MS_KEY}&pageSize=500`)).json();
  const set = new Set();
  for (const d of j.documents || []) {
    const ci = d.fields.checkIn?.stringValue, co = d.fields.checkOut?.stringValue;
    if (!ci || !co) continue;
    for (let t = new Date(ci + "T00:00:00Z"); t < new Date(co + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1)) set.add(t.toISOString().slice(0, 10));
  }
  return set;
};

// 그려진 날짜 칸을 읽는다. 섹션 제목 "12월"(올해) / "2027년 1월"에서 연·월을 얻는다.
// 요금이 하나도 안 그려진 달은 데이터가 아직 안 온 것이라 건너뛴다(빨리 넘기면 칸만 먼저 그려진다).
var msCells = async (tab) => tab.evaluate((thisYear) => {
  const out = [];
  for (const sec of document.querySelectorAll("section[aria-label]")) {
    const m = (sec.getAttribute("aria-label") || "").match(/^(?:(\d{4})년\s*)?(\d{1,2})월$/);
    if (!m) continue;
    const cells = [...sec.querySelectorAll('[data-calendar-day="true"]')];
    if (!cells.some((e) => /1박 요금/.test(e.innerText))) continue;
    for (const e of cells) {
      const t = e.innerText.replace(/\s+/g, " ");
      const d = t.match(/^\S+요일 (\d{1,2}) /);
      if (!d) continue;
      out.push({ date: `${m[1] || thisYear}-${m[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`, blocked: /예약 불가/.test(t) });
    }
  }
  return out;
}, Number(msToday().slice(0, 4)));

// 날짜 하나의 이유 문구를 읽는다. 날짜 칸을 누르지 않고 그 날짜의 편집 주소로 직접 이동한다.
// 칸을 누르면 달력이 주소를 …/edit-selected-dates/… 로 바꾸는데, 이때 REPL이 탭을 놓쳐 "Page … is disposed"가 났다
// (12-04 다올, 12-05 마루, 12-06 다올 2번). 직접 이동하면 페이지를 새로 읽으므로 앞 선택이 남지 않고, 아무것도 누르지 않는다.
// 사이드바 첫 줄의 날짜("12월 15일" / "2027년 3월 4일")가 요청한 날짜와 맞을 때만 읽는다.
var msReason = async (tab, listing, date) => {
  await tab.goto(`https://www.airbnb.co.kr/multicalendar/${listing}/edit-selected-dates/${date}/${date}`);
  const [y, mo, dd] = date.split("-").map(Number);
  for (let i = 0; i < 24; i++) {
    await sleep(500);
    const r = await tab.evaluate(([y, mo, dd]) => {
      const sb = [...document.querySelectorAll("section[aria-label]")].find((x) => /사이드바/.test(x.getAttribute("aria-label") || ""));
      if (!sb) return null;
      const lines = sb.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
      const h = (lines[0] || "").match(/^(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/);
      if (!h || Number(h[2]) !== mo || Number(h[3]) !== dd || (h[1] && Number(h[1]) !== y)) return null;
      if (lines[1] === "예약 가능") return "예약 가능";
      if (lines[1] !== "예약 불가") return null;
      return lines[2] || "";
    }, [y, mo, dd]);
    if (r !== null) return r;
  }
  return "(패널 못 찾음)";
};

// 달력 탭을 연다. msScan 과 같은 REPL 호출에서 부르지 않는다(위 머리말 참고).
var msOpen = async (st) => {
  st.tab = await openTab(`https://www.airbnb.co.kr/multicalendar/${st.listing}`);
  await sleep(4000);
  st.done = false; st.note = "";
  if (st.scrolled) { console.log(`${st.prop}: 새 탭 열림 — 1년치 읽기는 끝나 있으니 이유 ${st.pending.length}일만 이어서 읽는다`); return; }
  st.stall = 0; st.visMax = "";
  const cells = await msCells(st.tab);
  console.log(`${st.prop}: 달력 열림, 읽힌 칸 ${cells.length}개 (마지막 ${cells.at(-1)?.date || "-"}) — 다음 호출에서 await msScan(...)`);
};

// 달력을 아래로(dy>0) 움직인다. 마우스 휠은 달력 스크롤 영역 밖을 가리키면 먹지 않아
// 1월 말에서 "스크롤 멈춤"으로 끝나곤 했다(2026-12-03·04 세 번). 스크롤 영역을 직접 움직인다.
var msScroll = async (tab, dy) => tab.evaluate((dy) => {
  let e = document.querySelector("section[aria-label]");
  while (e && !(e.scrollHeight > e.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
  (e || document.scrollingElement).scrollBy(0, dy);
}, dy);

var msScan = async (st) => {
  const t0 = Date.now();
  const budget = st.callMs || 30000;
  if (!st.tab) { console.log(`${st.prop}: 탭이 없다 — 먼저 별도 호출로 await msOpen(...)`); return; }
  if (!st.seen) {
    st.covered = await msCovered(st.prop);
    st.today = msToday();
    st.limit = `${Number(st.today.slice(0, 4)) + 1}${st.today.slice(4)}`; // 1년
    st.seen = new Set(); st.blocked = []; st.pending = []; st.reasons = {}; st.maxDate = "";
  }
  try {
    // 1단계: 달력을 1년치 훑으며 "예약 불가" 칸만 모은다. 여기서는 아무것도 누르지 않는다.
    while (!st.scrolled && Date.now() - t0 < budget) {
      let grew = false;
      for (const c of await msCells(st.tab)) {
        if (c.date > st.visMax) { st.visMax = c.date; grew = true; } // 진행은 화면의 마지막 날짜로 본다
        if (st.seen.has(c.date)) continue;
        st.seen.add(c.date);
        if (c.date > st.maxDate) st.maxDate = c.date;
        if (c.blocked && c.date >= st.today && c.date < st.limit) {
          st.blocked.push(c.date);
          if (!st.covered.has(c.date)) st.pending.push(c.date);
        }
      }
      if (st.maxDate >= st.limit) { st.scrolled = true; break; }
      st.stall = grew ? 0 : st.stall + 1;
      if (st.stall > 25) { st.scrolled = true; st.note = `스크롤 멈춤 (마지막 ${st.maxDate}) — 결과를 쓰지 말 것`; break; }
      if (st.stall && st.stall % 5 === 0) { await msScroll(st.tab, -900); await sleep(800); }
      await msScroll(st.tab, st.stall ? 300 : 600);
      await sleep(st.stall ? 1200 : 500);
    }
    // 2단계: 앱 예약이 없는 막힌 날만 하나씩 주소로 열어 이유를 읽는다(한 날짜 3초 안팎).
    if (st.scrolled) {
      while (st.pending.length && Date.now() - t0 < budget) {
        const d = st.pending[0];
        st.reasons[d] = await msReason(st.tab, st.listing, d);
        st.pending.shift();
      }
      if (!st.pending.length) st.done = true;
    }
  } catch (e) {
    // 탭을 놓쳤으면 그 탭은 건드리지 않는다(다시 잡다가 Aside가 꺼진 적이 있다).
    // 1단계가 끝났으면 읽은 결과는 그대로 두고, 다음 호출에서 msOpen(st) → msScan(st)으로 남은 날만 이어 읽는다.
    st.tab = null;
    console.log(`${st.prop}: 탭을 놓쳤다 (${e.message.slice(0, 80)}) — 그 탭은 건드리지 말고 별도 호출로 await msOpen(...) 후 다시 msScan. ` +
      (st.scrolled ? `1년치 읽기는 끝났고 이유 ${st.pending.length}일 남음` : "1년치 읽기 도중이라 처음부터 다시 읽는다"));
    if (!st.scrolled) { st.seen = null; }
    return;
  }
  if (st.done && st.tab) { await closeTab(st.tab); st.tab = null; }
  st.minStay = Object.keys(st.reasons).filter((d) => /최소 숙박/.test(st.reasons[d])).sort();
  // 범위 안 날짜를 하나라도 못 읽었으면 완료가 아니다(시작 위치가 중간이었거나 달이 통째로 건너뛰어진 경우).
  // 오늘 칸은 문구 형식이 달라 읽히지 않으므로 내일부터 센다.
  st.unseen = [];
  for (let t = new Date(st.today + "T00:00:00Z"), first = true; t < new Date(st.limit + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1), first = false) {
    const d = t.toISOString().slice(0, 10);
    if (!first && !st.seen.has(d)) st.unseen.push(d);
  }
  const unreadable = Object.keys(st.reasons).filter((d) => /패널 못 찾음/.test(st.reasons[d]));
  st.complete = st.done && st.maxDate >= st.limit && st.unseen.length === 0 && unreadable.length === 0;
  if (st.done && st.unseen.length) st.note += ` 못 읽은 날 ${st.unseen.length}일 (${st.unseen[0]}~) — 결과를 쓰지 말 것`;
  if (unreadable.length) st.note += ` 이유를 못 읽은 날 ${unreadable.length}일 (${unreadable[0]}~) — 결과를 쓰지 말 것`;
  console.log(`${st.prop}: done=${st.done} complete=${st.complete} 마지막=${st.maxDate} 예약불가=${st.blocked.length} 앱에없음=${Object.keys(st.reasons).length + st.pending.length} 남은이유=${st.pending.length} ${st.note}`);
  if (st.done) console.log("JSON>" + JSON.stringify({ prop: st.prop, complete: st.complete, minStay: st.minStay, reasons: st.reasons }));
};
