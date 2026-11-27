// 와트나우 랜딩 공용 계기판(B2C·B2B). 같은 코드·같은 입력이면 같은 숫자이고 분기는 문구뿐이다(JOURNEY.md P2·P3 계기판 구획).
// 계산은 dash-core.js가 기존 엔진으로 하고, 이 파일은 그리기만 한다. 히어로 영수증과 경우의 수 영수증도 같은 calc를 쓴다.
import { calc, tierOf, feeParts, AXIS, DEF } from './dash-core.js';

const params = await (await fetch('/data/params.json')).json();
const $ = (id) => document.getElementById(id);
const won = (n) => Math.round(n).toLocaleString('ko-KR');
const f1 = (n) => n.toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const STD = '한전 주택용 저압 누진제 기준(2023-05-16 시행), 기후환경·연료비조정요금·부가세·전력기금 제외';
const SL = [['month', 'mon', 1, 12], ['acHours', 'acH', 0, 12], ['acSetC', 'acT', 18, 28], ['dryerPerWeek', 'dry', 0, 14], ['heaterHours', 'htr', 0, 12], ['dishPerWeek', 'dish', 0, 14]];
const MORE = ['month', 'dryerPerWeek', 'heaterHours', 'dishPerWeek']; // "자세히 보기" 안에 두는 입력. 첫 화면은 에어컨 시간·온도 두 질문만
const SLV = { mon: (v) => `${v}월${v === 7 || v === 8 ? ' (하계)' : ''}`, acH: (v) => `하루 ${v}시간`, acT: (v) => `${v}℃`, dry: (v) => `주 ${v}회`, htr: (v) => `하루 ${v}시간`, dish: (v) => `주 ${v}회` };
const SLN = { acH: '에어컨 켜는 시간', acT: '에어컨 설정 온도', dry: '의류건조기 돌리는 횟수', htr: '전기히터 켜는 시간', dish: '식기세척기 돌리는 횟수' };
const NAMES = { ac: '에어컨', dryer: '의류건조기', heater: '전기히터', dish: '식기세척기', life: '조명·세탁기 등 기본 생활', fixed: '냉장고·대기전력' };
const tName = (n) => `${n}구간`, tRange = (lo, hi) => (hi === null ? `${lo} kWh 초과` : `${lo}–${hi} kWh`);

