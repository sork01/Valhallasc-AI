# SpriteMaker enemy artwork — 1.16.1 candidate

## The Moonwell (2026-12-01, silent update)

Owner: "do every NPC and enemy in moonwell", with sharp sprites. The seven Moonwell kinds (zone 18: Dew Moth, Lumen
Eel, Rootbell, and the bosses Tideglass Heron, Hourpetal Stag, Moonskein Weaver and the Moonwell Echo) are pinned
SpriteMaker projects, bringing the registry to 142 sheets from 139 projects and 137 sequential walk cycles. The two
manifests are kept: `moonwell.txt` (the Echo, atlas `moonwell_echo.png`) and `moonwell_garden.txt` (the other six,
atlases `moonwell_<kind>.png`), so `field.js` is unchanged. No version bump or release note. World data, stats and
draw scales are unchanged. The Moonwell has no boss helpers, and no other kind borrows these atlases.

They are drawn at the Obsidian Orrery's resolution, so each gets a new, larger native frame (clip rates stay 10 fps)
and is larger on screen than before; the bosses are in the size range of the Orrery's elites. Health-bar tops: dew_moth
78→118, lumen_eel 67→93, rootbell 50→105, tideglass_heron 74→131, hourpetal_stag 89→127, moonskein_weaver 73→132,
moonwell_echo 105→142. Idle hitboxes follow
the new silhouettes. All seven face east; the Weaver and the Echo were front views, and the Weaver's torso and four arms
face the way its mask does.

The Dew Moth, the Lumen Eel and the Echo fly (every idle, walk, attack and hurt key at least 12 px above the anchor
row). `moonwell_slime_redraw.py` (and so `make_moonwell_sprites.py` and `make_moonwell_garden_sprites.py`) exports and
verifies only the pinned sheets and refuses build and refresh. `tests/moonwell-slime-art.cjs` runs the shared
SpriteMaker contract for both banks (`MUTATE_SHEET=moonwell_<kind>.png` is the failing control). The older
`rollback_moonwell_art.py` restores pre-SpriteMaker art and was not run. Editable sources: SpriteMaker
`data/exports/moonwell-20261201/`.

Known limits: walk loops were reviewed as still keys; a few corpse and slam keys lose up to four pixel rows at the floor
line; reach near the cell's sides is folded inward by the shared model kit.

## The Drowned Cathedral (2026-11-30, silent update)

Owner: "do every NPC and enemy in the drowned cathedrals", with sharp sprites. The nineteen enemies of the three wings
(zones 10-12) are pinned SpriteMaker projects in the shared Cathedral bank, bringing the registry to 114 sheets from 111
projects and 109 sequential walk cycles. This includes the boss helpers Bound Singer and Reliquary Pearl; the Reliquary
Crab also serves as the Regent's helper. No version bump or release note. World data, stats and `field.js` draw scales are
unchanged.

All nineteen now use 176×172 frames with anchor (88,164) as their own `kindFrames` entries (the eight Cloister kinds used
the 96×96 bank frame before). They are drawn at the sharper resolution approved for Nornroot Barrow, so they are larger on
screen. Clip rates stay 6/10/12/10/8. The soft round figures with blush are replaced by hard cel bands, ink contours and
a face of their own for each kind, facing east in profile or three-quarter view. Health-bar tops: tidetemplar 64→109,
tidecantor 59→117, tideleech 29→55, choirsinger 42→90, bellkeeper 51→109, mournsister 61→115, rootabbot 65→106,
choirmother 70→130, reliccrab 61→82, reliquarypearl 56→75, pearlwidow 50→78, glasscantor 72→137, relicwarden 70→107,
coralregent 80→132, abysszealot 76→108, chainmarshal 74→119, starseraph 76→137, tidejudicator 78→122, hierophant
84→140. Idle hitboxes follow the new silhouettes.

The Bound Singer and the Tide Seraph fly (every idle, walk, attack and hurt key at least 12 px above the anchor row).
`cloister_slime_redraw.py`, `reliquary_slime_redraw.py` and `nave_slime_redraw.py` (and so `make_cathedral_sprites.py`)
export and verify only their own pinned sheets and refuse build and refresh; `boss_helper_art.py` does the same for the
two Cathedral helpers. The modules stay importable. The three old wing art suites now run the shared SpriteMaker
contract (`MUTATE_SHEET=cathedral_<kind>.png` is the failing control). The older `rollback_*` scripts restore
pre-SpriteMaker art and were not run. Editable sources: SpriteMaker `data/exports/cathedral-20261130/`.

**Facing rule.** The torso and both arms face the way the head does. The owner rejected a first pass in which the back arm
hung from the rear of a front-view torso and pointed backwards, so the body read as facing left under a head facing
right. Both shoulders now sit close together, the torso is in three-quarter view, and the far hand reaches forward or
holds the weapon (trident, maul, tuning fork, sceptre, staff, anchor chain with both hands). `facing.mjs` in the build
folder fails the rejected pass for all fourteen humanoids.

Known limits: walk loops were reviewed as still keys; some corpse, death and attack keys lose up to 3 pixel rows at the
floor line; reach near the cell's sides is folded inward by the shared model kit. The larger bosses can reach up behind
the fixed boss health bar when the hero stands right below them.

## Sharper Drowned Longship enemies (2026-11-30, silent update)

The same pass as Nornroot Barrow and the Shattered Span below, applied to the six Longship enemies after their first
SpriteMaker install. Models are about 1.65 times larger; frames, anchors, clip rates, stats and draw scales are
unchanged. Health-bar tops: crab 45→76, deckhand 52→90, lantern 88→145, cargomaw 61→107, bosun 54→94, captain 53→93.
The Bosun's three cast keys and the Captain's three strike keys reach less far, so the grapnel and anchor stay whole
inside the cell. Editable sources: SpriteMaker `data/exports/sharp-longship-20261130/`.

## Sharper Nornroot Barrow and Shattered Span enemies (2026-11-30, silent update)

Owner: these enemies were not as sharp as the Obsidian Orrery's. The models had been scaled to 0.70-0.93 to match the old
on-screen sizes; they are now about 1.65 times that (the owner chose larger on screen over the same size). Native frames,
anchors, clip rates, names, stats and `field.js` draw scales are unchanged, so the twelve enemies are larger in game.
Health-bar tops: hound 46→83, scarab 41→62, spinner 69→125, doorward 58→106, threadkeeper 59→116, fatebound 60→119,
lynx 46→83, sentinel 58→101, caster 57→119, warden 54→103, weaver 56→106, archon 58→110. Idle hitboxes follow the
silhouettes.

The shared model kit folds reach past an 18 px side margin back into the cell, and settles a standing key that ends one
or two pixels above the floor. Fallen helms, shields, the King's crown and the Sentinel's debris lie closer in. The
Threadbound Hound's gold and linen bindings are solid straps. `span-materials.py` allows Sunniva's corpse 60% of the
standing spectrum pixels (was 50%): thread pixels grow with the scale, her dropped halo blades with its square.

Editable sources: SpriteMaker `data/exports/sharp-nornroot-20261130/` and `sharp-span-20261130/`.

## The Drowned Longship (2026-11-30, silent update)

The six Longship enemies (Copperclaw Scavenger, Drowned Deckhand, Bilge Lantern, Gullveig, Bosun Brinehook and Captain
Svala) are pinned SpriteMaker projects, bringing the registry to 95 sheets from 92 projects and 90 sequential walk
cycles. They live in the shared `cathedral` bank, so only these six entries are exported (`cathedral kind:keel_...`).
Native 176×172 frames, anchor (88,164) and the bank's per-clip rates (6/10/12/10/8 fps) are unchanged. Health-bar tops
change: crab 45→46, deckhand 52→54, cargomaw 61→65, bosun 54→57, captain 53→56 (the lantern stays 88). Idle sizes stay
within a few pixels of the earlier art; the earlier figures faced the viewer, the new ones face their target in
three-quarter or side view, so idle hitboxes follow the new silhouettes. Names, stats, scales and encounter rules are
unchanged. The Longship has no boss helpers.

The Bilge Lantern is the only flyer: every living key stays at least 12 px above the anchor row, and its flame gutters
out while the rigid cage lands on its side. The Bosun's line is drawn from his fist to the grapnel's eye ring in every
key; he is rooted in game (speed 0), so his walk loop is installed but normally unseen. Captain Svala keeps both hands on
her anchor's shank, and her braid is tied in nine knots. The Cargo Maw's lid now hinges at the back, so its jaws open
toward its target.

`longship_slime_redraw.py` (and so `make_longship_sprites.py` and `dungeon_cel.py longship`) exports and verifies only
these six pinned sheets and refuses build/refresh. `tests/longship-slime-art.cjs` runs the shared SpriteMaker contract
for the six sheets. `tests/longship-materials.py` was rewritten for the new art; `MUTATE_MATERIAL=<kind>` substitutes the
living idle frame for that corpse and fails for each of the six. `rollback_longship_art.py` and `longship_slime_review.py`
belong to the PixelFlow art and were not run; to undo this batch, revert its commit. A few keys lose up to three pixel
rows at the floor line (Scavenger corpse, one Bosun cast key, four Captain keys). Editable sources: SpriteMaker
`data/exports/longship-20261130/`.

## The Shattered Span (2026-11-30, silent update)

