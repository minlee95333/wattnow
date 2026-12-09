const byId = (id) => document.getElementById(id);
const snaps = ['closed', 'half', 'full'];

export function setupTwinSheet({ twin, toggle, hasScene }) {
  const sheet = byId('deviceSheet'), grip = byId('sheetGrip'), body = byId('sheetBody');
  const choice = byId('sheetDevice'), power = byId('sheetPower');
  let level = hasScene ? 0 : 1, drag = null, skipClick = false, picked = false;
  for (const d of twin.devices) choice.add(new Option(d.label, d.id));
  choice.value = 'ac';
  byId('sheetMeters').append(document.querySelector('#app .head'));
  byId('sheetLayers').append(byId('layer'));

  function settle(target) {
    level = Math.max(0, Math.min(2, target));
    sheet.dataset.snap = snaps[level];
    delete sheet.dataset.dragging;
    sheet.style.removeProperty('transform');
    byId('sheetClose').hidden = level === 0;
    byId('sheetExtra').hidden = level !== 2;
    body.inert = level === 0;
    body.scrollTop = 0;
    grip.setAttribute('aria-expanded', String(level > 0));
    byId('gripHint').textContent = level === 2 ? '아래로 내리기' : '';
    grip.setAttribute('aria-label', ['기기 조절 반 화면 열기', '기기 조절 전체 화면 열기', '기기 조절 반 화면으로 접기'][level]);
    if (level === 0 && sheet.contains(document.activeElement)) grip.focus({ preventScroll: true });
  }
  function refresh() {
    const id = choice.value, state = twin.state, on = state.on[id];
    const label = choice.selectedOptions[0].textContent;
    byId('gripLabel').textContent = picked ? `${label} · ${on ? '켜짐' : '꺼짐'}` : '기기 조절';
    power.textContent = on ? '켜짐' : '꺼짐';
    power.setAttribute('aria-checked', String(on));
    power.setAttribute('aria-label', label + ' 전원');
    const gas = id === 'cooktop' || id === 'heating';
    const draw = state.power[gas ? 'gas:' + id : id] ?? 0;
    const temp = state.setC[id];
    const load = gas ? `${draw.toFixed(2)} m³/h` : `${Math.round(draw * 1000)} W`;
    byId('deviceLoad').textContent = on && temp !== undefined && draw === 0 ? '온도 유지 대기 · ' + load : load;
    byId('setpointRow').hidden = temp === undefined;
    if (temp !== undefined) {
      byId('setpoint').textContent = temp + '℃';
      byId('tempDown').disabled = temp <= minTemp();
      byId('tempUp').disabled = temp >= 30;
    }
  }
  function select(id) {
    choice.value = id;
    picked = true;
    for (const b of document.querySelectorAll('.device-dot')) b.toggleAttribute('data-selected', b.dataset.device === id);
    refresh();
  }
  function minTemp() { return choice.value === 'ac' ? 18 : 16; }
  function adjust(delta) {
    const id = choice.value;
    twin.setTemp(id, Math.min(30, Math.max(minTemp(), twin.state.setC[id] + delta)));
    refresh();
  }
  choice.onchange = () => select(choice.value);
  power.onclick = () => { toggle(choice.value); select(choice.value); };
  byId('tempDown').onclick = () => adjust(-1);
  byId('tempUp').onclick = () => adjust(1);
  byId('sheetClose').onclick = () => settle(0);
  grip.onclick = () => { if (!skipClick) settle(level === 2 ? 1 : level + 1); skipClick = false; };
  grip.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return;
    skipClick = false;
    const stripHeight = parseFloat(getComputedStyle(sheet).getPropertyValue('--closed-strip'));
    drag = { id: e.pointerId, y: e.clientY, start: sheet.getBoundingClientRect().top - sheet.offsetParent.getBoundingClientRect().top, limit: sheet.clientHeight - stripHeight };
    grip.setPointerCapture(e.pointerId);
  };
  grip.onpointermove = (e) => {
    if (drag?.id !== e.pointerId) return;
    const dy = e.clientY - drag.y;
    if (Math.abs(dy) < 4 && !sheet.hasAttribute('data-dragging')) return;
    sheet.dataset.dragging = '';
    sheet.style.transform = `translateY(${Math.max(0, Math.min(drag.limit, drag.start + dy))}px)`;
  };
  function finish(e) {
    if (drag?.id !== e.pointerId) return;
    const dy = e.clientY - drag.y;
    skipClick = Math.abs(dy) > 5 || e.type !== 'pointerup';
    drag = null;
    const shift = e.type === 'pointerup' && Math.abs(dy) >= 22 ? -Math.sign(dy) : 0;
    settle(level + shift);
  }
  grip.onpointerup = grip.onpointercancel = grip.onlostpointercapture = finish;
  grip.onkeydown = (e) => {
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault(); settle(level + (e.key === 'ArrowUp' ? 1 : -1));
    }
    if (e.key === ' ' || e.key === 'Enter') skipClick = false;
  };
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && level) { e.preventDefault(); settle(level - 1); grip.focus(); }
  });
  settle(level);
  refresh();
  return { select, refresh };
}
