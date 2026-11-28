// 입주민 화면의 "처방 효과" 카드와, 처방을 따르지 않았을 때의 "따랐다면" 카드. 계산은 코어(src/scenario.js의 verify·accumulateVerify)가 하고 여기서는 보여 주기만 한다.
// DOM 없이 HTML 문자열을 돌려줘서 node 테스트가 가능(test/resident.test.js).
// 절감액 하나만 보이면 얼마나 큰지 가늠할 기준이 없다. 그래서 셋을 함께 보인다:
//   ① 안 따랐다면 나왔을 요금 → 실제 고지 요금(0원에서 시작하는 막대 하나, 몇 % 적은지) ② 계량별로 얼마나 덜 썼고 어느 처방이 그 계량을 줄이는지 ③ 보통 오차
import { monthLabel } from '../src/weather.js';

const METER = { elec: ['전기', 'kWh'], gas: ['가스', 'm³'] };
const fmt = (x, d = 0) => x.toLocaleString('ko-KR', { maximumFractionDigits: d, minimumFractionDigits: d });
const won = (x) => `${fmt(Math.round(x))}원`;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

// 막대 하나: 전체 길이 = 큰 쪽 요금(full), 짙은 부분 = 작은 쪽 요금(dark), 끝의 색 부분(tone) = 둘의 차이.
// 0원에서 시작한다(축을 자르면 차이가 과장된다). band를 주면 full 끝 아래에 가는 선으로 보통 오차를 그린다: 짙은 부분이 그 왼쪽 끝에 못 미치면 오차를 감안해도 줄어든 것이다.
// class grow·late는 화면에 들어올 때의 움직임용(resident.html): 짙은 막대가 자란 뒤 차이와 오차 선이 나타난다
function bar({ full, dark, fullLabel, darkLabel, tone, band = 0, bandAt = full, legend }) {
  const W = 340, L = 2, max = Math.max(full + band, dark) * 1.02, x = (v) => L + (Math.max(0, v) / max) * (W - L - 2);
  const a = x(Math.min(full, dark)), b = x(Math.max(full, dark)), lo = x(bandAt - band), hi = x(bandAt + band); // 오차는 기준선(안 따랐다면) 계산의 것
  return `<div class="range"><svg viewBox="0 0 ${W} ${band ? 50 : 40}" role="img" aria-label="${fullLabel} ${won(full)}, ${darkLabel} ${won(dark)}${band ? `, 보통 오차 ${won(band)}` : ''}">
    <text x="${L}" y="12">${darkLabel} <tspan class="v">${won(dark)}</tspan></text>
    <text x="${W - 2}" y="12" text-anchor="end">${fullLabel} <tspan class="v">${won(full)}</tspan></text>
    <rect class="grow" x="${L}" y="18" width="${a - L}" height="18" rx="2" style="fill:var(--text)"/>
    <rect class="late" x="${a}" y="18" width="${b - a}" height="18" rx="2" style="fill:var(${tone})"/>
    ${band ? `<path class="late" d="M${lo} 39v6M${hi} 39v6M${lo} 42H${hi}" style="stroke:var(--ruler);fill:none"/>` : ''}</svg>
    <p class="note">${legend}</p></div>`;
}

// 처방을 따르지 않은 달의 카드: 그 달 실제 생활을 처방대로 다시 계산했다면 줄었을 금액(되감기 처방, 고지서로 확인한 값이 아니라 예상값).
// prev = 지난달(prev.rewind 있음), flow = rewindFlow(prev, params) (web/analysis-core.js: 고지 요금 billWon, 처방대로였다면 afterWon)
// 효과 탭에 놓이는 카드라 정하는 버튼은 없다(다시 따르기로 정하는 곳은 처방 탭)
export function missedCardHtml(prev, flow) {
  const rw = prev.rewind, missed = flow.billWon - flow.afterWon;
  const less = Object.keys(METER).filter((m) => rw.combined.byMeter[m] >= 0.05).map((m) => `${METER[m][0]} ${fmt(rw.combined.byMeter[m], 1)} ${METER[m][1]}`).join(' · ');
  return `<section class="card result unsure" aria-labelledby="miss-h">
    <h2 id="miss-h">따랐다면 · ${esc(prev.label)} 고지서</h2>
    <div class="big">${won(missed)} <span>더 줄일 수 있었어요</span></div>
    <div class="sub">실제 <b>${won(flow.billWon)}</b> → 처방대로였다면 약 <b>${won(flow.afterWon)}</b> <span class="nb">· <b>${fmt((missed / flow.billWon) * 100, 1)}% 적게</b> 나왔을 거예요</span></div>
    ${bar({ full: flow.billWon, dark: flow.afterWon, fullLabel: '실제 고지서', darkLabel: '처방대로였다면', tone: '--warning-solid',
      legend: `짙은 막대 = 처방대로였다면 나왔을 요금 · 끝의 갈색 = 줄일 수 있었던 금액 ${won(missed)}` })}
    <h3>무엇을 했다면 줄었나요</h3>
    <ul class="where">${rw.items.map((i) => `<li><b>${esc(i.label)}</b><span></span><strong>약 ${won(i.won)}</strong></li>`).join('')}</ul>
    <p class="note">${rw.items.length > 1 ? `함께 하면 겹치는 효과가 있어 합계가 아니라 약 ${won(missed)}이에요. ` : ''}사용량으로는 ${less}만큼 덜 쓰는 셈이에요.</p>
    <div class="banner warn">처방을 따르지 않아 실제로 줄지는 않았어요. ${esc(prev.label)} 생활을 처방대로 다시 계산한 예상값이에요.</div>  </section>`;
}

