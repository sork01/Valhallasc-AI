// The compositor change that lets a race bring its own body, for both rebuilt races (it replaces the Mothkin-only patch).
// Writes a patched copy and a diff; installs nothing.
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
const source = fs.realpathSync('/home/serveperry/webserver/www/Valhalla/current/magesprite.js');
let code = fs.readFileSync(source, 'utf8');
const edit = (from, to) => { if (code.split(from).length !== 2) throw new Error('Anchor not unique: ' + from); code = code.replace(from, () => to); };
edit(`    mothkin: { skin: ['#776183', '#676b92', '#906d93', '#54526e'], portraitAbove: 39 },`,
  `    mothkin: { skin: ['#776183', '#676b92', '#906d93', '#54526e'], portraitAbove: 39, body: 'mothkin', over: 'wings', fall: 'mothkin' },`);
edit(`    tidekin: { skin: ['#559d86', '#448c91', '#82ad8d', '#426c70'], portraitAbove: 29 },`,
  `    tidekin: { skin: ['#559d86', '#448c91', '#82ad8d', '#426c70'], portraitAbove: 29, body: 'tidekin', over: 'tail', fall: 'mothkin', tucked: true },`);
edit(`  const isBody = part => part === 'body' || part === 'body_hat';`,
  `  const isBody = part => part === 'body' || part === 'body_hat' || part.endsWith('_body') || part.endsWith('_body_hat');
  // A race with its own body: \`<race>_body\`, \`<race>_body_hat\` (under headgear) and the race's \`over\` layer (wings or tail,
  // painted over a worn cloak), drawn on the class rig. \`fall\` names the death art worn pieces use; races may share one.
  const raceParts = race => ['body', 'body_hat', RACE_APPEARANCE[race].over];`);
edit(`      if (part === 'body_hat') continue;      // the stub figure has no hair to hide`,
  `      if (part === 'body_hat' || /_(body|body_hat|wings|tail)$/.test(part)) continue;      // the stub figure has no hair to hide`);
// The race also falls differently: its death art for every worn piece lives in \`<stem>_<race>_die.txt\`, loaded on demand.
edit(`    const traits = new Map(await Promise.all(RACIAL_ART.map(async race => [race, await loadTraits(race)])));
    return { meta, parts, ensure, traits };`,
  `    // A race with its own death: \`<stem>_<race>_die.txt\` lists a die-only atlas (8 frames x 8 facings) for each worn part, with the
    // head poses of that fall. Frames land in \`parts['<race>_die/<part>']\`, so other races keep the class's own die rows.
    const dieLists = new Map();
    const dieList = race => {
      if (!dieLists.has(race)) dieLists.set(race, fetch(url.replace(/_sprites\\.txt$/, \`_\${race}_die.txt\`)).then(r => r.ok ? r.json() : { parts: {} })
        .catch(error => { dieLists.delete(race); throw error; }));
      return dieLists.get(race);
    };
    const ensureDie = (race, part, background = false) => {
      const key = \`\${race}_die/\${part}\`;
      if (parts[key] || !meta.parts[part]) return Promise.resolve();
      let entry = loading.get(key);
      if (!entry) {
        entry = createJob(background, async slicer => {
          try {
            const list = await dieList(race), info = list.parts[part];
            if (!info) return;
            const only = { ...meta, clips: { die: { ...meta.clips.die, row0: 0 } }, headFrames: list.headFrames };
            parts[key] = await decodePart(only, bytesOf(info.bounds), await loadImages(info), slicer, part);
          } catch (error) { console.warn('Death art could not be loaded', key, error); loading.delete(key); }
        });
        loading.set(key, entry);
      } else if (!background) promote(entry);
      return entry.promise;
    };
    const traits = new Map(await Promise.all(RACIAL_ART.map(async race => [race, await loadTraits(race)])));
    return { meta, parts, ensure, ensureDie, traits };`);
edit(`      if (this.equipment.head !== 'none' && this.source.meta.parts.body_hat`,
  `      this.raceBody = RACE_APPEARANCE[look.race]?.body;
      this.raceFall = RACE_APPEARANCE[look.race]?.fall;
      if (this.raceBody) for (const slot of SLOT_ORDER) {      // death art for what is worn, fetched before it is needed
        if (this.equipment[slot] === 'none') continue;
        const part = slot + '_' + this.equipment[slot], key = this.raceFall + '_die/' + part;
        if (!this.source.parts[key]) this.source.ensureDie?.(this.raceFall, part, this.background).then(() => { if (this.source.parts[key]) this.cache.clear(); });
      }
      if (this.raceBody) for (const name of raceParts(this.raceBody)) {
        const part = this.raceBody + '_' + name;
        if (this.source.meta.parts[part] && !this.source.parts[part]) this.source.ensure?.(part, this.background).then(() => { if (this.source.parts[part]) this.cache.clear(); });
      }
      if (this.equipment.head !== 'none' && this.source.meta.parts.body_hat`);
