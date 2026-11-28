// 입주민 데모의 이야기 순서와 화면 옆 설명. "다음"만 누르면 입주 첫날부터 시간이 흐른다.
// 앞 세 개는 처음 설정(ONBOARDING), 그 뒤는 같은 세대의 같은 24개월 위에서 시점만 옮겨 가는 장면이다.
export const ONBOARDING = ['where', 'who', 'ready'];

// 이야기가 쓰는 한 줄기 시나리오: 2025년 1월 처방을 2월부터 따르고(prescribeMonth), 2025년 4월부터 대기전력이 늘어난다(anomaly).
// 이상은 시작 달 전에는 아무것도 바꾸지 않으므로 앞 장면들은 정상 세대와 같다. 달 번호는 시나리오 월(0 = 2024년 1월)
// follows = 맞춤 처방 장면에서 이 세대가 따르는 처방(약한 것은 따르고, 2℃처럼 센 것은 못 따르는 성향). 데모용 가상 기록이며 화면에서 달마다 바꿔 볼 수 있다
export const STORY = { anomaly: 'standby', anomalyStart: 15, prescribeMonth: 12, follows: ['heat-1', 'night-1', 'cool+1', 'light-1'] };

// at = 그 장면의 앱 상태 { month(이번 달), day(오늘), tab, rx(처방을 따르는 중인가) }. when = 지나간 시간, act = 휴대폰에서 직접 눌러 볼 것
export const STEPS = [
  { id: 'where', label: '사는 집 고르기', when: '입주 첫날', title: '단지와 호실만 고르면 됩니다',
    body: '입주민이 앱을 처음 열면 사는 곳부터 고릅니다. 호실을 고르면 설계 모델(IFC)에서 그 집의 면적, 창, 외벽을 읽어 오므로 집을 재거나 치수를 입력할 필요가 없습니다. 같은 평면이라도 층과 위치(끝 세대, 최상층)에 따라 열이 빠져나가는 정도가 달라집니다.' },
  { id: 'who', label: '비서와 첫 대화', when: '입주 첫날', title: '비서가 묻고, 답 버튼으로 답합니다', act: '휴대폰에서 답 버튼을 눌러 대화를 끝내 보세요.',
    body: '함께 사는 인원과 평일 낮에 집이 비는지를 비서가 하나씩 묻습니다. 답은 트윈의 생활 시간표 출발값으로 들어갑니다. 지금은 생활 유형 세 가지 중 가까운 것을 고르고 평일 낮 부재 정도만 답대로 바꿉니다. 마지막으로 월패드 기록과 고지서를 계산에 써도 되는지 동의를 받습니다. 동의하지 않으면 이 집의 요금을 계산하지 않습니다. 데모는 준비된 질문과 답 버튼으로 진행합니다.' },
  { id: 'ready', label: '트윈 준비', when: '입주 첫날', title: '우리 집 계산 모델이 만들어집니다',
    body: '고른 집의 제원과 대화에서 답한 생활로 이 집만의 계산 모델(트윈)을 만듭니다. 이후 화면의 사용량과 요금은 모두 이 집 기준 계산값입니다. 데모는 합성 데이터와 모의 고지서를 씁니다.' },
  { id: 'live', label: '한 달 살아 보기', when: '입주 보름째', title: '쓰는 만큼 요금이 쌓이는 것을 봅니다', act: '위쪽 "우리 집 3D"에서 기기를 직접 켜고 꺼 볼 수 있어요.',
    body: '난방을 켜고 불을 켤 때마다 트윈이 사용량을 계산해 요금으로 쌓습니다. 고지서를 기다리지 않고도 오늘까지 얼마를 썼는지, 이 페이스면 월말에 얼마가 나올지 봅니다. 전기 누진 구간이 바뀔 것 같으면 며칠쯤 넘는지와 하루에 얼마까지 쓰면 피할 수 있는지 알려 줍니다.',
    at: { month: 0, day: 15, tab: 'home' } },
  { id: 'bill', label: '첫 고지서가 오면', when: '다음 달 초', title: '고지서와 계산값을 맞춰 봅니다',
    body: '첫 고지서가 나오면 트윈이 계산한 사용량과 계량별로 맞춰 봅니다. 처음 몇 달은 차이가 나도 알림을 보내지 않고, 그 차이로 계산을 우리 집에 맞게 고칩니다. 설계 모델로 시작했지만 실제 집은 시공과 생활에 따라 조금씩 다르기 때문입니다.',
    at: { month: 1, day: 3, tab: 'home' } },
  { id: 'year', label: '1년 뒤', when: '1년 뒤', title: '고지서가 쌓일수록 우리 집에 맞춰집니다',
    body: '열두 달 넘게 고지서와 맞춰 보면서 트윈의 계산이 이 집에 맞춰졌습니다. 이제는 고지서가 계산 범위 안에 들어오는지를 매달 확인하고, 벗어나면 이유를 찾습니다. 지난달 고지서가 범위 안이면 아래처럼 한 줄로 알려 줍니다.',
    // 월초(7일까지)라 홈 화면 맨 위가 지난달 고지서 대조다: 설명이 말하는 "한 줄"이 스크롤 없이 보인다
    at: { month: 13, day: 5, tab: 'home' } },
  { id: 'rx', label: '처방 받기', when: '같은 날', title: '지난달을 다시 산다면', act: '휴대폰에서 "이번 달부터 해볼게요"를 눌러 보세요. 누른 뒤 "처방 그만두기"를 누르면, 다음 장면에서 따랐다면 줄었을 금액을 대신 보여 줍니다.',
    body: '지난달 실제 생활을 그대로 다시 계산해, 쾌적 범위 안에서 줄일 수 있었던 습관과 금액을 고릅니다. 일반적인 절약 요령이 아니라 이 집의 지난달 기록과 날씨로 계산한 금액입니다. 따르기로 하면 이번 달부터 그렇게 생활한 것으로 보고, 다음 고지서에서 정말 줄었는지 확인합니다.',
    at: { month: 13, day: 5, tab: 'rx' } },
  { id: 'verify', label: '한 달 뒤 확인', when: '한 달 뒤', title: '고지서로 효과를 확인합니다',
    body: '처방을 따른 달의 고지서가 나왔습니다. 처방을 안 따랐다면 이번 달 날씨에서 나왔을 사용량을 트윈이 계산하고, 실제 고지서와의 차이를 절감으로 봅니다. 날씨가 달라진 영향은 빠집니다. 보통 오차를 감안해도 0원을 넘을 때만 확실히 줄었다고 말합니다.',
    // 처방 받기 장면에서 "처방 그만두기"를 눌렀다면 이 장면은 확인 대신 "따랐다면"을 보여 준다
    declined: { title: '따랐다면 줄었을 금액을 봅니다',
      body: '처방을 따르지 않은 달의 고지서가 나왔습니다. 실제로 줄지는 않았으므로 절감을 확인하는 대신, 그 달의 실제 생활을 처방대로 다시 계산해 얼마나 줄일 수 있었는지를 보여 줍니다. 고지서로 확인한 값이 아니라 트윈이 계산한 예상값이라고 화면에 밝힙니다. 같은 화면에서 이번 달부터 따르기로 다시 정할 수 있습니다.' },
    at: { month: 14, day: 5, tab: 'fx', rx: true } },
  { id: 'alert', label: '이상 알림', when: '몇 달 뒤', title: '설명되지 않는 사용을 알려 줍니다', act: '휴대폰에서 알림 아래의 접수 버튼을 눌러 보세요.',
    body: '어느 달 고지서의 전기가 생활 기록으로 설명되는 양보다 많이 나왔습니다. 날씨나 생활이 바뀌어 늘어난 것은 트윈이 이미 계산에 넣었으므로, 남는 차이는 꺼 둔 줄 알았던 기기나 대기전력 같은 다른 원인입니다. 얼마나 더 나갔는지를 금액으로 알려 줍니다.',
    at: { month: 16, day: 5, tab: 'home', rx: true } },
  { id: 'ask', label: '비서에게 묻기', when: '같은 날', title: '궁금한 것을 물어봅니다', act: '추천 질문을 눌러 보고, "근거 숫자 보기"를 펼쳐 보세요.',
    body: '요금이 왜 올랐는지, 무엇부터 하면 아낄 수 있는지 물으면 트윈이 계산한 숫자로 답하고 근거 숫자를 펼쳐 볼 수 있습니다. 비서는 숫자를 지어내지 않고 계산 결과만 말합니다. AI가 연결되어 있으면 AI가 도구를 불러 답을 쓰고, 연결되지 않았으면 준비된 응답으로 답합니다. 어느 쪽이든 숫자는 같은 계산에서 나옵니다.',
    at: { month: 16, day: 5, tab: 'ask', rx: true } },
  { id: 'learn', label: '맞춤 처방', when: '그해 12월', title: '따라 한 기록을 학습해 먼저 권합니다', act: '휴대폰의 달별 기록에서 한 달을 눌러 따라 함과 안 함을 바꿔 보세요. 그 뒤에 권하는 처방이 달라집니다.',
    body: '첫 처방 뒤로 매달 한 가지씩 처방을 받았다고 해 봅니다. 따라 했는지는 월패드 동작 기록으로 알 수 있습니다. 이 집은 난방을 2℃ 낮추라는 처방은 번번이 따르지 못했고, 1℃ 낮추라는 처방은 따랐습니다. 그래서 줄어드는 금액은 2℃ 쪽이 크지만 이제는 1℃ 쪽을 먼저 권합니다. 따르지 못할 처방은 절감이 0원이기 때문입니다. 맞춤 처방의 절감 효과는 실제 가구 데이터로 아직 확인하지 않았습니다.',
    at: { month: 23, day: 5, tab: 'rx', rx: true } },
];