The six Shattered Span enemies (Prism Lynx, Bifrost Sentinel, Arcane Refractor, Torstein, Sunniva and Vaelor) are pinned
SpriteMaker projects, bringing the registry to 89 sheets from 86 projects and 84 sequential walk cycles. They live in the
shared `cathedral` bank, so only these six entries are exported (`cathedral kind:span_...`). Native frames (176×172 at
(88,164); Vaelor 192×160 at (88,152)) and the bank's per-clip rates (6/10/12/10/8 fps) are unchanged. Health-bar tops
change: lynx 46→51, sentinel 58→61, caster 57→73, warden 54→63, weaver 56→64, archon 58→67. Idle hitboxes follow the
new silhouettes: standing art is 5–15% taller than before, the Refractor about 40% taller and narrower. Names, stats,
scales and encounter rules are unchanged. The Span has no boss helpers.

The Arcane Refractor is the only flyer: every living key stays at least 12 px above the anchor row, and its spirit
unravels while the solid rings settle. Sunniva's speed is 0, so her walk loop is installed but normally unseen.
`span_slime_redraw.py` (and so `make_skybridge_sprites.py` and `dungeon_cel.py skybridge`) exports and verifies only
these six pinned sheets and refuses build/refresh. `tests/span-slime-art.cjs` runs the shared SpriteMaker contract for
the six sheets (`tests/nornroot-slime-art.cjs` now names its own kinds, so the shared bank is not run twice).
`tests/span-materials.py` was rewritten for the new art; `MUTATE_MATERIAL=<kind>` substitutes the living idle frame for
that corpse and fails for each of the six. `rollback_span_art.py` (pre-SpriteMaker art) now refuses in its dry run,
because other Cathedral entries have changed since its backup; to undo this batch, revert its commit. Two keys of
Torstein's fall lose a few pixels at the floor line. Editable sources: SpriteMaker `data/exports/span-20261130/`.

## Nornroot Barrow (2026-11-30, silent update)

The six Nornroot enemies (Threadbound Hound, Graveamber Scarab, Spindle Shade, Arn, Vessa and the Unwritten King) are
pinned SpriteMaker projects, bringing the registry to 83 sheets from 80 projects and 78 sequential walk cycles. They
live in the shared `cathedral` bank, so only these six entries are exported (`cathedral kind:barrow_...`). Native
176×172 frames, anchor (88,164) and the bank's per-clip rates (6/10/12/10/8 fps) are unchanged. Health-bar tops change:
hound 46→50, scarab 41→38, spinner 69→76, doorward 58→64, threadkeeper 59→70, fatebound 60→72. Idle hitboxes follow
the new silhouettes. Names, stats, scales and encounter rules are unchanged.

The Spindle Shade is the only flyer: every living key stays at least 12 px above the anchor row, and its spirit
unravels while the solid spindle pieces fall. Vessa's speed is 0, so her walk loop is installed but normally unseen.
`nornroot_slime_redraw.py` (and so `make_nornroot_sprites.py` and `dungeon_cel.py nornroot`) exports and verifies only
these six pinned sheets and refuses build/refresh. `tests/nornroot-slime-art.cjs` now runs the shared SpriteMaker
contract for the Cathedral bank (these six and the Ashwarden). `tests/nornroot-materials.py` was rewritten for the new
art; `MUTATE_MATERIAL=<kind>` substitutes the living idle frame for that corpse and fails for each of the six.
`rollback_nornroot_art.py` restores pre-SpriteMaker art and was not run. A few Scarab and Doorward corpse keys lose up to
three pixel rows at the floor line. Editable sources: SpriteMaker `data/exports/nornroot-20261130/`.

## Astralhollow (2026-11-30, silent update)

The five Astralhollow monsters (Void Moth, Crystalwyrm, Orbit Beetle, Eclipse Dryad, Meteor Golem) and the three elites
(Cometmaw, Eclipse Queen, Orbit Warden) are pinned SpriteMaker projects (banks `astral`, `astralelites`), bringing the
registry to 70 sheets from 67 projects and 65 sequential walk cycles. Native frames, anchors and the 10 fps clip rates
are unchanged. Health-bar tops change: voidmoth 76→85, crystalwyrm 67→61, orbitbeetle 68→67, eclipsedryad 87→89,
meteorgolem 74→73, cometmaw 97→87, eclipsequeen 131→144, orbitwarden 153→161. Idle hitboxes follow the new
silhouettes. Names, stats, scales and encounter rules are unchanged.

The Void Moth flies: it stays at least 12 px above the anchor row in every living key and lands when it dies
(`tests/spritemaker-enemies.py`). The Orbit Beetle no longer rolls onto its back (owner art rule: never rotate a
creature over); its wing cases split open. The ordinary dryad wears a broken crescent eclipse, the Queen a total one.
`astral_slime_redraw.py` and `astral_elite_redraw.py` (and so `make_astral_sprites.py`) export and verify the pinned
sources and refuse build/refresh; `astral_slime_redraw` stays importable for the many later makers.
`tests/astral-slime-art.cjs` now runs the shared SpriteMaker contract for both banks. `rollback_astral_art.py` restores
pre-SpriteMaker art and was not run. The Ember Grave Cross guardian was already redrawn. A few corpse keys lose up to
three pixel rows at the floor line. Editable sources: SpriteMaker `data/exports/astralhollow-20261130/`.

Branch `feat/spritemaker-zone-enemies`, based on `83a697bc` (1.15.16).
The owner requested installation of the new SpriteMaker enemy projects in
Greenmeadow, Emberfall Crags, Rimeveil, Gloamfen and the Undervault.
This branch prepares the client update; it has not been deployed.

## Manual test server

Available at **https://gunning.se/ValhallaSprites/** from 2026-11-28.
Use the usual game login and copied characters. Test progress is independent
and never transfers back to production.

- Unit: `valhalla-sprite-test.service`, Docker bridge `172.18.0.1:8084`.
- Runtime: `/media/raid/valhallasc-data/spritemaker-enemies-test/`.
- Initial frozen client: `795127cb` (1.16.0). The walk correction updates only
  this test client's files to 1.16.1; the current commit is in the setup receipt.
- Executable: a copy of production's running executable, `f953d954`; no rebuild
  is needed for this art change. Production PID `2264282` was untouched.
- Database: consistent SQLite backup of production with all ten saved characters
  and existing accounts. Initial backup and vhost backup are in `setup-backup/`.
  Never replace this database after tester progress begins.
- Normal game rules; no debug/test flags, god mode or login notifications.
  The service has a 1.5 GiB memory cap, no swap and one CPU.

The source unit and proxy block are in `deploy/valhalla-sprite-test.service`
and `deploy/sprite-test-apache.conf`. The installed proxy block is
`www/Valhalla/sprite-test-apache.conf`, included with `IncludeOptional` directly
after the main Valhalla Include in `~/webserver/sites/000-default.conf`.
The vhost is bind-mounted into Apache; configtest and graceful reload passed.
A later public client release cannot remove this separate test Include.

Verified the HTTPS page and all 51 relevant client files (including 38 PNGs),
the HTTPS WebSocket upgrade, copied character preservation, SQLite integrity,
exact running executable and unchanged production PID/client. Detailed setup
receipt: `spritemaker-enemies-test/setup-receipt.json` (local only).

```sh
systemctl --user status valhalla-sprite-test.service
systemctl --user stop valhalla-sprite-test.service
```

When closing the test, stop only this unit and remove only its separate vhost
Include, then configtest and gracefully reload Apache. Preserve the database and
runtime for any requested follow-up. Do not restart the older fishing or
transmogrify test services.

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

## Walk correction after manual feedback

The owner reported abrupt jumping in the walk loops, visible both in the test
game and in SpriteMaker. The source poses had whole-body crouch/rise changes of
roughly 8–11 model pixels and concentrated the gait on keys 2/3/4, with startup
and settling poses elsewhere. The renderer repeated those three keys while
moving. Correct export/selector checks alone had not established good motion.

All 33 non-slime projects now have a repeating eight-key locomotion loop:
steady torso height/pitch, smaller connected hand/weapon swings, backward travel
for planted soles and lifted forward recovery. Quadrupeds and many-legged
creatures retain alternate supporting feet; hovering creatures have restrained
body movement with their wing/glide motion. The slime projects retain their
intentional hopping. Every idle, attack, hurt and death pixel is byte-identical
to `795127cb`.

The saved SpriteMaker projects were checked for intervening edits, checkpointed
as **Before steady eight-key walk correction**, updated through atomic operator
batches and then re-imported as the pinned sources. Palette, canvas, anchor,
clip counts/rates and non-walk artwork remain unchanged. The new motion is ready
for owner review; it has not received a new general artwork-quality approval.

The manifest's optional `walkCycles[kind]: true` makes the production selector
play all eight walk keys at the authored rate while the existing movement cue
is active. Its clock does not reset with each server hop. That kind returns to
idle when movement ends; it does not consume legacy landing poses. All other
kinds keep the prior hop selector. Combat/hurt/death priorities are unchanged.

`tests/spritemaker-walk.cjs` checks 2,112 consecutive selected walk keys across
launch/rise/fall snapshots, stable body transforms including the 7→0 transition,
supporting feet and backward stance travel. Both the original selector and an
original Thrall pose table are failing controls. The atlas check compares every
non-walk row with the pre-correction commit. Bounded compositor checks cover the
new full loops in both facings, in addition to the other animation states.

Native frame sheets were visually checked, and six before/after editor-loop
GIFs were prepared. Local evidence: `test-results/spritemaker-walk/`; previews are in
SpriteMaker's `data/exports/walk-correction-20261128/`.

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

## Wyrdwood (2026-11-30, silent update)

