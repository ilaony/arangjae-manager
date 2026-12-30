// 에어비앤비 호스트 달력에서 "최소 숙박" 때문에 예약 불가인 날을 찾는다 — ego lite(ego-browser) 버전.
// /아랑재동기화 §1-2에서 쓴다. Aside 버전은 minstay-scan.repl.js 이고 동작은 같다.
//
// 실행: 숙소마다 한 번. 첫 줄에 인자를 붙여 ego-browser nodejs 에 파이프로 넣는다.
//   { echo 'const MS_ARGS={space:"아랑재 동기화 2026-12-16 09:30",prop:"daol",state:"/abs/ms-daol.json"};'; cat scripts/minstay-scan.ego.js; } | ego-browser nodejs
//   space = 이번 동기화의 TaskSpace 이름(숫자 id도 된다), state = 진행 상태를 저장할 절대 경로(숙소마다 다르게)
// 끝나면 state 파일에 done·complete·minStay(밤 기준 YYYY-MM-DD 배열)·reasons가 있고, 마지막 줄에 JSON> 를 출력한다.
// done=false로 끝나면(시간 예산 초과·오류) 같은 명령을 다시 돌린다. 1년치 읽기가 끝났으면 남은 날짜만 이어 읽는다.
//
// 동작: 달력을 1년치 아래로 훑으며 날짜 칸의 화면 낭독용 문구에서 "예약 불가"를 읽는다.
// 다 훑은 뒤, 그중 앱(Firestore)에 예약이 없는 날만 그 날짜의 편집 주소로 열어 오른쪽 패널의 이유를 읽는다
// ("최소 숙박 일수가 2박으로…"). 날짜 칸이든 버튼이든 아무것도 누르지 않는다 — "예약 가능으로 설정"을 누를 일이 없다.
// ego-browser 는 호출마다 새 Node 프로세스라 변수가 남지 않는다. 그래서 상태는 state 파일에 둔다.

const fs = await import("node:fs/promises");
const MS_FB = "https://firestore.googleapis.com/v1/projects/arangjae-manager/databases/(default)/documents";
const MS_KEY = "AIzaSyDH1MxY5NGtem43kHunP-ObtViG0TDP8r4"; // src/firebase.js 의 공개 웹 키
const MS_LISTING = {
  "arangjae-ara": "1649288534400052206",
  "arangjae-maru": "1649530929908799202",
  daol: "979425845780379545",
};
const BUDGET = MS_ARGS.budgetMs || 420000; // 한 번 실행 7분. Bash 제한(10분) 안에서 끝낸다
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const today = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const t0 = Date.now();
const listing = MS_LISTING[MS_ARGS.prop];
if (!listing) throw new Error(`모르는 숙소: ${MS_ARGS.prop}`);

let st;
try { st = JSON.parse(await fs.readFile(MS_ARGS.state, "utf8")); } catch { st = null; }
if (!st || st.today !== today()) {
  // 앱 예약이 덮는 밤(체크인 ~ 체크아웃 전날)
  const j = await (await fetch(`${MS_FB}/bookings-${MS_ARGS.prop}?key=${MS_KEY}&pageSize=500`)).json();
  const covered = [];
  for (const d of j.documents || []) {
    const ci = d.fields.checkIn?.stringValue, co = d.fields.checkOut?.stringValue;
    if (!ci || !co) continue;
    for (let t = new Date(ci + "T00:00:00Z"); t < new Date(co + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1)) covered.push(t.toISOString().slice(0, 10));
  }
  const td = today();
  st = { prop: MS_ARGS.prop, today: td, limit: `${Number(td.slice(0, 4)) + 1}${td.slice(4)}`, covered,
    seen: [], blocked: [], pending: [], reasons: {}, maxDate: "", scrolled: false, done: false, note: "" };
}
// 같은 날 다시 돌릴 때, 지난번에 이유를 못 읽은 날("패널 못 찾음")은 남은 날짜로 되돌려 다시 읽는다(2026-12-15).
// 전에는 pending이 비어 있어 바로 done이 되고, 못 읽은 날이 그대로 남아 complete=false가 반복됐다.
if (st.scrolled) {
  const retry = Object.keys(st.reasons).filter((d) => /패널 못 찾음/.test(st.reasons[d]));
  for (const d of retry) delete st.reasons[d];
  if (retry.length) { st.pending = [...new Set([...st.pending, ...retry])].sort(); st.done = false; }
  st.note = st.note.replace(/ 이유를 못 읽은 날 \d+일 \([^)]*\) — 결과를 쓰지 말 것/g, "");
}
const save = () => fs.writeFile(MS_ARGS.state, JSON.stringify(st));
const covered = new Set(st.covered);
const seen = new Set(st.seen);

