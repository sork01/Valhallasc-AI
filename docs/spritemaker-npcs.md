# SpriteMaker townsfolk

## The Moonwell (2026-12-01, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note. The public game
is unchanged. The only person in the Moonwell is its Repair Smith (`dungeon_repair_18`), who is **human** (owner's
answer, 2026-12-01) although the game counts the Moonwell as underwater.

312 pinned designs now serve 420 placements. The smith keeps the authored skin, brown hair, bald head and rust cloth
colour and wears no beard (the look authors none). Their own kit: a night-blue apron with a silver crescent, a glass
cistern of well water with a moonlily vine, a dew lamp, a jeweller's moon lens on a silver brow band and a
crescent-headed mallet. The other dungeon smiths without a design of their own keep the shared art.

Editable source: SpriteMaker `data/exports/moonwell-npcs-20261201/`. Not reviewed in a hand-played session.

## Asterion (2026-12-01, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note. The public game
is unchanged. Asterion has no enemies (its spawn list is empty); the Moonwell below it is a separate zone and is not part
of this batch.

296 pinned designs now serve 395 placements. This batch adds 24 human townsfolk; the Travel Master, Spirit Guide and
Fisher reuse the Greenmeadow designs, so the city's own Travel Master picture is replaced. Mailboxes, the Meeting Stone
and festival scenery are unchanged.

Skin and hair follow the authored world look and cloth the NPC colour. Headwear, beard and role prop follow the earlier
named art, except that people who shared a picture now carry different things (lantern, key ring, rolled maps, watch
lamp, sealed letter, tambourine, pilgrim staff), and the Transmog Master, alchemist and Enchanting Master get own designs.
Nim Copperkite keeps the earlier turban and beard although no look authors a beard, and gains a copper kite.

The city keeps its signature, now one thin gold orbit with a small moon: the back half passes behind the head and the
front half above the brow, where the earlier rings crossed the eyes. The Archon wears a second, lilac ring.

Editable sources: SpriteMaker `data/exports/asterion-npcs-20261201/`. Not reviewed in a hand-played session.

## The Drowned Cathedral (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note. The public game
is unchanged. The only people inside the three wings are their Repair Smiths (`dungeon_repair_10`, `_11`, `_12`).
**All three are merfolk, one own design per wing** (owner's answers, 2026-11-30).

253 pinned designs now serve 335 placements. Anatomy and `swim` geometry match the Rán's Deep merfolk. Each keeps the
authored bald head, brown hair and leather cloth; the wing shows in the tail colour, the tool and the load on the back.
Flooded Cloister: teal tail and collar, long tongs with a glowing rivet, a cracked bell on the back and a hand bell at
the belt. Coral Reliquary: rose tail, a loupe pushed up on the brow, a gilded mallet, a gabled reliquary casket and a
pearl pendant. Grand Nave: violet tail, a long sledge, a coil of links across the chest, a spare anchor and a steel
gauntlet. The other dungeon smiths keep their art.

In game all three float and wave their tails. World data and text are unchanged. Editable sources: SpriteMaker
`data/exports/cathedral-npcs-20261130/`. Not reviewed in a hand-played session.

## The Drowned Longship (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged. **Both people inside the Longship are merfolk** (owner's answer,
2026-11-30).

250 pinned designs now serve 332 placements. This batch adds two: Edda, the Last Lookout (`keel_witness`) and the
Longship's Repair Smith (`dungeon_repair_43`). The entrance guides Ragna and Orri already had merfolk art from the Rán's
Deep batch. The Meeting Stone keeps its art.

Anatomy and `swim` geometry match the Rán's Deep merfolk; skin and tail colours are new per person. Edda keeps the
authored teal braid, hood colour and NPC cloth, and the small feather of her earlier art; a brass spyglass, a torn red
signal pennant and a lookout's whistle set her apart from Ragna. The smith keeps the authored bald head, brown hair and
rust cloth plus the goggles and hammer of the shared art, with a salvaged porthole on the back, one copper gauntlet, a
dark leather apron and a coil of caulking rope. It is its own design: the other redrawn smiths keep theirs and the
remaining dungeon smiths and the Chained Forge smith keep the shared `smith` art.

In game both now float and wave their tails, like the Deep's people. World data and text are unchanged. Editable sources:
SpriteMaker `data/exports/longship-npcs-20261130/`. Not reviewed in a hand-played session.

## The Shattered Span (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.

248 pinned designs now serve 330 placements. This batch adds the two people inside the dungeon: Torvald, the Last
Watcher, and the Span's Repair Smith (`dungeon_repair_42`). The zone has no other people. The keeper and chronicler of
the Span stand in Bifrost Reach and were drawn with that zone.

Skin and hair follow the authored world look and cloth the NPC colour. Torvald stays one of the winged folk, with the
authored blue helm and no beard; he adds a torn watch cloak, a signal horn, a pennant spear, a keystone pendant and one
snapped feather. The Span's smith has its own design (a bald glass setter with a raised visor, a rack of glass panes,
climbing harness, rope coil and hammer); the Undervault and Nornroot smiths and the shared smith art are unchanged.
Sheets are `npcp_spritemaker_span_<person>.png`. Editable sources: SpriteMaker `data/exports/span-npcs-20261130/`.

Checks: `tests/spritemaker-npcs.cjs` (placements, the three redrawn smiths, authored colours, wings on Torvald only);
`ZONES=42 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs` (the default run covers zone 42). Nobody here
walks a route. Not reviewed in a hand-played session.

## Nornroot Barrow (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.

