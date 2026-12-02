//! The six stranded people with an escort quest are drawn with the look their escort will have (client
//! `escort-look.js`), so nothing changes when the journey starts. This pins the server's look for every escort NPC to
//! `tests/fixtures/escort-looks.txt`; the client test builds the same look from the NPC's own definition.
//! Regenerate after a deliberate change: `ESCORT_LOOKS_WRITE=1 cargo test escort_look`.
use super::escort::escort_character;
use super::wyrd_tests::world;

#[test]
fn every_escort_person_has_the_look_pinned_in_the_fixture() {
    let w = world();
    let mut out = serde_json::Map::new();
    for m in &w.maps {
        for n in &m.npcs {
            let Some(def) = n.escort.as_ref() else { continue };
            let c = escort_character(def, &n.name).expect("a known class");
            out.insert(n.id.clone(), serde_json::to_value(c.appearance_look()).unwrap());
        }
    }
    assert!(out.len() >= 6, "the six escort people exist: {}", out.len());
    let text = serde_json::to_string_pretty(&out).unwrap() + "\n";
    let path = concat!(env!("CARGO_MANIFEST_DIR"), "/../tests/fixtures/escort-looks.txt");
    if std::env::var("ESCORT_LOOKS_WRITE").is_ok() {
        std::fs::write(path, &text).unwrap();
    }
    assert_eq!(
        std::fs::read_to_string(path).expect("run with ESCORT_LOOKS_WRITE=1 once"),
        text,
        "an escort's look changed: the stranded person would change appearance when the journey starts"
    );
}