const C = {
  b2c: {
    h2: '우리 집 요금 계산해 보기', lead: '에어컨 쓰는 시간과 온도를 바꿔 보세요. 한 달 전기요금이 바로 다시 계산돼요.',
    q: { acH: '에어컨을 하루 몇 시간 켜나요?', acT: '몇 도로 맞추나요?' },
    month: '몇 월인가요', summerNote: '7·8월은 구간 경계가 300·450 kWh예요. 다른 달은 200·400 kWh예요.',
    hintAcT0: '켜는 시간이 0이면 설정 온도는 계산에 쓰이지 않아요.', moreSum: '자세히 보기 · 달과 다른 기기 바꾸기, 계산 근거',
    fixed: (hh) => `냉장고·대기전력은 늘 켜져 있어서 바꿀 수 없어요. 세탁기·조명 등 기본 생활은 ${hh.label} 기준으로 고정이에요.`,
    echo: '입력한 조건', theory: '입력한 조건으로 계산한 값이에요. 우리 집 계량기 값이 아니에요.',
    tierh: '누진 구간에서 지금 어디쯤인가요',
    stMain: (n, left) => (left === null ? `지금 단가가 가장 높은 ${n}구간이에요.` : `단가가 오르는 ${n + 1}구간까지 ${f1(left)} kWh 남았어요.`),
    stSub: (rate, nx, b0) => (nx ? `넘으면 1 kWh당 ${f1(rate)}원에서 ${f1(nx.wonPerKwh)}원으로, 기본요금은 ${won(b0)}원에서 ${won(nx.basicWon)}원으로 올라요.` : `1 kWh를 더 쓰면 ${f1(rate)}원이 더해져요.`),
    tierChg: (a, b) => `구간이 바뀌었어요: ${a}구간에서 ${b}구간`,
    over: `막대는 ${AXIS} kWh에서 멈췄어요. 숫자는 실제 계산값이에요.`,
    zero: (k, w) => `더한 기기가 없어요. 냉장고·대기전력과 기본 생활만으로 ${f1(k)} kWh, ${won(w)}원이에요.`,
    acColdZero: (m, t) => `${m}월은 평균 기온이 ${t}℃라서 에어컨을 켜도 냉방할 열이 거의 없어요. 에어컨은 0 kWh로 계산돼요.`,
    acColdSome: (m, t, s, n) => `${m}월은 평균 기온이 ${t}℃라서 난방하는 달이에요. 설정 온도 ${s}℃가 실내보다 낮아 에어컨이 ${f1(n)} kWh로 계산됐어요. 겨울에는 보통 냉방하지 않아요.`,
    barsh: '기기별로 몇 kWh를 썼나요', basisSum: '이 숫자는 어떻게 계산했나요?',
    heroH: '8월 요금 계산 예시', heroFee: '이번 달 전기요금', cmpH: '8월 한 달, 하나만 바꾸면', cmpBase: '바꾸기 전',
    cmpNote: '같은 달, 같은 기온으로 한 달을 다시 계산한 결과예요. 계기판에서 값을 직접 바꿔 볼 수 있어요.',
  },
  b2b: {
    h2: '귀사 입주민이 보게 될 화면', lead: '입주민은 이 화면에서 사용 조건을 바꿔 봅니다. 값을 바꾸면 한 달 전기요금이 바로 다시 계산됩니다.',
    q: {},
    month: '입주민이 고르는 달', summerNote: '7·8월은 구간 경계가 300·450 kWh입니다. 다른 달은 200·400 kWh입니다.',
    hintAcT0: '켜는 시간이 0이면 설정 온도는 계산에 쓰이지 않습니다.', moreSum: '자세히 보기 · 달과 다른 기기 조건, 계산 근거',
    fixed: (hh) => `냉장고·대기전력은 상시 부하라 고정입니다. 세탁기·조명 등 기본 생활은 ${hh.label} 기준 고정값입니다.`,
    echo: '입력 조건', theory: '입력한 조건으로 계산한 값입니다. 계량기로 잰 값이 아닙니다.',
    tierh: '누진 구간 위의 현재 위치',
    stMain: (n, left) => (left === null ? `현재 단가가 가장 높은 ${n}구간입니다.` : `단가가 오르는 ${n + 1}구간까지 ${f1(left)} kWh 남았습니다.`),
    stSub: (rate, nx, b0) => (nx ? `넘으면 1 kWh당 ${f1(rate)}원에서 ${f1(nx.wonPerKwh)}원으로, 기본요금은 ${won(b0)}원에서 ${won(nx.basicWon)}원으로 오릅니다.` : `1 kWh를 더 쓰면 ${f1(rate)}원이 더해집니다.`),
    tierChg: (a, b) => `구간이 바뀌었습니다: ${a}구간에서 ${b}구간`,
    over: `막대는 ${AXIS} kWh에서 멈춥니다. 숫자는 실제 계산값입니다.`,
    zero: (k, w) => `더한 기기가 없습니다. 냉장고·대기전력과 기본 생활만으로 ${f1(k)} kWh, ${won(w)}원입니다.`,
    acColdZero: (m, t) => `${m}월은 평균 기온이 ${t}℃라서 에어컨을 켜도 냉방할 열이 거의 없습니다. 에어컨은 0 kWh로 계산됩니다.`,
    acColdSome: (m, t, s, n) => `${m}월은 평균 기온이 ${t}℃라서 난방하는 달입니다. 설정 온도 ${s}℃가 실내보다 낮아 에어컨이 ${f1(n)} kWh로 계산되었습니다. 겨울에는 보통 냉방하지 않습니다.`,
    barsh: '기기별 사용량', basisSum: '계산 근거 보기',
    heroH: '입주민 화면의 8월 계산 예시', heroFee: '월 전기요금', cmpH: '8월 한 달, 값 하나만 바꾼 경우', cmpBase: '바꾸기 전',
    cmpNote: '같은 달, 같은 기온으로 한 달을 다시 계산한 결과입니다. 계기판에서 값을 직접 바꿔 볼 수 있습니다.',
  },
};