246 pinned designs now serve 328 placements. This batch adds two, the only people inside the barrow: Ida, the Last
Witness (`barrow_witness`) and the barrow's Repair Smith (`dungeon_repair_41`). The two barrow guides outside belong to
the Wyrdwood batch.

Ida keeps her authored pale skin, long lilac hair, plum-grey hood and NPC cloth colour. **The earlier art's large beard
is not in her authored look and is gone.** From that art she keeps spectacles, a crooked cane (now a root crook holding
an amber drop), a lower head and budding root sprigs; added are a shawl with a memory-thread fringe and a knotted cord.
The smith keeps the authored skin, bald head, brown hair and rust shirt plus the shared art's goggles and hammer, with a
moss apron sewn in gold, one gauntlet, a root back frame carrying a half-mended round shield, an amber resin pot and a
gold thread spool. It is its own design: the Undervault smith keeps its design, and the other 18 dungeon smiths and the
Chained Forge smith keep the shared `smith` art, which is not replaced.

Editable sources: SpriteMaker `data/exports/nornroot-npcs-20261130/` (`build/assemble.py` builds `human.js` from the
Undervault body plus `nornroot-parts.js`). Same native contract as below. Neither person walks. Not reviewed in a
hand-played session.

## Astralhollow (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged. **Astralhollow's people are human** (owner's answer, 2026-11-30).

230 pinned designs now serve 303 placements. This batch adds 16, one for each person: the seven of the Observatory
Court and three at each outpost (Choir Rest, Cometwatch, Fallstone Hold). The Greenmeadow Travel Master (4), Spirit
Guide (4) and Fisher also serve the zone. Mailboxes keep their art. Nobody here walks a route. The banker's override
wins over the older `bank_astralhollow` art.

Skin and hair follow the authored world look and cloth the NPC colour; headwear, beard and role prop follow the current
design. Seven court people share one look and one colour, so headwear, prop and accent tell them apart: the Steward now
wears a star-crested circlet and carries an armillary staff (she used to share the Warden's helm and spear); the Warden
keeps helm, pennant spear and a star shield. The court keeps the drifting star motes of the earlier art (still while
walking). The two outpost traders who reused the bearded merchant picture follow their authored look, with bread and
candle wicks of their own.

Editable sources: SpriteMaker `data/exports/astralhollow-npcs-20261130/` (`build/assemble.py` builds `human.js` from
the Bifrost body plus `astral-parts.js`). Same native contract as below. Checks: `tests/spritemaker-npcs.cjs` (a
drawing each, authored colours, motes on the court only), `ZONES=13 bash scripts/test-touch-bounded.sh
tests/spritemaker-npcs-ui.cjs`. The "other zones keep their procedural Spirit Guide" control moved to the Prismwaste.
Not reviewed in a hand-played session.

## Bifrost Reach (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.

214 pinned designs now serve 278 placements (including the Undervault Repair Smith below). This batch adds 18 designs
and 27 placements: nine winged folk of
Heimdall's Perch (including the Shattered Span's keeper and chronicler) and nine people of Windward Roost, the Storm
Station and the Eyrie Landing. The Greenmeadow Travel Master (4), Spirit Guide (4) and Fisher also serve the zone.
Mailboxes and the Meeting Stone keep their art. Torvald inside the Shattered Span is not part of this batch.

The Perch folk keep their wings, tinted from their own colour; the wings stay still while walking and lift one pixel on
two idle and talk keys. Their skin, hair, beard and headwear follow the authored world look, so several differ from the
earlier shared pictures (Hrafn loses the beard, Thorgrim the helm and gains the authored white beard, Brokk gains one,
Astrid wears a winged helm instead of a circlet). The outpost people follow their named design
(`docs/npc-named-plan.txt`). Sheets are `npcp_spritemaker_sky_<person>.png`, same native contract as below. Editable
sources: SpriteMaker `data/exports/bifrost-npcs-20261130/`.

Checks: `tests/spritemaker-npcs.cjs` (placement counts, steady walk heads, wings on exactly the Perch folk);
`ZONES=7 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs`; `ZONES=7 tests/npc-player-style-ui.cjs`.
Nobody here walks a route. Not reviewed in a hand-played session.

## Nacrehold (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged. Nacrehold has no enemies (its spawn list is empty), so this batch is
townsfolk only. The Drowned Cathedral wings reached from the city are separate zones and are not included.

195 pinned designs now serve 250 placements. This batch adds 35, one for each person: 11 city hub people, the Travel
Master Auralis, 18 residents, both named wardens, the Transmog Master, the alchemist and the Enchanting Master. The last
three used to borrow the smith's, healer's and archivist's art. The Spirit Guide reuses the shared Greenmeadow spirit.
The Meeting Stones, mailbox and seasonal scenery keep their art.