// 처음 설정 대화: 질문 순서. 답 선택지와 그 값은 params.onboarding(데이터)에서 온다
export const chatQuestions = (ob) => [
  { q: '안녕하세요, 와트나우 비서예요. 세 가지만 여쭤볼게요. 몇 분이 함께 사세요?', options: ob.persons.map((o) => o.label) },
  { q: '평일 낮에는 집이 비어 있나요?', options: ob.weekdayAway.map((o) => o.label) },
  { q: '마지막이에요. 요금을 미리 계산하려면 월패드의 기기 사용 기록과 매달 관리비 고지서의 사용량이 필요해요. 이 집 계산에만 쓸게요. 사용해도 될까요?', options: ['동의해요', '지금은 안 할래요'] }, // 첫 선택지가 동의(resident.js agreed)
];

// 저장해 둔 진행 상태(sessionStorage의 JSON)를 되읽는다: "우리 집 3D"에 다녀와도 보던 장면에서 이어 보게.
// 브라우저에 남아 있던 값이라 믿지 않는다. 깨졌거나 코드가 바뀌기 전의 값이면 null을 돌려주고, 화면은 처음부터 시작한다
// p = params(가구 유형·이상 시나리오·처음 설정 선택지), units = 고를 수 있는 호실 id, tabs = 앱 탭 id
export function restoreState(raw, p, units, tabs) {
  try {
    const s = JSON.parse(raw), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi, monthOrNull = (v) => v === null || int(v, 0, 23);
    const q = chatQuestions(p.onboarding);
    const ok = (ONBOARDING.includes(s.step) || (s.step === 'app' && STEPS.some((x) => x.id === s.scene && x.at)))
      && units.includes(s.unit) && Object.hasOwn(p.households, s.hh) && (s.scen === '' || Object.hasOwn(p.evaluation.anomalies, s.scen)) && int(s.start, 12, 23) && int(s.seed, 1, 1e9)
      && Array.isArray(s.answers) && s.answers.length <= q.length && s.answers.every((a, i) => int(a, 0, q[i].options.length - 1))
      && int(s.month, 0, 23) && int(s.day, 1, 31) && tabs.includes(s.tab) && monthOrNull(s.prescribeMonth) && monthOrNull(s.declineMonth)
      && typeof s.free === 'boolean' && [s.flips, s.as].every(Array.isArray) && s.flips.every((m) => int(m, 0, 23)) && s.as.every((k) => typeof k === 'string');
    return ok ? s : null;
  } catch {
    return null; // JSON이 아니거나 null·숫자처럼 모양이 다른 값
  }
}

// 대화의 답(선택지 번호 배열) → 트윈 입력. 원본 households는 바꾸지 않고, 고른 유형의 평일 낮 부재 확률만 덮어쓴 사본을 돌려준다
export function applyOnboarding(households, ob, [personsIdx, awayIdx]) {
  const who = ob.persons[personsIdx], away = ob.weekdayAway[awayIdx], id = who.household;
  return { householdId: id, households: { ...households, [id]: { ...households[id], label: `${who.label} 가구`, ...(away && { weekdayAwayProb: away.prob }) } } };
}
