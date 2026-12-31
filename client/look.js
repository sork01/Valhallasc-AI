'use strict';
// What you see, as two choices in Settings > Video, kept in this browser. Every mix works.
//   World  : the new one, or the original game's (classic.html, whose untouched painters lie in classic/). Changing it loads the other page and goes straight back into the
//            world with the same character. Both pages load this file first.
//   Models : solid figures for people and creatures (figures3d.js), or the original sprites. Changes on the spot. Nobody chose yet: solid wherever a graphics chip can draw
//            them (null here); otherwise the new world paints over the sprites (figures.js).
(() => {
  const WORLD = 'valhalla.world', MODELS = 'valhalla.models', BACK = 'valhalla.world.back', classic = document.documentElement.dataset.world === 'old', $ = id => document.getElementById(id), tr = s => (window.Locale?.translate || (t => t))(s);
  const read = (s, k) => { try { return s.getItem(k); } catch { return null; } }, write = (s, k, v) => { try { v === null ? s.removeItem(k) : s.setItem(k, v); return true; } catch { return false; } };
  const go = old => location.replace((old ? 'classic.html' : './') + location.search + location.hash), want = read(localStorage, WORLD) === 'old'; let leaving = false;
  if (want !== classic) { leaving = true; go(want); }
  const kept = read(localStorage, MODELS); let models = kept === 'new' ? true : kept === 'old' ? false : null;
  function setWorld(old) {
    if (leaving || old === classic) return; if (!write(localStorage, WORLD, old ? 'old' : 'new')) return;      // nowhere to keep the choice: the other page would only send us back
    const O = window.Online; leaving = true; if (O?.connected && O.currentKey) write(sessionStorage, BACK, JSON.stringify({ mode: O.mode, key: O.currentKey, at: Date.now() })); go(old);
  }
  function setModels(v) { models = !!v; write(localStorage, MODELS, v ? 'new' : 'old'); const s = $('set-models'); if (s) s.value = v ? 'new' : 'old'; dispatchEvent(new Event('models-change')); }
  window.Look = { classic, setWorld, setModels, get models() { return models; } };
  // the two rows in Settings > Video
  function rows() {
    const at = $('set-low-graphics')?.closest('label'); if (!at || $('set-world')) return;
    for (const [id, title, names, old, set] of [['set-world', 'World', ['New world', 'Old world'], classic, setWorld], ['set-models', 'Models', ['New models', 'Old models'], models === false, v => setModels(!v)]]) {
      const l = document.createElement('label'), t = document.createElement('span'), s = document.createElement('select'); l.className = 'setting-row'; l.htmlFor = s.id = id; t.textContent = tr(title);
      ['new', 'old'].forEach((v, i) => { const o = document.createElement('option'); o.value = v; o.textContent = tr(names[i]); s.append(o); }); s.value = old ? 'old' : 'new'; s.addEventListener('change', () => set(s.value === 'old')); l.append(t, s); at.before(l);
    }
  }
  // back into the world after a change: the same steps a player takes, behind a curtain
  const wait = (ok, ms) => new Promise((yes, no) => { const t0 = performance.now(), f = () => { let v; try { v = ok(); } catch { v = null; } if (v) yes(v); else if (performance.now() - t0 > ms) no(Error('too long')); else setTimeout(f, 60); }; f(); });
  async function enter(b) {
    const c = document.createElement('div'); c.id = 'look-curtain'; c.setAttribute('role', 'status'); c.style.cssText = 'position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;background:#0a1230;color:#ffe7a7;font:600 20px/1.4 Jua,system-ui,sans-serif;text-align:center;transition:opacity .5s'; c.textContent = tr('Changing the world…'); document.body.append(c);
    try {
      const O = await wait(() => window.Online && window.Account && window.Online, 20000); (await wait(() => $('start'), 5000)).click(); await wait(() => $('scene-login') && !$('scene-login').hidden && $('scene-login').getClientRects().length, 8000);
      if (b.mode === 'account') { const r = await O.resume(); if (!r?.ok) throw Error('signed out'); $('login-continue').click(); } else { const ask = window.confirm; window.confirm = () => true; try { $('login-guest').click(); } finally { window.confirm = ask; } }
      const n = O.characters.findIndex(q => q.key === b.key); if (n < 0) throw Error('no such character'); (await wait(() => document.querySelectorAll('#chars-list .char-play')[n], 8000)).click(); await wait(() => O.connected, 60000);
    } catch (e) { console.warn('look: ' + e.message); }      // then the player simply stands at the sign-in screen
    c.style.opacity = 0; setTimeout(() => c.remove(), 600);
  }
  addEventListener('DOMContentLoaded', () => { if (leaving) return; rows(); let b = null; try { b = JSON.parse(read(sessionStorage, BACK)); } catch { /* none */ } write(sessionStorage, BACK, null); if (b && b.key && Date.now() - b.at < 120000) enter(b); });
})();