Skin, tail and hair colours and long or short hair follow the authored world look; cloth follows the NPC colour. Role
prop and headwear follow the earlier design. The eight roles that 18 residents shared as copied pictures now differ per
person (for example the three weavers hold a spindle, a kelp-thread bobbin and a yarn basket; the gardeners flowers,
herbs and a kelp basket). Everyone keeps the city's coral crown in one of three shapes. Anatomy and the `swim` geometry
match the Rán's Deep merfolk: these people already swam through their world look, and the design's own `swim` now sets
where the tail wave starts (frame row 66 instead of the earlier art's 52).

The 18 residents swim their street routes, so the eight-key walk loop plays in game. Checks:
`tests/spritemaker-npcs.cjs` (a drawing each, authored colours, still head over all walk keys),
`ZONES=9 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs` (the default run now covers all eight drawn
towns), `tests/merfolk-swim-ui.cjs`, `tests/merfolk-facing.cjs`, `ZONES=9 tests/npc-player-style-ui.cjs`,
`tests/nacrehold-ui.cjs`. `merfolk-swim-ui` was corrected: it compared walk frames 3 s apart as "the same frame"
(30 steps of an 8-key loop is not), read the nameplate height from the legacy design rather than the drawn one, and two
of its mutations no longer reached the code under test. Editable sources: SpriteMaker
`data/exports/nacrehold-npcs-20261130/`. Not reviewed in a hand-played session.

## Rán's Deep merfolk (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.

**Owner rule: Rán's Deep's people are merfolk, not humans.** A first human batch was drawn and replaced before anything
was committed. 160 pinned designs now serve 214 placements. This batch adds 19: the 18 named people and the Deep's own
Travel Master (4 placements; the human Greenmeadow Travel Master no longer serves this zone). The 4 Spirit Guides reuse
the shared Greenmeadow spirit, which is not a person. Mailboxes and the Meeting Stone keep their art.

Anatomy follows the Nacrehold merfolk: sea-toned skin, fin ears, gill lines, a scaled tail with a pale belly, hip fins,
a fin skirt where the tunic ends and a forked fluke; some wear coral sprigs. Garments are gathered above the hips and
pole props end there, so the tail wave never bends a held item. Hair and cloth colours, beards, headwear, props and
signature details follow the authored look or the named design. Skin and tail colours are new per person.

**Runtime:** the world data is unchanged (it is embedded in the server). A design can now declare itself a merfolk:
catalog entries with `swim` export `species: "merfolk"` and `swim {tailTop, waist, amp, strip}` into `npcp.txt`, and
`client/npc-art.js` treats such a design like any merfolk (floats 25 px with the shadow on the floor, bobs, leans when
walking, waves the tail below `tailTop`, trails bubbles; reduced motion keeps only lift and lean). `tailTop` is frame
row 66, below hands and belts. `tests/spritemaker-npcs.cjs` checks every person in the world: only the 22 Deep merfolk
placements start swimming.

Greetings and quest text still describe Keelhaven as a human fleet living under borrowed air; text was not changed.

Editable sources: SpriteMaker `data/exports/rans-deep-npcs-20261130/` (`*-v1-legs*` / `*-v1-humans*` keep the replaced
batch; each project also has a "Before merfolk remodel" checkpoint, except the new Travel Master). Same native contract
as below. Checks: `tests/spritemaker-npcs.cjs`, `ZONES=8 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs`
(`MUTATE_SPRITEMAKER_NPCS=species|assignment` must fail), `tests/merfolk-swim-ui.cjs` (Nacrehold, unchanged),
`ZONES=8 tests/npc-player-style-ui.cjs`. Not reviewed in a hand-played session.

## Emberfall Crags, Rimeveil and Gloamfen (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.

141 pinned designs now serve 188 placements. This batch adds 44 designs (14 Crags, 14 Rimeveil, 16 Gloamfen) and 71
placements (23, 23 and 25), because the Greenmeadow Travel Master, Spirit Guide and Fisher designs also serve these
zones. Mailboxes and seasonal scenery keep their art. Ulf Greyboots, Sif Whitehand and Per Fenmark are redrawn as
waiting people only: while escorted they are still drawn by the player compositor.

Skin and hair colours come from the authored world look, or from the shared `npc.txt` identity for the 16 camp and town
people without one; cloth comes from the NPC colour. Headwear, beards, props and signature details follow the current
archetype or named design (`docs/npc-named-plan.txt`). The eight outpost traders who reused the bearded merchant picture
follow their authored look instead: long hair and no beard, each with their own trade prop.

Sheets are `npcp_spritemaker_{crags,rime,fen}_<person>.png` (keys carry the zone prefix, also for `anvil_*`, `ford_*`
and `hearth_*`). Same native contract as below. Editable sources: SpriteMaker
`data/exports/crags-rime-fen-npcs-20261130/`.

Checks: `tests/spritemaker-npcs.cjs` (placement counts per zone, steady walk heads, garment cover, pinned bytes);
`ZONES=1|2|3 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs` (one zone per run). Nobody in these
zones walks a route. Not reviewed in a hand-played session.

## Skaldholm and Wyrdwood (2026-11-30, silent update)

Installed on `feat/spritemaker-zone-enemies` at the owner's request, with no version bump or release note (the label
stays 1.18.1). The public game is unchanged.
97 pinned designs now serve 117 placements: 26 Greenmeadow (33), 45 Skaldholm and 26 Wyrdwood designs.
Skaldholm has 47 placements and Wyrdwood 37, because the Greenmeadow Travel Master, Spirit Guide and Fisher
designs also serve those towns (the Fisher only in Wyrdwood). Mailboxes, Meeting Stones and seasonal scenery keep
their art; so does every other zone's Spirit Guide. Fifteen Skaldholm people walk routes with the new walk loop.
Eydis is redrawn as the waiting person only: while escorted she is still the player compositor's Mage.

Catalog entries carry `zones`; the exporter checks every placement against them (`skald_*`, `wyrd_*` keys and
design names keep same-named people of different towns apart). Sheets are `npcp_spritemaker_{skald,wyrd}_<person>.png`,
same native contract as below. Costumes follow each person's authored world look, so some differ from the earlier art
(mostly beards). Editable sources: SpriteMaker `data/exports/skaldholm-npcs-20261130/` and `wyrdwood-npcs-20261130/`.

Checks: `tests/spritemaker-npcs.cjs` (placement counts per zone, steady walk heads, garment cover, pinned bytes);
`ZONES=0|4|6 bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs` (one town per run: 33/47/37 placements,
exact pixels through NpcArt and City); `ZONES=4|6 tests/npc-player-style-ui.cjs`. Not reviewed as playing animation in
a hand-played session.

