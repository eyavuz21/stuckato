// Listen back (3 Dec 2026): every recording player in Stuckato (audio or video with controls) gets two tools
// underneath it, for pupils and teachers alike:
//   Speed: Normal, 3/4 or 1/2, at the same pitch, to hear a take closely.
//   Loop a bit: tap "Start here" and "End here" while it plays; that bit repeats until "Stop loop".
// Nothing is saved or sent: it only changes how this player plays on this device.
(function (root) {
  const SPEEDS = [1, 0.75, 0.5];
  const LABEL = { 1: 'Normal', 0.75: '¾ speed', 0.5: '½ speed' };
  const MIN_LOOP = 0.5; // seconds: anything shorter can't be heard as a bit

  // m:ss, or m:ss.t with tenths (for loop marks, which are often under a second apart)
  function fmt(t, tenths) { t = Math.max(0, +t || 0); if (tenths) t = Math.round(t * 10) / 10; const m = Math.floor(t / 60), s = t - m * 60; return m + ':' + (tenths ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0')); }
  // A loop from two marks, in either order, kept inside the recording; null if it's too short to use.
  function makeLoop(a, b, dur) {
    if (a == null || b == null || !isFinite(a) || !isFinite(b)) return null;
    let s = Math.max(0, Math.min(a, b)), e = Math.max(a, b);
    if (dur && isFinite(dur)) e = Math.min(e, dur);
    return e - s < MIN_LOOP ? null : { s, e };
  }
  // Where to jump to: back to the start once the end is reached (or the player has been moved before the start).
  function nextPos(t, loop) { return loop && (t >= loop.e || t < loop.s - 0.25) ? loop.s : null; }

  const api = { SPEEDS, fmt, makeLoop, nextPos, MIN_LOOP };
  if (typeof module !== 'undefined' && module.exports) { module.exports = api; return; }
  root.Listen = api;
  if (typeof document === 'undefined') return;

  const css = `.lb-bar{margin:6px 0 2px;display:flex;flex-direction:column;gap:6px}
.lb-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
.lb-l{font-size:13px;font-weight:700;color:var(--muted,#666);min-width:74px}
.lb-b{font:inherit;font-size:14px;font-weight:700;padding:6px 12px;border-radius:999px;border:1.5px solid var(--line,#ccc);background:var(--card,#fff);color:var(--ink,#111);cursor:pointer}
.lb-b.on{background:var(--ink,#111);color:var(--paper,#fff);border-color:var(--ink,#111)}
.lb-b:disabled{opacity:.45;cursor:default}
.lb-st{font-size:13px;color:var(--muted,#666);min-height:1em}
audio[hidden]+.lb-bar,video[hidden]+.lb-bar{display:none}`;
  const st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);

  function setRate(m, r) {
    m.defaultPlaybackRate = r; m.playbackRate = r; // default as well, so a new recording in the same player keeps it
    if ('preservesPitch' in m) m.preservesPitch = true; if ('webkitPreservesPitch' in m) m.webkitPreservesPitch = true;
  }

  function enhance(m) {
    if (m._lb || !m.hasAttribute('controls')) return; m._lb = true;
    const bar = document.createElement('div'); bar.className = 'lb-bar';
    bar.innerHTML = `<div class="lb-row"><span class="lb-l">Speed</span>${SPEEDS.map(r => `<button type="button" class="lb-b${r === 1 ? ' on' : ''}" data-r="${r}" aria-pressed="${r === 1}">${LABEL[r]}</button>`).join('')}</div>`
      + `<div class="lb-row"><span class="lb-l">Loop a bit</span><button type="button" class="lb-b" data-a>Start here</button><button type="button" class="lb-b" data-b disabled>End here</button><button type="button" class="lb-b" data-x hidden>Stop loop</button></div>`
      + `<div class="lb-st" aria-live="polite"></div>`;
    m.insertAdjacentElement('afterend', bar);
    const q = s => bar.querySelector(s), say = t => { q('.lb-st').textContent = t; };
    let mark = null, loop = null, raf = 0;

    bar.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
      const r = +b.dataset.r; setRate(m, r);
      bar.querySelectorAll('[data-r]').forEach(x => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
    });
    function watch() { cancelAnimationFrame(raf); if (!loop || m.paused) return; const p = nextPos(m.currentTime, loop); if (p != null) m.currentTime = p; raf = requestAnimationFrame(watch); }
    function clear(msg) { loop = null; mark = null; cancelAnimationFrame(raf); q('[data-b]').disabled = true; q('[data-x]').hidden = true; q('[data-a]').classList.remove('on'); say(msg || ''); }
    q('[data-a]').onclick = () => {
      loop = null; cancelAnimationFrame(raf); mark = m.currentTime; q('[data-a]').classList.add('on'); q('[data-b]').disabled = false; q('[data-x]').hidden = false;
      say(`Loop starts at ${fmt(mark, 1)}. Let it play, then tap End here.`);
      if (m.paused) m.play().catch(() => {});
    };
    q('[data-b]').onclick = () => {
      const l = makeLoop(mark, m.currentTime, m.duration);
      if (!l) { say('Let it play a little longer, then tap End here.'); return; }
      loop = l; q('[data-a]').classList.remove('on'); q('[data-b]').disabled = true;
      say(`Looping ${fmt(l.s, 1)} to ${fmt(l.e, 1)}. Tap Stop loop to carry on.`);
      m.currentTime = l.s; m.play().catch(() => {}); watch();
    };
    q('[data-x]').onclick = () => clear('');
    m.addEventListener('play', watch);
    m.addEventListener('ratechange', () => { if (m.playbackRate !== m.defaultPlaybackRate) m.playbackRate = m.defaultPlaybackRate; });
    m.addEventListener('emptied', () => clear('')); // a new recording in this player: start fresh, keep the speed
  }

  function scan(n) {
    if (!n || n.nodeType !== 1) return;
    if (n.matches('audio[controls],video[controls]')) enhance(n);
    n.querySelectorAll && n.querySelectorAll('audio[controls],video[controls]').forEach(enhance);
  }
  function start() {
    scan(document.body);
    new MutationObserver(ms => ms.forEach(mu => {
      if (mu.type === 'attributes') scan(mu.target); else mu.addedNodes.forEach(scan);
    })).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['controls'] });
  }
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})(typeof window !== 'undefined' ? window : globalThis);