const task = await useTaskSpace(MS_ARGS.space); // ego lite 0.6.5부터. 예전 taskSpace(id)는 사용법에서 빠졌다
const page = await task.newPage(); // 달력은 매번 새 페이지로 연다(같은 탭을 다시 쓰면 스크롤 위치가 남는다)

// 그려진 날짜 칸을 읽는다. 섹션 제목 "12월"(올해) / "2027년 1월"에서 연·월을 얻는다.
// 요금이 하나도 안 그려진 달은 데이터가 아직 안 온 것이라 건너뛴다(빨리 넘기면 칸만 먼저 그려진다).
const cells = () => page.evaluate((thisYear) => {
  const out = [];
  for (const sec of document.querySelectorAll("section[aria-label]")) {
    const m = (sec.getAttribute("aria-label") || "").match(/^(?:(\d{4})년\s*)?(\d{1,2})월$/);
    if (!m) continue;
    const cs = [...sec.querySelectorAll('[data-calendar-day="true"]')];
    if (!cs.some((e) => /1박 요금/.test(e.innerText))) continue;
    for (const e of cs) {
      const t = e.innerText.replace(/\s+/g, " ");
      const d = t.match(/^\S+요일 (\d{1,2}) /);
      if (!d) continue;
      out.push({ date: `${m[1] || thisYear}-${m[2].padStart(2, "0")}-${d[1].padStart(2, "0")}`, blocked: /예약 불가/.test(t) });
    }
  }
  return out;
}, Number(st.today.slice(0, 4)));

// 달력 스크롤 영역을 직접 움직인다(마우스 휠은 영역 밖을 가리키면 먹지 않는다).
const scroll = (dy) => page.evaluate((dy) => {
  let e = document.querySelector("section[aria-label]");
  while (e && !(e.scrollHeight > e.clientHeight + 10 && /(auto|scroll)/.test(getComputedStyle(e).overflowY))) e = e.parentElement;
  (e || document.scrollingElement).scrollBy(0, dy);
}, dy);

// 날짜 하나의 이유 문구. 그 날짜의 편집 주소로 직접 이동하고, 사이드바 첫 줄 날짜가 맞을 때만 읽는다.
const reason = async (date) => {
  await page.goto(`https://www.airbnb.co.kr/multicalendar/${listing}/edit-selected-dates/${date}/${date}`, { timeout: 30000 });
  const [y, mo, dd] = date.split("-").map(Number);
  for (let i = 0; i < 24; i++) {
    await sleep(500);
    const r = await page.evaluate(([y, mo, dd]) => {
      const sb = [...document.querySelectorAll("section[aria-label]")].find((x) => /사이드바/.test(x.getAttribute("aria-label") || ""));
      if (!sb) return null;
      const lines = sb.innerText.split("\n").map((l) => l.trim()).filter(Boolean);
      const h = (lines[0] || "").match(/^(?:(\d{4})년\s*)?(\d{1,2})월\s*(\d{1,2})일/);
      if (!h || Number(h[2]) !== mo || Number(h[3]) !== dd || (h[1] && Number(h[1]) !== y)) return null;
      if (lines[1] === "예약 가능") return "예약 가능";
      if (lines[1] === "호스트에 의해 예약 차단") return lines[1]; // 호스트가 직접 막은 날(2026-12-30). 최소 숙박이 아니다
      if (lines[1] !== "예약 불가") return null;
      return lines[2] || "";
    }, [y, mo, dd]);
    if (r !== null) return r;
  }
  return "(패널 못 찾음)";
};

