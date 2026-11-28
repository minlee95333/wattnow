// 기상청 날씨누리 "과거관측 일별자료"에서 서울 일별 기온(평균·최고·최저)을 받아 data/weather-seoul.json을 만든다.
// 로그인·인증키가 필요 없고 달마다 요청 1번이다. 사용: node fetch-weather.js [시작 연도=2024] [개월 수=24]
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

const STN = 108, NAME = '서울';
const PAGE = 'https://www.weather.go.kr/w/weather/land/past-obs/obs-by-day.do';
const y0 = Number(process.argv[2] ?? 2024), n = Number(process.argv[3] ?? 24);

const months = [];
for (let i = 0; i < n; i++) {
  const yy = y0 + Math.floor(i / 12), mm = (i % 12) + 1, ym = `${yy}-${String(mm).padStart(2, '0')}`;
  const res = await fetch(`${PAGE}?stn=${STN}&yy=${yy}&mm=${mm}&obs=1`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`${ym}: HTTP ${res.status}`);
  const text = (await res.text()).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  // 달력 칸이 날짜 순서로 나온다: "평균기온:3.3℃ 최고기온:7.3℃ 최저기온:-0.3℃ 평균운량:6.4 일강수량:0.0mm"
  const days = [...text.matchAll(/평균기온:\s*(-?[\d.]+)℃ 최고기온:\s*(-?[\d.]+)℃ 최저기온:\s*(-?[\d.]+)℃/g)].map((m) => m.slice(1, 4).map(Number));
  const want = new Date(yy, mm, 0).getDate();
  // 조용히 틀린 자료를 쓰지 않도록: 날수가 다르거나(결측·형식 변경), 요청한 달이 아니면 멈춘다
  if (days.length !== want) throw new Error(`${ym}: ${days.length}일치만 읽힘(기대 ${want}일)`);
  if (!new RegExp(`${yy}년\\s+${mm}월`).test(text)) throw new Error(`${ym}: 응답이 요청한 달이 아님`);
  if (days.some(([mean, max, min]) => !(min <= mean && mean <= max))) throw new Error(`${ym}: 최저 ≤ 평균 ≤ 최고가 아닌 날이 있음`);
  months.push({ ym, mean: days.map((d) => d[0]), max: days.map((d) => d[1]), min: days.map((d) => d[2]) });
  console.log(`${ym} ${want}일, 월평균 ${(days.reduce((s, d) => s + d[0], 0) / want).toFixed(1)}℃`);
  await new Promise((r) => setTimeout(r, 300)); // 서버에 연달아 요청하지 않는다
}

const out = {
  _source: `기상청 날씨누리 과거관측 일별자료(${PAGE}), ${NAME}(지점 ${STN}). 일 평균·최고·최저 기온(℃). fetch-weather.js로 받음`,
  station: STN, stationName: NAME, fetched: new Date().toISOString().slice(0, 10),
  months,
};
// 한 달을 한 줄로: 사람이 훑어보고 차이를 보기 쉽게
const body = months.map((m) => `    ${JSON.stringify(m)}`).join(',\n');
writeFileSync(join(import.meta.dirname, 'data', 'weather-seoul.json'),
  `${JSON.stringify({ ...out, months: [] }, null, 2).replace('"months": []', `"months": [\n${body}\n  ]`)}\n`);
console.log(`data/weather-seoul.json: ${months.length}개월`);