## Greenmeadow — 1.16.2

Installed on `feat/spritemaker-zone-enemies`, the branch serving
https://gunning.se/ValhallaSprites/. The public game remains 1.15.16.

The owner requested the saved Greenmeadow NPC redraws on this test branch:
26 editable designs serve 33 placements (25 human looks for 29 people, plus
one shared Spirit Guide look for four guides). Alderhaven, Stonefold, Saltby,
Applewick, the four Travel Masters and two Fishers are included. Mailboxes
and seasonal scenery keep their existing artwork. Names, dialogue, offers,
coordinates, quests, collision and character data are unchanged.

## Sources and runtime

`scripts/spritemaker-npcs.json` records project IDs, update times, source and
reviewed native-pixel checksums, material colours and the exact NPC IDs.
Complete editable saves live beside the enemy saves in
`scripts/spritemaker-projects/`. The exported art is
`client/assets/npcp_spritemaker_meadow_<person>.png`.

Native frames are 96×96, with anchor (48,90) and game scale 1.4. Sheets are
768×288: six front-facing idle frames at 6 fps, eight three-quarter walk
frames at 10 fps, six front-facing talk frames at 6 fps. Walking mirrors and
plays all eight keys sequentially. The editor has both S and SE facings;
the export selects S for idle/talk and SE for walking. Idle key 4 blinks;
odd talk keys open the mouth, including bearded faces. Each project retains
the person's own skin, hair and costume colours with `general: false`.

The owner rejected the initial bent standing knees. Saved human poses now
stand upright with straight resting legs, restrained recovery-foot lift
and a fixed torso; closed robes cover the legs. Spirits retain a deliberate
hover. Preview and review evidence:
https://gunning.se/spritemaker/exports/greenmeadow-npcs-20261128/index.html
AI art review still notes stiffness in some walks, weak three-quarter depth
and some prop/grip readability. Installation does not claim those criticisms
or the overall art have received a new general quality approval.

The player-style manifest adds `npcOverrides`, keyed by stable NPC ID.
`NpcArt` resolves those before the shared legacy assignment. The old
`npc.txt`, every earlier design/atlas/material table and other NPC assignments
remain intact. This avoids changing every merchant, healer or guide in the
world. Existing PixelFlow export selects only its known design keys and
retains these extra entries and overrides.

`City.drawNpc` now tries the assigned atlas for Spirit Guides before its
procedural fallback. Other zones' guides continue using that fallback.
Their existing alive/dead visibility rule is unchanged. Nameplate height
and head sockets use the exported art, including the spirit's void-face
material mask. No server build or restart is required.

## Reproduce and check

```sh
node scripts/export_spritemaker_npcs.mjs verify
node scripts/export_spritemaker_npcs.mjs export
node tests/spritemaker-npcs.cjs
node tests/spritemaker-npcs-export.cjs
bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs
```

**Only new or changed designs are drawn.** `export` and `verify` leave a sheet alone when it was made from the pinned
source and its file, pixels, measured top and bounds still match; people assignments are still applied and checked.
`spritemaker-npcs.cjs` runs its drawing checks only for designs whose pinned source differs from the catalogue last
pushed (`BASE=<commit>` compares with another one); its other assertions cover every design. `ALL=1` draws every design
in all three (many minutes): use it after a SpriteMaker renderer change or after adding a drawing check for older
designs.

The exporter validates all sources before writing; it rejects renderer drift
from the reviewed native RGBA hashes, incorrect timing, dimensions/anchor,
empty or clipped cells, and duplicate or non-Greenmeadow assignments. It
merges only the new metadata and pins the resulting PNG checksum. It never
reads mutable editor projects or resizes/recentres a frame.

Native checks cover all 26 atlases / 520 cells; 200 steady walk heads,
four exposed straight standing legs and 520 garment-versus-no-leg controls.
They also verify unchanged legacy artwork metadata, old assignment bytes
and world data. Browser checks use the actual NpcArt and City compositors:
33 placements, 1,650 exact draws, 924 head sockets, 396 loop wraps,
33 stop/talk transitions, four Spirit Guides, and 613 unaffected assignments.
Restoring the old Spirit Guide routing must fail the compositor check.

The initial browser fixture sent the complete 39.7 MB map to Chromium and
hit its 1.5 GiB scope limit. The fixture now retains and sends only the
38 KB NPC/city subset. The successful run keeps the original cap, no swap
and one CPU. No gameplay session is needed for this rendering check.

The older NPC tests retain their previous art assertions: the PixelFlow
checker excludes only the separately checked pinned SpriteMaker designs;
the player-style UI follows the resolved design; the named-design preview
clears overrides only in its private in-memory fixture.

## Manual test client and rollback

The manual server's client is updated to this exact committed candidate,
without replacing its database or restarting its service. Its setup receipt
at `/media/raid/valhallasc-data/spritemaker-enemies-test/setup-receipt.json`
records the source commit, changed/served file hashes and backup directory.
Refresh the ValhallaSprites page to load 1.16.2. Spirit Guides appear when
the character is dead, as before.

To undo the test update, restore only the client files recorded in that
backup (remove the new atlas paths recorded as previously absent). Preserve
the test database and service. A later public release is a separate action.

## The Undervault (2026-11-30, silent update)

