// GET /api/blocks — 에어비앤비 iCal에서 막힌 날(Not available)을 숙소별로 돌려준다. 앱 캘린더의 회색 막대용.
// 브라우저는 에어비앤비 iCal을 직접 못 받으므로(CORS) 여기서 대신 받는다. 주소는 notify와 같은 환경 변수.
// 오늘(한국 시간)부터 1년 안에 시작하는 것만 돌려준다 — 1년 뒤 끝의 하루는 예약 가능 기간 경계라 뺀다.

import { parseIcal } from "./_notify-lib.js";

const SOURCES = { "arangjae-ara": "ICAL_ARA", "arangjae-maru": "ICAL_MARU", daol: "ICAL_DAOL" };

const kstDate = (d) => new Date(d.getTime() + 9 * 3600e3).toISOString().slice(0, 10);

export default async function handler(req, res) {
  if (req.method !== "GET") return res.status(405).json({ ok: false, error: "GET only" });
  const now = new Date();
  const today = kstDate(now);
  const limit = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;

  const blocks = {};
  const errors = {};
  await Promise.all(Object.entries(SOURCES).map(async ([prop, env]) => {
    try {
      const url = process.env[env];
      if (!url) throw new Error(`${env} 없음`);
      const r = await fetch(url);
      if (!r.ok) throw new Error(`iCal ${r.status}`);
      blocks[prop] = parseIcal(await r.text())
        .filter((e) => e.blocked && e.checkOut > today && e.checkIn < limit)
        .map(({ checkIn, checkOut }) => ({ checkIn, checkOut }));
    } catch (e) {
      errors[prop] = e.message;
    }
  }));

  // 에어비앤비 iCal 자체가 몇 분~몇 시간 늦게 갱신되므로 10분 캐시로 충분하다.
  res.setHeader("Cache-Control", "s-maxage=600, stale-while-revalidate=3600");
  return res.status(200).json({ ok: !Object.keys(errors).length, blocks, errors });
}
