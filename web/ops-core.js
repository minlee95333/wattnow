// 운영 화면 집계 코어(JOURNEY.md P4·F8). 화면·저장소와 무관하다: 동 시뮬레이션 결과(src/complex.js runBuilding)와
// 입주민 접수 기록(as-record.js)을 받아, 화면에 내보낼 것만 골라 돌려준다. 난수·시간 의존 없음: 같은 입력이면 같은 출력.
// 개인정보 규칙: 세대 단위 정보는 점검을 접수한 세대만 돌려준다. 그 밖의 세대는 합산값에만 들어가고 격자에서는 내용 없는 빈 칸이다.
import { METER, makeRecord, sameRequest } from './as-record.js';

// 원인 묶음의 이름(판정이 아니라 의심·확인 요청으로 쓴다). 건수가 같은 묶음은 이 순서로 놓인다
export const CAUSE = {
  boiler: '보일러 효율 저하 의심', waste: '대기전력 증가 의심', gas_unexplained: '설명되지 않는 가스 사용',
  below: '평소보다 적은 사용', data_error: '검침값 확인 필요',
};

const median = (a) => { const s = [...a].sort((x, y) => x - y), n = s.length; return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2; };
const lastMonth = (result) => result.scenario.months - 1; // 합산 숫자의 기준 달 = 시나리오 마지막 달

// 합산 숫자 3개. diff = 계량별 |고지서 ÷ 계산 − 1|의 세대 가운데 값과, 대조 상태가 정상(오차 범위 안)인 세대 수
export function summarize(result) {
  const last = lastMonth(result), months = result.units.map((u) => u.months[last]);
  const diff = Object.fromEntries(Object.keys(METER).map((m) => {
    const rs = months.map((mo) => mo.meters[m]);
    return [m, { median: median(rs.map((r) => Math.abs(r.actual / r.sim - 1))), within: rs.filter((r) => r.status === 'normal').length }];
  }));
  const saved = result.aggregate.byMonth.find((x) => x.month === last);
  return { month: last, label: months[0].label, total: result.units.length, diff, prescribed: result.aggregate.prescribedUnits,
    saved: { won: saved.measured, units: saved.n, mean: saved.unitMeasuredMean } };
}

// 시나리오 건: 마지막 달에 경보(alert)가 난 계량을 그 세대가 접수했다고 본다(입주민 화면도 경보에만 접수 버튼이 있다). 숫자는 runBuilding 값 그대로
export function scenarioRequests(result) {
  const last = lastMonth(result);
  return result.units.flatMap((u) => Object.keys(METER).filter((m) => u.months[last].meters[m].status === 'alert')
    .map((m) => makeRecord({ unit: u.id, month: last, label: u.months[last].label, meter: m, r: u.months[last].meters[m] })));
}

// 같은 호실·달·계량은 한 건: 입주민이 접수한 건이 시나리오 건을 대신한다(접수한 때의 숫자로 보인다)
export function mergeRequests(scenario, resident) {
  return [...scenario.filter((s) => !resident.some((r) => sameRequest(r, s))), ...resident];
}

// 원인별 묶음 → 세대별 행 → 건. 방금 접수한 건(순번이 가장 큰 입주민 접수)이 든 묶음이 맨 위, 그 밖은 건수 많은 순.
// 묶음 안은 접수 순번 큰 순, 같으면 위층부터(격자의 읽는 순서와 같다). line = 묶음의 세대가 둘 이상이고 모두 같은 호 라인일 때 그 호 번호
export function groupRequests(reqs, units) {
  const at = new Map(units.map((u) => [u.id, u]));
  const newest = Math.max(0, ...reqs.map((r) => r.seq)); // 0 = 입주민이 접수한 건이 없다
  const groups = Object.keys(CAUSE).map((type) => {
    const mine = reqs.filter((r) => r.type === type);
    const rows = [...new Set(mine.map((r) => r.unit))].map((id) => ({
      unit: id, label: at.get(id).label,
      items: mine.filter((r) => r.unit === id).sort((a, b) => b.seq - a.seq || b.month - a.month || a.meter.localeCompare(b.meter))
        .map((r) => ({ ...r, fromResident: r.seq > 0, recent: r.seq > 0 && r.seq === newest })),
    })).sort((a, b) => b.items[0].seq - a.items[0].seq || at.get(b.unit).floor - at.get(a.unit).floor || at.get(a.unit).pos - at.get(b.unit).pos);
    const lines = new Set(rows.map((row) => at.get(row.unit).pos));
    return { type, name: CAUSE[type], meters: Object.keys(METER).filter((m) => mine.some((r) => r.meter === m)), count: mine.length, rows,
      line: rows.length >= 2 && lines.size === 1 ? [...lines][0] : null };
  }).filter((g) => g.count);
  const hasNewest = (g) => g.rows.some((row) => row.items.some((i) => i.recent));
  return groups.sort((a, b) => hasNewest(b) - hasNewest(a) || b.count - a.count);
}

// 동 단면 격자: 위층이 첫 줄. 칸은 셋 중 하나다.
//   request = 점검을 접수한 세대(호실 id와 이름만) / empty = 그 밖의 세대(내용 없음) / common = 세대가 없는 자리(옆·아래로 이어지면 한 칸으로 묶는다)
export function gridRows(units, marked) {
  const at = new Map(units.map((u) => [`${u.floor}-${u.pos}`, u]));
  const floors = Math.max(...units.map((u) => u.floor)), per = Math.max(...units.map((u) => u.pos));
  const rows = [];
  let open = new Map(); // 바로 위층에서 내려오는 공용부 칸: "시작 호-폭" → 칸
  for (let f = floors; f >= 1; f--) {
    const cells = [], next = new Map();
    for (let k = 1; k <= per; k++) {
      const u = at.get(`${f}-${k}`);
      if (u) { cells.push(marked.has(u.id) ? { kind: 'request', unit: u.id, label: u.label } : { kind: 'empty' }); continue; }
      let cols = 1;
      while (k + cols <= per && !at.has(`${f}-${k + cols}`)) cols++;
      const key = `${k}-${cols}`, cell = open.get(key) ?? { kind: 'common', cols, rows: 0 };
      if (cell.rows++ === 0) cells.push(cell);
      next.set(key, cell);
      k += cols - 1;
    }
    open = next;
    rows.push({ floor: f, cells });
  }
  return { floors, per, rows };
}

// 화면 한 장에 내보낼 것 전부. units = listUnits(), result = runBuilding 결과(계산에 실패했으면 null: 시나리오 건과 합산 숫자가 빠진다),
// records = 입주민 접수 기록(parseRecords를 거친 것)
export function buildView(units, result, records) {
  const reqs = mergeRequests(result ? scenarioRequests(result) : [], records);
  const marked = new Set(reqs.map((r) => r.unit));
  return { summary: result ? summarize(result) : null, requests: reqs.length, units: marked.size, fromResident: reqs.filter((r) => r.seq > 0).length,
    grid: gridRows(units, marked), groups: groupRequests(reqs, units) };
}
