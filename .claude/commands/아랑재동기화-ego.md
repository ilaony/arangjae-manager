---
description: 아랑재동기화의 ego lite 버전 — Aside 없이 ego-browser로 세 숙소 예약을 채널에서 찾아 앱과 대조한다
argument-hint: "[조회 일수, 기본 7]"
---

`/아랑재동기화`와 **하는 일·규칙이 같다.** 브라우저만 Aside 대신 **ego lite**(`ego-browser` CLI)를 쓴다. 메일 조회 범위는 최근 **$1**일(비어 있으면 7일)이고, 캘린더 대조는 미래 전체다.

## 먼저 읽을 것

1. **`ego-browser skill`** 을 실행해 사용법을 읽는다. 출력 끝에 `[ego-browser:skill] end of guide`가 없으면 파일로 저장해 나눠 읽는다.
2. **[`.claude/commands/아랑재동기화.md`](아랑재동기화.md)를 읽는다.** 아래 절은 **그대로 따른다**: `가장 중요한 규칙`, `자동 처리` 전체, `숙소와 식별자`, §1의 목록 파싱·숙소 판별·iCal·상세 규칙, §1-2의 패널 문구 표와 `minstay` 쓰기, §2의 표 읽기 규칙(50건·0건·6개월 이하·열 구성·인원·국적), §3의 메일 제목 표와 판단 규칙, §4~§7, `참고 — 채널별 함정`의 채널 내용.
3. 그 파일에서 **Aside에만 해당하는 부분은 따르지 않는다**: `mcp__aside__repl`·`mcp__aside__exec` 코드, vault 카드 로그인 절차, `pwd`·세션 폴더 복사, `REPL은 120초 제한`, Aside 끊김·재시작 대처. 이 파일의 아래 절이 그 자리를 대신한다.

**이 명령에서는 `mcp__aside__*` 도구를 부르지 않는다.**

## ego lite 기본

- **한 번 실행 = TaskSpace 하나.** 시작할 때 `taskSpace("아랑재 동기화 YYYY-MM-DD")`로 만들고 `spaceId`를 출력해 둔다. 이후 모든 호출은 `await taskSpace(<id>)`로 같은 공간을 다시 잡는다. 막히거나 시간이 초과돼도 **새 공간을 만들어 우회하지 않는다**(ego 사용법 규칙).
- **호출마다 새 Node 프로세스다.** 변수가 남지 않는다. 결과는 **노드에서 스크래치패드 절대 경로로 바로 파일에 쓴다**(`const fs = await import("node:fs/promises")`). Aside처럼 `pwd`를 거쳐 복사할 필요가 없다. 쓴 뒤 Bash로 다시 읽어 건수를 확인하는 규칙(§자동 처리 전제 1)은 그대로다.
- 스크립트는 `ego-browser nodejs <<'EOF' … EOF`로 넣는다. 셸 변수·`process.env`는 스크립트에 안 들어가므로 **값은 스크립트 안에 직접 쓴다.** 파일로 된 스크립트에 인자를 줄 때는 첫 줄을 붙여 파이프로 넣는다(§1-2 참고).
- **REPL 120초 제한이 없다.** 대신 Bash 호출이 최대 10분이니 한 호출은 **7분 안쪽**으로 끊고, 오래 걸리는 일은 구간마다 파일에 저장해 다시 돌리면 이어지게 만든다.
- 페이지는 `task.page("p1")`을 `goto()`로 재사용한다. 따로 열어야 하면 `await task.newPage()`. 사용자가 연 탭은 건드리지 않는다(ego가 보호한다).
- `goto()` 기본 대기는 `load`다. **Gmail은 `load`가 안 끝나서 타임아웃이 난다** — `{ waitUntil: "domcontentloaded" }`로 열고 원하는 요소를 `waitForFunction`으로 기다린다.
- **끝낼 때 `await task.finish({ keep: [] })`를 별도 마지막 호출로 한다.** 사용자 손이 필요해 멈춘 경우(아래 로그인)에는 `finish`하지 않는다.

**2026-12-09 시험 결과**(이 명령을 만든 날): ego lite 0.6.4.33 프로필에 부킹닷컴·에어비앤비·Gmail(`ilaony@gmail.com`)이 모두 로그인돼 있었다. 다올 최소숙박이 **호출 1번, 103초**에 끝났고 결과(5일)가 같은 날 Aside 결과와 같았다. 익스트라넷 다올 1구간 19행, 에어비앤비 `예정` 헤딩 27 = 행 27을 읽었다.

## 시작할 때 — 맥 잠자기 막기

