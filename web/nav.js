// 세 화면 공통 이동 메뉴. <nav class="appnav" data-page="resident|live|analysis"></nav> 에 그린다.
// 입주민 호실(?unit=)은 화면을 옮겨도 유지한다.
import { building, unitFromQuery } from '../src/building.js';

const PAGES = [
  { id: 'resident', label: '입주민 앱', href: '/web/resident.html' },
  { id: 'live', label: '우리 집 3D', href: '/web/live.html' },
  { id: 'analysis', label: '월간 대조', href: '/web/index.html', tag: '분석' },
];

const nav = document.querySelector('nav.appnav');
if (nav) {
  const unit = unitFromQuery(location.search);
  const q = new URLSearchParams(location.search).get('unit') ? `?unit=${unit.id}` : '';
  // data-nav: 화면이 자기 상태를 링크에 실을 때 찾는 이름(입주민 화면은 고른 호실·가구를 3D 링크에 붙인다, resident.js)
  const tab = (p) => {
    const resume = p.id === 'resident' && nav.dataset.page !== 'resident' ? '#resume' : '';
    return `<a class="tab" data-nav="${p.id}" href="${p.href}${q}${resume}"${p.id === nav.dataset.page ? ' aria-current="page"' : ''}>${p.label}${p.tag ? `<span class="ntag">${p.tag}</span>` : ''}</a>`;
  };
  nav.setAttribute('aria-label', '화면 이동');
  nav.dataset.surface = 'gauge'; // 랜딩 상단 바와 같은 계기 표면(tokens.css)
  nav.innerHTML = `<a class="brand" href="/web/entry.html" title="와트나우 처음 화면">와트나우</a>
    <a class="tab" href="/web/b2c.html">소개</a>${PAGES.slice(0, 2).map(tab).join('')}<span class="sep" aria-hidden="true"></span>${PAGES.slice(2).map(tab).join('')}
    <span class="unit"><b>${building.building.label.split(' ')[0]} ${unit.label}</b><span class="demo">합성 데이터 데모</span></span>`;
}
