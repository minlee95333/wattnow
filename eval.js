import { evaluate, evaluateRewind } from './src/evaluate.js';

const seeds = Number(process.argv[2] ?? 20);
const r = evaluate({ seeds });
const pct = (x) => `${(x * 100).toFixed(1)}%`;
const n = r.normal;
console.log(`평가: 시드 ${r.seeds}개 × 세대 유형 ${r.households}종 × 24개월\n`);
console.log('[정상 시나리오]');
console.log(`  오탐률 1년차(학습기) ${pct(n.falseAlarmRateY1)} / 2년차 ${pct(n.falseAlarmRateY2)} (${n.alarmsY2}/${n.meterMonthsY2} 계량·월), 확인요청 ${n.checksY2}건`);
for (const m of ['elec', 'gas', 'water']) {
  console.log(`  ${m.padEnd(5)} 2년차 예측오차(MAPE) ${pct(n.mapeY2[m])}, 오차범위 ±${pct(n.bandRelStart[m])}(1~3월) → ±${pct(n.bandRelEnd[m])}(22~24월)`);
}
console.log('\n[이상 주입 시나리오] (탐지 = 시작월~2개월 안에 올바른 유형으로 경보/의심)');
for (const a of Object.values(r.anomalies)) {
  console.log(`  ${a.label.padEnd(10)} 탐지 ${a.detected}/${a.runs} (${pct(a.detectionRate)}), 평균 지연 ${a.meanDelayMonths.toFixed(2)}개월, 다른 계량 오탐 ${a.crossAlarms}건`);
  console.log(`  ${''.padEnd(10)} 세대별: ${Object.entries(a.byHousehold).map(([h, x]) => `${h} ${x.detected}/${x.runs}`).join(', ')}`);
}

const rw = evaluateRewind({ seeds });
const won = (x) => `${Math.round(x).toLocaleString('ko-KR')}원`;
const MONTH = { 12: '1월→2월', 18: '7월→8월', 22: '11월→12월' };
console.log('\n[되감기 처방 → 다음 달 검증] (2년차, 처방한 다음 달 기준 세대당 평균)');
for (const [k, r] of [['전체', rw.all], ...Object.entries(rw.byMonth).map(([pm, r]) => [MONTH[pm] ?? pm, r])]) {
  console.log(`  ${k.padEnd(9)} 참 절감 ${won(r.truth)} | 처방 때 말한 ${won(r.promised)} | 이번 달 날씨로 예측 ${won(r.predicted)} (오차 ${won(r.predictedAbsErr)}) | 고지서로 확인 ${won(r.measured)} (오차 ${won(r.measuredAbsErr)}, 절감 확인 ${pct(r.measuredPositive)}) n=${r.n}`);
}
