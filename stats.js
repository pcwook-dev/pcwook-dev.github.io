/* 방문 통계: GoatCounter(pcwook-game)에 익명으로 방문수만 보냄. 결과는 주인만 로그인해서 봄
   첫 화면은 '/', 야구는 '/baseball3d', 나머지 게임은 '/game/이름' 으로 셈. 통계가 막혀도 게임은 그대로 됨 */
window.Visit = (() => {
  'use strict';
  const wait = []; let last = '';
  const send = v => { try { window.goatcounter.count(v); } catch {} };
  window.goatcounter = { no_onload: true };
  const s = document.createElement('script'); s.async = true; s.src = 'https://gc.zgo.at/count.js'; s.dataset.goatcounter = 'https://pcwook-game.goatcounter.com/count';
  s.onload = () => { wait.splice(0).forEach(send); }; s.onerror = () => { wait.length = 0; }; document.head.append(s);
  return (path, title) => { if (path === last) return; last = path; const v = { path, title }; window.goatcounter.count ? send(v) : wait.push(v); };
})();