// 맞춤 처방 카드: 처방 → 따라 한 기록 → 다음 처방. 계산은 코어(src/personalize.js)가 하고 여기서는 작동 방식만 보여 준다.
// 성과 숫자(맞춤으로 더 아낀 금액)는 넣지 않는다: 실제 가구 데이터로 확인하지 않았다(JOURNEY.md 강점 ③ 규칙)
// log = runPersonalized().log, month = 이번 달(이 달에 권하는 처방을 보여 준다), prior = params.personalize.prior
export function learnCardHtml(log, month, prior) {
  const cur = log.find((e) => e.month === month), past = log.filter((e) => e.month < month);
  if (!cur) return '';
  // 고를 당시 학습 상태: 권한 횟수 n, 따라 한 횟수 f, 따를 가능성 rate(기록이 없으면 사전값)
  const stat = (id) => { const c = cur.post[id], f = c.a - prior[0], n = f + c.b - prior[1]; return { f, n, rate: c.a / (c.a + c.b) }; };
  const ranked = cur.options.map((o) => ({ ...o, ...stat(o.id) })).sort((x, y) => y.rate * y.won - x.rate * x.won).slice(0, 3);
  const rows = ranked.map((o) => `<li${o.id === cur.id ? ' class="on"' : ''}><b>${esc(o.label)}</b><strong>약 ${won(o.won)}</strong>
      <span class="rate"><i style="width:${fmt(o.rate * 100)}%"></i></span>
      <small>${o.n ? `${o.n}번 권해 ${o.f}번 따라 함` : '아직 권한 적 없음'} · 따를 가능성 ${fmt(o.rate * 100)}%${o.id === cur.id ? ' · <em>먼저 권함</em>' : ''}</small></li>`).join('');
  const months = past.map((e) => `<li><button type="button" data-flip="${e.month}" aria-pressed="${e.followed}"><span>${monthLabel(e.month)}</span><b>${esc(e.label)}</b><em>${e.followed ? '✓ 따라 함' : '× 안 함'}</em></button></li>`).join('');
  return `<section class="card learn" aria-labelledby="learn-h">
    <h2 id="learn-h">맞춤 처방 · ${monthLabel(month)}</h2>
    <div class="pick">이번 달은 <b>${esc(cur.label)}</b>부터 권해요</div>
    <div class="sub">지금까지 ${past.length}번 처방하고, 따라 했는지를 배웠어요. 줄어드는 금액이 커도 잘 안 따르는 방법은 뒤로 미뤄요.</div>
    <h3>왜 이 처방인가요</h3>
    <ul class="rank">${rows}</ul>
    <p class="note">줄어드는 금액 × 따를 가능성이 가장 큰 방법을 먼저 권해요. 막대 = 따를 가능성.</p>
    <h3>달별 기록 <small>눌러서 바꿔 볼 수 있어요</small></h3>
    <ul class="months">${months}</ul>
    <p class="note">데모: 따라 했는지는 가상 세대의 기록이에요. 실제 서비스에서는 월패드 동작 기록으로 판단해요.</p>
    <p class="note">맞춤 처방의 절감 효과는 실제 가구 데이터로 아직 확인하지 않았어요.</p>
  </section>`;
}