try {
  if (!st.scrolled) {
    // 1단계: 달력을 1년치 훑으며 "예약 불가" 칸만 모은다. 처음부터 다시 읽는다(중간 위치에서 시작하지 않도록).
    seen.clear(); st.blocked = []; st.pending = []; st.maxDate = "";
    await page.goto(`https://www.airbnb.co.kr/multicalendar/${listing}`, { timeout: 30000 });
    await page.waitForSelector('[data-calendar-day="true"]', { timeout: 20000 });
    await sleep(2000);
    let stall = 0, visMax = "";
    while (Date.now() - t0 < BUDGET) {
      let grew = false;
      for (const c of await cells()) {
        if (c.date > visMax) { visMax = c.date; grew = true; }
        if (seen.has(c.date)) continue;
        seen.add(c.date);
        if (c.date > st.maxDate) st.maxDate = c.date;
        if (c.blocked && c.date >= st.today && c.date < st.limit) {
          st.blocked.push(c.date);
          if (!covered.has(c.date)) st.pending.push(c.date);
        }
      }
      if (st.maxDate >= st.limit) { st.scrolled = true; break; }
      stall = grew ? 0 : stall + 1;
      if (stall > 25) { st.scrolled = true; st.note = `스크롤 멈춤 (마지막 ${st.maxDate}) — 결과를 쓰지 말 것`; break; }
      if (stall && stall % 5 === 0) { await scroll(-900); await sleep(800); }
      await scroll(stall ? 300 : 600);
      await sleep(stall ? 1200 : 500);
    }
    st.seen = [...seen];
    await save();
  }
  // 2단계: 앱 예약이 없는 막힌 날만 하나씩 주소로 열어 이유를 읽는다(한 날짜 3초 안팎).
  if (st.scrolled) {
    while (st.pending.length && Date.now() - t0 < BUDGET) {
      const d = st.pending[0];
      st.reasons[d] = await reason(d);
      st.pending.shift();
      await save();
    }
    if (!st.pending.length) st.done = true;
  }
} catch (e) {
  console.log(`${st.prop}: 오류 (${String(e.message).slice(0, 120)}) — 같은 명령을 다시 돌린다. ` +
    (st.scrolled ? `1년치 읽기는 끝났고 이유 ${st.pending.length}일 남음` : "1년치 읽기 도중이라 처음부터 다시 읽는다"));
}
await page.close().catch(() => {});

st.minStay = Object.keys(st.reasons).filter((d) => /최소 숙박/.test(st.reasons[d])).sort();
// 범위 안 날짜를 하나라도 못 읽었으면 완료가 아니다. 오늘 칸은 문구 형식이 달라 읽히지 않으므로 내일부터 센다.
st.unseen = [];
for (let t = new Date(st.today + "T00:00:00Z"), first = true; t < new Date(st.limit + "T00:00:00Z"); t.setUTCDate(t.getUTCDate() + 1), first = false) {
  const d = t.toISOString().slice(0, 10);
  if (!first && !seen.has(d)) st.unseen.push(d);
}
const unreadable = Object.keys(st.reasons).filter((d) => /패널 못 찾음/.test(st.reasons[d]));
st.complete = st.done && st.maxDate >= st.limit && st.unseen.length === 0 && unreadable.length === 0 && !/쓰지 말 것/.test(st.note);
if (st.done && st.unseen.length) st.note += ` 못 읽은 날 ${st.unseen.length}일 (${st.unseen[0]}~) — 결과를 쓰지 말 것`;
if (unreadable.length) st.note += ` 이유를 못 읽은 날 ${unreadable.length}일 (${unreadable[0]}~) — 결과를 쓰지 말 것`;
await save();
console.log(`${st.prop}: done=${st.done} complete=${st.complete} 마지막=${st.maxDate} 예약불가=${st.blocked.length} 앱에없음=${Object.keys(st.reasons).length + st.pending.length} 남은이유=${st.pending.length} ${Math.round((Date.now() - t0) / 1000)}초 ${st.note}`);
if (st.done) console.log("JSON>" + JSON.stringify({ prop: st.prop, complete: st.complete, minStay: st.minStay, reasons: st.reasons }));
