# GM Island

Released silently as **1.15.14-b74de9da** on 2026-11-27. Refresh the game and use
`/island` on the GM character, or **Test → Visit GM Island**. The visible version
and existing release notes stay at 1.15.14; returning players receive no new
version announcement.

Private festival island and combat laboratory, authored at file zone 47. Its 68,509
land tiles are within 1% of Greenmeadow's 68,006. Christmas (Hollyhaven), New Year
(Midnight Quay), Halloween (Pumpkin Hollow), Midsummer (Sunribbon), Easter
(Blossombell) and Valentine (Roseheart) villages remain decorated all year. Each
has four cottages, a host and a Spark Travel master. Island Spark routes connect
only to island villages, are free, and are discovered on entry. Public routes never acquire these stops.
The island uses clear outdoor weather and never rolls random treasure chests.

## Festival dressing (2026-12-02)

Each village is dressed with its own season's kit all year, independent of the calendar.
The generator writes `islandDecor` on the island zone (about 40 client-only pieces per
village, no collision, no `season` tag): a wreath and garland on every cottage door, lamps
and candles round the plaza, strings of lights across the plaza and the village entry,
doorstep clusters, and a distributed fill of that season's props (trees, snowmen, gifts,
pumpkins, scarecrows, baskets, eggs, hearts, roses, birches, tables). `KITS` in
`scripts/generate_gm_island.py` names the kinds; `decorate()` uses no random state, so
the island's existing objects, people and scatter are byte-identical (the test proves it).

Client: `Seasonal.decor(47)` returns `islandDecor` whatever the calendar says; the
keeper of each village wears that season's costume (`seasonOf` in `client/seasonal.js`
takes the nearest village within 24 tiles; Spark Keepers stay plain, as in the public
cities); every season's lamps glow at night on the island (the public glow list is
unchanged); Midnight Quay keeps its fireworks all year, only over that village.
Midnight Quay has its own kit in `client/newyear.js` (`newyearWreath`, `newyearGarland`,
`newyearLights`, `newyearLantern`, `newyearBalloons`, `newyearClock`, plus a party hat and
bow tie for its keeper), because the calendar's New Year only has the launchpad and fireworks.
The public cities are untouched: they still dress only while their event runs.

Deliberately absent: `festival_dance_*` landmarks (they grant Festival Spirit, and island
loadouts carry no seasonal bonuses) and event quests, hires or summons (calendar-driven).

Regenerate without a full world sync: `python3 scripts/generate_gm_island.py`, then
rewrite `client/world.js` from `world/map.txt` with `JSON.stringify` (the file is
`'use strict';\nwindow.WORLD_MAP = ` + JSON + `;\n`; check first that it reproduces the committed file).
Checks: `python3 tests/gm-island-map.py` (`MUTATE=decor` must fail) and the real-art run of
`tests/gm-island-ui.cjs` (`MUTATE_SEASONAL=1` serves `83a697bc:client/seasonal.js` (the commit before the change; never `main`, which will hold the new file) and must fail).

Enter with the GM Test menu's **Visit GM Island** button, `/island` or `/tp island`.
There is no gate in Greenmeadow (removed 2026-12-02): ordinary players saw it on the
minimap and got "Only a GM may enter GM Island" when they walked over it, so no public
zone has any portal, marker or message that mentions the island.
Admission uses `Character.gm` and `Map.gm_only` on the server, including direct
teleports, Meeting Stone acceptance and saved logins. Test shortcuts never bypass
this rule. Ordinary saves found on the island return to Greenmeadow.

## Island services

* Torvald the Quartermaster and Saga the Class Mentor: choose level 1–99, any of
  the five classes and common/green/blue/purple/orange gear. Each slot receives
  the highest available piece of the requested rarity at or below the level.
  A rarity with no available pieces is refused. Orange pieces all carry a source
  (`orange_pool`, levels 10–99, six slots; `chained_forge`, level 99, class pieces
  plus pants, necklace and accessory), so the filter accepts those two sources for
  orange only; below level 10 orange is refused. Two rings receive separate
  instances. A new test character uses recommended attributes, retains the GM's
  race/gender and has no rebirth, alchemy or seasonal damage bonuses. GM golden
  equipment and its lethal-strike override are absent from test loadouts.
* Edda the Summoner: searchable monster/boss catalogue, level and count. Up to 24
  opponents occupy new, reusable island slots, without moving the world's real
  enemies. Normal AI, attacks and boss mechanics run at their island spawn.
  The arena's open interior is 56 × 50 tiles; enemies that leave its bounds return
  to their spawn. Deaths award no XP, gold, loot or quest credit and never respawn.
  Clear arena also ends boss mechanics and clears projectiles and the meter.
