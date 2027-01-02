/* 즐겨찾기 권유: 모두 합쳐 5분쯤 놀면, 한 판이 끝났을 때 한 번 물어봄. '다음에'는 7일 뒤에 다시, 추가했거나 '그만 보기'면 다시 안 물어봄
   브라우저가 허락하면 바로 홈 화면에 추가하고, 아니면 기기에 맞는 방법을 알려 줌 */
window.Keep = (() => {
  'use strict';
  const KEY = 'olympic-keep', NEED = 5 * 60, AGAIN = 7 * 864e5, IDLE = 60e3, HOME = new URL('./', location.href).href, UA = navigator.userAgent;
  let mem = {}, opt = null, box = null, ask = null, touched = Date.now(), shownAt = 0;
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || mem; } catch { return mem; } }, save = d => { mem = d; try { localStorage.setItem(KEY, JSON.stringify(d)); } catch {} };
  const app = () => matchMedia('(display-mode:standalone)').matches || navigator.standalone === true, open = () => !!box?.open;
  const ios = /iPhone|iPad|iPod/.test(UA) || (/Macintosh/.test(UA) && navigator.maxTouchPoints > 1), kakao = /KAKAOTALK/i.test(UA), inapp = kakao || /NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(UA), phone = ios || /Android|Mobile/i.test(UA);
  const how = () => kakao ? '카카오톡 안에서는 저장할 수 없어요. 아래 버튼을 누르면 평소 쓰는 브라우저로 열려요. 거기서 즐겨찾기에 추가해 주세요.' : inapp ? '지금 앱 안에서는 저장할 수 없어요. 화면 구석의 <b>메뉴(⋯)</b>에서 <b>다른 브라우저로 열기</b>를 누른 다음 추가해 주세요.' : ios ? '<b>공유 버튼</b>(네모에서 위로 나가는 화살표)을 누르고 <b>홈 화면에 추가</b>를 골라 주세요.' : phone ? '브라우저 <b>메뉴(⋮)</b>를 열고 <b>홈 화면에 추가</b>나 <b>별표(☆)</b>를 눌러 주세요.' : `키보드에서 <b>${/Mac/.test(UA) ? '⌘ + D' : 'Ctrl + D'}</b>를 누르면 바로 저장돼요.`;
  addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; }); addEventListener('appinstalled', () => save({ ...load(), done: 1 }));
  for (const e of ['pointerdown', 'pointermove', 'keydown']) addEventListener(e, () => { touched = Date.now(); }, { capture: true, passive: true });
  for (const e of ['keydown', 'keyup']) addEventListener(e, v => { if (!open() || v.ctrlKey || v.metaKey) return; v.stopImmediatePropagation(); if (/^(Space|Arrow)/.test(v.code) && v.target.tagName !== 'BUTTON') v.preventDefault(); }, true);  // 창이 떠 있는 동안에는 게임이 키를 받지 않음
  function build() {
    const s = document.createElement('style'); s.textContent = '#keep{width:min(430px,calc(100vw - 28px));max-height:calc(100dvh - 20px);overflow:auto;border:0;border-radius:20px;padding:26px 22px 18px;background:#14203a;color:#f5f7fb;text-align:center;word-break:keep-all;font:17px/1.55 "Pretendard","Apple SD Gothic Neo","Malgun Gothic","Noto Sans KR",system-ui,sans-serif}#keep::backdrop{background:#060b16d9}#keep h2{margin:0 0 8px;font-size:25px;font-weight:900;line-height:1.3;letter-spacing:-.03em}#keep p{margin:0;color:#dbe4f3}#keep p b{color:#ffe23d}#keep div{display:flex;gap:10px;margin-top:20px}#keep button{flex:1;min-height:56px;padding:0 10px;border:0;border-radius:14px;background:#2b3c60;color:#fff;font:800 18px/1.2 inherit;font-family:inherit;cursor:pointer;touch-action:manipulation}#keep .main{background:#ffe23d;color:#1a1600}#keep .no{flex:none;display:block;margin:8px auto 0;min-height:44px;background:none;color:#aab6cb;font-size:15px;font-weight:500}#keep button:focus-visible{outline:3px solid #fff;outline-offset:3px}#keep.turn{rotate:90deg;width:min(430px,calc(100dvh - 28px));max-height:calc(100vw - 16px)}@media (max-height:420px){#keep{padding:14px 20px 8px}#keep h2{font-size:21px}#keep div{margin-top:10px}#keep button{min-height:46px}#keep .no{margin-top:2px}}';
    document.head.append(s); box = document.createElement('dialog'); box.id = 'keep'; box.setAttribute('aria-labelledby', 'keeptitle'); document.body.append(box);
    box.addEventListener('cancel', e => { e.preventDefault(); if (Date.now() - shownAt > 600) later(); });
    box.addEventListener('click', async e => {  // 게임하던 손으로 잘못 누르지 않게 잠깐 기다림
      const k = e.target.closest('button')?.dataset.keep; if (!k || Date.now() - shownAt < 600) return;
      if (k === 'later') return later(); if (k === 'no' || k === 'ok') { save({ ...load(), done: 1 }); return box.close(); }
      if (kakao) { save({ ...load(), until: Date.now() + AGAIN }); box.close(); location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(HOME); return; }
      if (ask) { const q = ask; ask = null; try { await q.prompt(); const r = await q.userChoice; r.outcome === 'accepted' ? save({ ...load(), done: 1 }) : save({ ...load(), until: Date.now() + AGAIN }); box.close(); return; } catch {} }
      shownAt = Date.now(); box.innerHTML = `<h2 id="keeptitle">이렇게 추가해요</h2><p>${how()}</p><div><button data-keep="later">다음에</button><button class="main" data-keep="ok">추가했어요</button></div>`; box.focus();
    });
  }
  function later() { save({ ...load(), until: Date.now() + AGAIN }); box.close(); }
  function show() {
    if (!box) build(); if (box.open) return; shownAt = Date.now(); opt?.pause?.();
    box.innerHTML = `<h2 id="keeptitle">재미있으셨나요?<br>즐겨찾기에 추가하실까요?</h2><p>다음에 <b>추억 오락관</b>을 바로 열 수 있어요.</p><div><button data-keep="later">다음에</button><button class="main" data-keep="yes">${kakao ? '브라우저로 열기' : '추가하기'}</button></div><button class="no" data-keep="no">그만 보기</button>`;
    box.classList.toggle('turn', document.body.classList.contains('turn')); box.tabIndex = -1; box.showModal(); box.focus();
  }
  function tick() {
    if (!opt || document.hidden || open() || app()) return; const d = load(); if (d.done || Date.now() < (d.until || 0)) return;
    if (opt.playing() && Date.now() - touched < IDLE) save({ ...d, used: (d.used || 0) + 1 }); if ((d.used || 0) >= NEED && opt.quiet()) show();
  }
  return { start(o) { opt = o; setInterval(tick, 1000); }, show, open };
})();
