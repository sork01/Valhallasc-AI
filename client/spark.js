'use strict';
// PixelFlow spark animation shared by travellers and the travel masters' beacons.
(() => {
  const atlas = new Image(); atlas.src = 'assets/spark.png';
  function draw(g, actor, t, beacon = false) {
    const angle = beacon ? 0 : Math.atan2((actor.fx + actor.fy) * 22, (actor.fx - actor.fy) * 44);
    g.save(); g.translate(0, beacon ? -119 : -86 + Math.sin(t * 7) * 3);
    const glow = g.createRadialGradient(0, 0, 2, 0, 0, beacon ? 22 : 48);
    glow.addColorStop(0, '#fff4cbb0'); glow.addColorStop(.3, '#7cebe56b'); glow.addColorStop(1, '#68cfe000');
    g.fillStyle = glow; g.fillRect(-48, -48, 96, 96);
    g.rotate(angle); g.imageSmoothingEnabled = true;
    const scale = beacon ? .65 : 1.5, size = 64 * scale;
    if (atlas.complete && atlas.naturalWidth) { const f = t * 12, i = Math.floor(f) % 12, u = f - Math.floor(f), al = g.globalAlpha; for (const [k, a] of [[i, 1 - u * .5], [(i + 1) % 12, u * .5]]) { g.globalAlpha = al * a; g.drawImage(atlas, k * 64, 0, 64, 64, -size / 2, -size / 2, size, size); } g.globalAlpha = al; }      // one pose melts into the next
    if (!beacon && window.Craft) { const q = Craft.puff([255, 238, 190]), b = Craft.puff([120, 236, 228]); g.globalCompositeOperation = 'lighter'; for (let i = 0; i < 14; i++) { const u = (t * 1.6 + i / 14) % 1, x = -14 - u * 78, y = Math.sin(i * 2.4 + t * 5) * (3 + 10 * u), s = (1 - u) * 6 + 1.5; g.globalAlpha = (1 - u) * .6; g.drawImage(i % 2 ? q : b, x - s, y - s, s * 2, s * 2); } }
    g.restore();
  }
  window.Spark = { draw, atlas };
})();