The Undervault has one person, the Repair Smith (`dungeon_repair_5`); one new
design brings the registry to 196 designs and 251 placements. The smith keeps
the authored skin, bald head, brown hair and rust shirt, plus the goggles and
hammer of the earlier art, and adds a dark leather apron, one gauntlet, a hip
lantern and a canvas pack with a notched sword. The other 19 dungeons and the
Chained Forge keep the shared `smith` art although their look and colour are
the same; `tests/spritemaker-npcs.cjs` asserts that only dungeon 5 is
overridden. No version bump, release note, world or code change.

The outline is wider than the earlier art (53 against 37 source pixels). NPC
clicks use a fixed half-width and the nameplate height (`field.js`,
`City.nameplateTop`), so the click area does not widen; the height goes from
76 to 75.

## The Obsidian Orrery (2026-11-30, silent update)

14 new designs bring the registry to 244 designs and 326 placements. The Greenmeadow Travel Master (four, including
the Stillpoint one that had its own art), Spirit Guide (four) and Fisher also serve the zone; mailboxes are not
people. The five hub people share one authored look, so their costumes follow their earlier `special_orrery_*` art:
ordinary humans with a brass cog at the shoulder. The six named outpost people follow `docs/npc-named-plan.txt`; the
three traders follow the authored look. No version bump, release note, world or code change. Editable sources:
SpriteMaker `data/exports/orrery-npcs-20261130/`.

## The Moonspore Canopy (2026-11-30, silent update)

6 new designs bring the registry to 259 designs and 344 placements. The Greenmeadow Travel Master (replacing the
Lamplight Travel Master's own picture; its authored look and colour are identical), Spirit Guide and Fisher also serve
the zone; the mailbox is not a person. The six Lamplight Refuge people share one authored look (mint hair, long) and
one NPC colour, so headwear, coat, prop, spore-cap colour and one accent tell them apart: lantern warden (watch cap,
amber tabard, spore lantern pole), dew healer (pale veil, shell bowl), thread ranger (peaked cap, bow, thread spools),
spore scholar (violet beret, glasses, bell jar), coin trader (coin cap, apron, balance) and moonfall seer (crescent
crown with fern fronds, moon chart). They are human, as in the earlier art. The trader loses the earlier beard because
the look authors none. No version bump, release note, world or code change. Editable sources: SpriteMaker
`data/exports/moonspore-npcs-20261130/`.

## Emberwake Caldera (2026-11-30, silent update)

13 new designs bring the registry to 272 designs and 368 placements. The Greenmeadow Travel Master (five), Spirit Guide
(five) and Fisher also serve the zone; mailboxes, the Meeting Stone, the Nine-Chain Door and the Voice Below are not
people. All thirteen are human. The pathfinder, the shackle keeper and the bellows keeper share one authored look and
NPC colour, so headwear, coat and prop tell them apart: bow and map case, circlet and snapped chain, goggles and hand
bellows. Named outpost people keep the headwear, beard, prop and signature of their current named design. The three
traders stop borrowing the bearded merchant and follow their authored look (no beard) with what their greeting offers:
stew pot and spare boot, bread basket, thread basket and wicks. No version bump, release note, world or code change.
Editable sources: SpriteMaker `data/exports/emberwake-npcs-20261130/`.

## The Stormglass Flats (2026-12-01, silent update)

Fifteen new designs (humans, as in the earlier art): the six Breakwater Camp people, three each at Rodstead, Fulgur Post
and Bankhold; the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow designs. With Asterion that makes 311 designs and
419 placements. Skin and hair follow the authored look and cloth the NPC colour. The six camp people share one look and
colour, so headwear, coat, prop and details tell them apart (headwear there follows the role: only Iven keeps the authored
hood). Torvald keeps the beard of the named design (no look authors one); the four traders
lose the borrowed merchant beard and turban, and the three outpost traders are bare-headed as their looks say. Meeting
Stones and mailboxes are not people. Editable sources: SpriteMaker `data/exports/stormglass-npcs-20261201/`.


## The Prismwaste (2026-12-01, silent update)

Fourteen new designs (humans, as in the earlier art): the five Last Shade people and three each at Mirrorfall, Whitesun
Post and Cairnfoot; the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow designs. With the Moonwell that
makes 326 designs and 443 placements. Skin and hair follow the authored look and cloth the NPC colour. The five Last Shade people share one
look and colour, so hair, headwear, coat and prop tell them apart, and each wears a cut-prism pin. Headwear and beard
otherwise follow the current named art (Marek keeps his beard and wears smoked lenses low on the nose, so the blink still
shows; Teo has a band and Ottilie a veil although their looks differ). The traders lose the borrowed merchant beard and
turban, and the three outpost traders are bare-headed as their looks say. Mailboxes are not people. The procedural
Spirit Guide control in the townsfolk tests moved from Prismwaste (`spirit_guide_14_0`) to Sunward
(`spirit_guide_20_0`). Editable sources: SpriteMaker `data/exports/prismwaste-npcs-20261201/`.

## The Cairnspine (2026-12-01, silent update)

Fourteen new designs (humans, as in the earlier art): the eight Boulderwatch-family people (`cairn_*`) and two each at
Singing Cairn Post, Whitebark Post and Stormgate Camp; the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow
designs. That makes 340 designs and 466 placements. Skin and hair follow the authored look and cloth the NPC colour. The
eight `cairn_*` people share one look and colour, so hair, headwear, coat and prop tell them apart, and each wears a
three-stone cairn pin. Headwear and beard otherwise follow the current named art: only Oren (the windseer) keeps a beard
although no look authors one. The four traders lose the borrowed merchant beard and turban; the three outpost traders are
bare-headed as their looks say. Daro's spiked headpiece became surveyor's goggles. Mailboxes and Meeting Stones are not
people. Editable sources: SpriteMaker `data/exports/cairnspine-npcs-20261201/`.

The assembly step empties several unused rig functions, including the one that drew the `runestone` prop, so Halvar's
runestone is drawn by `cairn-parts.js`. `tests/spritemaker-npcs.cjs` now checks that every Cairnspine prop really changes
pixels.

## Frostwake Shelf (2026-12-01, silent update)

Fourteen new designs (humans, as in the earlier art): eight people at Frostwake Station and the outposts' reeves,
wardens and traders; the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow designs. With the Cairnspine that makes 354 designs
and 489 placements. Skin and hair follow the authored look and cloth the NPC colour. Most people share one look and
nearly all one cloth colour, so hair, headwear, coat, second colour and prop tell them apart, and each wears an aurora
knot. The surveyor and the Leviathan watcher keep the beards of their named designs. The four traders lose the borrowed
merchant beard and turban and wear what their looks say (Halla a hood, the three outpost traders nothing). Meeting Stones
and mailboxes are not people. Editable sources: SpriteMaker `data/exports/frostwake-npcs-20261201/`.

## Sunward Vale (2026-12-01, silent update)

Fourteen new designs (humans, as in the earlier art): six people at Millbridge, three at Honeywood Steading, three at
Wickerfield Post and two at Elderroot Camp; the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow designs.
With Frostwake that makes 368 designs and 512 placements. Skin and hair follow the authored look. All fourteen share one
NPC colour, so hair, headwear, coat, second colour and tool tell them apart, and each hamlet wears its own badge (wheat
knot, comb cell, straw cross, acorn). Headwear follows each person's current drawing. Only Rowan Alder is bearded (named
art; no look authors one). Hettie Cobb and the three outpost traders lose the borrowed merchant beard and turban and wear
what their looks say. The Meeting Stones and mailboxes are not people. The procedural-Spirit-Guide control moved from
`spirit_guide_20_0` to `spirit_guide_21_0` (Ribbonwild). Editable sources: SpriteMaker
`data/exports/sunward-npcs-20261201/`.

