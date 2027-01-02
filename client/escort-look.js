// The six stranded people with an escort quest (Lotta, Ulf, Sif, Per, Eydis, Tamsin) are drawn with the very model they
// become when the journey starts: the class sprite the server gives their escort (`escort_character`, server/src/world/escort.rs).
// Before this, the NPC art vanished and a differently drawn player appeared in its place.
// The look is rebuilt from the person's own `escort` definition; tests/escort-look.cjs pins it to the server's, via
// tests/fixtures/escort-looks.txt.
(() => {
  const DEFAULT = {
    race: 'human', hairStyle: 0, faceStyle: 0,
    warriorArmor: 'crimson', warriorWeapon: 'sword', mageArmor: 'apprentice', mageWeapon: 'ash',
    assassinArmor: 'shadow', assassinWeapon: 'daggers', priestArmor: 'pilgrim', priestWeapon: 'mace',
    hunterArmor: 'scout', hunterWeapon: 'shortbow',
    head: 'none', shoulders: 'none', gloves: 'none', pants: 'none', necklace: 'none', accessory: 'none',
  };
  // `Character::mercenary`: the best plain green cloak the level allows (the last one wins a tie).
  const cloakFor = (level, items) => {
    let best = null;
    for (const i of items || []) {
      if (i.kind !== 'cloak' || i.rarity !== 'uncommon' || i.source || i.id.endsWith('_b') || i.id.endsWith('_c')) continue;
      if ((i.requiredLevel || 1) > level) continue;
      if (!best || (i.requiredLevel || 1) >= (best.requiredLevel || 1)) best = i;
    }
    return best?.variant || 'none';
  };
  const lookOf = (n, items = window.WORLD_ITEMS) => {
    const e = n.escort;
    return {
      name: n.name, class: e.class, gender: e.female ? 'female' : 'male', hairColor: e.hairColor || 0, skin: e.skin || 0,
      ...DEFAULT, cloak: cloakFor(e.level, items),
    };
  };
  const sprites = new Map();   // person id -> { key, sprite }
  // The class sprite for this person once it has loaded (null until then: the old art stands in for that moment).
  const spriteOf = n => {
    if (!n.escort || !window.Field?.loadSprite) return null;
    const look = lookOf(n), key = JSON.stringify(look);
    let e = sprites.get(n.id);
    if (!e || e.key !== key) {
      e = { key, sprite: null }; sprites.set(n.id, e);
      Promise.resolve(window.Field.loadSprite(look)).then(sprite => { if (sprites.get(n.id) === e) e.sprite = sprite; }).catch(() => {});
    }
    return e.sprite;
  };
  // Standing still, facing the camera (direction 0), as an idle player does.
  const STILL = { fx: 1, fy: 1, dead: false, ghost: false, moving: false, hurtT: 0, atkT: 0, walk: 0, mounted: false };
  window.EscortLook = {
    lookOf, cloakFor,
    ready: n => !!spriteOf(n),
    // Where the player model's head ends, for the name plate and the quest marker (a remote player's plate is at 128).
    top: 104,
    draw(g, n, t) { const s = spriteOf(n); if (!s) return false; s.draw(g, { ...STILL, x: n.x, y: n.y, look: s.look }, t); return true; },
  };
})();