**이 맥은 키보드·마우스 입력이 1분 없으면 잠자기에 들어간다**(`pmset -g`의 `sleep 1`). 내 작업은 입력으로 치지 않는다. 그래서 사용자가 자리를 비우면 동기화 도중에도 잠든다. 잠들면 브라우저와 네트워크가 모두 멈춘다. 맥은 약 15~16분 뒤 점검하러 잠깐 깨는데(`DarkWake`), 그때 끊긴 연결이 오류로 끝나며 작업이 다시 움직인다.

**지금까지의 "약 16분 멈춤"이 모두 이것이었다.** 2026-12-10에 `pmset -g log`로 확인했다. 12-07 오전·오후, 12-09 오전 2번·오후, 12-10 2번의 멈춤이 모두 잠든 시각부터 깬 시각까지와 맞았다. 브라우저를 쓰지 않는 `curl`도 같이 멈췄다. Aside·ego·에어비앤비 탓이 아니었다.

그래서 **수집을 시작하기 전에** 잠자기를 막는다. 화면은 평소대로 꺼지고 맥만 깨어 있다.

```bash
S=<스크래치패드 절대 경로>
nohup caffeinate -i -t 7200 >/dev/null 2>&1 & echo $! > $S/caffeinate.pid
pmset -g assertions | grep -c 'caffeinate command-line tool'   # 1이면 켜진 것
```

- `-t 7200`이라 내가 끄는 걸 잊어도 2시간 뒤 저절로 풀린다
- 끝낼 때 끈다(`## 끝내기`)
- 보고의 실행 기록에 잠자기 막기를 켰는지 적는다. 그래도 멈춤이 나면 그 시간에 잠들었는지 먼저 본다: `pmset -g log | grep -E " (Sleep|DarkWake|Wake) "`

## 0. 시작 전 — 부킹닷컴 로그인 확인

```js
// ego-browser nodejs
const task = await taskSpace("아랑재 동기화 YYYY-MM-DD");
const page = task.page("p1");
await page.goto("https://admin.booking.com/", { timeout: 30000 });
await page.waitForTimeout(3000);
console.log({ space: task.spaceId, url: await page.url() });
// …/groups/home/index.html?…&ses=… 이면 로그인 상태. URL의 ses를 §2에서 쓴다
```

`account.booking.com/sign-in`(또는 `auth.booking.com/…`)으로 튕기면 **먼저 ego lite에 저장된 로그인으로 내가 로그인한다**(A). 안 되면 사용자에게 넘긴다(B).

### ⚠️ 비밀번호 화면에서는 화면을 읽지 않는다

**부킹닷컴 비밀번호 입력란은 `type="text"`다.** 채워진 비밀번호가 `snapshot()`·`screenshot()`·`innerText`에 그대로 보인다. 그래서 `auth.booking.com/u/login/password`에서는 —

- `snapshot()`·`screenshot()`을 하지 않고, 페이지 글자를 통째로 읽는 `evaluate`도 하지 않는다
- 누를 대상은 **선택자로 바로 누른다**(`click("text=ilaony@gmail.com")`, `click('button[type="submit"]')`처럼). 선택자로 누르는 것은 화면 내용을 내게 가져오지 않는다
- 채워졌는지는 **길이만** 본다: `document.querySelector('input[name="password"]')?.value.length`
- 값이 보였으면 어디에도 옮기지 않고, 노출 사실을 보고에 적는다
- 비밀번호를 내가 입력하지 않는다

### A. 저장된 로그인으로 내가 로그인 (2026-12-09 사용자 허락, 같은 날 성공)

ego lite에 부킹닷컴 로그인 정보가 저장돼 있다. 사용자는 로그인 아이디가 적힌 작은 팝업을 누르기만 해서 로그인했고, **이 방식으로 내가 로그인해도 된다고 허락했다.** 같은 날 시험해서 아래 순서로 **성공했다**(`groups/home` 도착, 6자리 코드 없음).

**12-09 시험에서 알게 된 것:** 사용자가 말한 팝업은 **브라우저 자동완성**이었다. 페이지 안에는 팝업 요소가 없었다(iframe은 `about:blank` 하나, 아이디 글자가 적힌 요소 0개). 그래도 누를 필요가 없었다 — **아이디는 페이지가 열릴 때 이미 채워져 있었고, 비밀번호는 입력란을 누르자 채워졌다.**