No version bump or release note (owner); the label stays 1.18.1. The seven Wyrdwood monsters and the Hanged King are now pinned SpriteMaker projects (banks `wyrd`, `wyrdelites`),
bringing the registry to 46 sheets from 43 projects and 41 sequential walk cycles. Native frames, anchors and clip
rates are unchanged; health-bar tops and idle hitboxes follow the new silhouettes. `wyrd_slime_redraw.py` and
`wyrd_elite_redraw.py` route export/verify to the pinned sources and refuse build/refresh; the first slime pass
(`wyrd_slime_v1_redraw.py`, still imported as the Painter module) may no longer overwrite the manifest. The old
`scripts/rollback_wyrd_art.py` restores pre-SpriteMaker art and was not rerun.

The game plays idle keys 0,1,2,1,0,5 (3 = blink); walk effects have a period of 4 or 8. Known art criticism: dark
against the forest ground (boar, crow, Oakhorn, Hrungnir most), weak stride reading on the troll and Hrungnir, a
gliding Wyrdweaver, and a few action/death keys clipped by some pixels at the ground line. The Empty Seat foe
`es_foe_06` standing in Wyrdwood still borrows Chained Forge art. Townsfolk: `docs/spritemaker-npcs.md`.

## Greenmeadow NPC follow-up — 1.16.2

The same branch and manual test client now include the owner's requested
26 Greenmeadow NPC redraws, scoped to 33 placements through per-person
manifest overrides. The enemy artwork and sequential walk changes remain.
See `docs/spritemaker-npcs.md` for native NPC contracts, provenance, Spirit
Guide routing, focused checks and rollback. The public game is unchanged.

## Rán's Deep (2026-11-30, silent update)

No version bump or release note; the label stays 1.18.1. The eight Deep monsters (Draugr, Lantern Angler, Moray, Siren,
Shellback, the Kraken, Hvitserk, Ghostmaw) are pinned SpriteMaker projects (bank `deep`), bringing the registry to 54
sheets from 51 projects and 49 sequential walk cycles. Frames (96x96, anchor 48,90) and clip rates are unchanged.
Health-bar tops change: draugr 70, angler 72→73, moray 36→41, siren 82→87, shellback 61→59, kraken 68→70, hvitserk
69→72, ghostmaw 42→51. Idle hitboxes follow the new silhouettes.

Angler, Siren and Ghostmaw swim: their walk is a continuous tail beat or glide and they hover, so the grounded-sole check
skips them. Moray, Draugr, Shellback, Hvitserk and the Kraken rest on the anchor row. `deep_slime_redraw.py` (and so
`make_deep_sprites.py`) exports and verifies the pinned sources and refuses build/refresh; the module stays importable
for the later makers. `tests/deep-slime-art.cjs` now runs the shared SpriteMaker contract. The shared Ember Key guardian
in the zone was already redrawn; the story foe `es_foe_08` still borrows Chained Forge art. `rollback_deep_art.py`
restores pre-SpriteMaker art and was not run. Editable sources: SpriteMaker `data/exports/rans-deep-20261130/`.

## Bifrost Reach (2026-11-30, silent update)

No version bump or release note; the label stays 1.18.1. The five Bifrost monsters (Galehound, Prism Golem, Skyray,
Hollow Einherjar, Thunderroc) and the three elites (Sköll, the Shard-King, Heimdall's Shade) are pinned SpriteMaker
projects (banks `sky`, `bifrostelites`), bringing the registry to 62 sheets from 59 projects and 57 sequential walk
cycles. Native frames, anchors and clip rates are unchanged. Health-bar tops change: galehound 62→61, skyray 50→56,
thunderroc 68→71, einherjar 83→84, prismgolem 87→85, skoll stays 80, shardking 126→128, heimdallr 109→111. Idle
hitboxes follow the new silhouettes.

The new art faces east in profile (the Golem, Einherjar, Shard-King and Heimdall's Shade were front views). The Skyray
flies: every idle, walk, attack and hurt key stays at least 12 px above the anchor row, so the grounded-sole check
skips it. Heimdall's Shade dies into rising motes and leaves its spear and horn. `bifrost_slime_redraw.py` (and so
`make_sky_sprites.py`) and `bifrost_elite_redraw.py` export and verify the pinned sources and refuse build/refresh;
`bifrost_slime_v1_redraw.py` may no longer overwrite the manifest. The modules stay importable (`deep_slime_redraw.py`
reads the Bifrost palette). `tests/bifrost-slime-art.cjs` now runs the shared SpriteMaker contract for both banks.
`rollback_bifrost_art.py` restores pre-SpriteMaker art and was not run. The shared Ember Key guardian was already
redrawn. Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker `data/exports/bifrost-20261130/`.

Known limits: the new sprites are darker than the old pastel art (Galehound and Skyray most), walk loops were reviewed
as still keys, and a few death and hurt keys lose some pixel rows at the ground line.

## The Obsidian Orrery (2026-11-30, silent update)

No version bump or release note. The six Orrery monsters (Bronze Mantis, Gearling, Orbit Seer, Chronoguard, Pendulum
Matron, Epoch Engine) and the Mainspring Wyrm are pinned SpriteMaker projects (banks `orrery`, `orreryelites`),
bringing the registry to 77 sheets from 74 projects and 72 sequential walk cycles. Native frames, anchors and clip
rates are unchanged. Health-bar tops change: bronzemantis 101→104, gearling 74→76, orbitseer 78→76, chronoguard
104→102, pendulummatron 95→98, epochengine 113→110, mainspringwyrm 93→87. Idle hitboxes follow the new silhouettes.

The new art faces east in profile or three-quarter view. The Pendulum Matron was redrawn after review so that head,
bodice, apron and both arms face the same way, with a bustle and winding key behind. The Orbit Seer flies: every idle,
walk, attack and hurt key stays at least 12 px above the anchor row, so the grounded-sole check skips it.
`orrery_slime_redraw.py` (and so `make_orrery_sprites.py`) and `orrery_elite_redraw.py` export and verify the pinned
sources and refuse build/refresh. `tests/orrery-slime-art.cjs` now runs the shared SpriteMaker contract for both
banks. `rollback_orrery_art.py` restores pre-SpriteMaker art and was not run. The raid Firelord in the zone is not
part of this. Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker `data/exports/orrery-20261130/`.

Known limits: the new sprites are darker than the old pastel art, walk loops were reviewed as still keys, and a few
death keys lose some pixel rows at the ground line.

## The Moonspore Canopy (2026-11-30, silent update)

No version bump or release note. The four Moonspore monsters (Glowcap Grazer, Silkwing, Rootlurker, Lantern Wraith)
and the three elites (Mireheart, Silver Widow, Nightbloom) are pinned SpriteMaker projects in the `moonspore` bank,
bringing the registry to 121 sheets from 118 projects and 116 sequential walk cycles. Clip rates, stats and `field.js`
draw scales are unchanged. The art is drawn at the Obsidian Orrery's resolution, so the enemies are larger in game, and
every kind has a new native frame (width x height, anchor): glowcapgrazer 184x126 (84,120), silkwing 168x150 (82,144),
rootlurker 176x140 (72,134), lanternwraith 176x150 (66,144), mireheart 192x136 (78,130), silverwidow 192x134 (86,128),
nightbloom 184x156 (74,150). Health-bar tops change: glowcapgrazer 65->108, silkwing 99->122, rootlurker 85->114,
lanternwraith 84->118, mireheart 73->107, silverwidow 63->92, nightbloom 96->121. Idle hitboxes follow the silhouettes.

All seven face east in profile or three-quarter view (the Silkwing was a front view). The Silkwing and the Lantern
Wraith fly: every idle, walk, attack and hurt key stays at least 12 px above the anchor row. The Rootlurker and the
Wraith keep torso and both arms facing the way the head does. `moonspore_slime_redraw.py` (and so
`make_moonspore_sprites.py`, whose helpers stay importable) exports and verifies the pinned sources and refuses
build/refresh. `tests/moonspore-slime-art.cjs` now runs the shared SpriteMaker contract. `rollback_moonspore_art.py`
restores pre-SpriteMaker art and was not run. Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker
`data/exports/moonspore-20261130/`.

Known limits: walk loops were reviewed as still keys, a large elite can reach up behind the fixed boss health bar when
the hero stands right below it, and a few death keys lose some pixel rows at the ground line.

## Emberwake Caldera (2026-11-30, silent update)

No version bump or release note. The four Caldera monsters (Ashback Salamander, Obsidian Glasswing, Slagjaw Burrower,
Cinderhorn Ram) and the three elites (Chainmaw, Yrsa the Living Bellows, The Uncrowned Ember) are pinned SpriteMaker
projects in the shared `cathedral` bank, bringing the registry to 128 sheets from 125 projects and 123 sequential walk
cycles. Native frame (176x172, anchor 88,164), clip rates 6/10/12/10/8, stats and `field.js` draw scales are unchanged.
The art is drawn at the Obsidian Orrery's resolution, so the enemies are larger in game; the elites, which draw at
2.4-2.8x, are kept to 107-117 px native height. Health-bar tops change: ashback 51->80, glasswing 80->143, slagjaw
49->91, cinderhorn 68->101, chainmaw 52->108, bellows 76->109, crown 71->117. Idle hitboxes follow the silhouettes.

All seven face east. The Glasswing was a front view and is now a hunter wasp in profile; it flies, every idle, walk,
attack and hurt key staying at least 12 px above the anchor row. Yrsa keeps torso and both arms facing the way her
head does; her hands are iron nozzles. Every fire goes out in death. `es_foe_25` (Shade of the Unbound King) stands
in the Caldera but borrows the raid's `cf_eldmarr` art and is not part of this. `emberwake_slime_redraw.py` (and so
`make_emberwake_sprites.py`) exports and verifies only the pinned sheets and refuses build/refresh.
`tests/emberwake-slime-art.cjs` now runs the shared SpriteMaker contract; `tests/emberwake-materials.py` checks the
new atlases. `rollback_emberwake_art.py` restores pre-SpriteMaker art and was not run. Townsfolk:
`docs/spritemaker-npcs.md`. Editable sources: SpriteMaker `data/exports/emberwake-20261130/`.

