// Native artwork/provenance and regression checks; no service or editor mutations.
const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const crypto = require('node:crypto'), { execFileSync } = require('node:child_process');
const root = path.resolve(__dirname, '..'), read = p => JSON.parse(fs.readFileSync(path.join(root, p)));
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
// Only new or changed designs are drawn: those whose pinned source differs from the catalogue last pushed (or from
// BASE=<commit>). Every other assertion covers all designs. ALL=1 draws every design: use it after a SpriteMaker
// renderer change or after adding a drawing check for older designs.
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const lastPushed = () => { try { return git('merge-base', 'HEAD', '@{upstream}'); } catch { return 'HEAD'; } };
const unchanged = new Map(process.env.ALL === '1' ? [] : JSON.parse(git('show', (process.env.BASE || lastPushed()) + ':scripts/spritemaker-npcs.json')).entries.map(e => [e.design, e.projectSha256]));
const fresh = e => unchanged.get(e.design) !== e.projectSha256;
(async () => {
  const { catalog, run } = await import('../scripts/export_spritemaker_npcs.mjs');
  await run('verify');
  const engine = process.env.SPRITEMAKER_DIR || '/home/serveperry/webserver/www/spritemaker';
  const { renderFrame } = await import(engine + '/shared/engine/renderer.js');
  const meta = read('client/assets/npcp.txt'), old = JSON.parse(execFileSync('git', ['show', '37eab3fe:client/assets/npcp.txt'], { cwd: root }));
  for (const prop of ['sprites', 'designs', 'tops', 'bounds'])
    for (const [key, value] of Object.entries(old[prop])) assert.deepEqual(meta[prop][key], value, 'Unrelated NPC ' + key);
  for (const file of ['world/map.txt', 'client/assets/npc.txt'])
    assert.equal(execFileSync('git', ['hash-object', file], { cwd: root, encoding: 'utf8' }).trim(), execFileSync('git', ['rev-parse', '37eab3fe:' + file], { cwd: root, encoding: 'utf8' }).trim(), file + ' unchanged');
  assert.equal(catalog.entries.length, 530); assert.equal(Object.keys(meta.npcOverrides).length, 736);
  // 26 Greenmeadow, 14 Emberfall Crags, 14 Rimeveil, 16 Gloamfen, 45 Skaldholm, 26 Wyrdwood, 18 Bifrost Reach, 19 Ran's Deep, 35 Nacrehold, 16 Astralhollow, 14 Obsidian Orrery, 6 Moonspore Canopy, two Nornroot Barrow, two Shattered Span, two Drowned Longship, 24 Asterion, three Drowned Cathedral, thirteen Emberwake Caldera, fifteen Stormglass Flats, one Moonwell, fourteen Prismwaste, fourteen Cairnspine, fourteen Frostwake Shelf, fourteen Sunward Vale, fifteen Ribbonwild, sixteen Tanglecrown, 52 Veyrroot treefolk, thirty-five Yearwheel and one Undervault design;
  // the Travel Master, Spirit Guide and Fisher also serve the other zones (Rán's Deep and Nacrehold have their own merfolk Travel Masters).
  const world = read('world/map.txt'), expected = { 0: 33, 1: 23, 2: 23, 3: 25, 4: 47, 5: 1, 6: 37, 7: 27, 8: 26, 9: 36, 10: 1, 11: 1, 12: 1, 13: 25, 14: 23, 15: 23, 16: 9, 17: 27, 18: 1, 19: 24, 20: 23, 21: 26, 22: 27, 23: 25, 24: 35, 26: 23, 27: 23, 41: 2, 42: 2, 43: 2, 44: 2, 45: 24, 46: 2, 28: 50, 29: 1, 30: 1, 33: 1, 32: 1, 34: 1, 36: 1, 37: 1, 38: 1, 35: 1, 39: 1, 31: 1 };
  for (const [zone, count] of Object.entries(expected)) {
    const people = Number(zone) ? world.zones[zone - 1].npcs : world.npcs;
    assert.equal(people.filter(n => meta.npcOverrides[n.id]).length, count, 'zone ' + zone + ' placements');
    assert.deepEqual(people.filter(n => !meta.npcOverrides[n.id] && !['mailbox', 'stone', 'scenery'].includes(n.art) && !n.id.startsWith('festival_')).map(n => n.id), [], 'zone ' + zone + ' people without a drawing');
  }
  // The Repair Smiths of the Undervault, the three Cathedral wings, the Moonwell, The Eye Below, the Thousandfold Pavilion, The Elder Hollow, The Seed Vault, Temple of the Rain Crown, The Sunken Astrolabe, The Blooming Labyrinth, The Solar Crucible, The Amber Archive, The Thunderheart Gate, The Black Hour Foundry, Nornroot Barrow, the Shattered Span and the Drowned Longship are each drawn on their own: the other dungeons'
  // smiths, with the same look and colour, keep the shared art.
  const smiths = [world, ...world.zones].flatMap(z => z.npcs || []).filter(n => n.id.startsWith('dungeon_repair_'));
  assert.equal(smiths.length, 21, 'one Repair Smith per dungeon and the Chained Forge');
  assert.deepEqual(smiths.filter(n => meta.npcOverrides[n.id]).map(n => n.id).sort(), ['dungeon_repair_10', 'dungeon_repair_11', 'dungeon_repair_12', 'dungeon_repair_18', 'dungeon_repair_29', 'dungeon_repair_30', 'dungeon_repair_31', 'dungeon_repair_32', 'dungeon_repair_33', 'dungeon_repair_34', 'dungeon_repair_35', 'dungeon_repair_36', 'dungeon_repair_37', 'dungeon_repair_38', 'dungeon_repair_39', 'dungeon_repair_41', 'dungeon_repair_42', 'dungeon_repair_43', 'dungeon_repair_44', 'dungeon_repair_46', 'dungeon_repair_5'], 'only the Undervault, Cathedral, Moonwell, Eye Below, Pavilion, Elder Hollow, Seed Vault, Rain Crown, Blooming Labyrinth, Solar Crucible, Amber Archive, Thunderheart, Foundry, Nornroot, Span and Longship smiths are redrawn');
  // The Moonwell's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and brown hair,
  // the NPC cloth colour, no beard, and an own kit whose well-water cistern shows behind the shoulder in every idle key.
  assert.deepEqual(world.zones[17].npcs.map(n => n.id), ['dungeon_repair_18']);
  {
    const n = world.zones[17].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_moonwell_dungeon_repair_18');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'moonmallet' && made.moonapron && made.dewtank && made.loupe, n.id + ': moon-garden kit');
    const control = structuredClone(p), without = script.replace('wings();moonBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': cistern call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible cistern (' + outside + ')');
    }
  }
  // The Eye Below's smith (human: the dungeon is dry): the only person in the zone, with the authored bald head and brown
  // hair, the NPC cloth colour, no beard, and an own lens-glazier kit whose back frame of spare lenses shows behind the
  // body in every idle key.
  assert.deepEqual(world.zones[28].npcs.map(n => n.id), ['dungeon_repair_29']);
  {
    const n = world.zones[28].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_eye_below_dungeon_repair_29');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'glazehammer' && made.eyeapron && made.panes && made.visor, n.id + ': lens-glazier kit');
    const control = structuredClone(p), without = script.replace('wings();eyeBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': lens frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible lens frame (' + outside + ')');
    }
  }
  // The Elder Hollow's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own living-wood joiner's kit whose back frame of elder staves
  // shows behind the body in every idle key.
  assert.deepEqual(world.zones[29].npcs.map(n => n.id), ['dungeon_repair_30']);
  {
    const n = world.zones[29].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_elder_hollow_dungeon_repair_30');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'rootmallet' && made.barkapron && made.staves && made.sprig, n.id + ': living-wood joiner kit');
    const control = structuredClone(p), without = script.replace('wings();hollowBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': stave frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible stave frame (' + outside + ')');
    }
  }
  // The Seed Vault's smith (treefolk, owner 2026-12-01, like the Heartwood residents above the vault): the only person in
  // the zone. Only a human look was authored, so bark and leaf are the common treefolk tones; cloth keeps the NPC colour;
  // no beard. Boughs, root feet, the husk-seed mallet and the rack of spare gear must really be drawn, and nothing may
  // cross an eye.
  assert.deepEqual(world.zones[32].npcs.map(n => n.id), ['dungeon_repair_33']);
  {
    const n = world.zones[32].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_seed_vault_dungeon_repair_33');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': no tail');
    assert.equal(e.species, 'treefolk', e.key); assert.equal(meta.designs[e.design].species, 'treefolk', e.key + ': manifest species');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.tree, 1, n.id + ': treefolk body');
    assert.equal(made.skin[2], '#8f7357', n.id + ': common bark'); assert.equal(made.hairRamp[2], '#7a934d', n.id + ': common leaf');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'seedmallet' && made.seedRack && made.seedBadge && made.barkSlabs, n.id + ': seed-vault smith kit');
    if (fresh(e)) {
    const without = (from, to) => { const control = structuredClone(p); assert(script.includes(from), n.id + ': control hook ' + from);
      control.layers.find(l => l.id === 'npc_cel').script = script.replace(from, to); return control; };
    const differs = (control, clipId, direction, frameIndex) => {
      const a = renderFrame(p, { clipId, direction, frameIndex, noCache: true }), b = renderFrame(control, { clipId, direction, frameIndex, noCache: true }), at = [];
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) at.push(i / 4);
      return at;
    };
    for (let f = 0; f < 6; f++) {
      assert(differs(without('if(N.seedRack){', 'if(false){'), 'idle', 'S', f).length > 100, n.id + ': visible rack in idle ' + f);
      assert(differs(without("if(p==='seedmallet'){", 'if(false){'), 'idle', 'S', f).length > 60, n.id + ': visible mallet in idle ' + f);
    }
    assert(differs(without('glasses();treeAnt();', 'glasses();'), 'idle', 'S', 0).length > 40, n.id + ': visible boughs');
    assert(differs(without('\n roots(x,y,far);', '\n'), 'idle', 'S', 0).length > 20, n.id + ': visible root feet');
    const clear = structuredClone(p);
    clear.layers.find(l => l.id === 'npc_cel').script = script.replace('treeAnt();', '').replace('prop();treeProp();offShield();hands();treeFront();', '');
    assert.notEqual(clear.layers.find(l => l.id === 'npc_cel').script, script, n.id + ': eye control hook');
    for (const [clipId, direction, count, lo, hi] of [['idle', 'S', 6, 42, 54], ['walk', 'SE', 8, 48, 57], ['talk', 'S', 6, 42, 54]])
      for (let f = 0; f < count; f++)
        assert.equal(differs(clear, clipId, direction, f).filter(i => { const x = i % 96, y = Math.floor(i / 96); return y >= 30 && y <= 33 && x >= lo && x <= hi; }).length, 0,
          n.id + ': something crosses an eye in ' + clipId + ' ' + f);
    }
  }
  // The Rain Crown temple's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own floodgate fitter's kit whose spare sluice wheel shows behind
  // the shoulder in every idle key.
  assert.deepEqual(world.zones[31].npcs.map(n => n.id), ['dungeon_repair_32']);
  {
    const n = world.zones[31].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_rain_crown_dungeon_repair_32');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'sluicehammer' && made.oilapron && made.wheel && made.dropband, n.id + ': floodgate fitter kit');
    const control = structuredClone(p), without = script.replace('wings();crownBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': sluice wheel call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible sluice wheel (' + outside + ')');
    }
  }
  // The Sunken Astrolabe's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own instrument-maker's kit whose spare great wheel and meridian
  // ring show behind the shoulder in every idle key.
  assert.deepEqual(world.zones[33].npcs.map(n => n.id), ['dungeon_repair_34']);
  {
    const n = world.zones[33].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_astrolabe_dungeon_repair_34');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'gearhammer' && made.chartapron && made.cogpack && made.loupeband, n.id + ': instrument-maker kit');
    const control = structuredClone(p), without = script.replace('wings();astroBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': spare wheel call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible spare wheel and ring (' + outside + ')');
    }
  }
  // The Blooming Labyrinth's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own glasswright's kit whose three spare panes show behind the
  // shoulder in every idle key.
  assert.deepEqual(world.zones[35].npcs.map(n => n.id), ['dungeon_repair_36']);
  {
    const n = world.zones[35].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_blooming_dungeon_repair_36');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'glassmallet' && made.petalapron && made.panepack && made.blossomband, n.id + ': glasswright kit');
    const control = structuredClone(p), without = script.replace('wings();bloomBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': pane frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible spare panes (' + outside + ')');
    }
  }
  // The Solar Crucible's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own crucible-founder's kit whose spare crucible lid and crucible
  // show behind the shoulder in every idle key.
  assert.deepEqual(world.zones[36].npcs.map(n => n.id), ['dungeon_repair_37']);
  {
    const n = world.zones[36].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_solar_dungeon_repair_37');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'forgehammer' && made.sunapron && made.crucibleframe && made.sunband, n.id + ': crucible-founder kit');
    const control = structuredClone(p), without = script.replace('wings();solarBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': spare crucible frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible spare crucible lid and crucible (' + outside + ')');
    }
  }
  // The Thunderheart Gate's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own storm rodsmith's kit whose coil and lightning rods show behind
  // the shoulder in every idle key.
  assert.deepEqual(world.zones[34].npcs.map(n => n.id), ['dungeon_repair_35']);
  {
    const n = world.zones[34].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_thunderheart_dungeon_repair_35');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'boltmaul' && made.stormapron && made.coilrack && made.goggles, n.id + ': storm rodsmith kit');
    const control = structuredClone(p), without = script.replace('crownBack();stormBack();', 'crownBack();');
    assert.notEqual(without, script, n.id + ': coil rack call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible coil rack (' + outside + ')');
    }
  }
  // The Black Hour Foundry's two people (human, owner's answer 2026-12-01): Eydis, the last foundry worker,
  // and the dungeon's Repair Smith. Each has the authored skin, hair and NPC cloth colour, no beard, and an own kit that is
  // visible in every idle key: Eydis's clock badge missing its minute and her pocket watch, the smith's cogwheel-and-pendulum
  // back board.
  assert.deepEqual(world.zones[43].npcs.map(n => n.id), ['null_witness', 'dungeon_repair_44']);
  for (const [id, kit, drops] of [
    ['null_witness', m => m.hat === 'hood' && m.hair === 'short' && m.prop === 'pocketclock' && m.hourbadge && m.cogpin, [['stormBody();foundryBody();', 'stormBody();', 'clock badge'], ['stormProp();foundryProp();', 'stormProp();', 'pocket watch']]],
    ['dungeon_repair_44', m => m.hair === 'bald' && m.prop === 'pendmaul' && m.foundryapron && m.pendrack && m.fgoggles, [['stormBack();foundryBack();', 'stormBack();', 'pendulum rack'], ['stormBody();foundryBody();', 'stormBody();', 'foundry apron'], ['stormProp();foundryProp();', 'stormProp();', 'pendulum maul']]],
  ]) {
    const n = world.zones[43].npcs.find(v => v.id === id);
    assert.equal(meta.npcOverrides[id], 'spritemaker_blackhour_' + id);
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[id]); assert(!e.swim, id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), id + ': NPC cloth colour'); assert(!made.beard, id + ': no authored beard');
    if (n.look.hatColor) assert.equal(made.hatRamp[2], n.look.hatColor.toLowerCase(), id + ': authored hood colour');
    assert(kit(made), id + ': foundry kit');
    for (const [from, to, what] of drops) {
      const control = structuredClone(p), without = script.replace(from, to);
      assert.notEqual(without, script, id + ': ' + what + ' call'); control.layers.find(l => l.id === 'npc_cel').script = without;
      for (let frameIndex = 0; frameIndex < 6; frameIndex++) {
        const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
        let outside = 0;
        for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2] || a.rgba[i + 3] !== b.rgba[i + 3]) outside++;
        assert(outside > 25, id + ': visible ' + what + ' (' + outside + ' changed pixels)');
      }
    }
  }
  // The Amber Archive's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own bookbinder-smith's kit whose scroll frame (rolled scrolls and
  // an ink bottle) shows behind the shoulder in every idle key.
  assert.deepEqual(world.zones[37].npcs.map(n => n.id), ['dungeon_repair_38']);
  {
    const n = world.zones[37].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_amber_dungeon_repair_38');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'binderhammer' && made.archapron && made.scrollframe && made.specs, n.id + ': bookbinder-smith kit');
    const control = structuredClone(p), without = script.replace('wings();archBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': scroll frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible scroll frame (' + outside + ')');
    }
  }
  // The Silent Solstice's smith (human, owner 2026-12-01): the only person in the zone, with the authored bald head and
  // brown hair, the NPC cloth colour, no beard, and an own glacier-smith's kit whose back board (candle lantern and spare
  // ice pick), snow-fur-hemmed apron, sun headband and ice-block maul are visible in every idle key.
  assert.deepEqual(world.zones[38].npcs.map(n => n.id), ['dungeon_repair_39']);
  {
    const n = world.zones[38].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_solstice_dungeon_repair_39');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, n.id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'icemaul' && made.frostapron && made.lanternrack && made.sunband, n.id + ': solstice glacier-smith kit');
    for (const [from, to, what] of [
      ['foundryBack();solsticeBack();', 'foundryBack();', 'lantern rack'],
      ['foundryBody();solsticeBody();', 'foundryBody();', 'frost apron'],
      ['foundryHead();solsticeHead();', 'foundryHead();', 'sun headband'],
      ['foundryProp();solsticeProp();', 'foundryProp();', 'ice maul'],
    ]) {
      const control = structuredClone(p), without = script.replace(from, to);
      assert.notEqual(without, script, n.id + ': ' + what + ' call'); control.layers.find(l => l.id === 'npc_cel').script = without;
      for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
        const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
        let changed = 0;
        for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2] || a.rgba[i + 3] !== b.rgba[i + 3]) changed++;
        assert(changed > 25, n.id + ': visible ' + what + ' (' + changed + ' changed pixels)');
      }
    }
  }
  // The Chained Forge's two people (human, owner's answer 2026-12-01): Quartermaster Halla (raid contracts) and the
  // raid's Repair Smith. Each has the authored skin, hair and NPC cloth colour, no beard, and an own kit that is visible in
  // every idle key: Halla's link bandolier and brass balance, the smith's anvil pack, apron and forge hammer.
  assert.deepEqual(world.zones[45].npcs.map(n => n.id), ['cf_quartermaster', 'dungeon_repair_46']);
  for (const [id, kit, drops] of [
    ['cf_quartermaster', m => m.hat === 'hood' && m.hair === 'braid' && m.prop === 'scales' && m.linksash, [['foundryBody();forgeBody();', 'foundryBody();', 'link bandolier'], ['foundryProp();forgeProp();', 'foundryProp();', 'brass balance']]],
    ['dungeon_repair_46', m => m.hair === 'bald' && m.prop === 'forgehammer' && m.forgeapron && m.anvilpack && m.sweatband, [['foundryBack();forgeBack();', 'foundryBack();', 'anvil pack'], ['foundryBody();forgeBody();', 'foundryBody();', 'forge apron'], ['foundryProp();forgeProp();', 'foundryProp();', 'forge hammer']]],
  ]) {
    const n = world.zones[45].npcs.find(v => v.id === id);
    assert.equal(meta.npcOverrides[id], 'spritemaker_chainedforge_' + id);
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[id]); assert(!e.swim, id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert(!made.species, id + ': human');
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), id + ': NPC cloth colour'); assert(!made.beard, id + ': no authored beard');
    if (n.look.hatColor) assert.equal(made.hatRamp[2], n.look.hatColor.toLowerCase(), id + ': authored hood colour');
    assert(kit(made), id + ': forge kit');
    for (const [from, to, what] of drops) {
      const control = structuredClone(p), without = script.replace(from, to);
      assert.notEqual(without, script, id + ': ' + what + ' call'); control.layers.find(l => l.id === 'npc_cel').script = without;
      for (let frameIndex = 0; frameIndex < 6; frameIndex++) {
        const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
        let outside = 0;
        for (let i = 0; i < a.rgba.length; i += 4) if (a.rgba[i] !== b.rgba[i] || a.rgba[i + 1] !== b.rgba[i + 1] || a.rgba[i + 2] !== b.rgba[i + 2] || a.rgba[i + 3] !== b.rgba[i + 3]) outside++;
        assert(outside > 25, id + ': visible ' + what + ' (' + outside + ' changed pixels)');
      }
    }
  }
  // The Thousandfold Pavilion's smith (human: the dungeon is dry): the only person in the zone, with the authored bald head
  // and brown hair, the NPC cloth colour, no beard, and an own fan-mender kit whose bamboo back frame shows behind the body
  // in every idle key.
  assert.deepEqual(world.zones[30].npcs.map(n => n.id), ['dungeon_repair_31']);
  {
    const n = world.zones[30].npcs[0];
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_thousandfold_dungeon_repair_31');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert.equal(made.hair, 'bald'); assert(!made.beard, n.id + ': no authored beard');
    assert(made.prop === 'fanmallet' && made.fanapron && made.rack && made.headwrap, n.id + ': fan-mender kit');
    const control = structuredClone(p), without = script.replace('wings();foldBack();', 'wings();');
    assert.notEqual(without, script, n.id + ': back frame call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex, noCache: true }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let i = 3; i < a.rgba.length; i += 4) if (a.rgba[i] && !b.rgba[i]) outside++;
      assert(outside > 100, n.id + ': visible back frame (' + outside + ')');
    }
  }
  assert.equal(meta.npcOverrides.dungeon_repair_43, 'spritemaker_keel_dungeon_repair_43');
  assert.equal(meta.npcOverrides.dungeon_repair_5, 'spritemaker_vault_dungeon_repair_5');
  assert.equal(meta.npcOverrides.dungeon_repair_41, 'spritemaker_nornroot_dungeon_repair_41');
  assert.equal(meta.npcOverrides.dungeon_repair_42, 'spritemaker_span_dungeon_repair_42');
  // The Shattered Span: skin and hair keep the authored look and cloth the NPC colour. Torvald is one of the winged folk, as
  // his earlier art was, and wears no beard because his look authors none; the Span's smith is a bare-headed glass setter.
  const span = world.zones[41].npcs;
  assert.deepEqual(span.map(n => n.id).sort(), ['dungeon_repair_42', 'span_witness']);
  for (const n of span) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]);
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], (n.color || read('client/assets/npc.txt').npcs[n.id].color).toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, !!n.look.beard, n.id + ': beard only when authored');
    assert.equal(!!made.wings, n.id === 'span_witness', n.id + ': wings');
    if (n.id !== 'span_witness') { assert.equal(made.hair, 'bald'); assert(made.panes && made.harness && made.visor, n.id + ': rigger kit'); continue; }
    assert.equal(made.hat, 'helm'); assert.equal(made.hatRamp[2], n.look.hatColor.toLowerCase(), 'authored helm colour');
    const control = structuredClone(p), without = script.replace('wings();spanBack();', 'spanBack();');
    assert.notEqual(without, script, 'Torvald: wing call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let y = 30; y < 70; y++) for (let x = 0; x < 96; x++) { const i = (y * 96 + x) * 4;
        if (a.rgba[i + 3] && !b.rgba[i + 3]) outside++; }
      assert(outside > 100, 'Torvald: visible wings (' + outside + ')');
    }
  }
  // Nornroot Barrow: skin and hair keep the authored look and cloth the NPC colour. Ida's earlier art wore a large beard that
  // her look never authored; the redraw keeps long hair under her hood and no beard.
  const barrow = world.zones[40].npcs;
  assert.deepEqual(barrow.map(n => n.id).sort(), ['barrow_witness', 'dungeon_repair_41']);
  for (const n of barrow) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]);
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], (n.color || read('client/assets/npc.txt').npcs[n.id].color).toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, !!n.look.beard, n.id + ': beard only when authored');
    if (n.id === 'barrow_witness') { assert.equal(made.hair, 'long'); assert.equal(made.hat, 'hood'); }
  }
  // Rán's Deep is merfolk (owner): every person there except the shared Spirit Guide declares a merfolk design, and letting a design
  // declare it makes nobody else in the world start swimming.
  const saved = read('client/assets/npc.txt'), spirit = catalog.entries.find(e => e.spirit).design;
  const folk = world.zones[7].npcs.filter(n => meta.npcOverrides[n.id] && meta.npcOverrides[n.id] !== spirit);
  assert.equal(folk.length, 22, '18 named merfolk and 4 Travel Masters');
  // So are the two people inside the Drowned Longship (owner). Hair, headwear and cloth keep the authored look and NPC colour;
  // sea-toned skin and tails are theirs alone. Edda's spyglass and pennant tell her apart from Ragna at the door above.
  const keel = world.zones[42].npcs;
  assert.deepEqual(keel.map(n => n.id).sort(), ['dungeon_repair_43', 'keel_witness']);
  for (const n of keel) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]);
    assert(e.swim, n.id + ': swims'); assert.equal(meta.designs[e.design].species, 'merfolk', n.id + ': merfolk');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, !!n.look.beard, n.id + ': beard only when authored');
    if (n.id === 'keel_witness') {
      assert.equal(made.hair, 'braid'); assert.equal(made.hat, 'hood'); assert.equal(made.hatRamp[2], n.look.hatColor.toLowerCase(), 'authored hood colour');
      assert(made.prop === 'spyglass' && made.pennant, 'Edda: spyglass and signal pennant');
    } else { assert.equal(made.hair, 'bald'); assert(made.hat === 'browGoggles' && made.prop === 'keelhammer' && made.hullPlate && made.gauntlet, 'Longship smith: goggles, hammer, porthole and gauntlet'); }
  }
  // The three Cathedral wings' smiths are merfolk (owner, 2026-11-30), one own design per wing. Each keeps the authored bald
  // head, brown hair and the NPC's leather cloth; the tool and what is carried on the back tell the wings apart.
  const wings = { dungeon_repair_10: ['cloister', 'belltongs', 'backBell'], dungeon_repair_11: ['reliquary', 'jewelmallet', 'backShrine'], dungeon_repair_12: ['nave', 'navesledge', 'backFluke'] };
  const cathedral = [10, 11, 12].flatMap(z => world.zones[z - 1].npcs);
  assert.deepEqual(cathedral.map(n => n.id).sort(), Object.keys(wings));
  const tails = new Set();
  for (const n of cathedral) {
    const [wing, prop, load] = wings[n.id], e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]);
    assert.equal(meta.npcOverrides[n.id], `spritemaker_${wing}_${n.id}`, n.id + ': own design');
    assert(e.swim, n.id + ': swims'); assert.equal(meta.designs[e.design].species, 'merfolk', n.id + ': merfolk');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.hair, 'bald', n.id + ': authored bald head'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert(!made.beard, n.id + ': no beard is authored');
    assert(made.prop === prop && made[load], n.id + `: ${prop} and ${load}`);
    tails.add(made.tailRamp.join());
  }
  assert.equal(tails.size, 3, 'a tail colour per wing');
  const deep = new Set([...folk, ...keel, ...cathedral].map(n => n.id));
  for (const n of [world, ...world.zones].flatMap(z => z.npcs || [])) {
    const who = saved.npcs[n.id], override = meta.npcOverrides[n.id], design = override && meta.sprites[override] ? override : who?.art;
    const declared = !!design && (meta.sprites[design] ? meta : saved).designs?.[design]?.species === 'merfolk';
    const before = who?.identity?.species === 'merfolk' || n.look?.species === 'merfolk';
    assert.equal(before || declared, before || deep.has(n.id), n.id + ': only the Deep merfolk, the three Cathedral smiths and the two inside the Longship start swimming');
  }
  for (const e of catalog.entries.filter(e => e.swim)) {
    assert.deepEqual(meta.designs[e.design].swim, e.swim, e.key + ': swim geometry'); assert.equal(meta.designs[e.design].species, 'merfolk');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    assert(script.includes('merTail();clothes();merFrill();') && !script.includes('leg(-1,true)'), e.key + ': a tail, no legs');
  }
  assert.equal(catalog.entries.filter(e => e.swim).length, 59);
  // Nacrehold: 35 people, each with a drawing of their own (nobody borrows a neighbour's), plus the shared Spirit Guide. The world
  // data authors their skin, tail and hair, and the drawing keeps them; cloth follows the person's NPC colour.
  const nacre = world.zones[8].npcs.filter(n => meta.npcOverrides[n.id] && meta.npcOverrides[n.id] !== spirit);
  assert.equal(nacre.length, 35); assert.equal(new Set(nacre.map(n => meta.npcOverrides[n.id])).size, 35, 'a drawing each');
  assert.equal(nacre.filter(n => n.route).length, 18, 'residents who swim a route');
  for (const n of nacre) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(e.swim, n.id + ': swims');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    const mix = (c, a) => '#' + [1, 3, 5].map(i => { const v = parseInt(c.slice(i, i + 2), 16); return Math.round(v * a).toString(16).padStart(2, '0'); }).join('');
    assert.equal(made.tailRamp[2], mix(n.look.tail, .76), n.id + ': authored tail hue');
    assert.equal(made.cloth[2], saved.npcs[n.id].color.toLowerCase(), n.id + ': NPC cloth colour');
  }
  // The Moonspore Canopy (humans, as in the earlier art): the six Lamplight Refuge people share one authored look and NPC colour.
  // Each keeps that skin, hair and cloth, wears no beard (none is authored) and has an own drawing, prop and spore-cap colour.
  const refuge = world.zones[15].npcs.filter(n => n.id.startsWith('moonspore_'));
  assert.equal(refuge.length, 6); assert.equal(new Set(refuge.map(n => meta.npcOverrides[n.id])).size, 6, 'Moonspore: a drawing each');
  const caps = new Set(), props = new Set();
  for (const n of refuge) {
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + n.id, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert(!made.beard, n.id + ': no beard is authored');
    caps.add(made.sporeRamp[2]); props.add(made.prop);
  }
  assert.equal(caps.size, 6, 'a spore-cap colour each'); assert.equal(props.size, 6, 'a prop each');
  for (const [id, key] of [['travel_lamplight', 'travel_master'], ['fisher_moonspore_0', 'fisher'], ['spirit_guide_16_0', 'spirit']])
    assert.equal(meta.npcOverrides[id], catalog.entries.find(e => e.key === key).design, id + ': shared design');
  // Emberwake Caldera (humans): thirteen people with a drawing each, although the pathfinder, the shackle keeper and the
  // bellows keeper share one authored look and NPC colour. Skin and hair keep that look and cloth the NPC colour. Only the
  // Quay Warden wears a beard (the current named design; no look authors one), and the three traders stop borrowing the
  // bearded merchant. Headwear and prop together tell everyone apart.
  const caldera = world.zones[44].npcs.filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_ew_'));
  assert.equal(caldera.length, 13); assert.equal(new Set(caldera.map(n => meta.npcOverrides[n.id])).size, 13, 'Emberwake: a drawing each');
  const kits = new Set(), identities = read('client/assets/npc.txt').npcs;
  for (const n of caldera) {
    const key = n.id.startsWith('ew_') ? n.id : 'ew_' + n.id;
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + key, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]), look = n.look || identities[n.id].identity;
    assert.equal(made.skin[2], look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], (n.color || identities[n.id].color).toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'ew_cq_brage', n.id + ': beard only on the Quay Warden');
    if (n.id.endsWith('_trader')) assert.equal(made.hat, 'none', n.id + ': no authored hat');
    kits.add(made.hat + '/' + made.prop);
  }
  assert.equal(kits.size, 13, 'headwear and prop differ');
  for (const n of world.zones[44].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // The Stormglass Flats (humans, as in the earlier art): fifteen people with a drawing each, although the six at Breakwater
  // Camp share one authored look and NPC colour. Skin and hair keep the authored look and cloth the NPC colour. Only the
  // Bank-Warden wears a beard (the current named design; no look authors one), the four traders stop borrowing the bearded
  // merchant, and the three outpost traders go bare-headed as their looks say. Headwear and prop together tell everyone apart.
  const flats = world.zones[18].npcs.filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_storm'));
  assert.equal(flats.length, 15); assert.equal(new Set(flats.map(n => meta.npcOverrides[n.id])).size, 15, 'Stormglass: a drawing each');
  const gear = new Set(), carried = new Set();
  for (const n of flats) {
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + n.id, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'storm_bh_torvald', n.id + ': beard only on the Bank-Warden');
    if (/^storm_.._trader$/.test(n.id)) assert.equal(made.hat, 'none', n.id + ': no authored hat');
    gear.add(made.hat + '/' + made.prop); carried.add(made.prop);
  }
  assert.equal(gear.size, 15, 'headwear and prop differ'); assert.equal(carried.size, 15, 'a prop each');
  for (const n of world.zones[18].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // The Prismwaste (humans, as in the earlier art): fourteen people with a drawing each, although the five at the Last Shade
  // share one authored look and NPC colour and wear one cut-prism pin. Skin and hair keep the authored look and cloth the
  // NPC colour. Only the Beacon-Keeper wears a beard (the current named design; no look authors one), the traders stop
  // borrowing the bearded merchant, and the three outpost traders go bare-headed as their looks say.
  const waste = world.zones[13].npcs.filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_prism_'));
  assert.equal(waste.length, 14); assert.equal(new Set(waste.map(n => meta.npcOverrides[n.id])).size, 14, 'Prismwaste: a drawing each');
  const worn = new Set(), held = new Set();
  for (const n of waste) {
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + n.id, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'prism_ws_marek', n.id + ': beard only on the Beacon-Keeper');
    if (/^prism_.._trader$/.test(n.id)) assert.equal(made.hat, 'none', n.id + ': no authored hat');
    assert.equal(!!made.prismPin, !/^prism_(mf|ws|cf)_/.test(n.id), n.id + ': the prism pin marks the Last Shade five');
    worn.add(made.hat + '/' + made.prop); held.add(made.prop);
  }
  assert.equal(worn.size, 14, 'headwear and prop differ'); assert.equal(held.size, 14, 'a prop each');
  for (const n of world.zones[13].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // The Frostwake Shelf: fourteen people with a drawing and a prop each, although most share one authored look and nearly
  // all one NPC colour. Skin and hair keep the authored look and cloth the NPC colour; everyone wears the aurora knot. Only
  // the surveyor and the Leviathan watcher wear beards (their current named designs; no look authors one). The four traders
  // stop borrowing the bearded merchant and turban and wear what their looks say.
  const shelf = world.zones[25].npcs.filter(n => meta.npcOverrides[n.id]?.match(/^spritemaker_(frostwake|fw)_/));
  assert.equal(shelf.length, 14); assert.equal(new Set(shelf.map(n => meta.npcOverrides[n.id])).size, 14, 'Frostwake: a drawing each');
  const furs = new Set(), borne = new Set();
  for (const n of shelf) {
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + n.id, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, ['frostwake_surveyor', 'frostwake_ribkeeper'].includes(n.id), n.id + ': beard only on the named bearded designs');
    if (n.id.endsWith('_trader')) assert.equal(made.hat, n.look.hat, n.id + ': authored headwear');
    assert(made.knot, n.id + ': the aurora knot marks the Shelf');
    furs.add(made.hat + '/' + made.prop); borne.add(made.prop);
  }
  assert.equal(furs.size, 14, 'headwear and prop differ'); assert.equal(borne.size, 14, 'a prop each');
  for (const n of world.zones[25].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // Sunward Vale (humans, as in the earlier art): fourteen people with a drawing and a tool each although all share one
  // NPC colour. Skin and hair keep the authored look and cloth the NPC colour; each hamlet wears its own badge. Only the
  // Elder Hollow keeper wears a beard (the current named art; no look authors one). The provisioner and the three outpost
  // traders stop borrowing the bearded merchant and turban and wear what their looks say. Every tool must really be drawn.
  const vale = world.zones[19].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
  assert.equal(vale.length, 14); const crowns = new Set(), tools = new Set();
  const badge = id => id.startsWith('sun_') ? 'wheat' : { hw: 'comb', wf: 'straw', er: 'acorn' }[id.split('_')[1]];
  for (const n of vale) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'sun_keeper', n.id + ': beard only on the keeper');
    if (n.id.endsWith('_trader')) assert.equal(made.hat, n.look.hat, n.id + ': authored headwear');
    assert.equal(made.pin, badge(n.id), n.id + ': hamlet badge');
    crowns.add(made.hat + '/' + made.prop); tools.add(made.prop);
    if (!fresh(e)) continue;
    const control = structuredClone(p);
    // Count only the tool's own drawing: the rig draws a plain shaft under every tall tool. Brita's loaf is the rig's own.
    const empty = script.replace('prop();sunProp();hands();', n.id === 'sv_wf_trader' ? 'hands();' : 'prop();hands();');
    assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
    const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0 }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
    let drawn = 0;
    for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
    assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
  }
  assert.equal(crowns.size, 14, 'Sunward: headwear and prop differ'); assert.equal(tools.size, 14, 'Sunward: a prop each');
  for (const n of world.zones[19].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  {
  // The Ribbonwild (humans, as in the earlier art): fifteen people with a drawing and a prop each, although the six Jubilee
  // folk share one authored look and NPC colour. Skin and hair keep the authored look and cloth the NPC colour; each court
  // wears its own rosette. Only the Rest-Warden wears a beard (the current named art; no look authors one). The
  // provisioner and the three outpost traders stop borrowing the bearded merchant and turban and wear what their looks say.
  const ribbon = world.zones[20].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
  assert.equal(ribbon.length, 15); const ribbonHats = new Set(), ribbonProps = new Set();
  const court = id => id.startsWith('ribbon_') ? ['pink', 'teal', 'violet'] : { bp: ['pink', 'cream', 'pink'], tp: ['violet', 'cream', 'violet'], gr: ['gold', 'cream', 'gold'] }[id.split('_')[1]];
  for (const n of ribbon) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'rw_gr_ruben', n.id + ': beard only on the Rest-Warden');
    if (n.id.endsWith('_trader') || n.id === 'ribbon_merchant') assert.equal(made.hat, n.look.hat, n.id + ': authored headwear');
    assert.deepEqual(made.badge, court(n.id), n.id + ': court rosette');
    ribbonHats.add(made.hat + '/' + made.prop); ribbonProps.add(made.prop);
    // Count only each addition's own drawing: the prop (the rig draws a plain shaft under every tall one) and the rosette.
    if (!fresh(e)) continue;
    for (const [what, from, to] of [['prop', 'prop();ribProp();hands();', 'prop();hands();'], ['rosette', 'if(N.badge){const q=body(', 'if(false){const q=body(']]) {
      const control = structuredClone(p), without = script.replace(from, to);
      assert.notEqual(without, script, e.key + ': ' + what + ' call'); control.layers.find(l => l.id === 'npc_cel').script = without;
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0 }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
      let drawn = 0;
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
      assert(drawn > (what === 'prop' ? 40 : 12), e.key + ': visible ' + what + ' (' + drawn + ')');
    }
  }
  assert.equal(ribbonHats.size, 15, 'Ribbonwild: headwear and prop differ'); assert.equal(ribbonProps.size, 15, 'Ribbonwild: a prop each');
  for (const n of world.zones[20].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  }
  // The Tanglecrown (humans, the owner's answer): sixteen people with a drawing and a tool each although all share one NPC
  // colour. Skin and hair keep the authored look and cloth the NPC colour; each camp wears its own badge. No look authors
  // a beard, so nobody has one: the provisioner and the three outpost traders stop borrowing the bearded merchant and
  // turban and wear what their looks say. Every tool must really be drawn.
  const crown = world.zones[21].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
  assert.equal(crown.length, 16); const looks = new Set(), kit = new Set();
  const camp = id => id === 'tangle_scholar' ? 'rain' : id.startsWith('tangle_') ? 'banyan' : { rg: 'gate', dr: 'drum', sp: 'scale' }[id.split('_')[1]];
  for (const n of crown) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert(!made.beard, n.id + ': no beard');
    if (n.id.endsWith('_trader')) assert.equal(made.hat, n.look.hat, n.id + ': authored headwear');
    assert.equal(made.pin, camp(n.id), n.id + ': camp badge');
    looks.add(made.hat + '/' + made.prop); kit.add(made.prop);
    if (!fresh(e)) continue;
    const control = structuredClone(p);
    // Count only the tool's own drawing: the rig draws a plain shaft under every tall tool. The tracker's bow, the scale
    // smith's hammer and Bao's bread are the rig's own.
    const own = ['tangle_tracker', 'tg_sp_odile', 'tg_sp_trader'].includes(n.id);
    const empty = script.replace('prop();tgProp();hands();', own ? 'hands();' : 'prop();hands();');
    assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
    const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
    let drawn = 0;
    for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
    assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
  }
  assert.equal(looks.size, 16, 'Tanglecrown: headwear and prop differ'); assert.equal(kit.size, 16, 'Tanglecrown: a prop each');
  for (const n of world.zones[21].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // The Lapis Erg (a dry desert: humans): seventeen people with a drawing and a tool each, although nearly all share one NPC colour.
  // Skin and hair keep the authored look, cloth the NPC colour and a hood the authored colour; nobody wears a beard. The Travel
  // Masters, Spirit Guides and the Fisher share the common designs. Every tool must really be drawn.
  {
    const keyOf = id => id.startsWith('lapis_') ? id : 'lapis_' + id;
    const dunes = world.zones[24].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + keyOf(n.id));
    assert.equal(dunes.length, 17); const crowns = new Set(), tools = new Set(), shapes = new Set();
    for (const n of dunes) {
      const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
      const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
      const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
      assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
      assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour'); assert(!made.beard, n.id + ': no beard');
      assert.equal(made.hat, n.look.hat, n.id + ': authored headwear');
      if (n.look.hat !== 'none') assert.equal(made.hatRamp[2], n.look.hatColor.toLowerCase(), n.id + ': authored hood colour');
      crowns.add(made.hat + '/' + made.prop); tools.add(made.prop);
      shapes.add(JSON.stringify({ ...made, skin: 0, hairRamp: 0, cloth: 0, hatRamp: 0, apronRamp: 0 }));
      if (!fresh(e)) continue;
      const control = structuredClone(p), empty = script.replace('prop();hands();', 'hands();');
      assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
      let drawn = 0;
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
      assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
    }
    assert.equal(shapes.size, 17, 'Lapis Erg: a costume each'); assert.equal(tools.size, 14, 'Lapis Erg: fourteen different tools'); assert(crowns.size >= 14, 'Lapis Erg: headwear and tool differ');
    for (const n of world.zones[24].npcs) {
      const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
      if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
    }
  }
  // GM Island (a GM-only zone; all human): twelve people with a drawing and a tool each. The six festival-village keepers wear
  // their season (a different hat and hat colour each); the six island staff keep the role of their old figure. Skin and hair
  // keep the identity of the old figure and cloth the NPC colour; only the ferryman wears a beard. The six Spark Keepers share the
  // common Travel Master design. Every tool must really be drawn.
  {
    const isle = world.zones[46].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
    assert.equal(isle.length, 12); const tools = new Set(), shapes = new Set(), hats = new Set();
    for (const n of isle) {
      const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
      const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
      const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
      const who = read('client/assets/npc.txt').npcs[n.id];
      assert.equal(made.skin[2], who.identity.skin.toLowerCase(), n.id + ': identity skin'); assert.equal(made.hairRamp[2], who.identity.hair.toLowerCase(), n.id + ': identity hair'); assert.equal(made.cloth[2], who.color.toLowerCase(), n.id + ': NPC cloth colour');
      assert.equal(!!made.beard, n.id === 'gmi_ferryman', n.id + ': beard only on the ferryman');
      if (n.id.startsWith('gmi_host_')) hats.add(made.hat + '/' + made.hatRamp[2]);
      tools.add(made.prop); shapes.add(JSON.stringify({ ...made, skin: 0, hairRamp: 0, cloth: 0, hatRamp: 0, apronRamp: 0 }));
      if (!fresh(e)) continue;
      const control = structuredClone(p), empty = script.replace('prop();hands();', 'hands();');
      assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
      let drawn = 0;
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
      assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
    }
    assert.equal(shapes.size, 12, 'GM Island: a costume each'); assert.equal(tools.size, 12, 'GM Island: a tool each'); assert.equal(hats.size, 6, 'GM Island: each keeper wears their season');
    for (const n of world.zones[46].npcs) {
      const key = n.id.startsWith('gmi_travel_') ? 'travel_master' : null;
      if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
    }
  }
  assert(world.zones[3].npcs.some(n => n.id === 'festival_dance_christmas_4'));
  assert(!meta.npcOverrides.festival_dance_christmas_4, 'festival dancers keep their procedural fallback');
  // Veyrroot Canopy and Heartwood (owner rule: treefolk): a drawing each for 52 people. Bark and leaf keep the colours
  // the game drew the person in: a shared (general) treefolk picture was recoloured with the person's own identity, a
  // person's own picture keeps its saved tones (the five Canopy folk once drawn as humans take their authored look; the
  // alchemist takes the common bark and leaf). Cloth keeps the NPC colour. Only the retired logwarden
  // wears a beard (the named design). Every person must really show boughs, root feet and the thing they carry, and no
  // prop, bough or mote may cross an eye.
  {
    const folk = [world.zones[22], world.zones[23]].flatMap(z => z.npcs).filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_') && !/^(fisher_|spirit_guide_)/.test(n.id));
    assert.equal(folk.length, 52, 'Veyrroot treefolk placements');
    for (const n of folk) assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + n.id, n.id + ': own drawing');
    const generic = ['heart_ranger', 'heart_apiarist', 'heart_healer', 'heart_trader', 'heart_lookout'];
    const saved = read('client/assets/npc.txt').npcs, outfits = new Set(), ownProps = ['bow', 'bottle', 'alembic', 'purse', 'satchel', 'hammer', 'mug', 'scroll', 'mirror', 'cane', 'staff', 'crystalstaff'];
    let children = 0;
    const changed = (p, script, clipId, direction, frameIndex) => {
      const control = structuredClone(p); control.layers.find(l => l.id === 'npc_cel').script = script;
      const a = renderFrame(p, { clipId, direction, frameIndex, noCache: true }), b = renderFrame(control, { clipId, direction, frameIndex, noCache: true });
      const at = [];
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) at.push(i / 4);
      return at;
    };
    for (const e of catalog.entries.filter(v => v.npcIds.some(id => folk.some(n => n.id === id)))) {
      const n = folk.find(v => v.id === e.npcIds[0]);
      assert.equal(e.species, 'treefolk', e.key); assert(!e.swim, e.key);
      assert.equal(meta.designs[e.design].species, 'treefolk', e.key + ': manifest species');
      const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
      const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
      assert.equal(made.tree, 1, e.key + ': treefolk body');
      let bark, leaf;
      if (n.id === 'alchemy_heartwood') [bark, leaf] = ['#8f7357', '#7a934d'];
      else if (generic.includes(n.id)) [bark, leaf] = [n.look.skin, n.look.hair];
      else {   // the treefolk art the person had before, as the game drew it
        const drawn = meta.designs[saved[n.id].art];
        [bark, leaf] = drawn.general ? [saved[n.id].identity.skin, saved[n.id].identity.hair] : [drawn.materials.skin2, drawn.materials.hair2];
      }
      assert.equal(made.skin[2], bark.toLowerCase(), e.key + ': bark'); assert.equal(made.hairRamp[2], leaf.toLowerCase(), e.key + ': leaf');
      assert.equal(made.cloth[2], (n.color || saved[n.id].color).toLowerCase(), e.key + ': NPC cloth colour');
      assert.equal(!!made.beard, n.id === 'hw_logwarden', e.key + ': beard');
      children += made.child ? 1 : 0; assert.equal(!!made.child, n.id.startsWith('hw_kid_'), e.key + ': child build');
      outfits.add([made.hat, made.prop, made.coat, made.antler, made.bud].join('/'));
      if (!fresh(e)) continue;
      const boughs = script.replace('glasses();treeAnt();', 'glasses();');
      assert.notEqual(boughs, script, e.key + ': bough call');
      assert(changed(p, boughs, 'idle', 'S', 0).length > 40, e.key + ': visible boughs');
      const boots = script.replace('\n roots(x,y,far);', '\n');
      assert.notEqual(boots, script, e.key + ': root call');
      assert(changed(p, boots, 'idle', 'S', 0).length > 20, e.key + ': visible root feet');
      const empty = script.replace('prop();treeProp();', ownProps.includes(made.prop) ? 'treeProp();' : 'prop();');
      assert.notEqual(empty, script, e.key + ': prop call');
      const held = changed(p, empty, 'idle', 'S', 0).length;
      assert(held > 30, e.key + ': visible prop ' + made.prop + ' (' + held + ')');
      const clear = script.replace('treeAnt();', '').replace('prop();treeProp();offShield();hands();treeFront();', '');
      const row = made.child ? 43 : 32;
      for (const [clipId, direction, count, lo, hi] of [['idle', 'S', 6, 42, 54], ['walk', 'SE', 8, 48, 57], ['talk', 'S', 6, 42, 54]])
        for (let f = 0; f < count; f++) {
          const over = changed(p, clear, clipId, direction, f).filter(i => { const x = i % 96, y = Math.floor(i / 96); return y >= row - 2 && y <= row + 1 && x >= lo && x <= hi; });
          assert.equal(over.length, 0, e.key + ': something crosses an eye in ' + clipId + ' ' + f);
        }
    }
    assert.equal(children, 4, 'Veyrroot children'); assert.equal(outfits.size, 52, 'Veyrroot: every drawing differs');
    for (const n of [world.zones[22], world.zones[23]].flatMap(z => z.npcs)) {
      const key = n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
      if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
      if (['mailbox', 'stone', 'scenery'].includes(n.art)) assert(!meta.npcOverrides[n.id], n.id + ': not a person');
    }
  }
  // The Yearwheel (humans, the owner's answer): thirty-five people with a drawing and a tool each. The six of each season
  // court share one authored look and NPC colour, so hair style, headwear and tool tell them apart; each court wears its
  // season badge and each post its own. Skin and hair keep the authored look and cloth the NPC colour. Only Torv (authored
  // look) and Haldan (his named drawing) have beards. Every tool must really be drawn.
  {
    const wheel = world.zones[27].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
    assert.equal(wheel.length, 35); const looks = new Set(), kit = new Set();
    const badge = id => id.startsWith('null_') ? 'hour' : id.startsWith('yr_') ? { sp: 'blossom', su: 'sun', au: 'autumn', wi: 'frost' }[id.split('_')[1]] : { wm: 'cairn', th: 'shell', lf: 'wheel' }[id.split('_')[1]];
    for (const n of wheel) {
      const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
      const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
      const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
      assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
      assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
      assert.equal(!!made.beard, ['null_rigger', 'yr_au_lead'].includes(n.id), n.id + ': beard');
      assert.equal(made.pin, badge(n.id), n.id + ': badge');
      looks.add(made.hair + '/' + made.hat + '/' + made.prop); kit.add(made.prop);
      // Count only the tool's own drawing: the rig draws a plain shaft under every tall tool. Aurel's bow and Oda's
      // hammer are the rig's own.
      if (!fresh(e)) continue;
      const control = structuredClone(p), empty = script.replace('prop();yrProp();hands();', ['yr_sp_3', 'yr_su_2'].includes(n.id) ? 'hands();' : 'prop();hands();');
      assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
      let drawn = 0;
      for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
      assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
    }
    assert.equal(looks.size, 35, 'Yearwheel: hair, headwear and tool differ'); assert.equal(kit.size, 35, 'Yearwheel: a tool each');
    for (const n of world.zones[27].npcs) {
      const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
      if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
    }
  }
  // The Cairnspine (humans, as in the earlier art): fourteen people with a drawing each, although the eight at Boulderwatch
  // share one authored look and NPC colour and wear one three-stone cairn pin. Skin and hair keep the authored look and
  // cloth the NPC colour. Only the windseer wears a beard (the current named art; no look authors one); the three outpost
  // traders stop borrowing the bearded merchant and go bare-headed as their looks say. Every tool must really be drawn.
  const pass = world.zones[26].npcs.filter(n => meta.npcOverrides[n.id] === 'spritemaker_' + n.id);
  assert.equal(pass.length, 14); const gearOn = new Set(), inHand = new Set();
  for (const n of pass) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, n.id === 'cairn_windseer', n.id + ': beard only on the windseer');
    if (/^cn_.._trader$/.test(n.id)) assert.equal(made.hat, 'none', n.id + ': no authored hat');
    assert.equal(!!made.cairnPin, n.id.startsWith('cairn_'), n.id + ': the cairn pin marks the Boulderwatch eight');
    gearOn.add(made.hat + '/' + made.prop); inHand.add(made.prop);
    if (!fresh(e)) continue;
    const control = structuredClone(p);
    const empty = script.replace('prop();cairnProp();hands();', 'hands();');
    assert.notEqual(empty, script, e.key + ': prop call'); control.layers.find(l => l.id === 'npc_cel').script = empty;
    const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0 }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex: 0, noCache: true });
    let drawn = 0;
    for (let i = 0; i < 96 * 96 * 4; i += 4) if ([0, 1, 2, 3].some(k => a.rgba[i + k] !== b.rgba[i + k])) drawn++;
    assert(drawn > 40, e.key + ': visible tool (' + drawn + ')');
  }
  assert.equal(gearOn.size, 14, 'Cairnspine: headwear and prop differ'); assert.equal(inHand.size, 14, 'Cairnspine: a prop each');
  for (const n of world.zones[26].npcs) {
    const key = n.id.startsWith('travel_') ? 'travel_master' : n.id.startsWith('fisher_') ? 'fisher' : n.id.startsWith('spirit_guide_') ? 'spirit' : null;
    if (key) assert.equal(meta.npcOverrides[n.id], catalog.entries.find(e => e.key === key).design, n.id + ': shared design');
  }
  // Asterion (humans, as in the earlier art): 24 people with a drawing each. The Transmog Master, the Enchanting Master and
  // the alchemist stop borrowing another picture, and people whose earlier art differed only in colour carry different
  // things. Skin and hair keep the authored look and cloth the NPC colour. The stonewarden, the smith and the Transmog
  // Master have an authored beard; Nim Copperkite keeps the beard of the earlier named art although no look authors one.
  const asterion = world.zones[16].npcs.filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_as_'));
  assert.equal(asterion.length, 24); assert.equal(new Set(asterion.map(n => meta.npcOverrides[n.id])).size, 24, 'Asterion: a drawing each');
  const bearded = ['asterion_merchant', 'asterion_smith', 'asterion_stonewarden', 'asterion_transmog'], outfits = new Set();
  let ringed = 0;
  for (const n of asterion) {
    const key = 'as_' + n.id.replace(/^asterion_/, '');
    assert.equal(meta.npcOverrides[n.id], 'spritemaker_' + key, n.id + ': own design');
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]), who = read('client/assets/npc.txt').npcs[n.id];
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], (n.color || who.color).toLowerCase(), n.id + ': NPC cloth colour');
    assert.equal(!!made.beard, bearded.includes(n.id), n.id + ': beard');
    outfits.add(made.hat + '/' + made.prop);
    // The city's gold orbit goes round every head and leaves the eyes clear.
    const control = structuredClone(p), without = script.replace('ringsFront();extras();', 'extras();');
    assert.notEqual(without, script, key + ': orbit call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let drawn = 0, overEyes = 0;
      for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) {
        const i = (y * 96 + x) * 4;
        if ([0, 1, 2, 3].every(k => a.rgba[i + k] === b.rgba[i + k])) continue;
        drawn++; if (x >= 41 && x <= 55 && y >= 30 && y <= 34) overEyes++;
      }
      assert(drawn > 30, key + ': visible orbit (' + drawn + ')'); assert.equal(overEyes, 0, key + ': orbit over the eyes'); ringed++;
    }
  }
  assert.equal(outfits.size, 24, 'Asterion: headwear and prop differ'); assert.equal(ringed, 6 * asterion.filter(n => fresh(catalog.entries.find(v => v.design === meta.npcOverrides[n.id]))).length);
  for (const [id, key] of [['travel_asterion', 'travel_master'], ['fisher_asterion_0', 'fisher'], ['spirit_guide_17_0', 'spirit']])
    assert.equal(meta.npcOverrides[id], catalog.entries.find(e => e.key === key).design, id + ': shared design');
  // Astralhollow (humans, owner): sixteen people with a drawing each, although seven court people share one authored look and
  // NPC colour. Skin and hair keep the authored look and cloth the NPC colour; only the court keeps its drifting star motes.
  const court = ['steward', 'banker_astralhollow', 'healer', 'scholar', 'gardener', 'warden', 'trader'].map(k => 'astral_' + k);
  const astral = world.zones[12].npcs.filter(n => meta.npcOverrides[n.id]?.startsWith('spritemaker_astral_'));
  assert.equal(astral.length, 16); assert.equal(new Set(astral.map(n => meta.npcOverrides[n.id])).size, 16, 'Astralhollow: a drawing each');
  let courtiers = 0;
  for (const n of astral) {
    const e = catalog.entries.find(v => v.design === meta.npcOverrides[n.id]); assert(!e.swim, n.id + ': human');
    const script = read('scripts/spritemaker-projects/' + e.project + '.json').layers.find(l => l.id === 'npc_cel').script;
    const made = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    assert.equal(made.skin[2], n.look.skin.toLowerCase(), n.id + ': authored skin'); assert.equal(made.hairRamp[2], n.look.hair.toLowerCase(), n.id + ': authored hair');
    assert.equal(made.cloth[2], n.color.toLowerCase(), n.id + ': NPC cloth colour');
    const inCourt = court.includes(e.key); courtiers += inCourt; assert.equal(!!made.motes, inCourt, n.id + ': star motes');
  }
  assert.equal(courtiers, 7);
  // The winged folk of Heimdall's Perch keep their wings, in every idle key; the outpost people of the zone have none.
  const winged = ['warden', 'healer', 'trader', 'skadi', 'brokk', 'veleda', 'thorgrim', 'span_guide', 'span_chronicler'].map(k => 'sky_' + k);
  let feathered = 0;
  for (const e of catalog.entries.filter(e => e.key.startsWith('sky_'))) {
    const p = read('scripts/spritemaker-projects/' + e.project + '.json'), script = p.layers.find(l => l.id === 'npc_cel').script;
    assert.equal(!!JSON.parse(script.split('const N = ')[1].split(';\n')[0]).wings, winged.includes(e.key), e.key + ': wings');
    if (!winged.includes(e.key)) continue;
    const control = structuredClone(p), without = script.replace('wings();propBack();', 'propBack();');
    assert.notEqual(without, script, e.key + ': wing call'); control.layers.find(l => l.id === 'npc_cel').script = without;
    for (let frameIndex = 0; fresh(e) && frameIndex < 6; frameIndex++) {
      const a = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex }), b = renderFrame(control, { clipId: 'idle', direction: 'S', frameIndex, noCache: true });
      let outside = 0;
      for (let y = 30; y < 70; y++) for (let x = 0; x < 96; x++) { const i = (y * 96 + x) * 4;
        if (a.rgba[i + 3] && !b.rgba[i + 3]) outside++; }
      assert(outside > 100, e.key + ': visible wings (' + outside + ')'); feathered++;
    }
  }
  assert.equal(catalog.entries.filter(e => e.key.startsWith('sky_')).length, 18); assert.equal(catalog.entries.filter(e => winged.includes(e.key)).length, 9); assert.equal(feathered, 6 * catalog.entries.filter(e => winged.includes(e.key) && fresh(e)).length);
  let steady = 0, covered = 0, standing = 0;
  for (const e of catalog.entries) {
    const p = read('scripts/spritemaker-projects/' + e.project + '.json');
    if (e.spirit || !fresh(e)) continue;
    const script = p.layers.find(l => l.id === 'npc_cel').script;
    const n = JSON.parse(script.split('const N = ')[1].split(';\n')[0]);
    const walk = Array.from({ length: 8 }, (_, frameIndex) => renderFrame(p, { clipId: 'walk', direction: 'SE', frameIndex }));
    const heads = walk.map(b => sha(b.rgba.subarray(0, 48 * 96 * 4)));
    assert.equal(new Set(heads).size, 1, e.key + ': head height changes, including wrap'); steady += 8;
    assert(new Set(walk.map(b => sha(b.rgba))).size >= 6, e.key + ': static walk');
    if (['gatekeeper', 'travel_master'].includes(e.key)) {
      const b = renderFrame(p, { clipId: 'idle', direction: 'S', frameIndex: 0 });
      const pants = new Set(['#292c3d', '#45465c', '#62667e', '#9096aa'].map(c => parseInt(c.slice(1), 16)));
      for (const [a, z] of [[40, 48], [48, 57]]) {
        const centers = [];
        for (let y = 69; y <= 80; y++) {
          const xs = [];
          for (let x = a; x < z; x++) { const i = (y * 96 + x) * 4;
        if (pants.has((b.rgba[i] << 16) | (b.rgba[i + 1] << 8) | b.rgba[i + 2])) xs.push(x); }
          assert(xs.length, e.key + ': disconnected standing leg'); centers.push(xs.reduce((a, x) => a + x, 0) / xs.length);
        }
        assert(Math.max(...centers) - Math.min(...centers) <= 2, e.key + ': bent standing knee'); standing++;
      }
    }
    if (e.swim) continue;   // merfolk have no legs for a garment to cover
    if (!['robe', 'dress', 'cloak'].includes(n.coat) && !['merchant', 'fold_trader', 'salt_trader', 'apple_trader'].includes(e.key)) continue;
    for (const direction of ['S', 'SE']) for (const [clipId, c] of Object.entries(catalog.clips)) for (let frameIndex = 0; frameIndex < c.n; frameIndex++) {
      const control = structuredClone(p); control.layers.find(l => l.id === 'npc_cel').script = script.replace('leg(-1,true);leg(1,false);', '');
      assert.notEqual(control.layers.find(l => l.id === 'npc_cel').script, script);
      const actual = renderFrame(p, { clipId, direction, frameIndex }), without = renderFrame(control, { clipId, direction, frameIndex, noCache: true });
      for (let y = 67; y <= 78; y++) for (let x = direction === 'S' ? 43 : 46; x <= 53; x++) {
        const i = (y * 96 + x) * 4;
        assert.deepEqual(actual.rgba.subarray(i, i + 4), without.rgba.subarray(i, i + 4), `${e.key}/${clipId}/${direction}/${frameIndex}: legs over closed garment`);
      }
      covered++;
    }
  }
  console.log(`NPC regressions: ${catalog.entries.filter(fresh).length} of ${catalog.entries.length} designs drawn (new or changed); ${steady} steady walk heads, ${standing} straight standing legs, ${covered} garment/leg controls; old assignments, world and artwork preserved`);
})().catch(e => { console.error(e); process.exitCode = 1; });
