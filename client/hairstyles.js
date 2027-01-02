'use strict';
// The hairstyles a player can choose: 0 is the class's own hair, 1 to 5 are sculpted in scripts/figures3d/folk/hairdos.mjs (s1_m … s5_f, in this order). The server keeps the number (Look.hair_style).
// The faces are chosen the same way: 0 is the original face, 1 to 5 are in scripts/figures3d/folk/faces.mjs (Look.face_style).
// Only the 3D figures wear them: the old sprites have hair and face drawn in.
(() => {
  const COUNT = 5;
  const NAMES = {
    male: ['Class style', 'Mohawk', 'Topknot', "Lion's mane", 'Curls', 'War braids'],
    female: ['Class style', 'Twin tails', 'Double buns', 'Pixie crop', 'Braided crown', 'Side braid'],
  };
  const FACES = {
    male: ['Original face', 'Scarred veteran', 'Full beard', 'Freckled youth', 'Goatee', 'Walrus moustache'],
    female: ['Original face', 'Gentle', 'War paint', 'Freckles', 'Painted eyes', 'Seer'],
  };
  const KINDS = { hair: { key: 'hairStyle', names: NAMES }, face: { key: 'faceStyle', names: FACES } };
  const redraw = {}; addEventListener('models-change', () => { for (const k in redraw) redraw[k](); });      // Models: new or old, changed while a picker is open
  const valid = v => { v = Math.floor(+v); return v > 0 && v <= COUNT ? v : 0; };
  // A row of small pictures of the wearer's own head, one for each style (or face). `update(C, look)` draws them (C: the class's sprite class), `set(n)` marks the chosen one.
  function picker({ kind = 'hair', label, names = KINDS[kind].names, pick }) {
    const { key } = KINDS[kind];
    const root = document.createElement('div'), grid = document.createElement('div'), name = document.createElement('span');
    root.className = 'hair-picks ' + kind + '-picks'; grid.className = 'hair-grid'; name.className = 'hair-name';
    grid.setAttribute('role', 'group'); grid.setAttribute('aria-label', label); root.append(grid, name);
    let chosen = 0, gender = 'male', drawn = '', turn = 0;
    const buttons = Array.from({ length: COUNT + 1 }, (_, n) => {
      const b = document.createElement('button'), cv = document.createElement('canvas');
      b.type = 'button'; b.className = 'hair-pick'; b.dataset.k = key; b.dataset.v = String(n); cv.width = cv.height = 96; cv.setAttribute('aria-hidden', 'true');
      b.append(cv); if (pick) b.addEventListener('click', () => pick(n)); grid.append(b); return b;
    });
    function set(n) {
      chosen = valid(n); buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === chosen)));
      name.textContent = names[gender][chosen];
    }
    function update(C, look) {
      redraw[kind] = () => { drawn = ''; if (root.isConnected) update(C, look); };
      gender = look.gender === 'female' ? 'female' : 'male';
      buttons.forEach((b, i) => { b.title = names[gender][i]; b.setAttribute('aria-label', names[gender][i]); });
      set(chosen);
      const now = [look.class, gender, look.race, look.skin, look.hairColor, kind === 'hair' ? valid(look.faceStyle) : valid(look.hairStyle)].join('|');
      if (now === drawn) return;
      drawn = now; const mine = ++turn, body = { class: look.class, gender, race: look.race, skin: look.skin, hairColor: look.hairColor, hairStyle: valid(look.hairStyle), faceStyle: valid(look.faceStyle) }, wait = buttons.map((_, i) => i), until = performance.now() + 30000;
      // One head a frame, and again a little later for those whose model is still on its way.
      const step = () => {
        if (mine !== turn || performance.now() > until) return;
        if (!root.isConnected) { drawn = ''; return; }
        root.classList.toggle('plain', !window.Folk3D?.on);
        const i = wait.shift(), picture = window.Folk3D?.hairdo?.(C, { ...body, [key]: i }, 96, kind === 'face');
        if (picture) { const g = buttons[i].firstChild.getContext('2d'); g.clearRect(0, 0, 96, 96); g.drawImage(picture, 0, 0); } else wait.push(i);
        if (wait.length) picture ? requestAnimationFrame(step) : setTimeout(step, 60);
      };
      requestAnimationFrame(step);
    }
    set(0);
    return { root, set, update };
  }
  window.Hairstyles = Object.freeze({ COUNT, NAMES, FACES, valid, picker });
})();