Known limits: walk loops were reviewed as still keys, a large elite can reach up behind the fixed boss health bar when
the hero stands right below it, long strikes are compressed at the frame edge, and a few keys lose some pixel rows at
the ground line.

## The Stormglass Flats (2026-12-01, silent update)

No version bump or release note. The five Stormglass enemies (Saltclaw, Stormgull, Glassray, Breaker Sentinel and The
Maelstrom Heart, bank `stormglass`) and the two newer elites (The Lamphouse Hermit and The Stormtusk, bank `stormelites`)
are pinned SpriteMaker projects, bringing the registry to 135 sheets from 132 projects and 130 sequential walk cycles.
Clip rates (10 fps), stats and `field.js` draw scales are unchanged. The art is drawn at the Obsidian Orrery's
resolution, so the enemies are larger in game, and every kind has a new native frame (width x height, anchor): saltclaw
176x120 (82,114), stormgull 176x150 (88,144), glassray 176x140 (88,134), breakersentinel 176x144 (76,138),
maelstromheart 176x132 (88,126), lamphermit 192x152 (88,146), stormtusk 192x132 (93,126). Health-bar tops change:
saltclaw 32->80, stormgull 72->118, glassray 59->123, breakersentinel 65->110, maelstromheart 62->99, lamphermit
116->125, stormtusk 39->77. Idle hitboxes follow the silhouettes.

All seven face east in profile or three-quarter view (the Sentinel, Glassray and Heart were front views). The Stormgull,
Glassray and Maelstrom Heart fly: every idle, walk, attack and hurt key stays at least 12 px above the anchor row. The
Sentinel keeps torso and both arms facing the way its head does, and now rests its anchor flukes-down so the face stays
clear; its lantern slit has no bars, and the Heart's eye is a lidded eyeball with three stitches (the earlier notes said
both could read as mouths). `es_foe_15` (Furnace Spark) stands in the zone but borrows the raid's `cf_kettil` art and is
not part of this. `stormglass_slime_redraw.py` (and so `make_stormglass_sprites.py`) and `storm_elite_redraw.py` export
and verify only the pinned sheets and refuse build/refresh. `tests/stormglass-slime-art.cjs` now runs the shared
SpriteMaker contract for both banks. `rollback_stormglass_art.py` restores pre-SpriteMaker art and was not run.
Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker `data/exports/stormglass-20261201/`.

Known limits: walk loops were reviewed as still keys, a large elite can reach past the top of the view when the hero
stands right below it, long strikes are compressed at the frame edge, and a few keys lose some pixel rows at the ground
line.

## The Prismwaste (2026-12-01, silent update)

No version bump or release note. The six Prismwaste enemies (Mirage Jackal, Shard Scarab, Glass Harrier, Prism Sentinel,
The Mirror Queen and The Sunshard, bank `prism`) and Shatterhorn (bank `prismelites`) are pinned SpriteMaker projects,
bringing the registry to 149 sheets from 146 projects and 144 sequential walk cycles. Clip rates (10 fps), stats and
`field.js` draw scales are unchanged. The art is drawn at the Obsidian Orrery's resolution, so the enemies are larger in
game, and every kind has a new native frame (width x height, anchor): miragejackal 176x128 (84,122), shardscarab 176x120
(81,114), glassharrier 176x150 (86,144), prismsentinel 176x152 (74,146), mirrorqueen 176x160 (76,154), sunshard 176x144
(86,138), shatterhorn 192x136 (90,130). Health-bar tops change: miragejackal 69->96, shardscarab 58->89, glassharrier
99->123, prismsentinel 92->113, mirrorqueen 94->127, sunshard 93->107, shatterhorn 80->109. Idle hitboxes follow the
silhouettes. Health-bar height on the 900-unit view (top x scale x 2.1): Sunshard about 60%, Mirror Queen 59%, Prism
Sentinel 49%, Glass Harrier 40%, Shatterhorn 38%, Shard Scarab 32%, Mirage Jackal 30%.

All seven face east in profile or three-quarter view (the Sentinel, Queen and Sunshard were front views). Palettes follow
the earlier art; the round eyes and blush are gone. The Glass Harrier and the Sunshard fly, as before: every idle, walk,
attack and hurt key stays at least 12 px above the anchor row. The Sentinel and the Queen keep torso and both arms facing
the way the head does. The Jackal's tail prism stays rigid along the tail (the owner rejected a floppy one in 2026-11-04).
`ember_firelord` and `es_foe_11` (Gilded Witness) stand in the zone but borrow raid art and are not part of this.
`prism_slime_redraw.py` (and so `make_prism_sprites.py`) and `prism_elite_redraw.py` export and verify only the pinned
sheets and refuse build/refresh. `tests/prism-slime-art.cjs` now runs the shared SpriteMaker contract for both banks.
`rollback_prism_art.py` restores pre-SpriteMaker art and was not run. Townsfolk: `docs/spritemaker-npcs.md`. Editable
sources: SpriteMaker `data/exports/prismwaste-20261201/`.

Known limits: walk loops were reviewed as still keys, a large elite can reach up behind the fixed boss health bar when
the hero stands right below it, long strike effects are compressed at the frame edge.

## The Cairnspine (2026-12-01, silent update)

No version bump or release note. The seven Cairnspine enemies (Scree Ferret, Stone Ibex, Slate Raven, Ridge Adder and
the elites The Cairn Behemoth, The Whitebark Titan and The Storm Condor, bank `cairn`) and the Avalanche Bear (bank
`cairnelites`) are pinned SpriteMaker projects, bringing the registry to 157 sheets from 154 projects and 152 sequential
walk cycles. Clip rates (10 fps), stats and world data are unchanged. Every kind has a new native frame (width x height,
anchor): screeferret 184x104 (88,98), stoneibex 184x136 (84,130), slateraven 176x132 (84,126), ridgeadder 192x112
(90,106), cairnbehemoth 192x164 (88,158), whitebarktitan 192x172 (84,166), stormcondor 192x172 (94,166), avalanchebear
192x144 (92,138). Health-bar tops change: screeferret 35->69, stoneibex 61->113, slateraven 63->100, ridgeadder 46->86,
cairnbehemoth 68->145, whitebarktitan 73->147, stormcondor 71->153, avalanchebear 81->107.

**Draw scales are lowered (owner's choice, 2026-12-01).** These kinds drew at far larger `field.js` scales than other
zones, so art at the Obsidian Orrery's resolution would have been taller than the screen (the Titan at 3.4 would have
stood about 116% of the 900-unit view). The owner chose lower scales, which keep the creatures near their earlier screen
size with about twice the pixel detail: screeferret 1.8->1.2, stoneibex 1.9->1.3, slateraven 1.85->1.25, ridgeadder
1.85->1.25, cairnbehemoth 3.2->1.7, whitebarktitan 3.4->1.75, stormcondor 3.5->1.65, avalanchebear 1.5->1.3. Idle
hitboxes follow the silhouettes times the scale; the ground shadow and target ring follow the scale. Server combat radii
are untouched. Health-bar height on the 900-unit view (top x scale x 2.1): Titan about 60%, Condor 59%, Behemoth 58%,
Ibex 34%, Bear 32%, Raven 29%, Adder 25%, Ferret 19%. As before this change, the top of a large elite can leave the view
when the hero stands right below it.

All eight face east. Palettes follow the earlier art; the soft dithered look is gone. The Slate Raven and the Storm Condor
fly: every idle, walk, attack and hurt key stays at least 12 px above the anchor row. The Ridge Adder has no legs and
slithers (humps run from neck to tail). The Behemoth is rigid stone and dies as a rubble slump; a stacked cairn grows
from its back. The Titan and the Behemoth keep torso and both arms facing the way the head does in every living key (the
Titan's first draft swung its near arm back in the wind-up; its build folder's `facing.mjs` now guards both). `cairn.txt` keeps its six legacy NPC kinds and atlases. `cairn_slime_redraw.py` (and so
`make_cairn_sprites.py`) and `cairn_elite_redraw.py` export and verify only the pinned sheets and refuse build/refresh.
`tests/cairn-slime-art.cjs` now runs the shared SpriteMaker contract for both banks. `rollback_cairn_art.py` restores
pre-SpriteMaker art and was not run. The Thunderheart dungeon behind the Cairnspine's gate is a separate zone and is not
part of this. Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker `data/exports/cairnspine-20261201/`.

Known limits: walk loops were reviewed as still keys; long strike effects are compressed at the frame edge.

## Frostwake Shelf (2026-12-01, silent update)

No version bump or release note. The seven Frostwake enemies (Snow Hare, Ice Otter, Frost Heron, Glacier Crab, The Bell
Mammoth, The Aurora Manta and The Crevasse Leviathan, bank `frostwake`) are pinned SpriteMaker projects. Clip rates
(10 fps) and stats are unchanged. The art is drawn at the Obsidian Orrery's resolution with a new native frame per kind
(width x height, anchor): snowhare 160x128 (76,122), iceotter 176x104 (86,98), frostheron 184x144 (78,138), glaciercrab
192x128 (86,122), bellmammoth 192x176 (92,170), auroramanta 192x168 (96,162), crevasseleviathan 192x172 (90,166).

