/* 쉬어 가기 안내: 모든 게임에서 논 시간을 함께 세고, 한 판이 끝난 뒤에 한 번 알려 줌. 시간은 홈과 야구 경기 설정에서 바꿈 */
window.Rest = (() => {
  'use strict';
  const KEY = 'olympic-rest', CHOICES = [[0, '끄기'], [10, '10분'], [15, '15분'], [20, '20분'], [30, '30분']], GAP = 10 * 60e3, IDLE = 3 * 60e3; let mem = {}, opt = null, box = null, was = 0, touched = Date.now(), shownAt = 0;
  const load = () => { let d = mem; try { d = JSON.parse(localStorage.getItem(KEY)) || {}; } catch {} return { min: CHOICES.some(c => c[0] === d.min) ? d.min : 20, used: d.used > 0 ? d.used : 0, at: d.at > 0 ? d.at : 0 }; };
  const keep = d => { mem = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
  const due = () => { const d = load(); return !!d.min && d.used >= d.min * 60; }, open = () => !!box?.open;
  for (const e of ['pointerdown', 'pointermove', 'keydown']) addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
  for (const e of ['keydown', 'keyup']) addEventListener(e, v => { if (!open()) return; v.stopImmediatePropagation(); if (/^(Space|Arrow)/.test(v.code) && v.target.tagName !== 'BUTTON') v.preventDefault(); }, true);  // 안내가 떠 있는 동안에는 게임이 키를 받지 않음
  function build() {
    const s = document.createElement('style'); s.textContent = '#rest{width:min(430px,calc(100vw - 28px));max-height:calc(100dvh - 20px);overflow:auto;border:0;border-radius:20px;padding:26px 24px 22px;background:#14203a;color:#f5f7fb;text-align:center;word-break:keep-all;font:17px/1.55 "Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif}#rest::backdrop{background:#060b16d9}#rest h2{margin:0 0 8px;font-size:27px;font-weight:900;line-height:1.3;letter-spacing:-.03em}#rest p{margin:0;color:#dbe4f3}#rest small{display:block;margin-top:14px;font-size:14px;color:#aab6cb}#rest div{display:flex;gap:10px;margin-top:20px}#rest button{flex:1;min-height:58px;padding:0 10px;border:0;border-radius:14px;background:#2b3c60;color:#fff;font:800 18px/1.2 inherit;font-family:inherit;cursor:pointer;touch-action:manipulation}#rest .main{background:#ffe23d;color:#1a1600}#rest button:focus-visible{outline:3px solid #fff;outline-offset:3px}#rest.turn{rotate:90deg;width:min(430px,calc(100dvh - 28px));max-height:calc(100vw - 16px)}@media (max-height:420px){#rest{padding:16px 20px}#rest h2{font-size:22px}#rest div{margin-top:12px}#rest button{min-height:48px}#rest small{margin-top:8px}}';
    document.head.append(s); box = document.createElement('dialog'); box.id = 'rest'; box.setAttribute('aria-labelledby', 'resttitle'); document.body.append(box);
    box.addEventListener('cancel', e => { e.preventDefault(); if (Date.now() - shownAt > 600) box.close(); });
    box.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || Date.now() - shownAt < 600) return; if (b.dataset.rest === 'stop') { opt?.stop?.(); bye(); } else box.close(); });  // 게임하던 손으로 잘못 누르지 않게 잠깐 기다림
  }
  function show() {
    const d = load(); if (!box) build(); if (box.open) return; keep({ ...d, used: 0, at: Date.now() }); shownAt = Date.now(); opt?.pause?.();
    box.innerHTML = `<h2 id="resttitle">많이 놀았어요.<br>잠깐 쉬어 갈까요?</h2><p>${d.min}분 동안 즐겁게 놀았어요. 눈도 쉬고 기지개도 한번 켜 봐요.</p><div><button class="main" data-rest="stop">오늘은 여기까지</button><button data-rest="more">조금 더 하기</button></div><small>${opt?.where || '안내 시간은 홈에서 바꿀 수 있어요.'}</small>`; box.classList.toggle('turn', document.body.classList.contains('turn')); box.tabIndex = -1; box.showModal(); box.focus();
  }
  function bye() { shownAt = Date.now(); box.classList.remove('turn'); box.innerHTML = '<h2 id="resttitle">잘 놀았어요!</h2><p>푹 쉬고 다음에 또 만나요.</p><div><button class="main" data-rest="close">닫기</button></div>'; box.focus(); }
  function tick() {
    const now = Date.now(), dt = Math.min(2, (now - was) / 1000); was = now; if (!opt || document.hidden || open()) return; const d = load(); if (d.used && now - d.at > GAP) { keep({ ...d, used: 0 }); return; }  // 10분 넘게 쉬었으면 처음부터 다시 셈
    if (opt.playing() && now - touched < IDLE) keep({ ...d, used: d.used + dt, at: now }); if (due() && opt.quiet()) show();
  }
  addEventListener('popstate', () => { if (open() && box.querySelector('[data-rest=stop]')) box.close(); });
  return { CHOICES, min: () => load().min, set: m => keep({ ...load(), min: m, used: 0 }), due, open, show, block: () => due() && (show(), true), start(o) { opt = o; was = Date.now(); setInterval(tick, 1000); }, tick };
})();