* Runa the Recruiter: up to four free companions, selectable class/level, through
  the normal mercenary implementation. Apply the loadout first; changing it
  dismisses companions. Leaving removes island companions.
* Bjorn the Trainer: reset DPS; heal/refill and clear cooldowns. Six level
  1/20/40/60/80/99 dummies stand twelve tiles apart. They never move, attack or die;
  the hit path records actual attack damage, including skills and enchantments.
  Their level affects hit chances normally. The standard DPS meter freezes five
  seconds after the last hit. Reset stops attacks and clears in-flight player bolts.
* Isle Warden: leave and restore the original character. The return portal to
  Greenmeadow also restores it. Arena defeats revive the GM at the island arrival.

The first entry checkpoints the complete original `Character` in the optional,
server-written `gm_island_backup`. It persists through disconnects/restarts.
Loadout changes replace only the test character and retain that checkpoint.
Leaving through the Warden, return gate, `/tp`, or `/goto` restores the original
character; ordinary travel then uses its selected destination. Dungeon/gauntlet
menu entry is refused until the GM leaves the island. Companions, projectiles,
enemy slots and meter totals stay transient. Ambient adventurers and guards do
not populate the island. Existing ordinary characters acquire no saved field.

## Generation and validation

`python3 scripts/generate_gm_island.py` is seeded and byte-stable, preserves all
existing zones, installs the island's return gate and removes any `gmi_gate` an older run left in Greenmeadow. World sync detaches the island
before public overlays, runs the generator after public Spark routes, and refreshes
the weather/chest tables. When running the generator alone, also run
`python3 scripts/weather_zones.py --write` and
`python3 scripts/chest_zones.py --write`. Rebuild Rust after changing world data. Its flood check covers every service, town and dummy;
the native test also flood-fills actual Rust collision.

Source: `server/src/world/gm_island.rs`, `client/gm-island.js`,
`scripts/generate_gm_island.py`. Isometric rails, pillars and wooden dummies use
the existing canvas art system; villages reuse existing cottages and holiday art.

Focused checks:

```
python3 tests/gm-island-map.py
cargo test gm_island -- --test-threads=1
VALHALLA_BINARY=<private-optimized-binary> node tests/gm-island-probe.cjs
VALHALLA_BINARY=<private-optimized-binary> node scripts/test-via-mcp.cjs run gm_island
VALHALLA_BINARY=<private-optimized-binary> bash scripts/test-touch-bounded.sh tests/gm-island-ui.cjs
VALHALLA_BINARY=<private-optimized-binary> GMI_PHONE=1 bash scripts/test-touch-bounded.sh tests/gm-island-ui.cjs
VALHALLA_BINARY=<private-optimized-binary> GMI_ART_ONLY=1 REAL_SPRITES=1 bash scripts/test-touch-bounded.sh tests/gm-island-ui.cjs
```

The protocol probe uses a disposable database and a local fake SSO endpoint,
authenticates a real GM and ordinary guest, and disables test commands. It covers
all classes, summon limits/cleanup, actual dummy attacks and meter reset,
reconnect/restore and the 30-snapshots/3-seconds tick budget. The MCP scenario proves
private test commands also cannot admit an ordinary character. Browser checks
exercise NPC controls on desktop and a 740 × 360 touch viewport. The separate real-art
pass waits for the GM and all NPC atlases, then saves all six villages, arena,
dummies and the map. Keep class-changing controls separate from the real-art pass:
the combined Warrior/Mage/Priest sprite banks exceeded the 1.5 GiB test cap.
The split runs retain the same memory and CPU limits.

## Local validation, 2026-11-27

All implementation checks passed on `feat/gm-island` before release preparation.

* 30 native checks: 12 island checks, eight existing GM-menu checks, three DPS-meter
  checks, three weather checks, chest eligibility, Undervault copy geometry and
  two Forge copy/cleanup checks.
* 28 real private-protocol checks without test flags, including all five loadouts,
  actual boss combat/mechanics, seasonal bosses, four hires, immortal dummy hits,
  DPS reset, reconnect and original-character restoration. NPC cooldown waits use
  simulation ticks, not wall time; the fifth-hire refusal checks the actual limit.
* Six private MCP scenario checks and four driver/SDK lifecycle checks. The SDK
  shortcut test now forwards an explicitly selected `VALHALLA_BINARY`.
* Nine desktop and nine 740 × 360 touch control checks; 13 separate real-art checks.
  All use the unchanged 1.5 GiB, one-CPU, no-swap browser runner. An initial combined
  real-art class-switch run hit that memory cap; splitting controls and art resolved it.
* Public-map preservation, arrival clearance, NPC art assignments, isolated Spark
  links, two byte-identical generations and future-zone detach/install checks pass.
  Removing GM admission or moving arrival into the exit gate fails the independent
  mutation checks. Weather/chest derivations, Swedish, JavaScript syntax, new Rust
  file formatting and whitespace checks pass.