const echoOf = (s) => [`${s.month}월`, `에어컨 ${SLV.acH(s.acHours)} ${SLV.acT(s.acSetC)}`, `의류건조기 ${SLV.dry(s.dryerPerWeek)}`, `전기히터 ${SLV.htr(s.heaterHours)}`, `식기세척기 ${SLV.dish(s.dishPerWeek)}`].join(' · ');

const DASH = `<div class="wrap"><div class="cols">
 <div class="col-l">
  <header class="head"><h2 id="dh"></h2><p class="lead" id="dlead"></p></header>
  <div class="in">
   <div id="sliders"></div>
   <button type="button" class="reset" id="dReset">처음 값으로</button>
  </div>
 </div>
 <div class="col-r">
  <div class="out" id="dOut">
   <div class="nums">
    <div class="k"><span id="kWon"></span><span class="badge">이론 계산값</span></div>
    <div class="v"><span id="vWon">0</span><small>원</small></div>
   </div>
   <ul class="ifs" id="ifs"></ul>
   <div class="status" id="dStatus" data-t="1"><p class="main" id="stMain"></p></div>
   <p class="tierchg" id="tierchg" hidden></p>
   <div class="notice" id="notice" hidden><span class="ic" aria-hidden="true">i</span><p id="noticeTxt"></p></div>
   <p class="zero" id="zero" hidden></p>
   <p class="echo" id="echo"></p>
  </div>
  <div class="basis">
   <details class="fold"><summary id="moreSum"></summary>
    <div id="sliders2"></div>
    <figure class="tier" id="tierfig" role="img">
     <h3 id="tierh"></h3>
     <div class="tier-stage">
      <div class="rail" id="rail"><div class="needle"></div><div class="nlabel" id="nlabel"></div></div>
      <div class="plot" id="plot"></div><div class="ruler" id="dRuler"></div>
      <p class="unit">kWh (한 달)</p><div class="tnames" id="tnames"></div>
     </div>
    </figure>
    <p class="bsub" id="stSub"></p>
    <h3 id="barsh"></h3><ul class="blist" id="blist"></ul>
    <div class="total"><span>합계</span><span class="num" id="totVal"></span></div><p class="bsub" id="fixednote"></p>
    <h3 id="basisSum"></h3><table id="basisTbl"></table>
   </details>
   <p class="std">${STD}</p>
  </div>
 </div>
</div></div>
<div class="mini" id="dMini" data-t="1" aria-hidden="true"><span class="num" id="miniKwh"></span><span class="num won" id="miniWon"></span><span class="tt" id="miniTier"></span></div>
<div class="sr" role="status" aria-live="polite" aria-atomic="true" id="dLive"></div>`;

function ticks(t, withBd) {
  const bds = t.map((x) => x.upToKwh).filter((x) => x !== null);
  let h = '';
  for (let k = 0; k <= AXIS; k += 50) {
    const left = (k / AXIS) * 100, isBd = withBd && bds.includes(k);
    h += `<span class="tick${k % 100 === 0 ? ' lbl' : ''}${isBd ? ' bd' : ''}"${isBd ? ` data-t="${bds.indexOf(k) + 2}"` : ''} style="left:${left}%"></span>`;
    // 100 단위 숫자는 경계에 50 kWh 안으로 가까우면 생략(경계 숫자는 항상 표시)
    if (isBd || (k % 100 === 0 && !(withBd && bds.some((x) => x !== k && Math.abs(x - k) <= 50)))) h += `<span class="tl${k === 0 ? ' start' : k === AXIS ? ' end' : ''}${isBd ? ' bdl' : ''}" style="left:${left}%">${k}</span>`;
  }
  return h;
}