1. **아이디 화면**(`account.booking.com/sign-in`): 아이디 칸을 **항상 지우고 다시 넣는다** — `fill('input[name="loginname"]', "")` 다음 `fill(…, "ilaony@gmail.com")`. 넣은 뒤 값이 정확히 `ilaony@gmail.com`인지 확인한다. 이 화면에는 비밀번호가 없으니 `snapshot()`해도 된다.
   - **값을 읽어 비었는지로 판단하지 않는다**(12-10). 자동완성이 화면에는 아이디를 채워 두고 페이지 스크립트에는 빈 값으로 보여 줬다. 그래서 "비었다"고 보고 넣었더니 `ilaony@gmail.comilaony@gmail.com`이 되어 `이 사용자명에 연결된 계정이 없는 것으로 나타납니다`가 떴다. 지우고 다시 넣으니 넘어갔다 `button[type="submit"]`을 누른다(화면이 영어일 때가 있어 글자로 찾지 않는다)
2. **비밀번호 화면**(`auth.booking.com/u/login/password`): 위 ⚠️ 규칙을 지킨다. 처음에는 길이가 0이다
   ```js
   await page.click('input[name="password"]', { label: "비밀번호 칸 누르기" });
   await page.waitForTimeout(2000);
   const len = await page.evaluate(() => document.querySelector('input[name="password"]')?.value.length ?? null);
   // 12-09: 0 → 14. 0보다 크면 제출
   await page.click('button[type="submit"]', { label: "로그인 제출" });
   await page.waitForURL(/admin\.booking\.com/, { timeout: 25000 });
   ```
   12-09에는 입력란이 `type="password"`였다(11-08 Aside 때는 `text`). 어느 쪽이든 화면을 읽지 않는 규칙은 그대로 지킨다
3. 도착한 URL이 `admin.booking.com/…/groups/home`이고 `ses`가 있으면 끝이다. 길이가 계속 0이거나 다른 화면이 나오면 더 시도하지 않고 B로 간다
4. **6자리 코드 화면이 나오면 즉시 멈추고** B로 간다. 코드는 저장돼 있지 않다

### B. 사용자에게 넘기기

1. `await task.handOff()`로 넘기고 그 호출을 끝낸다
2. 사용자에게 **"ego lite 창에서 부킹닷컴에 로그인해 주세요(비밀번호 칸을 누르면 저장된 로그인이 채워집니다)"** 라고 요청한다. 6자리 코드 화면도 사용자가 처리한다
3. 기다리는 동안 **브라우저가 필요 없는 일**(iCal 받기, 앱 데이터 읽기 — §1의 curl, §4)을 먼저 한다
4. 사용자가 됐다고 하면 `await takeOverTaskSpace(<id>)`로 같은 공간을 되찾고 이어 한다
5. 끝까지 로그인이 안 되면 보고에 **"부킹닷컴 미조회"** 를 명시한다

사용자가 로그인하는 동안에는 `snapshot()`·`screenshot()`을 찍지 않는다.

## 1. 에어비앤비 — 호스팅 목록

`/hosting`을 연 뒤 **`예정` 탭을 누른다.** 12-09 시험에서 `/hosting`만 열었을 때는 `오늘` 탭이 떠 있었고 헤딩 `예정된 예약이 N건 있습니다`가 없었다. 탭을 누르니 나왔다.

```js
const task = await taskSpace(<id>);
const page = task.page("p1");
await page.goto("https://www.airbnb.co.kr/hosting", { timeout: 30000 });
await page.waitForSelector('text="예정"', { timeout: 20000 });
await page.click('text="예정"', { label: "예정 탭" });
await page.waitForTimeout(4000);
for (let i = 0; i < 15; i++) {   // "더 보기"가 없어질 때까지
  const more = await page.evaluate(() => !![...document.querySelectorAll("button")].find((b) => b.innerText.trim() === "더 보기"));
  if (!more) break;
  await page.click('loc=role:button[name="더 보기"]', { label: "더 보기" });
  await page.waitForTimeout(1500);
}
const text = await page.evaluate(() => document.body.innerText.replace(/⁠/g, "").replace(/\xa0/g, " "));
// 헤딩 숫자: text.match(/예정된 예약이 (\d+)건/), 행: "…님의 일행(N명)" — 파싱 규칙은 원래 명령 §1
```

`⁠`(word joiner)와 `\xa0`을 **기다리는 조건에서도** 먼저 바꾼다. 안 바꾸고 `/예정된 예약이 \d+건/`을 기다리면 화면에 떠 있어도 타임아웃이 난다(12-09 시험).

iCal은 브라우저가 아니라 **Bash `curl`** 로 받는다(원래 명령 §1 그대로). 국적이 필요한 건은 같은 페이지로 `…/hosting/reservations/details/<예약코드>`를 연다.