## The Ribbonwild (2026-12-01, silent update)

Fifteen new designs (humans, as in the earlier art): six people at Jubilee Crossroads and three at each of the three
outposts (Bunting, Tassel and Garland); the Travel Masters, Spirit Guides and Fisher reuse the Greenmeadow designs. With
Sunward Vale that makes 383 designs and 538 placements. Skin and hair follow the authored look and cloth the NPC colour.
The six Jubilee folk share one look and colour, so hair, headwear, coat, second colour and prop tell them apart, and each
court wears its own rosette (Jubilee pink, teal and violet; Bunting rose; Tassel violet; Garland gold). Headwear follows
each person's current drawing. Only the Rest-Warden Ruben Marigold is bearded (named art; no look authors one). Jasper
Gleam and the three outpost traders lose the borrowed merchant beard and turban and wear what their looks say (Jasper a
feather cap, the traders nothing). Meeting Stones and mailboxes are not people. The three villager entries sharing
`ribbonwild.txt` are unchanged. The procedural-Spirit-Guide control moved from `spirit_guide_21_0` to
`spirit_guide_22_0` (Tanglecrown). Editable sources: SpriteMaker `data/exports/ribbonwild-npcs-20261201/`.

## The Tanglecrown (2026-12-01, silent update)

Sixteen new designs, **human** (owner's answer): seven people of the Banyan landing and its boardwalk (including the
temple scholar and the stranded hatchling bearer) and three each at the Rootgate, Drumroot and Stilt posts; the Travel
Masters, Spirit Guides and Fisher reuse the Greenmeadow designs. With the Ribbonwild that makes 399 designs and 565
placements. Skin and hair follow the authored look. All sixteen share one NPC colour, so hair, headwear, coat, second
colour and prop tell them apart, and each camp wears a badge (banyan leaf, jade gate knot, little drum, caiman scale; the
scholar alone a raindrop). No look authors a beard, so nobody has one. The provisioner and the three outpost traders lose
the borrowed merchant beard and turban and wear what their looks say. Tamsin carries the raptor hatchling in its basket;
while escorted the game draws the player compositor, as before. The Meeting Stones and mailboxes are not people. The
procedural-Spirit-Guide control is `spirit_guide_25_0` (the Lapis Erg). Editable sources: SpriteMaker
`data/exports/tanglecrown-npcs-20261201/`.

## Veyrroot (2026-12-01, silent update)

52 new designs, one for each of 52 people of Veyrroot Canopy and Veyrroot Heartwood, all **treefolk** (the owner's standing rule:
humanoid with bark): bark skin with grain and knots, leaf hair, two branch boughs budding in their own way and root feet.
That makes 451 designs and 625 placements, and each carries `species: 'treefolk'` in the manifest. Bark and leaf keep the
colours the game drew the person in; cloth keeps the NPC colour, which most residents share, so headwear, coat, second
colour, boughs and prop tell them apart. The five Branchwing couriers (Odo, Wren, Kade, Sol and Fenn) had one shared
picture in different colours; each now has a drawing in the same uniform with their own bark, leaf, boughs and hair. Only the retired logwarden wears a beard (a
moss one, as the named design). Fishers and Spirit Guides reuse the Greenmeadow designs. Meeting Stones, mailboxes and
the festival centrepieces are not people.

Changes of look to note: the five Canopy folk who still borrowed human pictures (path keeper, nectar keeper, leaf healer,
canopy trader and lookout) are now treefolk in their authored bark and leaf colours, and so is the alchemist Yrsa
Mosskettle, who keeps the authored apron and NPC colour; the Transmog Master and Enchanting Master stop borrowing another
resident's picture. The procedural-Spirit-Guide control stays `spirit_guide_25_0` (the Lapis Erg). Editable sources:
SpriteMaker `data/exports/veyrroot-npcs-20261201/`.