function mountDash(c) {
  const state = { ...DEF };
  let lastTier = null, timer;
  $('dash').innerHTML = DASH;
  const slider = ([key, id, lo, hi]) => `<div class="sl"><div class="row"><label for="s-${key}">${c.q[id] ?? (id === 'mon' ? c.month : SLN[id])}</label><output for="s-${key}" id="o-${key}"></output></div><input type="range" id="s-${key}" data-k="${key}" min="${lo}" max="${hi}" step="1" aria-describedby="h-${key}"><p class="hint" id="h-${key}"></p></div>`;
  $('sliders').innerHTML = SL.filter((x) => !MORE.includes(x[0])).map(slider).join('');
  $('sliders2').innerHTML = SL.filter((x) => MORE.includes(x[0])).map(slider).join('');
  for (const [id, k] of [['dh', 'h2'], ['dlead', 'lead'], ['moreSum', 'moreSum'], ['tierh', 'tierh'], ['barsh', 'barsh'], ['basisSum', 'basisSum'], ['echo', 'theory']]) $(id).textContent = c[k];

  function render() {
    const r = calc(params, state), t = r.tiers, nT = tierOf(r.kwh, t), over = r.kwh > AXIS;
    for (const [key, id] of SL) {
      const el = $('s-' + key), txt = SLV[id](state[key]);
      el.value = state[key]; el.style.setProperty('--pp', ((state[key] - el.min) / (el.max - el.min)) * 100 + '%');
      $('o-' + key).textContent = txt; el.setAttribute('aria-valuetext', txt);
      $('h-' + key).textContent = key === 'month' && t[0].upToKwh === 300 ? c.summerNote : key === 'acSetC' && state.acHours === 0 ? c.hintAcT0 : '';
    }
    $('fixednote').textContent = c.fixed(r.hh);
    $('kWon').textContent = `${state.month}월 전기요금`; $('vWon').textContent = won(r.won);
    // 한 걸음 바꾸면 얼마: 같은 엔진으로 값 하나만 바꿔 다시 계산(끝값에서는 반대 방향을 보여 준다)
    const alt = (k, dv) => Math.round(calc(params, { ...state, [k]: state[k] + dv }).won) - Math.round(r.won);
    const hD = state.acHours < 12 ? 1 : -1, tD = state.acSetC > 18 ? -1 : 1;
    $('ifs').innerHTML = [[hD > 0 ? '1시간 더 켜면' : '1시간 덜 켜면', alt('acHours', hD)], [tD < 0 ? '1℃ 낮추면' : '1℃ 올리면', alt('acSetC', tD)]]
      .map(([a, d]) => `<li><span>${a}</span><b class="num">${d > 0 ? '+' : d < 0 ? '−' : ''}${won(Math.abs(d))}원</b></li>`).join('');
    // 누진 구간 바: 길이 = kWh × (플롯 폭 ÷ 600)
    $('tierfig').setAttribute('aria-label', `누진 구간 막대. 현재 ${f1(r.kwh)} kWh, ${nT + 1}구간. ` + t.map((x, n) => `${tName(n + 1)} ${tRange(n ? t[n - 1].upToKwh : 0, x.upToKwh)}`).join(', '));
    let seg = '', names = '';
    t.forEach((x, n) => {
      const lo = n ? t[n - 1].upToKwh : 0, hi = x.upToKwh ?? AXIS, fr = Math.max(0, Math.min(1, (r.kwh - lo) / (hi - lo)));
      seg += `<div class="seg" data-t="${n + 1}" style="left:${(lo / AXIS) * 100}%;width:${((hi - lo) / AXIS) * 100}%"><i style="--f:${fr}"></i></div>`;
      names += `<div class="tn${n === nT ? ' cur' : ''}" data-t="${n + 1}" style="left:${(lo / AXIS) * 100}%"><b>${tName(n + 1)}</b></div>`;
    });
    $('plot').innerHTML = seg; $('tnames').innerHTML = names; $('dRuler').innerHTML = ticks(t, true);
    const p = Math.min(100, (r.kwh / AXIS) * 100), nl = $('nlabel');
    $('rail').style.setProperty('--p', p);
    nl.className = 'nlabel' + (p > 82 ? ' r' : p < 12 ? ' l' : '');
    nl.innerHTML = `<span class="num">${f1(r.kwh)}</span> kWh · ${tName(nT + 1)}${over ? ' ▸' : ''}`;
    const nx = t[nT + 1];
    $('dStatus').dataset.t = nT + 1;
    $('stMain').textContent = c.stMain(nT + 1, nx ? t[nT].upToKwh - r.kwh : null);
    $('stSub').textContent = c.stSub(t[nT].wonPerKwh, nx, t[nT].basicWon) + (over ? ' ' + c.over : '');
    // 넘는 순간: 한 줄 안내 + 즉시 낭독
    const chg = $('tierchg'), changed = lastTier !== null && lastTier !== nT;
    if (changed) { chg.hidden = false; chg.textContent = c.tierChg(lastTier + 1, nT + 1); chg.style.color = `var(--tier-${nT + 1})`; $('dLive').textContent = chg.textContent; }
    lastTier = nT;
    // 기기별(접힘): 행 순서 고정, 전 행이 구간 바와 같은 0~600 축. 고정 두 성분은 한 행으로 묶어 보여 준다
    $('totVal').textContent = f1(r.kwh) + ' kWh';
    $('blist').innerHTML = [...['ac', 'dryer', 'heater', 'dish'].map((k) => [NAMES[k], r.bars[k], '']), ['조명·냉장고 등 기본 생활', r.bars.life + r.bars.fixed, '<i>고정</i>']]
      .map(([nm, v, fx]) => `<li class="brow"><span class="nm">${nm}${fx}</span><span class="val">${f1(v)}<small>kWh</small></span><div class="btrack" aria-hidden="true"><i style="--f:${Math.min(1, v / AXIS)}"></i></div></li>`).join('');
    const allZero = !state.acHours && !state.dryerPerWeek && !state.heaterHours && !state.dishPerWeek;
    $('zero').hidden = !allZero; $('zero').textContent = allZero ? c.zero(r.kwh, r.won) : '';
    const cold = r.heatingMonth && state.acHours > 0;
    $('notice').hidden = !cold;
    if (cold) $('noticeTxt').textContent = r.bars.ac < 1 ? c.acColdZero(state.month, f1(r.mean)) : c.acColdSome(state.month, f1(r.mean), state.acSetC, r.bars.ac);
    // 계산 근거(영수증 행)
    const fee = feeParts(r.kwh, t), d = params.unit.design;
    $('basisTbl').innerHTML = [
      [`${c.echo}: ${echoOf(state)}`, ''],
      [`기준 세대: ${r.hh.label} ${d.areaM2}㎡, ${state.month}월 평년 기온 평균 ${f1(r.mean)}℃, ${r.days}일`, ''],
      [`에어컨: 하루 중 가장 더운 시각부터 ${state.acHours}시간, 열 모델(냉방 성능계수 ${d.acCop}, 냉방 용량 ${d.acMaxKw} kW)`, f1(r.bars.ac) + ' kWh'],
      [`의류건조기: ${f1(r.dryerKw)} kW × ${r.dryerH}시간 × ${f1(r.dryerRuns)}회`, f1(r.bars.dryer) + ' kWh'],
      [`전기히터: ${f1(r.heaterKw)} kW × ${state.heaterHours}시간 × ${r.days}일`, f1(r.bars.heater) + ' kWh'],
      [`식기세척기: ${params.appliance.dishKwh} kWh × ${f1((state.dishPerWeek / 7) * r.days)}회`, f1(r.bars.dish) + ' kWh'],
      [`조명·세탁기 등: ${r.hh.label} 기준`, f1(r.bars.life) + ' kWh'],
      [`냉장고·대기전력: ${params.twinAssume.baseKw} kW × 24시간 × ${r.days}일`, f1(r.bars.fixed) + ' kWh'],
      ['<b>합계</b>', `<b>${f1(r.kwh)} kWh</b>`],
      ...fee.rows.map((x) => [`${tName(x.tier)} ${f1(x.kwh)} kWh × ${f1(x.rate)}원`, won(x.won) + '원']),
      [`기본요금(${tName(nT + 1)})`, won(fee.basic) + '원'], ['<b>요금</b>', `<b>${won(fee.total)}원</b>`],
    ].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('');
    $('miniKwh').textContent = f1(r.kwh) + ' kWh'; $('miniWon').textContent = won(r.won) + '원'; $('miniTier').textContent = tName(nT + 1); $('dMini').dataset.t = nT + 1;
    // 낭독: 드래그 중 매 값을 읽지 않고 멈춘 뒤 700ms에 한 줄. 구간이 막 바뀌었으면 그 안내를 덮지 않는다
    clearTimeout(timer);
    if (!changed) timer = setTimeout(() => ($('dLive').textContent = `${state.month}월, ${f1(r.kwh)} kWh, ${won(r.won)}원, ${nT + 1}구간`), 700);
  }
  document.querySelectorAll('#dash input[type=range]').forEach((x) => x.addEventListener('input', () => { state[x.dataset.k] = +x.value; render(); }));
  $('dReset').addEventListener('click', () => { Object.assign(state, DEF); lastTier = null; $('tierchg').hidden = true; render(); }); // 처음 값으로: 지난 구간 전환 안내도 지운다
  render();
  // 390 하단 요약 띠: 큰 숫자가 화면 위로 지나갔을 때만.
  // IntersectionObserver는 블록을 건너뛰는 점프(앵커·스크롤 복원)에서 교차 상태가 안 바뀌어 알림이 없으므로 위치를 직접 본다
  const mini = () => $('dMini').classList.toggle('show', $('dOut').getBoundingClientRect().bottom < 0);
  addEventListener('scroll', mini, { passive: true });
  mini();
}