## 1-2. 에어비앤비 — 최소 숙박

[`scripts/minstay-scan.ego.js`](../../scripts/minstay-scan.ego.js)를 숙소마다 **한 번씩** 돌린다. 동작은 Aside 버전(`minstay-scan.repl.js`)과 같다 — 1년치 달력을 훑어 `예약 불가`를 모으고, 앱 예약이 없는 날만 편집 주소로 열어 사이드바 이유를 읽는다. **아무것도 누르지 않는다.**

```bash
S=/private/tmp/claude-501/s/<세션>/scratchpad/<실행폴더>   # 절대 경로
{ echo "const MS_ARGS={space:<id>,prop:\"daol\",state:\"$S/ms-daol.json\"};"; cat scripts/minstay-scan.ego.js; } | ego-browser nodejs
# arangjae-ara, arangjae-maru 도 같은 식으로. Bash timeout 은 560000
```

- 결과는 `state` 파일과 마지막 줄 `JSON>{…}`에 있다. **`complete=true`인 숙소만** `minstay/{컬렉션}`에 쓴다(원래 명령 §1-2 4번)
- `done=false`로 끝나면(7분 예산 초과·오류) **같은 명령을 다시 돌린다.** 1년치 읽기가 끝났으면 남은 날짜만 이어 읽고, 도중이었으면 처음부터 다시 읽는다. 날짜가 바뀌면 상태를 버리고 새로 시작한다
- 달력은 매번 새 페이지(`newPage`)로 열고 끝나면 닫는다
- 같은 방식으로 2번 연속 실패하면 그 숙소는 멈추고 보고한다
- **12-10 아라에서도 같은 멈춤이 났다**(1036초, 남은 4일을 다시 돌려 10초). 같은 날 브라우저와 상관없는 `curl`(Firestore 읽기)도 약 16분 멈췄다(10:07→10:23). 둘 다 **맥이 잠든 시간과 정확히 겹쳤다**(09:49:09 잠듦 → 10:04:14 깸, 10:07:14 → 10:23:17). 처음에 적은 "네트워크 쪽" 추정은 틀렸다. `## 시작할 때 — 맥 잠자기 막기`로 막는다. Bash의 `curl`에는 `-m 30`처럼 시간 제한을 건다
- **ego에서도 한 번 멈췄다**(12-09 오후 마루). 이유 읽기 중 한 호출이 약 15분 멈춘 뒤 페이지가 `chrome-error://chromewebdata/`(네트워크 오류 화면)로 넘어가며 `done=false`로 끝났다(총 1057초). 그래서 Bash 10분 제한을 넘겨 백그라운드로 넘어갔다. 1년치 읽기는 끝나 있어서, 같은 명령을 다시 돌리니 남은 16일을 42초에 읽고 `complete=true`가 됐다. 원인은 맥 잠자기였다(16:38:09 잠듦 → 16:54:25 깸). 처음에 적은 "에어비앤비 쪽" 추정은 틀렸다. 숙소 셋을 한 Bash 호출로 이어 돌리면 하나가 멈출 때 10분 제한을 넘기므로, **숙소마다 Bash 호출을 나눈다**

## 2. 부킹닷컴 — 익스트라넷

URL·표 읽기 규칙은 원래 명령 §2 그대로다. `ses`는 §0에서 얻은 URL에서 꺼낸다.