edit(`      const traitPose = this.traits && this.meta.headFrames?.[key];`,
  `      // Until all three racial layers have arrived the class body (with the head attachments) is shown. The race falls
      // differently, so its death also waits for the death art of every worn piece: never a new fall under old equipment.
      let race = this.raceBody && raceParts(this.raceBody).every(name => this.source.parts[this.raceBody + '_' + name]) ? this.raceBody : null;
      const fallen = race && this.raceFall + '_die/';
      if (race && clip === 'die' && !chosen.slice(1).every(part => this.source.parts[fallen + part])) race = null;
      const worn = race && clip === 'die' ? new Set(chosen.slice(1)) : null;
      const overPart = race && race + '_' + RACE_APPEARANCE[race].over;
      if (race) {
        const covered = this.equipment.head !== 'none' && this.source.parts['head_' + this.equipment.head];
        chosen[0] = race + (covered ? '_body_hat' : '_body');
        chosen.splice(chosen[1]?.startsWith('cloak_') ? 2 : 1, 0, overPart);      // after the cloak, which it lies over
      }
      const cloaked = race && chosen.some(part => part.startsWith('cloak_')) ? new Uint8Array(fw * fh) : null;
      const traitPose = !race && this.traits && this.meta.headFrames?.[key];`);
edit(`        const f = this.source.parts[part][key], tie`,
  `        const f = this.source.parts[worn?.has(part) ? fallen + part : part][key], tie`);
edit(`          if (f.z[pixel] > nearest[dst]) {`,
  `          // Wings or a tail are painted on the cloak wherever the cloak is what shows, and take the cloak's depth, so
          // everything worn later meets them exactly as it meets the cloak.
          const overCloak = cloaked !== null && part === overPart && cloaked[dst] === 1;
          if (!overCloak && f.z[pixel] > nearest[dst]) {`);
edit(`          nearest[dst] = f.z[pixel];`,
  `          nearest[dst] = overCloak ? Math.min(f.z[pixel], nearest[dst]) : f.z[pixel];`);
edit(`          if (hairAt) hairAt[dst] = isBody(part)`,
  `          if (cloaked && part.startsWith('cloak_')) cloaked[dst] = 1;
          if (hairAt) hairAt[dst] = isBody(part)`);
edit(`          const tint = isBody(part) && this.tint.get(packed);`,
  `          const tint = (isBody(part) || part === overPart) && this.tint.get(packed);      // the tail is skin too`);
// In the saddle a \`tucked\` race's \`over\` layer is left out: what hangs below the saddle is cut away and would leave scraps.
edit(`  frame(clip = 'idle', dir = 0, i = 0) {`, `  frame(clip = 'idle', dir = 0, i = 0, seated = false) {`);
edit(`      const key = \`\${clip}/\${dir}/\${i}\`;
      if (this.cache.has(key)) return this.cache.get(key);`, `      const tuck = seated && !!RACE_APPEARANCE[this.look.race]?.tucked;
      const key = \`\${clip}/\${dir}/\${i}\`, stored = tuck ? key + '/seated' : key;
      if (this.cache.has(stored)) return this.cache.get(stored);`);
edit(`        chosen.splice(chosen[1]?.startsWith('cloak_') ? 2 : 1, 0, overPart);      // after the cloak, which it lies over`,
  `        if (!tuck) chosen.splice(chosen[1]?.startsWith('cloak_') ? 2 : 1, 0, overPart);      // after the cloak, which it lies over`);
edit(`      this.cache.set(key, canvas); return canvas;`, `      this.cache.set(stored, canvas); return canvas;`);
edit(`art.compose(this.frame('idle', dir, ri), `, `art.compose(this.frame('idle', dir, ri, true), `);
fs.mkdirSync('valhalla', {recursive: true});
fs.writeFileSync('valhalla/magesprite.js', code);
let diff = '';
try { execFileSync('diff', ['-u', '--label', 'a/client/magesprite.js', '--label', 'b/client/magesprite.js', source, 'valhalla/magesprite.js']); }
catch (error) { if (error.status !== 1) throw error; diff = error.stdout.toString(); }
fs.writeFileSync('valhalla/races-compositor.patch', diff);
console.log('patched', source, diff.split('\n').length, 'diff lines');