**The owner chose lower `field.js` draw scales** for this zone, so the sharper art does not overflow the view: snowhare
1.8->1.3, iceotter 1.8->1.35, frostheron 1.85->1.2, glaciercrab 1.85->1.25, bellmammoth 3.1->1.8, auroramanta 3.2->1.8,
crevasseleviathan 3.45->1.9. Client click areas follow the new silhouettes; server combat sizes are unchanged. Health-bar
tops change: snowhare 70->107, iceotter 42->66, frostheron 84->127, glaciercrab 53->97, bellmammoth 75->123, auroramanta
84->146, crevasseleviathan 98->141.

All seven face east in profile or three-quarter view. Palettes follow the earlier art; the round eyes are gone. The
Aurora Manta flies, as before: every idle, walk, attack and hurt key stays at least 12 px above the anchor row. The six
NPC entries sharing `frostwake.txt` are unchanged, and `es_foe_22` stands in the zone but borrows raid art.
`frostwake_slime_redraw.py` (and so `make_frostwake_sprites.py`) exports and verifies only the pinned sheets and refuses
build/refresh. `tests/frostwake-slime-art.cjs` now runs the shared SpriteMaker contract. `rollback_frostwake_art.py`
restores pre-SpriteMaker art and was not run. Townsfolk: `docs/spritemaker-npcs.md`. Editable sources: SpriteMaker
`data/exports/frostwake-20261201/`.

With this batch the registry holds 164 sheets from 161 projects and 159 sequential walk cycles. Health-bar height on the
900-unit view (top x scale x 2.1): Leviathan about 62%, Aurora Manta 61%, Bell Mammoth 52%, Frost Heron 36%, Snow Hare
32%, Glacier Crab 28%, Ice Otter 21%.

Known limits: with the hero just below the Leviathan its health bar leaves the top of the view (the earlier art stood
about 79% high); walk loops were reviewed as still keys; long strike effects are compressed at the frame edge.

## Sunward Vale (2026-12-01, silent update)

Owner: "do every npc and enemy in sunward vale", with sharp sprites. The Meadow Hare, Sunback Snail, Brush Fox, Spadeclaw
Badger and the elites Old Honeyjaw, The Wicker Warden and Harrow Ox are pinned SpriteMaker projects in the `sunward` and
`sunwardelites` banks, bringing the registry to 171 sheets from 168 projects and 166 sequential walk cycles. No version
bump or release note. World data and stats are unchanged. The three older villager entries in `sunward.txt` are untouched.

The enemies are drawn at the Obsidian Orrery's resolution, so each gets a new native frame with 10 fps clips: meadowhare
176×128 (84,122), sunbacksnail 176×128 (84,122), brushfox 184×128 (92,122), spadebadger 184×120 (90,114), honeyjaw
192×172 (90,166), wickerwarden 192×172 (78,166), harrowox 192×144 (96,138). All seven face east and walk on the ground.
Health-bar tops: hare 70→106, snail 47→98, fox 53→88, badger 40→61, Honeyjaw 80→150, Warden 91→156, Harrow Ox 65→86.

**Draw scales (owner's choice).** At the earlier `field.js` scales the Warden would have stood about 102% of the 900-unit
view and Honeyjaw 93%. The owner chose lower scales: hare 1.45→1.15, snail 1.45→1.15, fox 1.8→1.3, badger 1.9→1.4,
Honeyjaw 2.65→1.55, Warden 2.8→1.7. The Harrow Ox stays at 1.5. Health-bar heights are about: Warden 62%, Honeyjaw 54%,
Harrow Ox 30%, hare 28%, snail 25%, fox 26%, badger 20%.

The Warden and Honeyjaw keep torso and both arms facing the head's way in every living key (the build models refuse a
hand that trails behind its shoulder). The legless Sunback Snail glides on a rippling sole. The Meadow Hare lopes with
its forepaws walking in turn, so one forefoot is always planted. The old `sunward_slime_redraw.py`,
`sunward_elite_redraw.py` and `make_sunward_sprites.py` routes now export and verify only the pinned sheets and refuse
build/refresh. `sunward-slime-art` runs the shared SpriteMaker contract. Editable sources and review page: SpriteMaker
`data/exports/sunward-20261201/`.

## The Ribbonwild (2026-12-01, silent update)

Owner: "do every NPC and enemy in ribbonwild", with sharp sprites. The Ribbon Gecko, Balloon Beetle, Painted Macaw,
Jesterling and the elites The Parade Gryphon, The Masquerade Colossus and The Whorlshell are pinned SpriteMaker projects
in the `ribbonwild` and `ribbonelites` banks, bringing the registry to 178 sheets from 175 projects and 173 sequential
walk cycles. No version bump or release note. World data and stats are unchanged, and the three older villager entries in
`ribbonwild.txt` are untouched. `es_foe_17` stands in the zone but borrows raid art.

The enemies are drawn at the Obsidian Orrery's resolution, so each gets a new native frame with 10 fps clips (width x
height, anchor): ribbongecko 192x104 (88,98), balloonbeetle 168x156 (78,150), paintedmacaw 168x136 (78,130), jesterling
168x144 (74,138), paradegryphon 192x170 (88,164), maskcolossus 192x172 (84,166), whorlshell 192x160 (92,154). Health-bar
tops: gecko 31->65, beetle 90->140, macaw 68->110, jesterling 76->115, gryphon 73->139, colossus 88->165, whorlshell
76->123.

**Draw scales (owner's choice).** At the earlier `field.js` scales the Colossus would have stood about 115% of the
900-unit view and the Gryphon 87%. The owner chose lower scales: gecko 1.65->1.15, beetle 1.8->1.25, macaw 1.75->1.2,
jesterling 1.7->1.2, gryphon 2.7->1.65, colossus 3.0->1.65. The Whorlshell stays at 1.5. Health-bar height on the view
(top x scale x 2.1): Colossus about 64%, Gryphon 54%, Whorlshell 43%, Beetle 41%, Jesterling 32%, Macaw 31%, Gecko 17%.

All seven face east. Palettes follow the earlier art. Only the Balloon Beetle flies: every idle, walk, attack and hurt
key stays at least 12 px above the anchor row. The legless Whorlshell creeps on a rippling sole. The Jesterling and the
Colossus keep torso and both arms facing the head's way (their build folder's `facing.mjs` guards it).
`ribbonwild_slime_redraw.py` (and so `make_ribbonwild_sprites.py`) and `ribbon_elite_redraw.py` export and verify only
the pinned sheets and refuse build/refresh. `ribbonwild-slime-art` runs the shared SpriteMaker contract.
`rollback_ribbonwild_art.py` restores pre-SpriteMaker art and was not run. Townsfolk: `docs/spritemaker-npcs.md`.
Editable sources and review page: SpriteMaker `data/exports/ribbonwild-20261201/`.

Known limits: walk loops were reviewed as still keys; long strike effects are compressed at the frame edge; with the hero
right below the Colossus its crown can leave the view.

## The Tanglecrown (2026-12-01, silent update)

Owner: "do every npc and enemy in tanglecrown", with sharp sprites. The Orchid Mantis, Canopy Glider, Blackwater Caiman,
Drum Gorilla and the elites The Jade Anaconda, The Crown Jaguar and Hollowroot Centipede are pinned SpriteMaker projects
in the `tanglecrown` and `tangleelites` banks, bringing the registry to 185 sheets from 182 projects and 180 sequential
walk cycles. No version bump or release note. World data and stats are unchanged, as are the three older villager entries
in `tanglecrown.txt`. `es_foe_18` keeps its borrowed raid art. The Rain Crown dungeon is a separate zone and was not done.

The enemies are drawn at the Obsidian Orrery's resolution, so each gets a new native frame with 10 fps clips:
orchidmantis 184×148 (84,142), canopyglider 184×172 (92,166), poolcaiman 192×88 (100,82), drumgorilla 192×156 (92,150),
jadeanaconda 192×152 (94,146), crownjaguar 192×136 (90,130), rootcentipede 192×156 (96,150). All face east. The Canopy
Glider flies (every living key stays at least 12 px above the floor and it falls to the ground when it dies). The
Anaconda slithers with a wave along its coils. Health-bar tops: mantis 85→120, glider 87→144, caiman 24→51, gorilla
71→116, Anaconda 63→122, Jaguar 53→102, Centipede 79→125.

