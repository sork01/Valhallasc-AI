# SpriteMaker enemy artwork — 1.16.0 candidate

Branch `feat/spritemaker-zone-enemies`, based on `83a697bc` (1.15.16).
The owner requested installation of the new SpriteMaker enemy projects in
Greenmeadow, Emberfall Crags, Rimeveil, Gloamfen and the Undervault.
This branch prepares the client update; it has not been deployed.

## Imported artwork

| Bank | Sheets |
| --- | ---: |
| Greenmeadow slimes, including King Slime | 5 |
| Ironhide Beetle | 1 |
| Greenmeadow elites | 3 |
| Shared Ember Key guardian (Ashwarden) | 1 |
| Emberfall Crags monsters and elites | 7 |
| Rimeveil monsters and elites | 7 |
| Gloamfen monsters and elites | 7 |
| Undervault monsters and bosses | 7 |

There are 35 editable source projects and 38 sheets: the regular slime project
also supplies its saved blue, pink and yellow palette variants. Each sheet has
34 native cells. The latest saved projects include the owner's Gloamfen arm/neck
and Haldor sword-hand corrections. No artwork was redrawn during installation.

The Ashwarden is shared by the Ember Key crosses in multiple regions. Its atlas
remains neutral and the existing per-region tint still applies. Story enemies
that borrow other art, seasonal bosses, NPCs and unrelated shared-bank entries
are preserved. Collision and encounter rules are unchanged.

## Source and maintenance

`scripts/spritemaker-enemies.json` pins each native frame, anchor, clip table,
project ID/update time, palette variant and source/PNG SHA-256. Complete editable
project snapshots are in `scripts/spritemaker-projects/`; changing a project in
the app cannot silently alter this branch. The renderer used at import was
SpriteMaker `47e4efdfd179a2b342b7f5cc9dde7d39d36a28d0`.

```sh
node scripts/export_spritemaker_enemies.mjs verify
node scripts/export_spritemaker_enemies.mjs export
node scripts/export_spritemaker_enemies.mjs verify vault
node scripts/export_spritemaker_enemies.mjs verify cathedral kind:ember_firelord
```

The helper uses the local SpriteMaker engine (`SPRITEMAKER_DIR` overrides its
default location). It does not need the service or mutate editor projects.
It validates the full selection before writing and rejects renderer drift
against the pinned PNG hashes. It checks every packed cell against the source
render, empty padding cells, transparent borders, frame/anchor and timing.
Manifest updates merge only the selected kinds, including measured `tops` and
per-kind `spritemakerProjects` provenance. The existing `sprites` map also names
the new projects so source/alias readers keep working.

The nine maintained PixelFlow makers now delegate export/verify to this helper.
Their obsolete build/refresh operations refuse to overwrite the new sources;
historical drawing/preview code and source registries remain for reference.
The mixed shared/event maker keeps its six event projects and routes only the
Firelord/Ashwarden to SpriteMaker. The helper-art overlay preserves independently
authored SpriteMaker entries instead of replacing them with borrowed metadata.

For a future art revision, inspect the saved app project, import its reviewed
snapshot, update its source checksum and reviewed atlas checksum, then export
and run the affected checks. The pinned files are deliberately not refreshed
automatically from the API.

## Integration and validation

The slime loader now applies measured health-bar tops just as the other banks
do. Existing per-kind frame sizes, anchors, playback rates and east/west mirror
transforms are preserved.

- `python3 tests/spritemaker-enemies.py`: all 38 native atlases, 1,292 cells,
  attack/death sequences, tops, checksums and shared metadata; nine maker routes
  and overwrite refusals; independent guardian metadata survives two alias
  overlay runs. Ironhide's attack recovery and King Slime's final puddle each
  deliberately repeat one native key, unlike the former PixelFlow animations.
- `node scripts/export_spritemaker_enemies.mjs verify`: reproduce all installed
  PNG and manifest bytes from the pinned snapshots.
- Bounded `tests/spritemaker-enemies-ui.cjs`: all 38 production loaders and fetched
  PNG hashes, per-kind geometry, portraits, health-bar tops, idle/blink,
  locomotion, attack, hurt, death/fade and priority in both facings; 2,508
  pixel-exact compositor draws. Five kinds per page bound decoded-image memory.
- `SPRITEMAKER_BANKS=slimes MUTATE_SPRITEMAKER=1` through the same bounded runner:
  the previous green slime sheet is rejected, proving the new sheet assertion.
- Five existing per-bank art suites call the same focused browser checks; old
  PixelFlow source IDs, eye colours and pose-specific pixel counts no longer
  describe the installed artwork. Shared-art checks accept the pinned guardian
  while retaining the event checks.
- Test-selection guard, release notes, Swedish catalog and syntax checks.

Detailed output is in local `test-results/spritemaker/`. These are loader and
rendering checks; no encounter or balance test is claimed. The artwork retains
the review limitations recorded in the SpriteMaker wiki pages. The live service,
character database and public client release were not changed.

## Release and rollback

After merging or selecting this exact branch commit, use
`bash scripts/release_client.sh` to publish the client. No executable update or
restart is needed. Until that happens, the previous public release remains live.
For client rollback, select the release recorded as previous by the helper.