## The Yearwheel (2026-12-01, silent update)

Thirty-five new designs, **human** (owner's answer): the six people of each season court (Springmere, Solhaven,
Harvestwatch, Rimehold), the two Black Hour keepers and three each at the three outposts; the seven Travel Masters,
seven Spirit Guides and the Fisher reuse the Greenmeadow designs. With Veyrroot that makes 486 designs and 675
placements. Skin and hair follow the authored look and cloth the NPC colour. The six of a court share one authored look
and one colour, so hair style, headwear, coat, second colour and tool tell them apart. Each court wears its season badge
(blossom, sun, autumn leaf, snowflake), the keepers an hourglass and each post its own (cairn, shell, sun wheel). Only
Torv Coilbreaker (authored look) and Haldan Coppersong (his named drawing) have beards: the Rimehold folk and the three
outpost traders lose the borrowed beards and turbans. The Meeting Stones and mailboxes are not people. The
procedural-Spirit-Guide control stays `spirit_guide_25_0` (the Lapis Erg). Editable sources: SpriteMaker
`data/exports/yearwheel-npcs-20261201/`.

## The Eye Below (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_29`), has a human design of their own: authored skin, brown
hair, bald, no beard, the NPC cloth colour, a teal apron with an eye badge, a back frame of three spare lenses, a
glazier's hammer and a square sight on a brow band. That makes 487 designs and 676 placements. The Meeting Stone is not a
person, and the entrance warden stands in the Stormglass Flats. The other dungeons without an own smith keep the shared
art. Editable source: SpriteMaker `data/exports/eye-below-npcs-20261201/`.

## The Elder Hollow (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_30`), is **human** (owner's answer) and has a design of
their own: authored skin, brown hair, bald, no beard, the NPC cloth colour, a moss-green bark-leather apron with a leaf
badge, a resin pot and a drawknife, a back frame of pale elder staves with a shield blank and living shoots, an
iron-hooped rootwood mallet and a leaf sprig on a headband. That makes 488 designs and 677 placements. The Elder Hollow
keeper (`sun_keeper`) stands in Sunward Vale and belongs to that batch; the Meeting Stone is not a person. Editable
source: SpriteMaker `data/exports/elder-hollow-npcs-20261201/`.


## The Seed Vault (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_33`), is one of the **treefolk** (owner's answer, like the
Heartwood residents above the vault) and has a design of their own. Only a human look was authored, so they take the
common treefolk bark and leaf; cloth keeps the NPC colour, and they have no beard. They wear forked boughs, a bark-slab
apron with a sprouting-seed badge, a husk-seed mallet banded in bark and a rack of two spare staves and a ribbed seed
shield. That makes 489 designs and 678 placements. The Seed Vault custodian stands in Veyrroot Heartwood and belongs to
that batch; the Meeting Stone is not a person. Editable source: SpriteMaker `data/exports/seed-vault-npcs-20261201/`.
## Temple of the Rain Crown (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_32`), is **human** (owner's answer) and has a design of
their own: authored skin, brown hair, bald, no beard, the NPC cloth colour, a teal oilcloth apron with a gilt raindrop,
a coil of gate rope and iron wedges at the belt, a spare sluice wheel on a back frame, a violet floodstone gate hammer
and a knotted teal sweatband. That makes 490 designs and 679 placements. The temple scholar (`tangle_scholar`)
stands in the Tanglecrown and belongs to that batch; the Meeting Stone is not a person. Editable source: SpriteMaker
`data/exports/rain-crown-npcs-20261201/`.


## The Sunken Astrolabe (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_34`), is **human** (owner's answer) and has a design of
their own: authored skin, brown hair, bald, no beard, rust sleeves in the NPC cloth colour, a navy instrument-maker's
apron with a brass star badge, a rolled star chart at the hip, a spare brass great wheel and a steel meridian ring on a
back frame, a brass gear hammer with a turquoise hub stone and a headband with a loupe pushed up off the brow. That makes
491 designs and 680 placements. The Astrolabe seer stands in the Lapis Erg and belongs to that zone's batch; the Meeting
Stone is not a person. Editable source: SpriteMaker `data/exports/sunken-astrolabe-npcs-20261201/`.
## The Blooming Labyrinth (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_36`), is **human** (owner's answer) and has a design of
their own: authored skin, brown hair, bald, no beard, the NPC cloth colour, a moss-green apron with a pink blossom, three
spare panes of stained glass on a carrying frame, pruning snips, a sea-glass mallet, leather cuffs and a vine headband
with one blossom. That makes 492 designs and 681 placements. The Meeting Stone is not a person. Editable
source: SpriteMaker `data/exports/blooming-npcs-20261201/`.

## The Solar Crucible (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_37`), is **human** (owner's answer) and has a design of their
own: authored skin, brown hair, bald, no beard, the NPC cloth colour, a blue-iron apron badged with a gold sun, a spare
crucible lid and a spare crucible on a carrying frame, a forge hammer with a molten face, iron cuffs and smoked goggles
pushed up on the bald crown. That makes 493 designs and 682 placements. The Meeting Stone is not a person.
Editable source: SpriteMaker `data/exports/solar-crucible-npcs-20261201/`.