// 달별 막대: 두 가지를 섞지 않고 줄을 나눠 그린다. 윗줄 = 그 달 처방으로 줄인 금액(초록), 아랫줄 = 이상으로 더 나간 금액(붉은색, 있을 때만).
// 두 줄은 같은 눈금이고(키가 같으면 금액이 같다), 막대마다 금액을 적는다. heating = 난방 처방이 들어 있는가(여름에 막대가 작은 이유를 적는다)
function monthBars(series, heating) {
  const W = 340, n = series.length, step = (W - 4) / n, bw = Math.min(22, step * 0.66), barH = 36;
  const leaks = series.some((s) => s.leakWon > 0), max = Math.max(1, ...series.map((s) => Math.max(s.effect, s.leakWon))), k = barH / max;
  const short = (v) => (v >= 9500 ? `${fmt(v / 10000, 1)}만` : v >= 1000 ? `${fmt(v / 1000)}천` : ''); // 막대 위에 적는 금액(작으면 생략)
  const row = (base, value, fill) => series.map((s, i) => {
    const v = Math.max(0, value(s)), x = 2 + step * i + (step - bw) / 2, h = Math.max(v > 0 ? 1.5 : 0, v * k);
    return `<rect x="${x}" y="${base - h}" width="${bw}" height="${h}" rx="2" style="fill:var(${fill})"/><text class="v" x="${x + bw / 2}" y="${base - h - 3}" text-anchor="middle" style="font-size:9px">${short(v)}</text>`;
  });
  const top = 62, low = 142, H = leaks ? low + 4 : top + 18, a = row(top, (s) => s.effect, '--success-solid'), b = leaks ? row(low, (s) => s.leakWon, '--error-solid') : [];
  const cols = series.map((s, i) => `<g><title>${esc(s.label)}: 처방 효과 ${won(s.effect)}${s.leakWon > 0 ? `, 이상으로 ${won(s.leakWon)} 더 나감` : ''}</title>${a[i]}${b[i] ?? ''}
    <text x="${2 + step * i + step / 2}" y="${top + 13}" text-anchor="middle">${esc(s.short)}</text></g>`).join('');
  const cap = (y, fill, text) => `<rect x="2" y="${y - 8}" width="8" height="8" rx="2" style="fill:var(${fill})"/><text x="14" y="${y}" style="fill:var(--text);font-weight:600">${text}</text>`;
  return `<div class="range"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="처방 후 달별로 처방이 줄인 금액${leaks ? '과 이상으로 더 나간 금액' : ''}">
    ${cap(10, '--success-solid', '처방으로 줄인 금액')}<line x1="2" x2="${W - 2}" y1="${top + 0.5}" y2="${top + 0.5}" style="stroke:var(--ruler)"/>
    ${leaks ? `${cap(92, '--error-solid', '이상으로 더 나간 금액 (처방과 별개)')}<line x1="2" x2="${W - 2}" y1="${low + 0.5}" y2="${low + 0.5}" style="stroke:var(--ruler)"/>` : ''}${cols}</svg>
    <p class="note">막대 위 숫자는 그 달 금액이에요(만 = 만 원, 천 = 천 원). ${heating ? '난방 처방은 난방을 많이 하는 겨울에 크게 줄이고, 난방을 안 하는 여름에는 줄일 것이 거의 없어요. ' : ''}${leaks ? '두 줄은 같은 눈금이라 막대 키가 같으면 금액이 같아요.' : ''}</p></div>`;
}

