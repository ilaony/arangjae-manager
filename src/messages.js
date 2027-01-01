// 호스트가 직접 보내야 하는 게스트 메시지 목록. 예약(채널·숙소·날짜)에서 계산하고, 보냈는지만 Firestore에 남긴다.
// 자동으로 나가는 메시지(예약 직후 인사, 에어비앤비 예약 전송)는 넣지 않는다.
// ⚠️ 앱 코드와 데이터는 주소를 아는 사람이 볼 수 있다. 비밀번호·전화번호는 여기 적지 않고 OOOO로 비워 둔다.

// 이 날짜부터 목록을 만든다(그 전 메시지는 앱 없이 챙겼다). 밀린 것 표시는 하루 뒤부터다.
export const LIST_START = "2027-01-01";
export const OVERDUE_START = "2027-01-02";

const ARANG = ["arangjae-ara", "arangjae-maru"];
const DAOL = ["daol"];
const ALL = [...ARANG, ...DAOL];
const BOTH = ["airbnb", "booking"];

const FLOOR = { "arangjae-ara": "2", "arangjae-maru": "3" };
const WEEK = ["일", "월", "화", "수", "목", "금", "토"];

export function addDays(dateStr, n) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function korDate(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return `${y}년 ${m}월 ${d}일 (${WEEK[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]})`;
}
function localDate(iso) {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
const isWinter = (b) => [11, 12, 1, 2, 3].includes(Number(b.checkIn.slice(5, 7)));

// ── 문구 — 호스트가 실제로 보내던 한국어 문구 그대로 ──
const arangCheckIn = (b, p, doorLine) => `안녕하세요.
체크인은 ${korDate(b.checkIn)} 오후 4:00 이후 언제든 가능합니다.

◎ 체크인 16:00 ~ 체크아웃 11:00

◎ 주소 : 서울 중구 마른내로 12길 7-1 , 아랑재 ${FLOOR[p]}층
◎ 주소 : ${FLOOR[p]}F, 7-1 Mareunnae-ro 12-gil, Jung-gu, Seoul
(지하철 2호선, 5호선 을지로4가역 8번 출구, 도보 6분)
(지하철 2호선, 4호선, 5호선 동대문역사문화공원역 6번 출구, 도보 5분)
(지하철 3호선, 4호선 충무로역 1번 출구, 도보 10분)

구글맵에서 arangjae 로 검색이 가능하십니다.

◎ 비대면 체크인 안내 : ${doorLine}

◎ 주차 : 건물 내에는 주차장이 없습니다.
→ 가장 가까운 민영 주차장 안내 : 묵정공원지하 공영주차장
→ 주차비용 지원은 불가하오니, 모두의주차장 APP에서 가격 확인 부탁드립니다.

그럼 조심히 오세요:)
감사합니다.`;

const dayBefore = (b, p) =>
  p === "daol"
    ? `안녕하세요^^
다올(DAOL STAY) 체크인 방법 안내해드릴게요.

*한글주소: 서울 서초구 반포대로 22길 38

*호실과 현관 비밀번호는 내일 보내드릴게요.

*체크인은 ${korDate(b.checkIn)} 오후 5시 이후 가능하고 체크아웃은 오후 12시까지입니다.

*숙소에 정수기가 구비되어 있으니 생수는 안 사오셔도 됩니다.

그 외 궁금하신 것이 있으시면 언제든지 연락주세요!
감사합니다.^^`
    : arangCheckIn(b, p, "입구 비밀번호는 체크인 당일에 안내드리겠습니다.");

const doorCode = (b, p) =>
  p === "daol"
    ? `안녕하세요
체크인 안내드릴게요.

주소: 서울 서초구 반포대로 22길 38

*호실 301호

*현관 비밀번호는 OOOO*입니다.

*현관문 도어락에서 알람이 울리면 문이 잘 닫혔는지 다시 한번 확인해주세요.

*다른 이웃들도 함께 살고 있는 공동주택입니다.
민원이 생기지 않도록 소음에 유의해 주시기 바랍니다.

체크인 하시면 메시지 부탁드려요~!`
    : `안녕하세요
체크인 시간은 오후 4시 이후입니다.
예약하신 객실(${FLOOR[p]}층) 비밀번호는 OOOO*입니다.

숙소 이용관련 안내드립니다.

• 벽지나 기물이 파손된 경우
• 침구, 러그 등의 오염이 세탁으로 복구되지 않는 경우
• 변기에 음식물이나 이물질을 넣어 막힘이 발생한 경우
별도의 배상 비용이 청구될 수 있으니 깨끗한 이용을 부탁드립니다.

• 스텝 전용 공간은 다음 게스트를 위한 물품 보관 공간입니다. 무단 사용 시 추가 비용이 발생할 수 있습니다.

• 실내 흡연은 절대 금지입니다. (화재경보기가 작동할 수 있습니다.)

필요하신 사항이 있으시면 언제든지 메시지 주세요.

편안하고 즐거운 시간 보내시길 바랍니다.
감사합니다. ♡`;

const photo = (b, p) =>
  p === "daol"
    ? `줄 조명이 있는 통로길 따라 들어오시면 유리문이 보입니다.
301호 현관은 2층에 있습니다.
조심히 오세요:)`
    : `사진에 보이는 건물 ${FLOOR[p]}층으로 오시면 됩니다.`;

const guide = () => `숙소 이용관련 안내 사이트입니다.
궁금하신 점 있으시면 언제든지 문의주세요 😊
https://arangjae.com/guide/`;

const coupon = () => `숙소 건물 1층에 있는 카페 음료 할인 쿠폰입니다.
필요하시면 사용하세요:)`;

const heatMat = () => `침대마다 온열매트가 준비되어 있습니다.
필요하시면 사용하시고 이용 후에는 화재 예방을 위해 전원을 꼭 꺼주시길 바랍니다.
편안한 밤 되세요 ♡`;

const daolRules = () => `저희가 준비한 공간이 만족이 되셨으면 좋겠어요!

숙소에는 넷플릭스가 준비되어 있습니다.
마음껏 시청이 가능하시고 리모컨은 TV장 위에 놓여있어요.

*숙소를 이용하실 때 주민간에 민원이 있을 수 있어 소음에 주의해 주세요.

*냄새나는 음식은 다음 게스트분에게 피해가 될 수 있어 삼가 부탁드립니다.

*벽지나 기물이 파손될 경우, 침구 및 러그 오염이 세탁해도 지워지지 않는 경우, 변기에 음식이나 이물질을 넣어 막히는 경우 별도의 배상비용이 발생할 수 있습니다.
깨끗한 사용을 부탁드릴게요 :)

*스텝전용 공간은 다음 게스트를 위한 물품보관함입니다. 무단 사용하면 비용청구됩니다.

*실내에서 흡연을 금하니 참고해주세요.

*수건과 여분의 화장지는 욕실 거울 뒤 선반에 있으니 필요하신 만큼 사용하시면 됩니다.

*필요한 것이 있으시면 언제든지 메시지 주세요.

그럼 편안한 시간 되시길 바랍니다.
감사합니다. ♡♡`;

const firstMorning = () => `안녕하세요.

밤새 불편함은 없으셨는지요?

도움이 필요하신 사항이 있으시면 언제든지 알려주세요.`;

const checkOutNotice = (b, p) => {
  const h = p === "daol" ? 12 : 11;
  return `안녕하세요:)
숙소에서 편안하고 즐거운 시간을 보내셨길 바랍니다.
체크아웃 시간은 ${h}시 입니다.
다음 게스트를 위한 객실 청소가 필요하오니 시간을 준수하여 주시기를 부탁드립니다.

♡놓고 가시는 물건이 없으신지 잘 체크부탁드립니다.
${p === "daol" ? "\n♡쓰레기는 숙소 내에 그대로 두시면 됩니다.\n" : ""}
♡청소요원이 ${h}시에 방문예정입니다. 퇴실시 메시지 부탁드립니다.

♡즐거운 추억을 "리뷰"에 좋은 평점과 함께 담아주신다면 너무나 감사하겠습니다.

♡항상 행복하시고 즐거운 일만 가득하시길 바라며 돌아 가시는 길마저도 행복하시길 진심으로 바라겠습니다.
감사합니다.`;
};

const review = (b, p) =>
  p === "daol"
    ? `안녕하세요 :)
집으로 안전하게 돌아가셨기를 바랍니다! ^^
다올 스테이에서 즐거운 숙박이 되셨기를 바랍니다.

잠시 시간 내어 짧은 후기를 남겨주시면 저희 운영에 큰 도움이 됩니다.
만족하셨다면 좋은 후기 부탁드리고, 아쉬운 점이 있으셨다면 메시지로 편하게 알려주시면 개선하도록 하겠습니다.

방문해주셔서 다시 한번 감사합니다 :)`
    : `안전하게 귀가 하셨을까요? ^^
저희 숙소를 묵으신 경험이 어떠셨는지 궁금합니다.

오픈한지 얼마 안 되어서 고객님의 후기가 절실하답니다.
간단한 후기 한줄이 저희의 운영에 큰 도움이 될 것입니다.

만족하셨다면 좋은 후기 부탁드리고, 아쉬운 점이 있으셨다면 살짝 메시지로 알려주시면 개선하도록 하겠습니다. 😌🙏🙏

늘 행복하시고, 방문해주셔서 다시한번 감사합니다.. :)`;

// ── 목록 ──
// key는 Firestore에 저장되는 이름이라 바꾸면 이미 한 체크가 풀린다.
// optional은 안 보내도 되는 것 — 남은 건수와 밀린 것에 넣지 않는다.
const ITEMS = [
  { key: "dayBefore", when: "전날", label: "체크인 시간·주소 안내", props: ALL, channels: ["booking"],
    due: (b) => addDays(b.checkIn, -1), text: dayBefore },
  { key: "doorCode", when: "오전", label: "비밀번호 안내", props: ALL, channels: ["booking"],
    due: (b) => b.checkIn, text: doorCode },
  { key: "doorCode", when: "오전", label: "예약 전송 문구에 비밀번호 넣기", props: ALL, channels: ["airbnb"],
    due: (b) => b.checkIn },
  { key: "photo", when: "오전", label: "건물 사진·찾아오는 길", props: ALL, channels: BOTH,
    due: (b) => b.checkIn, text: photo },
  { key: "guide", when: "오전", label: "게스트 가이드 링크", props: ARANG, channels: BOTH,
    due: (b) => b.checkIn, text: guide },
  { key: "coupon", when: "오전", label: "1층 카페 쿠폰", props: ARANG, channels: BOTH, optional: true,
    due: (b) => b.checkIn, text: coupon },
  { key: "rules", when: "저녁", label: "이용 수칙", props: DAOL, channels: ["booking"],
    due: (b) => b.checkIn, text: daolRules },
  { key: "heatMat", when: "저녁", label: "온열매트 안내", props: ALL, channels: BOTH, optional: true,
    only: isWinter, due: (b) => b.checkIn, text: heatMat },
  { key: "firstMorning", when: "오전", label: "밤새 불편함 없으셨는지", props: ALL, channels: ["booking"],
    only: (b) => addDays(b.checkIn, 1) < b.checkOut, due: (b) => addDays(b.checkIn, 1), text: firstMorning },
  { key: "checkOut", when: "오전", label: "퇴실 안내", props: ALL, channels: ["booking"],
    due: (b) => b.checkOut, text: checkOutNotice },
  { key: "review", when: "오후", label: "후기 요청", props: ALL, channels: ["booking"],
    due: (b) => addDays(b.checkOut, 1), text: review },
  { key: "review", when: "오후", label: "후기 요청", props: DAOL, channels: ["airbnb"],
    due: (b) => addDays(b.checkOut, 1), text: review },
];

export const checkDocId = (propertyId, bookingId) => `${propertyId}__${bookingId}`;

function stage(b, date) {
  if (date === addDays(b.checkIn, -1)) return "체크인 전날";
  if (date === b.checkIn) return "체크인 날";
  if (date === b.checkOut) return "퇴실 날";
  if (date === addDays(b.checkOut, 1)) return "퇴실 다음 날";
  return date > b.checkOut ? "퇴실" : "체류중";
}

// 그날 보낼 메시지를 예약별로 묶는다. 오늘을 볼 때는 어제 못 보낸 것도 overdue로 함께 넣는다.
export function messagesFor(date, { properties, bookingsMap, checks, isToday }) {
  const groups = [];
  for (const prop of properties) {
    for (const b of bookingsMap[prop.id].bookings) {
      if (!b.checkIn || !b.checkOut) continue;
      const done = checks[checkDocId(prop.id, b.id)] || {};
      const items = [];
      for (const it of ITEMS) {
        if (!it.props.includes(prop.id) || !it.channels.includes(b.channel)) continue;
        if (it.only && !it.only(b)) continue;
        const due = it.due(b);
        // 밀린 것을 오늘 체크하면 오늘 하루는 남겨 둔다 — 잘못 눌렀을 때 풀 수 있어야 한다.
        const carried =
          isToday && !it.optional && due >= OVERDUE_START && due === addDays(date, -1) &&
          (!done[it.key] || localDate(done[it.key]) === date);
        const overdue = carried && !done[it.key];
        if (!carried && (due !== date || due < LIST_START)) continue;
        items.push({
          key: it.key, when: it.when, label: it.label, optional: !!it.optional,
          overdue, doneAt: done[it.key] || "",
          text: it.text ? it.text(b, prop.id) : "",
        });
      }
      items.sort((x, y) => y.overdue - x.overdue);
      if (items.length) groups.push({ prop, booking: b, stage: stage(b, date), items });
    }
  }
  const required = groups.flatMap((g) => g.items).filter((i) => !i.optional);
  return {
    groups,
    total: required.length,
    left: required.filter((i) => !i.doneAt).length,
    overdue: required.filter((i) => i.overdue).length,
  };
}
