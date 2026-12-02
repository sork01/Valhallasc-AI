# Stranded people look like their escort

Six people have an escort quest: Lotta Millward (`apple_lotta`, Greenmeadow), Ulf Greyboots (`ford_ulf`, zone 1), Sif Whitehand
(`rime_pk_sif`, 2), Per Fenmark (`fen_gr_per`, 3), Eydis Mapwright (`wyrd_eydis`, 6) and Tamsin Reedfoot (`tangle_hatchling`, 22).
When the journey starts the server swaps the standing person for an escort `Player` (`World::try_start_escort`), drawn with the
class sprite. They used to be drawn with `NpcArt` designs, so the person changed appearance at that moment.

Now the person is drawn with the escort's own model from the start:

- `escort_character(def, name)` (`server/src/world/escort.rs`) builds the hero an escort becomes: `Character::mercenary(class, level, name)`
  plus gender, hair and skin from the person's `escort` definition. `try_start_escort` uses it, and so does the fixture test.
- `client/escort-look.js` (`window.EscortLook`) rebuilds that look from the same `escort` block in `world.js` and the item catalog:
  default armour and weapon per class, and the best plain green (uncommon, no `source`, not `_b`/`_c`) cloak the escort's level allows,
  the last one winning a tie. It loads the class sprite through `Field.loadSprite` and draws it standing still, facing the camera.
- `City.drawNpc` uses it (`ownModel`) once the sprite has loaded; until then the old art stands in. The name plate and quest marker
  height, the dialogue portrait and the seasonal hat follow: a person drawn as the player model wears no seasonal hat, because the escort
  player wears none (otherwise the hat would vanish on the first step).
- `tests/fixtures/escort-looks.txt` is the one truth both sides are pinned to. Rust `escort_look_tests.rs` checks that the server's looks equal it
  (`ESCORT_LOOKS_WRITE=1 cargo test escort_look` regenerates it after a deliberate change); `tests/escort-look.cjs` checks that the client builds the
  same looks (`MUTATE=level|gender|hair|class` must fail); `tests/escort-look-ui.cjs` starts Ulf's escort for real and compares every
  solid pixel of the escort player with the person drawn a moment before (`MUTATE=1` drops the cloak and must fail).
- A new escort person needs nothing else: add the `escort` block and regenerate the fixture. A change to the starter cloak rule or to
  `Look::default()` fails the fixture test until the client follows.

Not changed: the escort still appears one tile diagonally from the person (`try_start_escort` starts at `+1,+1`), so there is a small hop when the
journey begins (server change; offered, not done).