## The Thunderheart Gate (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_35`), is **human** (owner's answer) and has a design of
their own: authored skin, brown hair, bald, no beard, the NPC cloth colour, brass storm goggles pushed up on the crown, a
storm-blue oilskin apron with a gold bolt, a coil of copper wire and tuning irons at the belt, a copper coil and two
lightning rods on a back board and a slate rod maul with copper striking caps. That makes 494 designs and 683
placements. The Meeting Stone is not a person, and the Stormgate travel master and storm warden stand in the Cairnspine
and belong to that batch. Editable source: SpriteMaker `data/exports/thunderheart-npcs-20261201/`.

## The Black Hour Foundry (2026-12-01, silent update)

The dungeon's two people are **human** (owner's answer, 2026-12-01) and each has a design of their own. Eydis, the last foundry worker (`null_witness`): the
authored skin, hair and violet hood, a long lilac robe in the NPC colour, a brass clock badge missing its minute, a cog
hairpin and a pocket watch with a wedge cut out. The Repair Smith (`dungeon_repair_44`): the authored bald head and brown hair,
smoked brass goggles on the crown, a black foundry apron with an acid hazard hem, a cogwheel and pendulum on a back board and a
pendulum maul. That makes 496 designs and 685 placements. Editable source: SpriteMaker
`data/exports/blackhour-npcs-20261201/`.


## The Amber Archive (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_38`), is **human** (owner's answer) and has a design of their
own: authored skin, brown hair, bald, no beard, the NPC cloth colour, an ink-blue apron badged with a brass book glyph, a
scroll frame with rolled scrolls and a spare ink bottle on the back, a ring of keys and a quill at the belt, a bookbinder's
hammer, ink-blue cuffs and reading spectacles pushed up on the bald crown. That makes 497 designs and 686 placements.
The Meeting Stone is not a person. Editable source: SpriteMaker `data/exports/amber-archive-npcs-20261201/`.

## The Silent Solstice (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_39`), is **human** (owner's answer, 2026-12-01) and has a
design of their own: authored skin, brown hair, bald, no beard, the NPC cloth colour, a navy headband with a gold sun
disc, a navy leather apron with a snow-fur hem, sun badge and hip ice chisel, a carrying board with a hanging candle
lantern and spare ice pick, and an ice-block maul. That makes 498 designs and 687 placements. The Meeting Stone
is not a person. Editable source: SpriteMaker `data/exports/solstice-npcs-20261201/`.
## The Chained Forge (2026-12-01, silent update)

The raid's two people are **human** (owner's answer, 2026-12-01) and each has a design of their own. Quartermaster Halla
(`cf_quartermaster`): the authored braid and hood, a long teal robe in the NPC colour, a bandolier of brass-rimmed links with a
contract seal and a brass balance in her hand. The Repair Smith (`dungeon_repair_46`): the authored bald head and brown hair, a red
sweatband, a scorched leather apron with a ragged ember hem, an anvil-and-tongs pack and a forge hammer. That makes 500
designs and 689 placements. Editable source: SpriteMaker `data/exports/forge-npcs-20261201/`.

## The Thousandfold Pavilion (2026-12-01, silent update)

The dungeon's one person, its Repair Smith (`dungeon_repair_31`), has a **human** design of their own (the dungeon is
dry): authored skin, brown hair, bald, no beard, the NPC cloth colour, a plum work apron with a folded paper-crane badge,
a pocket of paste brush and slips, a bamboo back frame carrying an open fan and a furled lacquer parasol, a lacquer
barrel mallet and a rose headband with a tiny paper crane. That makes 501 designs and 690 placements. The Pavilion
keykeeper (`ribbon_keeper`) stands in the Ribbonwild and already has a drawing; `travel_pavilion` uses the shared Travel
Master; the mailbox and Meeting Stone are not people. Editable source: SpriteMaker
`data/exports/thousandfold-npcs-20261201/`.

## The Lapis Erg people (2026-12-02, silent update)

Seventeen people of the Lapis Erg have a drawing of their own (a dry desert: all **human**; the owner was not asked, as in the other
dry zones): Sahra Bluewell, Nima Reedglass, Ivo Starfold, Basma Silk, Tarek Windstep, Ruma Sunward, Laleh of the Lens, Zahir
Dunereins, the three Wallwatch folk, the three Saltpan folk and the three Eastwell folk. Skin and hair keep the authored look, a
hood keeps its authored colour, cloth keeps the NPC colour and nobody wears a beard; each carries a different tool (bucket,
alembic, map, scales, bow, halberd, telescope, reins, pelts, satchel, spear, tongs, purse, ledger). The four Travel Masters, five
Spirit Guides and the Fisher share the common designs. That makes 518 designs and 718 placements (530 and 736 with GM Island, below). The test's "other zones keep their
procedural Spirit Guide" control moved to the Skaldholm festival dancer (`festival_dance_christmas_4`), because no Spirit Guide is
unassigned any more. Editable source: SpriteMaker `data/exports/lapis-npcs-20261202/`.

## GM Island (2026-12-02, silent update)

Owner: "redo them". The twelve people of the GM-only island have a drawing of their own, all **human**: the six festival-village
keepers (Hollyhaven, Midnight Quay, Pumpkin Hollow, Sunribbon, Blossombell, Roseheart; each a different hat and hat colour, from a
bobble beanie to a bonnet) and the six island staff (Edda the Summoner, Torvald the Quartermaster, Saga the Class Mentor, Runa the
Recruiter, Bjorn the Trainer, the Isle Warden), each with a different tool. They keep the identity of the old figure (skin, hair,
NPC colour); only the Isle Warden wears a beard. The six Spark Keepers (`gmi_travel_*`) share the common Travel Master. That makes
530 designs and 736 placements. Editable source: SpriteMaker `data/exports/gmi-npcs-20261202/`.