// prev = 지난달(고지서가 나온 달, prev.verify 있음), acc = accumulateVerify(처방 후 누적), rxItems = 따르는 처방 항목(rewind.items)
// series = 처방 후 달마다 [{ label, short, effect, leakWon }] (두 달 이상이면 달별 막대를 그린다)
// 경보가 난 계량은 고지서에 이상 사용이 섞여 처방 효과를 확인할 수 없다(src/scenario.js verifyMonth): 그 몫은 예상값으로 보이고,
// 이상으로 더 나간 금액은 처방 효과에 섞지 않고 따로 적는다. "확실히 줄었다"는 판정은 고지서로 확인한 몫(confirmed)만으로 한다
export function resultCardHtml(prev, acc, rxItems = [], series = []) {
  const v = prev.verify, many = acc.months > 1, leak = acc.leakWon !== 0, good = acc.effect >= 0, sure = acc.confirmed - acc.band > 0;
  const billWon = acc.baselineWon - acc.measured, cleanWon = acc.baselineWon - acc.effect; // 실제 고지서 / 이상이 없었다면 나왔을 요금
  const meters = Object.keys(METER).map((m) => {
    const [name, unit] = METER[m], r = acc.meters[m], d = r.baseline - r.actual;
    const how = rxItems.filter((i) => i.byMeter[m] >= 0.05).map((i) => esc(i.label)).join(' · ');
    const use = `<b>${name}</b><span>${fmt(r.baseline, 1)} → ${fmt(r.actual, 1)} ${unit}</span>`;
    if (r.leakWon !== 0 || r.estimatedWon !== 0) return `<li>${use}<strong>약 ${won(r.confirmedWon + r.estimatedWon)} 절감 (예상)</strong>
      <small>이상 사용이 섞여 고지서로는 확인하지 못했어요 · 이상으로 <b class="bad">${won(r.leakWon)}</b> 더 나갔어요(홈의 알림)${how ? ` · 실천한 처방: ${how}` : ''}</small></li>`;
    return `<li>${use}<strong>${r.savedWon >= 0 ? `${won(r.savedWon)} 절감` : `${won(-r.savedWon)} 더 나옴`}</strong>
      <small>${d >= 0 ? `${fmt(d, 1)} ${unit} 덜 썼어요${how ? ` · 실천한 처방: ${how}` : ''}` : `${fmt(-d, 1)} ${unit} 더 썼어요 · 처방 말고 다른 사용이 늘었어요`}</small></li>`;
  }).join('');
  const last = !many ? `처방할 때 예상은 ${won(v.predicted)}이었어요`
    : v.effect >= 0 ? `${esc(prev.label)}만 보면 ${won(v.effect)} 절감이에요 (±${won(v.band)})`
    : `${esc(prev.label)}만 보면 ${won(-v.effect)} 더 나왔어요${-v.effect <= v.band ? ' (오차 범위 안)' : ''}`;
  const pct = fmt((Math.abs(acc.effect) / acc.baselineWon) * 100, 1);
  return `<section class="card result ${sure ? '' : 'unsure'}" aria-labelledby="res-h">
    <h2 id="res-h">처방 효과 · ${many ? `처방 후 ${acc.months}개월 합계` : `${esc(prev.label)} 고지서`}</h2>
    <div class="big">${good ? `${won(acc.effect)} <span>절감</span>` : `${won(-acc.effect)} <span>더 나왔어요</span>`}</div>
    <div class="sub">안 따랐다면 <b>${won(acc.baselineWon)}</b> → ${leak ? '처방을 따라' : '실제'} <b>${won(cleanWon)}</b> <span class="nb">· <b>${pct}% ${good ? '적게' : '많이'}</b> 나왔어요</span></div>
    ${leak ? `<div class="sub">여기에 이상 사용으로 <b class="bad">${won(acc.leakWon)}</b>이 더 나가 실제 고지서는 <b>${won(billWon)}</b>이었어요. 이 돈은 처방과 별개로 새는 돈이에요(홈의 알림).</div>` : ''}
    ${bar({ full: Math.max(acc.baselineWon, cleanWon), dark: Math.min(acc.baselineWon, cleanWon), fullLabel: good ? '안 따랐다면' : '실제 고지서', darkLabel: good ? (leak ? '이상이 없었다면' : '실제 고지서') : '안 따랐다면', tone: good ? '--success-solid' : '--error-solid', band: acc.band, bandAt: acc.baselineWon,
      legend: `짙은 막대 = ${good ? (leak ? '이상이 없었다면 나왔을 요금' : '실제 고지서') + ' · 초록 = 줄어든 금액' : '안 따랐다면 나왔을 요금 · 붉은 끝 = 더 나온 금액'} ${won(Math.abs(acc.effect))} · 아래 가는 선 = 계산의 보통 오차 ±${won(acc.band)}` })}
    ${series.length > 1 ? `<h3>달마다 얼마나 줄었나요</h3>${monthBars(series, rxItems.some((i) => /heat/i.test(i.kind ?? '')))}` : ''}
    <h3>${good ? '어디서 줄었나요' : '어디서 달라졌나요'}</h3>
    <ul class="where">${meters}</ul>
    <div class="banner ${sure ? 'ok' : 'warn'}">${sure
      ? (leak ? `고지서로 확인한 몫 ${won(acc.confirmed)}만으로도 보통 오차(±${won(acc.band)})를 넘어요. 확실히 줄었어요.` : `보통 오차(±${won(acc.band)})를 감안해도 확실히 줄었어요.`)
      : (leak ? `고지서로 확인한 몫은 ${won(acc.confirmed)}로 아직 보통 오차(±${won(acc.band)}) 안이에요. 나머지는 예상값이에요.` : `아직 보통 오차(±${won(acc.band)}) 안이라 확정하기 어려워요. 몇 달 더 모으면 분명해져요.`)}</div>
    <p class="note">${last}. "안 따랐다면"은 처방 전 생활을 ${many ? '그 달들' : '그 달'} 날씨에서 했다면 나왔을 사용량을 트윈이 계산한 값이에요.</p>
  </section>`;
}
