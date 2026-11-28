# Greenmeadow SpriteMaker NPCs — 1.16.2 candidate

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
bash scripts/test-touch-bounded.sh tests/spritemaker-npcs-ui.cjs
```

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