const row = (a, b, cls = '') => `<p class="rr${cls}"><span>${a}</span><b>${b}</b></p>`;
const head = (t) => `<p class="rh"><b>${t}</b><span class="badge">이론 계산값</span></p>`;

// 히어로 영수증: 계기판 기본값을 같은 엔진으로 계산한 결과
function heroReceipt(c) {
  const r = calc(params, DEF), nT = tierOf(r.kwh, r.tiers);
  $('heroRcpt').innerHTML = head(c.heroH) + `<p class="rn">${c.echo}: ${echoOf(DEF)}</p>`
    + Object.keys(NAMES).filter((k) => r.bars[k] > 0).map((k) => row(NAMES[k], f1(r.bars[k]) + ' kWh')).join('')
    + row(`합계 · ${tName(nT + 1)}`, f1(r.kwh) + ' kWh') + row(c.heroFee, won(r.won) + '원', ' em') + `<p class="rn">${c.theory}</p>`;
}

// 경우의 수: 같은 입력에서 값 하나만 바꿔 한 달을 다시 계산한다(올리는 경우와 내리는 경우를 함께)
function compareReceipt(c) {
  const base = calc(params, DEF), bT = tierOf(base.kwh, base.tiers);
  const rows = [['acSetC', 2], ['acSetC', -2], ['dryerPerWeek', -1]].map(([key, dv]) => {
    const id = SL.find((x) => x[0] === key)[1], r = calc(params, { ...DEF, [key]: DEF[key] + dv }), diff = Math.round(r.won) - Math.round(base.won), nT = tierOf(r.kwh, r.tiers);
    return row(`${SLN[id]} ${SLV[id](DEF[key])} → ${SLV[id](DEF[key] + dv)}${nT !== bT ? ` (${tName(bT + 1)} → ${tName(nT + 1)})` : ''}`, `${diff > 0 ? '+' : diff < 0 ? '−' : ''}${won(Math.abs(diff))}원`);
  });
  $('cmpRcpt').innerHTML = head(c.cmpH) + `<p class="rn">${c.echo}: ${echoOf(DEF)}</p>` + row(`${c.cmpBase} · ${f1(base.kwh)} kWh · ${tName(bT + 1)}`, won(base.won) + '원', ' em') + rows.join('') + `<p class="rn">${c.cmpNote}</p>`;
}

export function mount(v) {
  mountDash(C[v]); heroReceipt(C[v]); compareReceipt(C[v]);
}