The final probe records 30 steady snapshots in **2,925 ms**, with every tick gap
exactly two. Its separate unaligned window took **3,026 ms**; earlier unaligned
windows took 3,075–3,146 ms. The steady window begins just after the existing
100-tick periodic save and ends before the next one. This is a steady-state budget,
not a worst-case latency guarantee. Timing artifacts retain individual timestamps
and tick numbers; the cause of isolated longer gaps was not established.

Local evidence (ignored test artifacts):

* `test-results/gm-island-validation.json`: binary/data hashes and final results.
* `test-results/gm-island-probe-VEUoWx/receipt.txt` and `snapshot-timing.txt`.
* `test-results/driver-J6bmFj/report.json`: final MCP scenario.
* `test-results/gm-island-ui-VY0Pzx/`: desktop controls.
* `test-results/gm-island-ui-HHOSud/`: touch controls.
* `test-results/gm-island-ui-xFLJVu/`: real-art villages, arena, training yard and map.

At implementation sign-off, public service PID remained **1572995**. No live
database writes, release, restart, commit or push had been performed. The private optimized build has only the existing
unused `mail_unread` warning.

## Verified silent deployment

The owner approved “deploy as a silent update”. Source `b74de9da` was committed,
fast-forwarded to main and pushed. The production executable was built in the
isolated `/media/raid/valhallasc-data/gm-island-release-20261127` checkout and frozen
before testing. Its SHA-256 is
`0da4141ff7a6f2cf81175cc2b9687e13acb452c9f07c5d9526d0822b92d33f87`.
The exact executable passed 28 real GM gameplay checks and six private MCP checks.
The final 30-snapshot window took 2,979 ms; its unaligned window took 3,087 ms.
An initial 3,058 ms steady-window outlier is retained in the backup's logs; the
latency caveat above still applies.

Verified running PID **1793005**, exact installed/frozen executable, all 13 public
files (12 changed client files plus the unchanged release notes), public/legacy/
bridge health, no test flags, SQLite and a clean warning/error journal. The
stopped audit inspected every saved zone, corpse and flight reference: all ten
characters referenced stable public zones, so **zero rows required migration**.
Every full character row, including authentication columns, remains unchanged.
The visible label and release-note bytes match the previous release.

Receipt: `www/Valhalla/gm-island-release-receipt.json`. Backups, stopped database,
source/build logs, exact executable and verification scripts:
`/media/raid/valhallasc-data/backups/valhalla-gm-island-silent-20261127-nijmcjt0/`.
Client rollback: `1.15.14-2be66591`; executable: `previous-before-build` there.
A later rollback requires fresh restart approval and must account for any new
island/copy saves before starting the old executable. Do not restore an older
matching database over new progress without reviewing that loss.

## Deployment and saved-zone migration

This change requires a coordinated server/client release. It is not a client-only
update. The owner subsequently authorized deployment as a **silent update**:
retain the 1.15.14 label and existing release notes, with a new commit-suffixed
client snapshot and the matching server executable.

Appending one file zone moves every appended dungeon/raid/Arena copy ID up one:
previous file zones are 0–46, new file zones 0–47, first appended copy 47 → 48,
total runtime maps 117 → 118. Before release, take the required database/executable
backups and inspect **all saved characters**, corpses, and saved flight points.
Translate old appended-copy references by +1 exactly once in the stopped database
(or move those characters to a known public entrance). Never reinterpret an old
copy-47 GM save as an island save. Rollback must reverse this reference migration
or restore the matching database. Existing public file-zone IDs do not change.
Update `vault_tests.rs::COPY`, the Forge copy list (46/108/109) and total-map
assertion alongside insertion. The GM-menu normal-dungeon hire assertion now
expects the existing `Some(copy)` contract instead of its obsolete `None`; no
mercenary contract implementation changed for that assertion.

## Training Dummy art and the island's people (2026-12-02)

The Training Dummy is a pinned SpriteMaker save (`scripts/spritemaker-gmi-dummy.json`, project `spr_mx5t6n1z_r4x9b`, a 128x160 frame, idle 6 keys
at 6 fps and hurt 4 keys at 10 fps) drawn to `client/assets/gmi_dummy.png` + `gmi_dummy.txt` by `scripts/export_gmi_dummy.mjs pin|export|verify`.
`GMIsland.dummy` in `client/gm-island.js` loads the sheet and plays the hurt keys while the dummy is hit; until the sheet has loaded, or if it
cannot, the original canvas drawing is used (so the target portrait and tests never wait). Tests: `tests/gmi-dummy-art.cjs`, a check in
`tests/gm-island-ui.cjs`. The island's twelve people are SpriteMaker designs too: see `docs/spritemaker-npcs.md`.