**Draw scales (owner's choice).** Asked with a picture of the Jaguar and the Gorilla: at the earlier `field.js` scales the
Jaguar would have stood about 73% of the 900-unit view and the Gorilla 55%. The owner chose lower scales: mantis 1.8→1.3,
glider 1.85→1.15, caiman 2.0→1.2, gorilla 2.0→1.35, Anaconda 2.85→1.5, Jaguar 3.1→1.75, Centipede 1.5→1.2. The picture
showed the Jaguar's and the Gorilla's values; the other five were chosen afterwards to keep about the earlier screen
size. Health-bar heights on the view (earlier in brackets): Anaconda 43% (42), Jaguar 42% (38), glider 39% (38),
Gorilla 37% (33), mantis 36% (36), Centipede 35% (28), caiman 14% (11).

The Drum Gorilla, Orchid Mantis and Canopy Glider keep the torso and both arms facing the head's way in every living key
(the build models refuse a hand that trails behind its shoulder). The old `tanglecrown_slime_redraw.py`,
`tangle_elite_redraw.py` and `make_tanglecrown_sprites.py` routes now export and verify only the pinned sheets and refuse
build/refresh. `tanglecrown-slime-art` runs the shared SpriteMaker contract. Editable sources and review page:
SpriteMaker `data/exports/tanglecrown-20261201/`.

Known limits: a few mid-fall keys and corpses are clipped 3–6 px at the floor (mantis, glider, caiman, Jaguar); walk
loops were reviewed as still keys; the longest strike and death poses are compressed at the frame sides.

## Veyrroot (2026-12-01, silent update)

Owner: "do every NPC and enemy in veyrroot", with sharp sprites; Veyrroot Canopy and Veyrroot Heartwood both (owner's
answer). The Sap Beetle, Lantern Hornet, Moss Lemur, Bark Mimic and the elites the Lantern Queen, Heartbark Colossus and
Amber Sap Golem are pinned SpriteMaker projects in the `worldheart` and `veyrelites` banks, bringing the registry to
192 sheets from 189 projects and 187 sequential walk cycles. The Heartwood has no enemies. No version bump or release
note. World data and stats are unchanged, as are the four older `heart_*` villager entries in `worldheart.txt`.

The enemies are drawn at the Obsidian Orrery's resolution, so each gets a new native frame with 10 fps clips:
sapbeetle 176×112 (82,106), mosslemur 176×144 (86,138), barkmimic 168×144 (78,138), lanternhornet 168×162 (82,156),
lanternqueen 192×172 (96,166), barkcolossus 192×172 (84,166), ambergolem 192×172 (88,166). All face east. The Lantern
Hornet and the Lantern Queen fly (every living key stays at least 12 px above the floor and they fall when they die).
Health-bar tops: beetle 81, lemur 112, mimic 112, hornet 141, Queen 162, Colossus 144, Golem 138. The `worldheart`
loader in `field.js` now applies manifest tops (it ignored them before).

**Draw scales (owner's choice).** Asked with a picture of all seven at both settings, the owner chose lower scales:
beetle 1.7→1.2, lemur 1.7→1.2, mimic 2.0→1.25, hornet 1.65→1.15, Queen 1.5→1.35; the Colossus and Golem stay 1.5.
Health-bar heights on the 900-unit view (earlier in brackets): Queen 51% (42), Colossus 50% (46), Golem 48% (44),
hornet 38% (35), mimic 33% (43), lemur 31% (36), beetle 23% (36).

The Colossus and Golem keep the torso and both arms facing the head's way in every living key (the build models refuse a
far hand that trails behind its shoulder). `make_worldheart_sprites.py` and `veyr_elite_redraw.py` now export and verify
only the pinned sheets and refuse build/refresh. Editable sources and size picture: SpriteMaker
`data/exports/veyrroot-20261201/`.

Known limits: two mid-fall Colossus keys are clipped 3 px at the floor; walk loops were reviewed as still keys; with the
hero just below one of the three elites its head and health bar can leave the view (seen in game for the Golem).

## The Yearwheel (2026-12-01, silent update)

Seventeen new native enemy sheets (banks `yearwheel` and `yearwheelelites`, east only, 10 fps): Brook Newt, Sun Darter,
Acorn Mimic, Snow Stoat, Bloom Tortoise, Petal Chimera, Rain Seraph, Glass Lion, Sunwheel, Fire Phoenix, Lantern Owl,
Harvest Reaper, Amber Mantis, Rime Saber, Snow Giant, Longnight Wyrm and the Equinox Stag. The eight `year_*` villager
entries in `yearwheel.txt` are unchanged. The Rain Seraph, Sunwheel, Fire Phoenix and Lantern Owl fly (at least 12 px
above the floor in living keys). That makes 209 enemy sheets from 206 projects and 204 walk cycles.

The art is drawn at Orrery resolution, so each kind has its own larger frame. The owner chose (2026-12-01, from a picture
of the Rime Saber, which would fill 66% of the view height at 3.1) to keep each about its earlier size on screen, so
`field.js` draw scales are per kind: newt 1.1, darter 1.05, mimic 1.05, stoat 0.95, tortoise 1.8, chimera 1.85,
seraph 1.7, lion 1.45, sunwheel 1.8, phoenix 1.7, owl 1.75, reaper 1.7, mantis 1.65, saber 1.5, giant 1.65, wyrm 1.4,
stag 1.35 (before: regulars 1.8, bank elites 3.1, stag 1.5). The loaders now ask for `?v=sm1` so a browser never shows
the earlier sheets. `yearwheel_slime_redraw.py` and `year_elite_redraw.py` export the pinned sheets and refuse
build/refresh; `rollback_yearwheel_art.py` refuses the new manifest. Editable sources: SpriteMaker
`data/exports/yearwheel-20261201/` (build kit in `build/`).

## The Eye Below (2026-12-01, silent update)

Six enemies of zone 29 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Silt Drifter, Veil Adept, Glassjaw Lurker, The Lenswarden, The Undertide Sibyl and The
Unblinking Eye. The Drifter and the Eye fly (at least 12 px above the floor in living keys). The torso and both arms of
the Adept, the Lenswarden and the Sibyl face the way the head does. That makes 215 enemy sheets from 212 projects and
210 walk cycles.

The art is drawn at the sharper dungeon resolution. **Draw scales (owner's choice, from a picture):** the three bosses
draw below the bank's `stats × 0.72` rule, Lenswarden 1.58→1.25, Sibyl 1.58→1.25, Unblinking Eye 1.94→1.35 (one line in
`field.js`; stats and the server are unchanged). The regulars keep their scales and so stand about 1.7 to 2.5 times
taller on screen than before. `eye_slime_redraw.py` exports and verifies only the pinned sheets and refuses
build/refresh; `eye-slime-art` runs the shared SpriteMaker contract. Editable sources: SpriteMaker
`data/exports/eye-below-20261201/` (build kit in `build/`).

## The Elder Hollow (2026-12-01, silent update)

Six enemies of zone 30 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Thornling, Lantern Moth, Barkguard, The Knotted Gatekeeper, The Pollen Matron and Heart of
the Elder. The Moth flies (at least 12 px above the floor in living keys). The torso and both arms of the Barkguard,
Gatekeeper and Matron face the way the head does. The zone has no boss helpers and no other kind borrows these six
atlases. That makes 221 enemy sheets from 218 projects and 216 walk cycles.

The art is drawn at the sharper dungeon resolution. **Draw scales (owner's choice, from an in-game picture of the
Heart):** the three bosses draw below the bank's `stats × 0.72` rule, Gatekeeper 1.58→1.25, Matron 1.51→1.25, Heart
2.02→1.50 (one line in `field.js`; stats and the server are unchanged). The regulars keep their scales and so stand
about 1.6 to 2.8 times taller on screen than before (the Moth the most). `elder_slime_redraw.py` exports and verifies
only the pinned sheets and refuses build/refresh; `elder-slime-art` runs the shared SpriteMaker contract and checks the
six draw scales. Editable sources: SpriteMaker `data/exports/elder-hollow-20261201/` (build kit in `build/`).


## The Seed Vault (2026-12-01, silent update)

Eight enemies of zone 33 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164)
and clip rates 6/10/12/10/8): Awakened Seedling, Amberwing Moth, Heartroot Guard, Warden of Rings, The Germinator,
Heart of the Worldseed and the two Worldseed boss adds, Worldseed Seed and Bloom Treant. The adds have their own sheets,
and `boss_helper_art.py` now pins them with the Cathedral two, so the old helper maker cannot rebuild over them. The
Seedling and Moth fly (at least 12 px above the floor in living keys). The torso and both arms of the Guard, Warden,
Seed and Treant face the way the head does. That makes 229 enemy sheets from 226 projects and 224 walk cycles.

