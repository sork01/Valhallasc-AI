// The saved SpriteMaker projects must still show exactly what the patched compositor draws from the final atlases.
import fs from 'node:fs';
import {renderFrame} from '../../../shared/engine/renderer.js';
import {loadGame, loadCharacter, composite, poses} from './compositor.mjs';
const receipt = JSON.parse(fs.readFileSync('projects-reimagined.json')), game = loadGame({patched: true});
const FACING = ['S', 'SW', 'W', 'NW', 'N', 'NE', 'E', 'SE'];
let frames = 0, differ = 0;
for (const study of receipt.studies) {
  const sprite = await loadCharacter(game, study.job, study.gender);
  const r = await fetch('http://localhost:7784/api/call', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({op: 'project.get', params: {projectId: study.projectId}})});
  const d = await r.json(), project = d.result.project || d.result, ids = Object.fromEntries(project.clips.map(c => [c.name, c.id]));
  for (const pose of poses(sprite.meta)) {
    const want = composite(sprite, sprite.traits, pose), got = renderFrame(project, {clipId: ids[pose.clip], direction: FACING[pose.d], frameIndex: pose.i}).rgba;
    frames++; if (!want.every((v, i) => v === got[i])) differ++;
  }
}
console.log('saved projects:', receipt.studies.length, 'frames', frames, 'differ', differ);
fs.writeFileSync('saved-report.json', JSON.stringify({projects: receipt.studies.length, frames, differ}));
