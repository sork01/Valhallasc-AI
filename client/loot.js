'use strict';
// What lies on the ground after a fight: the thing itself. Coins for gold, the item's own picture (painted by figures.js) for gear, herbs, ore
// and fish, a satchel for bags, a drop of gel for gel, and a tied pouch for whatever has no picture.
(() => {
  const TAU = Math.PI * 2, sheets = new Map(), pics = new Map();
  const RIM = { uncommon: [74, 214, 109], rare: [100, 181, 255], epic: [180, 92, 255], legendary: [255, 154, 46], hierloom: [255, 210, 74], gm: [255, 210, 74] };
  const GEL = { slime_gel: '#7cc564', blue_gel: '#5c9ae8', pink_gel: '#e07cae', golden_gel: '#ecba48', royal_jelly: '#b574e0' };
  const sheet = name => { let i = sheets.get(name); if (!i) { i = new Image(); i.src = name; sheets.set(name, i); } return i.complete && i.naturalWidth ? i : null; };
  // Where an item's picture is: { url, x, y (its cell on a page of ten across), rows, tint }, or null when it has none. The pages in assets/icons are
  // painted by scripts/bake_icons.cjs from the pixel sheets and from the 3D gear; a sheet's cell n is on page n / 100.
  const ART = '66b307ffeb';
  const page = (name, art, c) => { const n = c[1] * art.cols + c[0], p = Math.floor(n / 100), k = n % 100; return { url: `assets/icons/${name}-${p}.webp?v=${ART}`, x: k % 10, y: Math.floor(k / 10), rows: Math.ceil(Math.min(100, art.cols * art.rows - p * 100) / 10) }; };
  const CLASSES = ['warrior', 'mage', 'priest', 'hunter', 'assassin'], SLOT = { headgear: 'head', armor: 'armor', gloves: 'gloves', shoulders: 'shoulders', weapon: 'weapon', pants: 'pants', necklace: 'necklace', accessory: 'accessory', cloak: 'cloak' }, shared = new Set(['pants', 'necklace', 'accessory', 'cloak']);
  // gear of a level, a cloak of a level or of a dungeon set, a smithing piece: painted from its own model; `over` is the part that takes the item's colour
  function made(item) {
    const G = window.GEAR_ICONS, s = G && item.rarity !== 'hierloom' && window.Folk3D?.ownArt && SLOT[item.kind]; if (!s) return null; const n = `${shared.has(s) ? 'any' : item.class}_${s}_${s === 'cloak' && Folk3D.setCloak(item.variant) || Folk3D.ownArt(s, item.variant, item.art || item.variant)}`, c = G.at[n]; if (!c) return null;
    const p = page('gear', G, c), h = G.hue[n], t = h === undefined ? null : item.tint; return t && (((t.hue - h) % 360 || t.saturate !== 1 || t.brightness !== 1)) ? { ...p, over: { ...page('geardye', G, c), tint: { hue: Math.round((t.hue - h + 720) % 360), saturate: t.saturate, brightness: t.brightness } } } : p;
  }
  function place(item) {
    const o = /^orange_(\d\d)$/.exec(item.id); if (o && +o[1] >= 1 && +o[1] <= 50) return page('orange', { cols: 10, rows: 25 }, [(o[1] - 1) % 10, Math.floor((o[1] - 1) / 10) + 5 * Math.max(0, CLASSES.indexOf(window.Field?.hero?.look?.class))]);      // as your own class wears it
    for (const [art, name] of [[window.ALCHEMY_ART, 'alchemy'], [window.BLACKSMITHING_ART, 'blacksmithing'], [window.FISHING_ICONS, 'fishing-icons']]) if (art?.at[item.id]) return page(name, art, art.at[item.id]);
    const own = made(item); if (own) return own; const small = window.SMALL_ICONS?.at[item.id]; if (small) return page('small', SMALL_ICONS, small);
    const at = item.rarity === 'hierloom' ? null : window.ITEM_ICONS?.at; if (!at) return null; let c = at[item.id];
    if (!c && item.art) { const base = WORLD_ITEMS.find(o => o.kind === item.kind && o.class === item.class && o.variant === item.art); c = base && at[base.id]; }      // a recoloured piece shows its base piece through the colour filter the worn art gets
    const ready = at[item.id] && /^regear/.test(item.art);      // a dungeon set's piece is painted in its own colours already: the item's filter belongs to the old pixel sheet
    return c ? { ...page('items', ITEM_ICONS, c), tint: ready ? undefined : item.tint } : null;
  }
  const cut = p => { if (!p) return null; const s = sheet(p.url); if (!s) return false; const w = s.naturalWidth / 10, h = s.naturalHeight / p.rows; return [s, p.x * w, p.y * h, w, h, p.tint, p.over && cut(p.over)]; };
  const icon = item => cut(place(item));
  // a cell of a craft sheet drawn straight into the world (an ore vein, a tuft of herbs), S wide with its foot at (x, y); false while it loads
  function stand(g, name, art, id, x, y, S) { const c = art?.at[id] && cut(page(name, art, art.at[id])); if (!c) return false; const q = g.imageSmoothingQuality; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(c[0], c[1], c[2], c[3], c[4], x - S / 2, y - S * .97, S, S); g.imageSmoothingQuality = q; return true; }
  const mix = (a, b, t) => { const p = c => c.slice(1).match(/../g).map(v => parseInt(v, 16)), A = p(a), B = p(b); return `rgb(${A.map((v, i) => Math.round(v + (B[i] - v) * t)).join()})`; };
  // A picture made once, three times its size: draw(g) works around (0,0), the point on the ground.
  function pic(key, w, h, draw) {
    let c = pics.get(key); if (!c) { c = document.createElement('canvas'); c.width = w * 3; c.height = h * 3; const g = c.getContext('2d'); g.scale(3, 3); g.translate(w / 2, h - 8); g.lineJoin = g.lineCap = 'round'; draw(g); c.w = w; c.h = h; pics.set(key, c); if (pics.size > 90) pics.delete(pics.keys().next().value); } return c;
  }
  const put = (g, c) => { g.imageSmoothingEnabled = true; g.drawImage(c, -c.w / 2, -c.h + 8, c.w, c.h); };
  function coin(g, x, y, r) {      // lying flat, with a thickness and a stamped rim
    g.fillStyle = '#6e4312'; g.beginPath(); g.ellipse(x, y + 2, r, r * .54, 0, 0, TAU); g.fill();
    let m = g.createLinearGradient(x - r, y - r * .5, x + r, y + r * .5); m.addColorStop(0, '#fff0a8'); m.addColorStop(.45, '#f0bb42'); m.addColorStop(1, '#a8691c'); g.fillStyle = m; g.beginPath(); g.ellipse(x, y, r, r * .54, 0, 0, TAU); g.fill();
    g.strokeStyle = 'rgba(92,52,10,.75)'; g.lineWidth = .7; g.beginPath(); g.ellipse(x, y, r, r * .54, 0, 0, TAU); g.stroke(); g.strokeStyle = 'rgba(255,246,200,.8)'; g.lineWidth = .6; g.beginPath(); g.ellipse(x + .2, y + .2, r * .72, r * .38, 0, Math.PI * .9, Math.PI * 1.75); g.stroke();
    g.fillStyle = 'rgba(140,84,20,.55)'; g.beginPath(); g.ellipse(x, y, r * .3, r * .17, 0, 0, TAU); g.fill();
  }
  function gold(value) {
    const n = value >= 500 ? 14 : value >= 100 ? 9 : value >= 20 ? 6 : value >= 5 ? 4 : 2;
    return pic('gold' + n, 44, 36, g => { const at = [[0, 0], [9, -2], [-8, -3], [2, -6], [-3, 4], [11, 4], [-12, 2], [5, -4, 3], [-4, -5, 3], [1, -1, 3], [7, 0, 3], [2, -5, 6], [-3, -3, 6], [2, -4, 9]].slice(0, n).sort((a, b) => (a[2] || 0) - (b[2] || 0) || a[1] - b[1]); for (const [x, y, z = 0] of at) coin(g, x, y - z, 5.4); });
  }
  function sack(g, colour, w, h) {
    const m = g.createLinearGradient(-w, -h, w, 0); m.addColorStop(0, mix(colour, '#ffffff', .34)); m.addColorStop(.45, colour); m.addColorStop(1, mix(colour, '#1a1020', .55)); g.fillStyle = m; g.strokeStyle = 'rgba(26,16,22,.85)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(-w * .34, -h); g.bezierCurveTo(-w * 1.05, -h * .62, -w * 1.15, 1, -w * .5, 2); g.quadraticCurveTo(0, 4, w * .5, 2); g.bezierCurveTo(w * 1.15, 1, w * 1.05, -h * .62, w * .34, -h); g.closePath(); g.fill(); g.stroke();
  }
  function pouch(colour) {
    return pic('pouch' + colour, 40, 40, g => {
      sack(g, '#8d6a47', 12, 17); g.strokeStyle = 'rgba(40,24,14,.45)'; g.lineWidth = .8; for (const x of [-5, 0, 5]) { g.beginPath(); g.moveTo(x * .5, -16); g.quadraticCurveTo(x * 1.2, -10, x * 1.25, -4); g.stroke(); }
      const m = g.createLinearGradient(-6, -24, 6, -16); m.addColorStop(0, '#c39c70'); m.addColorStop(1, '#6d4d31'); g.fillStyle = m; g.strokeStyle = 'rgba(26,16,22,.85)'; g.lineWidth = 1; g.beginPath(); g.moveTo(-3.6, -16.5); g.quadraticCurveTo(-7.5, -23, -5.5, -24); g.quadraticCurveTo(-2.5, -21.5, 0, -24.5); g.quadraticCurveTo(3, -21.5, 6, -23.6); g.quadraticCurveTo(7, -22, 3.6, -16.5); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(26,16,22,.8)'; g.lineWidth = 3.4; g.beginPath(); g.moveTo(-4.4, -16.6); g.quadraticCurveTo(0, -14.6, 4.4, -16.6); g.stroke(); g.strokeStyle = colour; g.lineWidth = 2; g.stroke(); g.lineWidth = 1.5; g.beginPath(); g.moveTo(3.4, -16); g.quadraticCurveTo(8, -13, 7, -8.5); g.stroke();
    });
  }
  function satchel(colour, slots) {
    return pic('bag' + colour + slots, 48, 44, g => {
      g.strokeStyle = 'rgba(26,16,22,.85)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-11, -15); g.bezierCurveTo(-10, -32, 10, -32, 11, -15); g.stroke(); g.strokeStyle = mix(colour, '#1a1020', .35); g.lineWidth = 2.4; g.stroke();
      sack(g, mixHex(colour, '#6d4d31', .35), 16, 18); let m = g.createLinearGradient(0, -20, 0, -4); m.addColorStop(0, mix(colour, '#ffffff', .30)); m.addColorStop(1, mix(colour, '#1a1020', .22)); g.fillStyle = m; g.strokeStyle = 'rgba(26,16,22,.8)'; g.lineWidth = 1.1;
      g.beginPath(); g.moveTo(-11, -19); g.quadraticCurveTo(0, -21.5, 11, -19); g.quadraticCurveTo(16, -12, 13.5, -8); g.quadraticCurveTo(0, -1.5, -13.5, -8); g.quadraticCurveTo(-16, -12, -11, -19); g.closePath(); g.fill(); g.stroke();
      g.setLineDash([1.8, 1.7]); g.strokeStyle = 'rgba(255,240,214,.6)'; g.lineWidth = .7; g.beginPath(); g.moveTo(-12, -9.4); g.quadraticCurveTo(0, -3.6, 12, -9.4); g.stroke(); g.setLineDash([]);
      m = g.createLinearGradient(-3, -9, 3, -2); m.addColorStop(0, '#fff0b4'); m.addColorStop(1, '#a8752a'); g.fillStyle = m; g.strokeStyle = 'rgba(40,24,10,.85)'; g.lineWidth = .8; g.beginPath(); g.roundRect(-3, -8, 6, 6, 1.4); g.fill(); g.stroke();
      if (slots) { g.font = 'bold 9px "Jua", sans-serif'; g.textAlign = 'center'; g.lineWidth = 2.4; g.strokeStyle = 'rgba(26,16,22,.9)'; g.fillStyle = '#fff7dd'; g.strokeText(slots, 0, -10.6); g.fillText(slots, 0, -10.6); }
    });
  }
  const mixHex = (a, b, t) => '#' + mix(a, b, t).match(/\d+/g).map(v => (+v).toString(16).padStart(2, '0')).join('');
  function gel(colour) {
    return pic('gel' + colour, 40, 34, g => {
      for (const [x, y, r] of [[0, 0, 11], [11.5, 2.5, 3.6], [-10.5, 3, 2.6]]) { const m = g.createRadialGradient(x - r * .3, y - r * .7, r * .1, x, y - r * .2, r * 1.15); m.addColorStop(0, mix(colour, '#ffffff', .62)); m.addColorStop(.5, colour); m.addColorStop(1, mix(colour, '#14202a', .45)); g.fillStyle = m; g.strokeStyle = mix(colour, '#0c1018', .68); g.lineWidth = 1; g.globalAlpha = .94;
        g.beginPath(); g.moveTo(-r + x, y); g.bezierCurveTo(x - r, y - r * 1.25, x - r * .3, y - r * 1.5, x + r * .1, y - r * 1.42); g.bezierCurveTo(x + r * .8, y - r * 1.3, x + r * 1.05, y - r * .5, x + r, y); g.bezierCurveTo(x + r * .8, y + r * .42, x - r * .8, y + r * .42, x - r, y); g.fill(); g.stroke(); }
      g.globalAlpha = 1; g.fillStyle = 'rgba(255,255,255,.85)'; g.beginPath(); g.ellipse(-3.6, -9.6, 2.9, 1.7, -.5, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,255,255,.4)'; g.beginPath(); g.ellipse(4.5, -2, 3.2, 1.2, .25, 0, TAU); g.fill();
    });
  }
  function flask(colour) {
    return pic('flask' + colour, 30, 40, g => {
      const body = () => { g.beginPath(); g.moveTo(-3.2, -20); g.lineTo(-3.2, -14.5); g.bezierCurveTo(-11.5, -11, -10.5, 2, 0, 2); g.bezierCurveTo(10.5, 2, 11.5, -11, 3.2, -14.5); g.lineTo(3.2, -20); g.closePath(); }; g.fillStyle = 'rgba(214,232,240,.42)'; body(); g.fill();
      g.save(); body(); g.clip(); const m = g.createRadialGradient(-3, -7, 1, 0, -4, 12); m.addColorStop(0, mix(colour, '#ffffff', .55)); m.addColorStop(.55, colour); m.addColorStop(1, mix(colour, '#100818', .5)); g.fillStyle = m; g.fillRect(-14, -10.5, 28, 14); g.fillStyle = mix(colour, '#ffffff', .45); g.beginPath(); g.ellipse(0, -10.5, 8, 1.7, 0, 0, TAU); g.fill(); g.restore();
      g.strokeStyle = 'rgba(22,20,34,.85)'; g.lineWidth = 1.1; body(); g.stroke(); g.fillStyle = 'rgba(255,255,255,.8)'; g.beginPath(); g.ellipse(-5, -7.4, 1.3, 3.2, .35, 0, TAU); g.fill();
      g.fillStyle = '#a97a4a'; g.strokeStyle = 'rgba(40,24,14,.85)'; g.lineWidth = 1; g.beginPath(); g.roundRect(-3, -24, 6, 5, 1.2); g.fill(); g.stroke(); g.fillStyle = '#d9d3c4'; g.beginPath(); g.roundRect(-4.2, -20.4, 8.4, 2.4, 1); g.fill(); g.stroke();
    });
  }
  function scroll(colour) {
    return pic('scroll' + colour, 40, 30, g => { g.rotate(-.24); const m = g.createLinearGradient(0, -12, 0, 1); m.addColorStop(0, '#f8ebc8'); m.addColorStop(.5, '#e6cf9c'); m.addColorStop(1, '#a5834f'); g.fillStyle = m; g.strokeStyle = 'rgba(58,36,18,.85)'; g.lineWidth = 1.1; g.beginPath(); g.roundRect(-14, -11, 28, 11, 4); g.fill(); g.stroke();
      for (const x of [-14, 14]) { g.fillStyle = '#cfae76'; g.beginPath(); g.ellipse(x, -5.5, 2.7, 5.5, 0, 0, TAU); g.fill(); g.stroke(); g.lineWidth = .7; g.beginPath(); g.ellipse(x, -5.5, 1.2, 2.8, 0, 0, TAU); g.stroke(); g.lineWidth = 1.1; }
      g.fillStyle = colour; g.strokeStyle = 'rgba(40,20,20,.8)'; g.fillRect(-2.2, -11.4, 4.4, 11.8); g.strokeRect(-2.2, -11.4, 4.4, 11.8); g.fillStyle = '#c23b34'; g.beginPath(); g.arc(0, -4.6, 3.4, 0, TAU); g.fill(); g.stroke(); g.fillStyle = 'rgba(255,220,200,.5)'; g.beginPath(); g.arc(-1, -5.6, 1.1, 0, TAU); g.fill(); });
  }
  const POTION = { health_potion: '#e0476b', mana_potion: '#4f86f0' };
  // (0,0) = the middle of its place on the ground; the picture itself hangs d.z above it while it still falls.
  function draw(g, d, item, bag, t) {
    const z = d.z || 0, rim = RIM[d.gear?.rarity || item?.rarity], seed = Number(d.id || 0) * .37;
    g.save(); const k = 1 / (1 + z * .03); g.globalAlpha = .42 * k; g.drawImage(Craft.puff([14, 10, 20]), -16 * k + 2, -6 * k + 1, 34 * k, 14 * k); g.globalAlpha = 1;
    if (rim) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = .30 + .06 * Math.sin(t * 2.6 + seed); g.drawImage(Craft.puff(rim), -25, -31 - z, 50, 46); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
    g.translate(0, -z);
    if (!item) { put(g, gold(d.value || 1)); if (!z) { const u = (t * .45 + seed) % 1; if (u < .16) { g.globalCompositeOperation = 'lighter'; g.globalAlpha = Math.sin(u / .16 * Math.PI) * .8; g.drawImage(Craft.puff([255, 244, 190]), -10, -13, 14, 14); } } g.restore(); return; }
    if (item.kind === 'bag') { put(g, satchel(bag, item.bagSlots)); g.restore(); return; }
    const jelly = GEL[item.id] || GEL[item.questMaterial] || GEL[item.family]; const at = jelly ? null : icon(item);
    if (jelly) put(g, gel(jelly));
    else if (at) { const [s, x, y, w, h, tint, over] = at, S = 34; g.rotate(Math.sin(seed * 9) * .16); if (tint) g.filter = `hue-rotate(${tint.hue}deg) saturate(${tint.saturate}) brightness(${tint.brightness})`; g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; g.drawImage(s, x, y, w, h, -S / 2, -S + 8, S, S); if (over) { const o = over[5]; g.filter = `hue-rotate(${o.hue}deg) saturate(${o.saturate}) brightness(${o.brightness})`; g.drawImage(...over.slice(0, 5), -S / 2, -S + 8, S, S); } g.filter = 'none'; }
    else if (at === null && /potion|elixir|flask/.test(item.kind + item.id)) put(g, flask(POTION[item.id] || (/mana/.test(item.id) ? '#4f86f0' : /health|heal/.test(item.id) ? '#e0476b' : '#58b77a')));
    else if (at === null && /recipe|scroll/.test(item.kind)) put(g, scroll(d.col?.length === 7 ? d.col : '#8d6cc4'));
    else if (at === null) put(g, pouch(d.col && d.col[0] === '#' && d.col.length === 7 ? d.col : '#c9b48c'));
    g.restore();
  }
  window.Loot = { draw, icon, place, stand };
})();