The art is drawn at the sharper dungeon resolution. The earlier sheets were almost one golden tan, so identity colours
are kept but spread in value: golden husk against dark russet ridges, pale wood faces, bright leaf. **Draw scales
(owner's choice, from an in-game picture):** five draw below the bank's `stats × 0.72` rule, Heart of the Worldseed
1.98→1.25, Germinator 1.58→1.20, Warden of Rings 1.51→1.20, Heartroot Guard 1.30→1.00, Bloom Treant 1.44→1.05 (one line
in `field.js`; stats and the server are unchanged). The Seedling, Moth and Worldseed Seed keep their scales and so stand
about twice as tall on screen as before. `seedvault_slime_redraw.py` exports and verifies only the pinned sheets and
refuses build/refresh; `seedvault-slime-art` runs the shared SpriteMaker contract and checks the eight draw scales.
`tests/seedvault-materials.py` was rewritten for the new art; `MUTATE_MATERIAL=<kind>` substitutes the living idle frame
for that corpse and fails for each of the eight. Editable sources: SpriteMaker `data/exports/seed-vault-20261201/`
(build kit in `build/`).
## Temple of the Rain Crown (2026-12-01, silent update)

Six enemies of zone 32 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Crowned Droplet, Jade Rain Oracle, Monsoon Guard, Keeper of the Floodgate, Sibyl of the Rain
and The Rain Crown. The Droplet, the Sibyl and the Rain Crown fly (at least 12 px above the floor in living keys). The
torso and both arms of the Oracle, Guard, Keeper and Sibyl face the way the head does. The zone has no boss helpers and
no other kind borrows these six atlases. That makes 235 enemy sheets from 232 projects and 230 walk cycles.

The art is drawn at the sharper dungeon resolution. **Draw scales (owner's choice, from an in-game picture):** the
Monsoon Guard and the three bosses draw below the bank's `stats × 0.72` rule, Guard 1.30→1.0, Keeper 1.51→1.35, Sibyl
1.58→1.2, Rain Crown 1.98→1.3 (one line in `field.js`; stats and the server are unchanged). The Droplet and Oracle keep
their scales and so stand about 2.1 and 2.3 times taller on screen than before. A boss's head can still pass behind the
fixed boss health bar when the hero stands just below it. `raincrown_slime_redraw.py` exports and verifies only the
pinned sheets and refuses build/refresh. Editable sources: SpriteMaker `data/exports/rain-crown-20261201/` (build kit in
`build/`).


## The Sunken Astrolabe (2026-12-01, silent update)

Six enemies of zone 34 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Brass Gearling, Fallen Starling, Orrery Sentinel, Meridian Warden, The Lost Navigator and Axis
of the Buried Sky. The Starling and the Axis fly (at least 12 px above the floor in living keys). The torso and both arms
of the Sentinel, Warden and Navigator face the way the head does. The Axis's ring arcs pass outside its face. The zone has
no boss helpers and no other kind borrows these six atlases. That makes 241 enemy sheets from 238 projects and 236 walk
cycles.

The art is drawn at the sharper dungeon resolution. **Draw scales (owner's choice, from a size comparison picture):** five
draw below the bank's `stats × 0.72` rule, Starling 1.08→0.95, Sentinel 1.30→1.05, Warden 1.58→1.2, Navigator
1.66→1.3, Axis 2.02→1.35 (one line in `field.js`; stats and the server are unchanged). The Gearling keeps 0.9 and so
stands about twice as tall on screen as before. A large enemy's head can still pass behind the fixed boss health bar when
the hero stands just below it. `astrolabe_slime_redraw.py` exports and verifies only the pinned sheets and refuses
build/refresh. Editable sources: SpriteMaker `data/exports/sunken-astrolabe-20261201/` (build kit in `build/`).
## The Blooming Labyrinth (2026-12-01, silent update)

Six enemies of zone 36 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Glasspetal Spore, Prismwing Moth, Vineglass Guardian, Thornkeeper, Petal Mirror and Heart of
the Labyrinth. The Spore, the Moth, the Mirror and the Heart fly (at least 12 px above the floor in living keys). The
torso and both arms of the Guardian and the Thornkeeper face the way the head does. The zone has no boss helpers and no
other kind borrows these six atlases. The Heart's four orbiting prisms stand for its Prism Bounce. That makes 247
enemy sheets from 244 projects and 242 walk cycles.

The art is drawn at the sharper dungeon resolution. **Draw scales (owner's choice, from a comparison picture):** all six
draw below the bank's `stats × 0.72` rule, Spore 0.94→0.8, Moth 1.12→0.85, Guardian 1.37→1.05, Thornkeeper 1.76→1.35,
Mirror 1.73→1.25, Heart 2.23→1.35 (one line in `field.js`; stats and the server are unchanged). Visible art still stands
about 1.4 (Guardian) to 2.25 (Spore) times taller on screen than before. `blooming_slime_redraw.py` exports and verifies
only the pinned sheets and refuses build/refresh. Editable sources: SpriteMaker `data/exports/blooming-20261201/` (build
kit in `build/`).

## The Solar Crucible (2026-12-01, silent update)

Seven enemies of zone 37 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Cinderling, Sunmoth, Crucible Guard, Ashwarden, The Heliomancer, Heart of the Crucible and the
Heart's boss add, Cinder of the Crucible. The Sunmoth and the Heart fly (at least 12 px above the floor in living keys).
The torso and both arms of the Guard, the Ashwarden, the Heliomancer, the Cinder and the Cinderling face the way the head
does. The Heart's fin wheel turns a quarter over its walk clip: gold and obsidian fins alternate, so a smaller turn would
snap at the loop. The Cinder sleeps as an ambusher until Twin Suns wakes it and has its own atlas (its map entry says
`art: heart` but names no `artFrom`); `boss_helper_art.py` pins it. That makes 254 enemy sheets from 251 projects
and 249 walk cycles.

The art is drawn at the sharper dungeon resolution on cool dark bodies (blue-black iron, obsidian, basalt) so the fire and
gold sit on the warm vault floor. **Draw scales (owner's choice, from a comparison picture, "fit on screen"):** all seven
draw below the bank's `stats × 0.72` rule, Cinderling 0.97→0.85, Sunmoth 1.12→0.95, Guard 1.37→1.15, Ashwarden 1.76→1.3,
Heliomancer 1.73→1.3, Heart 2.23→1.4, Cinder 2.16→1.35 (one line in `field.js`; stats and the server are unchanged). Visible
art still stands about 1.4 (Cinder) to 2.2 (Sunmoth) times taller on screen than before. `crucible_slime_redraw.py`
exports and verifies only the pinned sheets and refuses build/refresh. Editable sources: SpriteMaker
`data/exports/solar-crucible-20261201/` (build kit in `build/`).

## The Thunderheart Gate (2026-12-01, silent update)

Six enemies of zone 35 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Forked Spark, Stormglass Ray, Slatebound Guard, Storm Conductor, The Thunder Bastion and Heart
of the Stormgate. The Spark, the Ray and the Heart fly (at least 12 px above the floor in living keys). The torso and both
arms of the Guard, Conductor and Bastion face the way the head does. The zone has no boss helpers and no other kind
borrows these six atlases. That makes 260 enemy sheets from 257 projects and 255 walk cycles.

The art is drawn at the sharper dungeon resolution, with lightning as filled zigzag shapes instead of thin lines.
**Draw scales (owner's choice, from an in-game picture):** the Slatebound Guard and the three bosses draw below the bank's
`stats × 0.72` rule, Guard 1.33→1.0, Conductor 1.66→1.35, Bastion 1.84→1.35, Heart 2.16→1.55 (one line in `field.js`;
stats and the server are unchanged). The Spark and Ray keep their scales, so their visible art stands about 2.6 and 1.5
times taller on screen than before (the lowered four about 1.4 to 1.6 times). `thunderheart_slime_redraw.py` exports and verifies only the pinned sheets and refuses build/refresh.
Editable sources: SpriteMaker `data/exports/thunderheart-20261201/` (build kit in `build/`).


## Near shoulder and arm of the humanoid models (2026-12-01)

Eleven humanoid dungeon enemies (Crucible Guard, Ashwarden, Heliomancer, Cinderling, Orrery Sentinel, Meridian Warden, Vineglass Guardian, Thornkeeper, Slatebound Guard, Storm Conductor, Thunder Bastion) were redrawn so the character's right (near) shoulder moves with the arm and the elbow bends naturally. In the shared rig, `arm()` picks the near elbow below the shoulder-to-hand line (`elbowBelow`), the near shoulder root rolls 20% of the way to the hand (`armRoot`), and the shoulder piece is centred on that root through `padAt()` and drawn right after the arm, before the weapon. Far arms and death heaps are unchanged. `tests/spritemaker-arms.cjs` reads each living key's drawn arm back through a probe and asserts the elbow side, that the piece sits on the root and that the shoulder moves (`MUTATE_ARMS=elbow|roll|pad` must fail). Only these 11 kinds were re-exported.
## The Black Hour Foundry (2026-12-01, silent update)

Six enemies of zone 44 in the shared `cathedral` bank (east only; native 176×172 with anchor (88,164), the Pendulum Breaker
192×160 with anchor (76,152), clip rates 6/10/12/10/8): Kilnback Hauler, Pendulum Breaker, Coil Cathedral, Vark the
Twelve-Ton Bell, Iona the Mistress of the Dead Current and The Thirteenth Hour. Coil Cathedral and Iona hover (at least 12 px
above the floor in living keys). The torso and both arms of the Hauler, Breaker, Vark, Iona and the Hour face the way the
head does. The zone has no boss helpers and no other kind borrows these six atlases. That makes 266 enemy sheets from
263 projects and 261 walk cycles.

The art is drawn at the sharper dungeon resolution in black foundry iron, null violet casing, brass and acid yellow with
cyan and violet current, all in a few bold two-tone shapes (a second, darker value family so violet never sits on violet).
**Draw scales:** about twice as tall as the old art, so each kind draws below the old `null_` 1.9 / 2.6 rule and keeps about
its old size on screen: null_hauler 1.0, null_breaker 1.0, null_coil 0.9, null_bell 1.3, null_conductor 1.2, null_hour 1.3 (one line in `field.js`; stats and the server are
unchanged). `foundry_slime_redraw.py` exports and verifies only the pinned sheets and refuses build/refresh.
Editable sources: SpriteMaker `data/exports/blackhour-20261201/` (build kit in `build/`).


## The Amber Archive (2026-12-01, silent update)

Seven enemies of zone 38 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Living Page, Script Moth, Archive Sentinel, The Curator, The Living Chronicle, The Last Memory and
the Last Memory's Amber Stasis add, the Amber Cocoon. The Page, the Moth, the Chronicle and the Last Memory fly (at least
12 px above the floor in living keys). The torso and both arms of the Sentinel and the Curator face the way the head does.
The Cocoon sleeps as an ambusher until Amber Stasis wakes it; it has its own atlas and `boss_helper_art.py` pins it. That
makes 273 enemy sheets from 270 projects and 268 walk cycles.

The art is drawn at the sharper dungeon resolution on cool dark bodies (indigo plate, oxblood leather, violet spirit) with
amber, brass and paper as accents, because the Archive floor is warm tan. **Draw scales (owner's choice, from a comparison
picture, "fit on screen"):** all seven draw below the bank's `stats × 0.72` rule, Page 0.94→0.8, Moth 1.08→0.85, Sentinel
1.37→1.1, Curator 1.8→1.25, Chronicle 1.73→1.6, Last Memory 2.23→1.4, Cocoon 1.15→0.95 (one line in `field.js`; stats and the
server are unchanged). The Chronicle's new art is only 86 px tall, so its scale falls least. `amber_slime_redraw.py` exports
and verifies only the pinned sheets and refuses build/refresh. Editable sources: SpriteMaker
`data/exports/amber-archive-20261201/` (build kit in `build/`).

## The Silent Solstice (2026-12-01, silent update)

Six enemies of zone 39 in the shared `cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and
clip rates 6/10/12/10/8): Whispering Flurry, Night Owl, Rime Guard, The Frost Watcher, Harbinger of Night and Heart of
the Longest Night. The Flurry, the Harbinger and the Heart fly (at least 12 px above the floor in living keys). The torso
and both arms of the Rime Guard, The Frost Watcher and the Harbinger of Night face the way the head does and their near
shoulder is drawn through `padAt()`. The zone has no boss helpers and no other kind borrows these six atlases. That
makes 279 enemy sheets from 276 projects and 274 walk cycles.

The art is drawn at the sharper dungeon resolution in midnight navy plate and plumage, glacier ice, packed snow, candle
gold and dusk violet, all in bold two-tone shapes. **Draw scales (owner's choice, from a comparison picture, "fit on
screen"):** all six draw below the bank's `stats × 0.72` rule: solstice_flurry 0.62, solstice_owl 0.75, solstice_guard 0.9, solstice_watcher 1.15, solstice_harbinger 1.15, solstice_heart 1.35 (one
line in `field.js`; stats and the server are unchanged). `solstice_slime_redraw.py` exports and verifies only the pinned
sheets and refuses build/refresh. Editable sources: SpriteMaker `data/exports/solstice-20261201/` (build kit in `build/`).
## The Chained Forge (2026-12-01, silent update; redrawn the same day after "soulless" feedback)

Fifteen enemies of the level-99 raid (zone 46) in the shared `cathedral` bank (east only; native 176×172 with anchor (72,164),
unchanged because the Empty Seat shades borrow Kettil's and Eldmarr's atlases; clip rates 6/10/12/10/8): the four pack kinds
(Slaghammer Brute, Ventspitter Crawler, Crucible Channeler, Obsidian Bulwark), the Numbered Ingot and the ten Wardens (Kettil
Linkbearer, Ysolt Bellowsmaid, Hallgrim Anvilhand, Sigrun Slagmother, Dagfinn Tongsbearer, Thorbjörg Quenchwife, Ragnhild
Cinderfoot, Orm Ashwalker, Hildr Lastlink and Eldmarr the Ember-Lord). The Channeler hovers (at least 12 px above the floor in
living keys); the Ingot never moves and its walk is only a faint rocking. Torso and both arms of every humanoid face the way the
head does. That makes 294 enemy sheets from 291 projects and 289 walk cycles.

The first pass (grey iron, small faces, plain props) was rejected by the owner as soulless and not epic. The second pass was drawn in profile and rejected again ("I don't want side view; look at the Sunken Astrolabe; this is an isometric game"): all 15 now face the camera, with a centred symmetrical head, both shoulders spread and the weapon held at one side (near, screen-left, hand in front; the other arm behind). The Channeler alone is turned three-quarter toward the right and throws its orb that way. The remake uses the Solar
Crucible toolkit (`forge2.js`: faceted `glass` armour, straps, flame `tongue`s, fissures, molten pools, capes, link rings) with a
shared humanoid builder (`hum2.js`: angry void face, human face, braziers, link rings) and gives each kind an iconic silhouette:
Eldmarr a flame-bearded skull-helm under a crown of nine iron links, an open furnace chest, a fire cape and a runed cleaver carried
behind his back that he chops down in a burst of flame; Kettil a chain-mantled jailer with a burning chain-flail; Ysolt flame hair, a
back bellows organ and a flame jet; Ragnhild a fan of organ pipes like a peacock's tail; Hildr a winged mirror knight with a halo of
shards; and so on. **Draw scales** keep about the old on-screen size (owner's answer), except Eldmarr, who is about 8% bigger than
before as the last boss: cf_brute 0.9, cf_crawler 1.1, cf_caster 1.3, cf_sentry 0.95, cf_ingot 0.65, cf_kettil 1.05, cf_ysolt 1.25, cf_hallgrim 1.1, cf_sigrun 1.15, cf_dagfinn 1.1, cf_thorbjorg 1.25, cf_ragnhild 1.05, cf_orm 1.15, cf_hildr 1.25, cf_eldmarr 1.4 (one table in `field.js`; stats and the server unchanged).
The ten Empty Seat shades (`es_foe_*`) that borrow Kettil's and Eldmarr's art draw at 0.45 and 0.65 (were 1.1 and 1.65) and
`scripts/boss_add_art_aliases.py` refreshes their source, health bar and frame after every export. `ember_firelord` keeps its own
atlas. `forge_slime_redraw.py` exports and verifies only the pinned sheets and refuses build/refresh. Editable sources: SpriteMaker
`data/exports/forge-20261201/` (build kit in `build/`).

## The Thousandfold Pavilion (2026-12-01, silent update)

Owner: "do every NPC and enemy in the thousandfold pavillion", with sharp sprites. Six enemies of zone 31 in the shared
`cathedral` bank (east only, the existing native 176×172 frame, anchor (88,164) and clip rates 6/10/12/10/8): Paper
Foldling, Inkwing Moth, Silkguard, The Mirror Dancer, The Thousandfold Weaver and Sovereign of the Last Fold. The Inkwing
Moth flies (at least 12 px above the floor in living keys). The torso and both arms of the Silkguard, Mirror Dancer and
Sovereign face the way the head does. The zone has no boss helpers and no other kind borrows these six atlases. That
makes 300 enemy sheets from 297 projects and 295 walk cycles.

The art is drawn at the sharper dungeon resolution. Idle art, old → new in native pixels: Foldling 61×55→131×107, Moth
61×42→127×106, Silkguard 39×65→71×133, Mirror Dancer 57×60→124×126, Weaver 66×43→149×113, Sovereign 52×69→109×156.

**Draw scales (owner's choice, from an in-game picture of the three bosses).** At the bank's `stats × 0.72` rule the new
Sovereign ran off the top of the screen. The owner chose lower scales for the bosses and for the regular Silkguard, which
would otherwise have stood taller than the Mirror Dancer: Silkguard 1.30→1.0, Mirror Dancer 1.55→1.25, Weaver 1.58→1.25,
Sovereign 1.98→1.35 (one line in `field.js`; stats and the server are unchanged). The Foldling (0.94) and Moth (1.04)
keep their scales and so stand about 2 and 2.5 times taller on screen than before. `pavilion_slime_redraw.py` exports and
verifies only the pinned sheets and refuses build/refresh; `pavilion-slime-art` runs the shared SpriteMaker contract.
Editable sources, review page and size pictures: SpriteMaker `data/exports/thousandfold-20261201/` (build kit in
`build/`).

Known limits: a few mid-fall and corpse keys of the Silkguard and Weaver are clipped 3–4 px at the floor; the widest
attack keys are compressed at the frame sides.

## The Lapis Erg enemies and the six festival bosses (2026-12-02, silent update)

Owner: "do all the sprites that are not remade already and make them sharp". Seven Lapis Erg enemies and the six festival
bosses had no SpriteMaker art; all thirteen are pinned projects now (east only, new native frames, 10 fps in the `lapis` banks and
6/10/12/10/8 in the festival banks). That makes 313 enemy sheets from 310 projects and 308 walk cycles.

Lapis Erg (banks `lapis` and `lapiselites`): Sandhopper 192x128, Dune Fennec 192x120, Glass Scorpion 192x136, Sun Vulture 176x136,
The Dune Colossus 176x172 (drawn facing the camera, with arms that hang from the shoulders), The Mirage Roc 192x176 and The Cobalt
Basilisk 192x112. Nothing here flies. Festival bosses (one bank each, 176x180): The Grinch (`christmas`), The
Bloomwarden (`easter`), The Briarheart (`valentines`), The Starfire Rocketeer (`newyear`), The Birchcrown Guardian (`solstice`)
and The Hollow Rider, a skeletal horse facing right with a pumpkin-headed rider who sits facing the camera (`halloween`, 192x180; the owner
asked for the rider to face front and the mount to face right). The five humanoids face the camera (the owner's rule since the Chained Forge); a near arm that hangs bends gently outward, a raised arm keeps its natural elbow.
A native frame is at most 192 px each way, so the Cobalt Basilisk's tail and the Glass Scorpion were drawn to fit.

**Draw scales are a proposal, not an answer from the owner:** Sandhopper 0.9, Fennec 1.2, Scorpion 1.2, Vulture 1.25, Colossus 1.5,
Roc 1.4, Basilisk 1.5, Grinch 0.95, Bloomwarden 0.9, Hollow Rider 1.0, Rocketeer 0.95, Birchcrown 0.9, Briarheart 1.0, chosen to stand
10-20% larger on screen than the old art and far sharper (one `field.js` line). The old makers `lapis_slime_redraw.py`,
`lapis_elite_redraw.py`, `make_lapis_sprites.py` and the six `make_<festival>_sprites.py` export the pinned sheets only and refuse
build/refresh. Editable sources: SpriteMaker `data/exports/lapis-20261202/` (build kit in `build/`).