```js
const task = await taskSpace(<id>);
const page = task.page("p1");
const fs = await import("node:fs/promises");
const SES = "<ses>", OUT = "/절대/경로/ext";
const ranges = [["16131113", "2026-11-09", "2027-01-31"] /* , … 6개월 이하로 */];
for (const [hid, from, to] of ranges) {
  await page.goto(`https://admin.booking.com/hotel/hoteladmin/extranet_ng/manage/search_reservations.html?ses=${SES}&hotel_id=${hid}&lang=ko&date_type=arrival&date_from=${from}&date_to=${to}`, { timeout: 30000 });
  await page.waitForFunction(() => {
    const t = [...document.querySelectorAll("table")].find((x) => /투숙객 이름/.test(x.innerText));
    return (t && [...t.rows].some((r) => r.cells.length === 9 && /\d{4}년/.test(r.cells[1].innerText)))
      || /날짜 및 필터를 선택하고 검색을 시작해보세요/.test(document.body.innerText);
  }, undefined, { timeout: 25000 }).catch(() => {});
  const rows = await page.evaluate(() => {
    const t = [...document.querySelectorAll("table")].find((x) => /투숙객 이름/.test(x.innerText));
    return t ? [...t.rows].filter((r) => r.cells.length === 9 && /\d{4}년/.test(r.cells[1].innerText)).map((r) => [...r.cells].map((c) => c.innerText.trim())) : [];
  });
  await fs.writeFile(`${OUT}/${hid}_${from}_${to}.json`, JSON.stringify(rows));   // 구간마다 바로 저장
  console.log(hid, from, to, rows.length);
}
```

- 한 호출에 여러 구간을 돌려도 된다(Aside처럼 1~2구간으로 끊을 필요는 없다). 다만 7분을 넘기지 않게 숙소별로 나눈다
- 상세(국적)도 같은 페이지로 `booking.html?…&res_id=`를 차례로 연다. 4건씩 끊을 필요는 없다
- 0건 구간 재조회·50건 쪼개기·교차 확인은 원래 명령 §2·§자동 처리 전제 1 그대로

## 3. 메일 — Gmail 웹 화면

ego에는 Aside의 `gmail.search`가 없다. **ego lite에 로그인된 Gmail 화면**에서 읽는다. 창 제목에 `ilaony@gmail.com`이 있는지 확인한다.

```js
const look = async (page, q) => {
  await page.goto("about:blank");   // 검색마다 새로 불러온다
  await page.goto("https://mail.google.com/mail/u/0/#search/" + encodeURIComponent(q), { timeout: 45000, waitUntil: "domcontentloaded" }).catch(() => {});
  for (let i = 0; i < 20; i++) {
    await page.waitForTimeout(1500);
    const r = await page.evaluate(() => {
      const m = document.querySelector("div[role=main]");
      const rows = [...(m?.querySelectorAll("tr.zA") || [])].filter((tr) => tr.offsetParent);
      return {
        title: document.title, count: m?.querySelector(".Dj")?.innerText,
        empty: /일치하는 메일이 없습니다/.test(m?.innerText || ""),
        rows: rows.map((tr) => ({ from: tr.querySelector(".yW span[email]")?.getAttribute("email"),
          subject: tr.querySelector(".bog")?.innerText, when: tr.querySelector("td.xW span[title]")?.getAttribute("title") })),
      };
    });
    if (r.rows.length || r.empty) return r;
  }
  return null;   // 검색이 안 끝났다
};
// look(page, "from:booking.com newer_than:7d"), look(page, "from:airbnb.com newer_than:7d")
```

- `count`(`18개 중 1–18`)의 전체 수가 50을 넘으면 범위를 나눠 다시 검색한다(`after:`/`before:`)
- 본문이 필요하면(부킹닷컴 신규 메일의 `hotel_id`, 변경 메일의 날짜) 행을 눌러 `div[role=main] .a3s`의 `innerText`(링크는 `innerHTML`)를 읽는다

**검색이 멈출 수 있다**(12-09 시험). 첫 검색은 됐는데 그 뒤로는 검색 화면이 빙글빙글 돌기만 하고 행이 안 나왔다. 새 작업 공간에서 다시 해도 같았다. Gmail 쪽 오류(`Exceeded max retries while waiting for Gbar to load`)가 찍혀 있었다. 받은편지함(`https://mail.google.com/mail/u/0/`)은 그때도 바로 떴다. 그래서 —

1. `look()`이 `null`이면 한 번만 다시 해 본다
2. 그래도 안 되면 **받은편지함 목록**을 읽어 발신자(`airbnb.com`·`booking.com`)와 날짜로 거른다. 첫 페이지 50개가 12-09 기준 약 6일치였다. 마지막 행 날짜가 조회 범위 시작보다 뒤면 **메일을 범위 전체로 못 본 것**이다
3. 메일을 다 못 봤으면 보고에 **"메일 일부만 확인(○일~)"** 을 적는다. 이때 못 본 기간의 건은 메일 조건(§자동 처리 A·B·C)을 확인할 수 없으므로 **자동 처리하지 않고 수동으로 올린다**

## 끝내기

- **잠자기 막기를 끈다**: `kill $(cat $S/caffeinate.pid)`. 2시간이 지나 이미 풀렸으면 넘어간다
- 이번 실행의 TaskSpace를 `await task.finish({ keep: [] })`로 닫는다. 내가 연 페이지가 같이 닫힌다. 사용자 탭이 남아 있다고 나오면 그대로 둔다
- 보고 마지막에 **ego 실행 기록**을 붙인다: ego lite 버전(`ego-browser --version`), 총 소요 시간, 숙소별 최소숙박 호출 수와 시간, 잠자기 막기를 켰는지, 멈춤·오류와 그때 한 일, Gmail 검색이 됐는지. Aside 버전과 비교할 근거다
