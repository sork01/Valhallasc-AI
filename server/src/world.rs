use crate::{
    items::*,
    model::*,
    perks::{boosted_chance, copies},
    sets as set_catalog,
    skills::{self, BuffKind, Effect},
    store::Store,
};
use serde::Serialize;
use serde_json::{Value, json};
use std::collections::BTreeMap;
use tokio::sync::{mpsc, oneshot, watch};

mod alchemy;
mod blacksmithing;
mod enchanting;
mod fishing;
mod fishing_workshop;
mod mend_proc;
#[cfg(test)]
mod fishing_workshop_tests;
#[cfg(test)]
mod fishing_tests;
mod achievements;
mod activity;
/// Face a hero the way an atlas path demands: a `walk` portal only fires for a hero moving out through its side.
#[cfg(test)]
fn walk_out(p: &mut Player, gate: &Portal) {
    p.moving = true;
    if let Some(side) = gate.walk {
        p.input = Point {
            x: f64::from(side[0]),
            y: f64::from(side[1]),
        };
    }
}
/// The Empty Seat quests and the yearly festival quests: the overlays that reach many zones.
#[cfg(test)]
fn narrow_overlay_quest(id: &str) -> bool {
    id.starts_with("fisher_")
        || id.starts_with("es_")
        || [
            "halloween_",
            "christmas_",
            "easter_",
            "solstice_",
            "valentine_",
            "newyear_",
        ]
        .iter()
        .any(|p| id.starts_with(p))
}

/// Mailboxes, festival dancers and the one-per-season shrine: the overlays that reach many zones.
#[cfg(test)]
fn narrow_overlay_npc(id: &str) -> bool {
    const SEASONAL: [&str; 6] = [
        "christmas_tree",
        "easter_shrine",
        "solstice_pole",
        "valentine_shrine",
        "newyear_launchpad",
        "halloween_lantern",
    ];
    id.starts_with("fisher_")
        || id.starts_with("mailbox_")
        || id.starts_with("festival_dance_")
        || SEASONAL.contains(&id)
}

/// People that overlays add to zones: mailboxes, festival dancers and the one-per-season shrine.
#[cfg(test)]
pub(crate) fn overlay_npc(id: &str) -> bool {
    const SEASONAL: [&str; 6] = [
        "christmas_tree",
        "easter_shrine",
        "solstice_pole",
        "valentine_shrine",
        "newyear_launchpad",
        "halloween_lantern",
    ];
    // Later dungeons hang an entrance guide on their host zone (barrow_, keel_, span_, null_, raid_key_keeper).
    id.starts_with("fisher_")
        || id.starts_with("mailbox_")
        || id.starts_with("spirit_guide_")
        || id.starts_with("festival_dance_")
        || SEASONAL.contains(&id)
        || ["barrow_", "keel_", "span_", "null_", "raid_key_keeper"]
            .iter()
            .any(|p| id.starts_with(p))
}

/// People that overlays after the zone designs add: dungeon Meeting Stones, Alchemists, Enchanting and Transmog masters
/// and Fishers.
#[cfg(test)]
pub(crate) fn service_overlay_npc(id: &str) -> bool {
    ["dungeon_stone_", "alchemy_", "fisher_"].iter().any(|p| id.starts_with(p))
        || id.ends_with("_transmog")
        || id.ends_with("_enchanting")
}

/// People a zone's own generator placed.
#[cfg(test)]
pub(crate) fn authored_npc_count(m: &Map) -> usize {
    m.npcs.iter().filter(|n| !narrow_overlay_npc(&n.id)).count()
}

/// Like `authored_npc_count`, but also leaving out the dungeon entrance guides.
#[cfg(test)]
pub(crate) fn hosted_npc_count(m: &Map) -> usize {
    m.npcs.iter().filter(|n| !overlay_npc(&n.id)).count()
}
/// Hold the hero's input toward the way out of a `walk` portal for one tick (call it before each `update_player`).
#[cfg(test)]
fn push_through(w: &mut World, session: u64, gate: &Portal) {
    let time = w.time;
    let p = w.players.get_mut(&session).unwrap();
    walk_out(p, gate);
    p.input_at = time;
}

/// A Spark Travel master must link to the places a test names. The atlas routes (`compact_atlas`) add reciprocal
/// links between neighbouring hubs, so the list is a floor rather than the whole answer.
#[cfg(test)]
pub(crate) fn assert_links_include(links: &[String], expected: &[&str]) {
    for want in expected {
        assert!(
            links.iter().any(|l| l == want),
            "link {want} absent, links are {links:?}"
        );
    }
}
/// Enemies and quests a zone's own generator authored. The Ember Key crosses (`ember_firelord`), the Empty Seat foes
/// (`es_foe_*`) and its handoff quests (`es_*`) are overlays that later systems add to many zones, so a zone test that
/// pins its own counts must not count them.
#[cfg(test)]
pub(crate) fn authored_counts(m: &Map) -> (usize, usize) {
    let slimes = m.slimes.iter().filter(|s| !overlay_enemy(&s.kind)).count();
    let quests = m
        .quests
        .iter()
        .filter(|q| !narrow_overlay_quest(&q.id))
        .count();
    (slimes, quests)
}

/// Like `authored_counts`, but also leaving out the entrance guides and quests that later dungeons hang on their
/// host zone (Nornroot on the Wyrdwood, the Longship on the Deep, the arena trials on a city).
#[cfg(test)]
pub(crate) fn hosted_counts(m: &Map) -> (usize, usize) {
    let (slimes, _) = authored_counts(m);
    let quests = m.quests.iter().filter(|q| !overlay_quest(&q.id)).count();
    (slimes, quests)
}

/// Enemies that overlays put in many zones: the Ember Key crosses, the Empty Seat foes and the yearly hunts. They belong to
/// no zone's own level range (a chest's gear tier must ignore them: `chest_area_profile`).
pub(crate) fn overlay_enemy(kind: &str) -> bool {
    kind == "ember_firelord"
        || kind.starts_with("es_foe")
        // The yearly hunts (world/seasonal_hunt.rs).
        || matches!(
            kind,
            "hollow_rider" | "grinch" | "briarheart" | "bloomwarden" | "birchcrown" | "starrocketeer"
        )
}

/// The Empty Seat chapters and handoffs and the yearly festival quests are added to zones by overlays.
#[cfg(test)]
pub(crate) fn overlay_quest(id: &str) -> bool {
    id.starts_with("fisher_")
        || id.starts_with("es_")
        || [
            "halloween_",
            "christmas_",
            "easter_",
            "solstice_",
            "valentine_",
            "newyear_",
            // Later dungeons hang an entrance guide and quests on their host zone, and the arena gives its trials.
            "entry_",
            "barrow_",
            "keel_",
            "span_",
            "null_",
            "raid_key",
            "arena_",
        ]
        .iter()
        .any(|p| id.starts_with(p))
}
#[cfg(test)]
mod activity_tests;
#[cfg(test)]
mod aggro_level_tests;
#[cfg(test)]
mod elite_hire_tests;
mod ambient;
mod bank;
#[cfg(test)]
mod compact_atlas_tests;
#[cfg(test)]
mod cutscene_tests;
mod guards;
mod inspect;
mod transmog;
mod landing;
#[cfg(test)]
mod landing_tests;
#[cfg(test)]
mod leadshoes_tests;
mod mail;
#[cfg(test)]
mod raid_reward_tests;
mod shop;
mod signature;
#[cfg(test)]
mod zone_shape_tests;
use bank::BankRequest;
#[cfg(test)]
mod asterion_tests;
#[cfg(test)]
mod astral_tests;
#[cfg(test)]
mod blackhour_tests;
mod boss_mechanics;
mod boss_signs;
#[cfg(test)]
mod boss_signs_tests;
#[cfg(test)]
mod cairn_tests;
#[cfg(test)]
mod cathedral_tests;
#[cfg(test)]
mod chained_forge_tests;
mod chests;
mod chime;
#[cfg(test)]
mod christmas_tests;
#[cfg(test)]
mod consumable_audit;
mod consumables;
mod cutscene;
mod damage_meter;
#[cfg(test)]
mod damage_meter_tests;
mod dance;
mod daynight;
#[cfg(test)]
mod daze_tests;
mod debug;
#[cfg(test)]
mod deep_tests;
#[cfg(test)]
mod dormant_zone_tests;
#[cfg(test)]
mod dps_tests;
#[cfg(test)]
mod duel_tests;
#[cfg(test)]
mod dungeon_admission_tests;
#[cfg(test)]
mod dungeon_difficulty_tests;
#[cfg(test)]
mod dungeon_solo_tests;
#[cfg(test)]
mod easter_tests;
#[cfg(test)]
mod elder_hollow_tests;
#[cfg(test)]
mod emberwake_tests;
mod empty_seat;
#[cfg(test)]
mod empty_seat_tests;
#[cfg(test)]
mod epic_drop_tests;
mod escort;
#[cfg(test)]
mod eye_below_tests;
mod festival_dance;
#[cfg(test)]
mod frostwake_tests;
mod gauntlet;
#[cfg(test)]
mod gauntlet_tests;
mod gm_test;
mod gm_island;
#[cfg(test)]
mod gm_island_tests;
#[cfg(test)]
mod gm_test_tests;
mod gm_visibility;
#[cfg(test)]
mod halloween_tests;
#[cfg(test)]
mod heartwood_tests;
#[cfg(test)]
mod hierloom_tests;
mod hold;
mod hour_shards;
mod quest_drops;
#[cfg(test)]
mod quest_drops_tests;
mod instances;
#[cfg(test)]
mod lapis_tests;
mod leadshoes;
#[cfg(test)]
mod longship_tests;
mod mercs;
#[cfg(test)]
mod escort_look_tests;
#[cfg(test)]
mod mount_sources_tests;
#[cfg(test)]
mod mount_speed_tests;
#[cfg(test)]
mod underwater_mount_tests;
#[cfg(test)]
mod nacre_tests;
#[cfg(test)]
mod newyear_tests;
#[cfg(test)]
mod nornroot_tests;
#[cfg(test)]
mod orrery_tests;
#[cfg(test)]
mod owner_fixes_tests;
#[cfg(test)]
mod pack_recovery_tests;
mod packs;
mod partyxp;
#[cfg(test)]
mod perks_tests;
#[cfg(test)]
mod prism_tests;
mod pursuit;
mod pvp;
mod quest_journal;
#[cfg(test)]
mod quest_journal_tests;
mod raid;
mod raid_key;
#[cfg(test)]
mod raid_key_tests;
#[cfg(test)]
mod raid_pack_tests;
#[cfg(test)]
mod raid_support_tests;
#[cfg(test)]
mod rain_crown_tests;
mod ranged;
mod rebirth;
#[cfg(test)]
mod resource_tests;
mod resources;
#[cfg(test)]
mod rested_tests;
#[cfg(test)]
mod ribbonwild_tests;
mod rolls;
#[cfg(test)]
mod rotation_tests;
mod seasonal_cities;
#[cfg(test)]
mod seasonal_cities_tests;
mod seasonal_hunt;
#[cfg(test)]
mod seed_vault_tests;
mod sets;
#[cfg(test)]
mod sky_tests;
#[cfg(test)]
mod skybridge_tests;
mod social;
#[cfg(test)]
mod solo_elite_tests;
#[cfg(test)]
mod solstice_tests;
#[cfg(test)]
mod stormglass_tests;
#[cfg(test)]
mod sunken_astrolabe_tests;
#[cfg(test)]
mod sunward_tests;
#[cfg(test)]
mod tanglecrown_tests;
#[cfg(test)]
mod thousandfold_tests;
mod trade;
mod travel;
#[cfg(test)]
mod ttk;
#[cfg(test)]
mod valentines_tests;
#[cfg(test)]
mod vault_tests;
#[cfg(test)]
mod vendor_weapon_tests;
#[cfg(test)]
mod veyrroot_tests;
mod weather;
#[cfg(test)]
mod worldheart_tests;
#[cfg(test)]
mod wyrd_tests;
#[cfg(test)]
mod yearwheel_tests;

pub type Peer = mpsc::Sender<Value>;
const KING_SPAWN_MIN: f64 = 300.;
const KING_SPAWN_MAX: f64 = 600.;
pub(crate) const PLAYER_RADIUS: f64 = 0.3;
/// Every enemy rolls its level within this distance of its kind's default level.
pub const LEVEL_SPREAD: i32 = 2;
/// How close (tiles) a target must be to count for a boss's soft enrage clock.
const ENRAGE_RANGE: f64 = 14.;
/// How close (to its edge) a melee monster must be to start winding up, and how close the lunge must end to land.
/// Both grew 0.35 with the player melee reach (MELEE-REACH, 2026-11-10).
const ENEMY_WINDUP_REACH: f64 = 1.5;
const ENEMY_HIT_REACH: f64 = 1.25;
/// An open-world enemy keeps chasing a target within this many tiles, even past `HOME_LEASH_RANGE`.
/// Dungeons and raids (`hunting`) ignore both bounds and chase without limit.
const CLOSE_CHASE_RANGE: f64 = 9.;
const HOME_LEASH_RANGE: f64 = 14.;
/// Health and damage change by this fraction per level from the default; gold changes by 10%. XP does not scale
/// this way: an enemy pays `enemy_xp(level)`, set by its own level alone.
const LEVEL_HP_DAMAGE: f64 = 0.12;
/// Zone 0. Kills here pay half XP (see `Slime::kill_xp`).
const GREENMEADOW_ZONE: usize = 0;
/// Fights ran too fast, so every hit a player lands and every hit a player takes is cut to this share.
const DAMAGE_DEALT_SCALE: f64 = 0.25;
/// Gold an enemy drops, as a fraction of its `Slime.gold` (owner, 2026-10-21: half). Applied where the kill pays, so the
/// catalogue and spawn values stay as authored. Chests, quests and sales are not scaled.
const MOB_GOLD_SCALE: f64 = 0.5;
/// What a kill actually drops: the authored gold, halved, but never nothing from an enemy that carries any.
fn mob_gold(authored: u32) -> u32 {
    match authored {
        0 => 0,
        g => ((g as f64 * MOB_GOLD_SCALE).round() as u32).max(1),
    }
}
const DAMAGE_TAKEN_SCALE: f64 = 0.25;
/// A player cannot take another portal for this long after arriving. Arrival points sit outside every gate, so this only
/// guards against bouncing; it must stay below the walk from an arrival point to its gate (about 0.65 s).
const PORTAL_DELAY: f64 = 0.5;
/// The longest a fallen hero is held down by a boss fight that has not ended (`BOSSMECH-DEATH`), seconds.
const FALLEN_HOLD_MAX: f64 = 600.;
const RAID_FALLEN_HOLD_MAX: f64 = 2400.;
/// Who is joining: an anonymous guest (a server-issued key, or a look for a new character) or a logged-in account
/// (a character it owns, or a look for a new one). The account id comes from a checked login session.
pub enum Identity {
    Guest {
        token: Option<String>,
        look: Option<Look>,
    },
    Account {
        id: String,
        /// The login is a game master's (`Account::is_gm`): it may hold one extra, administrator character.
        gm: bool,
        character: Option<String>,
        look: Option<Look>,
    },
}
/// Ordinary characters one account may hold. A game master's account has one more slot, for the administrator character.
pub const MAX_ACCOUNT_CHARACTERS: usize = 5;
// A Join carries a whole Look and is sent once per connection, so boxing it would only add noise.
#[allow(clippy::large_enum_variant)]
pub enum Command {
    Join {
        session: u64,
        identity: Identity,
        peer: Peer,
        reply: oneshot::Sender<Result<Value, String>>,
    },
    Message {
        session: u64,
        message: ClientMessage,
    },
    Leave {
        session: u64,
    },
    Shutdown {
        reply: oneshot::Sender<()>,
    },
}

struct Player {
    fishing: fishing::Session,
    mining: Option<blacksmithing::Mining>,
    picking: Option<alchemy::Picking>,
    alchemy_potion: Option<crate::alchemy::ActiveBrew>,
    alchemy_suppressed: bool,
    enchanting: enchanting::Session,
    character: Character,
    peer: Peer,
    input: Point,
    input_at: f64,
    goal: Option<Point>,
    target: Option<usize>,
    arena_target: Option<u64>,
    face: Point,
    moving: bool,
    walk: f64,
    /// Elapsed dance time, shared with observers; never saved with the character.
    dance: Option<f64>,
    festival_dance: Option<festival_dance::Circuit>,
    attack: f64,
    cooldown: f64,
    hit: bool,
    hurt: f64,
    last_hurt: f64,
    combat_left: f64,
    dead_time: f64,
    /// Down in a zone where a final boss fight is running: stays down until it ends (`BOSSMECH-DEATH`).
    fallen: bool,
    /// Wearing the lead shoes of the deep (`world/leadshoes.rs`); derived from the zone each tick, never saved.
    shoed: bool,
    /// The kind of place the hero stood in at the previous tick, to notice a crossing (`world/cutscene.rs`); never saved.
    env: Option<cutscene::Env>,
    /// While a crossing cutscene plays (client side, input locked) nothing can hunt or hurt the hero until this time.
    cutscene_until: f64,
    /// A test asked this hero's session for cutscenes on a test server (`enable_cutscenes`).
    cutscene_test: bool,
    /// A pack death returns to the entrance, even after an earlier boss rally.
    pack_death: bool,
    dash: f64,
    dash_cd: f64,
    dash_direction: Point,
    dash_speed: f64,
    dash_mult: f64,
    dash_hits: Vec<usize>,
    dash_foe_hits: Vec<u64>,
    /// Seconds left of a stun from a skill in a PvP fight (`pvp_hit`): no moving, attacking or casting.
    stun: f64,
    /// Seconds left of a rear enemy hit's daze: walking speed is halved; actions remain available.
    daze: f64,
    /// Seconds left of a root from a skill in a PvP fight: no moving, but attacks and casts (dashes excepted) work.
    root: f64,
    /// Share of healing received that is lost while `wound_left` runs (see `Skill::wound`).
    wound: f64,
    wound_left: f64,
    /// Seconds left in which this player counts as in a PvP fight (a blow dealt or taken, `pvp_hit`): healing is
    /// scaled by `PVP_DAMAGE_SCALE`, as damage is.
    pvp_fight: f64,
    /// Damage from players still to be soaked up by a ward (`Skill::absorb`) while `absorb_left` runs.
    absorb: f64,
    absorb_left: f64,
    forge_ward: f64,
    forge_ward_left: f64,
    dash_skill: String,
    skill_cd: BTreeMap<String, f64>,
    /// Seconds left in which Mend costs nothing (`world/mend_proc.rs`).
    mend_free_left: f64,
    set_cd: BTreeMap<String, f64>,
    set_shield: f64,
    set_shield_left: f64,
    set_ranged_left: f64,
    set_stillness_left: f64,
    set_amber: Option<(String, f64)>,
    buffs: Vec<Buff>,
    /// Seconds until any potion can be drunk again.
    potion_cd: f64,
    /// Seconds until any meal can be eaten again (one timer for every meal tier).
    meal_cd: f64,
    /// Food healing not yet announced to the client.
    food_shown: f64,
    chat_at: f64,
    /// When this connection last asked to inspect someone (rate limit, see world/inspect.rs).
    inspect_at: f64,
    service_at: f64,
    shop: shop::Session,
    bag_notice_at: f64,
    portal_at: f64,
    /// The last tick a Spark flight moved this hero (flights cross gates and land without playing crossing cutscenes; world/cutscene.rs).
    spark_at: f64,
    /// Seconds until the dock's skipper greets a hero who arrived by ship (once per connection; world/landing.rs).
    greet_in: f64,
    /// Opt-in status is deliberately cleared on reconnect.
    pvp_flag: bool,
    /// Personal god mode of a game master (the debug command `set_god_mode`): no damage for this player only.
    god: bool,
    /// GM visibility is transient and resets on login and every zone change.
    hidden: bool,
    visible_zone: usize,
    /// Set on a hired mercenary: the character id of the player who hired it (see world/mercs.rs).
    merc: Option<String>,
    /// The particular group objective this fighter was hired for; Meeting Stone hires have no quest contract.
    merc_quest: Option<String>,
    /// The private copy in which an instance mercenary was hired.
    merc_instance: Option<usize>,
    /// Set when an outdoor hire's hirer falls: the time it dies for good. Instance contracts never acquire this deadline.
    merc_doom: Option<f64>,
    merc_navigation: mercs::Navigation,
    /// A temporary autonomous adventurer in an occupied shared zone.
    ambient: Option<ambient::Ambient>,
    /// Set on a stranded person walking an escort quest's route (see world/escort.rs). Always with `merc` set to the
    /// character being escorted for, so an escort is never saved, counted as online or put in a party.
    escort: Option<escort::Escort>,
    /// Set on the opponent of an arena gauntlet run (see world/gauntlet.rs). Always with `merc` set to the hero's
    /// character id, so an opponent is never saved, counted as online or put in a party.
    gauntlet: bool,
    /// Stationed outpost or town guard (see world/guards.rs): never saved, counted online, or rewarded kills/loot.
    guard: Option<guards::Guard>,
    /// The confirmation from the last `rebirth_preview` (docs/rebirth.md).
    rebirth_nonce: Option<rebirth::Nonce>,
    /// Frozen in amber by a boss mechanic: cannot move or act, and cannot be hurt, until the cocoon is broken.
    frozen: bool,
}
const CORPSE_RESURRECT_RANGE: f64 = 15.;

impl Player {
    pub(super) fn is_human(&self) -> bool {
        self.merc.is_none()
            && self.ambient.is_none()
            && !self.gauntlet
            && self.guard.is_none()
    }
    pub(super) fn mark_corpse(&mut self, at: Point, in_instance: bool) {
        if in_instance {
            self.character.corpse = None;
            self.character.ghost = false;
        } else if self.is_human() {
            self.character.corpse = Some(Corpse {
                zone: self.character.zone,
                x: at.x,
                y: at.y,
                fx: self.face.x,
                fy: self.face.y,
            });
            self.character.ghost = false;
        }
    }
    // Called once when hp reaches 0: a death wears the worn gear down (docs/durability.md) and costs no XP. Mercenaries
    // and ambient adventurers have no durability. The notice says what happened to the gear.
    fn apply_death_penalty(&mut self) {
        self.dance = None;
        self.daze = 0.;
        self.enchanting = Default::default();
        let wear = if self.merc.is_some() || self.ambient.is_some() || self.guard.is_some() {
            DeathWear::default()
        } else {
            self.character.wear_worn_gear()
        };
        self.character.mounted = false;
        self.character.resource = Some(0.);
        self.combat_left = 0.;
        let text = if wear.broken > 0 {
            format!(
                "Your gear lost durability. Broken pieces: {}. Repair them at a smith.",
                wear.broken
            )
        } else if wear.worn > 0 {
            "Your gear lost durability. Repair it at a smith.".to_owned()
        } else {
            "You died.".to_owned()
        };
        let _ = self
            .peer
            .try_send(json!({"type":"notice","ok":false,"text":text}));
    }
    fn new(mut character: Character, peer: Peer) -> Self {
        character.normalize_mounts();
        character.fishing.initialize_skill();
        if character.hp <= 0. || character.spark_travel.is_some() {
            character.mounted = false;
        }
        if character.hp <= 0. {
            character.resource = Some(0.);
        } else {
            character.corpse = None;
            character.ghost = false;
            if character.look.class.resource_type() != "mana" {
                character.reset_resource();
            }
        }
        character.resource = Some(character.resource());
        let potion_cd = character.potion_cooldown_left();
        let meal_cd = character.meal_cooldown_left();
        let hidden = character.gm;
        let visible_zone = character.zone;
        Self {
            character,
            peer,
            input: Point::default(),
            fishing: Default::default(),
            mining: None,
            picking: None,
            alchemy_potion: None,
            alchemy_suppressed: false,
            enchanting: Default::default(),
            input_at: -99.,
            goal: None,
            target: None,
            arena_target: None,
            face: normalize(1., 1.),
            moving: false,
            walk: 0.,
            dance: None,
            festival_dance: None,
            attack: 0.,
            cooldown: 0.,
            hit: false,
            hurt: 0.,
            last_hurt: -99.,
            combat_left: 0.,
            dead_time: 0.,
            fallen: false,
            shoed: false,
            env: None,
            cutscene_until: -99.,
            cutscene_test: false,
            pack_death: false,
            dash: 0.,
            dash_cd: 0.,
            dash_direction: Point::default(),
            dash_speed: 15.,
            dash_mult: 0.,
            dash_hits: vec![],
            dash_foe_hits: vec![],
            stun: 0.,
            daze: 0.,
            root: 0.,
            wound: 0.,
            wound_left: 0.,
            pvp_fight: 0.,
            absorb: 0.,
            absorb_left: 0.,
            forge_ward: 0.,
            forge_ward_left: 0.,
            dash_skill: String::new(),
            skill_cd: BTreeMap::new(),
            mend_free_left: 0.,
            set_cd: BTreeMap::new(),
            set_shield: 0.,
            set_shield_left: 0.,
            set_ranged_left: 0.,
            set_stillness_left: 0.,
            set_amber: None,
            buffs: vec![],
            potion_cd,
            meal_cd,
            food_shown: 0.,
            chat_at: -99.,
            inspect_at: -99.,
            service_at: -99.,
            bag_notice_at: -99.,
            portal_at: -99.,
            spark_at: -99.,
            greet_in: 1.5,
            pvp_flag: false,
            god: false,
            hidden,
            visible_zone,
            merc: None,
            merc_quest: None,
            merc_instance: None,
            merc_doom: None,
            merc_navigation: mercs::Navigation::default(),
            ambient: None,
            escort: None,
            gauntlet: false,
            guard: None,
            rebirth_nonce: None,
            shop: shop::Session::default(),
            frozen: false,
        }
    }
    fn snapshot(&self) -> Value {
        let c = &self.character;
        let mut view = json!({"id":c.id,"look":c.appearance_look(),"zone":c.zone,"x":c.x,"y":c.y,"r":PLAYER_RADIUS,"hp":c.hp,"maxHp":c.max_hp(),"level":c.level,
            "xp":c.xp,"xpNeed":c.xp_need(),"gold":c.gold,"kills":c.kills,"quests":c.quests,"inventory":c.inventory,"equipment":c.equipment,"gearInstances":c.gear_instances,"bags":c.bags,"bagCapacity":c.bag_capacity(),"bagUsed":c.bag_used(),"fx":self.face.x,"fy":self.face.y,
            "attributes":c.attributes,"gearAttributes":c.gear_attributes(),"passiveAttributes":skills::passive_bonus(c.look.class, c.level),"statPoints":c.stat_points(),"attack":c.stats().0,"defense":c.stats().1,"critChance":c.crit_chance(),"attackCooldown":c.attack_cooldown(),"cooldownReduction":1.-c.cooldown_multiplier(),"dodgeChance":c.dodge_chance(),"hitChance":c.hit_chance(),
            "moving":self.moving,"walk":self.walk,"atkT":self.attack,"atkCd":self.cooldown,"hurtT":self.hurt,
            "dead":c.hp<=0.,"deadT":self.dead_time,"fallen":c.hp<=0. && self.fallen,"dashT":self.dash,"dashCd":self.dash_cd,
            "resource":c.resource(),"maxResource":c.max_resource(),"resourceType":c.look.class.resource_type(),"inCombat":self.combat_left>0.,
            "skillCd":self.skill_cd,"buffs":self.buffs,"potionCd":self.potion_cd,"mealCd":self.meal_cd,"explored":c.explored,"gm":c.gm,"god":self.god,"frozen":self.frozen,"travelStops":c.travel_stops,"sparkTravel":c.spark_travel,"mountOwned":c.mount_owned,"mounts":c.mounts,"mount":c.mount,"mounted":c.mounted,"reborn":{"count":c.rebirth_count(),"tier":c.rebirth_highest_tier()},"rebirthTiers":c.rebirth_tiers,"rebirthPerks":c.rebirth_perks(),"mountTint":c.mount_tint,
            "emberWard":if self.forge_ward_left>0. {self.forge_ward}else{0.},"emberWardLeft":self.forge_ward_left,"setCounts":c.set_counts(),"setCd":self.set_cd,"signatureWeapon":signature::weapon(c).map(|i|&i.id),
            "pvpFlag":self.pvp_flag,"stun":self.stun,"root":self.root,"absorb":if self.absorb_left > 0. { self.absorb.round() } else { 0. },"absorbLeft":self.absorb_left,"wound":if self.wound_left > 0. { self.wound } else { 0. },"woundLeft":self.wound_left,"pvpSupported":true,"inspectSupported":true,"hidden":self.is_hidden(),"escort":self.escort.as_ref().map(|e| json!({"npc":e.npc,"owner":e.owner})),"gauntlet":self.gauntlet});
        view["equippedLook"] = json!(c.look);
        view["weaponEnchant"] = json!(c.weapon_enchant());
        view["transmogs"] = json!(c.wardrobe.slots);
        view["abandonedQuests"] = json!(c.abandoned_quests);
        view["questGoldPercent"] = json!(c.quest_gold_percent());
        view["npcDiscountPercent"] = json!(c.npc_discount_percent());
        view["seasonalClaims"] = json!(c.seasonal_claims);
        view["seasonalRolls"] = json!(c.seasonal_rolls);
        if let Some(line) = self.fishing.line {
            view["fishing"] = line.view();
            if line.biting { view["fishDeadline"] = json!(line.deadline()); }
        }
        if c.fishing.total > 0 { view["fishingLog"] = json!(c.fishing); }
        let ore = c.blacksmithing.proficiency.skill > 0;
        let flowers = c.alchemy.proficiency.skill > 0;
        if ore || flowers {
            view["gathering"] = json!({ "ore": ore, "flowers": flowers });
        }
        if self.is_human() {
            let cap = crate::profession::MAX_SKILL;
            view["professions"] = json!({
                "fishing": {"skill": c.fishing.proficiency.skill, "maxSkill": cap},
                "blacksmithing": {"skill": c.blacksmithing.proficiency.skill, "maxSkill": crate::blacksmithing::MAX_SKILL},
                "enchanting": {"skill": c.enchanting.proficiency.skill, "maxSkill": cap},
                "alchemy": {"skill": c.alchemy.proficiency.skill, "maxSkill": crate::alchemy::MAX_SKILL},
            });
            view["learnedRecipes"] = json!({
                "enchanting": c.enchanting.recipes,
                "blacksmithing": c.blacksmithing.recipes,
                "alchemy": c.alchemy.recipes,
            });
        }
        view["daze"] = json!(self.daze);
        view["mendFree"] = json!(r2(self.mend_free_left));
        view["danceT"] = json!(self.dance);
        view["festivalDance"] = self
            .festival_dance
            .as_ref()
            .map_or(Value::Null, |r| r.view());
        view["festivalBuff"] = json!({"left":c.festival_spirit.left(crate::festival::now()),"until":c.festival_spirit.until,"season":c.festival_spirit.season});
        view["rested"] = json!({"percent":c.rested.percent()});
        view["achievementTitle"] = json!(c.achievement_title());
        view["achievementTitlePosition"] = json!(c.achievement_title_position());
        view["achievementPoints"] = json!(c.achievement_points());
        view["ghost"] = json!(c.hp <= 0. && c.ghost);
        view["corpse"] = json!(c.corpse);
        view["resurrectionSickness"] = json!(r2(c.resurrection_sickness));
        view["effectiveAttributes"] = json!(c.effective_attributes());
        view["tutorialDone"] = json!(c.tutorial_done);
        view["tutorialDisabled"] = json!(c.tutorial_disabled);
        view["landing"] = json!(c.landing);
        view
    }
    pub(super) fn is_ghost(&self) -> bool {
        self.character.hp <= 0. && self.character.ghost
    }
    fn is_hidden(&self) -> bool {
        self.character.gm && (self.hidden || self.character.zone != self.visible_zone)
    }
    /// What a client draws of a player seen across a seam: no inventory, quests or stats.
    fn across_view(&self) -> Value {
        let c = &self.character;
        json!({"id":c.id,"look":c.appearance_look(),"zone":c.zone,"x":r2(c.x),"y":r2(c.y),"r":PLAYER_RADIUS,"hp":r2(c.hp),"maxHp":r2(c.max_hp()),
            "level":c.level,"fx":r2(self.face.x),"fy":r2(self.face.y),"moving":self.moving,"walk":r2(self.walk),"atkT":r2(self.attack),"weaponEnchant":c.weapon_enchant(),
            "hurtT":r2(self.hurt),"dead":c.hp<=0.,"ghost":c.hp<=0. && c.ghost,"deadT":r2(self.dead_time),"fallen":c.hp<=0. && self.fallen,"dashT":r2(self.dash),
            "buffs":self.buffs,"sparkTravel":c.spark_travel,"mount":c.mount,"mounted":c.mounted,"mountTint":c.mount_tint,
            "reborn":{"count":c.rebirth_count(),"tier":c.rebirth_highest_tier()},"pvpFlag":self.pvp_flag,"stun":r2(self.stun),
            "daze":r2(self.daze),"absorb":if self.absorb_left > 0. { self.absorb.round() } else { 0. },"absorbLeft":r2(self.absorb_left),
            "danceT":self.dance,"escort":self.escort.as_ref().map(|e| json!({"npc":e.npc,"owner":e.owner})),"gauntlet":self.gauntlet,
            "guard":self.guard.is_some(),"hired":self.merc.is_some()})
    }
    /// The sum of every active buff of one kind.
    fn buff(&self, kind: BuffKind) -> f64 {
        self.buffs
            .iter()
            .filter(|b| b.kind == kind)
            .map(|b| b.amount)
            .sum()
    }
    /// Puts a skill buff on this player. A buff of one kind never stacks with another of the same kind, whoever cast
    /// it: the stronger one stays, and an equal or stronger newcomer replaces (refreshes) it.
    fn apply_buff(&mut self, id: &str, kind: BuffKind, amount: f64, time: f64) {
        if self
            .buffs
            .iter()
            .any(|b| !b.id.starts_with("meal:") && b.kind == kind && b.amount > amount)
        {
            return;
        }
        self.buffs
            .retain(|b| b.id.starts_with("meal:") || (b.id != id && !(b.kind == kind && b.amount > 0.)));
        self.buffs.push(Buff {
            id: id.to_string(),
            kind,
            amount,
            left: time,
            time,
        });
    }
    /// What is left of the healing this player receives: 1, or less while a wound from a PvP skill lasts, and scaled
    /// by `PVP_DAMAGE_SCALE` in a PvP fight.
    fn heal_factor(&self) -> f64 {
        let wound = if self.wound_left > 0. {
            (1. - self.wound).clamp(0., 1.)
        } else {
            1.
        };
        wound
            * if self.pvp_fight > 0. {
                pvp::PVP_DAMAGE_SCALE
            } else {
                1.
            }
    }
    /// `heal_factor` for a heal cast by `caster`: a priest's own healing is scaled once more in a PvP fight.
    fn heal_factor_by(&self, caster: Class) -> f64 {
        self.heal_factor()
            * if self.pvp_fight > 0. && caster == Class::Priest {
                pvp::PVP_PRIEST_HEAL_SCALE
            } else {
                1.
            }
    }
    fn stop(&mut self) {
        self.input = Point::default();
        self.goal = None;
        self.target = None;
        self.arena_target = None;
    }

    fn stop_for_stun(&mut self) {
        let arena_target = self.arena_target;
        self.stop();
        self.arena_target = arena_target;
        self.attack = 0.;
    }
}

#[derive(Clone, Serialize)]
struct Buff {
    id: String,
    kind: BuffKind,
    #[serde(skip)]
    amount: f64,
    left: f64,
    time: f64,
}
/// How a ranged kind shoots (see `Slime::ranged`).
struct Ranged {
    range: f64,
    speed: f64,
    color: &'static str,
    size: f64,
    shots: u32,
    spread: f64,
}
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct Slime {
    id: usize,
    kind: String,
    elite: bool,
    zone: usize,
    level: u32,
    x: f64,
    y: f64,
    hx: f64,
    hy: f64,
    hp: f64,
    max_hp: f64,
    r: f64,
    state: String,
    st: f64,
    dir: f64,
    hop: f64,
    hop_v: f64,
    hurt_t: f64,
    rec_t: f64,
    land_t: f64,
    dead: bool,
    die_t: f64,
    respawn: f64,
    atk_cd: f64,
    blink: f64,
    seed: f64,
    windup_time: f64,
    #[serde(skip)]
    set_root_left: f64,
    #[serde(skip)]
    set_slow_left: f64,
    #[serde(skip)]
    set_slow: f64,
    #[serde(skip)]
    damage: f64,
    /// Seconds spent in this fight, for the soft enrage (`items::enrage`); it drains while nobody is near.
    #[serde(skip)]
    fight: f64,
    #[serde(skip)]
    xp: u32,
    #[serde(skip)]
    gold: u32,
    #[serde(skip)]
    target: Option<u64>,
    #[serde(skip)]
    goal: Point,
    #[serde(skip)]
    hit: bool,
    /// The attack in progress is a shot (or a volley), not a blow.
    #[serde(skip)]
    volley: bool,
    /// An ambusher sent after an escort: it pursues its target without a leash, like a dungeon's enemies.
    #[serde(skip)]
    hunt: bool,
    /// Character IDs, so reconnecting does not lose participation. Cleared on evade/respawn.
    #[serde(skip)]
    contributors: std::collections::BTreeSet<String>,
    /// Cumulative damage dealt to this enemy by outpost guards since its last full reset.
    #[serde(skip)]
    guard_damage: f64,
    #[serde(skip)]
    enchant_decoy: Option<enchanting::Decoy>,
}
/// Two decimals, for what is only drawn.
fn r2(v: f64) -> f64 {
    (v * 100.).round() / 100.
}
/// Aggro range change per level the monster is above (or below) the hero, and its limits (`docs/aggro-level.md`).
const AGGRO_PER_LEVEL: f64 = 0.12;
const AGGRO_MAX_SCALE: f64 = 2.0;
const AGGRO_MIN_SCALE: f64 = 0.35;
/// A monster far below the hero still notices one that walks this close (or its whole radius, if that is smaller).
const AGGRO_FLOOR: f64 = 3.;

/// The distance at which an open-world monster of `monster_level` notices a hero of `hero_level`, from its
/// kind's base `awareness`: +12% per level above the hero, -12% per level below, within x2.0 and x0.35, never under
/// 3 tiles.
fn aggro_radius(awareness: f64, monster_level: u32, hero_level: u32) -> f64 {
    let gap = monster_level as f64 - hero_level as f64;
    let scale = (1. + AGGRO_PER_LEVEL * gap).clamp(AGGRO_MIN_SCALE, AGGRO_MAX_SCALE);
    (awareness * scale).max(awareness.min(AGGRO_FLOOR))
}

impl Slime {
    fn hit_radius(&self) -> f64 {
        // Wyrdweavers have a wider attackable area than their movement footprint.
        if self.kind == "weaver" { 0.8 } else { self.r }
    }

    /// An enemy seen across a seam is drawn only while alive or dying.
    fn shows_across(&self) -> bool {
        !self.dead || self.die_t < 2.
    }
    /// What a client draws of an enemy seen across a seam (not the home point, respawn or attack timers).
    fn across_view(&self) -> Value {
        json!({"id":self.id,"kind":self.kind,"elite":self.elite,"zone":self.zone,"level":self.level,"x":r2(self.x),"y":r2(self.y),
            "hp":r2(self.hp),"maxHp":r2(self.max_hp),"r":self.r,"state":self.state,"st":r2(self.st),"dir":r2(self.dir),
            "hop":r2(self.hop),"hopV":r2(self.hop_v),"hurtT":r2(self.hurt_t),"recT":r2(self.rec_t),"landT":r2(self.land_t),
            "dead":self.dead,"dieT":r2(self.die_t),"blink":r2(self.blink),"seed":self.seed,"windupTime":self.windup_time})
    }
    // Health, damage, speed and body scale of a default-level enemy.
    /// (health, damage, speed, scale) of `kind` at its default level: the table below times the power in
    /// `world/elite-power.txt` (see `items::elite_power`).
    fn stats(kind: &str) -> (f64, f64, f64, f64) {
        let (hp, damage, speed, scale) = Self::base_stats(kind);
        let (hp_power, damage_power) = crate::items::elite_power(kind);
        (hp * hp_power, damage * damage_power, speed, scale)
    }
    fn base_stats(kind: &str) -> (f64, f64, f64, f64) {
        if let Some(e) = crate::cathedral::enemy(kind) {
            let [hp, damage, speed, scale] = e.stats;
            return (hp, damage, speed, scale);
        }
        match kind {
            "gmi_dummy" => (1e12, 0., 0., 1.),
            "blue" => (80., 10., 2.4, 1.05),
            "pink" => (70., 9., 2.1, 1.),
            "yellow" => (90., 11., 2.2, 1.05),
            "big" => (600., 30., 2.2, 1.75),
            "beetle" => (240., 22., 2.8, 1.3),
            "wisp" => (280., 34., 3.4, 0.95),
            "spider" => (420., 42., 3., 1.2),
            "wraith" => (520., 52., 2.6, 1.15),
            "golem" => (1100., 64., 1.9, 1.5),
            // Two level-10 heroes, with skills and healing, rather than an ordinary solo pull.
            "cinderlord" => (2400., 180., 2.5, 1.7),
            // Greenmeadow's three elites: a party of level-5 fighters, or one hero well past the zone.
            "oldtusker" => (1000., 70., 3.0, 1.7),
            "tidecrusher" => (1900., 60., 1.9, 1.8),
            "orchardqueen" => (1200., 78., 3.2, 1.6),
            // The Crags' two new elites, beside the Cinderlord: a party of level-10 fighters, or one hero well past the zone.
            "slagmaw" => (2600., 150., 2.2, 1.9),
            "ashwing" => (1900., 170., 3.4, 1.5),
            // Rimeveil's three elites, beside the wyrms: a party of level-15 fighters, or one hero well past the zone.
            "hoarhorn" => (5400., 230., 2.4, 2.0),
            // Gloamfen's two new elites, beside the Gloomroot Colossus: a party of level-20 fighters, or one hero well past the zone.
            "bellowmaw" => (8200., 280., 2.4, 2.0),
            "rustmarshal" => (9400., 300., 2.2, 1.7),
            // The Wyrdwood's new elite, beside the Oakhorn and Hrungnir: a party of level-26 fighters, or one hero well past the zone.
            "hangedking" => (12600., 360., 2.6, 1.9),
            // Bifrost Reach's three elites (the shapes pilot), beside the five storm kinds: a party of level-31 to 35 fighters, or one hero well past the zone.
            "skoll" => (60000., 1100., 3.8, 1.5),
            "shardking" => (110000., 1800., 2.0, 1.9),
            "heimdallr" => (140000., 2300., 2.6, 1.8),
            // Astralhollow's three elites (the shapes pilot): a party of level-42 to 45 fighters, or one hero well past the zone.
            "cometmaw" => (150000., 1300., 3.6, 1.8),
            "eclipsequeen" => (190000., 1500., 2.2, 1.9),
            "orbitwarden" => (260000., 1900., 2.0, 2.2),
            "whitewail" => (3800., 260., 3.4, 1.6),
            "shardback" => (4800., 210., 2.2, 1.7),
            "crab" => (900., 60., 2.8, 1.1),
            "wolf" => (1000., 72., 3.6, 1.2),
            "yeti" => (1900., 88., 2.2, 1.6),
            "wyrm" => (2200., 100., 2.8, 1.5),
            "toad" => (2000., 92., 3., 1.3),
            "croc" => (2800., 112., 3.2, 1.5),
            "knight" => (3400., 130., 2.4, 1.4),
            "hydra" => (5200., 150., 2.2, 1.8),
            // Five level-20 heroes with a healer who must triage: two hits fell a non-tank, so no party without a healer gets through.
            "hollow_rider" => (5000., 90., 3.1, 1.6),
            "grinch" => (5000., 90., 3.1, 1.7),
            "bloomwarden" => (5000., 90., 3.1, 1.7),
            "briarheart" => (5000., 90., 3.1, 1.7),
            "starrocketeer" => (5000., 90., 3.1, 1.7),
            "birchcrown" => (5000., 90., 3.1, 1.7),
            "gloomroot" => (90000., 1500., 2.3, 2.1),
            // The Undervault, tuned for five level-20 heroes with a healer. Trash packs of three or four; the
            // bosses are fights of one to two minutes each (see the vault_* simulations in the tests).
            "thrall" => (6500., 380., 2.6, 1.15),
            "archer" => (4200., 300., 2.4, 1.1),
            "acolyte" => (4600., 320., 2.3, 1.1),
            "gatewarden" => (80000., 1000., 2.4, 1.9),
            "choir" => (100000., 600., 2.3, 1.6),
            "colossus" => (110000., 1300., 1.9, 2.3),
            "hollowking" => (160000., 900., 2.6, 2.1),
            // The Wyrdwood (levels 21-29): a charging boar, a feather-shooting crow, a ground-pounding troll,
            // a thread-bolt witch and a very fast ram. Oakhorn (three heroes) and Hrungnir (five) are its elites.
            "boar" => (5600., 165., 3.4, 1.35),
            "crow" => (4300., 150., 3.0, 1.1),
            "troll" => (9500., 210., 2., 1.9),
            "weaver" => (7600., 190., 2.4, 1.2),
            "ram" => (11500., 255., 3.4, 1.5),
            "oakhorn" => (60000., 1300., 2.8, 2.),
            "hrungnir" => (150000., 2600., 2.2, 2.3),
            // Bifrost Reach (levels 30-35): a fast cloud-wolf, a slamming crystal golem, a lightning-shooting ray,
            // a sword-and-shield dead hero and a diving storm roc.
            "galehound" => (12500., 275., 3.8, 1.35),
            "prismgolem" => (17500., 330., 1.9, 1.8),
            "skyray" => (13500., 300., 2.8, 1.5),
            "einherjar" => (18500., 370., 2.6, 1.35),
            "thunderroc" => (22000., 440., 3.2, 1.75),
            // Ran's Deep (levels 35-40): a slow drowned sailor, a lamp-fishing angler that shoots a bead of light,
            // a fast charging moray, a three-bolt siren, a ground-pounding shellback turtle and, for five heroes,
            // the Kraken in the middle of the Net.
            "draugr" => (24000., 470., 2.4, 1.4),
            "angler" => (20500., 440., 2.8, 1.3),
            "moray" => (27000., 540., 3.5, 1.55),
            "siren" => (23500., 520., 2.6, 1.25),
            "shellback" => (40000., 700., 1.8, 1.95),
            "kraken" => (280000., 4400., 2.2, 2.5),
            // Two more elites for three heroes: the drowned captain of Naglfar (a quest) and the Ghostmaw, a huge pale moray that
            // guards the deepest corridors (no quest).
            "hvitserk" => (150000., 2600., 2.4, 2.),
            "ghostmaw" => (190000., 3000., 3.3, 2.1),
            // Astralhollow (levels 40-45): moth swarms, crystal wyrms, orbiting beetles,
            // eclipse dryads and slow meteor golems.
            "voidmoth" => (30000., 560., 3.8, 1.15),
            "crystalwyrm" => (36000., 680., 3.1, 1.45),
            "orbitbeetle" => (42000., 760., 2.7, 1.55),
            "eclipsedryad" => (39000., 720., 2.5, 1.5),
            "meteorgolem" => (60000., 980., 1.8, 1.95),
            // Prismwaste: fast hunters and heavy mirror guardians; the two named
            // elites are group encounters in separate courts.
            "miragejackal" => (58000., 920., 3.8, 1.35),
            "shardscarab" => (67000., 1080., 2.8, 1.55),
            "glassharrier" => (62000., 1050., 3.4, 1.4),
            "prismsentinel" => (85000., 1400., 2.1, 1.85),
            "mirrorqueen" => (520000., 5600., 2.7, 2.0),
            "sunshard" => (920000., 9200., 2.2, 2.4),
            // Obsidian Orrery: cutting bronze, skittering teeth, orbiting bolts and heavy clock guards.
            "bronzemantis" => (90000., 1500., 3.7, 1.45),
            "gearling" => (98000., 1610., 3.3, 1.35),
            "orbitseer" => (102000., 1670., 2.5, 1.45),
            "chronoguard" => (130000., 1950., 1.9, 1.95),
            "pendulummatron" => (750000., 7600., 2.7, 2.15),
            "epochengine" => (1250000., 12000., 1.9, 2.6),
            // The Mainspring Wyrm (the shapes pilot, no quest): a coil of brass gears round an obsidian spire, a fast serpent between the matron and the engine in strength. First guess.
            "mainspringwyrm" => (600000., 6400., 3.4, 1.9),
            // The Shatterhorn (the shapes pilot, no quest): a rhinoceros of rose glass among the Sunspire Reaches, a prism for a horn. First guess.
            "shatterhorn" => (480000., 5200., 3.1, 1.8),
            // Moonspore Canopy: an overgrown moonfall with three distinct group courts.
            "glowcapgrazer" => (145000., 2100., 3.4, 1.45),
            "silkwing" => (150000., 2250., 3.9, 1.35),
            "rootlurker" => (175000., 2550., 2.2, 1.8),
            "lanternwraith" => (165000., 2450., 2.7, 1.5),
            "mireheart" => (900000., 9300., 2.0, 2.25),
            "silverwidow" => (1100000., 10500., 3.0, 2.1),
            "nightbloom" => (1700000., 14500., 1.8, 2.65),
            // Four courts of the open-water Moonwell; each guardian has a different attack rhythm.
            "dew_moth" => (160000., 2300., 3.8, 1.45),
            "lumen_eel" => (190000., 2900., 3.6, 1.55),
            "rootbell" => (220000., 3100., 2.1, 1.75),
            "tideglass_heron" => (1050000., 10500., 3.1, 2.15),
            "hourpetal_stag" => (1300000., 12500., 2.6, 2.25),
            "moonskein_weaver" => (1600000., 14000., 2.5, 2.35),
            "moonwell_echo" => (2400000., 16500., 2.2, 2.7),
            // Stormglass Shore: the surf grows sharper toward the sealed Eye Below.
            "saltclaw" => (185000., 2700., 2.9, 1.55),
            "stormgull" => (175000., 2900., 4.0, 1.35),
            "glassray" => (205000., 3300., 3.5, 1.5),
            "breakersentinel" => (270000., 3900., 2.0, 1.9),
            "maelstromheart" => (2100000., 17000., 2.0, 2.7),
            // The Lamphouse Hermit (the shapes pilot, quest): a crab as big as a barn in a wrecked lamphouse, among the Salt Pans. First guess.
            "lamphermit" => (1150000., 11800., 2.3, 2.1),
            // The Stormtusk (the shapes pilot, no quest): a stranded narwhal of black glass whose tusk draws the lightning, below the Low Shards. First guess.
            "stormtusk" => (980000., 10600., 3.4, 1.9),
            // Sunward Vale: four unmistakable animals, a hive bear and a wicker giant.
            "meadowhare" => (225000., 3400., 4.2, 1.45),
            "sunbacksnail" => (280000., 3600., 1.3, 1.35),
            "brushfox" => (255000., 4100., 3.6, 1.8),
            "spadebadger" => (330000., 4700., 2.1, 1.95),
            "honeyjaw" => (1600000., 14300., 1.8, 2.5),
            "wickerwarden" => (2700000., 20200., 2.3, 2.75),
            "ribbongecko" => (290000., 3900., 4.1, 1.4),
            "balloonbeetle" => (350000., 4400., 2.0, 1.5),
            "paintedmacaw" => (315000., 4800., 3.7, 1.7),
            "jesterling" => (390000., 5400., 3.0, 1.65),
            "paradegryphon" => (1950000., 16900., 2.4, 2.65),
            "maskcolossus" => (3200000., 23900., 1.8, 3.0),
            // The Whorlshell (the shapes pilot, no quest): a giant snail whose spiral shell is a carousel of bands, slow and heavy, in the middle of the Ribbon Whorl. First guess.
            "whorlshell" => (2300000., 18500., 1.7, 2.8),
            // The Hollowroot Centipede (the shapes pilot, no quest): a giant jungle centipede that rears out of the strangler maze, fast for its size. First guess.
            "rootcentipede" => (2350000., 19000., 2.5, 2.8),
            // The Cobalt Basilisk (the shapes pilot, no quest): a huge lapis-scaled desert lizard that lies in the Glass Dunes, quick off the mark and heavy. First guess.
            "cobaltbasilisk" => (3300000., 25500., 2.3, 2.9),
            // The Lantern Queen (the shapes pilot, quest): the hornets' queen in a paper hive high in the north-western canopy, quick and fierce. First guess.
            "lanternqueen" => (3000000., 23500., 3.0, 2.8),
            // The Heartbark Colossus (the shapes pilot, quest): a walking grove of living bark in the Eastern Roots, slow and heavy. First guess.
            "barkcolossus" => (4100000., 29500., 1.9, 3.1),
            // The Amber Sap Golem (the shapes pilot, no quest): a hulk of hardened sap with whole insects trapped in it, on the southern sap flats. First guess.
            "ambergolem" => (3700000., 27000., 1.7, 3.0),
            "orchidmantis" => (430000., 5700., 3.6, 1.45),
            "canopyglider" => (370000., 6100., 4.2, 1.35),
            "poolcaiman" => (510000., 6900., 2.1, 1.8),
            "drumgorilla" => (590000., 7600., 2.4, 1.9),
            "jadeanaconda" => (2400000., 19500., 2.0, 2.85),
            "crownjaguar" => (3900000., 28500., 3.2, 3.15),
            "sapbeetle" => (470000., 6300., 2.0, 1.45),
            "lanternhornet" => (395000., 7000., 3.9, 1.3),
            "mosslemur" => (445000., 6700., 3.6, 1.55),
            "barkmimic" => (610000., 7900., 2.2, 1.85),
            "sandhopper" => (475000., 6500., 3.8, 1.35),
            "dunefennec" => (510000., 6900., 3.4, 1.5),
            "glassscorpion" => (590000., 7600., 2.4, 1.65),
            "sunvulture" => (550000., 7300., 3.7, 1.6),
            "dunecolossus" => (2800000., 22000., 1.8, 2.95),
            "mirageroc" => (4400000., 31000., 3.1, 3.3),
            "snowhare" => (540000., 7300., 3.8, 1.35),
            "iceotter" => (585000., 7600., 3.5, 1.5),
            "frostheron" => (640000., 7900., 3.3, 1.65),
            "glaciercrab" => (720000., 8600., 2.2, 1.85),
            "bellmammoth" => (3200000., 24000., 1.9, 3.1),
            "auroramanta" => (3900000., 28500., 3.2, 3.25),
            "crevasseleviathan" => (5100000., 35000., 2.8, 3.45),
            "screeferret" => (650000., 8100., 3.8, 1.4),
            "stoneibex" => (720000., 8600., 3.2, 1.65),
            "slateraven" => (690000., 8400., 3.7, 1.55),
            "ridgeadder" => (770000., 9100., 2.9, 1.75),
            "cairnbehemoth" => (3700000., 26500., 1.7, 3.2),
            "whitebarktitan" => (4600000., 31500., 2.0, 3.4),
            "stormcondor" => (5600000., 37000., 3.1, 3.5),
            // The Avalanche Bear (the shapes pilot, no quest): a mountain-sized white bear that sleeps in the Hollow Peaks, slow to start and very heavy. First guess.
            "avalanchebear" => (4100000., 28500., 2.6, 3.3),
            // The Harrow Ox (the shapes pilot, no quest): a plough-ox that dragged its iron harrow loose and never stopped, lumbering and very heavy. First guess, between Old Honeyjaw and the Wicker Warden.
            "harrowox" => (2100000., 16800., 2.1, 2.6),
            "brooknewt" => (840000., 10500., 3.2, 1.5),
            "sundarter" => (900000., 11200., 3.8, 1.6),
            "acornmimic" => (970000., 12000., 2.5, 1.7),
            "snowstoat" => (1020000., 12600., 4.0, 1.5),
            "bloomtortoise" => (4700000., 33000., 1.7, 3.2),
            "petalchimera" => (5600000., 36500., 2.7, 3.4),
            "rainseraph" => (6800000., 42000., 3.0, 3.6),
            "glasslion" => (5000000., 34500., 3.2, 3.3),
            "sunwheel" => (6000000., 39000., 2.5, 3.5),
            "firephoenix" => (7100000., 44500., 3.5, 3.7),
            "lanternowl" => (5300000., 35500., 3.0, 3.3),
            "harvestreaper" => (6400000., 41000., 2.5, 3.5),
            "ambermantis" => (7600000., 47000., 3.4, 3.7),
            "rimesaber" => (5500000., 37000., 3.5, 3.3),
            "snowgiant" => (6900000., 43000., 1.8, 3.7),
            "longnightwyrm" => (8100000., 49000., 2.9, 3.9),
            // The Equinox Stag (the shapes pilot, no quest): a great stag that carries the turning year in its antlers (blossom, leaf, ember and frost), loping the northern reaches of the wheel. First guess, level with the Snow Giant.
            "equinoxstag" => (7400000., 46000., 3.2, 3.8),
            _ => (60., 8., 1.9, 1.),
        }
    }
    // The level an enemy of this kind has before its random spread is applied.
    pub fn default_level(kind: &str) -> u32 {
        if let Some(e) = crate::cathedral::enemy(kind) {
            return e.level;
        }
        match kind {
            "gmi_dummy" => 1,
            "blue" | "pink" => 3,
            "yellow" => 4,
            "beetle" => 5,
            "big" => 6,
            "wisp" => 5,
            "spider" => 7,
            "wraith" => 8,
            "golem" => 10,
            "cinderlord" => 10,
            "oldtusker" | "tidecrusher" | "orchardqueen" => 7,
            "slagmaw" | "ashwing" => 10,
            "hoarhorn" | "whitewail" | "shardback" => 15,
            "bellowmaw" | "rustmarshal" => 20,
            "hangedking" => 26,
            "skoll" => 31,
            "shardking" => 33,
            "heimdallr" => 35,
            "cometmaw" => 42,
            "eclipsequeen" => 44,
            "orbitwarden" => 45,
            "crab" => 10,
            "wolf" => 12,
            "yeti" => 13,
            "wyrm" => 15,
            "toad" => 15,
            "croc" => 17,
            "knight" => 18,
            "hydra" => 20,
            "hollow_rider" | "grinch" | "bloomwarden" | "birchcrown" | "briarheart"
            | "starrocketeer" => 1,
            "gloomroot" => 20,
            "thrall" | "archer" => 19,
            "acolyte" | "gatewarden" | "choir" => 20,
            "colossus" | "hollowking" => 21,
            "boar" => 21,
            "crow" => 23,
            "troll" | "oakhorn" => 25,
            "weaver" => 27,
            "ram" => 29,
            "hrungnir" => 30,
            "galehound" => 30,
            "prismgolem" => 31,
            "skyray" => 32,
            "einherjar" => 33,
            "thunderroc" => 35,
            "draugr" => 35,
            "angler" => 36,
            "moray" => 37,
            "siren" => 38,
            "shellback" => 39,
            "kraken" => 40,
            "hvitserk" => 37,
            "ghostmaw" => 39,
            "voidmoth" => 40,
            "crystalwyrm" => 41,
            "orbitbeetle" => 42,
            "eclipsedryad" => 43,
            "meteorgolem" => 45,
            "miragejackal" => 45,
            "shardscarab" => 46,
            "glassharrier" => 47,
            "prismsentinel" => 48,
            "mirrorqueen" => 49,
            "sunshard" => 50,
            "bronzemantis" => 50,
            "gearling" => 51,
            "orbitseer" => 52,
            "chronoguard" => 53,
            "pendulummatron" => 54,
            "epochengine" => 55,
            "mainspringwyrm" => 53,
            "shatterhorn" => 48,
            "glowcapgrazer" => 55,
            "silkwing" => 56,
            "rootlurker" => 57,
            "lanternwraith" => 58,
            "mireheart" => 58,
            "silverwidow" => 59,
            "nightbloom" => 60,
            "dew_moth" | "lumen_eel" | "rootbell" | "tideglass_heron" | "hourpetal_stag"
            | "moonskein_weaver" | "moonwell_echo" => 60,
            "saltclaw" => 60,
            "stormgull" => 61,
            "glassray" => 62,
            "breakersentinel" => 64,
            "maelstromheart" => 65,
            "lamphermit" => 63,
            "stormtusk" => 62,
            "meadowhare" => 65,
            "sunbacksnail" => 66,
            "brushfox" => 67,
            "spadebadger" => 68,
            "honeyjaw" => 69,
            "wickerwarden" => 70,
            "ribbongecko" => 70,
            "balloonbeetle" => 71,
            "paintedmacaw" => 72,
            "jesterling" => 73,
            "paradegryphon" => 74,
            "maskcolossus" => 75,
            "whorlshell" => 73,
            "cobaltbasilisk" => 83,
            "lanternqueen" => 82,
            "barkcolossus" => 84,
            "ambergolem" => 83,
            "rootcentipede" => 77,
            "orchidmantis" => 75,
            "canopyglider" => 76,
            "poolcaiman" => 77,
            "drumgorilla" => 78,
            "jadeanaconda" => 79,
            "crownjaguar" => 80,
            "sapbeetle" | "lanternhornet" | "mosslemur" | "barkmimic" => 80,
            "sandhopper" => 80,
            "dunefennec" => 81,
            "glassscorpion" => 82,
            "sunvulture" => 83,
            "dunecolossus" => 84,
            "mirageroc" => 85,
            "snowhare" => 85,
            "iceotter" => 86,
            "frostheron" => 87,
            "glaciercrab" | "bellmammoth" => 88,
            "auroramanta" => 89,
            "crevasseleviathan" => 90,
            "screeferret" => 90,
            "stoneibex" => 91,
            "slateraven" => 92,
            "ridgeadder" | "cairnbehemoth" => 93,
            "avalanchebear" => 92,
            "harrowox" => 69,
            "whitebarktitan" => 94,
            "stormcondor" => 95,
            "brooknewt" => 95,
            "sundarter" => 96,
            "acornmimic" => 97,
            "snowstoat" => 98,
            "bloomtortoise" => 95,
            "petalchimera" => 96,
            "rainseraph" => 97,
            "glasslion" => 96,
            "sunwheel" => 97,
            "firephoenix" => 98,
            "lanternowl" => 97,
            "harvestreaper" => 98,
            "ambermantis" => 99,
            "rimesaber" => 97,
            "snowgiant" => 98,
            "longnightwyrm" => 99,
            "equinoxstag" => 98,
            _ => 2,
        }
    }
    // Gold carried by a default-level enemy; ordinary slimes add a small random amount.
    fn base_gold(kind: &str) -> u32 {
        if let Some(e) = crate::cathedral::enemy(kind) {
            return e.gold;
        }
        match kind {
            "big" => 30,
            "beetle" => 10,
            "wisp" => 18,
            "spider" => 26,
            "wraith" => 36,
            "golem" => 55,
            "cinderlord" => 100,
            "oldtusker" | "tidecrusher" | "orchardqueen" => 70,
            "slagmaw" | "ashwing" => 110,
            "hoarhorn" | "whitewail" | "shardback" => 260,
            "bellowmaw" | "rustmarshal" => 900,
            "hangedking" => 1400,
            "skoll" => 3400,
            "shardking" => 4200,
            "heimdallr" => 5200,
            "cometmaw" => 4800,
            "eclipsequeen" => 5800,
            "orbitwarden" => 7000,
            "crab" => 60,
            "wolf" => 78,
            "yeti" => 105,
            "wyrm" => 150,
            "toad" => 165,
            "croc" => 205,
            "knight" => 245,
            "hydra" => 360,
            "hollow_rider" | "grinch" | "bloomwarden" | "birchcrown" | "briarheart"
            | "starrocketeer" => 0,
            "gloomroot" => 1200,
            "thrall" => 280,
            "archer" => 290,
            "acolyte" => 320,
            "gatewarden" => 1500,
            "choir" => 1800,
            "colossus" => 2200,
            "hollowking" => 3500,
            "boar" => 270,
            "crow" => 290,
            "troll" => 330,
            "weaver" => 360,
            "ram" => 400,
            "oakhorn" => 2000,
            "hrungnir" => 3000,
            "galehound" => 430,
            "prismgolem" => 460,
            "skyray" => 490,
            "einherjar" => 520,
            "thunderroc" => 600,
            "draugr" => 640,
            "angler" => 680,
            "moray" => 720,
            "siren" => 770,
            "shellback" => 830,
            "kraken" => 4500,
            "hvitserk" => 2500,
            "ghostmaw" => 3200,
            "voidmoth" => 900,
            "crystalwyrm" => 980,
            "orbitbeetle" => 1060,
            "eclipsedryad" => 1140,
            "meteorgolem" => 1450,
            "miragejackal" => 1550,
            "shardscarab" => 1670,
            "glassharrier" => 1760,
            "prismsentinel" => 1950,
            "mirrorqueen" => 6500,
            "sunshard" => 10000,
            "bronzemantis" => 2100,
            "gearling" => 2250,
            "orbitseer" => 2450,
            "chronoguard" => 2750,
            "pendulummatron" => 8000,
            "epochengine" => 12000,
            "mainspringwyrm" => 7000,
            "shatterhorn" => 6000,
            "glowcapgrazer" => 3000,
            "silkwing" => 3250,
            "rootlurker" => 3500,
            "lanternwraith" => 3800,
            "mireheart" => 10000,
            "silverwidow" => 11500,
            "nightbloom" => 16000,
            "dew_moth" => 3500,
            "lumen_eel" => 3900,
            "rootbell" => 4200,
            "tideglass_heron" => 12500,
            "hourpetal_stag" => 15500,
            "moonskein_weaver" => 19000,
            "moonwell_echo" => 24000,
            "saltclaw" => 3900,
            "stormgull" => 4200,
            "glassray" => 4600,
            "breakersentinel" => 5200,
            "maelstromheart" => 26000,
            "lamphermit" => 14000,
            "stormtusk" => 12500,
            "meadowhare" => 4900,
            "sunbacksnail" => 5200,
            "brushfox" => 5650,
            "spadebadger" => 6200,
            "honeyjaw" => 18500,
            "wickerwarden" => 32000,
            "ribbongecko" => 7300,
            "balloonbeetle" => 7800,
            "paintedmacaw" => 8300,
            "jesterling" => 8900,
            "paradegryphon" => 27000,
            "maskcolossus" => 41000,
            "whorlshell" => 33000,
            "cobaltbasilisk" => 56000,
            "lanternqueen" => 52000,
            "barkcolossus" => 64000,
            "ambergolem" => 58000,
            "rootcentipede" => 34000,
            "orchidmantis" => 9900,
            "canopyglider" => 10500,
            "poolcaiman" => 11200,
            "drumgorilla" => 12100,
            "jadeanaconda" => 36000,
            "crownjaguar" => 54000,
            "sapbeetle" => 12900,
            "lanternhornet" => 13500,
            "mosslemur" => 14100,
            "barkmimic" => 15200,
            "sandhopper" => 14500,
            "dunefennec" => 15200,
            "glassscorpion" => 16100,
            "sunvulture" => 16900,
            "dunecolossus" => 49000,
            "mirageroc" => 68000,
            "snowhare" => 17800,
            "iceotter" => 18500,
            "frostheron" => 19300,
            "glaciercrab" => 20200,
            "bellmammoth" => 74000,
            "auroramanta" => 82000,
            "crevasseleviathan" => 98000,
            "screeferret" => 21000,
            "stoneibex" => 22200,
            "slateraven" => 21800,
            "ridgeadder" => 23000,
            "cairnbehemoth" => 86000,
            "whitebarktitan" => 96000,
            "stormcondor" => 110000,
            "avalanchebear" => 90000,
            "harrowox" => 24000,
            "brooknewt" => 25000,
            "sundarter" => 26500,
            "acornmimic" => 28500,
            "snowstoat" => 30000,
            "bloomtortoise" => 105000,
            "petalchimera" => 116000,
            "rainseraph" => 130000,
            "glasslion" => 110000,
            "sunwheel" => 125000,
            "firephoenix" => 140000,
            "lanternowl" => 120000,
            "harvestreaper" => 135000,
            "ambermantis" => 150000,
            "rimesaber" => 120000,
            "snowgiant" => 140000,
            "longnightwyrm" => 160000,
            "equinoxstag" => 150000,
            _ => 0,
        }
    }
    // Windup, recovery cooldown, charge speed, awareness radius.
    fn attack_profile(kind: &str) -> (f64, f64, f64, f64) {
        if let Some(e) = crate::cathedral::enemy(kind) {
            let [windup, cooldown, charge, awareness] = e.profile;
            return (windup, cooldown, charge, awareness);
        }
        match kind {
            "big" => (0.35, 0.85, 8., 7.5),
            "beetle" => (0.4, 1.1, 7.5, 7.),
            "wisp" => (0.35, 1., 8.5, 7.5),
            "spider" => (0.4, 1.1, 8., 7.5),
            "wraith" => (0.5, 1.2, 7.5, 8.),
            "golem" => (0.6, 1.5, 6., 6.5),
            "cinderlord" | "oldtusker" | "tidecrusher" | "orchardqueen" | "slagmaw" | "ashwing"
            | "hoarhorn" | "whitewail" | "shardback" | "bellowmaw" | "rustmarshal" => {
                (0.65, 1.25, 7., 7.)
            }
            // The Hanged King swings his rope-wrapped beam: a long wind-up, a long reach.
            "hangedking" => (0.85, 1.6, 7.5, 9.),
            // Sköll lunges in two bounds, the Shard-King slams both fists, Heimdall's Shade sweeps his horn-spear in a wide arc.
            "skoll" => (0.4, 1.1, 10., 10.),
            "shardking" => (0.9, 1.7, 7., 8.),
            "heimdallr" => (0.8, 1.5, 8.5, 10.),
            // The Cometmaw bounds in a burning rush, the Eclipse Queen sweeps her crown-branches, the Orbit Warden slams his orbiting rings down.
            "cometmaw" => (0.4, 1.1, 10., 10.),
            "eclipsequeen" => (0.9, 1.6, 7.5, 9.),
            "orbitwarden" => (1.0, 1.8, 8., 11.),
            "crab" => (0.4, 1., 8., 7.),
            "wolf" => (0.3, 0.9, 9.5, 9.),
            "yeti" => (0.7, 1.6, 6.5, 7.),
            "wyrm" => (0.5, 1.2, 8.5, 8.5),
            "toad" => (0.45, 1., 8.5, 7.),
            "croc" => (0.35, 1.1, 10., 8.5),
            "knight" => (0.6, 1.4, 6.5, 7.5),
            "hydra" => (0.55, 1.3, 7.5, 9.),
            "hollow_rider" => (1.4, 2.2, 0., 16.),
            "grinch" => (1.7, 2.5, 0., 16.),
            "bloomwarden" => (1.7, 2.5, 0., 16.),
            "briarheart" => (1.7, 2.5, 0., 16.),
            "starrocketeer" => (1.7, 2.5, 0., 16.),
            "birchcrown" => (1.7, 2.5, 0., 16.),
            "gloomroot" => (0.85, 1.5, 7.5, 8.5),
            "thrall" => (0.45, 1.2, 7.5, 8.),
            "archer" => (0.6, 1.8, 0., 11.),
            "acolyte" => (0.7, 2.2, 0., 11.),
            "gatewarden" => (0.9, 1.8, 7., 9.),
            "choir" => (0.8, 2.6, 0., 13.),
            "colossus" => (1., 2.2, 6., 9.),
            "hollowking" => (0.8, 1.7, 8., 14.),
            "boar" => (0.3, 0.9, 11., 9.),
            "crow" => (0.5, 1.7, 0., 11.),
            "troll" => (0.8, 1.6, 6., 7.5),
            "weaver" => (0.7, 2.2, 0., 12.),
            "ram" => (0.25, 0.8, 12., 10.),
            // Oakhorn lowers its antlers for a full second before the stampede.
            "oakhorn" => (1., 1.5, 12., 10.),
            "hrungnir" => (0.9, 1.9, 7., 14.),
            "galehound" => (0.28, 0.85, 12., 10.),
            "prismgolem" => (0.8, 1.7, 6., 7.5),
            "skyray" => (0.5, 1.8, 0., 12.),
            "einherjar" => (0.55, 1.3, 7.5, 8.5),
            "thunderroc" => (0.35, 1.0, 13., 11.),
            "draugr" => (0.55, 1.3, 7.5, 8.5),
            "angler" => (0.6, 1.9, 0., 12.),
            "moray" => (0.25, 0.8, 13., 10.),
            "siren" => (0.7, 2.2, 0., 12.5),
            "shellback" => (0.9, 1.8, 6., 7.5),
            // The Kraken coils for a full second before its slam.
            "kraken" => (1., 2., 7., 14.),
            "hvitserk" => (0.9, 1.6, 7., 10.),
            "ghostmaw" => (0.35, 0.9, 12., 11.),
            "voidmoth" => (0.35, 0.9, 11., 10.),
            "crystalwyrm" => (0.45, 1.1, 10., 9.),
            "orbitbeetle" => (0.55, 1.3, 8., 8.),
            "eclipsedryad" => (0.7, 1.7, 7., 10.),
            "meteorgolem" => (1.0, 2.0, 5.5, 7.),
            "miragejackal" => (0.3, 0.9, 11.5, 9.),
            "shardscarab" => (0.55, 1.35, 8., 8.),
            "glassharrier" => (0.4, 1.0, 11., 9.),
            "prismsentinel" => (0.9, 1.8, 6., 8.),
            "mirrorqueen" => (0.85, 1.6, 8., 10.),
            "sunshard" => (1.1, 2.0, 7., 13.),
            "bronzemantis" => (0.35, 0.95, 11., 9.),
            "gearling" => (0.4, 1.0, 10., 8.5),
            "orbitseer" => (0.7, 1.8, 0., 11.),
            "chronoguard" => (0.95, 1.9, 6., 8.),
            "pendulummatron" => (0.9, 1.65, 8., 11.),
            "epochengine" => (1.15, 2.1, 6., 13.),
            // The Wyrm lunges along its coil: a long reach, a fast wind-up.
            "mainspringwyrm" => (0.8, 1.5, 8., 12.),
            // The Shatterhorn paws the ground and then charges, head down: a short wind-up, a long reach.
            "shatterhorn" => (0.85, 1.6, 8., 11.),
            "glowcapgrazer" => (0.35, 1.0, 10., 9.),
            "silkwing" => (0.45, 1.2, 11., 10.),
            "rootlurker" => (0.85, 1.7, 6., 8.),
            "lanternwraith" => (0.7, 1.9, 0., 11.),
            "mireheart" => (1.0, 1.8, 6., 11.),
            "silverwidow" => (0.7, 1.5, 9., 12.),
            "nightbloom" => (1.2, 2.2, 5.5, 14.),
            "dew_moth" => (0.35, 1.0, 11., 10.),
            "lumen_eel" => (0.3, 0.9, 12., 11.),
            "rootbell" => (0.9, 1.7, 6.5, 8.5),
            "tideglass_heron" => (0.8, 1.45, 9., 13.),
            "hourpetal_stag" => (1.1, 1.8, 7., 12.),
            "moonskein_weaver" => (0.9, 2.1, 0., 14.),
            "moonwell_echo" => (1.0, 1.9, 6.5, 15.),
            "saltclaw" => (0.5, 1.3, 8., 9.),
            "stormgull" => (0.35, 1.05, 11., 10.),
            "glassray" => (0.55, 1.4, 9.5, 10.),
            "breakersentinel" => (0.85, 1.7, 6.5, 9.),
            "maelstromheart" => (1.1, 2.1, 6., 15.),
            // The Lamphouse Hermit rears and slams its claw: a long wind-up, a wide reach.
            "lamphermit" => (0.95, 1.8, 6., 12.),
            // The Stormtusk lowers its head and lunges along the tusk: a short wind-up, a long reach.
            "stormtusk" => (0.8, 1.5, 9., 12.),
            "meadowhare" => (0.38, 1.15, 11., 9.),
            "sunbacksnail" => (0.7, 1.35, 5., 10.),
            "brushfox" => (0.55, 1.3, 9., 10.),
            "spadebadger" => (0.85, 1.65, 7., 10.),
            "honeyjaw" => (1.15, 2.0, 5.5, 13.),
            "wickerwarden" => (0.9, 1.9, 7., 15.),
            "ribbongecko" => (0.42, 1.2, 10., 9.),
            "balloonbeetle" => (0.8, 1.4, 6., 11.),
            "paintedmacaw" => (0.52, 1.3, 10., 10.),
            "jesterling" => (0.62, 1.5, 8., 11.),
            "paradegryphon" => (1.1, 2.0, 5.5, 14.),
            "maskcolossus" => (1.25, 2.2, 5., 16.),
            // The Whorlshell rears and slams its shell down: a slow wind-up, a wide reach.
            "whorlshell" => (1.2, 2.1, 5., 14.),
            // The basilisk rears on its forelegs and snaps its whole neck forward: a moderate wind-up, a long reach.
            "cobaltbasilisk" => (1.12, 2.0, 5.2, 15.),
            // The queen rears and drives her stinger down: a short wind-up, a long reach.
            "lanternqueen" => (0.9, 1.7, 6.0, 15.),
            // The colossus raises both root-arms and brings them down together: a slow wind-up, a wide reach.
            "barkcolossus" => (1.3, 2.2, 5.0, 15.),
            // The golem draws back its slab of an arm and slams it forward: a slow wind-up.
            "ambergolem" => (1.25, 2.1, 4.8, 14.),
            // The centipede rears up and drops its whole length forward: a quick wind-up, a long reach.
            "rootcentipede" => (1.05, 1.9, 5.5, 15.),
            "orchidmantis" => (0.54, 1.3, 9., 11.),
            "canopyglider" => (0.46, 1.25, 11., 10.),
            "poolcaiman" => (0.88, 1.55, 7., 12.),
            "drumgorilla" => (0.95, 1.7, 6.5, 12.),
            "jadeanaconda" => (1.16, 2.05, 5.5, 15.),
            "crownjaguar" => (1.28, 2.2, 6., 17.),
            "sapbeetle" => (0.66, 1.45, 7., 10.),
            "lanternhornet" => (0.4, 1.2, 10., 11.),
            "mosslemur" => (0.5, 1.35, 10., 11.),
            "barkmimic" => (0.9, 1.8, 6., 11.),
            "sandhopper" => (0.55, 1.2, 10., 11.),
            "dunefennec" => (0.55, 1.35, 9., 11.),
            "glassscorpion" => (0.78, 1.55, 7., 12.),
            "sunvulture" => (0.48, 1.3, 10., 12.),
            "dunecolossus" => (1.22, 2.05, 5., 16.),
            "mirageroc" => (1.32, 2.25, 6., 18.),
            "snowhare" => (0.53, 1.2, 10., 11.),
            "iceotter" => (0.55, 1.35, 9., 11.),
            "frostheron" => (0.6, 1.5, 9., 12.),
            "glaciercrab" => (0.82, 1.65, 7., 12.),
            "bellmammoth" => (1.25, 2.05, 5., 16.),
            "auroramanta" => (1.25, 2.2, 7., 18.),
            "crevasseleviathan" => (1.36, 2.3, 6., 19.),
            "screeferret" => (0.54, 1.25, 10., 11.),
            "stoneibex" => (0.68, 1.55, 8., 12.),
            "slateraven" => (0.5, 1.4, 10., 12.),
            "ridgeadder" => (0.7, 1.55, 8., 12.),
            "cairnbehemoth" => (1.28, 2.1, 5., 17.),
            "whitebarktitan" => (1.32, 2.2, 5., 18.),
            "stormcondor" => (1.36, 2.35, 7., 19.),
            // The bear rears on its hind legs and brings both paws down: a slow wind-up, a wide reach.
            "avalanchebear" => (1.3, 2.1, 5.5, 17.),
            // The ox lowers its horns and the harrow swings round behind it: a slow wind-up, a wide sweep.
            "harrowox" => (1.0, 1.95, 6., 16.),
            "brooknewt" => (0.58, 1.30, 9., 12.),
            "sundarter" => (0.57, 1.40, 10., 12.),
            "acornmimic" => (0.68, 1.55, 8., 13.),
            "snowstoat" => (0.60, 1.45, 10., 13.),
            "bloomtortoise" => (1.25, 2.10, 5., 17.),
            "petalchimera" => (1.30, 2.20, 6., 18.),
            "rainseraph" => (1.35, 2.30, 7., 19.),
            "glasslion" => (1.27, 2.15, 6., 17.),
            "sunwheel" => (1.32, 2.25, 6., 18.),
            "firephoenix" => (1.37, 2.35, 8., 19.),
            "lanternowl" => (1.27, 2.20, 7., 18.),
            "harvestreaper" => (1.34, 2.30, 7., 19.),
            "ambermantis" => (1.39, 2.40, 8., 20.),
            "rimesaber" => (1.28, 2.20, 7., 18.),
            "snowgiant" => (1.35, 2.35, 5., 19.),
            "longnightwyrm" => (1.40, 2.45, 8., 21.),
            // The stag lowers its antlers and the seasons bloom off them in a wide arc: a slow wind-up, a long reach.
            "equinoxstag" => (1.37, 2.35, 6., 19.),
            _ => (0.45, 1.3, 6., 5.5),
        }
    }
    /// Kinds that shoot instead of striking: how far, how fast the missile flies, its colour and size, and how many
    /// fly at once (spread across `spread` radians). The shot is released when the windup ends, so a hero who walks
    /// out of the line in that moment is missed.
    fn ranged(kind: &str) -> Option<Ranged> {
        if let Some((range, speed, color, size, shots, spread, _)) = crate::items::boss_ranged(kind)
        {
            return Some(Ranged {
                range: *range,
                speed: *speed,
                color: color.as_str(),
                size: *size,
                shots: *shots,
                spread: *spread,
            });
        }
        if let Some(e) = crate::cathedral::enemy(kind) {
            return e
                .ranged
                .as_ref()
                .map(|(range, speed, color, size, shots, spread)| Ranged {
                    range: *range,
                    speed: *speed,
                    color: color.as_str(),
                    size: *size,
                    shots: *shots,
                    spread: *spread,
                });
        }
        let (range, speed, color, size, shots, spread) = match kind {
            "archer" => (10., 14., "#f1e2b0", 0.5, 1, 0.),
            "acolyte" => (10., 9., "#b46bff", 0.8, 1, 0.),
            "choir" => (11., 9., "#7be0ff", 0.9, 3, 0.34),
            "hollowking" => (12., 10., "#9cff8f", 1.0, 5, 0.24),
            "crow" => (11., 11., "#c9d2e8", 0.5, 2, 0.16),
            "weaver" => (11., 8.5, "#ffd86b", 0.9, 3, 0.3),
            "hrungnir" => (13., 14., "#bfe8ff", 1.1, 3, 0.22),
            "skyray" => (12., 12., "#9fe8ff", 0.7, 2, 0.18),
            "angler" => (12., 8., "#9ffff0", 1.1, 1, 0.),
            "siren" => (12.5, 9., "#ff9ae8", 0.9, 3, 0.3),
            "kraken" => (13., 11., "#5a4aa8", 1.3, 3, 0.26),
            "orbitseer" => (11., 11., "#a7e7ff", 0.85, 2, 0.16),
            "lanternwraith" => (11., 9., "#c6ffb9", 0.9, 2, 0.2),
            "moonskein_weaver" => (13., 10., "#f0a6be", 1.0, 5, 0.31),
            "moonwell_echo" => (13., 10., "#91f6e2", 1.2, 5, 0.25),
            _ => return None,
        };
        Some(Ranged {
            range,
            speed,
            color,
            size,
            shots,
            spread,
        })
    }
    /// A ranged kind that also fights toe to toe: it shoots only from farther than this.
    fn melee_inside(kind: &str) -> f64 {
        if let Some((.., melee)) = crate::items::boss_ranged(kind) {
            return *melee;
        }
        if let Some(e) = crate::cathedral::enemy(kind) {
            return e.melee;
        }
        if matches!(kind, "hollowking" | "hrungnir" | "kraken") {
            4.5
        } else {
            0.
        }
    }
    /// Radius of the ground-pound a kind does instead of a single blow (0: an ordinary strike). It lands when the
    /// windup ends, on everyone inside, so the wind-up is the warning.
    fn slam_radius(kind: &str) -> f64 {
        if seasonal_hunt::for_kind(kind).is_some() {
            return 3.2;
        }
        if let Some(e) = crate::cathedral::enemy(kind) {
            return e.slam;
        }
        match kind {
            "gatewarden" => 3.6,
            "colossus" => 4.,
            "hollowking" => 3.2,
            "troll" => 2.6,
            "prismgolem" => 3.0,
            "hrungnir" => 3.6,
            "shellback" => 3.2,
            "kraken" => 4.0,
            "hvitserk" => 3.0,
            "sunshard" => 4.0,
            "epochengine" => 4.3,
            "mireheart" => 3.5,
            "nightbloom" => 4.5,
            "hourpetal_stag" => 3.7,
            "moonwell_echo" => 4.2,
            "breakersentinel" => 3.0,
            "maelstromheart" => 4.5,
            "honeyjaw" => 4.0,
            "wickerwarden" => 4.8,
            "paradegryphon" => 4.4,
            "maskcolossus" => 5.0,
            "whorlshell" => 4.6,
            "cobaltbasilisk" => 5.0,
            "lanternqueen" => 5.2,
            "barkcolossus" => 5.4,
            "ambergolem" => 4.9,
            "rootcentipede" => 4.7,
            "jadeanaconda" => 4.7,
            "crownjaguar" => 5.3,
            "dunecolossus" => 5.0,
            "mirageroc" => 5.5,
            "bellmammoth" => 5.2,
            "auroramanta" => 5.4,
            "crevasseleviathan" => 5.8,
            "cairnbehemoth" => 5.4,
            "whitebarktitan" => 5.6,
            "stormcondor" => 6.0,
            "avalanchebear" => 5.2,
            "harrowox" => 4.4,
            "bloomtortoise" => 5.4,
            "petalchimera" => 5.5,
            "rainseraph" => 5.6,
            "glasslion" => 5.7,
            "sunwheel" => 5.8,
            "firephoenix" => 5.9,
            "lanternowl" => 6.0,
            "harvestreaper" => 6.1,
            "ambermantis" => 6.2,
            "rimesaber" => 6.3,
            "snowgiant" => 6.4,
            "longnightwyrm" => 6.5,
            "equinoxstag" => 6.4,
            _ => 0.,
        }
    }
    /// What fraction of its blow a ground-pound deals to each hero in the ring (it hits everyone at once).
    fn slam_factor(kind: &str) -> f64 {
        match kind {
            "gatewarden" => 0.45,
            "colossus" => 0.4,
            _ => 0.5,
        }
    }
    /// Dungeon enemies keep one level (the Undervault is tuned for exactly level 20 heroes).
    fn fixed_level(kind: &str) -> bool {
        if let Some(e) = crate::cathedral::enemy(kind) {
            return !e.outdoor;
        }
        matches!(
            kind,
            "thrall" | "archer" | "acolyte" | "gatewarden" | "choir" | "colossus" | "hollowking"
        )
    }
    /// Bosses pay a multiple of an ordinary kill's XP.
    fn xp_multiplier(kind: &str) -> u32 {
        if is_boss(kind) { 12 } else { 1 }
    }
    /// What a kill pays: `enemy_xp` by level, times the boss multiplier, and halved in Greenmeadow (owner, 2026-11-10:
    /// level 5 needs about 48 kills instead of 24). The other zones are untouched.
    fn kill_xp(kind: &str, zone: usize, level: u32) -> u32 {
        let xp = enemy_xp(level) * Self::xp_multiplier(kind);
        if zone == GREENMEADOW_ZONE {
            xp.div_ceil(2)
        } else {
            xp
        }
    }
    fn level_scale(kind: &str, level: u32, per_level: f64) -> f64 {
        (1. + per_level * (level as f64 - Self::default_level(kind) as f64)).max(0.2)
    }
    #[cfg(test)]
    fn new(id: usize, s: &SlimeSpawn) -> Self {
        Self::with_level(id, s, Self::default_level(&s.kind))
    }
    fn with_level(id: usize, s: &SlimeSpawn, level: u32) -> Self {
        let (hp, damage, _, scale) = Self::stats(&s.kind);
        let strength = Self::level_scale(&s.kind, level, LEVEL_HP_DAMAGE);
        let hp = (hp * strength).round();
        Self {
            id,
            kind: s.kind.clone(),
            elite: is_elite(&s.kind),
            zone: s.zone,
            level,
            x: s.x,
            y: s.y,
            hx: s.x,
            hy: s.y,
            hp,
            max_hp: hp,
            r: 0.3 * scale,
            state: "idle".into(),
            st: 1.,
            dir: 1.,
            hop: 0.,
            hop_v: 0.,
            hurt_t: 0.,
            rec_t: 0.,
            land_t: 0.,
            dead: false,
            die_t: 0.,
            respawn: 0.,
            atk_cd: 1.,
            blink: 2.,
            seed: id as f64,
            windup_time: Self::attack_profile(&s.kind).0,
            set_root_left: 0.,
            set_slow_left: 0.,
            set_slow: 0.,
            damage: (damage * strength).round(),
            fight: 0.,
            xp: Self::kill_xp(&s.kind, s.zone, level),
            gold: (Self::base_gold(&s.kind) as f64 * Self::level_scale(&s.kind, level, 0.1)).round()
                as u32,
            target: None,
            goal: Point { x: s.x, y: s.y },
            hit: false,
            volley: false,
            hunt: false,
            contributors: Default::default(),
            guard_damage: 0.,
            enchant_decoy: None,
        }
    }
    fn point(&self) -> Point {
        Point {
            x: self.x,
            y: self.y,
        }
    }
    /// Alive, resting at its post with nothing to chase: until somebody enters its zone there is nothing to simulate.
    fn is_dormant(&self) -> bool {
        !self.dead && self.target.is_none() && self.state == "idle"
    }
}
/// What a single-target skill hit: a monster or (in a duel, an arena or flagged PvP) a player.
enum Mark {
    Slime(usize),
    Player(u64),
}
#[derive(Clone, Serialize)]
struct Bolt {
    id: u64,
    owner: u64,
    zone: usize,
    x: f64,
    y: f64,
    fx: f64,
    fy: f64,
    t: f64,
    color: String,
    size: f64,
    #[serde(skip)]
    damage: f64,
    #[serde(skip)]
    crit: bool,
    #[serde(skip)]
    pierce: bool,
    #[serde(skip)]
    blast: f64,
    #[serde(skip)]
    hits: Vec<usize>,
    /// Players this bolt has already hurt (only a skill's bolt hurts players, see `foes_near`).
    #[serde(skip)]
    foe_hits: Vec<u64>,
    /// The skill that fired this bolt (empty for a basic attack), for the system log.
    skill: String,
}
#[derive(Clone, Serialize)]
struct Drop {
    id: u64,
    owner: String,
    zone: usize,
    x: f64,
    y: f64,
    z: f64,
    value: u32,
    item: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    gear: Option<GearInstance>,
    quantity: u32,
    t: f64,
    col: &'static str,
    /// A party's shared pile: every member who was near the body when it fell may take it (the pickup rules are in
    /// `rolls.rs`). Empty means the pile belongs to `owner` alone.
    #[serde(skip)]
    group: Vec<String>,
}

impl Drop {
    fn point(&self) -> Point {
        Point {
            x: self.x,
            y: self.y,
        }
    }
    /// Whether this character may take the pile: its owner, or any member of the party it was shared with.
    fn open_to(&self, id: &str) -> bool {
        self.owner == id || self.group.iter().any(|g| g == id)
    }
}

pub struct World {
    // Zone 0 is Greenmeadow with Alderhaven; later zones come from the map's `zones`.
    maps: Vec<Map>,
    rich_fishing: BTreeMap<usize, Vec<fishing::RichSpot>>,
    mining_veins: BTreeMap<usize, Vec<blacksmithing::Vein>>,
    smith_rng: u64,
    flower_patches: BTreeMap<usize, Vec<alchemy::FlowerPatch>>,
    alchemy_rng: u64,
    // Every zone's enemy spawns in one list, so enemy ids stay stable and global.
    spawns: Vec<SlimeSpawn>,
    store: Store,
    mail_unread: BTreeMap<String, (u32, u32)>,
    players: BTreeMap<u64, Player>,
    slimes: Vec<Slime>,
    bolts: Vec<Bolt>,
    // Missiles shot by ranged enemies (world/ranged.rs).
    enemy_bolts: Vec<ranged::EnemyBolt>,
    // The private copies of every dungeon (world/instances.rs).
    instances: Vec<instances::Instance>,
    pack_fights: BTreeMap<usize, packs::Fight>,
    damage_meter: damage_meter::Meter,
    activity_seen: BTreeMap<u64, activity::Seen>,
    activity_warn_at: BTreeMap<u64, f64>,
    pursuit: pursuit::Pursuit,
    drops: Vec<Drop>,
    // Party loot rolls in progress (world/rolls.rs).
    rolls: Vec<rolls::Roll>,
    // Whose turn the next round-robin drop is, per party (keyed by its first member's character id).
    loot_turns: BTreeMap<String, usize>,
    // Failed disconnect writes are retried by the next periodic transaction.
    pending_saves: Vec<Character>,
    world_clock: daynight::WorldClock,
    seasonal: crate::seasonal::Calendar,
    seasonal_hunt: Option<seasonal_hunt::Run>,
    weather: weather::Weather,
    time: f64,
    tick: u64,
    rng: u64,
    enchant_rng: u64,
    resource_rng: u64,
    profession_rng: u64,
    enchant_epoch: f64,
    enchant_skill_hits: Option<Vec<enchanting::SkillHit>>,
    /// Damage each session has dealt to monsters (test builds: the harness reports damage per second per class).
    #[cfg(test)]
    damage_log: BTreeMap<u64, f64>,
    /// Test builds: damage and hits per session and source (a skill id, `set_bonus`, or empty for a basic attack), and
    /// the casts that paid their cost (`DPS-HARNESS`).
    #[cfg(test)]
    damage_by_source: BTreeMap<(u64, String), (f64, u32)>,
    #[cfg(test)]
    casts_by_skill: BTreeMap<(u64, String), u32>,
    next_entity: u64,
    next_king_spawn: f64,
    // Enemy indices per zone, built at the start of `step` and dropped at its end (no enemy changes zone or is added during a step), so
    // `actor_bodies` reads one zone's enemies instead of scanning every enemy in the world (~5,500 since the shaped zones).
    step_zone_slimes: Option<Vec<Vec<usize>>>,
    // The skill whose damage is being applied right now (empty: a basic attack); hit events carry it for the system log.
    cur_skill: String,
    set_pending: Vec<sets::Pending>,
    signature: signature::State,
    raid_key: raid_key::State,
    empty_seat: empty_seat::State,
    /// Counter for mercenary sessions.
    merc_seq: u64,
    /// Appearance rolls are independent of the combat and ambient behavior rolls.
    adventurer_race_rng: u64,
    /// Live arena gauntlet runs (world/gauntlet.rs), in memory only.
    gauntlets: Vec<gauntlet::Run>,
    /// Desired autonomous adventurers in each currently occupied shared zone.
    ambient_targets: BTreeMap<usize, usize>,
    /// When each zone last heard an ambient adventurer speak.
    ambient_chat_at: BTreeMap<usize, f64>,
    pub ambient_enabled: bool,
    pub guards_enabled: bool,
    level_spread: i32,
    // Test servers only (VALHALLA_GOD_MODE=1): enemies still fight, but players take no damage.
    pub god_mode: bool,
    // Test servers only (VALHALLA_START_LEVEL): new characters begin at this level; loaded ones are untouched.
    pub start_level: u32,
    /// New characters arrive by ship on Greenmeadow's dock (world/landing.rs). Off in unit-test worlds, whose heroes
    /// would otherwise collect the landing quests the moment a test moves them; `landing_tests` switch it on.
    pub landings: bool,
    /// Hired fighters wear the hirer's level and rarity of gear (`Character::mirror_gear_of`, `MERC-MIRROR-GEAR`). Off in unit-test
    /// worlds so the many calibration and harness tests keep their plain starter-geared hires; `mirror_tests` switch it on.
    pub merc_mirror_gear: bool,
    // Test servers only (VALHALLA_TEST_COMMANDS=1): players may send `debug` shortcuts. Never set on the public service.
    pub test_commands: bool,
    /// Test servers play no crossing cutscene until a test asks for it with the `enable_cutscenes` debug op, so the many older suites that walk the
    /// real routes into Bifrost and the sea are not locked in one (`world/cutscene.rs`). Set with `test_commands` in main.rs; never on the public service.
    pub cutscene_opt_in: bool,
    /// Characters created in this process whose opening cutscene has not played yet, each with whether the player may skip it (the account
    /// already has another character). Filled at creation, consumed on the character's first tick (`world/cutscene.rs`).
    intro_pending: BTreeMap<String, bool>,
    pub login_notifications: Option<mpsc::Sender<crate::notify::LoginNotice>>,
    // Friend requests, party invites and parties. Nothing here is persisted except `Character::friends`.
    social: social::Social,
    trades: Vec<trade::Trade>,
    pvp: pvp::Pvp,
    // Hold objectives in progress (world/hold.rs).
    hold: hold::Holds,
    /// Final boss mechanics (docs/boss-mechanics.md): the table and the fights running now.
    boss: boss_mechanics::BossMech,
    /// The signs before the final bosses (`world/boss-signs.txt`), keyed by the boss's kind.
    signs: BTreeMap<String, crate::bosssign::SignDef>,
    chime: chime::Chimes,
    // Treasure chests and their roll timers (world/chests.rs). Runtime state, never saved.
    chests: chests::Chests,
}
impl World {
    // Production code reads VALHALLA_LEVEL_SPREAD in main; tests that want real random levels use this.
    #[cfg(test)]
    pub fn new(store: Store) -> Self {
        Self::with_level_spread(store, LEVEL_SPREAD)
    }
    pub fn with_level_spread(store: Store, level_spread: i32) -> Self {
        let epoch = store
            .world_clock_epoch_ms(daynight::unix_ms())
            .expect("world clock storage must be available");
        let mut first = Map::default();
        let extra = std::mem::take(&mut first.zones);
        // Public file zones keep their indices even when new dungeons follow the arena.
        // The arena file map is an inert template; its eight playable copies follow dungeon copies.
        let arena = extra
            .iter()
            .enumerate()
            .find(|(_, m)| m.name == "The Arena")
            .map(|(n, m)| (n + 1, m.clone()));
        let mut maps = vec![first];
        maps.extend(extra);
        let mut instances = Self::make_instances(&mut maps);
        if let Some((arena_public, arena)) = arena {
            for _ in 0..8 {
                let mut copy = arena.clone();
                copy.template = Some(arena_public);
                let zone = maps.len();
                maps.push(copy);
                instances.push(instances::Instance {
                    zone,
                    template: arena_public,
                    active: false,
                    cleared: false,
                    rally: None,
                    grace_until: 0.,
                    empty_since: None,
                    members: vec![],
                    tuning: Default::default(),
                });
            }
        }
        let spawns: Vec<SlimeSpawn> = maps
            .iter()
            .enumerate()
            .flat_map(|(zone, map)| {
                map.slimes
                    .iter()
                    .map(move |s| SlimeSpawn { zone, ..s.clone() })
            })
            .collect();
        let mut world = Self {
            maps,
            rich_fishing: BTreeMap::new(),
            mining_veins: BTreeMap::new(),
            flower_patches: BTreeMap::new(),
            alchemy_rng: u64::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap()),
            smith_rng: u64::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap()),
            spawns,
            store,
            mail_unread: BTreeMap::new(),
            players: BTreeMap::new(),
            slimes: vec![],
            bolts: vec![],
            enemy_bolts: vec![],
            instances,
            pack_fights: BTreeMap::new(),
            damage_meter: damage_meter::Meter::default(),
            activity_seen: BTreeMap::new(),
            activity_warn_at: BTreeMap::new(),
            pursuit: pursuit::Pursuit::default(),
            drops: vec![],
            rolls: vec![],
            loot_turns: BTreeMap::new(),
            pending_saves: vec![],
            world_clock: daynight::WorldClock::new(epoch),
            seasonal: crate::seasonal::Calendar::default(),
            seasonal_hunt: None,
            weather: weather::Weather::new(epoch),
            time: 0.,
            tick: 0,
            rng: u64::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap()),
            resource_rng: u64::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap()),
            enchant_rng: u64::from_le_bytes(
                uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap(),
            ),
            profession_rng: u64::from_le_bytes(uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap()),
            enchant_epoch: daynight::unix_ms() as f64 / 1000.,
            enchant_skill_hits: None,
            #[cfg(test)]
            damage_log: BTreeMap::new(),
            #[cfg(test)]
            damage_by_source: BTreeMap::new(),
            #[cfg(test)]
            casts_by_skill: BTreeMap::new(),
            next_entity: 1,
            next_king_spawn: 0.,
            step_zone_slimes: None,
            cur_skill: String::new(),
            set_pending: vec![],
            signature: signature::State::default(),
            raid_key: raid_key::State::default(),
            empty_seat: empty_seat::State::default(),
            merc_seq: 0,
            adventurer_race_rng: u64::from_le_bytes(
                uuid::Uuid::new_v4().as_bytes()[..8].try_into().unwrap(),
            ),
            gauntlets: vec![],
            ambient_targets: BTreeMap::new(),
            ambient_chat_at: BTreeMap::new(),
            ambient_enabled: false,
            guards_enabled: !cfg!(test),
            level_spread,
            god_mode: false,
            start_level: 1,
            landings: !cfg!(test),
            merc_mirror_gear: !cfg!(test),
            test_commands: false,
            cutscene_opt_in: false,
            intro_pending: BTreeMap::new(),
            login_notifications: None,
            social: social::Social::default(),
            trades: vec![],
            pvp: pvp::Pvp::default(),
            hold: hold::Holds::default(),
            boss: boss_mechanics::BossMech::new(),
            signs: crate::bosssign::shipped(),
            chime: chime::Chimes::default(),
            chests: chests::Chests::new(u64::from_le_bytes(
                uuid::Uuid::new_v4().as_bytes()[8..16].try_into().unwrap(),
            )),
        };
        for id in 0..world.spawns.len() {
            let enemy = world.fresh_enemy(id);
            world.slimes.push(enemy);
        }
        world.next_king_spawn = world.king_spawn_delay();
        for id in 0..world.slimes.len() {
            world.place_enemy(id);
        }
        world
    }
    /// A new enemy for spawn `id`, at full health and a freshly rolled level (kings start hidden until the world timer).
    fn fresh_enemy(&mut self, id: usize) -> Slime {
        let spawn = self.spawns[id].clone();
        if spawn.ambush.is_some() {
            // Ambushers sleep until their escort's journey passes them.
            return self.dormant_enemy(id);
        }
        let level = if spawn.kind == gm_island::DUMMY {
            [1, 20, 40, 60, 80, 99][((spawn.x - 182.) / 12.).round().clamp(0., 5.) as usize]
        } else if self.maps[spawn.zone].final_boss == "moonwell_echo" {
            // Every foe in the new level-60 instance holds its level, including
            // creatures whose outdoor versions are weaker.
            self.maps[spawn.zone].min_level
        } else if crate::cathedral::enemy(&spawn.kind).is_some() {
            self.maps[spawn.zone]
                .levels
                .map_or_else(|| Slime::default_level(&spawn.kind), |l| l[0])
        } else {
            self.roll_level(&spawn.kind)
        };
        let mut enemy = Slime::with_level(id, &spawn, level);
        if spawn.kind == gm_island::DUMMY {
            enemy.hp = gm_island::DUMMY_HP;
            enemy.max_hp = gm_island::DUMMY_HP;
            enemy.damage = 0.;
        }
        if spawn.kind == "big" {
            // Keep stable entity IDs while hiding kings until the world timer fires.
            enemy.dead = true;
            enemy.hp = 0.;
            enemy.state = "waiting".into();
            enemy.die_t = 2.;
        }
        enemy
    }
    /// Moves a living enemy off whatever it overlaps; one that finds no room starts dead and respawns at once.
    fn place_enemy(&mut self, id: usize) {
        if self.slimes[id].dead {
            return;
        }
        let zone = self.slimes[id].zone;
        let bodies = self.actor_bodies(zone, None, Some(id));
        if let Some(point) = free_actor_position(
            &self.maps[zone],
            self.slimes[id].point(),
            self.slimes[id].r,
            &bodies,
            true,
        ) {
            self.slimes[id].x = point.x;
            self.slimes[id].y = point.y;
        } else {
            self.slimes[id].dead = true;
            self.slimes[id].die_t = 2.;
            self.slimes[id].respawn = TICK;
        }
    }
    // A kind's default level, moved by a uniform random whole number within the spread.
    fn roll_level(&mut self, kind: &str) -> u32 {
        let default = Slime::default_level(kind) as i32;
        if self.level_spread <= 0 || Slime::fixed_level(kind) {
            return default as u32;
        }
        let offset = (self.random() * (2 * self.level_spread + 1) as f64) as i32;
        (default + offset.min(2 * self.level_spread) - self.level_spread).max(1) as u32
    }
    fn random(&mut self) -> f64 {
        self.rng = self.rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.rng >> 32) as f64 / 4294967296.
    }
    fn roll_adventurer_race(&mut self) -> Race {
        self.adventurer_race_rng = self.adventurer_race_rng
            .wrapping_mul(6364136223846793005)
            .wrapping_add(1);
        let races = [Race::Human, Race::Mothkin, Race::Tidekin, Race::Gnome];
        races[(self.adventurer_race_rng >> 62) as usize]
    }
    fn alchemy_roll(&mut self) -> f64 {
        self.alchemy_rng = self.alchemy_rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.alchemy_rng >> 32) as f64 / 4294967296.
    }
    fn smith_roll(&mut self) -> f64 {
        self.smith_rng = self.smith_rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.smith_rng >> 32) as f64 / 4294967296.
    }
    fn profession_roll(&mut self) -> f64 {
        self.profession_rng = self.profession_rng.wrapping_mul(6364136223846793005).wrapping_add(1);
        (self.profession_rng >> 32) as f64 / 4294967296.
    }
    fn entity(&mut self) -> u64 {
        let id = self.next_entity;
        self.next_entity += 1;
        id
    }
    fn king_spawn_delay(&mut self) -> f64 {
        KING_SPAWN_MIN + self.random() * (KING_SPAWN_MAX - KING_SPAWN_MIN)
    }
    fn actor_bodies(
        &self,
        zone: usize,
        player: Option<u64>,
        enemy: Option<usize>,
    ) -> Vec<(Point, f64)> {
        let player_gap = enemy
            .map(|id| (1. - self.slimes[id].r).max(PLAYER_RADIUS))
            .unwrap_or(PLAYER_RADIUS);
        let players = self
            .players
            .iter()
            .filter(|(id, p)| {
                Some(**id) != player
                    && p.character.hp > 0.
                    && p.character.zone == zone
                    && p.character.spark_travel.is_none()
            })
            .map(|(_, p)| (p.character.point(), player_gap));
        // Same enemies in the same (ascending) order either way; the index only skips the other zones.
        match self.step_zone_slimes.as_ref().and_then(|z| z.get(zone)) {
            Some(indices) => players
                .chain(
                    indices
                        .iter()
                        .map(|&i| &self.slimes[i])
                        .filter(|s| Some(s.id) != enemy && !s.dead)
                        .map(|s| (s.point(), s.r)),
                )
                .collect(),
            None => players
                .chain(
                    self.slimes
                        .iter()
                        .filter(|s| Some(s.id) != enemy && !s.dead && s.zone == zone)
                        .map(|s| (s.point(), s.r)),
                )
                .collect(),
        }
    }
    /// Zones with at least one hero, hired fighter or autonomous adventurer in them.
    fn populated_zones(&self) -> Vec<bool> {
        let mut populated = vec![false; self.maps.len()];
        for p in self.players.values().filter(|p| p.guard.is_none()) {
            if let Some(zone) = populated.get_mut(p.character.zone) {
                *zone = true;
            }
        }
        populated
    }
    fn separate_enemies(&mut self) {
        let populated = self.populated_zones();
        for id in 0..self.slimes.len() {
            if self.slimes[id].kind == gm_island::DUMMY
                || self.slimes[id].dead
                || self.zone_idle(self.slimes[id].zone)
                || !populated[self.slimes[id].zone]
            {
                continue;
            }
            let bodies = self.actor_bodies(self.slimes[id].zone, None, Some(id));
            let enemy = &self.slimes[id];
            if !actor_blocked(enemy.point(), enemy.r, &bodies) {
                continue;
            }
            let mut candidate = enemy.point();
            for (other, radius) in &bodies {
                if same_cell(candidate, *other) || candidate.distance(*other) < enemy.r + radius {
                    let direction = if candidate.distance(*other) < 1e-8 {
                        Point { x: 1., y: 0. }
                    } else {
                        other.direction(candidate)
                    };
                    candidate = Point {
                        x: other.x + direction.x * (enemy.r + radius + 0.01),
                        y: other.y + direction.y * (enemy.r + radius + 0.01),
                    };
                }
            }
            let map = &self.maps[enemy.zone];
            // Never through a wall: the nearest free ground can lie on the far side of a thin one, and a boss
            // pushed out of its room could not be reached or hit again. Such spots are passed over for the next one.
            if let Some(point) = free_actor_position_where(map, candidate, enemy.r, &bodies, true, |point| {
                map.line_clear(enemy.point(), point, enemy.r.min(0.3))
            }) {
                self.slimes[id].x = point.x;
                self.slimes[id].y = point.y;
            }
        }
    }
    fn update_king_spawn(&mut self) {
        if self.time < self.next_king_spawn
            || self
                .slimes
                .iter()
                .any(|s| s.kind == "big" && !s.dead && !self.maps[s.zone].gm_only)
        {
            return;
        }
        let locations: Vec<_> = self
            .slimes
            .iter()
            .filter(|s| s.kind == "big" && !self.maps[s.zone].gm_only)
            .map(|s| s.id)
            .collect();
        if locations.is_empty() {
            return;
        }
        let id = locations[(self.random() * locations.len() as f64) as usize];
        let spawn = self.spawns[id].clone();
        let level = self.roll_level("big");
        let mut enemy = Slime::with_level(id, &spawn, level);
        let bodies = self.actor_bodies(enemy.zone, None, Some(id));
        let Some(point) = free_actor_position(
            &self.maps[enemy.zone],
            enemy.point(),
            enemy.r,
            &bodies,
            true,
        ) else {
            return;
        };
        enemy.x = point.x;
        enemy.y = point.y;
        self.slimes[id] = enemy;
        self.emit_zone(0, json!({"type":"announce","kind":"boss","text":"A King Slime has emerged in Greenmeadow!"}));
    }
    fn emit(&self, value: Value) {
        let hidden_actor = value["actor"]
            .as_str()
            .is_some_and(|id| self.hidden_actor(id));
        for p in self.players.values() {
            if hidden_actor && !p.character.gm {
                continue;
            }
            let _ = p.peer.try_send(value.clone());
        }
    }
    // Combat and pickup events carry coordinates, so only players in that zone receive them.
    fn emit_zone(&self, zone: usize, value: Value) {
        let hidden_actor = value["actor"]
            .as_str()
            .is_some_and(|id| self.hidden_actor(id));
        for p in self.players.values().filter(|p| p.character.zone == zone) {
            if hidden_actor && !p.character.gm {
                continue;
            }
            let _ = p.peer.try_send(value.clone());
        }
    }
    fn hidden_actor(&self, id: &str) -> bool {
        self.players
            .values()
            .any(|p| p.character.id == id && p.is_hidden())
    }
    fn zone_of(&self, actor: &str) -> usize {
        self.players
            .values()
            .find(|p| p.character.id == actor)
            .map_or(0, |p| p.character.zone)
    }
    fn event(&self, kind: &str, actor: &str, p: Point, value: f64, crit: bool) {
        self.emit_zone(self.zone_of(actor), json!({"type":"event","kind":kind,"actor":actor,"x":p.x,"y":p.y,"value":value,"crit":crit}));
    }
    /// An event with extra fields (who was hit, by what) merged in, for the client's system log.
    fn event_with(&self, kind: &str, actor: &str, p: Point, value: f64, crit: bool, extra: Value) {
        let mut v = json!({"type":"event","kind":kind,"actor":actor,"x":p.x,"y":p.y,"value":value,"crit":crit});
        if let (Some(o), Some(e)) = (v.as_object_mut(), extra.as_object()) {
            o.extend(e.clone());
        }
        self.emit_zone(self.zone_of(actor), v);
    }
    /// One player as every client in the zone sees them.
    fn player_view(&self, session: u64, p: &Player) -> Value {
        let mut view = self.raid_support(session).snapshot(p);
        if p.character.gm {
            view["session"] = json!(session);
        }
        // What the portrait menu needs to explain a disabled Trade or Duel. Always listed: the client merges
        // each snapshot over the last, so a flag that vanished would stay set.
        view["storyMemory"] = self.empty_seat_view(session);
        let (mail_unread, mail_total) = self.mail_unread.get(&p.character.id).copied().unwrap_or((0, 0));
        view["mailUnread"] = json!(mail_unread);
        view["mailTotal"] = json!(mail_total);
        view["maxLevel"] = json!(p.character.at_max_level());
        if let Some(channel) = p.mining {
            view["mining"] = json!(channel.vein);
        }
        if let Some(buffs) = view["buffs"].as_array_mut() {
            buffs.extend(p.alchemy_buffs());
        }
        view["hired"] = json!(p.merc.is_some());
        view["leadShoes"] = json!(p.shoed);
        view["pvpBusy"] = json!(self.pvp_busy(&p.character.id));
        view["tradeBusy"] = json!(self.trade_index(&p.character.id).is_some());
        // The bells a hero has ringing and how long each has left (only listed while there are any).
        let bells = self.chime.view(session);
        if !bells.is_empty() {
            view["bells"] = json!(
                bells
                    .iter()
                    .map(|(place, left)| json!({"place":place,"left":left}))
                    .collect::<Vec<_>>()
            );
        }
        view
    }
    /// One outpost/town guard as every client in the zone sees them.
    fn guard_view(&self, session: u64, p: &Player) -> Value {
        let mut view = self.player_view(session, p);
        view["guard"] = json!(true);
        view
    }
    /// What lies across each seam border of `zone` (view only, shown through the border by the client): the neighbour's
    /// players and enemies within ACROSS_RANGE (60) tiles of the line, in the neighbour's own coordinates.
    fn across_view(&self, zone: usize) -> Vec<Value> {
        const ACROSS_RANGE: f64 = 60.;
        let mut out = Vec::new();
        for portal in &self.maps[zone].portals {
            // A seam is a long line; a vault (a landmark city's wall) is one doorway, so range is measured from its gate.
            let shift = match (&portal.seam, portal.vault) {
                (Some(seam), _) => seam.shift,
                (None, Some(vault)) => vault,
                (None, None) => continue,
            };
            let near = |p: Point| {
                let here = Point {
                    x: p.x - shift[0],
                    y: p.y - shift[1],
                };
                match &portal.seam {
                    Some(seam) => seam.distance(here) < ACROSS_RANGE,
                    None => (here.x - portal.x).hypot(here.y - portal.y) < ACROSS_RANGE,
                }
            };
            // Slim copies: only what the client draws of a ghost. A hidden GM is not listed at all.
            let players: Vec<Value> = self
                .players
                .iter()
                .filter(|(_, p)| {
                    p.guard.is_none()
                        && p.character.zone == portal.to
                        && near(p.character.point())
                        && !p.is_hidden()
                })
                .map(|(_, p)| p.across_view())
                .collect();
            let guards: Vec<Value> = self
                .players
                .iter()
                .filter(|(_, p)| {
                    p.guard.is_some()
                        && p.character.zone == portal.to
                        && near(p.character.point())
                        && !p.is_hidden()
                })
                .map(|(_, p)| p.across_view())
                .collect();
            let slimes: Vec<Value> = self
                .slimes
                .iter()
                .filter(|s| s.zone == portal.to && near(s.point()) && s.shows_across())
                .map(Slime::across_view)
                .collect();
            out.push(json!({"to":portal.to,"shift":shift,"players":players,"guards":guards,"slimes":slimes}));
        }
        out
    }
    fn corpses_view(&self, zone: usize) -> Vec<Value> {
        self.players
            .values()
            .filter_map(|p| {
                if p.is_hidden() || p.character.hp > 0. {
                    return None;
                }
                let cor = p.character.corpse.as_ref()?;
                if cor.zone != zone || (!p.character.ghost && p.character.zone == zone) {
                    return None;
                }
                Some(json!({
                    "id": p.character.id,
                    "name": p.character.look.name,
                    "look": p.character.look,
                    "zone": cor.zone,
                    "x": r2(cor.x),
                    "y": r2(cor.y),
                    // The way it fell; an old save without one takes the ghost's own facing.
                    "fx": r2(if cor.fx == 0. && cor.fy == 0. { p.face.x } else { cor.fx }),
                    "fy": r2(if cor.fx == 0. && cor.fy == 0. { p.face.y } else { cor.fy }),
                }))
            })
            .collect()
    }
    // What one client needs: its own zone's players, enemies, bolts and drops. Zones are separate maps, so
    // nothing about another zone is ever sent to this client.
    pub fn snapshot_for(&self, zone: usize) -> Value {
        let idle = self.zone_idle(zone);
        let zone_weather = if self.maps[zone].interior {
            json!({"type":"clear","intensity":"none","inside":true})
        } else {
            self.weather
                .view(zone, self.maps[zone].template, daynight::unix_ms())
        };
        let mut view = json!({"type":"snapshot","tick":self.tick,"time":self.time,"worldTime":self.world_clock.snapshot(),
        "weather":zone_weather,"seasons":self.seasonal.cached,"halloween":self.festival_view(seasonal_hunt::HALLOWEEN),"christmas":self.festival_view(seasonal_hunt::CHRISTMAS),"easter":self.festival_view(seasonal_hunt::EASTER),"solstice":self.festival_view(seasonal_hunt::SOLSTICE),"valentine":self.festival_view(seasonal_hunt::VALENTINE),"newyear":self.festival_view(seasonal_hunt::NEWYEAR),
        "players":self.players.iter().filter(|(_, p)| p.character.zone == zone && p.guard.is_none()).map(|(session, p)| self.player_view(*session, p)).collect::<Vec<_>>(),
        "guards":self.players.iter().filter(|(_, p)| p.character.zone == zone && p.guard.is_some()).map(|(session, p)| self.guard_view(*session, p)).collect::<Vec<_>>(),
        "corpses":self.corpses_view(zone),
        "raidCrosses":self.raid_cross_view(zone),
        "slimes":self.slimes.iter().filter(|s| s.zone == zone && !idle).collect::<Vec<_>>(),
        "bolts":self.bolts.iter().filter(|b| b.zone == zone).collect::<Vec<_>>(),
        "ebolts":self.enemy_bolts.iter().filter(|b| b.zone == zone).collect::<Vec<_>>(),
        "drops":self.drops.iter().filter(|d| d.zone == zone).collect::<Vec<_>>(),
        "chests":self.chests.list.iter().filter(|c| c.zone == zone).collect::<Vec<_>>(),
        "online":self.visible_online()});
        let across = self.across_view(zone);
        if !across.is_empty() {
            view["across"] = json!(across);
        }
        if let Some(patches) = self.flower_patches.get(&zone) {
            view["flowerPatches"] = json!(patches);
        }
        if let Some(veins) = self.mining_veins.get(&zone) {
            view["miningVeins"] = json!(veins);
        }
        view["fishingTime"] = json!(fishing::now());
        view["fishingSpots"] = json!(self.rich_fishing.get(&zone).map(|spots| spots.iter().map(|s| s.point).collect::<Vec<_>>()).unwrap_or_default());
        view["damageMeter"] = self.damage_meter_view(zone);
        let enchant_fields = self.enchant_fields(zone);
        if !enchant_fields.is_empty() {
            view["enchantFields"] = json!(enchant_fields);
        }
        let boss_mech = self.boss_mech_view(zone);
        if !boss_mech.is_empty() {
            view["bossMech"] = json!(boss_mech);
        }
        let signs = self.signs_view(zone);
        if !signs.is_empty() {
            view["signs"] = json!(signs);
        }
        if let Some(instance) = self.instance_at(zone) {
            view["instance"] = json!({"cleared":instance.cleared});
            // A private copy is told it is the template zone, so a client has one dungeon whatever copy it stands in.
            if instance.template != zone {
                for key in ["players", "slimes", "bolts", "ebolts", "drops", "chests", "corpses"] {
                    for item in view[key].as_array_mut().into_iter().flatten() {
                        item["zone"] = json!(instance.template);
                        if key == "players" && item["corpse"].is_object() {
                            item["corpse"]["zone"] = json!(instance.template);
                        }
                    }
                }
            }
        }
        view
    }
    // Published to every connection: one complete view per zone. Each connection forwards only the view
    // that holds its own character; `tick` and `online` also sit at the top for the health route.
    pub fn snapshot(&self) -> Value {
        // Only a zone that holds a player is ever sent (`zone_view` picks the one listing the connection), so an empty zone gets a
        // stub with no players. The array keeps one entry per zone (the index is the zone id). Building every view cost ~100 ms
        // per snapshot once the shaped zones grew the world to ~5,500 enemies, so the server missed its 50 ms tick (2026-11-10).
        let populated = self.populated_zones();
        json!({"tick":self.tick,"online":self.visible_online(),"humansOnline":self.visible_humans_online(),"roster":self.online_roster(),
        "zones":(0..self.maps.len()).map(|zone| if populated[zone] { self.snapshot_for(zone) } else { json!({"type":"snapshot","tick":self.tick,"players":[]}) }).collect::<Vec<_>>()})
    }

    #[cfg(test)]
    fn join(
        &mut self,
        session: u64,
        token: Option<String>,
        look: Option<Look>,
        peer: Peer,
    ) -> Result<Value, String> {
        self.join_as(session, Identity::Guest { token, look }, peer)
    }
    fn join_as(&mut self, session: u64, identity: Identity, peer: Peer) -> Result<Value, String> {
        if self.humans_online() >= MAX_PLAYERS {
            return Err("This world is full. Try again later.".into());
        }
        let proposed_name = match &identity {
            Identity::Guest { look, .. } | Identity::Account { look, .. } => {
                look.as_ref().map(|l| l.name.clone())
            }
        };
        let storage = |e: Box<dyn std::error::Error>| {
            if e.downcast_ref::<crate::store::NameTaken>().is_some() {
                return crate::store::NAME_TAKEN.to_owned();
            }
            tracing::error!(%e,"character storage failed");
            "Character storage is unavailable.".to_owned()
        };
        let (mut c, issued) = match identity {
            Identity::Guest {
                token: Some(token), ..
            } => {
                let c =
                    self.store.load(&token).map_err(storage)?.ok_or(
                        "This character key is invalid. Choose New Character to start again.",
                    )?;
                (c, None)
            }
            Identity::Account {
                id,
                character: Some(character),
                ..
            } => {
                let c = self
                    .store
                    .load_for_account(&id, &character)
                    .map_err(storage)?
                    .ok_or("That character is not on your account. Pick one from your list.")?;
                (c, None)
            }
            Identity::Account {
                id,
                gm,
                character: None,
                look,
            } => {
                let mut look = look.ok_or("Create a character first.")?;
                look.name = look.name.trim().into();
                look.clear_worn();
                // The reserved name asks for the administrator character; the server then builds it itself.
                let wants_gm = look.name_is_reserved();
                if wants_gm {
                    if !gm || look.name != GM_NAME {
                        return Err("That name is reserved.".into());
                    }
                    if self.store.account_has_gm(&id).map_err(storage)? {
                        return Err("You already have your [GM] character.".into());
                    }
                    look.class = Class::Warrior;
                    look.gender = Gender::Male;
                    look.race = Race::Human;
                }
                look.validate()?;
                if !wants_gm
                    && self.store.account_character_count(&id).map_err(storage)?
                        >= MAX_ACCOUNT_CHARACTERS
                {
                    return Err(format!(
                        "Your account already has {MAX_ACCOUNT_CHARACTERS} characters. Delete one first."
                    ));
                }
                let others = self.store.account_character_count(&id).map_err(storage)?;
                let (c, _) = self
                    .store
                    .create_character(Some(&id), look, self.newcomer_start(), wants_gm)
                    .map_err(storage)?;
                if !wants_gm {
                    self.intro_pending.insert(c.id.clone(), others >= 1);
                }
                (self.arrive(self.with_start_level(c)), None)
            }
            Identity::Guest { token: None, look } => {
                let mut look = look.ok_or("Create a character first.")?;
                look.name = look.name.trim().into();
                look.clear_worn();
                if look.name_is_reserved() {
                    return Err("That name is reserved.".into());
                }
                look.validate()?;
                let (c, token) = self
                    .store
                    .create(look, self.newcomer_start())
                    .map_err(storage)?;
                self.intro_pending.insert(c.id.clone(), false);
                (self.arrive(self.with_start_level(c)), Some(token))
            }
        };
        if self.players.values().any(|p| p.character.id == c.id) {
            return Err("This character is already online in another window.".into());
        }
        if let Some(saved) = self.pending_saves.iter().rev().find(|p| p.id == c.id) {
            c = saved.clone();
        }
        if self
            .store
            .needs_rename(&c.id)
            .map_err(|e| storage(Box::new(e)))?
        {
            let name = proposed_name.ok_or(crate::store::NAME_REQUIRED)?;
            self.store.rename(&mut c, &name).map_err(storage)?;
        }
        if c.rested.last_seen == 0 {
            c.rested.last_seen = self
                .store
                .rested_epoch()
                .map_err(|e| storage(Box::new(e)))?;
        }
        c.migrate_wardrobe();
        c.rested.join(crate::store::unix_now().max(0) as u64);
        // The Empty Seat can no longer be abandoned: directions dropped before that rule come back.
        c.abandoned_quests.retain(|id| !id.starts_with("es_"));
        if !c.gm {
            c.gm_island_backup = None;
            if c.spark_travel.as_ref().is_some_and(|f| {
                f.points
                    .iter()
                    .any(|p| self.maps.get(p.zone).is_some_and(|m| m.gm_only))
            }) {
                c.spark_travel = None;
            }
        }
        if c.zone >= self.maps.len()
            || self.is_arena_zone(c.zone)
            || (!c.gm && self.maps[c.zone].gm_only)
        {
            // A zone that no longer exists sends the character back to the start.
            c.zone = 0;
            c.x = self.maps[0].spawn.x;
            c.y = self.maps[0].spawn.y;
        }
        // A dungeon copy is gone once nobody is in it: a hero who logged out inside wakes at its door.
        let left_instance = self.is_instance(c.zone);
        if left_instance && let Some(door) = self.maps[c.zone].portals.iter().find(|p| !p.after_clear)
        {
            (c.zone, c.x, c.y) = (door.to, door.tx, door.ty);
        }
        // Resolve deaths saved in instances and stranded older ghosts at the safe arrival point.
        if c.hp <= 0.
            && (left_instance
                || c.corpse.as_ref().is_some_and(|cor| {
                    cor.zone >= self.maps.len()
                        || self.is_arena_zone(cor.zone)
                        || (self.is_instance(cor.zone) && cor.zone != c.zone)
                })
                || (c.ghost && c.corpse.is_none()))
        {
            c.hp = if left_instance && !c.ghost && c.corpse.is_none() {
                c.max_hp()
            } else {
                (c.max_hp() * 0.5).round().max(1.)
            };
            c.corpse = None;
            c.ghost = false;
        }
        if c.hp <= 0. && c.corpse.is_none() {
            c.corpse = Some(Corpse {
                zone: c.zone,
                x: c.x,
                y: c.y,
                fx: 0.,
                fy: 0.,
            });
        }
        c.normalize_mounts();
        if !self.maps[c.zone].allows_mount(&c.mount) {
            c.mounted = false;
        }
        let mut point = c.point();
        if c.spark_travel.is_none() {
            self.maps[c.zone].collide(&mut point, PLAYER_RADIUS);
        }
        c.x = point.x;
        c.y = point.y;
        let id = c.id.clone();
        let name = c.look.name.clone();
        crate::seasonal::sync_character(&mut c, &self.seasonal.active());
        c.sync_achievements();
        let place = self.zone_name(c.zone).to_owned();
        let notice =
            crate::notify::eligible(&c, self.test_commands, self.god_mode, self.start_level).then(
                || crate::notify::LoginNotice {
                    id: id.clone(),
                    name: name.clone(),
                    class: c.look.class,
                    level: c.level,
                    zone: place.clone(),
                },
            );
        let friends = c.friends.clone();
        self.mail_unread.insert(
            id.clone(),
            self.store
                .mail_counts(&id)
                .map_err(|e| storage(Box::new(e)))?,
        );
        quest_drops::migrate_quest_items(&mut c, &self.maps);
        self.players.insert(session, Player::new(c, peer));
        self.refresh_alchemy(session);
        self.audit_player(
            session,
            "login",
            &format!(
                "Logged in at {} (level {}).",
                place, self.players[&session].character.level
            ),
            false,
        );
        self.audit_progress();
        if let (Some(queue), Some(notice)) = (&self.login_notifications, notice) {
            let _ = queue.try_send(notice);
        }
        if !self.players[&session].is_hidden() {
            self.social_joined(&id, &name, &friends);
        }
        self.separate_enemies();
        if !self.players[&session].is_hidden() {
            self.emit(json!({"type":"system","text":format!("{name} entered {place}.")}));
        }
        let zone = self.players[&session].character.zone;
        let mut snapshot = self.snapshot_for(zone);
        crate::visibility::filter_view(&mut snapshot, &id);
        crate::visibility::cull_view(&mut snapshot, &id);
        Ok(json!({
            "type": "welcome", "version": 1, "id": id, "token": issued, "snapshot": snapshot,
            "xpCurve": { "minGap": XP_LEVEL_MIN_GAP, "rates": XP_LEVEL_RATES },
        }))
    }
    /// Test servers may start new characters above level 1 (VALHALLA_START_LEVEL).
    fn with_start_level(&self, mut c: Character) -> Character {
        if self.start_level > 1 {
            c.level = self.start_level;
            c.hp = c.max_hp();
        }
        c
    }
    fn zone_name(&self, zone: usize) -> &str {
        match self.maps[zone].name.as_str() {
            "" => "Greenmeadow",
            name => name,
        }
    }
    fn leave(&mut self, session: u64) {
        self.audit_progress();
        self.audit_player(session, "logout", "Logged out.", false);
        self.activity_seen.remove(&session);
        self.activity_warn_at.remove(&session);
        if self
            .players
            .get(&session)
            .is_some_and(|p| p.ambient.is_some())
        {
            if let Some(p) = self.players.remove(&session) {
                self.social_left(&p.character.id, &p.character.look.name, &[]);
            }
            return;
        }
        if self.is_merc(session) {
            return self.remove_mercenary(session);
        }
        let _ = self.dismiss_mercenaries(session);
        self.gauntlet_abort(session, "");
        if let Some(id) = self.players.get(&session).map(|p| p.character.id.clone()) {
            self.pvp_left(&id);
        }
        if let Some(mut p) = self.players.remove(&session) {
            self.mail_unread.remove(&p.character.id);
            let name = p.character.look.name.clone();
            let place = self.zone_name(p.character.zone).to_owned();
            self.trade_left(&p.character.id);
            if !p.is_hidden() {
                self.social_left(&p.character.id, &name, &p.character.friends);
            }
            let was_hidden = p.is_hidden();
            p.character.rested.last_seen = crate::store::unix_now().max(0) as u64;
            self.pending_saves.push(p.character);
            self.save();
            if !was_hidden {
                self.emit(json!({"type":"system","text":format!("{name} left {place}.")}));
            }
        }
    }
    fn save(&mut self) {
        let now = crate::store::unix_now().max(0) as u64;
        for p in self
            .players
            .values_mut()
            .filter(|p| p.merc.is_none() && p.ambient.is_none())
        {
            p.character.rested.last_seen = now;
        }
        // Pending versions precede live versions; an online character always wins.
        match self.store.save_many(
            self.pending_saves.iter().chain(
                self.players
                    .values()
                    .filter(|p| p.merc.is_none() && p.ambient.is_none())
                    .map(|p| &p.character),
            ),
        ) {
            Ok(()) => self.pending_saves.clear(),
            Err(e) => tracing::error!(%e,"save failed; retrying on next save tick"),
        }
    }
    fn message(&mut self, session: u64, message: ClientMessage) {
        let Some(p) = self.players.get_mut(&session) else {
            return;
        };
        if matches!(message, ClientMessage::ShopPresence { open: false }) {
            p.fishing.shopping = false;
            return;
        }
        if (p.character.hp <= 0. && p.character.ghost)
            && !matches!(
                message,
                ClientMessage::Input { .. }
                    | ClientMessage::Stop
                    | ClientMessage::Move { .. }
                    | ClientMessage::Resurrect
                    | ClientMessage::Interact { .. }
                    | ClientMessage::Mount { mounted: false }
                    | ClientMessage::Chat { .. }
                    | ClientMessage::Ping { .. }
                    | ClientMessage::Social {
                        command: SocialCommand::Refresh
                            | SocialCommand::Who
                            | SocialCommand::Played
                            | SocialCommand::PartyLeave
                    }
                    | ClientMessage::Debug { .. }
            )
        {
            return;
        }
        if (p.character.spark_travel.is_some() || p.frozen)
            && !matches!(
                message,
                ClientMessage::Chat { .. }
                    | ClientMessage::Mail { .. }
                    | ClientMessage::Social { .. }
                    | ClientMessage::Trade { .. }
                    | ClientMessage::Pvp { .. }
                    | ClientMessage::Inspect { .. }
                    | ClientMessage::Enchanting { .. }
                    | ClientMessage::Achievements
                    | ClientMessage::SelectTitle { .. }
                    | ClientMessage::Roll { .. }
                    | ClientMessage::Ping { .. }
            )
        {
            return;
        }
        // Intent to fight or travel ends an emote, even if the action is on cooldown.
        // Idle input and Stop are deliberately exempt: focusing chat sends Stop.
        if matches!(
            &message,
            ClientMessage::Attack { .. }
                | ClientMessage::Skill { .. }
                | ClientMessage::Dash { .. }
                | ClientMessage::Mount { .. }
                | ClientMessage::Interact { .. }
                | ClientMessage::RaidCross { .. }
                | ClientMessage::Pvp { .. }
        ) {
            p.dance = None;
        }
        let interrupts_gathering = match &message {
            ClientMessage::Input { dx, dy } => dx.is_finite() && dy.is_finite() && (*dx != 0. || *dy != 0.),
            ClientMessage::Move { x, y } => x.is_finite() && y.is_finite(),
            ClientMessage::Attack { .. } | ClientMessage::Skill { .. } | ClientMessage::Dash { .. }
            | ClientMessage::Target { .. } | ClientMessage::Mount { .. }
            | ClientMessage::Fish { .. }
            | ClientMessage::Interact { .. } | ClientMessage::RaidCross { .. } => true,
            _ => false,
        };
        if interrupts_gathering {
            Self::interrupt_mining(p);
        }
        if interrupts_gathering || matches!(message, ClientMessage::Mine { .. } | ClientMessage::Pvp { .. }) {
            Self::interrupt_picking(p);
        }
        match message {
            ClientMessage::Alchemy { request } => self.alchemy_command(session, request),
            ClientMessage::PickFlower { id } => self.start_picking(session, id),
            ClientMessage::Mine { id } => self.start_mining(session, id),
            ClientMessage::Blacksmithing { request } => self.blacksmithing_command(session, request),
            ClientMessage::Input { dx, dy }
                if dx.is_finite() && dy.is_finite() && dx.abs() <= 1. && dy.abs() <= 1. =>
            {
                p.input = normalize(dx, dy);
                p.input_at = self.time;
                if dx != 0. || dy != 0. {
                    p.dance = None;
                    p.goal = None;
                    p.target = None;
                    p.arena_target = None;
                }
            }
            ClientMessage::RaidCross { id } => {
                if let Err(text) = self.start_raid_channel(session, &id) {
                    let _ = self.players[&session]
                        .peer
                        .try_send(json!({"type":"error","text":text}));
                }
            }
            ClientMessage::Fish { auto_aim } => self.fish_press(session, fishing::now(), auto_aim),
            ClientMessage::ShopPresence { open } => {
                p.fishing.shopping = open;
                if open && p.fishing.line.is_some() { self.fish_end(session, "Line pulled in.", false, fishing::now()); }
            }
            ClientMessage::Stop => p.stop(),
            ClientMessage::Move { x, y } if x.is_finite() && y.is_finite() => {
                p.dance = None;
                let size = self.maps[p.character.zone].size as f64;
                p.goal = Some(Point {
                    x: x.clamp(0.7, size - 0.7),
                    y: y.clamp(0.7, size - 0.7),
                });
                p.target = None;
                p.arena_target = None;
                p.input = Point::default();
            }
            ClientMessage::Target { id }
                if p.character.hp > 0.
                    && self
                        .slimes
                        .get(id)
                        .is_some_and(|s| !s.dead && s.zone == p.character.zone) =>
            {
                p.dance = None;
                p.target = Some(id);
                p.arena_target = None;
                p.goal = None;
                p.input = Point::default();
            }
            ClientMessage::Attack { fx, fy }
                if fx.is_finite() && fy.is_finite() && p.stun <= 0. =>
            {
                let face = normalize(fx, fy);
                if face.x != 0. || face.y != 0. {
                    p.face = face;
                }
                self.start_attack(session);
            }
            ClientMessage::Dash { dx, dy }
                if dx.is_finite()
                    && dy.is_finite()
                    && p.character.hp > 0.
                    && p.character.look.class == Class::Assassin
                    && p.dash_cd <= 0. =>
            {
                if p.character.resource() < 20. {
                    let _ = p.peer.try_send(
                        json!({"type":"error","text":"Not enough energy: Shadowstep costs 20."}),
                    );
                    return;
                }
                p.character.change_resource(-20.);
                p.character.mounted = false;
                let dir = normalize(dx, dy);
                p.dash_direction = if dir.x == 0. && dir.y == 0. {
                    p.face
                } else {
                    dir
                };
                p.face = p.dash_direction;
                p.dash = 0.18;
                p.dash_speed = 15.;
                p.dash_mult = 0.;
                p.dash_cd = 1.2 * p.character.cooldown_multiplier();
                p.attack = 0.;
                p.hurt = 0.;
                // Shadowstep interrupts walking, but keeps the enemy selected for autoattack.
                p.input = Point::default();
                p.goal = None;
                let id = p.character.id.clone();
                let point = p.character.point();
                self.event("shadowstep", &id, point, 0., false);
            }
            ClientMessage::Skill { id, fx, fy } if fx.is_finite() && fy.is_finite() => {
                self.use_skill(session, &id, normalize(fx, fy));
            }
            ClientMessage::UseItem { item: id, bag_slot } => {
                if bag_slot.is_some() || item(&id).is_some_and(|i| i.kind == "bag") {
                    self.equip_inventory_bag(session, &id, bag_slot);
                } else {
                    self.use_item(session, &id);
                }
            }
            ClientMessage::OpenChest { id } => {
                self.open_chest(session, id);
            }
            ClientMessage::SignRead { sign } => {
                self.sign_read(session, &sign);
            }
            ClientMessage::Achievements => {
                self.achievements(session, None);
            }
            ClientMessage::SelectTitle { achievement } => {
                self.achievements(session, Some(&achievement));
            }
            ClientMessage::RebirthPreview => {
                self.rebirth_preview(session);
            }
            ClientMessage::Rebirth { nonce } => {
                self.rebirth(session, &nonce);
            }
            ClientMessage::Mount { mounted } => {
                if !mounted {
                    p.character.mounted = false;
                    self.save();
                } else if !p.character.owns_mount(&p.character.mount) {
                    let _ = p.peer.try_send(json!({"type":"error","text":"Buy a horse from Stable-hand Greta in Skaldholm first."}));
                } else if p.character.hp <= 0.
                    || p.combat_left > 0.
                    || p.escort.is_some()
                    || self.maps[p.character.zone].players > 0
                {
                    let _ = p.peer.try_send(json!({"type":"error","text":"You can mount only while alive and out of combat in the open world."}));
                } else if !self.maps[p.character.zone].allows_mount(&p.character.mount) {
                    let text = if self.maps[p.character.zone].underwater() {
                        "Only a seahorse can be ridden underwater."
                    } else {
                        "A seahorse can be ridden only underwater."
                    };
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                } else {
                    p.character.mounted = true;
                    self.save();
                }
            }
            ClientMessage::SelectMount { mount } => match p.character.select_mount(&mount) {
                Ok(()) => {
                    if !self.maps[p.character.zone].allows_mount(&p.character.mount) {
                        p.character.mounted = false;
                    }
                    self.save();
                }
                Err(text) => {
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                }
            },
            ClientMessage::SelectMountTint { tier } => match p.character.select_mount_tint(tier) {
                Ok(()) => self.save(),
                Err(text) => {
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                }
            },
            ClientMessage::PreferCopy { copy } => {
                p.character.prefer_loose_copy(copy);
            }
            ClientMessage::Equip {
                armor,
                weapon,
                slots,
            } => {
                p.stop();
                p.attack = 0.;
                let signature_before = signature::weapon(&p.character).map(|i| i.id.as_str());
                let mut next = p.character.clone();
                let (current_armor, current_weapon) = next.gear();
                let armor = armor.unwrap_or_else(|| current_armor.into());
                let weapon = weapon.unwrap_or_else(|| current_weapon.into());
                let result = next
                    .look
                    .equip(&armor, &weapon)
                    .and_then(|()| next.equip_slots(&slots))
                    .and_then(|()| next.check_required_levels(&p.character));
                if let Err(text) = result {
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                } else if next.look != p.character.look || next.equipment != p.character.equipment {
                    let signature_changed =
                        signature_before != signature::weapon(&next).map(|i| i.id.as_str());
                    p.character = next;
                    if signature_changed {
                        self.signature.cancel_active(session);
                    }
                    self.save();
                }
            }
            ClientMessage::AllocateStat { stat } => match p.character.allocate_stat(&stat) {
                Ok(()) => self.save(),
                Err(text) => {
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                }
            },
            ClientMessage::AllocateRecommended => match p.character.allocate_recommended() {
                Ok(_) => self.save(),
                Err(text) => {
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                }
            },
            ClientMessage::QuestAbandon { id } => self.abandon_quest(session, &id),
            ClientMessage::QuestRestore { id } => self.restore_quest(session, &id),
            ClientMessage::Enchanting { request } => self.enchanting_command(session, request),
            ClientMessage::Transmogrify {
                npc,
                changes,
                hair,
                face,
            } => self.transmogrify(session, &npc, changes, hair, face),
            ClientMessage::Interact { npc, offer } => {
                self.interact(session, &npc, offer.as_deref());
            }
            ClientMessage::Resurrect => self.resurrect_command(session),
            ClientMessage::ShopOpen { npc } => self.shop(session, &npc, shop::Request::Open),
            ClientMessage::BuyStock { npc, offer, quantity } => {
                self.shop(session, &npc, shop::Request::Buy(offer, quantity))
            }
            ClientMessage::SellBatch { npc, items } => {
                self.shop(session, &npc, shop::Request::Sell(items))
            }
            ClientMessage::DiscardQuestItem {
                npc,
                item,
                quantity,
            } => self.shop(session, &npc, shop::Request::Discard(item, quantity)),
            ClientMessage::BuyBack { npc, id } => {
                self.shop(session, &npc, shop::Request::BuyBack(id))
            }
            ClientMessage::Mail { npc, request } => self.mail(session, &npc, request),
            ClientMessage::BankOpen { npc } => self.bank(session, &npc, BankRequest::Open),
            ClientMessage::BankDeposit {
                npc,
                item,
                quantity,
                copy,
            } => self.bank(
                session,
                &npc,
                BankRequest::Deposit {
                    item,
                    quantity,
                    copy,
                },
            ),
            ClientMessage::BankWithdraw {
                npc,
                item,
                quantity,
                copy,
            } => self.bank(
                session,
                &npc,
                BankRequest::Withdraw {
                    item,
                    quantity,
                    copy,
                },
            ),
            ClientMessage::BankGold {
                npc,
                deposit,
                amount,
            } => self.bank(session, &npc, BankRequest::Gold { deposit, amount }),
            ClientMessage::BankExpand { npc } => self.bank(session, &npc, BankRequest::Expand),
            ClientMessage::Chat { text } => {
                let text = text.trim();
                if self.time - p.chat_at < 1. {
                    let _=p.peer.try_send(json!({"type":"error","text":"Please wait a moment before chatting again."}));
                    return;
                }
                if text.is_empty()
                    || text.chars().count() > 240
                    || text.chars().any(char::is_control)
                {
                    return;
                }
                p.chat_at = self.time;
                if text.eq_ignore_ascii_case("/dance") {
                    if p.character.hp <= 0. {
                        return;
                    }
                    self.toggle_dance(session);
                    return;
                }
                let name = p.character.look.name.clone();
                let id = (!p.is_hidden()).then(|| p.character.id.clone());
                self.emit(json!({"type":"chat","name":name,"id":id,"text":text}));
            }
            ClientMessage::Social { command } => {
                self.social(session, command);
            }
            ClientMessage::Trade { command } => self.trade(session, command),
            ClientMessage::Pvp { command } => self.pvp_command(session, command),
            ClientMessage::Inspect { id } => self.inspect(session, &id),
            ClientMessage::Roll { id, choice } => self.roll_vote(session, id, choice),
            ClientMessage::Ping { nonce } => {
                let _ = p.peer.try_send(json!({"type":"pong","nonce":nonce}));
            }
            ClientMessage::Tutorial { command } => {
                let changed = match command {
                    TutorialCommand::Complete { id } => p.character.complete_tutorial(&id),
                    TutorialCommand::Disable => {
                        if !p.character.tutorial_disabled {
                            p.character.tutorial_disabled = true;
                            true
                        } else {
                            false
                        }
                    }
                    TutorialCommand::Reset => {
                        p.character.reset_tutorial();
                        true
                    }
                };
                if changed {
                    self.save();
                }
            }
            ClientMessage::Debug { reference, command } => {
                self.debug(session, reference, command);
            }
            _ => {}
        }
    }
    fn interact(&mut self, session: u64, npc_id: &str, offer_id: Option<&str>) {
        if let Some(p) = self.players.get(&session)
            && p.character.hp <= 0.
        {
            let is_spirit_guide = self.maps[p.character.zone]
                .npcs
                .iter()
                .find(|npc| npc.id == npc_id)
                .is_some_and(|npc| npc.art.as_deref() == Some("spirit_guide"));
            if p.is_ghost() && is_spirit_guide {
                self.interact_spirit_guide(session, npc_id, offer_id);
            } else {
                let _ = p.peer.try_send(json!({
                    "type": "error",
                    "text": "You cannot interact with anyone while dead."
                }));
            }
            return;
        }
        if offer_id == Some("spirit_resurrect") {
            if let Some(p) = self.players.get(&session) {
                let _ = p.peer.try_send(json!({
                    "type": "error",
                    "text": "Only spirits can resurrect at a Spirit Guide."
                }));
            }
            return;
        }
        if offer_id == Some("festival:dance") {
            if let Err(text) = self.start_festival_dance(session, npc_id) {
                let _ = self.players[&session]
                    .peer
                    .try_send(json!({"type":"notice","ok":false,"text":text}));
            }
            return;
        }

        if seasonal_hunt::for_landmark(npc_id)
            .is_some_and(|s| crate::seasonal::period(s.quest, &self.seasonal.active()).is_none())
        {
            if let Some(p) = self.players.get(&session) {
                let _=p.peer.try_send(json!({"type":"notice","ok":false,"text":"This seasonal landmark is not available now."}));
            }
            return;
        }
        if let Some(spec) = seasonal_hunt::for_ritual(npc_id, offer_id) {
            let result = self.summon_festival(session, spec);
            if let Some(p) = self.players.get(&session) {
                let _=p.peer.try_send(json!({"type":"notice","ok":result.is_ok(),"text":result.err().unwrap_or_else(||format!("{} answers the summons.",spec.name))}));
            }
            return;
        }
        if self.gm_island_interact(session, npc_id) {
            return;
        }
        if self.travel_master(npc_id).is_some() {
            return self.spark_interact(session, npc_id, offer_id);
        }
        if let Some(offer) = offer_id.and_then(|id| self.merc_offer(session, npc_id, id)) {
            return self.merc_interact(session, npc_id, &offer);
        }
        if offer_id == Some("summon_party") {
            self.summon_party_at_stone(session, npc_id);
            return;
        }
        if offer_id == Some("gauntlet") {
            return self.gauntlet_interact(session, npc_id);
        }
        // A stranded person joins whoever has taken their escort quest.
        let escort_note = self.try_start_escort(session, npc_id);
        let raid_support = self.raid_support(session);
        let repair_multiplier = if self.is_instance(self.players[&session].character.zone) {
            4
        } else {
            1
        };
        let trading = self.trade_index(&self.players[&session].character.id).is_some()
            || self.pvp_busy(&self.players[&session].character.id)
            || self.time < self.players[&session].cutscene_until;
        let seasons = self.seasonal.active();
        let p = self.players.get_mut(&session).unwrap();
        let map = &self.maps[p.character.zone];
        let Some(npc) = map.npcs.iter().find(|npc| npc.id == npc_id) else {
            return;
        };
        // Walking townspeople are wherever the world clock puts them.
        if p.character.hp <= 0. || p.character.point().distance(npc.position_at(self.time)) > 2.8 {
            let _ = p.peer.try_send(
                json!({"type":"error","text":"Walk closer to speak with this townsperson."}),
            );
            return;
        }
        p.stop();
        p.attack = 0.;
        // A talk objective can name someone in another zone (the city's errands), so every zone's quests are checked.
        for area in &self.maps {
            quest_progress(&mut p.character, &area.quests, "talk", npc_id);
        }
        let mut notice = escort_note.unwrap_or_default();
        let mut levels = 0;
        let mut stats_changed = false;
        let mut quest_changed = offer_id.is_none()
            && (npc.id == "gearwright" || npc.offers.iter().any(|o| o.id == "repair"))
            && p.character.materialize_gear_instances();
        let mut gear_preview = serde_json::Value::Null;
        if let Some(id) = offer_id {
            if self.time - p.service_at < 0.5
                && !id.starts_with("merge_")
                && !id.starts_with("refine_")
                && !id.starts_with("prefer_copy:")
                && !id.starts_with("repair")
            {
                // Reply so a pending client button is never left disabled.
                notice = "Please wait a moment before trying again.".into();
            } else {
                p.service_at = self.time;
                if id.starts_with("rod:")
                    || id.starts_with("cook:")
                    || id.starts_with("cook_all:")
                {
                    let result = fishing_workshop::purchase(p, npc, id, trading).and_then(
                        |(mut staged, count)| {
                            sync_progression(&mut staged, &self.maps);
                            self.store
                                .save_many([&staged].into_iter())
                                .map_err(|_| "The Fisher recipe could not be saved.")?;
                            Ok((staged, count))
                        },
                    );
                    match result {
                        Ok((staged, count)) => {
                            p.character = staged;
                            p.fishing.line = None;
                            notice = if id.starts_with("cook_all:") {
                                format!("Cooked {} servings.", count)
                            } else {
                                "Your Fisher recipe is ready.".into()
                            };
                        }
                        Err(text) => notice = text.into(),
                    }
                } else if let Some(action) = id.strip_prefix("prefer_copy:") {
                    if !npc.offers.iter().any(|o| o.id == "refine") {
                        notice = "This townsperson cannot select gear copies.".into();
                    } else if let Ok(id) = action.parse::<u64>() {
                        match p.character.prefer_gear_instance(id) {
                            Ok(()) => {
                                quest_changed = true;
                                notice = "That copy is selected for this equipment type.".into();
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else {
                        notice = "Invalid gear copy ID.".into();
                    }
                } else if id == "repair_all" || id.starts_with("repair:") {
                    if !npc.offers.iter().any(|o| o.id == "repair") {
                        notice = "This townsperson does not repair gear.".into();
                    } else if p.combat_left > 0. {
                        notice = "Leave combat before repairing gear.".into();
                    } else {
                        let only = id.strip_prefix("repair:").map(str::parse::<u64>);
                        match only {
                            Some(Err(_)) => notice = "Invalid gear copy ID.".into(),
                            _ => match p
                                .character
                                .repair_gear(only.and_then(Result::ok), repair_multiplier)
                            {
                                Ok((pieces, gold)) => {
                                    quest_changed = true;
                                    stats_changed = true;
                                    notice = if pieces == 1 {
                                        format!("Repaired one piece for {}.", money_text(gold))
                                    } else {
                                        format!("Repaired {pieces} pieces for {}.", money_text(gold))
                                    };
                                }
                                Err(text) => notice = text.into(),
                            },
                        }
                    }
                } else if let Some(action) = id.strip_prefix("merge_preview:") {
                    if !npc.offers.iter().any(|o| o.id == "merge") {
                        notice = "This townsperson does not merge gear.".into();
                    } else if let Some((a, b)) = action
                        .split_once(':')
                        .and_then(|(a, b)| Some((a.parse::<u64>().ok()?, b.parse::<u64>().ok()?)))
                    {
                        match p.character.clone().preview_merge(a, b) {
                            Ok(result) => {
                                gear_preview =
                                    json!({"kind":"merge","first":a,"second":b,"result":result});
                                notice = "Review the output, then confirm the merge.".into();
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else {
                        notice = "Invalid gear copy IDs.".into();
                    }
                } else if let Some(action) = id.strip_prefix("merge_confirm:") {
                    if !npc.offers.iter().any(|o| o.id == "merge") {
                        notice = "This townsperson does not merge gear.".into();
                    } else if let Some((a, b)) = action
                        .split_once(':')
                        .and_then(|(a, b)| Some((a.parse::<u64>().ok()?, b.parse::<u64>().ok()?)))
                    {
                        match p.character.merge_gear(a, b) {
                            Ok(result) => {
                                quest_changed = true;
                                notice = format!(
                                    "Merged into a {} {}.",
                                    result.rarity,
                                    item(&result.item).map_or("piece", |i| i.name.as_str())
                                );
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else {
                        notice = "Invalid gear copy IDs.".into();
                    }
                } else if let Some(action) = id.strip_prefix("refine_preview:") {
                    if !npc.offers.iter().any(|o| o.id == "refine") {
                        notice = "This townsperson does not refine gear.".into();
                    } else if let Ok(id) = action.parse::<u64>() {
                        match p.character.clone().preview_refine(id) {
                            Ok((result, gold, crystals)) => {
                                gear_preview = json!({"kind":"refine","id":id,"result":result,"gold":gold,"crystals":crystals,"material":result.crystal()});
                                notice =
                                    "Review the cost and rank, then confirm refinement.".into();
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else {
                        notice = "Invalid gear copy ID.".into();
                    }
                } else if let Some(action) = id.strip_prefix("refine_confirm:") {
                    if !npc.offers.iter().any(|o| o.id == "refine") {
                        notice = "This townsperson does not refine gear.".into();
                    } else if let Ok(id) = action.parse::<u64>() {
                        match p.character.refine_gear(id) {
                            Ok((result, gold, crystals)) => {
                                quest_changed = true;
                                notice = format!(
                                    "Refined {} to rank {} for {} and {} crystals.",
                                    item(&result.item).map_or("piece", |i| i.name.as_str()),
                                    result.rank,
                                    money_text(gold),
                                    crystals
                                );
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else {
                        notice = "Invalid gear copy ID.".into();
                    }
                } else if let Some(action) = id.strip_prefix("quest:") {
                    if let Some((action, id)) = action.split_once(':')
                        && let (quest_id, choice) =
                            id.split_once(':').map_or((id, None), |(q, c)| (q, Some(c)))
                        && let Some(quest) = self.maps.iter().flat_map(|m| &m.quests).find(|q| {
                            q.id == quest_id
                                && (q.npc == npc_id
                                    || crate::seasonal::giver(&q.id, npc_id)
                                    || (action == "claim"
                                        && q.gauntlet_level().is_some()
                                        && npc.offers.iter().any(|o| o.id == "gauntlet")))
                        })
                    {
                        // One arena trial per level, whichever giver offers it.
                        let taken_elsewhere = action == "accept"
                            && quest.gauntlet_level().is_some_and(|level| {
                                self.maps.iter().flat_map(|m| &m.quests).any(|q| {
                                    q.id != quest.id
                                        && q.gauntlet_level() == Some(level)
                                        && p.character.quests.iter().any(|g| g.id == q.id)
                                })
                            });
                        let event = crate::seasonal::quest_event(&quest.id);
                        let year = crate::seasonal::period(&quest.id, &seasons);
                        crate::seasonal::sync_character(&mut p.character, &seasons);
                        if event.is_some() && year.is_none() {
                            notice =
                                "This seasonal quest is only available during its festival.".into();
                        } else if event.is_some()
                            && action == "accept"
                            && p.character.seasonal_claims.get(&quest.id).copied() == year
                        {
                            notice = if crate::seasonal::daily(&quest.id) {
                                "You have already completed this festival quest today.".into()
                            } else {
                                "You have already completed this quest for this year's festival."
                                    .into()
                            };
                        } else if taken_elsewhere {
                            notice =
                                "You have already taken the arena trial for this level.".into();
                        } else {
                            (notice, levels, quest_changed) =
                                quest_action_with_choice(&mut p.character, quest, action, choice);
                            if notice == QUEST_LOG_FULL {
                                let _ = p.peer.try_send(json!({"type":"error","text":notice}));
                            }
                            if action == "claim" && quest_changed {
                                for (name, count) in quest_drops::discard_excess_quest_items(&mut p.character, quest, &self.maps) {
                                    let _ = p.peer.try_send(json!({"type":"system","text":format!("Discarded {count} × {name}.")}));
                                }
                            }
                            if quest_changed && let Some(year) = year {
                                if action == "accept" {
                                    p.character.seasonal_started.insert(quest.id.clone(), year);
                                }
                                if action == "claim" {
                                    p.character.seasonal_claims.insert(quest.id.clone(), year);
                                }
                            }
                        }
                    }
                } else if let Some(sale) = id.strip_prefix("sell:") {
                    if !npc.buys {
                        notice = "This townsperson does not buy items.".into();
                    } else {
                        match shop::legacy_sell(
                            &mut p.character,
                            &mut p.shop,
                            npc_id,
                            sale,
                            &self.maps,
                        ) {
                            Ok(value) => {
                                quest_changed = true;
                                notice = format!("Items sold for {}.", money_text(value));
                            }
                            Err(text) => notice = text.into(),
                        }
                    }
                } else {
                    let Some(offer) = npc.offers.iter().find(|offer| offer.id == id) else {
                        return;
                    };
                    if offer.id == "learn_enchanting" {
                        if trading || p.combat_left > 0. {
                            notice = "You can use Enchanting while alive and out of combat or travel.".into();
                        } else {
                            let mut trained = p.character.clone();
                            notice = match trained.learn_enchanting() {
                                Err(text) => text,
                                Ok(()) if self.store.save_many([&trained].into_iter()).is_err() => {
                                    "The enchanting change could not be saved."
                                }
                                Ok(()) => {
                                    p.character = trained;
                                    "You learned Enchanting."
                                }
                            }.into();
                        }
                    } else if offer.id == "bank" {
                        notice = "Open the bank window to use the strongroom.".into();
                    } else if offer.id == "stat_reset" {
                        if p.combat_left > 0. {
                            notice = "Leave combat before resetting stats.".into();
                        } else {
                            match p.character.reset_trained_stats() {
                                Ok(refunded) => {
                                    quest_changed = true;
                                    stats_changed = true;
                                    notice = format!(
                                        "Stats reset: {refunded} points refunded. Your next reset costs {}.",
                                        money_text(p.character.stat_reset_price())
                                    );
                                }
                                Err(text) => notice = text,
                            }
                        }
                    } else if offer.heal > 0. && p.character.hp >= p.character.max_hp() {
                        notice =
                    "You are already at full health. Save it for after your next adventure!".into();
                    } else if let Some(def) = offer.mount.as_deref().and_then(mount_def) {
                        let c = &mut p.character;
                        let price = c.npc_price(offer.cost);
                        let needed = offer
                            .needs
                            .as_deref()
                            .map(|id| (id, item(id).map_or("item", |i| i.name.as_str())));
                        if c.level < def.level {
                            notice = format!("The {} needs level {}.", def.name, def.level);
                        } else if c.owns_mount(def.id) {
                            notice = format!(
                                "You already own the {}. Press ‹mount› to mount.",
                                def.name
                            );
                        } else if needed.is_some_and(|(id, _)| c.quantity(id) == 0) {
                            notice = format!("You need a {} for this.", needed.unwrap().1);
                        } else if c.gold < price {
                            notice = format!("You need {} for the {}.", money_text(price), def.name);
                        } else {
                            c.gold -= price;
                            if let Some((id, _)) = needed {
                                c.consume_item(id, 1);
                            }
                            c.grant_mount(def.id);
                            quest_changed = true;
                            notice = format!(
                                "The {} is yours. Press ‹mount› to mount or dismount outdoors.",
                                def.name
                            );
                        }
                    } else if offer.mount.is_some() {
                        notice = "That mount is not for sale.".into();
                    } else if let Some(bag) = &offer.bag {
                        match p.character.purchase_bag(bag) {
                            Ok(capacity) => {
                                notice = format!("Bag fitted! You now have {capacity} bag slots.");
                                quest_changed = true;
                            }
                            Err(text) => notice = text.into(),
                        }
                    } else if offer.item.is_some() {
                        match shop::purchase_items(&mut p.character, offer, 1) {
                            Ok(i) => {
                                notice = format!("Bought {}.", i.name);
                                quest_changed = true;
                            }
                            Err(text) => notice = text,
                        }
                    } else if p.character.gold < offer.cost {
                        notice = format!("You need {} for this service.", money_text(offer.cost));
                    } else {
                        quest_changed = true;
                        p.character.gold -= offer.cost;
                        if offer.heal > 0. {
                            p.character.hp =
                                (p.character.hp + offer.heal).min(p.character.max_hp());
                            notice = "Feeling better? Safe travels!".into();
                        }
                        if offer.gear {
                            let (armor, weapon) = match p.character.look.class {
                                Class::Warrior => ("crimson", "sword"),
                                Class::Mage => ("apprentice", "ash"),
                                Class::Assassin => ("shadow", "daggers"),
                                Class::Priest => ("pilgrim", "mace"),
                                Class::Hunter => ("scout", "shortbow"),
                            };
                            let mut fitted = p.character.clone();
                            for (kind, variant) in [("armor", armor), ("weapon", weapon)] {
                                let i = equipment(p.character.look.class, kind, variant).unwrap();
                                if fitted.quantity(&i.id) == 0 {
                                    fitted.add_item(&i.id, 1);
                                }
                            }
                            match fitted.equip_owned(armor, weapon) {
                                Ok(()) => {
                                    p.character = fitted;
                                    notice = "Starter gear fitted! Hunt enemies for rare upgrades."
                                        .into();
                                }
                                Err(text) => notice = text.into(),
                            }
                        }
                    }
                }
            }
        }
        if quest_changed {
            sync_progression(&mut p.character, &self.maps);
        }
        let mut dialogue = json!({"type":"dialogue","npc":npc,"notice":notice,"gold":p.character.gold,"level":p.character.level,"mercPrice":mercs::merc_price(p.character.level),"statPoints":p.character.stat_points(),"trainedPoints":p.character.trained_points(),"statResetPrice":p.character.stat_reset_price(),"statResets":p.character.stat_resets,"attributes":p.character.attributes,"statPlayer":if stats_changed { Some(raid_support.snapshot(p)) } else { None },"quests":p.character.quests,"abandonedQuests":p.character.abandoned_quests,"inventory":p.character.inventory,"equipment":p.character.equipment,"gearInstances":p.character.gear_instances,"repairQuote":p.character.repair_quote(repair_multiplier),"repairMultiplier":repair_multiplier,"gearPreview":gear_preview,"bags":p.character.bags,"bagCapacity":p.character.bag_capacity(),"look":p.character.look});
        dialogue["transmogs"] = json!(p.character.wardrobe.slots);
        if p.character.look.race == Race::Gnome {
            dialogue["stockPrices"] = json!(shop::stock_prices(&p.character, npc));
        }
        if npc.offers.iter().any(|o| o.id == "transmogrify") {
            dialogue["wardrobe"] = json!(p.character.wardrobe.unlocked);
            dialogue["transmogPrice"] = json!(p.character.transmog_price());
            dialogue["gm"] = json!(p.character.gm);
        }
        if npc.offers.iter().any(|offer| offer.id == "learn_enchanting") {
            dialogue["enchantingSkill"] = json!(p.character.enchanting.proficiency.skill);
        }
        if let Some(workshop) = alchemy::workshop_view(npc, &p.character) {
            dialogue["alchemy"] = workshop;
        }
        if let Some(workshop) = blacksmithing::workshop_view(npc, &p.character) {
            dialogue["blacksmithing"] = workshop;
        }
        dialogue["fisherQuote"] = fishing_workshop::quotes(npc, &p.character);
        let _ = p.peer.try_send(dialogue);
        let actor = p.character.id.clone();
        let point = p.character.point();
        if levels > 0 {
            self.level_up_event(&actor, point, levels);
        }
        if quest_changed {
            self.save();
        }
    }
    fn start_attack(&mut self, session: u64) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        if p.character.hp <= 0. || p.cooldown > 0. || p.dash > 0. {
            return;
        }
        if p.character.look.class.ranged()
            && p.target
                .and_then(|id| self.slimes.get(id))
                .is_some_and(|target| {
                    !target.dead
                        && target.zone == p.character.zone
                        && !self.maps[target.zone].sight_clear(
                            p.character.point(),
                            target.point(),
                            0.05,
                        )
                })
        {
            let _ = p
                .peer
                .try_send(json!({"type":"error","text":"A wall blocks your shot."}));
            return;
        }
        let bonus = if self.enchant_pve(session) {
            p.enchant_attack_speed(self.time)
        } else {
            0.
        };
        let p = self.players.get_mut(&session).unwrap();
        p.combat_left = 5.;
        p.character.mounted = false;
        p.attack = 0.0001;
        p.hit = false;
        p.cooldown = p.character.attack_cooldown() / (1. + p.buff(BuffKind::Haste) + bonus);
        if p.merc_doom.is_some() {
            // A fighter whose hirer has fallen has lost its rhythm.
            p.cooldown *= 2.2;
        }
        let kind = if p.character.look.class.ranged() {
            "cast"
        } else {
            "swing"
        };
        let id = p.character.id.clone();
        let point = p.character.point();
        self.event(kind, &id, point, 0., false);
    }
    pub fn step(&mut self) {
        let mut by_zone = vec![Vec::new(); self.maps.len()];
        for (i, s) in self.slimes.iter().enumerate() {
            if let Some(list) = by_zone.get_mut(s.zone) {
                list.push(i);
            }
        }
        self.step_zone_slimes = Some(by_zone);
        self.step_inner();
        self.step_zone_slimes = None;
    }
    fn step_inner(&mut self) {
        self.time += TICK;
        self.tick += 1;
        self.update_seasonal();
        self.update_festival_hunt();
        self.hide_gms_after_zone_change();
        self.update_king_spawn();
        self.update_instances();
        self.update_pack_fights();
        self.update_raid_wipes();
        self.update_ambient();
        self.update_guards();
        self.update_mercenaries();
        self.update_gauntlets();
        self.update_escorts();
        self.update_holds();
        self.update_chimes();
        self.update_lead_shoes();
        self.update_chests();
        self.update_set_effects();
        self.update_signatures();
        let sessions: Vec<_> = self.players.keys().copied().collect();
        for session in sessions {
            if let Some(p) = self.players.get(&session).filter(|p| p.is_human()) {
                let zone = p.character.zone;
                self.ensure_fishing_spots(zone);
                self.ensure_veins(zone);
                self.ensure_flowers(zone);
            }
            self.refresh_alchemy(session);
            self.update_food(session);
            self.update_player(session);
            if self.players.get(&session).is_some_and(|p| p.fishing.line.is_some()) {
                self.fish_update(session, fishing::now());
            }
        }
        self.update_spark_discovery();
        // Players pass through actors; enemies yield before their own movement.
        self.separate_enemies();
        self.pursuit.retain(&self.players);
        let populated = self.populated_zones();
        for i in 0..self.slimes.len() {
            let zone = self.slimes[i].zone;
            if self.zone_idle(zone) {
                continue;
            }
            if !populated[zone] && self.slimes[i].is_dormant() {
                // Nobody is there to see it: skip the work, but draw the two numbers `update_slime` would have drawn,
                // so seeded runs keep the exact sequence they always had.
                let _ = self.random();
                let _ = self.random();
                continue;
            }
            self.update_slime(i);
        }
        self.update_boss_mechanics();
        self.update_bolts();
        self.update_enemy_bolts();
        let miners: Vec<_> = self.players.iter().filter(|(_, p)| p.mining.is_some()).map(|(session, _)| *session).collect();
        for session in miners {
            self.update_mining(session);
        }
        let pickers: Vec<_> = self.players.iter()
            .filter_map(|(session, p)| p.picking.map(|_| *session)).collect();
        for session in pickers {
            self.update_picking(session);
        }
        self.update_raid_key();
        self.update_empty_seat();
        self.update_festival_dances();
        self.update_dances();
        self.update_damage_meter();
        self.audit_progress();
        if self.tick.is_multiple_of(20) {
            self.update_achievements();
        }
        self.update_drops();
        self.update_rolls();
        let stale: Vec<_> = self
            .players
            .iter()
            .filter(|(_, p)| {
                p.merc.is_none()
                    && p.ambient.is_none()
                    && p.guard.is_none()
                    && (p.peer.is_closed() || p.peer.capacity() == 0)
            })
            .map(|(id, _)| *id)
            .collect();
        for session in stale {
            self.leave(session);
        }
        if self.tick.is_multiple_of(10) {
            self.update_social();
            self.update_trades();
            self.update_pvp();
        }
        if self.tick.is_multiple_of(100) {
            self.save();
        }
    }
    fn nearest_graveyard(&self, zone: usize, death: Point, pack_death: bool) -> Point {
        let map = &self.maps[zone];
        let mut point = if self.is_instance(zone) {
            self.instances
                .iter()
                .find(|i| i.zone == zone)
                .and_then(|i| i.rally)
                .filter(|_| !pack_death)
                .unwrap_or(map.spawn)
        } else {
            let center = |c: &City| Point {
                x: (c.x0 + c.x1) * 0.5,
                y: (c.y0 + c.y1) * 0.5,
            };
            std::iter::once(map.spawn)
                .chain(
                    map.camps
                        .iter()
                        .filter(|_| map.name != "Nacrehold")
                        .map(center),
                )
                .min_by(|a, b| a.distance(death).total_cmp(&b.distance(death)))
                .unwrap_or(map.spawn)
        };
        map.collide(&mut point, PLAYER_RADIUS);
        point
    }
    fn interact_spirit_guide(&mut self, session: u64, npc_id: &str, offer_id: Option<&str>) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        let Some(npc) = self.maps[p.character.zone]
            .npcs
            .iter()
            .find(|npc| npc.id == npc_id && npc.art.as_deref() == Some("spirit_guide"))
            .cloned()
        else {
            return;
        };
        if p.character.point().distance(npc.position_at(self.time)) > 2.8 {
            let _ = p.peer.try_send(json!({
                "type": "error",
                "text": "Walk closer to speak with the Spirit Guide."
            }));
            return;
        }
        if let Some(p) = self.players.get_mut(&session) {
            p.stop();
            p.attack = 0.;
        }
        if offer_id == Some("spirit_resurrect") {
            self.resurrect_at_spirit_guide(session);
            return;
        }
        let p = &self.players[&session];
        let _ = p.peer.try_send(json!({
            "type": "dialogue",
            "npc": npc,
            "notice": "",
            "gold": p.character.gold,
            "level": p.character.level,
            "quests": p.character.quests,
            "abandonedQuests": p.character.abandoned_quests,
            "inventory": p.character.inventory,
            "equipment": p.character.equipment,
            "gearInstances": p.character.gear_instances,
            "bags": p.character.bags,
            "bagCapacity": p.character.bag_capacity(),
            "look": p.character.look
        }));
    }
    fn resurrect_command(&mut self, session: u64) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        if !p.is_ghost() {
            return;
        }
        let in_range = p.character.corpse.as_ref().is_some_and(|corpse| {
            corpse.zone == p.character.zone
                && p.character.point().distance(Point {
                    x: corpse.x,
                    y: corpse.y,
                }) <= CORPSE_RESURRECT_RANGE
        });
        if !in_range {
            let _ = p.peer.try_send(json!({
                "type": "error",
                "text": "Move within 15 tiles of your corpse to resurrect."
            }));
            return;
        }
        self.resurrect_at_corpse(session);
    }
    fn resurrect_at_corpse(&mut self, session: u64) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        let mut point = p.character.point();
        self.maps[p.character.zone].collide(&mut point, PLAYER_RADIUS);
        let p = self.players.get_mut(&session).unwrap();
        p.character.x = point.x;
        p.character.y = point.y;
        p.character.hp = (p.character.max_hp() * 0.5).round().max(1.);
        p.character.reset_resource();
        p.character.corpse = None;
        p.character.ghost = false;
        p.character.mounted = false;
        p.combat_left = 0.;
        p.dead_time = 0.;
        p.fallen = false;
        p.pack_death = false;
        p.attack = 0.;
        p.cooldown = 0.;
        p.last_hurt = self.time;
        p.stop();
        let id = p.character.id.clone();
        let _ = p.peer.try_send(json!({
            "type": "notice",
            "ok": true,
            "text": "You resurrected at your corpse with half health."
        }));
        self.event("respawn", &id, point, 0., false);
        self.save();
    }
    fn resurrect_at_spirit_guide(&mut self, session: u64) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        if !p.is_ghost() {
            return;
        }
        let mut point = p.character.point();
        self.maps[p.character.zone].collide(&mut point, PLAYER_RADIUS);
        let p = self.players.get_mut(&session).unwrap();
        let wear = if p.merc.is_some() || p.ambient.is_some() || p.guard.is_some() {
            DeathWear::default()
        } else {
            p.character
                .wear_worn_gear_by(crate::items::SPIRIT_GUIDE_WEAR)
        };
        p.character.x = point.x;
        p.character.y = point.y;
        p.character.resurrection_sickness = crate::model::RESURRECTION_SICKNESS_DURATION;
        p.character.hp = p.character.max_hp();
        p.character.reset_resource();
        p.character.corpse = None;
        p.character.ghost = false;
        p.character.mounted = false;
        p.combat_left = 0.;
        p.dead_time = 0.;
        p.fallen = false;
        p.pack_death = false;
        p.attack = 0.;
        p.cooldown = 0.;
        p.last_hurt = self.time;
        p.stop();
        let id = p.character.id.clone();
        let text = if wear.broken > 0 {
            format!(
                "You resurrected at the Spirit Guide with Resurrection Sickness (stats at 25% for 10 minutes). {} worn piece(s) broke.",
                wear.broken
            )
        } else {
            "You resurrected at the Spirit Guide, losing 50% gear durability and gaining Resurrection Sickness (stats at 25% for 10 minutes).".to_owned()
        };
        let _ = p.peer.try_send(json!({
            "type": "notice",
            "ok": true,
            "text": text
        }));
        self.event("respawn", &id, point, 0., false);
        self.save();
    }
    fn update_player(&mut self, session: u64) {
        let p = self.players.get_mut(&session).unwrap();
        if p.character.gm && self.maps[p.character.zone].gm_only && p.character.hp <= 0. {
            let spawn = self.maps[p.character.zone].spawn;
            p.character.hp = p.character.max_hp();
            p.character.reset_resource();
            p.character.x = spawn.x;
            p.character.y = spawn.y;
            p.character.ghost = false;
            p.character.corpse = None;
            p.dead_time = 0.;
            p.fallen = false;
            p.stop();
            p.target = None;
        }
        self.update_resource(session);
        self.update_enchanting(session);
        self.expire_mend_proc(session);
        let carry_speed = self.forge_carry_speed(session);
        let arena_opponent = self.players[&session].arena_target.and_then(|target| {
            self.arena_opponent(session, target).map(|point| (target, point))
        });
        let p = self.players.get_mut(&session).unwrap();
        if arena_opponent.is_none() {
            p.arena_target = None;
        }
        // Also covers old mounted saves and administrative zone changes, before movement.
        if p.character.mounted && !self.maps[p.character.zone].allows_mount(&p.character.mount) {
            p.character.mounted = false;
        }
        if p.merc.is_none() && p.ambient.is_none() && p.guard.is_none() {
            p.character.played_secs += TICK;
        }
        p.cooldown = (p.cooldown - TICK).max(0.);
        p.hurt = (p.hurt - TICK).max(0.);
        for timer in [
            &mut p.stun,
            &mut p.daze,
            &mut p.root,
            &mut p.wound_left,
            &mut p.pvp_fight,
            &mut p.absorb_left,
            &mut p.forge_ward_left,
            &mut p.mend_free_left,
        ] {
            *timer = if *timer - TICK < 1e-9 {
                0.
            } else {
                *timer - TICK
            };
        }
        if p.forge_ward_left <= 0. {
            p.forge_ward = 0.;
        }
        p.dash_cd = (p.dash_cd - TICK).max(0.);
        p.skill_cd.retain(|_, left| {
            *left -= TICK;
            *left > 0.
        });
        p.set_cd.retain(|_, left| {
            *left -= TICK;
            *left > 0.
        });
        p.set_shield_left = (p.set_shield_left - TICK).max(0.);
        if p.set_shield_left <= 0. {
            p.set_shield = 0.;
        }
        p.set_ranged_left = (p.set_ranged_left - TICK).max(0.);
        p.set_stillness_left = (p.set_stillness_left - TICK).max(0.);
        if let Some((_, left)) = &mut p.set_amber {
            *left -= TICK;
            if *left <= 0. {
                p.set_amber = None;
            }
        }
        p.buffs.retain_mut(|b| {
            b.left -= TICK;
            b.left > 0.
        });
        if p.character.resurrection_sickness > 0. {
            p.character.resurrection_sickness =
                if p.character.resurrection_sickness - TICK < 1e-9 {
                    0.
                } else {
                    p.character.resurrection_sickness - TICK
                };
            p.character.hp = p.character.hp.min(p.character.max_hp());
        }
        if p.character.spark_travel.is_some() {
            self.update_spark(session);
            return;
        }
        if p.frozen {
            // Frozen in amber by a boss mechanic: stands where it is until the cocoon breaks.
            p.stop();
            p.attack = 0.;
            return;
        }
        if p.character.hp <= 0. {
            if p.character.ghost && p.ambient.is_none() && p.merc.is_none() && p.guard.is_none() {
                p.character.mounted = false;
                p.target = None;
                p.attack = 0.;
                p.cooldown = 0.;
                p.dash = 0.;
                if self.time - p.input_at > 0.3 {
                    p.input = Point::default();
                }
                let mut dir = Point::default();
                let mut travel = 0.;
                if p.input.x != 0. || p.input.y != 0. {
                    dir = p.input;
                    travel = f64::INFINITY;
                } else if let Some(goal) = p.goal {
                    travel = p.character.point().distance(goal);
                    if travel < 0.12 {
                        p.goal = None;
                        travel = 0.;
                    } else {
                        dir = p.character.point().direction(goal);
                    }
                }
                let distance = (p.character.look.class.speed() * TICK).min(travel);
                p.moving = false;
                if distance > 0. && (dir.x != 0. || dir.y != 0.) {
                    let mut point = p.character.point();
                    self.maps[p.character.zone].walk(&mut point, dir, distance, PLAYER_RADIUS);
                    p.moving = point.distance(p.character.point()) > 1e-8;
                    p.character.x = point.x;
                    p.character.y = point.y;
                    p.walk += TICK * 11.;
                    p.face = dir;
                }
                self.use_portal(session);
                return;
            }
            p.moving = false;
            p.dead_time += TICK;
            p.stop();
            // Whoever fell while a final boss fight ran in this zone lies there until it ends: the boss dies, or the
            // party is beaten and the boss walks home. Then the usual three seconds start for everyone together, so
            // the first to wake cannot pull the boss back onto the rest. The cap keeps a fight that never ends from
            // stranding anyone.
            if p.fallen
                && (!self.boss.fight_in(p.character.zone)
                    || p.dead_time
                        >= if self.maps[p.character.zone].raid {
                            RAID_FALLEN_HOLD_MAX
                        } else {
                            FALLEN_HOLD_MAX
                        })
            {
                p.fallen = false;
                p.dead_time = 0.;
            }
            let respawn_delay = if p.guard.is_some() {
                guards::GUARD_RESPAWN_DELAY
            } else {
                3.2
            };
            if p.dead_time >= respawn_delay && !p.fallen {
                let zone = p.character.zone;
                let is_human = p.is_human();
                if !is_human || self.instances.iter().any(|instance| instance.zone == zone) {
                    let map = &self.maps[p.character.zone];
                    let rally = self
                        .instances
                        .iter()
                        .find(|i| i.zone == p.character.zone)
                        .and_then(|i| i.rally)
                        .filter(|_| !p.pack_death)
                        .unwrap_or(map.spawn);
                    let mut point = if let Some(guard) = p.guard.as_ref() {
                        guard.post
                    } else {
                        p.ambient.as_ref().map_or(rally, ambient::Ambient::hub)
                    };
                    map.collide(&mut point, PLAYER_RADIUS);
                    p.character.x = point.x;
                    p.character.y = point.y;
                    p.character.hp = p.character.max_hp();
                    p.character.reset_resource();
                    p.character.corpse = None;
                    p.character.ghost = false;
                    p.combat_left = 0.;
                    p.dead_time = 0.;
                    p.fallen = false;
                    p.pack_death = false;
                    p.attack = 0.;
                    p.cooldown = 0.;
                    if let Some(brain) = p.ambient.as_mut() {
                        brain.on_respawn(self.time, point);
                    }
                    let id = p.character.id.clone();
                    self.event("respawn", &id, point, 0., false);
                    if is_human {
                        self.save();
                    }
                } else {
                    let death_point = p
                        .character
                        .corpse
                        .as_ref()
                        .filter(|c| c.zone == zone)
                        .map_or_else(|| p.character.point(), |c| Point { x: c.x, y: c.y });
                    if p.character.corpse.is_none() {
                        p.character.corpse = Some(Corpse {
                            zone,
                            x: death_point.x,
                            y: death_point.y,
                            fx: p.face.x,
                            fy: p.face.y,
                        });
                    }
                    let pack_death = p.pack_death;
                    let graveyard = self.nearest_graveyard(zone, death_point, pack_death);
                    let p = self.players.get_mut(&session).unwrap();
                    p.character.x = graveyard.x;
                    p.character.y = graveyard.y;
                    p.character.ghost = true;
                    p.character.mounted = false;
                    p.combat_left = 0.;
                    p.dead_time = 0.;
                    p.fallen = false;
                    p.attack = 0.;
                    p.cooldown = 0.;
                    p.stop();
                    let id = p.character.id.clone();
                    let _ = p.peer.try_send(json!({
                        "type": "notice",
                        "ok": true,
                        "text": "You are a ghost. Return to your body or speak with a Spirit Guide to resurrect."
                    }));
                    self.event("ghost", &id, graveyard, 0., false);
                    self.save();
                }
            }
            return;
        }
        if self.time - p.last_hurt > 5. {
            p.character.hp = (p.character.hp + 3. * TICK).min(p.character.max_hp());
        }
        let public = self
            .instances
            .iter()
            .find(|i| i.zone == p.character.zone)
            .map_or(p.character.zone, |i| i.template);
        if p.ambient.is_none() && p.guard.is_none() {
            p.character
                .explore_in(public, self.maps[p.character.zone].size);
            // A hero still on the landing dock gets nothing yet: the landing quest arrives first, as they step ashore.
            let arrived = if p.character.landing {
                vec![]
            } else {
                sync_progression(&mut p.character, &self.maps)
            };
            for title in arrived {
                let _ = p.peer.try_send(json!({"type":"system","text":format!(
                    "A new quest has found you: {title}. Follow it in your journal (‹quests›)."
                )}));
            }
            if let Some((npc, text)) = landing::greeting(p, &self.maps) {
                let _ = p
                    .peer
                    .try_send(json!({"type":"npc_say","npc":npc,"text":text}));
            }
            // The dock's quest is the one announcement; the rest arrive like any automatic quest.
            for (i, title) in landing::step_off(&mut p.character, &self.maps)
                .into_iter()
                .enumerate()
            {
                let text = format!(
                    "A new quest has found you: {title}. Follow it in your journal (‹quests›)."
                );
                let kind = if i == 0 { "announce" } else { "system" };
                let _ = p
                    .peer
                    .try_send(json!({"type":kind,"kind":"quest","text":text}));
            }
            for place in sync_visits(&mut p.character, &self.maps) {
                let _ = p.peer.try_send(
                    json!({"type":"notice","ok":true,"text":format!("You have reached {place}.")}),
                );
            }
        }
        // Hand-in quests follow the bag, so the journal counts what the player carries right now.
        for i in 0..p.character.quests.len() {
            if p.character.quests[i].claimed {
                continue;
            }
            let id = &p.character.quests[i].id;
            let quest = self
                .maps
                .iter()
                .flat_map(|m| m.quests.iter())
                .find(|q| &q.id == id && q.has_bring());
            if let Some(quest) = quest {
                quest.sync_bring(&mut p.character);
            }
        }
        if p.stun > 0. {
            p.stop_for_stun();
            return;
        }
        let mut strike = false;
        if p.attack > 0. {
            p.attack += TICK;
            if !p.hit && p.attack >= p.character.look.class.impact() {
                p.hit = true;
                strike = true;
            }
            if p.attack >= p.character.look.class.duration() {
                p.attack = 0.;
            }
        }
        let mut dir = Point::default();
        let mut travel = 0.;
        let mut auto_attack = false;
        let mut arena_attack = None;
        // A fighting escort finds its way round walls to its enemy like a hired fighter.
        let hired = (p.merc.is_some()
            && p.escort.as_ref().is_none_or(|e| e.fighting())
            && !p.gauntlet)
            || p.guard.is_some();
        let mut navigate = hired;
        let mut navigation_goal = None;
        if self.time - p.input_at > 0.3 {
            p.input = Point::default();
        }
        if p.input.x != 0. || p.input.y != 0. {
            dir = p.input;
            travel = f64::INFINITY;
        } else if let Some(id) = p.target {
            if let Some(s) = self
                .slimes
                .get(id)
                .filter(|s| !s.dead && s.zone == p.character.zone)
            {
                let here = p.character.point();
                let distance = here.distance(s.point()) - s.hit_radius();
                let facing = here.direction(s.point());
                let class = p.character.look.class;
                let in_reach = distance <= class.reach();
                // A Wyrdweaver can stand beside a tree or a ridge during a volley.
                let find_clear_approach = hired || s.kind == "weaver";
                let clear = in_reach
                    && (!(find_clear_approach || class.ranged())
                        || self.maps[p.character.zone].sight_clear(here, s.point(), 0.05));
                if in_reach && (!find_clear_approach || clear) {
                    p.face = facing;
                    auto_attack = clear;
                } else {
                    dir = facing;
                    // Stop just inside reach: at the exact floating-point boundary a fighter can keep
                    // requesting a sub-pixel step forever without ever starting its attack.
                    travel = (distance - class.reach() + 0.05).max(0.);
                    navigate = find_clear_approach;
                    navigation_goal = Some(s.point());
                }
            } else {
                p.target = None;
            }
        } else if let Some((opponent, point)) = arena_opponent {
            let here = p.character.point();
            let class = p.character.look.class;
            let reach = pvp::attack_range(class);
            let distance = here.distance(point);
            if distance > reach {
                dir = here.direction(point);
                travel = distance - reach + 0.05;
            } else if p.cooldown <= 0. && p.dash <= 0.
                && (!class.ranged() || self.maps[p.character.zone].sight_clear(here, point, 0.05))
            {
                arena_attack = Some(opponent);
            }
        } else if let Some(goal) = p.goal {
            travel = p.character.point().distance(goal);
            if travel < 0.12 {
                p.goal = None;
                travel = 0.;
            } else {
                dir = p.character.point().direction(goal);
                navigation_goal = Some(goal);
            }
        }
        if navigate
            && p.root <= 0.
            && p.dash <= 0.
            && let Some(goal) = navigation_goal.filter(|goal| {
                !self.maps[p.character.zone].line_clear(p.character.point(), *goal, PLAYER_RADIUS)
            })
        {
            let waypoint = p.merc_navigation.waypoint(
                &mut self.pursuit,
                &self.maps[p.character.zone],
                p.character.zone,
                p.character.point(),
                goal,
                self.time,
            );
            travel = waypoint.map_or(0., |point| p.character.point().distance(point));
            dir = waypoint.map_or(Point::default(), |point| {
                p.character.point().direction(point)
            });
        }
        let mut distance = (p.escort.as_ref().and_then(|e| e.speed()).unwrap_or(
            p.character.look.class.speed()
                * if p.character.mounted {
                    p.character.mount_speed()
                } else {
                    1.
                },
        ) * (1. + p.buff(BuffKind::Haste) + p.enchant_move_speed(self.time))
            * (1. + p.alchemy_modifier(crate::alchemy::Stat::Speed))
            * if p.daze > 0. { 0.5 } else { 1. }
            * TICK
            * if p.attack > 0. { 0.25 } else { 1. })
        .min(travel);
        let mut dash_sweep = false;
        if p.root > 0. {
            distance = 0.;
        }
        if p.dash > 0. {
            dir = p.dash_direction;
            distance = p.dash_speed * p.dash.min(TICK);
            p.dash = (p.dash - TICK).max(0.);
            dash_sweep = p.dash_mult > 0.;
        }
        distance *= carry_speed;
        p.moving = false;
        if distance > 0. && (dir.x != 0. || dir.y != 0.) {
            let mut point = p.character.point();
            self.maps[p.character.zone].walk(&mut point, dir, distance, PLAYER_RADIUS);
            p.moving = point.distance(p.character.point()) > 1e-8;
            p.character.x = point.x;
            p.character.y = point.y;
            p.walk += TICK * 11.;
            if p.attack <= 0. {
                p.face = dir;
            }
        }
        if hired {
            p.merc_navigation.observe(
                p.character.point(),
                self.time,
                navigation_goal.is_some() && p.root <= 0. && p.dash <= 0.,
            );
        }
        if dash_sweep {
            self.dash_sweep(session);
        }
        if strike {
            self.strike(session);
        }
        if auto_attack {
            self.start_attack(session);
        }
        if let Some(opponent) = arena_attack {
            self.attack_arena_opponent(session, opponent);
        }
        if self.players[&session].ambient.is_none() && self.players[&session].guard.is_none() {
            self.use_portal(session);
        }
    }
    // Stepping into a portal disc moves the player; the zone is never client-chosen.
    fn use_portal(&mut self, session: u64) {
        let p = &self.players[&session];
        if (p.character.hp <= 0. && !p.character.ghost)
            || self.time - p.portal_at < PORTAL_DELAY
            || p.escort.is_some()
        {
            return;
        }
        let here = p.character.point();
        let cleared = self.instance_cleared(p.character.zone);
        let Some(mut portal) = self.maps[p.character.zone]
            .portals
            .iter()
            .find(|portal| {
                if let Some(seam) = &portal.seam {
                    // A shared border: the walker is past the line.
                    return p.moving && seam.crossing(here).is_some();
                }
                let walking_out = portal.walk.is_none_or(|side| {
                    let direction = if p.input.x != 0. || p.input.y != 0. {
                        p.input
                    } else {
                        p.goal.map_or(p.face, |goal| here.direction(goal))
                    };
                    p.moving
                        && direction.x * f64::from(side[0]) + direction.y * f64::from(side[1]) > 0.
                });
                let centre = Point {
                    x: portal.x,
                    y: portal.y,
                };
                let distance = here.distance(centre);
                // A vault is crossed anywhere across its opening, from the arch's centre on (the gate stands 3 tiles past it).
                if let (Some(_), Some(half), Some(side)) =
                    (portal.vault, portal.vault_half, portal.walk)
                {
                    let (wx, wy) = (f64::from(side[0]), f64::from(side[1]));
                    let along = (here.x - centre.x) * wx + (here.y - centre.y) * wy;
                    let across = ((here.x - centre.x) * -wy + (here.y - centre.y) * wx).abs();
                    return walking_out && along >= -3. && across <= half;
                }
                // Keep authored arrival discs intact. The wider approach is intentional
                // movement toward a visible opening, never a passive arrival trigger.
                let toward = here.direction(centre);
                let direction = if p.input.x != 0. || p.input.y != 0. {
                    p.input
                } else {
                    p.goal.map_or(p.face, |goal| here.direction(goal))
                };
                let approach = p.moving
                    && distance < portal.r.max(2.8)
                    && direction.x * toward.x + direction.y * toward.y > 0.25
                    && self.maps[p.character.zone].line_clear(here, centre, PLAYER_RADIUS);
                walking_out && (!portal.after_clear || cleared) && (distance < portal.r || approach)
            })
            .cloned()
        else {
            return;
        };
        if portal.to >= self.maps.len() {
            return;
        }
        if self.maps[portal.to].gm_only && !p.character.gm {
            let p = self.players.get_mut(&session).unwrap();
            p.portal_at = self.time;
            let _ = p.peer.try_send(
                json!({"type":"notice","ok":false,"text":"Only a GM may enter GM Island."}),
            );
            return;
        }
        if let Some(seam) = &portal.seam
            && let Some(arrival) = seam.crossing(here)
        {
            portal.tx = arrival.x;
            portal.ty = arrival.y;
        }
        if let Some(shift) = portal.vault {
            portal.tx = here.x + shift[0];
            portal.ty = here.y + shift[1];
        }
        if self.maps[portal.to].sealed_template && self.public_zone(p.character.zone) != portal.to {
            return;
        }
        let internal_lift =
            portal.needs_boss.is_some() && self.public_zone(p.character.zone) == portal.to;
        if let Some(kind) = &portal.needs_boss {
            if !internal_lift
                || !self
                    .slimes
                    .iter()
                    .any(|s| s.zone == p.character.zone && &s.kind == kind && s.dead)
            {
                return;
            }
            // Local transport preserves this copy and works for a recovering, incomplete crew.
            portal.to = p.character.zone;
        }
        // Some doors stay shut until a quest is done, whoever you are with.
        if let Some(id) = &portal.needs_quest
            && !p
                .character
                .quests
                .iter()
                .any(|q| &q.id == id && q.completions > 0)
        {
            let title = self
                .maps
                .iter()
                .flat_map(|m| m.quests.iter())
                .find(|q| &q.id == id)
                .map_or(id.as_str(), |q| q.title.as_str());
            let text = format!(
                "{} is shut to you. Complete the quest “{title}” to open it.",
                self.maps[portal.to].name
            );
            let p = self.players.get_mut(&session).unwrap();
            p.portal_at = self.time;
            let _ = p.peer.try_send(json!({"type":"error","text":text}));
            return;
        }
        // A dungeon's door asks for its level, whoever you are with.
        let need = self.maps[portal.to].min_level;
        if p.character.level < need {
            let text = format!(
                "{} is for heroes of level {need} and above. You are level {}.",
                self.maps[portal.to].name, p.character.level
            );
            let p = self.players.get_mut(&session).unwrap();
            p.portal_at = self.time;
            let _ = p.peer.try_send(json!({"type":"error","text":text}));
            return;
        }
        // A raid's door asks for a full group, mercenaries counted: fewer cannot win, and a party holds no more.
        let muster = portal.muster
            && self.maps[portal.to].raid
            && self.maps[portal.to].places.iter().any(|place| {
                place.id == "cf_muster"
                    && Point {
                        x: portal.tx,
                        y: portal.ty,
                    }
                    .distance(Point {
                        x: place.x,
                        y: place.y,
                    }) <= place.r
            });
        if self.maps[portal.to].raid && !muster && !internal_lift {
            let group = self.party_mates(&p.character.id).len();
            if group != social::RAID_MAX {
                let text = format!(
                    "{} needs exactly {} fighters, hired ones included. Your group has {group}.",
                    self.maps[portal.to].name,
                    social::RAID_MAX
                );
                let p = self.players.get_mut(&session).unwrap();
                p.portal_at = self.time;
                let _ = p.peer.try_send(json!({"type":"error","text":text}));
                return;
            }
        }
        let mut raid_gate_crew = Vec::new();
        // The inner gate checks the actual gathering, not distant names on the party list.
        if self.maps[p.character.zone].raid
            && self.maps[portal.to].raid
            && !muster
            && !internal_lift
        {
            let mates = self.party_mates(&p.character.id);
            raid_gate_crew = self
                .players
                .iter()
                .filter(|(_, q)| {
                    mates.contains(&q.character.id)
                        && q.character.zone == p.character.zone
                        && q.character.hp > 0.
                        && q.character.level >= need
                        && q.character.point().distance(here) <= 20.
                })
                .map(|(session, _)| *session)
                .collect();
            if raid_gate_crew.len() != social::RAID_MAX {
                let p = self.players.get_mut(&session).unwrap();
                p.portal_at = self.time;
                let _ = p.peer.try_send(json!({"type":"error","text":"Gather ten living level-99 fighters in the muster chamber first."}));
                return;
            }
        }
        // A five-player dungeon is balanced for five: a raid (more than a party holds) belongs in a raid zone only.
        if self.maps[portal.to].copies > 0 && !self.maps[portal.to].raid {
            let group = self.party_mates(&p.character.id).len();
            if group > social::PARTY_MAX {
                let text = format!(
                    "{} is a dungeon for {} fighters at most. Your group has {group}.",
                    self.maps[portal.to].name,
                    social::PARTY_MAX
                );
                let p = self.players.get_mut(&session).unwrap();
                p.portal_at = self.time;
                let _ = p.peer.try_send(json!({"type":"error","text":text}));
                return;
            }
        }
        if p.character.ghost
            && ((self.is_instance(p.character.zone)
                && p.character
                    .corpse
                    .as_ref()
                    .is_some_and(|c| c.zone == p.character.zone))
                || (self.maps[portal.to].copies > 0
                    && p.character
                        .corpse
                        .as_ref()
                        .is_none_or(|c| self.public_zone(c.zone) != self.public_zone(portal.to))))
        {
            return;
        }
        // A dungeon's door leads to a private copy: the party's own, or a free one.
        if self.maps[portal.to].copies > 0 && !internal_lift {
            match self.instance_for(session, portal.to) {
                Ok(copy) => portal.to = copy,
                Err(text) => {
                    let p = self.players.get_mut(&session).unwrap();
                    p.portal_at = self.time;
                    let _ = p.peer.try_send(json!({"type":"error","text":text}));
                    return;
                }
            }
        }
        if self.is_instance(portal.to) {
            self.enter_instance(portal.to);
        }
        if self.gm_island_before_travel(session, portal.to).is_err() {
            return;
        }
        let p = &self.players[&session];
        let actor = p.character.id.clone();
        if portal.walk.is_none() && portal.seam.is_none() {
            self.event("portal", &actor, here, 0., false);
        }
        let mut arrival = Point {
            x: portal.tx,
            y: portal.ty,
        };
        self.maps[portal.to].collide(&mut arrival, PLAYER_RADIUS);
        let time = self.time;
        let p = self.players.get_mut(&session).unwrap();
        p.character.zone = portal.to;
        if self.maps[portal.to].gm_only {
            p.hidden = false;
            p.visible_zone = portal.to;
        }
        if !self.maps[portal.to].allows_mount(&p.character.mount) {
            p.character.mounted = false;
        }
        p.character.x = arrival.x;
        p.character.y = arrival.y;
        p.portal_at = time;
        if portal.walk.is_some() || portal.seam.is_some() {
            // Held movement continues across a road. A click goal keeps its remaining
            // local offset; no position or destination zone is accepted from the client.
            let limit = self.maps[portal.to].size as f64 - 0.7;
            p.goal = p.goal.map(|goal| Point {
                x: (arrival.x + goal.x - here.x).clamp(0.7, limit),
                y: (arrival.y + goal.y - here.y).clamp(0.7, limit),
            });
            p.target = None;
        } else {
            p.stop();
        }
        p.attack = 0.;
        p.dash = 0.;
        let name = self.maps[portal.to].name.clone();
        let party = self.maps[portal.to].players;
        let text = if portal.walk.is_some() || portal.seam.is_some() {
            match self.maps[portal.to].levels {
                Some([low, high]) => format!("You enter {name}. Recommended levels {low}–{high}."),
                None => format!("You enter {name}."),
            }
        } else {
            match self.maps[portal.to].levels {
                Some([low, high]) if party > 0 => format!(
                    "You step through {} into {name}, a dungeon of your own. Recommended level {}, {party} players.",
                    portal.name,
                    if low == high {
                        low.to_string()
                    } else {
                        format!("{low}–{high}")
                    }
                ),
                Some([low, high]) => format!(
                    "You step through {} into {name}. Recommended levels {low}–{high}.",
                    portal.name
                ),
                None => format!("You step through {} into {name}.", portal.name),
            }
        };
        if portal.seam.is_none() && portal.vault.is_none() {
            let _ = p.peer.try_send(json!({"type":"system","text":text}));
        }
        // Gathered humans and hired fighters cross together, so nobody is stranded behind the gate.
        for mate in raid_gate_crew.into_iter().filter(|mate| *mate != session) {
            let p = self.players.get_mut(&mate).unwrap();
            p.character.zone = portal.to;
            p.character.x = arrival.x;
            p.character.y = arrival.y;
            p.character.mounted = false;
            p.portal_at = time;
            p.stop();
            p.attack = 0.;
            p.dash = 0.;
            let _ = p.peer.try_send(json!({"type":"system","text":text}));
        }
        self.separate_enemies();
        if portal.walk.is_none() && portal.seam.is_none() {
            self.event("portal", &actor, arrival, 0., false);
        }
        self.save();
    }
    /// One attack roll: the server alone decides misses, crits and damage (buffs included).
    fn roll_damage(&mut self, session: u64, mult: f64) -> (f64, bool) {
        let p = &self.players[&session];
        let base = self.raid_attack_power(session) * (1. + p.buff(BuffKind::Damage)) * mult;
        let crit_chance = (p.character.crit_chance() + p.buff(BuffKind::Crit)).min(1.);
        let hit_chance = p.character.hit_chance();
        let crit = self.random() < crit_chance;
        let damage = if self.random() < hit_chance {
            (base * DAMAGE_DEALT_SCALE * (0.8 + self.random() * 0.4) * if crit { 2. } else { 1. })
                .round()
                .max(1.)
        } else {
            0.
        };
        (damage, crit)
    }
    /// Only basic attacks use this class multiplier; skills retain their own damage rolls.
    fn roll_basic_damage(&mut self, session: u64) -> (f64, bool) {
        let mult = match self.players[&session].character.look.class {
            Class::Assassin => 0.5,
            Class::Hunter | Class::Priest => 1.5,
            _ => 1.,
        };
        self.roll_damage(session, mult)
    }
    fn strike(&mut self, session: u64) {
        let p = &self.players[&session];
        let point = p.character.point();
        let zone = p.character.zone;
        let face = p.face;
        let class = p.character.look.class;
        let reach = class.reach();
        let (damage, crit) = self.roll_basic_damage(session);
        if class.ranged() {
            let id = self.entity();
            let (color, size) = if class == Class::Hunter {
                ("#e8c27a", 6.)
            } else {
                ("#c5a5ff", 9.)
            };
            self.bolts.push(Bolt {
                id,
                owner: session,
                zone,
                x: point.x,
                y: point.y,
                fx: face.x,
                fy: face.y,
                t: 0.,
                color: color.into(),
                size,
                damage,
                crit,
                pierce: false,
                blast: 0.,
                hits: vec![],
                foe_hits: vec![],
                skill: String::new(),
            });
            return;
        }
        let hit: Vec<_> = self
            .slimes
            .iter()
            .filter(|s| {
                if s.dead || s.zone != zone {
                    return false;
                }
                let d = point.distance(s.point());
                let facing = point.direction(s.point());
                d - s.hit_radius() <= reach
                    && (d < 0.6 || facing.x * face.x + facing.y * face.y > 0.15)
                    && (s.kind != "weaver" || self.maps[zone].sight_clear(point, s.point(), 0.05))
            })
            .map(|s| s.id)
            .collect();
        let mut landed = false;
        for id in hit {
            landed |= self.enchant_hit(id, session, damage, crit, enchanting::Hit::Basic) > 0.;
        }
        if landed {
            self.roll_mend_proc(session);
        }
    }
    /// Announces a level gain to the zone, with the new level and the skills it unlocks.
    fn level_up_event(&self, actor: &str, point: Point, levels: u32) {
        let Some(p) = self.players.values().find(|p| p.character.id == actor) else {
            return;
        };
        let level = p.character.level;
        let unlocked =
            skills::unlocked(p.character.look.class, level.saturating_sub(levels), level);
        self.emit_zone(
            p.character.zone,
            json!({"type":"event","kind":"levelup","actor":actor,"x":point.x,"y":point.y,"value":levels as f64,"crit":false,"level":level,"unlocked":unlocked}),
        );
    }
    /// Enemies in the player's zone within `radius` of `at` (measured to the enemy's edge), nearest first.
    /// Of a monster and a player a single-target skill could take, the one nearer to `from` (the monster on a tie).
    fn nearer(&self, from: Point, slime: Option<usize>, foe: Option<u64>) -> Option<Mark> {
        match (slime, foe) {
            (Some(i), Some(f)) => {
                if from.distance(self.slimes[i].point())
                    <= from.distance(self.players[&f].character.point())
                {
                    Some(Mark::Slime(i))
                } else {
                    Some(Mark::Player(f))
                }
            }
            (Some(i), None) => Some(Mark::Slime(i)),
            (None, Some(f)) => Some(Mark::Player(f)),
            (None, None) => None,
        }
    }
    fn enemies_near(&self, zone: usize, at: Point, radius: f64, skip: &[usize]) -> Vec<usize> {
        let mut found: Vec<_> = self
            .slimes
            .iter()
            .filter(|s| {
                !s.dead
                    && s.zone == zone
                    && !skip.contains(&s.id)
                    && at.distance(s.point()) - s.hit_radius() < radius
            })
            .map(|s| (at.distance(s.point()), s.id))
            .collect();
        found.sort_by(|a, b| a.0.total_cmp(&b.0));
        found.into_iter().map(|(_, id)| id).collect()
    }
    /// Skills are validated and resolved here; the client only names one and an aim direction.
    fn use_skill(&mut self, session: u64, id: &str, aim: Point) {
        let Some(p) = self.players.get_mut(&session) else {
            return;
        };
        let class = p.character.look.class;
        let Some(skill) = skills::find(class, id) else {
            let _ = p.peer.try_send(
                json!({"type":"error","text":"That skill is not available to your class."}),
            );
            return;
        };
        if p.character.level < skill.level {
            let text = format!("{} unlocks at level {}.", skill.name, skill.level);
            let _ = p.peer.try_send(json!({"type":"error","text":text}));
            return;
        }
        let mut skill = skill.at_level(p.character.level);
        let set_counts = p.character.set_counts();
        let set_rows: Vec<_> = set_catalog::rows(class)
            .filter(|row| set_counts.get(&row.source).is_some_and(|count| *count >= 2))
            .collect();
        let cooldown_sets = set_rows
            .iter()
            .filter(|row| row.cooldown_skill == id && set_counts[&row.source] >= 4)
            .count();
        let power_sets = set_rows
            .iter()
            .filter(|row| row.double_skill == id && set_counts[&row.source] >= 6)
            .count();
        if power_sets > 0 {
            skill.multiply_output(1. + power_sets as f64);
        }
        let capstone = skill
            .ranks
            .iter()
            .any(|r| r.capstone && r.level <= p.character.level);
        if p.character.hp <= 0. || p.dash > 0. || p.skill_cd.contains_key(id) {
            return;
        }
        if p.stun > 0. {
            let _ = p
                .peer
                .try_send(json!({"type":"error","text":"You are stunned."}));
            return;
        }
        if p.root > 0. && matches!(&skill.effect, Effect::Dash { .. }) {
            let _ = p
                .peer
                .try_send(json!({"type":"error","text":"You are rooted."}));
            return;
        }
        if aim.x != 0. || aim.y != 0. {
            p.face = aim;
        }
        let face = p.face;
        let origin = p.character.point();
        let zone = p.character.zone;
        let actor = p.character.id.clone();
        let target = p.target;
        let melee = !matches!(
            &skill.effect,
            Effect::Buff { .. } | Effect::Heal { .. } | Effect::Mend { .. }
        );
        // Single-target skills fizzle without spending their cooldown.
        let single = match &skill.effect {
            Effect::Strike { range, .. } | Effect::Chain { range, .. } => Some(*range),
            _ => None,
        };
        if let Some(range) = single {
            let nearby = self.enemies_near(zone, origin, range, &[]);
            let foes = self.foes_near(session, origin, range, &[]);
            if nearby.is_empty() && foes.is_empty() {
                let _ = self.players[&session]
                    .peer
                    .try_send(json!({"type":"error","text":"No enemy in range."}));
                return;
            }
            if !nearby
                .iter()
                .any(|&i| self.maps[zone].sight_clear(origin, self.slimes[i].point(), 0.05))
                && !foes.iter().any(|f| {
                    self.maps[zone].sight_clear(origin, self.players[f].character.point(), 0.05)
                })
            {
                let _ = self.players[&session]
                    .peer
                    .try_send(json!({"type":"error","text":"A wall blocks your skill."}));
                return;
            }
        }
        if matches!(&skill.effect, Effect::Volley { .. } | Effect::Cone { .. })
            && target.and_then(|i| self.slimes.get(i)).is_some_and(|s| {
                !s.dead && s.zone == zone && !self.maps[zone].sight_clear(origin, s.point(), 0.05)
            })
        {
            let _ = self.players[&session]
                .peer
                .try_send(json!({"type":"error","text":"A wall blocks your skill."}));
            return;
        }
        if let Effect::Meteor { range, .. } = &skill.effect {
            let center = target
                .and_then(|i| self.slimes.get(i))
                .filter(|s| !s.dead && s.zone == zone && origin.distance(s.point()) <= *range)
                .map_or(
                    Point {
                        x: origin.x + face.x * range * 0.75,
                        y: origin.y + face.y * range * 0.75,
                    },
                    |s| s.point(),
                );
            if !self.maps[zone].sight_clear(origin, center, 0.05) {
                let _ = self.players[&session]
                    .peer
                    .try_send(json!({"type":"error","text":"A wall blocks your skill."}));
                return;
            }
        }
        if let Effect::Mend { range, .. } = &skill.effect
            && self.wounded_allies(session, *range).is_empty()
        {
            let p = &self.players[&session];
            let _ = p
                .peer
                .try_send(json!({"type":"error","text":"Nobody nearby needs healing."}));
            return;
        }
        let before_set_hits = if set_rows.iter().any(|row| {
            row.source == "thousandfold" && row.trigger_skill == id && set_counts[&row.source] >= 8
        }) {
            self.slimes
                .iter()
                .enumerate()
                .filter(|(_, s)| s.zone == zone && !s.dead)
                .map(|(id, s)| (id, s.hp))
                .collect::<Vec<_>>()
        } else {
            vec![]
        };
        let now = self.enchant_now();
        let pve = self.enchant_pve(session);
        let price = self.skill_price(session, &skill);
        let p = self.players.get_mut(&session).unwrap();
        let (discounted, borrowed) = if pve {
            p.enchant_cast_modifiers(self.time)
        } else {
            (false, false)
        };
        // A free cast keeps the Spellweaver discount for one that costs something.
        let discounted = discounted && price > 0.;
        let cost = price * if discounted { 0.7 } else { 1. };
        if p.character.resource() < cost {
            let text = format!(
                "Not enough {}: {} costs {}.",
                class.resource_type(),
                skill.name,
                cost
            );
            let _ = p.peer.try_send(json!({"type":"error","text":text}));
            return;
        }
        p.character.mounted = false;
        p.character.change_resource(-cost);
        if pve {
            p.enchant_cast(id, discounted, borrowed, self.time, now);
        }
        #[cfg(test)]
        {
            *self
                .casts_by_skill
                .entry((session, id.to_string()))
                .or_default() += 1;
        }
        let amber = p
            .set_amber
            .as_ref()
            .is_some_and(|(trigger, left)| trigger != id && *left > 0.);
        if amber {
            p.set_amber = None;
        }
        p.skill_cd.insert(
            id.to_string(),
            skill.cooldown
                * p.character.cooldown_multiplier()
                * 0.85_f64.powi(cooldown_sets as i32)
                * if amber { 0.9 } else { 1. }
                * if borrowed { 0.5 } else { 1. },
        );
        if melee && !matches!(&skill.effect, Effect::Dash { mult, .. } if *mult == 0.) {
            p.combat_left = 5.;
            p.attack = 0.0001;
            p.hit = true;
            p.cooldown = p.cooldown.max(0.35);
        }
        let mut dealt = 0.;
        let mut points: Vec<[f64; 2]> = vec![];
        let mut healed = 0.;
        let mut value = 0.;
        self.cur_skill = id.to_string();
        if pve {
            self.enchant_skill_hits = Some(vec![]);
        }
        match &skill.effect {
            Effect::Cone { reach, dot, mult } => {
                value = *reach;
                let hit: Vec<_> = self
                    .enemies_near(zone, origin, *reach, &[])
                    .into_iter()
                    .filter(|&i| {
                        let s = &self.slimes[i];
                        let d = origin.distance(s.point());
                        let facing = origin.direction(s.point());
                        (d < 0.6 || facing.x * face.x + facing.y * face.y > *dot)
                            && self.maps[zone].sight_clear(origin, s.point(), 0.05)
                    })
                    .collect();
                for i in hit {
                    let (damage, crit) = self.roll_damage(session, *mult);
                    dealt += self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
                }
                for f in self.foes_near(session, origin, *reach, &[]) {
                    let at = self.players[&f].character.point();
                    let d = origin.distance(at);
                    let facing = origin.direction(at);
                    if (d < 0.6 || facing.x * face.x + facing.y * face.y > *dot)
                        && self.maps[zone].sight_clear(origin, at, 0.05)
                    {
                        let (damage, crit) = self.roll_damage(session, *mult);
                        dealt += self.pvp_hit(session, f, damage, crit);
                    }
                }
            }
            Effect::Nova { radius, mult } => {
                value = *radius;
                let visible: Vec<_> = self
                    .enemies_near(zone, origin, *radius, &[])
                    .into_iter()
                    .filter(|&i| self.maps[zone].sight_clear(origin, self.slimes[i].point(), 0.05))
                    .collect();
                for i in visible {
                    let (damage, crit) = self.roll_damage(session, *mult);
                    dealt += self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
                }
                for f in self.foes_near(session, origin, *radius, &[]) {
                    let at = self.players[&f].character.point();
                    if self.maps[zone].sight_clear(origin, at, 0.05) {
                        let (damage, crit) = self.roll_damage(session, *mult);
                        dealt += self.pvp_hit(session, f, damage, crit);
                    }
                }
            }
            Effect::Volley {
                count,
                spread,
                mult,
                pierce,
                blast,
                color,
                size,
            } => {
                let base = face.y.atan2(face.x);
                let ring = *spread >= std::f64::consts::TAU - 0.01;
                for n in 0..*count {
                    let offset = if ring {
                        n as f64 * std::f64::consts::TAU / *count as f64
                    } else if *count > 1 {
                        -spread / 2. + n as f64 * spread / (*count - 1) as f64
                    } else {
                        0.
                    };
                    let angle = base + offset;
                    let (damage, crit) = self.roll_damage(session, *mult);
                    let bolt_id = self.entity();
                    self.bolts.push(Bolt {
                        id: bolt_id,
                        owner: session,
                        zone,
                        x: origin.x,
                        y: origin.y,
                        fx: angle.cos(),
                        fy: angle.sin(),
                        t: 0.,
                        color: color.clone(),
                        size: *size,
                        damage,
                        crit,
                        pierce: *pierce,
                        blast: *blast,
                        hits: vec![],
                        foe_hits: vec![],
                        skill: id.to_string(),
                    });
                }
                value = *count as f64;
            }
            Effect::Dash { speed, time, mult } => {
                let p = self.players.get_mut(&session).unwrap();
                p.dash_direction = face;
                p.dash = *time;
                p.dash_speed = *speed;
                p.dash_mult = *mult;
                p.dash_hits.clear();
                p.dash_foe_hits.clear();
                p.dash_skill = id.to_string();
                p.attack = 0.;
                p.hurt = 0.;
                // A movement skill cancels walking, but autoattack must resume on the selected enemy.
                p.input = Point::default();
                p.goal = None;
                value = speed * time;
            }
            Effect::Strike { hits, mult, range } => {
                value = *hits as f64;
                for _ in 0..*hits {
                    let slime = self
                        .enemies_near(zone, origin, *range, &[])
                        .into_iter()
                        .find(|&i| {
                            self.maps[zone].sight_clear(origin, self.slimes[i].point(), 0.05)
                        });
                    let foe = self
                        .foes_near(session, origin, *range, &[])
                        .into_iter()
                        .find(|f| {
                            self.maps[zone].sight_clear(
                                origin,
                                self.players[f].character.point(),
                                0.05,
                            )
                        });
                    match self.nearer(origin, slime, foe) {
                        Some(Mark::Slime(i)) => {
                            points.push([self.slimes[i].x, self.slimes[i].y]);
                            let (damage, crit) = self.roll_damage(session, *mult);
                            dealt +=
                                self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
                        }
                        Some(Mark::Player(f)) => {
                            let at = self.players[&f].character.point();
                            points.push([at.x, at.y]);
                            let (damage, crit) = self.roll_damage(session, *mult);
                            dealt += self.pvp_hit(session, f, damage, crit);
                        }
                        None => break,
                    }
                }
            }
            Effect::Chain {
                targets,
                mult,
                range,
            } => {
                let mut from = origin;
                let mut hit = vec![];
                let mut hit_foes = vec![];
                for n in 0..*targets {
                    let reach = if n == 0 { *range } else { 4.5 };
                    let slime = self
                        .enemies_near(zone, from, reach, &hit)
                        .into_iter()
                        .find(|&i| self.maps[zone].sight_clear(from, self.slimes[i].point(), 0.05));
                    let foe = self
                        .foes_near(session, from, reach, &hit_foes)
                        .into_iter()
                        .find(|f| {
                            self.maps[zone].sight_clear(
                                from,
                                self.players[f].character.point(),
                                0.05,
                            )
                        });
                    match self.nearer(from, slime, foe) {
                        Some(Mark::Slime(i)) => {
                            hit.push(i);
                            from = self.slimes[i].point();
                            points.push([from.x, from.y]);
                            let (damage, crit) = self.roll_damage(session, *mult);
                            dealt +=
                                self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
                        }
                        Some(Mark::Player(f)) => {
                            hit_foes.push(f);
                            from = self.players[&f].character.point();
                            points.push([from.x, from.y]);
                            let (damage, crit) = self.roll_damage(session, *mult);
                            dealt += self.pvp_hit(session, f, damage, crit);
                        }
                        None => break,
                    }
                }
            }
            Effect::Meteor {
                range,
                radius,
                mult,
            } => {
                let aimed = target
                    .and_then(|i| self.slimes.get(i))
                    .filter(|s| !s.dead && s.zone == zone && origin.distance(s.point()) <= *range)
                    .map(|s| s.point())
                    // Against players there is no target to name: the nearest foe in range is the aim.
                    .or_else(|| {
                        self.foes_near(session, origin, *range, &[])
                            .first()
                            .map(|f| self.players[f].character.point())
                    });
                let mut center = aimed.unwrap_or(Point {
                    x: origin.x + face.x * range * 0.75,
                    y: origin.y + face.y * range * 0.75,
                });
                self.maps[zone].collide(&mut center, 0.1);
                points.push([center.x, center.y]);
                value = *radius;
                let visible: Vec<_> = self
                    .enemies_near(zone, center, *radius, &[])
                    .into_iter()
                    .filter(|&i| self.maps[zone].sight_clear(center, self.slimes[i].point(), 0.05))
                    .collect();
                for i in visible {
                    let (damage, crit) = self.roll_damage(session, *mult);
                    dealt += self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
                }
                for f in self.foes_near(session, center, *radius, &[]) {
                    let at = self.players[&f].character.point();
                    if self.maps[zone].sight_clear(center, at, 0.05) {
                        let (damage, crit) = self.roll_damage(session, *mult);
                        dealt += self.pvp_hit(session, f, damage, crit);
                    }
                }
            }
            Effect::Buff {
                kind,
                amount,
                time,
                range,
            } => {
                let sessions = if *range > 0. {
                    self.allies_near(session, *range)
                } else {
                    vec![session]
                };
                self.assist_combat(session, &sessions);
                for target in sessions {
                    let p = self.players.get_mut(&target).unwrap();
                    p.apply_buff(id, *kind, *amount, *time);
                    if target != session {
                        let at = p.character.point();
                        points.push([at.x, at.y]);
                    }
                }
                if skill.absorb > 0. {
                    let p = self.players.get_mut(&session).unwrap();
                    p.absorb = p.character.max_hp() * skill.absorb;
                    p.absorb_left = skill.absorb_time;
                }
                value = *time;
            }
            Effect::Mend {
                mult,
                range,
                targets,
            } => {
                let mut wounded = self.wounded_allies(session, *range);
                wounded.truncate(*targets as usize);
                points = self.heal_players(session, &wounded, *mult);
            }
            Effect::Heal { fraction } => {
                let p = self.players.get_mut(&session).unwrap();
                let before = p.character.hp;
                p.character.hp = (before
                    + p.character.max_hp() * fraction * p.heal_factor_by(class)
                        * (1. + p.alchemy_modifier(crate::alchemy::Stat::Healing)))
                .min(p.character.max_hp());
                healed = (p.character.hp - before).round();
            }
        }
        self.cur_skill.clear();
        if let Some(pulse) = &skill.pulse {
            let wounded = self.wounded_allies(session, pulse.range);
            points.extend(self.heal_players(session, &wounded, pulse.mult));
        }
        // Lifesteal heals nothing while the caster is in a PvP fight (a blow on a player starts it).
        if skill.lifesteal > 0. && dealt > 0. && self.players[&session].pvp_fight <= 0. {
            let p = self.players.get_mut(&session).unwrap();
            let before = p.character.hp;
            p.character.hp = (before + dealt * skill.lifesteal * p.heal_factor_by(class)
                * (1. + p.alchemy_modifier(crate::alchemy::Stat::Healing)))
                .min(p.character.max_hp());
            healed = (p.character.hp - before).round();
        }
        self.signature_skill(session, id);
        let origin = self.players[&session].character.point();
        let set_signature =
            self.apply_set_signature(session, id, origin, face, target, &before_set_hits);
        self.finish_enchant_skill(session, id);
        let restored_mana = self.roll_cast_mana(session);
        self.emit_zone(
            zone,
            json!({"type":"event","kind":"skill","skill":id,"actor":actor,"x":origin.x,"y":origin.y,
                "fx":face.x,"fy":face.y,"value":value,"crit":false,"points":points,"heal":healed,"capstone":capstone,"setDouble":power_sets>0,"setSignature":set_signature,"mana":restored_mana}),
        );
    }
    /// Sessions of the living party members (the caster included) in the caster's zone within `range`.
    fn allies_near(&self, session: u64, range: f64) -> Vec<u64> {
        let me = &self.players[&session];
        let (zone, at) = (me.character.zone, me.character.point());
        let mates = self.party_mates(&me.character.id);
        let mut found: Vec<u64> = self
            .players
            .iter()
            .filter(|(s, p)| {
                p.character.hp > 0.
                    && (**s == session
                        || (mates.contains(&p.character.id)
                            && p.character.zone == zone
                            && at.distance(p.character.point()) <= range))
            })
            .map(|(s, _)| *s)
            .collect();
        found.sort_unstable();
        found
    }
    /// Allies in range who are missing health, the most hurt (lowest fraction) first.
    fn wounded_allies(&self, session: u64, range: f64) -> Vec<u64> {
        let mut found: Vec<(f64, u64)> = self
            .allies_near(session, range)
            .into_iter()
            .filter_map(|s| {
                let c = &self.players[&s].character;
                (c.hp < c.max_hp()).then(|| (c.hp / c.max_hp(), s))
            })
            .collect();
        found.sort_by(|a, b| a.0.total_cmp(&b.0).then(a.1.cmp(&b.1)));
        found.into_iter().map(|(_, s)| s).collect()
    }
    /// Heals each session for `mult` times the caster's attack power and announces it with a `healed` event.
    /// Returns the healed players' positions for the skill's visual effect.
    fn heal_players(&mut self, caster: u64, sessions: &[u64], mult: f64) -> Vec<[f64; 2]> {
        let warmth = self.signature_heal_multiplier(caster, sessions);
        let healing = self.players[&caster].alchemy_modifier(crate::alchemy::Stat::Healing);
        let base = self.raid_attack_power(caster) * mult * warmth;
        let caster_class = self.players[&caster].character.look.class;
        let from = self.players[&caster].character.id.clone();
        let mut points = vec![];
        self.assist_combat(caster, sessions);
        for s in sessions {
            let bonus = if healing > 0. && self.players.get(s).is_some_and(|p| !self.alchemy_pvp(p)) {
                healing
            } else {
                0.
            };
            let amount = (base * (1. + bonus)).round();
            let Some(p) = self.players.get_mut(s) else {
                continue;
            };
            let before = p.character.hp;
            p.character.hp =
                (before + amount * p.heal_factor_by(caster_class)).min(p.character.max_hp());
            let (gained, at, id, zone) = (
                (p.character.hp - before).round(),
                p.character.point(),
                p.character.id.clone(),
                p.character.zone,
            );
            points.push([at.x, at.y]);
            self.enchant_heal(caster, *s, before, gained);
            self.signature_healed(caster, *s, gained);
            self.emit_zone(
                zone,
                json!({"type":"event","kind":"healed","actor":id,"from":from,"x":at.x,"y":at.y,"value":gained,"crit":false}),
            );
        }
        points
    }
    /// Enemies a damaging dash passes through, each hit once.
    fn dash_sweep(&mut self, session: u64) {
        let p = &self.players[&session];
        let (point, zone, mult) = (p.character.point(), p.character.zone, p.dash_mult);
        let skip = p.dash_hits.clone();
        self.cur_skill = p.dash_skill.clone();
        for i in self.enemies_near(zone, point, 0.9, &skip) {
            let (damage, crit) = self.roll_damage(session, mult);
            self.enchant_hit(i, session, damage, crit, enchanting::Hit::Skill);
            if let Some(p) = self.players.get_mut(&session) {
                p.dash_hits.push(i);
            }
        }
        let skip_foes = self.players[&session].dash_foe_hits.clone();
        for f in self.foes_near(session, point, 0.9, &skip_foes) {
            let (damage, crit) = self.roll_damage(session, mult);
            self.pvp_hit(session, f, damage, crit);
            if let Some(p) = self.players.get_mut(&session) {
                p.dash_foe_hits.push(f);
            }
        }
        self.cur_skill.clear();
    }
    /// Returns the health the enemy actually lost.
    fn hit_slime(&mut self, id: usize, session: u64, damage: f64, crit: bool) -> f64 {
        self.hit_monster(id, session, damage, crit, false)
    }
    fn hit_monster(
        &mut self,
        id: usize,
        session: u64,
        damage: f64,
        crit: bool,
        enchant_damage: bool,
    ) -> f64 {
        if seasonal_hunt::for_kind(&self.slimes[id].kind).is_some()
            && !self.festival_member(&self.slimes[id].kind, session)
        {
            return 0.;
        }
        if let Some(i) = self
            .instances
            .iter_mut()
            .find(|i| i.zone == self.slimes[id].zone)
        {
            i.grace_until = 0.;
        }

        let Some(p) = self.players.get(&session) else {
            return 0.;
        };
        if p.character.hp <= 0. {
            return 0.;
        }
        // A GM strike is tied to the server-owned character and its worn golden weapon.
        // This path covers basic attacks, projectiles, and damaging skills alike.
        let gm_strike = self.slimes[id].kind != gm_island::DUMMY
            && p.character.gm
            && p.character.look.warrior_weapon == "gm"
            && p.character.quantity("warrior_weapon_gm") > 0;
        let actor = p.character.id.clone();
        // A mercenary's kills, loot and quest progress are its hirer's.
        let credit = self.credit_session(session);
        let credit_id = self
            .players
            .get(&credit)
            .map_or_else(|| actor.clone(), |c| c.character.id.clone());
        if self.slimes[id].dead || self.slimes[id].zone != p.character.zone {
            return 0.;
        }
        let damage = if gm_strike {
            self.slimes[id].hp.max(damage)
        } else {
            damage * (1. + p.alchemy_modifier(crate::alchemy::Stat::Damage))
        };
        // A final boss's mechanics may shield it, stun it, or hold a divided body down (world/boss_mechanics.rs).
        let damage = match self.boss_incoming(id, damage) {
            boss_mechanics::Incoming::Damage(d) => d,
            boss_mechanics::Incoming::Immune => {
                let point = self.slimes[id].point();
                self.event("immune", &actor, point, 0., false);
                return 0.;
            }
        };
        let s = &mut self.slimes[id];
        let p = self.players.get_mut(&session).unwrap();
        p.combat_left = 5.;
        let is_guard = p.guard.is_some();
        if damage <= 0. {
            let point = s.point();
            self.event("miss", &actor, point, 0., false);
            return 0.;
        }
        let dealt = if s.kind == gm_island::DUMMY {
            damage
        } else {
            damage.min(s.hp)
        };
        self.damage_meter.record(self.time, s.zone, id, p, dealt);
        #[cfg(test)]
        {
            *self.damage_log.entry(session).or_default() += dealt;
            let entry = self
                .damage_by_source
                .entry((session, self.cur_skill.clone()))
                .or_default();
            entry.0 += dealt;
            entry.1 += 1;
        }
        if !enchant_damage && p.character.look.class == Class::Warrior {
            p.character.change_resource(dealt * resources::RAGE_DEALT_RATE);
        }
        if is_guard {
            s.guard_damage += dealt;
        } else if is_elite(&s.kind) {
            s.contributors.insert(actor.clone());
            s.contributors.insert(credit_id.clone());
        }
        s.hp = if s.kind == gm_island::DUMMY {
            s.max_hp
        } else {
            (s.hp - damage).max(0.)
        };
        s.hurt_t = 0.4;
        if s.kind == gm_island::DUMMY {
            s.st = self.time;
        }
        s.target = Some(session);
        if is_guard && s.state == "return" {
            s.state = "chase".into();
        }
        let point = s.point();
        let killed = s.hp <= 0.;
        let xp = s.xp;
        let gold = mob_gold(s.gold);
        let zone = s.zone;
        let kind = s.kind.clone();
        let level = s.level;
        if killed {
            s.dead = true;
            s.die_t = 0.;
            // Nothing in a dungeon comes back until the dungeon itself resets.
            s.respawn = match kind.as_str() {
                _ if self.instances.iter().any(|i| i.zone == zone) => 1e9,
                _ if self.spawns[id].ambush.is_some() => 1e9,
                "big" => 0.,
                "ember_firelord" => 1e9,
                "cinderlord" | "oldtusker" | "tidecrusher" | "orchardqueen" | "slagmaw"
                | "ashwing" | "hoarhorn" | "whitewail" | "shardback" | "bellowmaw"
                | "rustmarshal" | "hangedking" | "skoll" | "shardking" | "heimdallr"
                | "cometmaw" | "eclipsequeen" | "orbitwarden" | "shatterhorn" | "lamphermit"
                | "stormtusk" => 180.,
                "ew_chainmaw" | "ew_bellows" | "ew_crown" => 600.,
                "gloomroot" | "hrungnir" | "kraken" | "hvitserk" | "mainspringwyrm" => 300.,
                "ghostmaw" | "mirrorqueen" | "sunshard" | "pendulummatron" | "epochengine"
                | "mireheart" | "silverwidow" | "nightbloom" | "maelstromheart" | "honeyjaw"
                | "wickerwarden" | "paradegryphon" | "maskcolossus" | "whorlshell"
                | "cobaltbasilisk" | "rootcentipede" | "jadeanaconda" | "crownjaguar"
                | "lanternqueen" | "barkcolossus" | "ambergolem" | "dunecolossus" | "mirageroc"
                | "bellmammoth" | "auroramanta" | "crevasseleviathan" | "cairnbehemoth"
                | "whitebarktitan" | "stormcondor" | "avalanchebear" | "harrowox"
                | "bloomtortoise" | "petalchimera" | "rainseraph" | "glasslion" | "sunwheel"
                | "firephoenix" | "lanternowl" | "harvestreaper" | "ambermantis" | "rimesaber"
                | "snowgiant" | "longnightwyrm" | "equinoxstag" => 600.,
                "oakhorn" => 180.,
                _ => 22.,
            };
            s.state = "dead".into();
        }
        self.boss_after_hit(id, session, dealt, killed);
        self.event_with(
            "hit",
            &actor,
            point,
            damage,
            crit,
            json!({"enemy":kind,"level":level,"skill":self.cur_skill,"killed":killed}),
        );
        if self.spawns[id].ambush.as_deref() == Some("gmi_summon") {
            return dealt;
        }
        if killed && seasonal_hunt::for_kind(&kind).is_some() {
            self.festival_killed(id);
            return dealt;
        }
        if killed && kind.starts_with("es_foe_") {
            self.empty_seat_killed(id);
            return dealt;
        }
        if killed && kind == raid_key::KIND {
            self.raid_key_drops(id, zone, point);
            return dealt; // Shards only: never ordinary XP, gold, gear or elite loot.
        }
        let guard_tainted = {
            let s = &self.slimes[id];
            is_guard
                || (s.guard_damage > 0. && is_elite(&kind))
                || s.guard_damage > s.max_hp * 0.25
        };
        if killed && guard_tainted {
            if kind == "big" {
                self.next_king_spawn = self.time + self.king_spawn_delay();
            }
            return dealt;
        }
        if killed {
            // An instance kill can advance a quest offered at its public entrance.
            // Sealed templates use their return portal's parent until an inbound gate opens.
            let mut kill_quests = self.maps[zone].quests.clone();
            if self.is_instance(zone) {
                let template = self.public_zone(zone);
                let sealed_parent = self.maps[template]
                    .sealed_template
                    .then(|| self.maps[template].portals.first().map(|portal| portal.to))
                    .flatten();
                for entry in self
                    .maps
                    .iter()
                    .enumerate()
                    .filter(|(index, m)| {
                        m.template.is_none()
                            && (m.portals.iter().any(|portal| portal.to == template)
                                || sealed_parent == Some(*index))
                    })
                    .map(|(_, entry)| entry)
                {
                    kill_quests.extend(
                        entry
                            .quests
                            .iter()
                            .filter(|q| {
                                q.objectives
                                    .iter()
                                    .any(|o| o.kind == "kill" && o.target == kind)
                            })
                            .cloned(),
                    );
                }
            }
            // Quest kill credit goes to the killer, and also to every living real member of their party who is near
            // the body (the people who share the XP). Elite kills also credit nearby contributors outside the
            // party, but only for quests marked `group`. Each person is credited once.
            let contributors = self.slimes[id].contributors.clone();
            let party = if self.is_instance(zone)
                && !self.maps[zone].final_boss.is_empty()
                && is_boss(&kind)
            {
                // Ward objectives belong to this party's copy. A living member
                // can work another chamber without losing the clear credit.
                self.party_mates(&credit_id)
                    .into_iter()
                    .filter(|id| {
                        self.players.values().any(|p| {
                            p.character.id == *id && p.character.zone == zone && p.character.hp > 0.
                        })
                    })
                    .collect()
            } else {
                self.xp_group(&credit_id, zone, point)
            };
            for (&other, player) in &mut self.players {
                let c = &mut player.character;
                if other == credit || other == session || c.hp <= 0. || c.zone != zone {
                    continue;
                }
                if party.contains(&c.id) {
                    quest_progress(c, &kill_quests, "kill", &kind);
                } else if is_elite(&kind)
                    && c.point().distance(point) <= 12.
                    && contributors.contains(&c.id)
                {
                    for q in kill_quests.iter().filter(|q| q.group) {
                        quest_progress(c, std::slice::from_ref(q), "kill", &kind);
                    }
                }
            }
            if kind == "big" {
                self.next_king_spawn = self.time + self.king_spawn_delay();
            }
            self.achievement_boss_credit(credit, zone, &kind, &party);
            let p = self.players.get_mut(&credit).unwrap();
            p.character.kills += 1;
            quest_progress(&mut p.character, &kill_quests, "kill", &kind);
            // A party shares the XP (see `partyxp.rs`); alone, the killer's hero gets all of it.
            let awards_xp = xp > 0;
            let (xp, levels) = self.share_xp(&credit_id, zone, point, xp, level, &kind);
            self.event_with(
                "slimeDie",
                &credit_id,
                point,
                0.,
                false,
                json!({"enemy":kind,"level":level,"xp":xp}),
            );
            if levels > 0 {
                let point = self.players[&credit].character.point();
                self.level_up_event(&credit_id, point, levels);
            }
            // The helpers of a boss mechanic (docs/boss-mechanics.md) come back every cycle: they give no loot.
            if crate::cathedral::enemy(&kind).is_some_and(|e| e.add) {
                return dealt;
            }
            if awards_xp && !enchant_damage && credit == session {
                self.enchant_xp_kill(session);
            }
            self.enchant_recipe_drop(&credit_id, zone, point, &kind, level);
            self.smith_blueprint_drop(&credit_id, zone, point, &kind, level);
            self.alchemy_formula_drop(&credit_id, zone, point, &kind, level);
            // The credited hero's rebirth drop multiplier reaches every roll below (docs/rebirth.md).
            let boost = self.drop_multiplier_of(&credit_id);
            let value = if gold > 0 {
                gold
            } else {
                3 + (self.random() * 4.) as u32
            };
            let value = self.pile_for(&credit_id, value);
            self.gold_drop(&credit_id, zone, point, value);
            self.loot_stack(&credit_id, zone, point, material(&kind), boost);
            // The quest items of that material fall only for heroes who still need them (world/quest_drops.rs).
            self.quest_item_drops(&kind, zone, point, &credit_id, boost);
            // A bag roll is independent of gold, materials and every gear pool.
            for _ in 0..copies(BAG_DROP_CHANCE, boost, || self.random()) {
                if let Some(bag) = roll_bag(level, 0.) {
                    self.loot_drop(&credit_id, zone, point, &bag.id);
                }
            }
            // Ordinary raid packs have their own independent purple roll.
            // Materials, normal equipment and the humans-only loot path remain shared.
            if self.maps[zone].raid && crate::cathedral::enemy(&kind).is_some_and(|e| e.raid_pack) {
                for _ in 0..copies(RAID_EPIC_DROP_CHANCE, boost, || self.random()) {
                    let choice = self.random();
                    if let Some(piece) = raid_pack_piece(choice) {
                        self.loot_drop(&credit_id, zone, point, &piece.id);
                    }
                }
            }
            let last_boss =
                !self.maps[zone].final_boss.is_empty() && self.maps[zone].final_boss == kind;
            // A licence is bound to one character, so a boosted chance is one roll, never above 100%.
            if let Some((licence, chance)) = mount_licence_drop(&kind, last_boss)
                && self.random() < boosted_chance(chance, boost)
            {
                self.loot_drop(&credit_id, zone, point, licence);
            }
            let blackhour = self.maps[zone].final_boss == "null_hour";
            let hero_level = self.players.get(&credit).map_or(1, |p| p.character.level);
            if !blackhour
                && !self.maps[zone].raid
                && let Some(gear) = roll_orange_boosted(boost, hero_level, || self.random())
            {
                self.loot_drop_with_gear(&credit_id, zone, point, &gear.item.clone(), Some(gear));
            }
            if is_boss(&kind) {
                self.boss_loot(&credit_id, &kind, zone, point);
            }
            self.hour_shard_drops(&kind, zone, point, &credit_id, &party);
            let all_bosses = !self.maps[zone].raid
                && (crate::cathedral::enemy(&self.maps[zone].final_boss).is_some()
                    || self.maps[zone].final_boss == "moonwell_echo");
            if (all_bosses
                && is_boss(&kind)
                && self
                    .slimes
                    .iter()
                    .filter(|s| s.zone == zone && is_boss(&s.kind))
                    .all(|s| s.dead))
                || (!all_bosses
                    && !self.maps[zone].final_boss.is_empty()
                    && self.maps[zone].final_boss == kind)
            {
                self.clear_instance(zone, point);
            }
            if blackhour {
                // Only purple Nullforged equipment drops here. Boss pools above
                // are guaranteed; ordinary foes have an independent 10% roll.
                if !is_boss(&kind) {
                    for _ in 0..copies(0.10, boost, || self.random()) {
                        let pool: Vec<_> = ITEMS
                            .iter()
                            .filter(|i| i.source.as_deref() == Some("blackhour"))
                            .collect();
                        let choice = self.random();
                        if let Some(piece) = pool.get((choice * pool.len() as f64) as usize) {
                            self.loot_drop(&credit_id, zone, point, &piece.id);
                        }
                    }
                }
            } else if is_elite(&kind) && !self.is_instance(zone) {
                for rarity in ["uncommon", "rare", "epic", "common", "legendary"] {
                    let pieces = copies(outdoor_elite_drop_chance(rarity), boost, || self.random());
                    for _ in 0..pieces {
                        let choice = self.random();
                        if let Some(i) = equipment_of_rarity(rarity, level, choice) {
                            self.loot_drop(&credit_id, zone, point, &i.id);
                        }
                    }
                }
            } else {
                // Dividing the roll by the multiplier widens every rarity band by it.
                let chance = self.random() / f64::from(boost);
                let choice = self.random();
                if let Some(i) = roll_equipment(&kind, level, chance, choice)
                    && !(self.maps[zone].raid && matches!(i.rarity.as_str(), "epic" | "legendary"))
                {
                    self.loot_drop(&credit_id, zone, point, &i.id);
                }
            }
        }
        if !enchant_damage {
            self.signature_hit(session, signature::Target::Enemy(id), dealt);
        }
        dealt
    }
    /// One random piece across all classes per boss slot pool. Party members roll just as for world gear;
    /// alone, the credited hero (the hirer for a mercenary kill) owns it.
    fn boss_loot(&mut self, owner: &str, kind: &str, zone: usize, point: Point) {
        let boost = self.drop_multiplier_of(owner);
        if raid_rewards::boss(kind).is_some() {
            for gear in raid_rewards::drops(kind, boost, || self.random()) {
                let item = gear.item.clone();
                self.loot_drop_with_gear(owner, zone, point, &item, Some(gear));
            }
            for gear in hierlooms::drops(kind, boost, || self.random()) {
                let item = gear.item.clone();
                self.loot_drop_with_gear(owner, zone, point, &item, Some(gear));
            }
            return;
        }
        for slots in boss_slots(kind) {
            // A guaranteed pool is rolled once per step of the drop multiplier.
            for _ in 0..boost {
                let choice = self.random();
                if let Some(piece) = boss_piece_for(kind, slots, choice) {
                    self.set_piece_drop(owner, zone, point, piece);
                }
            }
        }
    }
    fn set_piece_drop(&mut self, owner: &str, zone: usize, point: Point, piece: &Item) {
        // The purple copy is decided by one draw against 5%; dividing it widens the chance by the multiplier.
        let rarity_roll = self.random() / f64::from(self.drop_multiplier_of(owner));
        let gear = set_piece_copy(piece, rarity_roll);
        self.loot_drop_with_gear(owner, zone, point, &piece.id, gear);
    }
    fn item_drop(&mut self, owner: &str, zone: usize, point: Point, item_id: &str, quantity: u32) {
        let id = self.entity();
        self.drops.push(Drop {
            id,
            owner: owner.into(),
            zone,
            x: point.x,
            y: point.y,
            z: 8.,
            value: 0,
            item: Some(item_id.into()),
            gear: None,
            quantity,
            t: 0.,
            col: rarity_color(item(item_id).map_or("common", |i| i.rarity.as_str())),
            group: vec![],
        });
    }
    fn update_slime(&mut self, id: usize) {
        if self.update_gm_island_enemy(id) {
            return;
        }
        let wander = self.random();
        let angle = self.random() * std::f64::consts::TAU;
        let zone = self.slimes[id].zone;
        let dungeon = self.instance_at(zone).map(|i| i.template);
        let (pack_damage, enrage_scale) = self.tuned(zone, &self.slimes[id].kind);
        let pack_damage = pack_damage * self.forge_attack_scale(id);
        // A respawning enemy rolls a fresh level; kings come from the shared timer instead.
        let respawn_level = {
            let s = &self.slimes[id];
            (s.dead && s.kind != "big" && s.respawn - TICK <= 0.).then(|| s.kind.clone())
        }
        .map(|kind| self.roll_level(&kind));
        // The bodies are scanned over every monster in the world; a dead one needs them only on the tick it respawns.
        let bodies = if self.slimes[id].dead && respawn_level.is_none() {
            Vec::new()
        } else {
            self.actor_bodies(zone, None, Some(id))
        };
        let event_members = if seasonal_hunt::for_kind(&self.slimes[id].kind).is_some() && !self.maps[zone].gm_only {
            Some(
                self.seasonal_hunt
                    .as_ref()
                    .filter(|r| r.spec.kind == self.slimes[id].kind)
                    .map(|r| r.members.clone())
                    .unwrap_or_default(),
            )
        } else {
            None
        };
        let distracted = !self.slimes[id].dead && self.enchant_decoy_update(id, &bodies);
        let map = &self.maps[zone];
        let s = &mut self.slimes[id];
        let downed = self.pack_fights.get(&zone).map(|f| &f.downed);
        // A hunter that was chasing someone who has since fallen keeps hunting the rest of the dungeon, so remember
        // that before the dead target is dropped below.
        let was_chasing = s.target.is_some();
        if s.target.is_some_and(|session| {
            self.players.get(&session).is_none_or(|p| {
                p.character.hp <= 0.
                    || event_members
                        .as_ref()
                        .is_some_and(|m| !m.contains(&p.character.id))
                    || p.character.zone != zone
                    || p.character.spark_travel.is_some()
                    || p.cutscene_until > self.time
                    || p.is_hidden()
                    || downed.is_some_and(|d| d.contains(&session))
            })
        }) {
            s.target = None;
        }
        let (windup, cooldown, charge_speed, awareness) = Slime::attack_profile(&s.kind);
        let hunting = dungeon.is_some() || s.hunt;
        s.hurt_t = (s.hurt_t - TICK).max(0.);
        s.rec_t = (s.rec_t - TICK).max(0.);
        s.land_t = (s.land_t - TICK).max(0.);
        if s.dead {
            s.die_t += TICK;
            if s.kind == "big" {
                // Kings use the shared rare-spawn timer, never the ordinary respawn loop.
                return;
            }
            s.respawn -= TICK;
            if s.respawn <= 0. {
                let spawn = &self.spawns[id];
                let mut enemy = Slime::with_level(id, spawn, respawn_level.unwrap_or(s.level));
                if let Some(point) = free_actor_position(map, enemy.point(), enemy.r, &bodies, true)
                {
                    enemy.x = point.x;
                    enemy.y = point.y;
                    *s = enemy;
                }
            }
            return;
        }
        s.st -= TICK;
        s.set_root_left = (s.set_root_left - TICK).max(0.);
        s.set_slow_left = (s.set_slow_left - TICK).max(0.);
        s.atk_cd = (s.atk_cd - TICK).max(0.);
        s.blink -= TICK;
        if s.blink < -0.15 {
            s.blink = 2. + wander * 3.;
        }
        s.hop_v -= 20. * TICK;
        s.hop = (s.hop + s.hop_v * TICK).max(0.);
        if s.hop <= 0. {
            if s.hop_v < 0. {
                s.land_t = 0.15;
            }
            s.hop_v = 0.;
        }
        if distracted {
            return;
        }
        let raid_grace = self
            .instances
            .iter()
            .any(|i| i.zone == zone && i.grace_until > self.time);
        // Mid-fight and left without a target, a dungeon monster goes for anyone still in combat, seen or not.
        let seeking = dungeon.is_some()
            && s.target.is_none()
            && matches!(s.state.as_str(), "chase" | "windup" | "lunge");
        let nearest = self
            .players
            .iter()
            .filter(|(session, p)| {
                p.character.hp > 0.
                    && event_members
                        .as_ref()
                        .is_none_or(|m| m.contains(&p.character.id))
                    && p.character.zone == zone
                    && p.character.spark_travel.is_none()
                    && p.cutscene_until <= self.time
                    && !p.is_hidden()
                    && !map.in_city(p.character.point())
                    && !downed.is_some_and(|d| d.contains(*session))
            })
            .map(|(id, p)| {
                (
                    *id,
                    p.character.point(),
                    s.point().distance(p.character.point()),
                    // Open-world monsters notice a hero by the level gap (AGGRO-LEVEL); dungeons keep the fixed radius.
                    if dungeon.is_some() {
                        awareness
                    } else {
                        aggro_radius(awareness, s.level, p.character.level)
                    },
                    p.combat_left > 0.,
                )
            })
            .filter(|(_, point, d, reach, fighting)| {
                (seeking && *fighting)
                    || ((*d < *reach || (hunting && (was_chasing || s.target.is_some())))
                        && map.sight_clear(s.point(), *point, 0.05))
            })
            .map(|(id, point, d, ..)| (id, point, d))
            .min_by(|a, b| a.2.total_cmp(&b.2));
        let target = s.target.and_then(|id| {
            self.players
                .get(&id)
                .filter(|p| {
                    p.character.hp > 0.
                        && event_members
                            .as_ref()
                            .is_none_or(|m| m.contains(&p.character.id))
                        && p.character.zone == zone
                        && p.character.spark_travel.is_none()
                        && p.cutscene_until <= self.time
                        && !p.is_hidden()
                        && (!map.in_city(p.character.point()) || p.guard.is_some())
                })
                .map(|p| {
                    (
                        id,
                        p.character.point(),
                        s.point().distance(p.character.point()),
                    )
                })
        });
        let target = target
            .filter(|(_, _, d)| hunting || *d < CLOSE_CHASE_RANGE)
            .or(nearest)
            .filter(|_| !raid_grace);
        if s.state != "return"
            && s.state != "windup"
            && s.state != "lunge"
            && let Some((id, _, _)) = target
        {
            s.target = Some(id);
            s.state = "chase".into();
        }
        let speed = Slime::stats(&s.kind).2;
        // Soft enrage: the clock runs while the boss is fighting someone close by, drains when nobody is, and
        // restarts when it lets go and returns home.
        if matches!(s.state.as_str(), "idle" | "wander" | "return") {
            s.fight = 0.;
        } else if target.is_some_and(|(_, _, d)| d < ENRAGE_RANGE) {
            s.fight += TICK;
        } else {
            s.fight = (s.fight - TICK).max(0.);
        }
        let damage = s.damage
            * pack_damage
            * crate::items::enrage_factor_scaled(&s.kind, s.fight, enrage_scale);
        let mut goal = None;
        let mut movement = speed
            * TICK
            * if s.set_root_left > 0. {
                0.
            } else if s.set_slow_left > 0. {
                1. - s.set_slow
            } else {
                1.
            };
        let mut hit = None;
        // Set when the windup of a ranged attack ends: where to shoot. A ground-pound lists everyone it lands on.
        let mut fire = None;
        let mut slammed: Vec<u64> = vec![];
        let mut slam_now = false;
        let ranged = Slime::ranged(&s.kind);
        let slam = Slime::slam_radius(&s.kind);
        match s.state.as_str() {
            "idle" if s.st <= 0. => {
                s.goal = Point {
                    x: s.hx + angle.cos() * (1. + wander * 3.),
                    y: s.hy + angle.sin() * (1. + wander * 3.),
                };
                s.state = "wander".into();
                s.st = 3.;
            }
            "wander" => {
                if s.st <= 0. || s.point().distance(s.goal) < 0.3 {
                    s.state = "idle".into();
                    s.st = 1. + wander * 2.5;
                } else {
                    goal = Some(s.goal);
                    movement *= 0.55;
                }
            }
            "chase" => {
                if let Some((_, point, d)) = target.filter(|(_, _, d)| {
                    hunting
                        || *d < CLOSE_CHASE_RANGE
                        || s.point().distance(Point { x: s.hx, y: s.hy }) < HOME_LEASH_RANGE
                }) {
                    let attack_reach = ranged.as_ref().map_or(
                        ENEMY_WINDUP_REACH + s.r + if slam > 0. { 0.9 } else { 0. },
                        |r| r.range,
                    );
                    let visible = map.sight_clear(s.point(), point, 0.05)
                        && (dungeon.is_none()
                            || d > attack_reach
                            // A shot needs only sight; a blow in a dungeon needs room for the body to get there.
                            || (ranged.is_some() && map.sight_clear(s.point(), point, s.r))
                            || pursuit::clear_line(map, s.point(), point, s.r));
                    let shoots = ranged.as_ref().is_some_and(|r| {
                        visible && d > Slime::melee_inside(&s.kind) + s.r && d < r.range * 3.
                    });
                    if let (true, Some(r)) = (shoots, ranged.as_ref()) {
                        if d <= r.range && s.atk_cd <= 0. {
                            s.state = "windup".into();
                            s.st = windup;
                            s.goal = point;
                            s.volley = true;
                        } else if d > r.range * 0.85 {
                            goal = Some(point);
                        } else if d < r.range * 0.35
                            && s.hp < s.max_hp * 0.2
                            && matches!(
                                s.kind.as_str(),
                                "archer" | "acolyte" | "crow" | "skyray"
                            )
                        {
                            // A badly hurt ranged mob backs away while the shot recovers.
                            let away = point.direction(s.point());
                            goal = Some(Point {
                                x: s.x + away.x * 3.,
                                y: s.y + away.y * 3.,
                            });
                            movement *= 0.8;
                        }
                    } else if visible
                        && d < ENEMY_WINDUP_REACH + s.r + if slam > 0. { 0.9 } else { 0. }
                        && s.atk_cd <= 0.
                    {
                        s.state = "windup".into();
                        s.st = windup;
                        s.goal = point;
                        s.volley = false;
                    } else {
                        goal = Some(point);
                    }
                } else {
                    s.state = "return".into();
                    s.target = None;
                    s.contributors.clear();
                }
            }
            "windup" => {
                if s.st <= 0. {
                    s.state = "lunge".into();
                    s.st = 0.3;
                    s.hit = false;
                    s.hop_v = 6.;
                    if let Some((_, point, _)) = target {
                        s.goal = point;
                    }
                }
            }
            "lunge" if s.volley => {
                // A shot: stand still, release once.
                if !s.hit {
                    s.hit = true;
                    fire = Some(s.goal);
                }
                if s.st <= 0. {
                    s.state = "chase".into();
                    s.atk_cd = cooldown;
                    s.rec_t = 0.22;
                }
            }
            "lunge" if slam > 0. => {
                // A ground-pound: everyone inside the radius is hit at the instant the windup ends.
                if !s.hit {
                    s.hit = true;
                    slam_now = true;
                    let centre = s.point();
                    slammed = self
                        .players
                        .iter()
                        .filter(|(_, p)| {
                            p.character.hp > 0.
                                && event_members
                                    .as_ref()
                                    .is_none_or(|m| m.contains(&p.character.id))
                                && p.character.zone == zone
                                && !p.is_hidden()
                                && p.character.point().distance(centre) <= slam + PLAYER_RADIUS
                        })
                        .map(|(id, _)| *id)
                        .collect();
                }
                if s.st <= 0. {
                    s.state = "chase".into();
                    s.atk_cd = cooldown;
                    s.rec_t = 0.22;
                }
            }
            "lunge" => {
                goal = Some(s.goal);
                movement = charge_speed * TICK;
                if let Some((id, _, d)) = target
                    && !s.hit
                    && d < ENEMY_HIT_REACH + s.r
                {
                    s.hit = true;
                    hit = Some(id);
                }
                if s.st <= 0. {
                    s.state = "chase".into();
                    s.atk_cd = cooldown;
                    s.rec_t = 0.22;
                }
            }
            "return" => {
                s.contributors.clear();
                let home = Point { x: s.hx, y: s.hy };
                if s.point().distance(home) < 0.4 {
                    s.state = "idle".into();
                    s.st = 1.;
                    s.hp = if matches!(
                        s.kind.as_str(),
                        "ember_firelord"
                            | "cinderlord"
                            | "oldtusker"
                            | "tidecrusher"
                            | "orchardqueen"
                            | "slagmaw"
                            | "ashwing"
                            | "hoarhorn"
                            | "bellowmaw"
                            | "rustmarshal"
                            | "hangedking"
                            | "skoll"
                            | "shardking"
                            | "heimdallr"
                            | "cometmaw"
                            | "eclipsequeen"
                            | "orbitwarden"
                            | "whitewail"
                            | "shardback"
                            | "gloomroot"
                            | "hollow_rider"
                            | "grinch"
                            | "bloomwarden"
                            | "birchcrown"
                            | "starrocketeer"
                            | "briarheart"
                            | "oakhorn"
                            | "hrungnir"
                            | "kraken"
                            | "hvitserk"
                            | "ghostmaw"
                            | "mirrorqueen"
                            | "sunshard"
                            | "pendulummatron"
                            | "epochengine"
                            | "mainspringwyrm"
                            | "shatterhorn"
                            | "lamphermit"
                            | "stormtusk"
                            | "mireheart"
                            | "silverwidow"
                            | "nightbloom"
                            | "maelstromheart"
                            | "honeyjaw"
                            | "wickerwarden"
                            | "paradegryphon"
                            | "maskcolossus"
                            | "whorlshell"
                            | "cobaltbasilisk"
                            | "lanternqueen"
                            | "barkcolossus"
                            | "ambergolem"
                            | "rootcentipede"
                            | "jadeanaconda"
                            | "crownjaguar"
                            | "dunecolossus"
                            | "mirageroc"
                            | "bellmammoth"
                            | "auroramanta"
                            | "crevasseleviathan"
                            | "cairnbehemoth"
                            | "whitebarktitan"
                            | "stormcondor"
                            | "avalanchebear"
                            | "harrowox"
                            | "bloomtortoise"
                            | "petalchimera"
                            | "rainseraph"
                            | "glasslion"
                            | "sunwheel"
                            | "firephoenix"
                            | "lanternowl"
                            | "harvestreaper"
                            | "ambermantis"
                            | "rimesaber"
                            | "snowgiant"
                            | "longnightwyrm"
                            | "equinoxstag"
                    ) || s.kind.starts_with("es_foe_")
                        || is_boss(&s.kind)
                        || (s.kind.starts_with("ew_") || s.kind.starts_with("cf_"))
                            && is_elite(&s.kind)
                    {
                        s.max_hp
                    } else {
                        (s.hp + s.max_hp * 0.5).min(s.max_hp)
                    };
                    if s.hp >= s.max_hp - 1e-6 {
                        s.guard_damage = 0.;
                    }
                } else {
                    goal = Some(home);
                }
            }
            _ => {}
        }
        if let Some(mut goal) = goal {
            if let Some(template) = dungeon
                && s.state == "chase"
                && let Some((session, point, _)) = target
                && goal.distance(point) < 1e-8
                && let Some(waypoint) = self
                    .pursuit
                    .toward(map, template, s, session, point, self.time)
            {
                goal = waypoint;
            }
            let mut point = s.point();
            let direction = point.direction(goal);
            movement = movement.min(point.distance(goal));
            walk_with_actors(map, &mut point, direction, movement, s.r, &bodies);
            if map.in_city(point) {
                point = s.point();
                if !s
                    .target
                    .is_some_and(|tid| self.players.get(&tid).is_some_and(|p| p.guard.is_some()))
                {
                    s.target = None;
                    s.state = "return".into();
                }
            }
            s.x = point.x;
            s.y = point.y;
            s.dir = if direction.x - direction.y >= 0. {
                1.
            } else {
                -1.
            };
            if s.hop <= 0. && s.state != "lunge" {
                s.hop_v = 4.;
            }
        }
        let point = s.point();
        let (kind, level) = (s.kind.clone(), s.level);
        if let Some(session) = hit {
            self.hurt_monster_player(session, damage, point, &kind, level, Some(id));
        }
        if slam_now {
            // The ring is announced to the zone once, on the tick the pound lands.
            self.emit_zone(
                zone,
                json!({"type":"event","kind":"slam","actor":"","x":point.x,"y":point.y,"value":slam,"crit":false}),
            );
        }
        for session in slammed {
            self.hurt_monster_player(
                session,
                damage * Slime::slam_factor(&kind),
                point,
                &kind,
                level,
                Some(id),
            );
        }
        if let (Some(aim), Some(r)) = (fire, ranged) {
            self.fire_enemy_bolts(id, aim, &r);
        }
    }
    #[cfg(test)]
    fn hurt_player(&mut self, session: u64, damage: f64, from: Point) {
        self.hurt_player_by(session, damage, from, "", 0);
    }
    /// `enemy` is the attacker's kind and `level` its level, shown in the system log.
    #[cfg(test)]
    fn hurt_player_by(&mut self, session: u64, damage: f64, from: Point, enemy: &str, level: u32) {
        self.hurt_monster_player(session, damage, from, enemy, level, None);
    }
    fn hurt_monster_player(
        &mut self,
        session: u64,
        damage: f64,
        from: Point,
        enemy: &str,
        level: u32,
        attacker: Option<usize>,
    ) {
        let Some(p) = self.players.get(&session) else {
            return;
        };
        if p.character.spark_travel.is_some() || p.cutscene_until > self.time {
            return;
        }
        let in_city = self.maps[p.character.zone].in_city(p.character.point()) && p.guard.is_none();
        if p.character.hp > 0. && !in_city {
            let p = self.players.get_mut(&session).unwrap();
            p.combat_left = 5.;
            p.character.mounted = false;
        }
        let p = &self.players[&session];
        if self.god_mode
            || p.god
            || p.frozen
            || p.is_hidden()
            || p.character.hp <= 0.
            || in_city
            || p.dash > 0.
            || self.time - p.last_hurt < 0.65
        {
            return;
        }
        // Being attacked counts as combat even when god mode or a dodge prevents damage.
        let dodge_chance = (p.character.dodge_chance() + p.buff(BuffKind::Dodge)).min(0.95);
        let actor = p.character.id.clone();
        let point = p.character.point();
        let zone = p.character.zone;
        let enchant = !enemy.is_empty() && self.enchant_pve(session);
        if dodge_chance > 0. && self.random() < dodge_chance {
            self.players.get_mut(&session).unwrap().last_hurt = self.time;
            self.event_with(
                "dodge",
                &actor,
                point,
                0.,
                false,
                json!({"enemy":enemy,"level":level}),
            );
            if enchant {
                self.enchant_dodge(session, zone, point);
            }
            return;
        }
        // Rear half of the facing plane, tested only after a hit gets through the dodge check.
        let p = &self.players[&session];
        let behind = (from.x - point.x) * p.face.x + (from.y - point.y) * p.face.y < -1e-9;
        let dazed = !enemy.is_empty() && behind && self.random() < 0.4;
        let raid_taken = self.raid_support(session).taken_multiplier();
        let p = self.players.get_mut(&session).unwrap();
        let shield = p.buff(BuffKind::Shield).min(0.8);
        let mut value =
            ((damage - p.character.stats().1).max(1.) * DAMAGE_TAKEN_SCALE * raid_taken
                * (1. - p.alchemy_modifier(crate::alchemy::Stat::Ward)))
                .round()
                .max(1.);
        if shield > 0. {
            value = (value * (1. - shield)).round().max(1.);
        }
        if p.set_ranged_left > 0. && !enemy.is_empty() && Slime::ranged(enemy).is_some() {
            value = (value * 0.88).round().max(1.);
        }
        if p.set_stillness_left > 0. {
            value = (value * 0.8).round().max(1.);
            p.set_stillness_left = 0.;
        }
        let ember = value.min(p.forge_ward);
        p.forge_ward -= ember;
        value -= ember;
        let absorbed = value.min(p.set_shield);
        p.set_shield -= absorbed;
        value -= absorbed;
        if enchant {
            value = p.enchant_absorb(value, self.time);
        }
        let before = p.character.hp;
        let taken = value.min(before);
        if taken > 0. {
            Self::interrupt_mining(p);
            Self::interrupt_picking(p);
        }
        if taken > 0. && dazed {
            p.daze = 4.;
        }
        if p.character.look.class == Class::Warrior {
            p.character.change_resource(taken * resources::RAGE_TAKEN_RATE);
        }
        p.character.hp = (p.character.hp - value).max(0.);
        p.last_hurt = self.time;
        p.hurt = 0.25;
        if enchant {
            self.enchant_incoming(session, attacker, before, dazed, taken);
        }
        let p = self.players.get_mut(&session).unwrap();
        let point = p.character.point();
        let actor = p.character.id.clone();
        let dead = p.character.hp <= 0.;
        if dead {
            p.dead_time = 0.;
            p.fallen = self.boss.fight_in(p.character.zone);
            p.alchemy_potion = None;
            p.suppress_alchemy(p.alchemy_suppressed);
            p.attack = 0.;
            p.buffs.clear();
            p.stop();
            let in_instance = self.instances.iter().any(|instance| instance.zone == p.character.zone);
            p.mark_corpse(point, in_instance);
            p.apply_death_penalty();
        }
        self.event_with(
            "hurt",
            &actor,
            point,
            value,
            false,
            json!({"enemy":enemy,"level":level}),
        );
        if dead {
            self.event_with(
                "death",
                &actor,
                point,
                0.,
                false,
                json!({"enemy":enemy,"level":level}),
            );
            self.save();
        }
    }
    fn update_bolts(&mut self) {
        let mut bolts = std::mem::take(&mut self.bolts);
        let mut warned = std::collections::HashSet::new();
        for b in &mut bolts {
            if !self
                .players
                .get(&b.owner)
                .is_some_and(|p| p.character.hp > 0.)
            {
                b.t = 1.;
                continue;
            }
            let start = Point { x: b.x, y: b.y };
            b.x += b.fx * 12. * TICK;
            b.y += b.fy * 12. * TICK;
            b.t += TICK;
            let end = Point { x: b.x, y: b.y };
            let blocked = !self.maps[b.zone].sight_clear(start, end, 0.05);
            let mut hit: Vec<_> = self
                .slimes
                .iter()
                .filter(|s| {
                    !s.dead
                        && s.zone == b.zone
                        && !b.hits.contains(&s.id)
                        && segment_distance(s.point(), start, end) < s.hit_radius() + 0.22
                        && self.maps[b.zone].sight_clear(start, s.point(), 0.05)
                })
                .map(|s| (start.distance(s.point()), s.id))
                .collect();
            hit.sort_by(|a, c| a.0.total_cmp(&c.0));
            if !b.pierce {
                hit.truncate(1);
            }
            self.cur_skill = b.skill.clone();
            for (_, id) in hit {
                b.hits.push(id);
                if b.blast > 0. {
                    // The explosion centres on the first enemy touched and hits everything near it.
                    let center = self.slimes[id].point();
                    let visible: Vec<_> = self
                        .enemies_near(b.zone, center, b.blast, &[])
                        .into_iter()
                        .filter(|&i| {
                            self.maps[b.zone].sight_clear(center, self.slimes[i].point(), 0.05)
                        })
                        .collect();
                    for near in visible {
                        self.enchant_hit(near, b.owner, b.damage, b.crit, enchanting::Hit::Skill);
                    }
                } else {
                    let source = if b.skill.is_empty() {
                        enchanting::Hit::Basic
                    } else {
                        enchanting::Hit::Skill
                    };
                    self.enchant_hit(id, b.owner, b.damage, b.crit, source);
                }
                // The client paints an impact only where an authoritative bolt actually landed.
                if !b.skill.is_empty() {
                    let actor = &self.players[&b.owner].character.id;
                    let at = self.slimes[id].point();
                    self.emit_zone(
                        b.zone,
                        json!({"type":"event","kind":"boltImpact","skill":b.skill,
                            "bolt":b.id,"actor":actor,"x":at.x,"y":at.y,"radius":b.blast}),
                    );
                }
                if !b.pierce {
                    b.t = 1.;
                }
            }
            // Only a skill's bolt hurts players: a basic ranged attack is the PvP blow of `pvp_attack`.
            if !b.skill.is_empty() && b.t < 1. {
                let mut foes: Vec<_> = self
                    .players
                    .iter()
                    .filter(|(s, p)| {
                        !b.foe_hits.contains(s)
                            && p.character.zone == b.zone
                            && segment_distance(p.character.point(), start, end)
                                < PLAYER_RADIUS + 0.22
                            && self.maps[b.zone].sight_clear(start, p.character.point(), 0.05)
                            && self.pvp_legal(b.owner, **s)
                    })
                    .map(|(s, p)| (start.distance(p.character.point()), *s))
                    .collect();
                foes.sort_by(|a, c| a.0.total_cmp(&c.0).then(a.1.cmp(&c.1)));
                if !b.pierce {
                    foes.truncate(1);
                }
                for (_, f) in foes {
                    b.foe_hits.push(f);
                    let at = self.players[&f].character.point();
                    if b.blast > 0. {
                        for near in self.foes_near(b.owner, at, b.blast, &[]) {
                            let spot = self.players[&near].character.point();
                            if self.maps[b.zone].sight_clear(at, spot, 0.05) {
                                self.pvp_hit(b.owner, near, b.damage, b.crit);
                            }
                        }
                        for near in self.enemies_near(b.zone, at, b.blast, &[]) {
                            if self.maps[b.zone].sight_clear(at, self.slimes[near].point(), 0.05) {
                                self.hit_slime(near, b.owner, b.damage, b.crit);
                            }
                        }
                    } else {
                        self.pvp_hit(b.owner, f, b.damage, b.crit);
                    }
                    let actor = &self.players[&b.owner].character.id;
                    self.emit_zone(
                        b.zone,
                        json!({"type":"event","kind":"boltImpact","skill":b.skill,
                            "bolt":b.id,"actor":actor,"x":at.x,"y":at.y,"radius":b.blast}),
                    );
                    if !b.pierce {
                        b.t = 1.;
                    }
                }
            }
            self.cur_skill.clear();
            if blocked {
                let mut clear = 0.;
                let mut solid = 1.;
                for _ in 0..12 {
                    let mid = (clear + solid) / 2.;
                    let at = Point {
                        x: start.x + (end.x - start.x) * mid,
                        y: start.y + (end.y - start.y) * mid,
                    };
                    if self.maps[b.zone].sight_clear(start, at, 0.05) {
                        clear = mid;
                    } else {
                        solid = mid;
                    }
                }
                let at = Point {
                    x: start.x + (end.x - start.x) * clear,
                    y: start.y + (end.y - start.y) * clear,
                };
                b.x = at.x;
                b.y = at.y;
                b.t = 1.;
                if warned.insert(b.owner) {
                    let actor = self.players[&b.owner].character.id.clone();
                    self.event("shotBlocked", &actor, at, 0., false);
                }
            }
        }
        bolts.retain(|b| b.t < 0.65);
        self.bolts = bolts;
    }
    fn update_drops(&mut self) {
        let mut taken = vec![];
        for i in 0..self.drops.len() {
            self.drops[i].t += TICK;
            if self.drops[i].t < 0.6 {
                continue;
            }
            let (point, zone) = (self.drops[i].point(), self.drops[i].zone);
            // The nearest hero who may take it; a party's pile is open to every member.
            let nearest = self
                .players
                .iter()
                .filter(|(_, p)| {
                    p.merc.is_none()
                        && p.guard.is_none()
                        && p.character.hp > 0.
                        && p.character.zone == zone
                        && p.character.spark_travel.is_none()
                        && self.drops[i].open_to(&p.character.id)
                })
                .map(|(&s, p)| (s, p.character.point()))
                .min_by(|a, b| point.distance(a.1).total_cmp(&point.distance(b.1)));
            let Some((session, at)) = nearest else {
                continue;
            };
            let distance = point.distance(at);
            if distance < 3. {
                // Refused loot must stay at its world position, before the magnet
                // can attach it to a fighter's feet. Recheck room without taking a turn.
                if !self.drop_has_room(i, session) {
                    self.refused_drop_notice(session);
                    continue;
                }
                let dir = point.direction(at);
                let travel = (9. * TICK).min(distance);
                let d = &mut self.drops[i];
                d.x += dir.x * travel;
                d.y += dir.y * travel;
                if distance < 0.5 {
                    taken.push((i, session));
                }
            }
        }
        let mut rewards = vec![];
        let mut spent = vec![];
        for (i, session) in taken {
            if self.collect_drop(i, session, &mut rewards) {
                spent.push(i);
            }
        }
        for i in spent {
            self.drops[i].t = 61.;
        }
        self.drops.retain(|d| d.t < 60.);
        if !rewards.is_empty() {
            self.save();
        }
        for (id, p, value, item_id, quantity, by, rarity) in rewards {
            if let Some(item_id) = item_id {
                self.emit_zone(
                    self.zone_of(&id),
                    json!({"type":"event","kind":"itemPickup","actor":id,"x":p.x,"y":p.y,
                    "item":item_id,"quantity":quantity,"name":item(&item_id).map(|i| &i.name),"by":by,"rarity":rarity}),
                );
            } else {
                self.event_with("pickup", &id, p, value as f64, false, json!({"by":by}));
            }
        }
    }
    pub async fn run(
        mut self,
        mut commands: mpsc::Receiver<Command>,
        snapshots: watch::Sender<Value>,
    ) {
        let mut interval = tokio::time::interval(std::time::Duration::from_millis(50));
        interval.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Skip);
        // With no humans online the world is unobserved: advance it at 1 Hz (enough for saves and
        // /health) instead of simulating every enemy and building a snapshot at full rate.
        let mut idle_ticks = 0u32;
        loop {
            tokio::select! {
                _=interval.tick()=>{
                    if self.humans_online()==0 {
                        idle_ticks=idle_ticks.wrapping_add(1);
                        if !idle_ticks.is_multiple_of(20) {continue;}
                    }
                    self.step();
                    if self.tick.is_multiple_of(2) || self.humans_online()==0 {snapshots.send_replace(self.snapshot());}
                }
                command=commands.recv()=>match command {
                    Some(Command::Join{session,identity,peer,reply})=>{let _=reply.send(self.join_as(session,identity,peer));}
                    Some(Command::Message{session,message})=>self.message(session,message),
                    Some(Command::Leave{session})=>self.leave(session),
                    Some(Command::Shutdown{reply})=>{self.save();let _=reply.send(());break;}
                    None=>{self.save();break;}
                }
            }
        }
    }
}
fn same_cell(a: Point, b: Point) -> bool {
    a.x.floor() == b.x.floor() && a.y.floor() == b.y.floor()
}

fn actor_blocked(point: Point, radius: f64, bodies: &[(Point, f64)]) -> bool {
    bodies
        .iter()
        .any(|(other, r)| same_cell(point, *other) || point.distance(*other) < radius + r - 1e-8)
}

fn free_actor_position(
    map: &Map,
    origin: Point,
    radius: f64,
    bodies: &[(Point, f64)],
    enemy: bool,
) -> Option<Point> {
    free_actor_position_where(map, origin, radius, bodies, enemy, |_| true)
}

/// The free spot nearest `origin` that the caller also accepts.
fn free_actor_position_where(
    map: &Map,
    origin: Point,
    radius: f64,
    bodies: &[(Point, f64)],
    enemy: bool,
    accept: impl Fn(Point) -> bool,
) -> Option<Point> {
    let clear = |mut point: Point| {
        map.collide(&mut point, radius);
        let mut checked = point;
        map.collide(&mut checked, radius);
        (point.distance(checked) < 1e-8
            && !actor_blocked(point, radius, bodies)
            && (!enemy || !map.in_city(point))
            && accept(point))
        .then_some(point)
    };
    if let Some(point) = clear(origin) {
        return Some(point);
    }
    for ring in 1_i32..=16 {
        let mut candidates = vec![];
        for dx in -ring..=ring {
            for dy in -ring..=ring {
                if dx.abs().max(dy.abs()) == ring {
                    candidates.push(Point {
                        x: origin.x.floor() + dx as f64 + 0.5,
                        y: origin.y.floor() + dy as f64 + 0.5,
                    });
                }
            }
        }
        candidates.sort_by(|a, b| origin.distance(*a).total_cmp(&origin.distance(*b)));
        if let Some(point) = candidates.into_iter().find_map(clear) {
            return Some(point);
        }
    }
    None
}

fn walk_with_actors(
    map: &Map,
    point: &mut Point,
    direction: Point,
    distance: f64,
    radius: f64,
    bodies: &[(Point, f64)],
) {
    let steps = (distance.abs() / 0.1).ceil().max(1.) as usize;
    let dx = direction.x * distance / steps as f64;
    let dy = direction.y * distance / steps as f64;
    for _ in 0..steps {
        let previous = *point;
        // Full motion first; slide along a blocked actor's tile on either axis.
        for offset in [
            Point { x: dx, y: dy },
            Point { x: dx, y: 0. },
            Point { x: 0., y: dy },
        ] {
            let mut next = previous;
            map.walk(
                &mut next,
                normalize(offset.x, offset.y),
                offset.x.hypot(offset.y),
                radius,
            );
            let clear = bodies.iter().all(|&(other, r)| {
                let min_dist = radius + r - 1e-8;
                let was_blocked =
                    same_cell(previous, other) || previous.distance(other) < min_dist;
                if was_blocked {
                    (!same_cell(next, other) && next.distance(other) >= min_dist)
                        || next.distance(other) > previous.distance(other) + 1e-8
                } else {
                    !same_cell(next, other)
                        && next.distance(other) >= min_dist
                        && segment_distance(other, previous, next) >= min_dist
                }
            });
            if clear {
                *point = next;
                break;
            }
        }
    }
}

const QUEST_LOG_FULL: &str = "Your questlog is full";

// Only called after the NPC's range, living-player and cooldown checks.
fn quest_action(character: &mut Character, quest: &Quest, action: &str) -> (String, u32, bool) {
    // Internal quest helpers (including private test shortcuts) choose the first legal class
    // reward. Network claims use quest_action_with_choice and require an explicit selection.
    let class = match character.look.class {
        Class::Warrior => "warrior",
        Class::Mage => "mage",
        Class::Assassin => "assassin",
        Class::Priest => "priest",
        Class::Hunter => "hunter",
    };
    let choice = quest
        .reward_choices
        .get(class)
        .and_then(|items| items.first())
        .map(String::as_str);
    quest_action_with_choice(character, quest, action, choice)
}

fn quest_action_with_choice(
    character: &mut Character,
    quest: &Quest,
    action: &str,
    choice: Option<&str>,
) -> (String, u32, bool) {
    let refused = |text: &str| (text.to_owned(), 0, false);
    if !quest.unlocked(character) {
        return refused("Finish the earlier quest first.");
    }
    if action == "accept"
        && quest.auto_level.is_some()
        && !character.abandoned_quests.contains(&quest.id)
    {
        return refused("This quest finds you by itself when you are ready for it.");
    }
    if action == "accept" && character.level < quest.min_level {
        return (
            format!(
                "This quest is for heroes of level {} and above. You are level {}.",
                quest.min_level, character.level
            ),
            0,
            false,
        );
    }
    let prior = character.quests.iter().position(|q| q.id == quest.id);
    match action {
        "accept" => {
            if prior.is_some_and(|i| !character.quests[i].claimed || !quest.repeatable) {
                return refused("You have already taken this quest.");
            }
            if character.quest_slots_left() == 0 {
                return refused(QUEST_LOG_FULL);
            }
            let progress = QuestProgress {
                id: quest.id.clone(),
                counts: vec![0; quest.objectives.len()],
                claimed: false,
                completions: prior.map_or(0, |i| character.quests[i].completions),
            };
            if let Some(i) = prior {
                character.quests[i] = progress;
            } else {
                character.quests.push(progress);
            }
            character.abandoned_quests.retain(|id| id != &quest.id);
            quest.sync_bring(character);
            (
                format!(
                    "Quest accepted: {}. Follow it in your journal (‹quests›).",
                    quest.title
                ),
                0,
                true,
            )
        }
        "claim" => {
            if quest.handoff_to.is_some() {
                return refused("Accept the next chapter from this questgiver to continue.");
            }
            let Some(i) = prior else {
                return refused("Accept this quest before collecting its reward.");
            };
            quest.sync_bring(character);
            if !quest.ready(&character.quests[i]) {
                return refused("Complete the objectives before collecting your reward.");
            }
            let class = match character.look.class {
                Class::Warrior => "warrior",
                Class::Mage => "mage",
                Class::Assassin => "assassin",
                Class::Priest => "priest",
                Class::Hunter => "hunter",
            };
            let choices = quest.reward_choices.get(class);
            let chosen = match (choices, choice) {
                (Some(allowed), Some(id)) if allowed.iter().any(|candidate| candidate == id) => {
                    Some(id)
                }
                (Some(_), _) => {
                    return refused("Choose one of your class rewards before claiming.");
                }
                (None, Some(_)) => return refused("This quest has no reward choice."),
                (None, None) => None,
            };
            let mut next = character.clone();
            if quest.id != raid_key::QUEST {
                quest.take_bring(&mut next);
            }
            for id in quest.reward_item.as_deref().into_iter().chain(chosen) {
                if !next.can_collect(id) {
                    return refused("Insufficient bag space");
                }
                next.add_item(id, 1);
            }
            let mut mount_note = String::new();
            if let Some(def) = quest.reward_mount.as_deref().and_then(mount_def)
                && next.grant_mount(def.id)
            {
                mount_note = format!(" You earned the {}! Press ‹mount› to mount.", def.name);
            }
            *character = next;
            character.quests[i].claimed = true;
            character.quests[i].completions = character.quests[i].completions.saturating_add(1);
            let gold = character.quest_gold(quest.reward_gold);
            character.gold = character.gold.saturating_add(gold);
            let base_xp = level_adjusted_xp(quest.reward_xp, character.level, quest.level);
            let (xp, levels) = character.reward_xp(base_xp);
            (
                format!(
                    "Quest complete: {}! +{} XP and +{}.{}",
                    quest.title,
                    xp,
                    money_text(gold),
                    quest
                        .reward_item
                        .as_deref()
                        .and_then(item)
                        .map_or(String::new(), |i| format!(" Received {}.", i.name))
                        + &chosen
                            .and_then(item)
                            .map_or(String::new(), |i| format!(" Received {}.", i.name))
                        + &mount_note
                ),
                levels,
                true,
            )
        }
        _ => refused("Unknown quest action."),
    }
}

fn segment_distance(p: Point, a: Point, b: Point) -> f64 {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let t = ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy).max(1e-12);
    p.distance(Point {
        x: a.x + dx * t.clamp(0., 1.),
        y: a.y + dy * t.clamp(0., 1.),
    })
}

#[cfg(test)]
mod tests {
    use super::wyrd_tests::{cross_portal, cross_seam};
    use super::*;
    // Fixed levels keep health, damage and XP exact; level rolls have their own tests.
    fn world() -> World {
        World::with_level_spread(Store::open(std::path::Path::new(":memory:")).unwrap(), 0)
    }
    #[test]
    fn profession_snapshot_keeps_saved_skills_and_caps_private() {
        let mut world = world();
        let (tx, _rx) = mpsc::channel(256);
        world.join(1, None, Some(Look::default()), tx).unwrap();
        let player = world.players.get_mut(&1).unwrap();
        let expected = json!({
            "fishing": {"skill": 1, "maxSkill": 600},
            "blacksmithing": {"skill": 0, "maxSkill": 600},
            "enchanting": {"skill": 0, "maxSkill": 600},
            "alchemy": {"skill": 0, "maxSkill": 600},
        });
        assert_eq!(player.snapshot()["professions"], expected);
        player.character.fishing.proficiency.skill = 329;
        player.character.blacksmithing.proficiency.skill = 387;
        player.character.enchanting.proficiency.skill = 300;
        player.character.alchemy.proficiency.skill = 527;
        player.character.enchanting.recipes.insert(crate::enchanting::Enchant::DoubleTap);
        player.character.blacksmithing.recipes.insert("smith_gear_meadowguard_gloves".into());
        player.character.alchemy.recipes.insert("alchemy_trailwind_potion".into());

        let mut other = json!({"players": [player.snapshot()]});
        let mut owner = other.clone();
        crate::visibility::filter_view(&mut owner, &player.character.id);
        let saved = &owner["players"][0]["professions"];
        assert_eq!(saved, &json!({
            "fishing": {"skill": 329, "maxSkill": 600},
            "blacksmithing": {"skill": 387, "maxSkill": 600},
            "enchanting": {"skill": 300, "maxSkill": 600},
            "alchemy": {"skill": 527, "maxSkill": 600},
        }));
        assert_eq!(owner["players"][0]["learnedRecipes"], json!({
            "enchanting": ["double_tap"],
            "blacksmithing": ["smith_gear_meadowguard_gloves"],
            "alchemy": ["alchemy_trailwind_potion"],
        }));
        crate::visibility::filter_view(&mut other, "another player");
        assert!(other["players"][0].get("professions").is_none());
        assert!(other["players"][0].get("learnedRecipes").is_none());
    }

    /// Open Greenmeadow ground: outside every camp and city, 8+ units from any scenery, 13+ from any enemy spawn.
    const OPEN_GROUND: Point = Point { x: 276., y: 226. };
    /// New heroes land on Greenmeadow's pier, which sits inside Saltby's sanctuary (nothing can hurt them there).
    /// Tests that need a hero who can be hurt stand on open ground, at an enemy spawn.
    fn off_pier(w: &mut World, session: u64) {
        let at = OPEN_GROUND;
        let c = &mut w.players.get_mut(&session).unwrap().character;
        (c.zone, c.x, c.y) = (0, at.x, at.y);
    }
    /// Puts a player on an Alderhaven townsperson (the city moved when Greenmeadow was shaped).
    fn stand_at(w: &mut World, session: u64, npc_id: &str) {
        let n = w.maps[0]
            .npcs
            .iter()
            .find(|n| n.id == npc_id)
            .unwrap_or_else(|| panic!("{npc_id} lives in Alderhaven"));
        let (x, y) = (n.x, n.y);
        let c = &mut w.players.get_mut(&session).unwrap().character;
        (c.zone, c.x, c.y) = (0, x, y);
    }
    #[test]
    fn login_notice_only_queues_successful_human_joins() {
        let mut w = world();
        assert!(w.login_notifications.is_none());
        let (queue, mut notices) = mpsc::channel(1);
        w.login_notifications = Some(queue);
        let (peer, _inbox) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), peer).unwrap();
        let notice = notices.try_recv().unwrap();
        assert_eq!(notice.id, welcome["id"]);
        assert_eq!(notice.level, 1);
        assert!(
            w.join(
                2,
                welcome["token"].as_str().map(str::to_owned),
                None,
                mpsc::channel(256).0
            )
            .is_err()
        );
        assert!(notices.try_recv().is_err());
        w.test_commands = true;
        let look = Look {
            name: "Third".into(),
            ..Look::default()
        };
        w.join(3, None, Some(look), mpsc::channel(256).0).unwrap();
        assert!(notices.try_recv().is_err());
        // A stalled sender cannot hold up a join or the next world tick.
        w.test_commands = false;
        let _ = w.login_notifications.as_ref().unwrap().try_send(notice);
        let start = std::time::Instant::now();
        let look = Look {
            name: "Fourth".into(),
            ..Look::default()
        };
        w.join(4, None, Some(look), mpsc::channel(256).0).unwrap();
        w.step();
        assert!(start.elapsed() < std::time::Duration::from_millis(500));
    }
    #[tokio::test]
    async fn login_notifies_fake_gotify_once_across_reconnects() {
        use std::sync::Arc;
        use tokio::sync::Mutex;
        type Messages = Arc<Mutex<Vec<Value>>>;
        async fn accept(
            axum::extract::State(messages): axum::extract::State<Messages>,
            axum::Json(body): axum::Json<Value>,
        ) {
            messages.lock().await.push(body);
        }
        let messages: Messages = Arc::new(Mutex::new(vec![]));
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let endpoint = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(
            axum::serve(
                listener,
                axum::Router::new()
                    .route("/message", axum::routing::post(accept))
                    .with_state(messages.clone()),
            )
            .into_future(),
        );
        let mut w = world();
        w.login_notifications = crate::notify::start(endpoint, "dummy-local-token".into());
        let welcome = w
            .join(1, None, Some(Look::default()), mpsc::channel(256).0)
            .unwrap();
        let key = welcome["token"].as_str().unwrap().to_owned();
        tokio::time::timeout(std::time::Duration::from_secs(2), async {
            while messages.lock().await.is_empty() {
                tokio::time::sleep(std::time::Duration::from_millis(10)).await;
            }
        })
        .await
        .unwrap();
        w.leave(1);
        w.join(2, Some(key.clone()), None, mpsc::channel(256).0)
            .unwrap();
        w.leave(2);
        w.test_commands = true;
        w.join(3, Some(key), None, mpsc::channel(256).0).unwrap();
        tokio::time::sleep(std::time::Duration::from_millis(50)).await;
        let received = messages.lock().await;
        assert_eq!(received.len(), 1);
        assert_eq!(received[0]["title"], "🎮 Valhalla login");
        assert_eq!(received[0]["priority"], 2);
        assert!(
            received[0]["message"]
                .as_str()
                .unwrap()
                .contains("Warrior · level 1 · Greenmeadow")
        );
    }
    #[tokio::test]
    async fn slow_gotify_cannot_hold_up_join_or_tick() {
        async fn slow() {
            tokio::time::sleep(std::time::Duration::from_secs(3)).await;
        }
        let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
        let endpoint = format!("http://{}", listener.local_addr().unwrap());
        tokio::spawn(
            axum::serve(
                listener,
                axum::Router::new().route("/message", axum::routing::post(slow)),
            )
            .into_future(),
        );
        let mut w = world();
        w.login_notifications = crate::notify::start(endpoint, "dummy-local-token".into());
        let started = std::time::Instant::now();
        w.join(1, None, Some(Look::default()), mpsc::channel(256).0)
            .unwrap();
        w.step();
        assert!(started.elapsed() < std::time::Duration::from_millis(500));
    }
    #[test]
    fn class_quest_reward_requires_a_valid_choice_and_claims_once() {
        let mut w = world();
        let q = w.maps[13]
            .quests
            .iter()
            .find(|q| q.id == "astral_welcome")
            .unwrap()
            .clone();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        let c = &mut w.players.get_mut(&1).unwrap().character;
        assert!(quest_action_with_choice(c, &q, "accept", None).2);
        c.quests.last_mut().unwrap().counts = q.objectives.iter().map(|o| o.count).collect();
        let own = q.reward_choices["warrior"][0].as_str();
        let other = q.reward_choices["mage"][0].as_str();
        let before = (c.gold, c.xp, c.quantity(own));
        assert!(!quest_action_with_choice(c, &q, "claim", None).2);
        assert!(!quest_action_with_choice(c, &q, "claim", Some(other)).2);
        assert_eq!((c.gold, c.xp, c.quantity(own)), before);
        assert!(quest_action_with_choice(c, &q, "claim", Some(own)).2);
        assert_eq!(c.quantity(own), before.2 + 1);
        assert!(!quest_action_with_choice(c, &q, "claim", Some(own)).2);
        assert_eq!(c.quantity(own), before.2 + 1);
    }
    // The zones a client knows: the file's zones, not the extra private copies of a dungeon.
    fn zone_count(w: &World) -> usize {
        w.maps.iter().filter(|m| m.template.is_none()).count()
    }
    fn join(w: &mut World, id: u64, class: Class) -> mpsc::Receiver<Value> {
        let (tx, rx) = mpsc::channel(256);
        let look = Look {
            class,
            name: format!("Hero{id}"),
            ..Look::default()
        };
        w.join(id, None, Some(look), tx).unwrap();
        rx
    }
    fn quest_interact(w: &mut World, npc: &str, offer: Option<&str>) {
        let zone = w.players[&1].character.zone;
        let n = w.maps[zone].npcs.iter().find(|n| n.id == npc).unwrap();
        w.time += 0.6;
        let here = n.position_at(w.time);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.x = here.x;
        c.y = here.y;
        w.interact(1, npc, offer);
    }

    #[test]
    fn riding_horse_requires_level_and_gold_and_uses_160_percent_speed() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.zone = 4;
        c.gold = 500_000;
        quest_interact(&mut w, "city_stable", Some("buy_mount"));
        assert!(
            !w.players[&1].character.mount_owned,
            "level gate holds even with gold"
        );
        w.players.get_mut(&1).unwrap().character.level = 50;
        w.players.get_mut(&1).unwrap().character.gold = 499_999;
        quest_interact(&mut w, "city_stable", Some("buy_mount"));
        assert!(
            !w.players[&1].character.mount_owned,
            "price is authoritative"
        );
        w.players.get_mut(&1).unwrap().character.gold = 500_000;
        quest_interact(&mut w, "city_stable", Some("buy_mount"));
        assert!(w.players[&1].character.mount_owned);
        assert_eq!(w.players[&1].character.gold, 0);
        w.message(1, ClientMessage::Mount { mounted: true });
        assert!(w.players[&1].character.mounted, "city riding is allowed");
        let start = w.maps[0].spawn;
        let p = w.players.get_mut(&1).unwrap();
        p.character.zone = 0;
        p.character.x = start.x;
        p.character.y = start.y;
        w.message(1, ClientMessage::Input { dx: 1., dy: 0. });
        w.update_player(1);
        let fast = w.players[&1].character.x - start.x;
        let p = w.players.get_mut(&1).unwrap();
        p.character.x = start.x;
        p.character.y = start.y;
        p.character.mounted = false;
        w.update_player(1);
        let normal = w.players[&1].character.x - start.x;
        assert!(
            normal > 0. && (fast / normal - 1.6).abs() < 1e-6,
            "{fast} versus {normal}"
        );
        w.message(1, ClientMessage::Mount { mounted: true });
        w.start_attack(1);
        assert!(!w.players[&1].character.mounted, "combat dismounts");
        let glacier_gate = w.maps[2]
            .portals
            .iter()
            .find(|gate| gate.to == 4)
            .unwrap()
            .clone();
        let p = w.players.get_mut(&1).unwrap();
        p.character.zone = 2;
        p.character.x = glacier_gate.x;
        p.character.y = glacier_gate.y;
        // Walkway gates require outward intent, even when placed on their centre.
        let side = glacier_gate.walk.unwrap();
        p.input = Point {
            x: f64::from(side[0]),
            y: f64::from(side[1]),
        };
        p.moving = true;
        p.portal_at = -99.;
        p.combat_left = 0.;
        w.message(1, ClientMessage::Mount { mounted: true });
        w.use_portal(1);
        assert_eq!(w.players[&1].character.zone, 4);
        assert!(
            w.players[&1].character.mounted,
            "outdoor and city gates keep the horse"
        );
        let dungeon_gate = w.maps[4]
            .portals
            .iter()
            .find(|gate| gate.to == 5)
            .unwrap()
            .clone();
        let p = w.players.get_mut(&1).unwrap();
        p.character.x = dungeon_gate.x;
        p.character.y = dungeon_gate.y;
        p.portal_at = -99.;
        w.use_portal(1);
        assert!(w.is_instance(w.players[&1].character.zone));
        assert!(
            !w.players[&1].character.mounted,
            "private dungeon gates dismount"
        );
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert!(
            w.players[&1].character.mount_owned,
            "ownership survives a login"
        );
        assert!(
            !w.players[&1].character.mounted,
            "combat dismount survives a login"
        );
    }

    #[test]
    fn several_mounts_are_owned_selected_and_ridden_authoritatively() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        assert!(c.mounts.is_empty() && !c.mount_owned);
        assert!(!c.grant_mount("dragon"), "unknown mounts are refused");
        assert!(
            c.select_mount("raptor").is_err(),
            "an unowned mount cannot be chosen"
        );
        assert!(c.grant_mount("horse") && c.grant_mount("raptor"));
        assert!(!c.grant_mount("raptor"), "a mount is owned once");
        assert_eq!(
            (c.mounts.clone(), c.mount.as_str()),
            (vec!["horse".to_string(), "raptor".into()], "horse")
        );

        w.message(
            1,
            ClientMessage::SelectMount {
                mount: "gryphon".into(),
            },
        );
        assert_eq!(
            w.players[&1].character.mount, "horse",
            "refusal changes nothing"
        );
        w.message(
            1,
            ClientMessage::SelectMount {
                mount: "raptor".into(),
            },
        );
        assert_eq!(w.players[&1].character.mount, "raptor");
        let snap = w.players[&1].snapshot();
        assert_eq!(snap["mount"], "raptor");
        assert_eq!(snap["mounts"], json!(["horse", "raptor"]));
        assert_eq!(snap["mountOwned"], true);

        w.message(1, ClientMessage::Mount { mounted: true });
        assert!(w.players[&1].character.mounted);
        let start = w.maps[0].spawn;
        let ride = |w: &mut World| {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = 0;
            p.character.x = start.x;
            p.character.y = start.y;
            w.message(1, ClientMessage::Input { dx: 1., dy: 0. });
            w.update_player(1);
            w.players[&1].character.x - start.x
        };
        let raptor = ride(&mut w);
        w.message(
            1,
            ClientMessage::SelectMount {
                mount: "horse".into(),
            },
        );
        assert!(
            w.players[&1].character.mounted,
            "swapping keeps the rider up"
        );
        let horse = ride(&mut w);
        assert!(
            raptor > 0. && (raptor / horse - 1.).abs() < 1e-9,
            "one speed for every mount"
        );
        w.players.get_mut(&1).unwrap().character.mounted = false;
        let walk = ride(&mut w);
        assert!(
            (raptor / walk - MOUNT_SPEED).abs() < 1e-6,
            "{raptor} versus {walk}"
        );
    }

    #[test]
    fn cinderlord_credits_nearby_living_contributors_only_for_the_group_quest() {
        // contributor 2 is valid, 3 never hits, 4 is dead, 5 is far away, 6 is in another zone.
        let mut w = world();
        let id = w
            .slimes
            .iter()
            .position(|s| s.kind == "cinderlord")
            .unwrap();
        let point = w.slimes[id].point();
        let q = w.maps[1]
            .quests
            .iter()
            .find(|q| q.id == "crags_cinderlord")
            .unwrap()
            .clone();
        let _receivers: Vec<_> = (1..=6)
            .map(|session| join(&mut w, session, Class::Warrior))
            .collect();
        for session in 1..=6 {
            let c = &mut w.players.get_mut(&session).unwrap().character;
            c.zone = 1;
            c.x = point.x + 2.;
            c.y = point.y;
            assert!(quest_action(c, &q, "accept").2);
            c.quests.push(QuestProgress {
                id: "crags_bounty".into(),
                counts: vec![0],
                ..Default::default()
            });
            if session != 3 {
                w.hit_slime(id, session, 1., false);
            }
        }
        w.players.get_mut(&4).unwrap().character.hp = 0.;
        w.players.get_mut(&5).unwrap().character.x = point.x - 20.;
        w.players.get_mut(&6).unwrap().character.zone = 0;
        let finishing_blow = w.slimes[id].max_hp;
        w.hit_slime(id, 1, finishing_blow, false);
        for session in 1..=6 {
            let c = &w.players[&session].character;
            assert_eq!(
                c.quests[0].counts,
                vec![u32::from(session <= 2)],
                "session {session}"
            );
            assert_eq!(
                c.quests[1].counts,
                vec![u32::from(session == 1)],
                "ordinary bounty stays killer-only"
            );
            assert_eq!(c.kills, u32::from(session == 1));
        }
        assert_eq!(w.slimes[id].respawn, 180.);
        assert!(w.slimes[id].elite);
        assert!(
            w.drops
                .iter()
                .all(|d| d.owner == w.players[&1].character.id)
        );
        w.hit_slime(id, 2, 10000., false);
        assert_eq!(w.players[&2].character.quests[0].counts, vec![1]);
        w.slimes[id].respawn = TICK;
        w.update_slime(id);
        assert!(!w.slimes[id].dead && w.slimes[id].contributors.is_empty());
    }

    #[test]
    fn cinderlord_evade_clears_contributors_and_restores_all_health() {
        let mut w = world();
        let id = w
            .slimes
            .iter()
            .position(|s| s.kind == "cinderlord")
            .unwrap();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.hit_slime(id, 1, 500., false);
        assert_eq!(w.slimes[id].contributors.len(), 1);
        w.slimes[id].state = "return".into();
        w.update_slime(id);
        assert!(w.slimes[id].contributors.is_empty());
        assert_eq!(w.slimes[id].hp, w.slimes[id].max_hp);
    }

    #[test]
    fn quest_bag_space_refusal_is_atomic_for_handins_and_multiple_rewards() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let mut q = w.maps[1]
            .quests
            .iter()
            .find(|q| q.id == "crags_cinderlord")
            .unwrap()
            .clone();
        let rewards: Vec<String> = ITEMS
            .iter()
            .filter(|i| is_gear(i) && !i.starter && i.class == Some(Class::Warrior))
            .take(2)
            .map(|i| i.id.clone())
            .collect();
        q.requires = None;
        q.objectives = vec![QuestObjective {
            kind: "bring".into(),
            target: "slime_gel".into(),
            count: 1,
            drop_chance: None,
        }];
        q.reward_item = Some(rewards[0].clone());
        q.reward_choices
            .insert("warrior".into(), vec![rewards[1].clone()]);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.quests.push(QuestProgress {
            id: q.id.clone(),
            counts: vec![1],
            claimed: false,
            completions: 0,
        });
        c.add_item("slime_gel", 1);
        for i in ITEMS.iter().filter(|i| i.kind == "material") {
            if c.bag_used() >= c.bag_capacity() {
                break;
            }
            if c.quantity(&i.id) == 0 {
                c.add_item(&i.id, 1);
            }
        }
        let before = serde_json::to_value(&*c).unwrap();
        let refusal = quest_action_with_choice(c, &q, "claim", Some(&rewards[1]));
        assert_eq!(refusal.0, "Insufficient bag space");
        assert!(!refusal.2);
        assert_eq!(
            serde_json::to_value(&*c).unwrap(),
            before,
            "no XP, gold, hand-in, item or quest-state changes"
        );
        let free = c
            .inventory
            .iter()
            .find(|s| s.item != "slime_gel" && item(&s.item).unwrap().kind == "material")
            .unwrap()
            .item
            .clone();
        c.inventory.retain(|s| s.item != free);
        assert!(quest_action_with_choice(c, &q, "claim", Some(&rewards[1])).2);
        assert_eq!(c.quantity("slime_gel"), 0);
        assert_eq!(c.quantity(&rewards[0]), 1);
        assert_eq!(c.quantity(&rewards[1]), 1);
        let before = serde_json::to_value(&*c).unwrap();
        assert!(!quest_action_with_choice(c, &q, "claim", Some(&rewards[1])).2);
        assert_eq!(serde_json::to_value(&*c).unwrap(), before);
    }

    #[test]
    fn cinderlord_gear_reward_checks_capacity_and_is_saved_once() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(4096);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        w.players.get_mut(&1).unwrap().character.zone = 1;
        quest_interact(
            &mut w,
            "crags_captain",
            Some("quest:accept:crags_cinderlord"),
        );
        let q = w.maps[1]
            .quests
            .iter()
            .find(|q| q.id == "crags_cinderlord")
            .unwrap()
            .clone();
        let reward = q.reward_item.as_deref().unwrap();
        assert_eq!(item(reward).unwrap().rarity, "rare");
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.quests.iter_mut().find(|p| p.id == q.id).unwrap().counts = vec![1];
        for i in ITEMS.iter().filter(|i| i.kind == "material") {
            if c.bag_used() == c.bag_capacity() {
                break;
            }
            c.add_item(&i.id, 1);
        }
        assert_eq!(c.bag_used(), c.bag_capacity());
        let before = serde_json::to_value(&*c).unwrap();
        assert!(quest_action(c, &q, "claim").0 == "Insufficient bag space");
        assert_eq!(serde_json::to_value(&*c).unwrap(), before);
        let free = c
            .inventory
            .iter()
            .find(|s| item(&s.item).unwrap().kind == "material")
            .unwrap()
            .item
            .clone();
        c.inventory.retain(|s| s.item != free);
        let gold = c.gold;
        quest_interact(
            &mut w,
            "crags_captain",
            Some("quest:claim:crags_cinderlord"),
        );
        let saved = w.store.load(&token).unwrap().unwrap();
        assert_eq!(saved.quantity(reward), 1);
        assert_eq!(saved.gold, gold + saved.quest_gold(q.reward_gold));
        assert!(
            saved
                .quests
                .iter()
                .any(|p| p.id == q.id && p.claimed && p.completions == 1)
        );
        quest_interact(
            &mut w,
            "crags_captain",
            Some("quest:claim:crags_cinderlord"),
        );
        assert_eq!(w.players[&1].character.quantity(reward), 1);
        assert_eq!(w.players[&1].character.gold, saved.gold);
    }



    #[test]
    fn gloomroot_credits_every_nearby_contributor_pays_a_blue_ring_and_resets_whole() {
        let mut w = world();
        let id = w.slimes.iter().position(|s| s.kind == "gloomroot").unwrap();
        let point = w.slimes[id].point();
        let q = w.maps[3]
            .quests
            .iter()
            .find(|q| q.id == "fen_gloomroot")
            .unwrap()
            .clone();
        assert!(q.group && q.level == 20);
        assert_eq!(q.reward_xp, xp_to_level(20) / 10);
        let reward = q.reward_item.as_deref().unwrap();
        assert_eq!(item(reward).unwrap().rarity, "rare", "a blue piece");
        assert!(
            item(reward).unwrap().class.is_none(),
            "wearable by every class"
        );
        assert_eq!(item(reward).unwrap().required_level, 20);
        // sessions 1-5 contribute and stand close; 6 contributes from far away; 7 never hits.
        let _receivers: Vec<_> = (1..=7)
            .map(|session| join(&mut w, session, Class::Warrior))
            .collect();
        for session in 1..=7 {
            let c = &mut w.players.get_mut(&session).unwrap().character;
            c.zone = 3;
            c.x = point.x + 2.;
            c.y = point.y;
            c.quests.push(QuestProgress {
                id: "fen_hydra".into(),
                claimed: true,
                completions: 1,
                ..Default::default()
            });
            assert!(quest_action(c, &q, "accept").2, "session {session}");
            if session != 7 {
                w.hit_slime(id, session, 1., false);
            }
        }
        w.players.get_mut(&6).unwrap().character.x = point.x - 20.;
        w.hit_slime(id, 1, 1e9, false);
        for session in 1..=7 {
            let c = &w.players[&session].character;
            let progress = c.quests.iter().find(|p| p.id == "fen_gloomroot").unwrap();
            assert_eq!(
                progress.counts,
                vec![u32::from(session <= 5)],
                "session {session}"
            );
        }
        assert_eq!(w.slimes[id].respawn, 300.);
        assert!(w.slimes[id].elite);
        // The reward is the same guaranteed piece for each of the five, and a full claim saves it.
        for session in 1..=5 {
            let c = &mut w.players.get_mut(&session).unwrap().character;
            let (text, _, changed) = quest_action(c, &q, "claim");
            assert!(changed, "{text}");
            assert_eq!(c.quantity(reward), 1);
        }
        // Evading restores every point of health and forgets who helped.
        w.slimes[id].respawn = TICK;
        w.update_slime(id);
        w.hit_slime(id, 1, 5000., false);
        assert_eq!(w.slimes[id].contributors.len(), 1);
        w.slimes[id].state = "return".into();
        w.update_slime(id);
        assert!(w.slimes[id].contributors.is_empty());
        assert_eq!(w.slimes[id].hp, w.slimes[id].max_hp);
    }

    fn dialogue_notice(rx: &mut mpsc::Receiver<Value>) -> String {
        std::iter::from_fn(|| rx.try_recv().ok())
            .filter(|v| v["type"] == "dialogue")
            .last()
            .map_or_else(String::new, |v| {
                v["notice"].as_str().unwrap_or("").to_owned()
            })
    }
    fn mercs_of(w: &World) -> Vec<&Player> {
        w.players.values().filter(|p| p.merc.is_some()).collect()
    }
    fn at_giver(w: &mut World, zone: usize, npc: &str) {
        let n = w.maps[zone].npcs.iter().find(|n| n.id == npc).unwrap();
        let here = n.position_at(w.time);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.zone = zone;
        c.x = here.x;
        c.y = here.y;
    }
    fn hire(
        w: &mut World,
        rx: &mut mpsc::Receiver<Value>,
        zone: usize,
        npc: &str,
        class: &str,
    ) -> String {
        at_giver(w, zone, npc);
        w.time += 0.6;
        w.interact(1, npc, Some(&format!("merc_{class}")));
        dialogue_notice(rx)
    }

    #[test]
    fn old_tusker_is_a_two_player_group_quest_with_one_hired_companion() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let q = w.maps[0]
            .quests
            .iter()
            .find(|q| q.id == "fold_tusker")
            .unwrap();
        assert!(q.group);
        assert_eq!(q.recommended_players, 2);
        let tusker = w.slimes.iter().find(|s| s.kind == "oldtusker").unwrap();
        assert_eq!(tusker.max_hp, 1000.);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 5;
            c.gold = mercs::merc_price(5) * 3;
            c.quests.push(QuestProgress {
                id: "fold_strays".into(),
                claimed: true,
                completions: 1,
                ..Default::default()
            });
        }
        at_giver(&mut w, 0, "fold_hild");
        w.time += 0.6;
        w.interact(1, "fold_hild", Some("quest:accept:fold_tusker"));
        drain(&mut rx);
        let text = hire(&mut w, &mut rx, 0, "fold_hild", "priest");
        assert!(text.contains("Merc Priest joins your party"), "{text}");
        let gold = w.players[&1].character.gold;
        let text = hire(&mut w, &mut rx, 0, "fold_hild", "mage");
        assert!(text.contains("wants 2 fighters"), "{text}");
        assert_eq!(mercs_of(&w).len(), 1);
        assert_eq!(w.players[&1].character.gold, gold);
    }

    #[test]
    fn a_giver_hires_mercenaries_only_for_the_active_group_quest_against_gold_and_party_room() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        w.players.get_mut(&1).unwrap().character.level = 10;
        // No quest taken yet.
        let text = hire(&mut w, &mut rx, 1, "crags_captain", "mage");
        assert!(text.contains("Take this elite quest first"), "{text}");
        assert!(mercs_of(&w).is_empty());
        at_giver(&mut w, 1, "crags_captain");
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
        drain(&mut rx);
        // Too poor.
        let text = hire(&mut w, &mut rx, 1, "crags_captain", "mage");
        assert!(text.contains("4 silver"), "{text}");
        w.players.get_mut(&1).unwrap().character.gold = 600;
        let text = hire(&mut w, &mut rx, 1, "crags_captain", "mage");
        assert!(text.contains("Merc Mage joins your party"), "{text}");
        let merc = mercs_of(&w)[0];
        assert_eq!(
            (
                merc.character.look.class,
                merc.character.level,
                merc.character.look.name.as_str()
            ),
            (Class::Mage, 10, "Merc Mage")
        );
        assert!(merc.character.hp > 0. && merc.character.attributes.intellect > 0);
        assert_eq!(w.players[&1].character.gold, 200);
        let owner = w.players[&1].character.id.clone();
        assert_eq!(
            w.party_mates(&owner).len(),
            2,
            "the mercenary is in the party"
        );
        // A two-player quest is full at two.
        let text = hire(&mut w, &mut rx, 1, "crags_captain", "warrior");
        assert!(text.contains("wants 2 fighters"), "{text}");
        assert_eq!((w.players[&1].character.gold, mercs_of(&w).len()), (200, 1));
        // The mercenary is not a player: not counted online, not in the who list, not saved.
        assert_eq!(w.snapshot()["online"], 1);
        let merc_id = mercs_of(&w)[0].character.id.clone();
        w.save();
        assert!(w.store.summary(&merc_id).is_none());
        // Dismissal ends the party and the contract.
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("merc_dismiss"));
        assert!(dialogue_notice(&mut rx).contains("ended"));
        assert!(mercs_of(&w).is_empty());
        assert_eq!(w.players[&1].character.gold, 200, "no refund on dismissal");
        assert_eq!(w.party_mates(&owner).len(), 1);
        // Another giver's offers do nothing for this quest.
        let text = hire(&mut w, &mut rx, 1, "crags_scout", "mage");
        assert!(text.is_empty() || !text.contains("joins"), "{text}");
    }

    #[test]
    fn the_five_player_quest_lets_you_pick_the_four_classes_and_fills_only_the_empty_seats() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 20;
            c.gold = mercs::merc_price(20) * 8;
            c.quests.push(QuestProgress {
                id: "fen_hydra".into(),
                claimed: true,
                completions: 1,
                ..Default::default()
            });
        }
        at_giver(&mut w, 3, "fen_reeve");
        w.time += 0.6;
        w.interact(1, "fen_reeve", Some("quest:accept:fen_gloomroot"));
        drain(&mut rx);
        for class in ["priest", "mage", "hunter", "warrior"] {
            let text = hire(&mut w, &mut rx, 3, "fen_reeve", class);
            assert!(text.contains("joins your party"), "{class}: {text}");
        }
        let mut classes: Vec<_> = mercs_of(&w)
            .iter()
            .map(|p| p.character.look.class)
            .collect();
        classes.sort_by_key(|c| format!("{c:?}"));
        assert_eq!(
            classes,
            vec![Class::Hunter, Class::Mage, Class::Priest, Class::Warrior]
        );
        assert_eq!(w.players[&1].character.gold, mercs::merc_price(20) * 4);
        let text = hire(&mut w, &mut rx, 3, "fen_reeve", "priest");
        assert!(text.contains("wants 5 fighters"), "{text}");
        // Two of one class get distinct names.
        w.time += 0.6;
        w.interact(1, "fen_reeve", Some("merc_dismiss"));
        drain(&mut rx);
        hire(&mut w, &mut rx, 3, "fen_reeve", "warrior");
        hire(&mut w, &mut rx, 3, "fen_reeve", "warrior");
        let mut names: Vec<_> = mercs_of(&w)
            .iter()
            .map(|p| p.character.look.name.clone())
            .collect();
        names.sort();
        assert_eq!(names, vec!["Merc Warrior", "Merc Warrior 2"]);
    }

    #[test]
    fn a_hirer_with_a_party_rents_only_the_remaining_seats() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let _rx2 = join(&mut w, 2, Class::Mage);
        let _rx3 = join(&mut w, 3, Class::Priest);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 20;
            c.gold = mercs::merc_price(20) * 8;
            c.quests.push(QuestProgress {
                id: "fen_hydra".into(),
                claimed: true,
                completions: 1,
                ..Default::default()
            });
        }
        // Players 1, 2 and 3 form a party of three.
        let ids: Vec<String> = (1..=3)
            .map(|s| w.players[&s].character.id.clone())
            .collect();
        let first = w.players[&1].character.clone();
        w.party_add_mercenary(&ids[0], &w.players[&2].character.clone())
            .unwrap();
        w.party_add_mercenary(&ids[0], &w.players[&3].character.clone())
            .unwrap();
        assert_eq!(w.party_mates(&first.id).len(), 3);
        at_giver(&mut w, 3, "fen_reeve");
        w.time += 0.6;
        w.interact(1, "fen_reeve", Some("quest:accept:fen_gloomroot"));
        drain(&mut rx);
        assert!(hire(&mut w, &mut rx, 3, "fen_reeve", "hunter").contains("joins"));
        assert!(hire(&mut w, &mut rx, 3, "fen_reeve", "mage").contains("joins"));
        let text = hire(&mut w, &mut rx, 3, "fen_reeve", "priest");
        assert!(text.contains("already has 5"), "{text}");
        assert_eq!(mercs_of(&w).len(), 2);
        assert_eq!(w.players[&1].character.gold, mercs::merc_price(20) * 6);
    }

    #[test]
    fn mercenaries_leave_with_their_hirer_when_the_party_breaks_and_when_the_group_objective_is_ready()
     {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 10;
            c.gold = 2000;
        }
        let owner = w.players[&1].character.id.clone();
        let start = |w: &mut World, rx: &mut mpsc::Receiver<Value>| {
            at_giver(w, 1, "crags_captain");
            w.time += 0.6;
            w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
            drain(rx);
            assert!(hire(w, rx, 1, "crags_captain", "priest").contains("joins"));
        };
        start(&mut w, &mut rx);
        // Leaving the party ends the contract on the next tick.
        w.leave_party(&owner);
        w.step();
        assert!(mercs_of(&w).is_empty());
        // Completing the objective does too, before returning to claim the reward.
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .quests
            .retain(|q| q.id != "crags_cinderlord");
        start(&mut w, &mut rx);
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .quests
            .iter_mut()
            .find(|q| q.id == "crags_cinderlord")
            .unwrap()
            .counts = vec![1];
        w.step();
        assert!(
            mercs_of(&w).is_empty(),
            "completion ended the contract before claim"
        );
        let purse = w.players[&1].character.gold;
        assert!(hire(&mut w, &mut rx, 1, "crags_captain", "mage").contains("already complete"));
        assert_eq!(w.players[&1].character.gold, purse);
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("quest:claim:crags_cinderlord"));
        drain(&mut rx);
        assert!(
            w.players[&1]
                .character
                .quests
                .iter()
                .any(|q| q.id == "crags_cinderlord" && q.claimed)
        );
        assert!(mercs_of(&w).is_empty());
        // And the hirer leaving the world takes them along.
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .quests
            .retain(|q| q.id != "crags_cinderlord");
        start(&mut w, &mut rx);
        w.leave(1);
        assert!(mercs_of(&w).is_empty() && w.players.is_empty());
        assert_eq!(w.party_mates(&owner).len(), 1);
    }

    #[test]
    fn a_mercenary_follows_fights_the_hirers_target_and_everything_it_earns_is_the_hirers() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 10;
            c.gold = 600;
        }
        for s in w.slimes.iter_mut() {
            s.dead = true;
            s.respawn = 10000.;
        }
        assert!(
            hire(&mut w, &mut rx, 1, "crags_captain", "warrior").contains("Take this elite quest")
        );
        at_giver(&mut w, 1, "crags_captain");
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
        drain(&mut rx);
        assert!(hire(&mut w, &mut rx, 1, "crags_captain", "warrior").contains("joins"));
        let merc = *w.players.iter().find(|(_, p)| p.merc.is_some()).unwrap().0;
        // It keeps to its hirer: walk the hirer away and the mercenary catches up.
        let far = {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.x += 12.;
            c.point()
        };
        for _ in 0..200 {
            w.step();
        }
        let d = w.players[&merc].character.point().distance(far);
        assert!(d < 4., "the mercenary follows: {d}");
        // Taking the hirer through a gate carries it along.
        w.players.get_mut(&1).unwrap().character.zone = 0;
        w.players.get_mut(&1).unwrap().character.x = 36.;
        w.players.get_mut(&1).unwrap().character.y = 60.;
        w.step();
        assert_eq!(w.players[&merc].character.zone, 0);
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.players.get_mut(&1).unwrap().character.x = 44.;
        w.players.get_mut(&1).unwrap().character.y = 80.;
        w.step();
        // A wisp attacks the hirer: the mercenary fights it even though the hirer chose no target.
        let wisp = w.slimes.iter().position(|s| s.kind == "wisp").unwrap();
        {
            let p = w.players[&1].character.point();
            let s = &mut w.slimes[wisp];
            s.dead = false;
            s.hp = 1_000_000.;
            s.max_hp = 1_000_000.;
            s.x = p.x + 3.;
            s.y = p.y;
            s.zone = 1;
            s.target = Some(1);
        }
        let before = w.slimes[wisp].hp;
        for _ in 0..100 {
            w.step();
            w.slimes[wisp].target = Some(1);
        }
        assert!(
            w.slimes[wisp].hp < before,
            "the mercenary attacked the wisp"
        );
        assert_eq!(w.players[&merc].target, Some(wisp));
        // Its kill pays the hirer: XP, a kill, the quest credit and the loot owner.
        let owner = w.players[&1].character.id.clone();
        let xp = (w.players[&1].character.level, w.players[&1].character.xp);
        w.slimes[wisp].hp = 1.;
        w.hit_slime(wisp, merc, 1000., false);
        assert!(w.slimes[wisp].dead);
        let hirer = &w.players[&1].character;
        assert_eq!(hirer.kills, 1);
        assert!((hirer.level, hirer.xp) > xp, "the hirer got the XP");
        assert_eq!(w.players[&merc].character.kills, 0);
        assert!(w.drops.iter().all(|d| d.owner == owner));
        assert!(!w.drops.is_empty());
    }

    #[test]
    fn a_priest_mercenary_mends_a_wounded_hirer_and_attackers_choose_among_mercenaries_too() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 20;
            c.gold = mercs::merc_price(20) * 2;
            c.zone = 1;
        }
        for s in w.slimes.iter_mut() {
            s.dead = true;
            s.respawn = 10000.;
        }
        at_giver(&mut w, 1, "crags_captain");
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
        drain(&mut rx);
        assert!(hire(&mut w, &mut rx, 1, "crags_captain", "priest").contains("joins"));
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.hp = p.character.max_hp() * 0.3;
            p.last_hurt = 1.0e9;
        }
        let low = w.players[&1].character.hp;
        for _ in 0..60 {
            w.step();
            w.players.get_mut(&1).unwrap().last_hurt = 1.0e9;
        }
        let now = w.players[&1].character.hp;
        // Natural regeneration is off (recent hurt); only a mend can have raised it.
        assert!(
            now > low + 10.,
            "the priest mended the hirer: {low} -> {now}"
        );
    }

    #[test]
    fn a_hired_party_beats_the_cinderlord_where_a_lone_hero_cannot() {
        // The hirer plays like the other balance tests; the single mercenary is the server's own AI.
        for (hired, expect_win) in [(false, false), (true, true)] {
            let mut w = world();
            w.rng = 11;
            let mut receivers = [join(&mut w, 1, Class::Warrior)];
            let id = w
                .slimes
                .iter()
                .position(|s| s.kind == "cinderlord")
                .unwrap();
            let point = w.slimes[id].point();
            // These tests check fight mechanics (credit, hiring, survival), so they fight the original 2,400 HP / 180 damage
            // Cinderlord. Its real difficulty is checked by `solo_elite_tests` and `world/elite-power.txt`.
            w.slimes[id].max_hp = 2400.;
            w.slimes[id].hp = 2400.;
            w.slimes[id].damage = 180.;
            for s in w.slimes.iter_mut().filter(|s| s.id != id) {
                s.dead = true;
                s.respawn = 10000.;
            }
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.zone = 1;
                c.x = point.x - 2.;
                c.y = point.y;
                c.level = 10;
                c.gold = 500;
                c.hp = c.max_hp();
                c.attributes.strength = 20;
                c.attributes.accuracy = 7;
                c.add_item("health_potion", 1);
            }
            at_giver(&mut w, 1, "crags_captain");
            w.time += 0.6;
            w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
            if hired {
                w.time += 0.6;
                w.interact(1, "crags_captain", Some("merc_warrior"));
                assert_eq!(mercs_of(&w).len(), 1);
            }
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.x = point.x - 2.;
                c.y = point.y;
            }
            for p in w.players.values_mut().filter(|p| p.merc.is_some()) {
                p.character.x = point.x + 2.;
                p.character.y = point.y;
            }
            w.message(1, ClientMessage::Target { id });
            for _ in 0..(150. / TICK) as usize {
                if w.players[&1].character.hp > 0. {
                    let aim = w.players[&1]
                        .character
                        .point()
                        .direction(w.slimes[id].point());
                    for skill in ["battlecry", "shieldwall", "cleave", "whirlwind"] {
                        w.use_skill(1, skill, aim);
                    }
                    let c = &w.players[&1].character;
                    if c.hp <= c.max_hp() - 100. {
                        w.use_item(1, "health_potion");
                    }
                }
                w.step();
                for rx in receivers.iter_mut() {
                    while rx.try_recv().is_ok() {}
                }
                if w.slimes[id].dead || w.players.is_empty() {
                    break;
                }
            }
            assert_eq!(
                w.slimes[id].dead, expect_win,
                "hired {hired}: enemy HP {} of {}",
                w.slimes[id].hp, w.slimes[id].max_hp
            );
            if expect_win {
                assert_eq!(
                    w.players[&1]
                        .character
                        .quests
                        .iter()
                        .find(|q| q.id == "crags_cinderlord")
                        .unwrap()
                        .counts,
                    vec![1],
                    "the hirer gets the quest credit"
                );
            }
        }
    }

    #[test]
    fn four_mercenaries_take_the_gloomroot_faster_than_two() {
        // The hirer is a trained level-20 warrior; the four seats are the server's AI: a warrior, a priest, a mage and a hunter.
        let mut outcomes = Vec::new();
        for classes in [
            vec!["warrior", "priest", "mage", "hunter"],
            vec!["warrior", "priest"],
        ] {
            let mut w = world();
            w.rng = 5;
            let mut receivers = [join(&mut w, 1, Class::Warrior)];
            let id = w.slimes.iter().position(|s| s.kind == "gloomroot").unwrap();
            let point = w.slimes[id].point();
            for s in w.slimes.iter_mut().filter(|s| s.id != id) {
                s.dead = true;
                s.respawn = 10000.;
            }
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.level = 20;
                c.gold = 5000;
                c.attributes.strength = 40;
                c.attributes.stamina = 10;
                c.attributes.accuracy = 7;
                c.add_item("health_potion", 1);
                c.quests.push(QuestProgress {
                    id: "fen_hydra".into(),
                    claimed: true,
                    completions: 1,
                    ..Default::default()
                });
            }
            at_giver(&mut w, 3, "fen_reeve");
            w.time += 0.6;
            w.interact(1, "fen_reeve", Some("quest:accept:fen_gloomroot"));
            for class in &classes {
                w.time += 0.6;
                w.interact(1, "fen_reeve", Some(&format!("merc_{class}")));
            }
            assert_eq!(mercs_of(&w).len(), classes.len());
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.x = point.x - 3.;
                c.y = point.y;
                c.hp = c.max_hp();
            }
            for (i, p) in w
                .players
                .values_mut()
                .filter(|p| p.merc.is_some())
                .enumerate()
            {
                p.character.x = point.x + 2. + i as f64;
                p.character.y = point.y + 2.;
            }
            w.message(1, ClientMessage::Target { id });
            let mut deaths = 0;
            for _ in 0..(300. / TICK) as usize {
                if w.players[&1].character.hp > 0. {
                    let aim = w.players[&1]
                        .character
                        .point()
                        .direction(w.slimes[id].point());
                    for skill in [
                        "battlecry",
                        "shieldwall",
                        "cleave",
                        "whirlwind",
                        "charge",
                        "groundslam",
                    ] {
                        w.use_skill(1, skill, aim);
                    }
                    let c = &w.players[&1].character;
                    if c.hp <= c.max_hp() - 100. {
                        w.use_item(1, "health_potion");
                    }
                }
                w.step();
                for rx in receivers.iter_mut() {
                    while rx.try_recv().is_ok() {}
                }
                deaths = deaths.max(w.players.values().filter(|p| p.character.hp <= 0.).count());
                if w.slimes[id].dead {
                    break;
                }
            }
            if w.slimes[id].dead {
                assert_eq!(
                    w.players[&1]
                        .character
                        .quests
                        .iter()
                        .find(|q| q.id == "fen_gloomroot")
                        .unwrap()
                        .counts,
                    vec![1],
                    "the hirer is credited, whoever landed the blow"
                );
            }
            outcomes.push((w.slimes[id].dead, w.time, deaths, w.slimes[id].hp));
        }
        let (five, three) = (outcomes[0], outcomes[1]);
        assert!(five.0 && five.2 <= 3, "five: {five:?}");
        assert!(
            !three.0 || three.1 > five.1 * 1.25,
            "the smaller party is slower: five {five:?}, three {three:?}"
        );
    }

    #[test]
    fn a_tiered_vendor_sells_the_best_tier_for_the_buyers_level_and_a_potion_needs_its_level() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Mage);
        let buy = |w: &mut World, rx: &mut mpsc::Receiver<Value>, level: u32, gold: u32| {
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.level = level;
                c.gold = gold;
            }
            quest_interact(w, "apothecary", Some("buy_health_potion"));
            dialogue_notice(rx)
        };
        // Level 1: the original potion, at the catalog price.
        let first = item("health_potion").unwrap().price;
        let text = buy(&mut w, &mut rx, 1, 100);
        assert_eq!(text, "Bought Health Potion.");
        assert_eq!(w.players[&1].character.gold, 100 - first);
        // Level 10 and 20: the stronger tiers at their own prices.
        let text = buy(&mut w, &mut rx, 10, 100);
        assert_eq!(text, "Bought Greater Health Potion.");
        assert_eq!(w.players[&1].character.gold, 40);
        let text = buy(&mut w, &mut rx, 20, 100);
        assert!(text.contains("need 1 silver 10 copper"), "{text}");
        let text = buy(&mut w, &mut rx, 20, 300);
        assert_eq!(text, "Bought Superior Health Potion.");
        assert_eq!(w.players[&1].character.gold, 190);
        assert_eq!(w.players[&1].character.quantity("health_potion_l20"), 1);
        // Stew and mana follow the same rule.
        w.players.get_mut(&1).unwrap().character.gold = 500;
        quest_interact(&mut w, "baker", Some("buy_traveler_stew"));
        assert!(dialogue_notice(&mut rx).contains("Ranger's Feast"));
        quest_interact(&mut w, "apothecary", Some("buy_mana_potion"));
        assert!(dialogue_notice(&mut rx).contains("Superior Mana Potion"));
        // A potion cannot be used below its level, and is not spent.
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 5;
            c.hp = 1.;
        }
        w.use_item(1, "health_potion_l20");
        let c = &w.players[&1].character;
        assert_eq!((c.hp, c.quantity("health_potion_l20")), (1., 1));
        w.players.get_mut(&1).unwrap().character.level = 20;
        w.players.get_mut(&1).unwrap().character.hp = 1.;
        w.use_item(1, "health_potion_l20");
        let c = &w.players[&1].character;
        assert_eq!(c.quantity("health_potion_l20"), 0);
        assert!(c.hp >= 350.);
    }

    #[test]
    fn a_mercenary_drinks_its_mana_potion_when_low_and_a_health_potion_when_hurt() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 20;
            c.gold = mercs::merc_price(20) * 2;
            c.zone = 1;
        }
        for s in w.slimes.iter_mut() {
            s.dead = true;
            s.respawn = 10000.;
        }
        at_giver(&mut w, 1, "crags_captain");
        w.time += 0.6;
        w.interact(1, "crags_captain", Some("quest:accept:crags_cinderlord"));
        drain(&mut rx);
        assert!(hire(&mut w, &mut rx, 1, "crags_captain", "mage").contains("joins"));
        let merc = *w.players.iter().find(|(_, p)| p.merc.is_some()).unwrap().0;
        w.players.get_mut(&merc).unwrap().character.resource = Some(10.);
        w.step();
        let p = &w.players[&merc];
        assert_eq!(
            p.character.quantity("mana_potion_l20"),
            2,
            "it drank a mana potion"
        );
        assert!(p.character.resource() > 250.);
        // The potions share a cooldown, so a wound right after waits.
        w.players.get_mut(&merc).unwrap().character.hp = 5.;
        w.step();
        assert_eq!(w.players[&merc].character.quantity("health_potion_l20"), 3);
        w.players.get_mut(&merc).unwrap().potion_cd = 0.;
        w.step();
        assert_eq!(w.players[&merc].character.quantity("health_potion_l20"), 2);
    }

    #[test]
    fn progression_quests_come_every_five_levels_and_each_names_the_zone_it_leads_to() {
        let w = world();
        let mut found: Vec<(u32, usize)> = Vec::new();
        for (zone, area) in w.maps.iter().enumerate() {
            for q in area
                .quests
                .iter()
                .filter(|q| q.auto_level.is_some() && !q.id.starts_with("es_") && !q.landing)
            {
                assert_eq!(
                    q.auto_level,
                    Some(q.level),
                    "{} arrives at its own level",
                    q.id
                );
                assert!(q.requires.is_none() && !q.repeatable, "{}", q.id);
                assert_eq!(q.objectives.len(), 1, "{}", q.id);
                assert_eq!(q.objectives[0].kind, "reach");
                assert_eq!(q.objectives[0].target, area.name, "{} leads here", q.id);
                assert!(
                    area.npcs.iter().any(|n| n.id == q.npc),
                    "{} is handed in here",
                    q.id
                );
                found.push((q.level, zone));
            }
        }
        found.sort();
        assert_eq!(
            found,
            vec![
                (5, 1),
                (10, 2),
                (15, 3),
                (20, 4),
                (22, 6),
                (30, 7),
                (35, 8),
                (40, 13),
                (45, 14),
                (50, 15),
                (55, 16),
                (60, 19),
                (65, 20),
                (70, 21),
                (75, 22),
                (80, 25),
                (85, 26),
                (90, 27),
                (95, 28)
            ]
        );
    }

    #[test]
    fn a_progression_quest_arrives_at_its_level_completes_on_arrival_and_pays_at_the_captain() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let quests = |w: &World| w.players[&1].character.quests.clone();
        w.step();
        assert!(quests(&w).is_empty(), "nothing before level 5");
        w.players.get_mut(&1).unwrap().character.level = 4;
        w.step();
        assert!(quests(&w).is_empty(), "level 4 is still too early");
        // The captain cannot hand it out early either, even if a client asks.
        w.players.get_mut(&1).unwrap().character.zone = 1;
        quest_interact(&mut w, "crags_captain", Some("quest:accept:crags_onward"));
        assert!(quests(&w).is_empty(), "it is never offered");
        w.players.get_mut(&1).unwrap().character.zone = 0;
        while rx.try_recv().is_ok() {}

        w.players.get_mut(&1).unwrap().character.level = 5;
        w.step();
        let q = quests(&w);
        assert_eq!(
            (q.len(), q[0].id.as_str(), q[0].counts.clone()),
            (1, "crags_onward", vec![0])
        );
        let mut told = false;
        while let Ok(m) = rx.try_recv() {
            told |= m["type"] == "system"
                && m["text"].as_str().unwrap().contains("Onward to the Crags");
        }
        assert!(told, "the player is told a quest has found them");
        w.step();
        assert_eq!(quests(&w).len(), 1, "it is granted once");

        // Not done in the meadow, so the captain refuses the reward.
        w.players.get_mut(&1).unwrap().character.zone = 1;
        quest_interact(&mut w, "crags_captain", Some("quest:claim:crags_onward"));
        assert!(!quests(&w)[0].claimed, "claimed only after it was reached");
        w.players.get_mut(&1).unwrap().character.zone = 0;
        // Standing in the Crags completes it, and the captain pays out.
        let (xp, gold) = {
            let c = &w.players[&1].character;
            (c.xp, c.gold)
        };
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.step();
        assert_eq!(quests(&w)[0].counts, vec![1]);
        quest_interact(&mut w, "crags_captain", Some("quest:claim:crags_onward"));
        let c = &w.players[&1].character;
        assert!(c.quests[0].claimed && c.quests[0].completions == 1);
        assert_eq!(c.gold, gold + c.quest_gold(100));
        assert_eq!(c.xp, xp + xp_to_level(5) / 10);
    }

    #[test]
    fn a_character_who_already_explored_the_zone_has_reached_it() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.level = 20;
            c.explored = vec![0, 0, 0b100, 0];
        }
        w.step();
        let c = &w.players[&1].character;
        let ids: Vec<(&str, u32)> = c
            .quests
            .iter()
            .map(|q| (q.id.as_str(), q.counts[0]))
            .collect();
        assert_eq!(
            ids,
            vec![
                ("crags_onward", 0),
                ("rime_onward", 1),
                ("fen_onward", 0),
                ("city_onward", 0)
            ],
            "only the glacier was visited before; the others still need the trip"
        );
        // Taking the quest off the ledger is not a thing: a second step adds nothing.
        w.step();
        assert_eq!(w.players[&1].character.quests.len(), 4);
    }

    #[test]
    fn crags_hub_catalog_is_connected_and_has_valid_quests() {
        let w = world();
        let map = &w.maps[1];
        assert_eq!(authored_npc_count(map), 22);
        assert_eq!(authored_counts(map).1, 31);
        assert_eq!(
            map.quests
                .iter()
                .filter(|q| q.repeatable && !overlay_quest(&q.id))
                .count(),
            2
        );
        let mut ids = std::collections::HashSet::new();
        let mut npc_ids = std::collections::HashSet::new();
        // (A private dungeon copy repeats its template's people, so only the file zones are compared.)
        for area in w
            .maps
            .iter()
            .filter(|m| m.template.is_none() && m.copies == 0)
        {
            for npc in &area.npcs {
                assert!(npc_ids.insert(&npc.id), "globally unique NPC ids");
            }
            for q in &area.quests {
                assert!(ids.insert(&q.id), "globally unique persistent quest ids");
            }
            // The overlays (Empty Seat, festivals) have their own tests and prerequisites in other maps.
            for q in area.quests.iter().filter(|q| !overlay_quest(&q.id)) {
                assert!(area.npcs.iter().any(|n| n.id == q.npc));
                assert!(
                    q.reward_xp > 0 && q.reward_gold > 0 && !q.objectives.is_empty(),
                    "{} needs XP, gold and an objective",
                    q.id
                );
                if let Some(id) = &q.reward_item {
                    assert!(
                        item(id).is_some_and(is_gear),
                        "valid gear reward for {}",
                        q.id
                    );
                }
                let need = xp_to_level(q.level);
                assert!(q.level >= 1, "{} needs a recommended level", q.id);
                assert_eq!(
                    q.reward_xp,
                    need / 10,
                    "{} pays a tenth of level {}'s XP",
                    q.id,
                    q.level
                );
                let mut chain = std::collections::HashSet::new();
                let mut next = Some(q);
                while let Some(step) = next {
                    assert!(chain.insert(&step.id), "quest prerequisites must not cycle");
                    next = step.requires.as_ref().map(|id| {
                        area.quests
                            .iter()
                            .find(|q| &q.id == id)
                            .expect("valid prerequisite")
                    });
                }
                for o in &q.objectives {
                    assert!(o.count > 0);
                    match o.kind.as_str() {
                        // A talk objective may name someone in another map (Skaldholm's errands).
                        "talk" => assert!(
                            w.maps
                                .iter()
                                .any(|m| m.npcs.iter().any(|n| n.id == o.target))
                        ),
                        "kill" => assert!(
                            o.target == "any"
                                || o.target == "slime"
                                || area.slimes.iter().any(|s| s.kind == o.target)
                                || area.portals.iter().any(|p| {
                                    w.maps[p.to].slimes.iter().any(|s| s.kind == o.target)
                                })
                        ),
                        // The seahorse quest asks for fish caught with a rod.
                        "bring" => assert!(
                            item(&o.target).is_some_and(|i| i.kind == "material"
                                || i.kind == "fish" && q.id == "deep_seahorse"),
                            "{} brings {}",
                            q.id,
                            o.target
                        ),
                        "reach" => assert!(w.maps.iter().any(|m| m.name == o.target)),
                        "visit" | "hold" | "memory" | "echo" => {
                            assert!(area.places.iter().any(|p| p.id == o.target))
                        }
                        "chime" => assert!(area.places.iter().any(|p| p.chain == o.target)),
                        "escort" => assert!(
                            area.npcs
                                .iter()
                                .any(|n| n.id == o.target && n.escort.is_some())
                        ),
                        "gauntlet" => assert!(q.gauntlet_level().is_some()),
                        _ => panic!("unsupported objective"),
                    }
                }
            }
        }
        // Later overlays (Fishers at the shore, Meeting Stones at dungeon doors) have their own placement tests.
        for npc in map.npcs.iter().filter(|n| !super::service_overlay_npc(&n.id)) {
            let point = Point { x: npc.x, y: npc.y };
            let mut clear = point;
            map.collide(&mut clear, PLAYER_RADIUS);
            assert!(
                point.distance(clear) < 1e-6,
                "NPC stands on accessible ground"
            );
            assert!(map.in_city(point), "NPC is protected by camp sanctuary");
            assert!(
                w.slimes
                    .iter()
                    .filter(|s| s.zone == 1)
                    .all(|s| s.point().distance(point) > 8.)
            );
        }
    }

    #[test]
    fn crags_tour_checks_zone_giver_prerequisites_and_saves_its_reward() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        w.interact(1, "crags_captain", Some("quest:accept:crags_welcome"));
        assert!(w.players[&1].character.quests.is_empty(), "wrong zone");
        w.players.get_mut(&1).unwrap().character.zone = 1;
        quest_interact(&mut w, "crags_scout", Some("quest:accept:crags_wisps"));
        quest_interact(&mut w, "crags_supplier", Some("quest:accept:crags_welcome"));
        assert!(
            w.players[&1].character.quests.is_empty(),
            "locked or wrong giver"
        );
        quest_interact(&mut w, "crags_captain", Some("quest:accept:crags_welcome"));
        quest_interact(&mut w, "crags_scout", None);
        quest_interact(&mut w, "crags_healer", None);
        quest_interact(&mut w, "crags_supplier", None);
        assert_eq!(w.players[&1].character.quests[0].counts, vec![1, 1, 1]);
        quest_interact(&mut w, "crags_captain", Some("quest:claim:crags_welcome"));
        assert_eq!(w.players[&1].character.gold, 42);
        assert_eq!(
            w.store.load(token).unwrap().unwrap().quests[0].completions,
            1
        );
        quest_interact(&mut w, "crags_captain", Some("quest:claim:crags_welcome"));
        assert_eq!(w.players[&1].character.gold, 42, "no duplicate reward");
        quest_interact(&mut w, "crags_scout", Some("quest:accept:crags_wisps"));
        assert_eq!(w.players[&1].character.quests[1].counts, vec![0]);
    }

    #[test]
    fn crags_kills_credit_only_local_accepted_quests_and_the_killer() {
        let mut w = world();
        let _r1 = join(&mut w, 1, Class::Warrior);
        let _r2 = join(&mut w, 2, Class::Mage);
        quest_interact(&mut w, "gatekeeper", Some("quest:accept:slime_patrol"));
        w.players.get_mut(&1).unwrap().character.quests[0].completions = 1;
        quest_interact(&mut w, "merchant", Some("quest:accept:meadow_bounty"));
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.players.get_mut(&2).unwrap().character.zone = 1;
        quest_interact(&mut w, "crags_captain", Some("quest:accept:crags_welcome"));
        w.players.get_mut(&1).unwrap().character.quests[2].completions = 1;
        quest_interact(&mut w, "crags_scout", Some("quest:accept:crags_wisps"));
        quest_interact(&mut w, "crags_supplier", Some("quest:accept:crags_bounty"));
        let index = w
            .slimes
            .iter()
            .position(|s| s.zone == 1 && s.kind == "wisp")
            .unwrap();
        w.hit_slime(index, 1, 10000., false);
        let c = &w.players[&1].character;
        assert_eq!(
            c.quests[1].counts,
            vec![0],
            "meadow bounty excludes Crags kills"
        );
        assert_eq!(c.quests[3].counts, vec![1]);
        assert_eq!(c.quests[4].counts, vec![1]);
        assert!(w.players[&2].character.quests.is_empty());
        let index = w
            .slimes
            .iter()
            .position(|s| s.zone == 1 && s.kind == "spider")
            .unwrap();
        w.hit_slime(index, 1, 10000., false);
        assert_eq!(
            w.players[&1].character.quests[3].counts,
            vec![1],
            "kind-specific objective"
        );
        assert_eq!(w.players[&1].character.quests[4].counts, vec![2]);
        w.players.get_mut(&1).unwrap().character.zone = 0;
        let index = w
            .slimes
            .iter()
            .position(|s| s.zone == 0 && s.kind == "green")
            .unwrap();
        w.hit_slime(index, 1, 10000., false);
        assert_eq!(w.players[&1].character.quests[1].counts, vec![1]);
        assert_eq!(
            w.players[&1].character.quests[4].counts,
            vec![2],
            "Crags bounty excludes meadow kills"
        );
    }

    #[test]
    fn cinderwatch_sanctuary_heals_and_makes_pursuing_enemies_yield() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.players.get_mut(&1).unwrap().character.hp = 10.;
        quest_interact(&mut w, "crags_healer", Some("blessing"));
        assert_eq!(w.players[&1].character.hp, 120.);
        assert_eq!(w.players[&1].character.gold, 0);
        w.hurt_player(1, 1000., Point::default());
        assert_eq!(w.players[&1].character.hp, 120., "camp blocks enemy damage");
        let id = w
            .slimes
            .iter()
            .position(|s| s.zone == 1 && s.kind == "wisp")
            .unwrap();
        w.slimes[id].x = 46.;
        w.slimes[id].y = 75.;
        w.slimes[id].target = Some(1);
        w.slimes[id].state = "chase".into();
        w.update_slime(id);
        assert!(w.slimes[id].target.is_none(), "camp drops chase targets");
        assert!(!w.maps[1].in_city(w.slimes[id].point()));
    }

    // ---- Rimeveil Glacier (zone 2, levels 10-15) ----

    fn free_for_player(map: &Map, p: Point) -> bool {
        let mut q = p;
        map.collide(&mut q, PLAYER_RADIUS);
        q.distance(p) < 1e-6
    }

    // Breadth-first walk over free ground, half a unit per step; the steps it takes to reach every free cell.
    fn walk_steps(map: &Map, start: Point) -> std::collections::HashMap<(i32, i32), u32> {
        let cell = |p: Point| ((p.x / 0.5) as i32, (p.y / 0.5) as i32);
        let centre = |c: (i32, i32)| Point {
            x: (c.0 as f64 + 0.5) * 0.5,
            y: (c.1 as f64 + 0.5) * 0.5,
        };
        let limit = (map.size as f64 / 0.5) as i32;
        let mut seen = std::collections::HashMap::new();
        let mut queue = std::collections::VecDeque::new();
        seen.insert(cell(start), 0);
        queue.push_back(cell(start));
        while let Some(c) = queue.pop_front() {
            let d = seen[&c];
            for (dx, dy) in [(1, 0), (-1, 0), (0, 1), (0, -1)] {
                let n = (c.0 + dx, c.1 + dy);
                if n.0 < 0 || n.1 < 0 || n.0 >= limit || n.1 >= limit || seen.contains_key(&n) {
                    continue;
                }
                if free_for_player(map, centre(n)) {
                    seen.insert(n, d + 1);
                    queue.push_back(n);
                }
            }
        }
        seen
    }

    #[test]
    fn rimeveil_zone_data_has_four_kinds_in_their_bands_with_levels_ten_to_fifteen() {
        let w = world();
        assert!(zone_count(&w) >= 45, "{} file zones", zone_count(&w));
        let map = &w.maps[2];
        assert_eq!(map.name, "Rimeveil Glacier");
        assert_eq!(map.levels, Some([10, 15]));
        assert_eq!(map.size, 336);
        let mut counts = std::collections::BTreeMap::new();
        for s in w
            .slimes
            .iter()
            .filter(|s| s.zone == 2 && !overlay_enemy(&s.kind))
        {
            *counts.entry(s.kind.as_str()).or_insert(0) += 1;
            assert!(
                (10..=15).contains(&Slime::default_level(&s.kind)),
                "{} default level",
                s.kind
            );
        }
        assert_eq!(
            counts,
            std::collections::BTreeMap::from([
                ("crab", 68),
                ("hoarhorn", 1),
                ("shardback", 1),
                ("whitewail", 1),
                ("wolf", 102),
                ("wyrm", 30),
                ("yeti", 84)
            ])
        );
        // Enemy ids of the older zones are unchanged: the new zone's enemies come last.
        let first = w.slimes.iter().position(|s| s.zone == 2).unwrap();
        assert!(w.slimes[..first].iter().all(|s| s.zone < 2));
        // The Crags gate to the glacier and the way back.
        let up = w.maps[1]
            .portals
            .iter()
            .find(|p| p.id == "rimeveil_gate")
            .expect("the Crags have a north gate");
        assert_eq!(up.to, 2);
        assert_eq!(
            w.maps[1].portals[0].id, "meadow_gate",
            "the meadow gate stays first"
        );
        let back = &map.portals[0];
        assert_eq!((back.id.as_str(), back.to), ("crags_gate", 1));
        // (The atlas moved every gate to its province border: arrival points are checked by compact_atlas_tests.)
    }

    #[test]
    fn rimeveil_every_actor_can_be_reached_from_the_arrival_point() {
        let w = world();
        let map = &w.maps[2];
        // Everything stands on ground a player can reach from the arrival point (sleeping ambushers wake elsewhere).
        let steps = walk_steps(map, map.spawn);
        let reach = |p: Point| {
            steps
                .get(&((p.x / 0.5) as i32, (p.y / 0.5) as i32))
                .copied()
        };
        for s in w
            .slimes
            .iter()
            .filter(|s| s.zone == 2 && w.spawns[s.id].ambush.is_none())
        {
            assert!(
                reach(s.point()).is_some(),
                "{} at {},{} is walled off",
                s.kind,
                s.x,
                s.y
            );
        }
        for n in &map.npcs {
            assert!(
                reach(Point { x: n.x, y: n.y }).is_some(),
                "{} is walled off",
                n.id
            );
        }
    }

    #[test]
    fn rimeveil_monsters_have_their_own_stats_levels_rewards_and_materials() {
        for (kind, level, hp, damage, windup, gold, material_id) in [
            ("crab", 10, 900., 60., 0.4, 60, "rime_shell"),
            ("wolf", 12, 1000., 72., 0.3, 78, "frost_pelt"),
            ("yeti", 13, 1900., 88., 0.7, 105, "yeti_horn"),
            ("wyrm", 15, 2200., 100., 0.5, 150, "wyrm_scale"),
        ] {
            assert_eq!(Slime::default_level(kind), level);
            assert_ne!(
                Slime::stats(kind),
                Slime::stats("green"),
                "{kind} has stats"
            );
            assert_eq!(Slime::attack_profile(kind).0, windup);
            assert_eq!(crate::items::material(kind), material_id);
            let spawn = || SlimeSpawn {
                ambush: None,
                kind: kind.into(),
                x: 64.,
                y: 60.,
                zone: 2,
            };
            // Default level: the table values; two levels up: +24% health and damage, +20% gold, XP by level.
            let base = Slime::with_level(0, &spawn(), level);
            assert_eq!((base.max_hp, base.damage, base.gold), (hp, damage, gold));
            assert_eq!(base.xp, enemy_xp(level));
            let up = Slime::with_level(0, &spawn(), level + 2);
            assert_eq!(up.max_hp, (hp * 1.24_f64).round());
            assert_eq!(up.damage, (damage * 1.24_f64).round());
            assert_eq!(up.gold, (gold as f64 * 1.2).round() as u32);
            assert_eq!(up.xp, enemy_xp(level + 2));
        }
    }

    #[test]
    fn a_greenmeadow_kill_pays_half_xp_and_other_zones_pay_in_full() {
        // Level 5 costs 1300 XP: 24 kills at 50-70 became about 48 (owner, 2026-11-10).
        assert_eq!(Slime::kill_xp("slime", 0, 1), 25);
        assert_eq!(Slime::kill_xp("slime", 0, 5), 35);
        assert_eq!(Slime::kill_xp("slime", 1, 1), enemy_xp(1));
        assert_eq!(Slime::kill_xp("slime", 2, 5), enemy_xp(5));
    }

    #[test]
    fn a_kill_in_rimeveil_pays_its_rolled_level_and_drops_its_material_in_that_zone() {
        for (kind, material_id) in [
            ("crab", "rime_shell"),
            ("wolf", "frost_pelt"),
            ("yeti", "yeti_horn"),
            ("wyrm", "wyrm_scale"),
        ] {
            let mut w = world();
            let _rx = join(&mut w, 1, Class::Warrior);
            w.players.get_mut(&1).unwrap().character.zone = 2;
            let id = w
                .slimes
                .iter()
                .position(|s| s.zone == 2 && s.kind == kind)
                .unwrap();
            let level = Slime::default_level(kind) + 1;
            w.slimes[id] = Slime::with_level(id, &w.spawns[id].clone(), level);
            let (xp, gold) = (w.slimes[id].xp, w.slimes[id].gold);
            let xp = crate::model::level_adjusted_xp(xp, w.players[&1].character.level, w.slimes[id].level);
            w.hit_slime(id, 1, 1_000_000., false);
            let c = &w.players[&1].character;
            let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
            assert_eq!(paid, xp, "{kind} xp");
            assert_eq!(
                w.drops.iter().find(|d| d.item.is_none()).unwrap().value,
                mob_gold(gold)
            );
            assert!(
                w.drops
                    .iter()
                    .any(|d| d.item.as_deref() == Some(material_id)),
                "{kind} material"
            );
            assert!(w.drops.iter().all(|d| d.zone == 2));
        }
    }

    #[test]
    fn rimeward_camp_has_a_travel_master_and_valid_quests_levelled_ten_to_fifteen() {
        let w = world();
        let map = &w.maps[2];
        assert_eq!(
            map.city.as_ref().map(|c| (c.x0, c.x1, c.y0, c.y1)),
            Some((233., 257., 233., 246.))
        );
        assert_eq!(authored_npc_count(map), 22);
        assert_eq!(authored_counts(map).1, 31);
        assert!(
            map.quests.len() >= 10,
            "a questhub needs at least ten quests"
        );
        assert_eq!(
            map.quests
                .iter()
                .filter(|q| q.repeatable && !overlay_quest(&q.id))
                .count(),
            2
        );
        let mut roots = 0;
        for q in map.quests.iter().filter(|q| !overlay_quest(&q.id)) {
            assert!(q.id.starts_with("rime_") && q.npc.starts_with("rime_"));
            assert!((10..=15).contains(&q.level), "{} level {}", q.id, q.level);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10, "{}", q.id);
            assert!(q.reward_gold >= 200);
            roots += (q.requires.is_none() && q.auto_level.is_none()) as usize;
            if let Some(id) = &q.requires {
                let prereq = map
                    .quests
                    .iter()
                    .find(|p| &p.id == id)
                    .expect("prerequisite is in the camp");
                assert!(prereq.level <= q.level, "{} unlocks upward", q.id);
            }
            for o in &q.objectives {
                match o.kind.as_str() {
                    "talk" => assert!(map.npcs.iter().any(|n| n.id == o.target)),
                    "kill" => {
                        assert!(o.target == "any" || map.slimes.iter().any(|s| s.kind == o.target))
                    }
                    "reach" => assert!(w.maps.iter().any(|m| m.name == o.target)),
                    // The reshaped zones also ask for materials, visits, holds, escorts and chimes.
                    "bring" => assert!(item(&o.target).is_some_and(|i| i.kind == "material")),
                    "visit" | "hold" | "memory" | "echo" => {
                        assert!(map.places.iter().any(|p| p.id == o.target))
                    }
                    "chime" => assert!(map.places.iter().any(|p| p.chain == o.target)),
                    "escort" => assert!(
                        map.npcs
                            .iter()
                            .any(|n| n.id == o.target && n.escort.is_some())
                    ),
                    other => panic!("objective {other}"),
                }
            }
        }
        assert_eq!(roots, 5, "five introductions open the hub: the reshaped zone has several starting quests");
        // Every kind has at least one hunt, the last one needs all four, and the levels climb.
        for kind in ["crab", "wolf", "yeti", "wyrm"] {
            assert!(
                map.quests
                    .iter()
                    .any(|q| q.objectives.iter().any(|o| o.target == kind)),
                "no {kind} hunt"
            );
        }
        let vanguard = map.quests.iter().find(|q| q.id == "rime_vanguard").unwrap();
        assert_eq!(vanguard.objectives.len(), 4);
        // The hub itself: NPCs on free ground inside the sanctuary, no enemy within eight units.
        for npc in map.npcs.iter().filter(|n| !overlay_npc(&n.id)) {
            let point = Point { x: npc.x, y: npc.y };
            assert!(
                free_for_player(map, point),
                "{} stands on free ground",
                npc.id
            );
            assert!(map.in_city(point));
            assert!(
                w.slimes
                    .iter()
                    .filter(|s| s.zone == 2)
                    .all(|s| s.point().distance(point) > 8.)
            );
        }
        assert!(
            map.in_city(map.spawn),
            "the arrival point is inside the sanctuary"
        );
    }

    #[test]
    fn the_rimeward_tour_checks_giver_zone_prerequisites_and_pays_each_reward_once() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        // Out of zone the giver is not reachable.
        w.interact(1, "rime_warden", Some("quest:accept:rime_welcome"));
        assert!(w.players[&1].character.quests.is_empty());
        w.players.get_mut(&1).unwrap().character.zone = 2;
        quest_interact(&mut w, "rime_tracker", Some("quest:accept:rime_crabs"));
        quest_interact(&mut w, "rime_trader", Some("quest:accept:rime_welcome"));
        assert!(
            w.players[&1].character.quests.is_empty(),
            "locked or wrong giver"
        );
        quest_interact(&mut w, "rime_warden", Some("quest:accept:rime_welcome"));
        for npc in [
            "rime_tracker",
            "rime_healer",
            "rime_trader",
            "rime_loremaster",
        ] {
            quest_interact(&mut w, npc, None);
        }
        assert_eq!(w.players[&1].character.quests[0].counts, vec![1, 1, 1, 1]);
        let level = w.players[&1].character.level;
        quest_interact(&mut w, "rime_warden", Some("quest:claim:rime_welcome"));
        // A Human hero earns 5% more quest gold.
        let (xp, gold) = (crate::model::level_adjusted_xp(xp_to_level(10) / 10, level, 10), 210);
        let c = &w.players[&1].character;
        assert_eq!(c.gold, gold);
        let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
        assert_eq!(paid, xp);
        assert_eq!(
            w.store.load(token).unwrap().unwrap().quests[0].completions,
            1
        );
        quest_interact(&mut w, "rime_warden", Some("quest:claim:rime_welcome"));
        assert_eq!(w.players[&1].character.gold, gold, "no duplicate reward");
        quest_interact(&mut w, "rime_tracker", Some("quest:accept:rime_crabs"));
        assert_eq!(w.players[&1].character.quests[1].counts, vec![0]);
    }

    #[test]
    fn rimeveil_kills_credit_only_rimeveil_quests_and_the_killer() {
        let mut w = world();
        let _r1 = join(&mut w, 1, Class::Warrior);
        let _r2 = join(&mut w, 2, Class::Mage);
        for id in [1, 2] {
            w.players.get_mut(&id).unwrap().character.zone = 2;
        }
        quest_interact(&mut w, "rime_warden", Some("quest:accept:rime_welcome"));
        w.players.get_mut(&1).unwrap().character.quests[0].completions = 1;
        quest_interact(&mut w, "rime_tracker", Some("quest:accept:rime_crabs"));
        quest_interact(&mut w, "rime_trader", Some("quest:accept:rime_bounty"));
        let kill = |w: &mut World, zone: usize, kind: &str| {
            let i = w
                .slimes
                .iter()
                .position(|s| s.zone == zone && s.kind == kind)
                .unwrap();
            w.hit_slime(i, 1, 1_000_000., false);
        };
        kill(&mut w, 2, "crab");
        let counts = |w: &World| {
            w.players[&1]
                .character
                .quests
                .iter()
                .map(|q| (q.id.clone(), q.counts.clone()))
                .collect::<Vec<_>>()
        };
        let find = |w: &World, id: &str| counts(w).into_iter().find(|(q, _)| q == id).unwrap().1;
        assert_eq!(find(&w, "rime_crabs"), vec![1]);
        assert_eq!(find(&w, "rime_bounty"), vec![1]);
        assert!(
            w.players[&2].character.quests.is_empty(),
            "only the killer is credited"
        );
        kill(&mut w, 2, "wolf");
        assert_eq!(find(&w, "rime_crabs"), vec![1], "kind-specific");
        assert_eq!(find(&w, "rime_bounty"), vec![2]);
        // A Crags kill counts for nothing here, and a glacier kill nothing for the Crags.
        kill(&mut w, 1, "golem");
        assert_eq!(
            find(&w, "rime_bounty"),
            vec![2],
            "Crags enemies do not count"
        );
        w.players.get_mut(&1).unwrap().character.zone = 1;
        quest_interact(&mut w, "crags_captain", Some("quest:accept:crags_welcome"));
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .quests
            .last_mut()
            .unwrap()
            .completions = 1;
        quest_interact(&mut w, "crags_supplier", Some("quest:accept:crags_bounty"));
        let before = find(&w, "crags_bounty");
        kill(&mut w, 2, "yeti");
        assert_eq!(
            find(&w, "crags_bounty"),
            before,
            "glacier enemies do not count for the Crags"
        );
    }

    #[test]
    fn the_crags_north_gate_leads_to_rimeveil_saves_the_zone_and_the_way_back_works() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        // 1 and 2 share a border: the crossing is a seam, not a gate.
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.time += PORTAL_DELAY + 0.1;
        let arrival = cross_seam(&mut w, 1, 1, 2);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 2);
        assert!(c.point().distance(arrival) < 1e-6);
        assert_eq!(
            w.store.load(&token).unwrap().unwrap().zone,
            2,
            "the zone saves at once"
        );
        assert_eq!(w.snapshot_for(2)["players"][0]["zone"], 2);
        assert!(w.snapshot_for(1)["players"].as_array().unwrap().is_empty());
        // (A seamless crossing sends no "entering" notice: the world simply continues.)
        // No instant bounce on the arrival point; then the way back works.
        w.use_portal(1);
        assert_eq!(w.players[&1].character.zone, 2);
        w.time += PORTAL_DELAY + 0.1;
        let back = cross_seam(&mut w, 1, 2, 1);
        assert_eq!(w.players[&1].character.zone, 1);
        assert!(w.players[&1].character.point().distance(back) < 1e-6);
        // Dying in Rimeveil leaves a ghost in Rimeveil (corpse run).
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = 2;
            p.character.hp = 0.;
            p.dead_time = 3.3;
        }
        w.update_player(1);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 2);
        assert!(c.ghost, "a fallen hero wakes as a ghost at a graveyard of the same zone");
    }

    #[test]
    fn rimeveil_is_isolated_from_the_other_zones_and_its_camp_is_a_sanctuary() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let _rx2 = join(&mut w, 2, Class::Mage);
        w.players.get_mut(&1).unwrap().character.zone = 2;
        w.players.get_mut(&2).unwrap().character.zone = 1;
        let snapshot = w.snapshot();
        assert_eq!(snapshot["zones"].as_array().unwrap().len(), w.maps.len());
        for (zone, count) in [(0, 277), (1, 352), (2, 287)] {
            let view = w.snapshot_for(zone);
            assert_eq!(
                view["slimes"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .filter(|s| !overlay_enemy(s["kind"].as_str().unwrap_or("")))
                    .count(),
                count,
                "zone {zone} enemies"
            );
            assert!(
                view["slimes"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .all(|s| s["zone"] == zone)
            );
        }
        // A Crags player cannot target or provoke a glacier enemy standing at the same coordinates.
        let crab = w
            .slimes
            .iter()
            .position(|s| s.zone == 2 && s.kind == "crab")
            .unwrap();
        let spot = w.slimes[crab].point();
        {
            let c = &mut w.players.get_mut(&2).unwrap().character;
            c.x = spot.x;
            c.y = spot.y + 1.;
        }
        w.message(2, ClientMessage::Target { id: crab });
        assert_ne!(w.players[&2].target, Some(crab));
        w.slimes[crab].atk_cd = 0.;
        w.update_slime(crab);
        assert_eq!(w.slimes[crab].state, "idle", "no chase across zones");
        // The camp heals, blocks damage and makes a pursuing enemy let go.
        w.players.get_mut(&1).unwrap().character.hp = 10.;
        quest_interact(&mut w, "rime_healer", Some("blessing"));
        let c = &w.players[&1].character;
        assert_eq!(c.hp, c.max_hp());
        w.hurt_player(1, 1000., Point::default());
        assert_eq!(
            w.players[&1].character.hp,
            w.players[&1].character.max_hp(),
            "camp blocks enemy damage"
        );
        w.slimes[crab].x = 64.;
        w.slimes[crab].y = 107.;
        w.slimes[crab].target = Some(1);
        w.slimes[crab].state = "chase".into();
        w.update_slime(crab);
        assert!(w.slimes[crab].target.is_none(), "camp drops chase targets");
        assert!(!w.maps[2].in_city(w.slimes[crab].point()));
    }

    #[test]
    fn rimeveil_enemies_reroll_a_fresh_level_on_respawn() {
        let mut w = World::new(Store::open(std::path::Path::new(":memory:")).unwrap());
        let _rx = join(&mut w, 1, Class::Warrior);
        let id = w
            .slimes
            .iter()
            .position(|s| s.zone == 2 && s.kind == "wolf")
            .unwrap();
        let mut seen = std::collections::BTreeSet::new();
        for _ in 0..80 {
            w.slimes[id].dead = true;
            w.slimes[id].respawn = TICK;
            w.update_slime(id);
            assert!(!w.slimes[id].dead);
            let level = w.slimes[id].level;
            assert!((10..=14).contains(&level));
            let expected = (1000. * (1. + 0.12 * (level as f64 - 12.))).round();
            assert_eq!((w.slimes[id].max_hp, w.slimes[id].hp), (expected, expected));
            seen.insert(level);
        }
        assert!(seen.len() >= 4, "levels barely vary: {seen:?}");
    }

    // ---- Gloamfen (zone 3, levels 15-20) ----

    // The same breadth-first walk with extra wall discs, used to close one choke point at a time.

    #[test]
    fn gloamfen_zone_data_has_four_kinds_with_levels_fifteen_to_twenty_and_a_gate_pair() {
        let w = world();
        assert!(zone_count(&w) >= 45, "{} file zones", zone_count(&w));
        let map = &w.maps[3];
        assert_eq!(map.name, "Gloamfen");
        assert_eq!(map.levels, Some([15, 20]));
        assert_eq!(map.size, 280);
        let mut counts = std::collections::BTreeMap::new();
        for s in w
            .slimes
            .iter()
            .filter(|s| s.zone == 3 && !overlay_enemy(&s.kind))
        {
            *counts.entry(s.kind.as_str()).or_insert(0) += 1;
            assert!(
                (15..=20).contains(&Slime::default_level(&s.kind)),
                "{} default level",
                s.kind
            );
        }
        assert_eq!(
            counts,
            std::collections::BTreeMap::from([
                ("bellowmaw", 1),
                ("croc", 68),
                ("gloomroot", 1),
                ("hydra", 19),
                ("knight", 50),
                ("rustmarshal", 1),
                ("toad", 91)
            ])
        );
        // The new zone's enemies come last, so every older enemy id is unchanged.
        let first = w.slimes.iter().position(|s| s.zone == 3).unwrap();
        assert!(w.slimes[..first].iter().all(|s| s.zone < 3));
        // The summit gate in the glacier and the way back (the glacier's first portal stays the Crags gate).
        let up = w.maps[2]
            .portals
            .iter()
            .find(|p| p.id == "fen_gate")
            .expect("the summit has a gate");
        assert_eq!(up.to, 3);
        assert_eq!(w.maps[2].portals[0].id, "crags_gate");
        let back = &map.portals[0];
        assert_eq!((back.id.as_str(), back.to), ("summit_gate", 2));
        // (The atlas moved every gate to its province border: arrival points are checked by compact_atlas_tests.)
        // No glacier enemy was left beside the new arrival point.
        assert!(
            w.slimes
                .iter()
                .filter(|s| s.zone == 2)
                .all(|s| s.point().distance(Point {
                    x: back.tx,
                    y: back.ty
                }) > 8.)
        );
    }

    #[test]
    fn gloamfen_every_actor_can_be_reached_from_the_arrival_point() {
        let w = world();
        let map = &w.maps[3];
        // Everything stands on ground a player can reach from the arrival point (sleeping ambushers wake elsewhere).
        let steps = walk_steps(map, map.spawn);
        let reach = |p: Point| {
            steps
                .get(&((p.x / 0.5) as i32, (p.y / 0.5) as i32))
                .copied()
        };
        for s in w
            .slimes
            .iter()
            .filter(|s| s.zone == 3 && w.spawns[s.id].ambush.is_none())
        {
            assert!(
                reach(s.point()).is_some(),
                "{} at {},{} is walled off",
                s.kind,
                s.x,
                s.y
            );
        }
        for n in &map.npcs {
            assert!(
                reach(Point { x: n.x, y: n.y }).is_some(),
                "{} is walled off",
                n.id
            );
        }
    }

    #[test]
    fn gloamfen_monsters_have_their_own_stats_levels_rewards_and_materials() {
        for (kind, level, hp, damage, windup, gold, material_id) in [
            ("toad", 15, 2000., 92., 0.45, 165, "toad_gland"),
            ("croc", 17, 2800., 112., 0.35, 205, "croc_hide"),
            ("knight", 18, 3400., 130., 0.6, 245, "drowned_gauntlet"),
            ("hydra", 20, 5200., 150., 0.55, 360, "hydra_fang"),
            (
                "gloomroot",
                20,
                72000.,
                900.,
                0.85,
                1200,
                "gloomroot_heartwood",
            ),
        ] {
            assert_eq!(Slime::default_level(kind), level);
            assert_ne!(
                Slime::stats(kind),
                Slime::stats("green"),
                "{kind} has stats"
            );
            assert_eq!(Slime::attack_profile(kind).0, windup);
            assert_eq!(crate::items::material(kind), material_id);
            let spawn = || SlimeSpawn {
                ambush: None,
                kind: kind.into(),
                x: 64.,
                y: 60.,
                zone: 3,
            };
            let base = Slime::with_level(0, &spawn(), level);
            assert_eq!((base.max_hp, base.damage, base.gold), (hp, damage, gold));
            assert_eq!(base.xp, enemy_xp(level));
            let up = Slime::with_level(0, &spawn(), level + 2);
            assert_eq!(up.max_hp, (hp * 1.24_f64).round());
            assert_eq!(up.damage, (damage * 1.24_f64).round());
            assert_eq!(up.gold, (gold as f64 * 1.2).round() as u32);
            assert_eq!(up.xp, enemy_xp(level + 2));
        }
    }

    #[test]
    fn a_kill_in_gloamfen_pays_its_rolled_level_and_drops_its_material_in_that_zone() {
        for (kind, material_id) in [
            ("toad", "toad_gland"),
            ("croc", "croc_hide"),
            ("knight", "drowned_gauntlet"),
            ("hydra", "hydra_fang"),
        ] {
            let mut w = world();
            let _rx = join(&mut w, 1, Class::Warrior);
            w.players.get_mut(&1).unwrap().character.zone = 3;
            let id = w
                .slimes
                .iter()
                .position(|s| s.zone == 3 && s.kind == kind)
                .unwrap();
            let level = Slime::default_level(kind) + 1;
            w.slimes[id] = Slime::with_level(id, &w.spawns[id].clone(), level);
            let (xp, gold) = (w.slimes[id].xp, w.slimes[id].gold);
            let xp = crate::model::level_adjusted_xp(xp, w.players[&1].character.level, w.slimes[id].level);
            w.hit_slime(id, 1, 1_000_000., false);
            let c = &w.players[&1].character;
            let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
            assert_eq!(paid, xp, "{kind} xp");
            assert_eq!(
                w.drops.iter().find(|d| d.item.is_none()).unwrap().value,
                mob_gold(gold)
            );
            assert!(
                w.drops
                    .iter()
                    .any(|d| d.item.as_deref() == Some(material_id)),
                "{kind} material"
            );
            assert!(w.drops.iter().all(|d| d.zone == 3));
        }
    }
    #[test]
    fn every_outdoor_elite_kill_guarantees_green_equipment() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        for kind in [
            "cinderlord",
            "gloomroot",
            "oakhorn",
            "hrungnir",
            "hvitserk",
            "kraken",
            "mirrorqueen",
            "sunshard",
            "pendulummatron",
            "epochengine",
            "mainspringwyrm",
            "shatterhorn",
            "lamphermit",
            "stormtusk",
            "mireheart",
            "silverwidow",
            "nightbloom",
            "maelstromheart",
            "honeyjaw",
            "wickerwarden",
            "paradegryphon",
            "maskcolossus",
            "whorlshell",
            "cobaltbasilisk",
            "rootcentipede",
            "lanternqueen",
            "barkcolossus",
            "ambergolem",
            "jadeanaconda",
            "crownjaguar",
            "dunecolossus",
            "mirageroc",
            "bellmammoth",
            "auroramanta",
            "crevasseleviathan",
            "cairnbehemoth",
            "whitebarktitan",
            "stormcondor",
            "avalanchebear",
            "harrowox",
            "bloomtortoise",
            "petalchimera",
            "rainseraph",
            "glasslion",
            "sunwheel",
            "firephoenix",
            "lanternowl",
            "harvestreaper",
            "ambermantis",
            "rimesaber",
            "snowgiant",
            "longnightwyrm",
            "equinoxstag",
        ] {
            let id = w.slimes.iter().position(|s| s.kind == kind).unwrap();
            let zone = w.slimes[id].zone;
            assert!(!w.is_instance(zone));
            w.players.get_mut(&1).unwrap().character.zone = zone;
            let before = w.drops.len();
            w.hit_slime(id, 1, 10_000_000., false);
            let greens: Vec<_> = w.drops[before..]
                .iter()
                .filter_map(|d| d.item.as_deref().and_then(item))
                .filter(|i| is_gear(i) && i.rarity == "uncommon")
                .collect();
            assert_eq!(greens.len(), 1, "{kind} must drop one guaranteed green");
            assert!(greens[0].required_level <= max_drop_level(w.slimes[id].level));
        }
    }

    #[test]
    fn every_quest_hub_has_two_green_rewards_and_a_hard_blue_reward() {
        let w = world();
        let hard = [
            (0, "king_challenge"),
            (1, "crags_cinderlord"),
            (2, "rime_wyrm_hunt"),
            (3, "fen_gloomroot"),
            (4, "city_tribute"),
            (6, "wyrd_oakhorn"),
            (7, "sky_ward_vigil"),
            (8, "deep_captain"),
            (9, "nacre_cathedral"),
            (13, "astral_survey"),
            (14, "prism_sunshard"),
            (15, "orrery_engine"),
            (16, "moonspore_bloom"),
            (19, "stormglass_heart"),
        ];
        for (zone, hard_id) in hard {
            let quests = &w.maps[zone].quests;
            let greens = quests
                .iter()
                .filter(|q| {
                    q.reward_item
                        .as_deref()
                        .and_then(item)
                        .is_some_and(|i| is_gear(i) && i.rarity == "uncommon")
                })
                .count();
            assert!(
                greens >= 2,
                "{} needs two green quest rewards",
                w.maps[zone].name
            );
            let quest = quests.iter().find(|q| q.id == hard_id).unwrap();
            let gear = item(quest.reward_item.as_deref().unwrap()).unwrap();
            assert_eq!(gear.rarity, "rare", "{hard_id} must award blue gear");
            assert!(!quest.repeatable);
        }
        for id in ["wyrd_trolls", "wyrd_weavers"] {
            let q = w.maps[6].quests.iter().find(|q| q.id == id).unwrap();
            assert_eq!(
                item(q.reward_item.as_deref().unwrap()).unwrap().rarity,
                "uncommon"
            );
        }
        let q = w.maps[6]
            .quests
            .iter()
            .find(|q| q.id == "wyrd_vanguard")
            .unwrap();
        assert_eq!(
            item(q.reward_item.as_deref().unwrap()).unwrap().rarity,
            "rare"
        );
        for id in [
            "crags_expedition",
            "rime_vanguard",
            "fen_vanguard",
            "wyrd_seal",
            "sky_vanguard",
            "deep_vanguard",
            "nacre_smithwork",
            "astral_golems",
        ] {
            let q = w
                .maps
                .iter()
                .flat_map(|m| &m.quests)
                .find(|q| q.id == id)
                .unwrap();
            assert_eq!(
                item(q.reward_item.as_deref().unwrap()).unwrap().rarity,
                "rare",
                "{id}"
            );
        }
    }

    #[test]
    fn prismwaste_has_paired_gates_six_distinct_monsters_and_two_group_elites() {
        let w = world();
        let map = &w.maps[14];
        assert_eq!(map.name, "The Prismwaste");
        assert_eq!(map.levels, Some([45, 50]));
        assert_eq!(map.portals[0].to, 13);
        assert!(w.maps[13].portals.iter().any(|p| p.to == 14));
        let expected = [
            ("miragejackal", 45, "mirage_fang", false),
            ("shardscarab", 46, "shard_carapace", false),
            ("glassharrier", 47, "harrier_pinions", false),
            ("prismsentinel", 48, "prism_heart", false),
            ("mirrorqueen", 49, "queens_mirror", true),
            ("sunshard", 50, "sunshard_core", true),
        ];
        for (kind, level, material_id, elite) in expected {
            let enemy = w
                .slimes
                .iter()
                .find(|s| s.kind == kind && s.zone == 14)
                .unwrap();
            assert_eq!(enemy.level, level);
            assert_eq!(enemy.elite, elite);
            assert_eq!(crate::items::material(kind), material_id);
            assert!(item(material_id).is_some());
            assert!(enemy.max_hp > 50_000.);
            assert!(enemy.gold > 1000);
        }
        for (id, kind, players) in [
            ("prism_queen", "mirrorqueen", 3),
            ("prism_sunshard", "sunshard", 5),
        ] {
            let q = map.quests.iter().find(|q| q.id == id).unwrap();
            assert!(q.group);
            assert_eq!(q.recommended_players, players);
            assert_eq!(q.objectives[0].target, kind);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10);
            assert_eq!(
                item(q.reward_item.as_deref().unwrap()).unwrap().rarity,
                "rare"
            );
        }
    }

    #[test]
    fn orrery_has_paired_gates_six_materials_and_two_group_elites() {
        let w = world();
        let map = &w.maps[15];
        assert_eq!(map.name, "The Obsidian Orrery");
        assert_eq!(map.levels, Some([50, 55]));
        assert!(map.portals.iter().any(|p| p.to == 14));
        assert!(w.maps[14].portals.iter().any(|p| p.to == 15));
        for (kind, level, material_id, elite) in [
            ("bronzemantis", 50, "mantis_blade", false),
            ("gearling", 51, "gearling_tooth", false),
            ("orbitseer", 52, "seer_lens", false),
            ("chronoguard", 53, "chronoguard_plate", false),
            ("pendulummatron", 54, "matron_pendulum", true),
            ("epochengine", 55, "epoch_core", true),
        ] {
            let enemy = w
                .slimes
                .iter()
                .find(|s| s.kind == kind && s.zone == 15)
                .unwrap();
            assert_eq!(enemy.level, level);
            assert_eq!(enemy.elite, elite);
            assert_eq!(crate::items::material(kind), material_id);
            assert!(item(material_id).is_some());
        }
        for (id, kind, players) in [
            ("orrery_matron", "pendulummatron", 3),
            ("orrery_engine", "epochengine", 5),
        ] {
            let q = map.quests.iter().find(|q| q.id == id).unwrap();
            assert!(q.group);
            assert_eq!(q.recommended_players, players);
            assert_eq!(q.objectives[0].target, kind);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10);
            let reward = item(q.reward_item.as_deref().unwrap()).unwrap();
            assert_eq!(reward.rarity, "rare");
            assert_eq!(reward.required_level, 55);
        }
    }

    #[test]
    fn moonspore_has_reciprocal_gates_seven_materials_and_three_elite_quests() {
        let w = world();
        let map = &w.maps[16];
        assert_eq!(map.name, "The Moonspore Canopy");
        assert_eq!(map.levels, Some([55, 60]));
        assert_eq!(w.spawns.iter().filter(|s| s.zone == 16).count(), 254);
        assert_eq!(authored_counts(map).1, 13);
        assert!(map.portals.iter().any(|p| p.to == 15));
        assert!(w.maps[15].portals.iter().any(|p| p.to == 16));
        assert!(map.npcs.iter().any(|n| n.id == "travel_lamplight"));
        for (kind, level, material_id, elite) in [
            ("glowcapgrazer", 55, "glowcap", false),
            ("silkwing", 56, "moon_silk", false),
            ("rootlurker", 57, "root_heart", false),
            ("lanternwraith", 58, "wraith_lantern", false),
            ("mireheart", 58, "mireheart_seed", true),
            ("silverwidow", 59, "widow_silk", true),
            ("nightbloom", 60, "nightbloom_petal", true),
        ] {
            let enemy = w
                .slimes
                .iter()
                .find(|s| s.kind == kind && s.zone == 16)
                .unwrap();
            assert_eq!(enemy.level, level);
            assert_eq!(enemy.elite, elite);
            assert_eq!(crate::items::material(kind), material_id);
            assert!(item(material_id).is_some());
            assert!(enemy.gold >= 3000);
        }
        for (id, kind, players) in [
            ("moonspore_mireheart", "mireheart", 3),
            ("moonspore_widow", "silverwidow", 3),
            ("moonspore_bloom", "nightbloom", 5),
        ] {
            let q = map.quests.iter().find(|q| q.id == id).unwrap();
            assert!(q.group);
            assert_eq!(q.recommended_players, players);
            assert_eq!(q.objectives[0].target, kind);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10);
            let reward = item(q.reward_item.as_deref().unwrap()).unwrap();
            assert_eq!(reward.rarity, "rare");
            assert_eq!(reward.required_level, 60);
        }
    }

    #[test]
    fn lanternmere_has_a_travel_master_and_valid_quests_levelled_fifteen_to_twenty() {
        let w = world();
        let map = &w.maps[3];
        assert_eq!(
            map.city.as_ref().map(|c| (c.x0, c.x1, c.y0, c.y1)),
            Some((154., 202., 69., 94.))
        );
        assert_eq!(authored_npc_count(map), 24);
        assert_eq!(authored_counts(map).1, 34);
        assert_eq!(
            map.quests
                .iter()
                .filter(|q| q.repeatable && !overlay_quest(&q.id))
                .count(),
            3
        );
        let mut roots = 0;
        for q in map.quests.iter().filter(|q| !overlay_quest(&q.id)) {
            assert!(q.id.starts_with("fen_") && q.npc.starts_with("fen_"));
            assert!((15..=20).contains(&q.level), "{} level {}", q.id, q.level);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10, "{}", q.id);
            assert!(q.reward_gold >= 300);
            roots += (q.requires.is_none() && q.auto_level.is_none()) as usize;
            if let Some(id) = &q.requires {
                let prereq = map
                    .quests
                    .iter()
                    .find(|p| &p.id == id)
                    .expect("prerequisite is in the town");
                assert!(prereq.level <= q.level, "{} unlocks upward", q.id);
            }
            assert!(map.npcs.iter().any(|n| n.id == q.npc), "{} giver", q.id);
            for o in &q.objectives {
                match o.kind.as_str() {
                    "talk" => assert!(map.npcs.iter().any(|n| n.id == o.target)),
                    "kill" => {
                        assert!(o.target == "any" || map.slimes.iter().any(|s| s.kind == o.target))
                    }
                    "reach" => assert!(w.maps.iter().any(|m| m.name == o.target)),
                    // The reshaped zones also ask for materials, visits, holds, escorts and chimes.
                    "bring" => assert!(item(&o.target).is_some_and(|i| i.kind == "material")),
                    "visit" | "hold" | "memory" | "echo" => {
                        assert!(map.places.iter().any(|p| p.id == o.target))
                    }
                    "chime" => assert!(map.places.iter().any(|p| p.chain == o.target)),
                    "escort" => assert!(
                        map.npcs
                            .iter()
                            .any(|n| n.id == o.target && n.escort.is_some())
                    ),
                    other => panic!("objective {other}"),
                }
            }
        }
        assert_eq!(roots, 1, "one introduction unlocks everything");
        for kind in ["toad", "croc", "knight", "hydra"] {
            assert!(
                map.quests
                    .iter()
                    .any(|q| q.objectives.iter().any(|o| o.target == kind)),
                "no {kind} hunt"
            );
        }
        let vanguard = map.quests.iter().find(|q| q.id == "fen_vanguard").unwrap();
        assert_eq!(vanguard.objectives.len(), 4);
        let welcome = map.quests.iter().find(|q| q.id == "fen_welcome").unwrap();
        assert_eq!(welcome.objectives.len(), 6, "meet everyone else in town");
        // The town: NPCs on free ground inside the sanctuary, no enemy within eight units, buildings in the way of nobody.
        for npc in map.npcs.iter().filter(|n| !overlay_npc(&n.id)) {
            let point = Point { x: npc.x, y: npc.y };
            assert!(
                free_for_player(map, point),
                "{} stands on free ground",
                npc.id
            );
            assert!(map.in_city(point), "{} is inside the town", npc.id);
            assert!(
                w.slimes
                    .iter()
                    .filter(|s| s.zone == 3)
                    .all(|s| s.point().distance(point) > 8.)
            );
        }
        assert!(
            map.in_city(map.spawn),
            "the arrival point is inside the sanctuary"
        );
        assert!(
            map.objects.iter().filter(|o| o.width > 0.).count() >= 8,
            "houses, stalls and benches"
        );
    }

    #[test]
    fn the_lanternmere_tour_checks_giver_zone_prerequisites_and_pays_each_reward_once() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        // Out of zone the giver is not reachable.
        w.interact(1, "fen_reeve", Some("quest:accept:fen_welcome"));
        assert!(w.players[&1].character.quests.is_empty());
        w.players.get_mut(&1).unwrap().character.zone = 3;
        quest_interact(&mut w, "fen_ranger", Some("quest:accept:fen_toads"));
        quest_interact(&mut w, "fen_trader", Some("quest:accept:fen_welcome"));
        assert!(
            w.players[&1].character.quests.is_empty(),
            "locked or wrong giver"
        );
        quest_interact(&mut w, "fen_reeve", Some("quest:accept:fen_welcome"));
        for npc in [
            "fen_lamplighter",
            "fen_healer",
            "fen_trader",
            "fen_ranger",
            "fen_scholar",
            "fen_ferryman",
        ] {
            quest_interact(&mut w, npc, None);
        }
        assert_eq!(
            w.players[&1].character.quests[0].counts,
            vec![1, 1, 1, 1, 1, 1]
        );
        let level = w.players[&1].character.level;
        quest_interact(&mut w, "fen_reeve", Some("quest:claim:fen_welcome"));
        // A Human hero earns 5% more quest gold.
        let (xp, gold) = (crate::model::level_adjusted_xp(xp_to_level(15) / 10, level, 15), 315);
        let c = &w.players[&1].character;
        assert_eq!(c.gold, gold);
        let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
        assert_eq!(paid, xp);
        assert_eq!(
            w.store.load(token).unwrap().unwrap().quests[0].completions,
            1
        );
        quest_interact(&mut w, "fen_reeve", Some("quest:claim:fen_welcome"));
        assert_eq!(w.players[&1].character.gold, gold, "no duplicate reward");
        quest_interact(&mut w, "fen_ranger", Some("quest:accept:fen_toads"));
        assert_eq!(w.players[&1].character.quests[1].counts, vec![0]);
    }

    #[test]
    fn gloamfen_kills_credit_only_gloamfen_quests_and_the_killer() {
        let mut w = world();
        let _r1 = join(&mut w, 1, Class::Warrior);
        let _r2 = join(&mut w, 2, Class::Mage);
        for id in [1, 2] {
            w.players.get_mut(&id).unwrap().character.zone = 3;
        }
        quest_interact(&mut w, "fen_reeve", Some("quest:accept:fen_welcome"));
        w.players.get_mut(&1).unwrap().character.quests[0].completions = 1;
        quest_interact(&mut w, "fen_ranger", Some("quest:accept:fen_toads"));
        quest_interact(&mut w, "fen_trader", Some("quest:accept:fen_bounty"));
        let kill = |w: &mut World, zone: usize, kind: &str| {
            let i = w
                .slimes
                .iter()
                .position(|s| s.zone == zone && s.kind == kind)
                .unwrap();
            w.hit_slime(i, 1, 1_000_000., false);
        };
        let find = |w: &World, id: &str| {
            w.players[&1]
                .character
                .quests
                .iter()
                .find(|q| q.id == id)
                .unwrap()
                .counts
                .clone()
        };
        kill(&mut w, 3, "toad");
        assert_eq!(find(&w, "fen_toads"), vec![1]);
        assert_eq!(find(&w, "fen_bounty"), vec![1]);
        assert!(
            w.players[&2].character.quests.is_empty(),
            "only the killer is credited"
        );
        kill(&mut w, 3, "hydra");
        assert_eq!(find(&w, "fen_toads"), vec![1], "kind-specific");
        assert_eq!(find(&w, "fen_bounty"), vec![2]);
        kill(&mut w, 2, "wyrm");
        assert_eq!(
            find(&w, "fen_bounty"),
            vec![2],
            "glacier enemies do not count in the fen"
        );
        // And a fen kill counts for nothing at the glacier camp.
        w.players.get_mut(&1).unwrap().character.zone = 2;
        quest_interact(&mut w, "rime_warden", Some("quest:accept:rime_welcome"));
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .quests
            .last_mut()
            .unwrap()
            .completions = 1;
        quest_interact(&mut w, "rime_trader", Some("quest:accept:rime_bounty"));
        let before = find(&w, "rime_bounty");
        kill(&mut w, 3, "knight");
        assert_eq!(
            find(&w, "rime_bounty"),
            before,
            "fen enemies do not count at the glacier"
        );
    }

    #[test]
    fn the_summit_gate_leads_to_gloamfen_saves_the_zone_and_the_way_back_works() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        // 2 and 3 share a border: the crossing is a seam, not a gate.
        w.players.get_mut(&1).unwrap().character.zone = 2;
        w.time += PORTAL_DELAY + 0.1;
        let arrival = cross_seam(&mut w, 1, 2, 3);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 3);
        assert!(c.point().distance(arrival) < 1e-6);
        assert_eq!(
            w.store.load(&token).unwrap().unwrap().zone,
            3,
            "the zone saves at once"
        );
        assert_eq!(w.snapshot_for(3)["players"][0]["zone"], 3);
        assert!(w.snapshot_for(2)["players"].as_array().unwrap().is_empty());
        // (A seamless crossing sends no "entering" notice: the world simply continues.)
        // No instant bounce on the arrival point; then the way back works.
        w.use_portal(1);
        assert_eq!(w.players[&1].character.zone, 3);
        w.time += PORTAL_DELAY + 0.1;
        let back = cross_seam(&mut w, 1, 3, 2);
        assert_eq!(w.players[&1].character.zone, 2);
        assert!(w.players[&1].character.point().distance(back) < 1e-6);
        // Dying in Gloamfen leaves a ghost in Gloamfen (corpse run).
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = 3;
            p.character.hp = 0.;
            p.dead_time = 3.3;
        }
        w.update_player(1);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 3);
        assert!(c.ghost, "a fallen hero wakes as a ghost at a graveyard of the same zone");
    }

    #[test]
    fn gloamfen_is_isolated_from_the_other_zones_and_lanternmere_is_a_sanctuary() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let _rx2 = join(&mut w, 2, Class::Mage);
        w.players.get_mut(&1).unwrap().character.zone = 3;
        w.players.get_mut(&2).unwrap().character.zone = 2;
        for (zone, count) in [(0, 277), (1, 352), (2, 287), (3, 231)] {
            let view = w.snapshot_for(zone);
            assert_eq!(
                view["slimes"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .filter(|s| !overlay_enemy(s["kind"].as_str().unwrap_or("")))
                    .count(),
                count,
                "zone {zone} enemies"
            );
            assert!(
                view["slimes"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .all(|s| s["zone"] == zone)
            );
        }
        // A glacier player cannot target or provoke a toad standing at the same coordinates.
        let toad = w
            .slimes
            .iter()
            .position(|s| s.zone == 3 && s.kind == "toad")
            .unwrap();
        let spot = w.slimes[toad].point();
        {
            let c = &mut w.players.get_mut(&2).unwrap().character;
            c.x = spot.x;
            c.y = spot.y + 1.;
        }
        w.message(2, ClientMessage::Target { id: toad });
        assert_ne!(w.players[&2].target, Some(toad));
        w.slimes[toad].atk_cd = 0.;
        w.update_slime(toad);
        assert_eq!(w.slimes[toad].state, "idle", "no chase across zones");
        // The town heals, blocks damage and makes a pursuing enemy let go.
        w.players.get_mut(&1).unwrap().character.hp = 10.;
        quest_interact(&mut w, "fen_healer", Some("blessing"));
        let c = &w.players[&1].character;
        assert_eq!(c.hp, c.max_hp());
        w.hurt_player(1, 1000., Point::default());
        assert_eq!(
            w.players[&1].character.hp,
            w.players[&1].character.max_hp(),
            "the town blocks enemy damage"
        );
        w.slimes[toad].x = 64.;
        w.slimes[toad].y = 35.;
        w.slimes[toad].target = Some(1);
        w.slimes[toad].state = "chase".into();
        w.update_slime(toad);
        assert!(
            w.slimes[toad].target.is_none(),
            "the town drops chase targets"
        );
        assert!(!w.maps[3].in_city(w.slimes[toad].point()));
    }

    // ---- Skaldholm (zone 4): a walled city with no enemies, walking townspeople and hand-in quests ----
    const CITY: usize = 4;

    #[test]
    fn skaldholm_is_a_big_enemy_free_city_with_a_hundred_houses_a_wall_and_a_gate_pair() {
        let w = world();
        let map = &w.maps[CITY];
        assert!(
            zone_count(&w) >= 34,
            "Skaldholm is the fifth map; every later zone is added after it"
        );
        assert_eq!(map.name, "Skaldholm");
        assert_eq!(
            map.size, 184,
            "the rebuilt city: one frame with its four neighbours (docs/skaldholm-rebuild.md)"
        );
        assert_eq!(map.size % 8, 0, "whole ground chunks");
        assert!(map.slimes.is_empty() && w.slimes.iter().all(|s| s.zone != CITY));
        assert!(
            map.levels.is_none(),
            "a safe city has no recommended levels"
        );
        let count = |kind: &str| {
            let text = include_str!("../../world/map.txt");
            let all: serde_json::Value = serde_json::from_str(text).unwrap();
            all["zones"][CITY - 1]["objects"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|o| o["kind"] == kind)
                .count()
        };
        // 100 timber houses with a street-and-number sign, plus the halls: a hall, an archive, a guildhall, an inn, a smithy ...
        let houses = {
            let text = include_str!("../../world/map.txt");
            let all: serde_json::Value = serde_json::from_str(text).unwrap();
            all["zones"][CITY - 1]["objects"]
                .as_array()
                .unwrap()
                .iter()
                .filter(|o| o["kind"] == "house" && o["sign"] == "live")
                .count()
        };
        assert!(
            (100..=104).contains(&houses),
            "about a hundred houses, got {houses}"
        );
        // The city has no wall of its own: the four neighbours' walls enclose it (void collision lies beyond its ground).
        assert!(
            count("tower") <= 2 && (1..=40).contains(&count("rampart")),
            "no wall of its own but the east wall's run from the Crags' wall down to Greenmeadow's"
        );
        assert!(count("void") > 0);
        assert_eq!(count("grandfountain"), 1);
        assert_eq!(count("meetingstone"), 1);
        assert!(count("stall") >= 14 && count("lamp") >= 30);
        // The great fountain sits in the middle of the plaza the city names.
        let city = map.city.as_ref().unwrap();
        assert!(city.contains(map.spawn), "you arrive inside the city");
        let fountain = {
            let all: serde_json::Value =
                serde_json::from_str(include_str!("../../world/map.txt")).unwrap();
            let o = all["zones"][CITY - 1]["objects"]
                .as_array()
                .unwrap()
                .iter()
                .find(|o| o["kind"] == "grandfountain")
                .unwrap()
                .clone();
            Point {
                x: o["x"].as_f64().unwrap(),
                y: o["y"].as_f64().unwrap(),
            }
        };
        assert!(map.in_city(fountain));
        // Gates: the glacier's Skaldholm Gate brings you to the forecourt, the Glacier Gate takes you back to its arrival.
        let up = w.maps[2]
            .portals
            .iter()
            .find(|p| p.id == "city_gate")
            .unwrap();
        let down = &map.portals[0];
        assert_eq!((up.to, down.to), (CITY, 2));
        // One doorway in one frame: the vault drops you just inside the arch, on free ground, and the offsets cancel.
        assert!(free_for_player(map, Point { x: up.tx, y: up.ty }));
        assert_eq!(down.id, "glacier_gate");
        let (va, vb) = (up.vault.unwrap(), down.vault.unwrap());
        assert!((va[0] + vb[0]).abs() < 0.011 && (va[1] + vb[1]).abs() < 0.011);
        let outside_gate = |gate: &Portal, p: Point| {
            p.distance(Point {
                x: gate.x,
                y: gate.y,
            }) > gate.r + 0.5
        };
        assert!(
            outside_gate(down, map.spawn),
            "the forecourt arrival is clear of the Glacier Gate"
        );
        assert!(
            outside_gate(
                up,
                Point {
                    x: down.tx,
                    y: down.ty
                }
            ),
            "the summit arrival is clear of the Skaldholm Gate"
        );
        // Everything solid is inside the map.
        for o in &map.objects {
            assert!(o.x > 0. && o.y > 0. && o.x < 184. && o.y < 184.);
        }
    }

    #[test]
    fn skaldholm_people_stand_on_free_ground_and_everything_is_reachable_on_foot_from_the_gate() {
        let w = world();
        let map = &w.maps[CITY];
        let start = map.spawn;
        let steps = walk_steps(map, start);
        let reach = |p: Point| {
            steps
                .get(&((p.x / 0.5) as i32, (p.y / 0.5) as i32))
                .copied()
        };
        let mut ids = std::collections::HashSet::new();
        let mut walkers = 0;
        for npc in map.npcs.iter().filter(|n| !overlay_npc(&n.id)) {
            assert!(ids.insert(&npc.id), "{} is unique", npc.id);
            if npc.route.is_empty() {
                let p = Point { x: npc.x, y: npc.y };
                assert!(free_for_player(map, p), "{} stands on free ground", npc.id);
                assert!(
                    reach(p).is_some(),
                    "{} can be reached from the gate",
                    npc.id
                );
                assert!(map.in_city(p), "{} is inside the walls", npc.id);
            } else {
                walkers += 1;
            }
        }
        assert!(map.npcs.len() >= 40, "{} people", map.npcs.len());
        assert!(walkers >= 12, "{walkers} walk");
        // The plaza, the stone court, every door and the south band can all be walked to.
        let inside = |id: &str| {
            let p = map.portals.iter().find(|p| p.id == id).unwrap();
            let w = p.walk.unwrap();
            Point {
                x: p.x - 3. * f64::from(w[0]),
                y: p.y - 3. * f64::from(w[1]),
            }
        };
        let fountain = {
            let all: serde_json::Value =
                serde_json::from_str(include_str!("../../world/map.txt")).unwrap();
            let o = all["zones"][CITY - 1]["objects"]
                .as_array()
                .unwrap()
                .iter()
                .find(|o| o["kind"] == "grandfountain")
                .unwrap()
                .clone();
            Point {
                x: o["x"].as_f64().unwrap(),
                y: o["y"].as_f64().unwrap(),
            }
        };
        for (name, p) in [
            (
                "plaza",
                Point {
                    x: fountain.x,
                    y: fountain.y + 9.,
                },
            ),
            ("Rimeveil door", inside("glacier_gate")),
            ("Greenmeadow door", inside("path_4_0")),
            ("Crags door", inside("path_4_1")),
            ("Gloamfen door", inside("path_4_3")),
        ] {
            assert!(reach(p).is_some(), "{name} is reachable");
        }
        // No wall of its own: beyond the ground there is void, so the doors are the only way out.
        assert!(
            !free_for_player(map, Point { x: 30., y: 2. }),
            "north of the ground is solid"
        );
        assert!(
            !free_for_player(map, Point { x: 8., y: 120. }),
            "west of the ground is solid"
        );
        let far = reach(inside("path_4_0")).unwrap() as f64 * 0.5;
        assert!(
            far > 20. && far < 160.,
            "the spawn to the south door is a real walk: {far}"
        );
    }

    #[test]
    fn walking_townspeople_follow_their_loop_pause_at_corners_and_never_cross_scenery() {
        let walker: Npc = serde_json::from_value(json!({
            "id": "t", "name": "T", "role": "r", "x": 0.0, "y": 0.0, "dialogue": "", "offers": [],
            "route": [[0.0, 0.0], [10.0, 0.0], [10.0, 5.0]], "speed": 2.0, "pause": 1.0, "phase": 0.5
        }))
        .unwrap();
        let diagonal = 125f64.sqrt();
        let cycle = 1. + 5. + 1. + 2.5 + 1. + diagonal / 2.;
        for (time, x, y) in [
            (0.0, 0.0, 0.0),  // pausing at the first corner
            (1.0, 1.0, 0.0),  // half a second into the first leg
            (6.0, 10.0, 0.0), // pausing at the second corner
            (8.0, 10.0, 3.0),
            (
                11.0 - 0.5,
                10.0 - 0.894_427_190_999_916,
                5.0 - 0.447_213_595_499_958,
            ),
            (16.0, 0.0, 0.0),
        ] {
            let p = walker.position_at(time);
            assert!(
                (p.x - x).abs() < 1e-6 && (p.y - y).abs() < 1e-6,
                "t={time}: {p:?} want ({x},{y})"
            );
        }
        // Periodic, continuous and never faster than its speed.
        for t in [0.3, 4.7, 9.9, 13.1] {
            let (a, b) = (walker.position_at(t), walker.position_at(t + cycle));
            assert!(a.distance(b) < 1e-6, "periodic at {t}");
            let step = a.distance(walker.position_at(t + 0.05));
            assert!(step <= 2.0 * 0.05 + 1e-9, "no jumps at {t}");
        }
        // A person without a loop (or without a speed) stays where the map put them.
        let still: Npc = serde_json::from_value(json!({
            "id": "s", "name": "S", "role": "r", "x": 3.0, "y": 4.0, "dialogue": "", "offers": [],
            "route": [[0.0, 0.0], [10.0, 0.0]], "speed": 0.0
        }))
        .unwrap();
        assert_eq!(
            (still.position_at(99.).x, still.position_at(99.).y),
            (3., 4.)
        );
        // The city's walkers: every point of every loop is clear ground, at every moment they move.
        let w = world();
        let map = &w.maps[CITY];
        let walkers: Vec<_> = map.npcs.iter().filter(|n| !n.route.is_empty()).collect();
        assert!(walkers.len() >= 12);
        for npc in &walkers {
            assert!(
                npc.speed > 0. && npc.speed < 4. && npc.pause >= 0.,
                "{} walks at a human pace",
                npc.id
            );
            let mut t = 0.;
            while t < 300. {
                let p = npc.position_at(t);
                assert!(
                    free_for_player(map, p),
                    "{} would walk through scenery at t={t}: {p:?}",
                    npc.id
                );
                assert!(map.in_city(p), "{} stays inside the walls", npc.id);
                t += 0.5;
            }
            let start = npc.position_at(-npc.phase);
            assert!(
                start.distance(Point {
                    x: npc.route[0][0],
                    y: npc.route[0][1]
                }) < 1e-6,
                "{} starts at its first corner",
                npc.id
            );
        }
        assert!(
            walkers.iter().any(|n| n.pause > 0.) && walkers.iter().any(|n| n.pause == 0.),
            "strollers and loiterers"
        );
        let a = walkers.iter().find(|n| n.id == "city_kid_lotta").unwrap();
        let b = walkers.iter().find(|n| n.id == "city_kid_pelle").unwrap();
        assert!(
            a.position_at(10.).distance(b.position_at(10.)) > 3.,
            "the children are spread round the fountain"
        );
    }

    #[test]
    fn talking_to_a_walking_person_checks_the_distance_to_where_they_are_now() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        w.players.get_mut(&1).unwrap().character.zone = CITY;
        let walker = w.maps[CITY]
            .npcs
            .iter()
            .find(|n| n.id == "city_watch_trade")
            .unwrap()
            .clone();
        // Where the watchman was at t=3 and at t=40 are far apart.
        let (a, b) = (walker.position_at(3.), walker.position_at(40.));
        assert!(a.distance(b) > 10., "{a:?} {b:?}");
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.x = a.x;
            c.y = a.y;
        }
        w.time = 3.;
        w.players.get_mut(&1).unwrap().service_at = -99.;
        let mut rx = {
            let (tx, rx) = mpsc::channel(256);
            w.players.get_mut(&1).unwrap().peer = tx;
            rx
        };
        w.interact(1, "city_watch_trade", None);
        let first = rx.try_recv().unwrap();
        assert_eq!(
            first["type"], "dialogue",
            "standing at the watchman's place at t=3 works: {first}"
        );
        // Standing in the same place at t=40, the watchman has long gone.
        w.time = 40.;
        w.interact(1, "city_watch_trade", None);
        let second = rx.try_recv().unwrap();
        assert_eq!(second["type"], "error");
        assert!(second["text"].as_str().unwrap().contains("closer"));
        // ... and walking up to where they are now works again.
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.x = b.x + 1.0;
            c.y = b.y;
        }
        w.interact(1, "city_watch_trade", None);
        assert_eq!(rx.try_recv().unwrap()["type"], "dialogue");
    }

    #[test]
    fn skaldholm_has_eleven_valid_quests_mostly_errands_between_the_maps() {
        let w = world();
        let map = &w.maps[CITY];
        // The arena trials (`gauntlet`) are the steward's, not the city's errands: world/gauntlet_tests.rs checks them.
        let errands: Vec<&Quest> = map
            .quests
            .iter()
            .filter(|q| q.gauntlet_level().is_none() && !overlay_quest(&q.id))
            .collect();
        assert_eq!(errands.len(), 14);
        assert_eq!(
            map.quests
                .iter()
                .filter(|q| q.repeatable && !overlay_quest(&q.id))
                .count(),
            1
        );
        let all_npcs: Vec<(usize, &Npc)> = w
            .maps
            .iter()
            .enumerate()
            .flat_map(|(z, m)| m.npcs.iter().map(move |n| (z, n)))
            .collect();
        let (mut roots, mut far_talk, mut bring_quests) = (0, std::collections::BTreeSet::new(), 0);
        for q in errands.iter().copied() {
            assert!(q.id.starts_with("city_") && q.npc.starts_with("city_"));
            assert!((11..=20).contains(&q.level), "{} level {}", q.id, q.level);
            assert_eq!(q.reward_xp, xp_to_level(q.level) / 10, "{}", q.id);
            assert!(q.reward_gold >= 250, "{}", q.id);
            roots += (q.requires.is_none() && q.auto_level.is_none()) as usize;
            if let Some(id) = &q.requires {
                let prereq = map
                    .quests
                    .iter()
                    .find(|p| &p.id == id)
                    .expect("the prerequisite is in the city");
                assert!(prereq.level <= q.level, "{} unlocks upward", q.id);
            }
            assert!(map.npcs.iter().any(|n| n.id == q.npc), "{} giver", q.id);
            assert!(q.objectives.iter().all(|o| o.count >= 1));
            bring_quests += q.has_bring() as usize;
            for o in &q.objectives {
                match o.kind.as_str() {
                    "talk" => {
                        let (zone, _) = all_npcs
                            .iter()
                            .find(|(_, n)| n.id == o.target)
                            .unwrap_or_else(|| panic!("{} names {}", q.id, o.target));
                        if *zone != CITY {
                            far_talk.insert(*zone);
                        }
                    }
                    "bring" => {
                        let wanted = crate::items::item(&o.target)
                            .unwrap_or_else(|| panic!("{} asks for {}", q.id, o.target));
                        assert_eq!(wanted.kind, "material", "{}", q.id);
                    }
                    "reach" => assert!(w.maps.iter().any(|m| m.name == o.target)),
                    "kill" => assert!(
                        map.portals
                            .iter()
                            .any(|p| w.maps[p.to].slimes.iter().any(|s| s.kind == o.target))
                    ),
                    other => panic!("{} has a {other} objective", q.id),
                }
            }
        }
        assert_eq!(roots, 1, "one introduction unlocks everything");
        assert!(bring_quests >= 6, "{bring_quests} hand-in quests");
        assert_eq!(
            far_talk.into_iter().collect::<Vec<_>>(),
            vec![0, 1, 2, 3],
            "people to meet in all four earlier maps"
        );
        // A material from each earlier map is wanted somewhere.
        for item in [
            "slime_gel",
            "ember_core",
            "frost_pelt",
            "toad_gland",
            "hydra_fang",
        ] {
            assert!(
                map.quests.iter().any(|q| {
                    q.objectives.iter().any(|o| {
                        o.target == item || crate::items::item(&o.target).is_some_and(|i| i.quest_material.as_deref() == Some(item))
                    })
                }),
                "{item}"
            );
        }
        // The people who give errands and sell things.
        for id in [
            "city_captain",
            "city_steward",
            "city_herald",
            "city_alchemist",
            "city_smith",
            "city_guildmaster",
            "city_healer",
            "city_bard",
            "city_librarian",
            "city_stonewarden",
        ] {
            assert!(map.npcs.iter().any(|n| n.id == id), "{id}");
        }
        let guild = map
            .npcs
            .iter()
            .find(|n| n.id == "city_guildmaster")
            .unwrap();
        // Stew plus every bag tier since the bag shop work (docs/bag-tiers.md): the Linen Satchel and ten tiers.
        let offered = |id: &str| guild.offers.iter().any(|o| o.id == id);
        assert!(
            guild.buys && offered("buy_traveler_stew") && offered("satchel") && offered("bag_l90")
        );
        assert!(
            map.npcs
                .iter()
                .any(|n| n.offers.iter().any(|o| o.heal >= 10000.)),
            "a healer"
        );
    }

    #[test]
    fn a_talk_objective_is_credited_when_you_speak_to_someone_in_another_map() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        // Accept the herald's letters (the welcome quest first, since it unlocks them).
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.zone = CITY;
            c.quests.push(QuestProgress {
                id: "city_welcome".into(),
                counts: vec![1; 5],
                claimed: true,
                completions: 1,
            });
        }
        // Talking in another map before accepting counts for nothing.
        for (zone, npc) in [(0, "gatekeeper"), (1, "crags_captain")] {
            w.players.get_mut(&1).unwrap().character.zone = zone;
            quest_interact(&mut w, npc, None);
        }
        assert!(
            w.players[&1]
                .character
                .quests
                .iter()
                .all(|q| q.id == "city_welcome")
        );
        w.players.get_mut(&1).unwrap().character.zone = CITY;
        quest_interact(&mut w, "city_herald", Some("quest:accept:city_seals"));
        assert_eq!(w.players[&1].character.quests[1].counts, vec![0, 0, 0, 0]);
        // Now walk the four maps: each leader ticks off one objective, in any order, and a repeat adds nothing.
        for (zone, npc) in [
            (2, "rime_warden"),
            (0, "gatekeeper"),
            (3, "fen_reeve"),
            (0, "gatekeeper"),
            (1, "crags_captain"),
        ] {
            w.players.get_mut(&1).unwrap().character.zone = zone;
            quest_interact(&mut w, npc, None);
        }
        assert_eq!(w.players[&1].character.quests[1].counts, vec![1, 1, 1, 1]);
        // Speaking to the herald with the quest done pays out once.
        w.players.get_mut(&1).unwrap().character.zone = CITY;
        quest_interact(&mut w, "city_herald", Some("quest:claim:city_seals"));
        let c = &w.players[&1].character;
        assert_eq!(c.gold, 546);
        assert!(c.quests[1].claimed && c.quests[1].completions == 1);
        // Kills are still credited only inside the killer's own zone: a kill in the glacier touches no city quest.
        let mut c2 = c.clone();
        quest_progress(&mut c2, &w.maps[2].quests, "kill", "crab");
        assert_eq!(c2.quests[1].counts, vec![1, 1, 1, 1]);
    }

    /// The quest-only item of `quest` that is made from `material` (QUEST-ITEM-DROPS).
    fn qi(quest: &str, material: &str) -> String {
        ITEMS
            .iter()
            .find(|i| i.id.starts_with(&format!("qi_{quest}")) && i.quest_material.as_deref() == Some(material))
            .unwrap_or_else(|| panic!("no quest item for {quest}/{material}"))
            .id
            .clone()
    }
    fn give(w: &mut World, item: &str, n: u32) {
        w.players.get_mut(&1).unwrap().character.add_item(item, n);
    }
    fn counts(w: &World, quest: &str) -> Vec<u32> {
        w.players[&1]
            .character
            .quests
            .iter()
            .find(|q| q.id == quest)
            .unwrap()
            .counts
            .clone()
    }
    fn city_player(w: &mut World) {
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.zone = CITY;
        c.quests.push(QuestProgress {
            id: "city_welcome".into(),
            counts: vec![1; 5],
            claimed: true,
            completions: 1,
        });
    }

    #[test]
    fn hand_in_objectives_count_the_bag_take_exactly_the_items_and_pay_once() {
        let mut w = world();
        city_player(&mut w);
        // The quest asks for its own quest items (QUEST-ITEM-DROPS), made from slime gel and blue gel.
        let (gel, blue) = (qi("city_gel", "slime_gel"), qi("city_gel", "blue_gel"));
        // Materials gathered before accepting already count.
        give(&mut w, &gel, 10);
        give(&mut w, &blue, 3);
        quest_interact(&mut w, "city_alchemist", Some("quest:accept:city_gel"));
        assert_eq!(
            counts(&w, "city_gel"),
            vec![8, 3],
            "up to the count, from the bag"
        );
        // Short of the blue gel: the reward is refused and nothing is taken.
        quest_interact(&mut w, "city_alchemist", Some("quest:claim:city_gel"));
        assert_eq!(w.players[&1].character.gold, 0);
        assert_eq!(w.players[&1].character.quantity(&gel), 10);
        assert!(
            !w.players[&1]
                .character
                .quests
                .iter()
                .find(|q| q.id == "city_gel")
                .unwrap()
                .claimed
        );
        // A tick later the count follows the bag as items arrive and leave.
        give(&mut w, &blue, 5);
        w.update_player(1);
        assert_eq!(counts(&w, "city_gel"), vec![8, 4], "capped at the count");
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .consume_item(&gel, 5);
        w.update_player(1);
        assert_eq!(
            counts(&w, "city_gel"),
            vec![5, 4],
            "selling takes progress back"
        );
        quest_interact(&mut w, "city_alchemist", Some("quest:claim:city_gel"));
        assert_eq!(
            w.players[&1].character.gold,
            0,
            "no reward while a hand-in is short"
        );
        give(&mut w, &gel, 4);
        quest_interact(&mut w, "city_alchemist", Some("quest:claim:city_gel"));
        let c = &w.players[&1].character;
        assert_eq!(c.gold, 504, "reward paid");
        // Exactly 8 and 4 were taken, and the copies left over (1 gel, 4 blue) are discarded: no other quest needs them.
        assert_eq!((c.quantity(&gel), c.quantity(&blue)), (0, 0));
        assert!(
            c.quests
                .iter()
                .find(|q| q.id == "city_gel")
                .unwrap()
                .claimed
        );
        let before = c.gold;
        quest_interact(&mut w, "city_alchemist", Some("quest:claim:city_gel"));
        assert_eq!(w.players[&1].character.gold, before, "no second reward");
        assert_eq!(
            w.players[&1].character.quantity(&gel),
            0,
            "nothing more is taken"
        );
        // The count freezes once claimed: later items do not change a finished quest.
        give(&mut w, &gel, 20);
        w.update_player(1);
        assert_eq!(
            counts(&w, "city_gel"),
            vec![8, 4],
            "a finished quest keeps its count"
        );
    }

    #[test]
    fn the_standing_order_can_be_handed_in_again_and_again() {
        let mut w = world();
        city_player(&mut w);
        let (fang, shell) = (qi("city_order", "magma_fang"), qi("city_order", "rime_shell"));
        quest_interact(&mut w, "city_guildmaster", Some("quest:accept:city_order"));
        for round in 1..=2u32 {
            give(&mut w, &fang, 3);
            give(&mut w, &shell, 4);
            w.update_player(1);
            assert_eq!(counts(&w, "city_order"), vec![3, 3]);
            quest_interact(&mut w, "city_guildmaster", Some("quest:claim:city_order"));
            let c = &w.players[&1].character;
            assert_eq!(
                c.quests
                    .iter()
                    .find(|q| q.id == "city_order")
                    .unwrap()
                    .completions,
                round
            );
            assert_eq!(c.quantity(&fang), 0);
            assert_eq!(c.quantity(&shell), 0, "the spare shell is discarded at the hand-in: nothing else needs it");
            quest_interact(&mut w, "city_guildmaster", Some("quest:accept:city_order"));
            // Accepting again starts from nothing: neither the handed-in copies nor the discarded spare are left.
            assert_eq!(counts(&w, "city_order"), vec![0, 0]);
        }
        assert_eq!(w.players[&1].character.gold, 2 * 567);
    }

    #[test]
    fn the_whole_city_questline_runs_from_the_gate_captain_to_the_steward() {
        /// Claims a quest and returns the experience it owes at the hero's level at that moment.
        fn claim(w: &mut World, npc: &str, quest: &str) -> u32 {
            let q = w.maps[CITY].quests.iter().find(|q| q.id == quest).unwrap();
            let due = crate::model::level_adjusted_xp(q.reward_xp, w.players[&1].character.level, q.level);
            quest_interact(w, npc, Some(&format!("quest:claim:{quest}")));
            due
        }
        let mut owed = 0;
        let mut w = world();
        city_player(&mut w);
        w.players.get_mut(&1).unwrap().character.quests.clear();
        // Welcome: five people to meet.
        quest_interact(&mut w, "city_captain", Some("quest:accept:city_welcome"));
        for npc in [
            "city_herald",
            "city_librarian",
            "city_guildmaster",
            "city_stonewarden",
            "city_healer",
        ] {
            quest_interact(&mut w, npc, None);
        }
        owed += claim(&mut w, "city_captain", "city_welcome");
        // Errands: people in the other maps ...
        quest_interact(&mut w, "city_herald", Some("quest:accept:city_seals"));
        quest_interact(&mut w, "city_bard", Some("quest:accept:city_hearths"));
        quest_interact(&mut w, "city_librarian", Some("quest:accept:city_archive"));
        for (zone, npc) in [
            (0, "gatekeeper"),
            (0, "baker"),
            (1, "crags_captain"),
            (1, "crags_scout"),
            (2, "rime_warden"),
            (2, "rime_loremaster"),
            (3, "fen_reeve"),
            (3, "fen_ferryman"),
            (3, "fen_scholar"),
        ] {
            w.players.get_mut(&1).unwrap().character.zone = zone;
            quest_interact(&mut w, npc, None);
        }
        w.players.get_mut(&1).unwrap().character.zone = CITY;
        owed += claim(&mut w, "city_herald", "city_seals");
        owed += claim(&mut w, "city_bard", "city_hearths");
        // ... and goods from them.
        for (npc, quest, items) in [
            (
                "city_alchemist",
                "city_gel",
                vec![("slime_gel", 8), ("blue_gel", 4)],
            ),
            (
                "city_smith",
                "city_forge",
                vec![("ember_core", 4), ("magma_fang", 3)],
            ),
            (
                "city_guildmaster",
                "city_pelts",
                vec![("frost_pelt", 4), ("yeti_horn", 2)],
            ),
            (
                "city_alchemist",
                "city_marsh",
                vec![("toad_gland", 4), ("croc_hide", 3)],
            ),
            (
                "city_librarian",
                "city_archive",
                vec![("drowned_gauntlet", 3)],
            ),
            (
                "city_stonewarden",
                "city_stone",
                vec![("hydra_fang", 2), ("wyrm_scale", 2), ("basalt_heart", 2)],
            ),
            (
                "city_steward",
                "city_tribute",
                vec![
                    ("ironhide_shell", 2),
                    ("ash_veil", 2),
                    ("rime_shell", 2),
                    ("croc_hide", 2),
                ],
            ),
        ] {
            quest_interact(&mut w, npc, Some(&format!("quest:accept:{quest}")));
            for (item, n) in items {
                // The quest asks for its own quest item made from that material, unless it asks for the material itself (a drowned gauntlet).
                let own = ITEMS.iter().find(|i| i.id.starts_with(&format!("qi_{quest}")) && i.quest_material.as_deref() == Some(item));
                give(&mut w, own.map_or(item, |i| i.id.as_str()), n);
            }
            w.update_player(1);
            owed += claim(&mut w, npc, quest);
        }
        let c = &w.players[&1].character;
        // This chain is the talk-and-bring errands. A progression quest finds the player by itself and is handed in on
        // arrival, and the Undervault quests (reach, kill) need the dungeon; the vault tests cover those.
        let in_chain = |q: &Quest| {
            !q.repeatable
                && q.auto_level.is_none()
                && q.objectives
                    .iter()
                    .all(|o| matches!(o.kind.as_str(), "talk" | "bring"))
        };
        for q in &w.maps[CITY].quests {
            if in_chain(q) {
                let p = c
                    .quests
                    .iter()
                    .find(|p| p.id == q.id)
                    .unwrap_or_else(|| panic!("{} never accepted", q.id));
                assert!(p.claimed && p.completions == 1, "{} finished", q.id);
            }
        }
        let gold: u32 = w.maps[CITY]
            .quests
            .iter()
            .filter(|q| in_chain(q))
            .map(|q| c.quest_gold(q.reward_gold))
            .sum();
        assert_eq!(c.gold, gold, "every reward paid once");
        assert!(
            c.inventory
                .iter()
                .all(|s| item(&s.item).unwrap().kind != "material"),
            "every handed-in item was taken: {:?}",
            c.inventory
        );
        let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
        assert_eq!(paid, owed, "every experience reward paid once");
    }

    #[test]
    fn the_skaldholm_gate_pair_saves_the_zone_and_dying_in_the_city_respawns_there() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        let arrival = cross_portal(&mut w, 1, 2, "city_gate");
        let c = &w.players[&1].character;
        assert_eq!(c.zone, CITY);
        assert!(c.point().distance(arrival) < 1e-6);
        assert_eq!(
            w.store.load(&token).unwrap().unwrap().zone,
            CITY,
            "the zone saves at once"
        );
        assert_eq!(w.snapshot_for(CITY)["players"][0]["zone"], CITY);
        assert!(w.snapshot_for(2)["players"].as_array().unwrap().is_empty());
        assert!(
            w.snapshot_for(CITY)["slimes"]
                .as_array()
                .unwrap()
                .is_empty(),
            "no enemies in the city"
        );
        // The city's own gate takes the player back to the glacier.
        w.time += PORTAL_DELAY + 0.1;
        let back_id = w.maps[CITY].portals[0].id.clone();
        let back = cross_portal(&mut w, 1, CITY, &back_id);
        assert_eq!(w.players[&1].character.zone, 2);
        assert!(w.players[&1].character.point().distance(back) < 1e-6);
        // A fallen hero wakes as a ghost at a graveyard of the same zone (corpse run).
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = CITY;
            p.character.hp = 0.;
            p.dead_time = 3.3;
        }
        w.update_player(1);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, CITY);
        assert!(c.ghost);
    }

    #[test]
    fn gloamfen_enemies_reroll_a_fresh_level_on_respawn() {
        let mut w = World::new(Store::open(std::path::Path::new(":memory:")).unwrap());
        let _rx = join(&mut w, 1, Class::Warrior);
        let id = w
            .slimes
            .iter()
            .position(|s| s.zone == 3 && s.kind == "croc")
            .unwrap();
        let mut seen = std::collections::BTreeSet::new();
        for _ in 0..80 {
            w.slimes[id].dead = true;
            w.slimes[id].respawn = TICK;
            w.update_slime(id);
            assert!(!w.slimes[id].dead);
            let level = w.slimes[id].level;
            assert!((15..=19).contains(&level));
            let expected = (2800. * (1. + 0.12 * (level as f64 - 17.))).round();
            assert_eq!((w.slimes[id].max_hp, w.slimes[id].hp), (expected, expected));
            seen.insert(level);
        }
        assert!(seen.len() >= 4, "levels barely vary: {seen:?}");
    }

    #[test]
    fn sales_check_vendor_range_life_quantity_cooldown_and_save_immediately() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .add_item("slime_gel", 3);
        w.interact(1, "merchant", Some("sell:slime_gel:3"));
        assert_eq!(w.players[&1].character.gold, 0);
        quest_interact(&mut w, "guide", Some("sell:slime_gel:3"));
        assert_eq!(w.players[&1].character.gold, 0);
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        quest_interact(&mut w, "merchant", Some("sell:slime_gel:3"));
        assert_eq!(w.players[&1].character.gold, 0);
        w.players.get_mut(&1).unwrap().character.hp = 120.;
        quest_interact(&mut w, "merchant", Some("sell:slime_gel:4"));
        quest_interact(&mut w, "merchant", Some("sell:slime_gel:0"));
        quest_interact(&mut w, "merchant", Some("sell:unknown:1"));
        assert_eq!(w.players[&1].character.quantity("slime_gel"), 3);
        quest_interact(&mut w, "merchant", Some("sell:slime_gel:1"));
        w.interact(1, "merchant", Some("sell:slime_gel:1"));
        assert_eq!(w.players[&1].character.gold, 3);
        let saved = w.store.load(token).unwrap().unwrap();
        assert_eq!(saved.gold, 3);
        assert_eq!(saved.quantity("slime_gel"), 2);
        quest_interact(&mut w, "smith", Some("sell:materials"));
        assert_eq!(w.players[&1].character.gold, 9);
        quest_interact(&mut w, "smith", Some("sell:materials"));
        assert_eq!(w.players[&1].character.gold, 9);
    }

    #[test]
    fn slot_requests_save_immediately_and_invalid_batches_leave_all_gear_unchanged() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        let hero = &mut w.players.get_mut(&1).unwrap().character;
        hero.level = 15; // the Ironhide Helm needs level 15
        hero.add_item("headgear_upgrade", 1);
        w.message(
            1,
            ClientMessage::Equip {
                armor: None,
                weapon: None,
                slots: [("headgear".into(), "headgear_upgrade".into())].into(),
            },
        );
        let saved = w.store.load(token).unwrap().unwrap();
        assert_eq!(
            saved.equipment.get("headgear").map(String::as_str),
            Some("headgear_upgrade")
        );
        let helm = item("headgear_upgrade").unwrap();
        let expected: (f64, f64) = (
            (22. + 60. + 4. + helm.attack)
                * crate::items::player_attack_scale(saved.look.class, saved.level),
            3. + helm.defense,
        );
        assert!(
            (saved.stats().0 - expected.0).abs() < 1e-9
                && (saved.stats().1 - expected.1).abs() < 1e-9
        );
        w.message(
            1,
            ClientMessage::Equip {
                armor: Some("none".into()),
                weapon: None,
                slots: [("necklace".into(), "necklace_upgrade".into())].into(),
            },
        );
        assert_eq!(w.players[&1].character.look.warrior_armor, "crimson");
        assert_eq!(w.store.load(token).unwrap().unwrap().stats(), saved.stats());
    }
    #[test]
    fn full_bags_leave_new_loot_on_ground_but_collect_stacks_and_gold() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        let room = 16 - c.bag_used();
        for i in ITEMS
            .iter()
            .filter(|i| i.kind != "bag" && !(i.class == Some(Class::Warrior) && i.starter))
            .take(room)
        {
            c.add_item(&i.id, 1);
        }
        let actor = c.id.clone();
        let point = c.point();
        w.item_drop(&actor, 0, point, "headgear_upgrade", 1);
        w.item_drop(&actor, 0, point, "slime_gel", 2);
        w.drops.push(Drop {
            id: 99999,
            owner: actor,
            zone: 0,
            x: point.x,
            y: point.y,
            z: 0.,
            value: 7,
            item: None,
            gear: None,
            quantity: 0,
            t: 1.,
            col: "#ffe066",
            group: vec![],
        });
        for drop in &mut w.drops {
            drop.t = 1.;
        }
        w.update_drops();
        assert_eq!(w.players[&1].character.quantity("headgear_upgrade"), 0);
        assert_eq!(w.players[&1].character.quantity("slime_gel"), 3);
        assert_eq!(w.players[&1].character.gold, 7);
        assert_eq!(w.drops.len(), 1);
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .sell_item("blue_gel", 1)
            .unwrap();
        w.update_drops();
        assert_eq!(w.players[&1].character.quantity("headgear_upgrade"), 1);
        assert_eq!(w.players[&1].character.bag_used(), 16);
        assert!(w.drops.is_empty());
    }
    #[test]
    fn bag_vendor_checks_range_funds_cooldown_and_saves_purchases() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        assert_eq!(
            w.maps[0]
                .npcs
                .iter()
                .find(|n| n.id == "merchant")
                .unwrap()
                .offers
                .len()
                .min(10),
            10,
            "the merchant still sells the bags (vendor weapons have since been added to the list)"
        );
        w.players.get_mut(&1).unwrap().character.gold = 1100;
        w.interact(1, "merchant", Some("satchel"));
        assert!(w.players[&1].character.bags.is_empty());
        quest_interact(&mut w, "merchant", Some("satchel"));
        assert_eq!(w.players[&1].character.gold, 600);
        assert_eq!(w.players[&1].character.bag_capacity(), 22);
        assert_eq!(
            w.store.load(token).unwrap().unwrap().bags,
            vec!["linen_satchel"]
        );
        w.interact(1, "merchant", Some("satchel"));
        assert_eq!(w.players[&1].character.bags.len(), 1);
        quest_interact(&mut w, "merchant", Some("pack"));
        assert_eq!(w.players[&1].character.bag_capacity(), 22);
        assert_eq!(w.players[&1].character.gold, 600);
        quest_interact(&mut w, "merchant", Some("satchel"));
        assert_eq!(w.players[&1].character.bags.len(), 2);
        assert_eq!(w.players[&1].character.gold, 100);
        quest_interact(&mut w, "merchant", Some("satchel"));
        assert_eq!(w.players[&1].character.bags.len(), 2);
        assert_eq!(w.players[&1].character.gold, 100);
    }
    #[test]
    fn seeded_bag_rolls_average_two_percent_and_a_real_kill_grants_one_band_matched_drop() {
        let mut w = world();
        w.rng = 7;
        let hits = (0..100_000)
            .filter(|_| roll_bag(34, w.random()).is_some())
            .count();
        assert!(
            (1_850..=2_150).contains(&hits),
            "{hits} bag rolls per 100,000 kills"
        );
        let _rx = join(&mut w, 1, Class::Warrior);
        let _mate = join(&mut w, 2, Class::Mage);
        // The party shares a kill only within range: stand both beside the enemy, on open ground.
        off_pier(&mut w, 1);
        off_pier(&mut w, 2);
        w.slimes[0].x = OPEN_GROUND.x + 2.;
        w.slimes[0].y = OPEN_GROUND.y;
        let leader = w.players[&1].character.id.clone();
        let member = w.players[&2].character.id.clone();
        w.social(
            1,
            SocialCommand::PartyInvite {
                id: Some(member),
                name: None,
            },
        );
        w.social(2, SocialCommand::PartyAccept { id: leader });
        w.rng = 9; // This kill's bag roll succeeds after its gold roll.
        let expected = roll_bag(w.slimes[0].level, 0.).unwrap().id.clone();
        w.hit_slime(0, 1, 1_000., false);
        let bags: Vec<_> = w
            .drops
            .iter()
            .filter(|d| d.item.as_deref() == Some(&expected))
            .collect();
        assert_eq!(bags.len(), 1, "a party kill makes one bag roll");
        assert_eq!(bags[0].group.len(), 2, "the bag is shared with the party");
    }
    #[test]
    fn stat_training_is_authoritative_and_saves_immediately() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        w.message(
            1,
            ClientMessage::AllocateStat {
                stat: "strength".into(),
            },
        );
        assert_eq!(w.players[&1].character.attributes.strength, 0);
        w.players.get_mut(&1).unwrap().character.grant_xp(100);
        for stat in ["fake", "strength", "stamina", "accuracy", "dexterity"] {
            w.message(1, ClientMessage::AllocateStat { stat: stat.into() });
        }
        let c = &w.players[&1].character;
        assert_eq!(c.stat_points(), 0);
        assert_eq!(c.attributes.strength, 1);
        assert_eq!(c.attributes.dexterity, 0);
        assert_eq!(c.max_hp(), 148.);
        let saved = w.store.load(token).unwrap().unwrap();
        assert_eq!(saved.attributes, c.attributes);
        assert_eq!(saved.stat_points(), 0);
        let snapshot = w.players[&1].snapshot();
        assert_eq!(snapshot["statPoints"], 0);
        assert_eq!(snapshot["hitChance"], c.hit_chance());
        assert_eq!(snapshot["attack"], c.stats().0);
    }
    #[test]
    fn mage_can_unequip_starter_weapon_into_backpack() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w
            .join(
                1,
                None,
                Some(Look {
                    class: Class::Mage,
                    ..Look::default()
                }),
                tx,
            )
            .unwrap();
        let token = welcome["token"].as_str().unwrap();
        w.message(
            1,
            ClientMessage::Equip {
                armor: None,
                weapon: None,
                slots: [("hands".into(), "none".into())].into(),
            },
        );
        assert_eq!(w.players[&1].character.look.mage_weapon, "none");
        assert_eq!(
            w.store.load(token).unwrap().unwrap().look.mage_weapon,
            "none"
        );
    }
    #[test]
    fn recommended_stat_request_uses_server_class_and_saves_once() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w
            .join(
                1,
                None,
                Some(Look {
                    class: Class::Mage,
                    ..Look::default()
                }),
                tx,
            )
            .unwrap();
        let token = welcome["token"].as_str().unwrap();
        w.players.get_mut(&1).unwrap().character.level = 10;
        w.message(1, ClientMessage::AllocateRecommended);
        let c = &w.players[&1].character;
        assert_eq!(c.stat_points(), 0);
        assert!(c.attributes.intellect > c.attributes.strength);
        assert_eq!(
            w.store.load(token).unwrap().unwrap().attributes,
            c.attributes
        );
    }
    #[test]
    fn paid_stat_reset_is_authoritative_repeatable_and_persistent() {
        let mut w = world();
        let (tx, mut rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        let p = w.players.get_mut(&1).unwrap();
        p.character.level = 50;
        p.character.attributes.strength = 60;
        p.character.attributes.stamina = 30;
        p.character.hp = p.character.max_hp();
        p.character.gold = 129_999;
        let before = p.character.clone();
        assert_eq!(before.stat_reset_price(), 130_000);
        let mut dropped = before.clone();
        dropped.level = 30; // A death took levels, but already trained points survived.
        dropped.hp = 1.;
        dropped.gold = 500_000;
        assert_eq!(dropped.reset_trained_stats().unwrap(), 90);
        assert_eq!(dropped.stat_points(), 90);
        dropped.level = 31;
        assert_eq!(dropped.stat_points(), 90);
        dropped.level = 32;
        assert_eq!(dropped.stat_points(), 93);
        let dropped: Character =
            serde_json::from_str(&serde_json::to_string(&dropped).unwrap()).unwrap();
        assert_eq!(dropped.stat_budget_floor, 90);
        let mut high_level = before.clone();
        high_level.level = 99;
        assert_eq!(high_level.stat_reset_price(), 495_050);
        high_level.stat_resets = 4;
        assert_eq!(high_level.stat_reset_price(), 2_475_250);
        assert_eq!(before.stat_points(), 57);
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.attributes, before.attributes);
        assert!(dialogue_notice(&mut rx).contains("13 gold"));
        assert_eq!(w.players[&1].character.gold, 129_999);
        w.players.get_mut(&1).unwrap().character.gold = 500_000;
        w.players.get_mut(&1).unwrap().combat_left = 4.;
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.gold, 500_000);
        assert!(dialogue_notice(&mut rx).contains("combat"));
        w.players.get_mut(&1).unwrap().combat_left = 0.;
        w.players.get_mut(&1).unwrap().character.mounted = true;
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.gold, 500_000);
        assert!(dialogue_notice(&mut rx).contains("Dismount"));
        w.players.get_mut(&1).unwrap().character.mounted = false;
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.gold, 500_000);
        w.players.get_mut(&1).unwrap().character.hp = before.hp;
        let original_gear = w.players[&1].character.equipment.clone();
        quest_interact(&mut w, "guide", Some("stat_reset"));
        let c = &w.players[&1].character;
        assert_eq!(c.gold, 370_000);
        assert_eq!(c.trained_points(), 0);
        assert_eq!(c.stat_points(), 147);
        assert_eq!(c.stat_resets, 1);
        assert_eq!(c.stat_reset_price(), 260_000);
        assert_eq!(c.hp, c.max_hp());
        assert_eq!(c.equipment, original_gear);
        let reset_reply = packets(&mut rx, "dialogue");
        assert_eq!(reset_reply.last().unwrap()["statPlayer"]["statPoints"], 147);
        let saved = w.store.load(token).unwrap().unwrap();
        assert_eq!(
            (saved.gold, saved.stat_resets, saved.stat_points()),
            (370_000, 1, 147)
        );
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.gold, 370_000);
        assert!(dialogue_notice(&mut rx).contains("no trained points"));
        w.message(
            1,
            ClientMessage::AllocateStat {
                stat: "strength".into(),
            },
        );
        quest_interact(&mut w, "guide", Some("stat_reset"));
        assert_eq!(w.players[&1].character.gold, 110_000);
        assert_eq!(w.players[&1].character.stat_resets, 2);
        assert_eq!(w.players[&1].character.stat_points(), 147);
        assert_eq!(w.store.load(token).unwrap().unwrap().stat_resets, 2);
        for (zone, npc) in [
            (0, "guide"),
            (4, "city_steward"),
            (9, "nacre_archivist"),
            (13, "astral_steward"),
            (17, "asterion_archon"),
        ] {
            assert!(
                w.maps[zone]
                    .npcs
                    .iter()
                    .any(|n| n.id == npc && n.offers.iter().any(|o| o.id == "stat_reset"))
            );
        }
        assert!(
            w.maps[1]
                .npcs
                .iter()
                .all(|n| n.offers.iter().all(|o| o.id != "stat_reset"))
        );
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.players.get_mut(&1).unwrap().character.attributes.strength = 1;
        let before = (
            w.players[&1].character.gold,
            w.players[&1].character.stat_resets,
        );
        quest_interact(&mut w, "crags_supplier", Some("stat_reset"));
        assert_eq!(
            (
                w.players[&1].character.gold,
                w.players[&1].character.stat_resets
            ),
            before
        );
    }
    #[test]
    fn recommended_spreads_use_all_points_across_classes_levels_and_caps() {
        for class in [
            Class::Warrior,
            Class::Mage,
            Class::Assassin,
            Class::Priest,
            Class::Hunter,
        ] {
            for level in [4, 20, 50, 99] {
                let mut w = world();
                let (tx, _rx) = mpsc::channel(256);
                let welcome = w
                    .join(
                        1,
                        None,
                        Some(Look {
                            class,
                            ..Look::default()
                        }),
                        tx,
                    )
                    .unwrap();
                let token = welcome["token"].as_str().unwrap();
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.level = level;
                c.attributes.stamina = 1;
                c.attributes.accuracy = 19.min(level.saturating_sub(1).saturating_mul(3) / 2);
                w.message(1, ClientMessage::AllocateRecommended);
                let c = &w.players[&1].character;
                assert_eq!(c.stat_points(), 0, "{class:?} level {level}");
                assert!(c.attributes.accuracy <= 20 && c.attributes.dexterity <= 70);
                assert_eq!(c.trained_points(), 3 * (level - 1));
                assert_eq!(
                    w.store.load(token).unwrap().unwrap().attributes,
                    c.attributes
                );
                // One more level earns three more points (not past the highest level, which a save is clamped to).
                if level < MAX_LEVEL {
                    w.players.get_mut(&1).unwrap().character.level += 1;
                    w.message(
                        1,
                        ClientMessage::AllocateStat {
                            stat: "stamina".into(),
                        },
                    );
                    assert_eq!(w.players[&1].character.stat_points(), 2);
                    assert_eq!(w.store.load(token).unwrap().unwrap().stat_points(), 2);
                }
            }
        }
    }
    #[test]
    fn misses_do_not_damage_or_reward_and_dexterity_avoids_real_damage() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        let before = w.slimes[0].hp;
        w.hit_slime(0, 1, 0., true);
        assert_eq!(w.slimes[0].hp, before);
        assert_eq!(w.players[&1].character.kills, 0);
        assert_eq!(w.players[&1].character.xp, 0);
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .attributes
            .dexterity = 70;
        let mut dodges = 0;
        let mut hits = 0;
        for _ in 0..60 {
            w.time += 1.;
            let before = w.players[&1].character.hp;
            w.hurt_player(1, 5., Point::default());
            if w.players[&1].character.hp == before {
                dodges += 1;
            } else {
                hits += 1;
            }
        }
        assert!(dodges > 0 && hits > 0);
    }
    #[test]
    fn mob_drops_include_all_class_upgrades_and_collected_items_save() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(4096);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap();
        let id = w.slimes.iter().position(|s| s.kind == "beetle").unwrap();
        let point = w.slimes[id].point();
        // Sample across the growing catalog, keeping the pieces within the test's bag capacity.
        let candidates: Vec<_> = ITEMS.iter().filter(|i| is_gear(i) && !i.starter).collect();
        let gear: Vec<_> = candidates
            .iter()
            .copied()
            .step_by(candidates.len().div_ceil(30))
            .collect();
        assert!(gear.len() > 20 && gear.len() <= 34);
        // Real kills drop the material; gear is rolled so rarely that the pieces are dropped through the same
        // item_drop path the roll uses (the roll itself is covered in items.rs).
        w.slimes[id] = Slime::new(id, &w.maps[0].slimes[id]);
        w.hit_slime(id, 1, 1000., false);
        let owner = w.players[&1].character.id.clone();
        for i in &gear {
            w.item_drop(&owner, 0, point, &i.id, 1);
        }
        for i in &gear {
            assert!(
                w.drops
                    .iter()
                    .any(|d| d.item.as_deref() == Some(i.id.as_str())),
                "{} never dropped",
                i.id
            );
        }
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.x = point.x;
        c.y = point.y;
        // Four satchels: the whole gear pool no longer fits the 16-cell backpack.
        c.bags = vec!["linen_satchel".to_string(); 4];
        for d in &mut w.drops {
            d.t = 1.;
        }
        w.update_drops();
        let saved = w.store.load(token).unwrap().unwrap();
        assert_eq!(saved.quantity("ironhide_shell"), 1);
        for i in &gear {
            assert!(saved.quantity(&i.id) > 0);
        }
        assert_eq!(
            saved.look.warrior_weapon, "sword",
            "Loot never auto-equips gear"
        );
        assert!(w.drops.is_empty());
    }

    #[test]
    fn town_quest_checks_range_life_giver_objectives_and_single_reward() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.interact(1, "guide", Some("quest:accept:welcome"));
        assert!(w.players[&1].character.quests.is_empty());
        quest_interact(&mut w, "gatekeeper", Some("quest:accept:welcome"));
        assert!(w.players[&1].character.quests.is_empty());
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        quest_interact(&mut w, "guide", Some("quest:accept:welcome"));
        assert!(w.players[&1].character.quests.is_empty());
        w.players.get_mut(&1).unwrap().character.hp = 40.;
        quest_interact(&mut w, "healer", None); // Earlier conversations do not count.
        quest_interact(&mut w, "guide", Some("quest:accept:welcome"));
        assert_eq!(w.players[&1].character.quests[0].counts, vec![0, 0, 0]);
        quest_interact(&mut w, "guide", Some("quest:claim:welcome"));
        assert_eq!(w.players[&1].character.gold, 0);
        quest_interact(&mut w, "healer", None);
        quest_interact(&mut w, "healer", None);
        quest_interact(&mut w, "guide", Some("quest:accept:welcome"));
        assert_eq!(w.players[&1].character.quests[0].counts, vec![1, 0, 0]);
        quest_interact(&mut w, "smith", None);
        quest_interact(&mut w, "innkeeper", None);
        quest_interact(&mut w, "innkeeper", Some("quest:claim:welcome"));
        assert_eq!(w.players[&1].character.gold, 0);
        w.players.get_mut(&1).unwrap().character.xp = 95;
        quest_interact(&mut w, "guide", Some("quest:claim:welcome"));
        let c = &w.players[&1].character;
        assert_eq!((c.level, c.xp, c.gold), (2, 5, 13));
        assert_eq!(c.hp, c.max_hp());
        assert!(c.quests[0].claimed);
        quest_interact(&mut w, "guide", Some("quest:claim:welcome"));
        quest_interact(&mut w, "guide", Some("quest:accept:welcome"));
        assert_eq!(w.players[&1].character.gold, 13);
        assert_eq!(w.players[&1].character.quests[0].completions, 1);
    }

    #[test]
    fn combat_quests_credit_only_accepted_matching_killer_and_unlock_on_turn_in() {
        let mut w = world();
        let _rx1 = join(&mut w, 1, Class::Warrior);
        let _rx2 = join(&mut w, 2, Class::Mage);
        quest_interact(&mut w, "smith", Some("quest:accept:ironhide_hunt"));
        assert!(w.players[&1].character.quests.is_empty());
        w.hit_slime(0, 1, 1000., false);
        quest_interact(&mut w, "gatekeeper", Some("quest:accept:slime_patrol"));
        assert_eq!(w.players[&1].character.quests[0].counts, vec![0]);
        let beetle = w.slimes.iter().position(|s| s.kind == "beetle").unwrap();
        w.hit_slime(beetle, 1, 1000., false);
        assert_eq!(w.players[&1].character.quests[0].counts, vec![0]);
        for _ in 0..6 {
            w.slimes[0] = Slime::new(0, &w.maps[0].slimes[0]);
            w.hit_slime(0, 1, 1000., false);
            w.hit_slime(0, 2, 1000., false); // Dead enemies cannot grant a second credit.
        }
        assert_eq!(w.players[&1].character.quests[0].counts, vec![6]);
        assert!(w.players[&2].character.quests.is_empty());
        quest_interact(&mut w, "smith", Some("quest:accept:ironhide_hunt"));
        assert_eq!(w.players[&1].character.quests.len(), 1);
        quest_interact(&mut w, "gatekeeper", Some("quest:claim:slime_patrol"));
        quest_interact(&mut w, "smith", Some("quest:accept:ironhide_hunt"));
        assert_eq!(w.players[&1].character.quests[1].counts, vec![0]);
        for _ in 0..2 {
            w.slimes[beetle] = Slime::new(beetle, &w.maps[0].slimes[beetle]);
            w.hit_slime(beetle, 1, 1000., false);
        }
        quest_interact(&mut w, "smith", Some("quest:claim:ironhide_hunt"));
        quest_interact(&mut w, "gatekeeper", Some("quest:accept:king_challenge"));
        let king = w.slimes.iter().position(|s| s.kind == "big").unwrap();
        w.slimes[king] = Slime::new(king, &w.maps[0].slimes[king]);
        w.hit_slime(king, 1, 1000., false);
        quest_interact(&mut w, "gatekeeper", Some("quest:claim:king_challenge"));
        assert_eq!(w.players[&1].character.gold, 25 + 37 + 63);
    }

    #[test]
    fn repeatable_bounty_resets_and_claims_survive_restart() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        quest_interact(&mut w, "gatekeeper", Some("quest:accept:slime_patrol"));
        for _ in 0..6 {
            quest_progress(
                &mut w.players.get_mut(&1).unwrap().character,
                &w.maps[0].quests,
                "kill",
                "green",
            );
        }
        quest_interact(&mut w, "gatekeeper", Some("quest:claim:slime_patrol"));
        quest_interact(&mut w, "merchant", Some("quest:accept:meadow_bounty"));
        for target in [
            "green", "blue", "pink", "yellow", "beetle", "big", "green", "green",
        ] {
            quest_progress(
                &mut w.players.get_mut(&1).unwrap().character,
                &w.maps[0].quests,
                "kill",
                target,
            );
        }
        quest_interact(&mut w, "merchant", Some("quest:claim:meadow_bounty"));
        let saved = w.store.load(&token).unwrap().unwrap(); // Claim saves immediately.
        assert_eq!(saved.gold, 51);
        assert_eq!(saved.quests[1].completions, 1);
        w.players.get_mut(&1).unwrap().character = saved;
        quest_interact(&mut w, "merchant", Some("quest:claim:meadow_bounty"));
        assert_eq!(w.players[&1].character.gold, 51);
        quest_interact(&mut w, "merchant", Some("quest:accept:meadow_bounty"));
        let saved = w.store.load(&token).unwrap().unwrap();
        assert_eq!(saved.quests[1].counts, vec![0]);
        assert!(!saved.quests[1].claimed);
        assert_eq!(saved.quests[1].completions, 1);
        quest_interact(&mut w, "merchant", Some("quest:claim:meadow_bounty"));
        assert_eq!(w.players[&1].character.gold, 51);
    }

    #[test]
    fn an_enemy_pushed_toward_a_blocked_spot_still_steps_clear_of_the_hero() {
        let mut w = World::with_level_spread(Store::open(std::path::Path::new(":memory:")).unwrap(), 0);
        let _rx = join(&mut w, 1, Class::Mage);
        // Traced from live play: the nearest free spot away from this hero lies behind scenery.
        let hero = Point { x: 215.001, y: 250.586 };
        let start = Point { x: 215.481, y: 249.977 };
        let c = &mut w.players.get_mut(&1).unwrap().character;
        (c.zone, c.x, c.y) = (0, hero.x, hero.y);
        let enemy = &mut w.slimes[125];
        assert_eq!((enemy.kind.as_str(), enemy.zone, enemy.dead), ("blue", 0, false));
        (enemy.x, enemy.y) = (start.x, start.y);
        let r = enemy.r;
        let bodies = w.actor_bodies(0, None, Some(125));
        let away = hero.direction(start);
        let pushed = Point {
            x: hero.x + away.x * 1.01,
            y: hero.y + away.y * 1.01,
        };
        let nearest = free_actor_position(&w.maps[0], pushed, r, &bodies, true).unwrap();
        assert!(
            !w.maps[0].line_clear(start, nearest, r.min(0.3)),
            "the fixture no longer puts scenery between the enemy and the nearest free spot"
        );
        w.separate_enemies();
        let after = w.slimes[125].point();
        assert!(after.distance(hero) >= 1. - 1e-6, "still {:.2} from the hero", after.distance(hero));
        assert!(w.maps[0].line_clear(start, after, r.min(0.3)));
    }
    #[test]
    fn every_class_can_defeat_an_enemy_from_separate_tiles() {
        for class in [Class::Warrior, Class::Assassin, Class::Mage] {
            for diagonal in [false, true] {
                let mut w = world();
                let _rx = join(&mut w, 1, class);
                w.maps[0].objects.clear();
                off_pier(&mut w, 1);
                for s in &mut w.slimes {
                    s.dead = true;
                    s.respawn = 1000.;
                }
                let start = w.players[&1].character.point();
                w.slimes[0] = Slime::new(
                    0,
                    &SlimeSpawn {
                        ambush: None,
                        kind: "green".into(),
                        zone: 0,
                        x: start.x + 3.5,
                        y: start.y + if diagonal { 3.5 } else { 0. },
                    },
                );
                w.message(1, ClientMessage::Target { id: 0 });
                for _ in 0..360 {
                    w.step();
                    if w.slimes[0].dead {
                        break;
                    }
                    let p = w.players[&1].character.point();
                    assert!(!same_cell(p, w.slimes[0].point()));
                    assert!(p.distance(w.slimes[0].point()) >= 1. - 1e-8);
                }
                assert!(
                    w.slimes[0].dead,
                    "{class:?} combat must work across tile edges"
                );
                assert!(w.players[&1].character.hp > 0.);
                assert_eq!(w.players[&1].character.kills, 1);
            }
        }
    }

    #[test]
    fn enemies_block_each_other_but_players_can_walk_and_dash_through_actors() {
        let map = Map {
            grid: Default::default(),
            fishing_spots: vec![],
            shape_floor: vec![],
            shape_edge: vec![],
            crosses: vec![],
            name: String::new(),
            theme: String::new(),
            gm_only: false,
            size: 96,
            rooms: vec![],
            spawn: Point::default(),
            objects: vec![],
            slimes: vec![],
            npcs: vec![],
            quests: vec![],
            city: None,
            camps: vec![],
            dock: None,
            places: vec![],
            portals: vec![],
            levels: None,
            zones: vec![],
            copies: 0,
            interior: false,
            sealed_template: false,
            final_boss: String::new(),
            players: 0,
            min_level: 0,
            raid: false,
            template: None,
        };
        let blocker = Point { x: 21.9, y: 20.5 };
        for (start, direction, distance) in [
            (Point { x: 20.5, y: 20.5 }, Point { x: 1., y: 0. }, 4.),
            (Point { x: 20.5, y: 19.5 }, normalize(1., 1.), 4.),
        ] {
            let mut point = start;
            walk_with_actors(
                &map,
                &mut point,
                direction,
                distance,
                PLAYER_RADIUS,
                &[(blocker, 0.3)],
            );
            assert!(!same_cell(point, blocker));
            assert!(point.distance(blocker) >= 0.6 - 1e-8);
            // Even a long enemy charge cannot pass through an occupied tile.
            if start.y == blocker.y {
                assert!(point.x < 21.);
            }
        }
        let mut w = world();
        let _a = join(&mut w, 1, Class::Assassin);
        let _b = join(&mut w, 2, Class::Warrior);
        off_pier(&mut w, 1);
        off_pier(&mut w, 2);
        assert!(same_cell(
            w.players[&1].character.point(),
            w.players[&2].character.point()
        ));
        assert!(
            w.players[&1]
                .character
                .point()
                .distance(w.players[&2].character.point())
                < 1e-8
        );
        let start = w.players[&1].character.point();
        w.slimes[0] = Slime::new(
            0,
            &SlimeSpawn {
                ambush: None,
                kind: "green".into(),
                zone: 0,
                x: start.x + 1.5,
                y: start.y,
            },
        );
        w.slimes[0].state = "windup".into();
        w.slimes[0].st = 100.;
        w.message(1, ClientMessage::Dash { dx: 1., dy: 0. });
        for _ in 0..5 {
            w.update_player(1);
        }
        assert!(w.players[&1].character.x > w.slimes[0].x + 0.5);
        let goal = w.players[&2].character.point();
        w.players.get_mut(&1).unwrap().dash = 0.;
        w.message(
            1,
            ClientMessage::Move {
                x: goal.x,
                y: goal.y,
            },
        );
        for _ in 0..60 {
            w.update_player(1);
        }
        assert!(same_cell(w.players[&1].character.point(), goal));
        w.players.get_mut(&1).unwrap().character.x = w.slimes[0].x;
        w.players.get_mut(&1).unwrap().character.y = w.slimes[0].y;
        w.separate_enemies();
        assert!(
            w.slimes[0]
                .point()
                .distance(w.players[&1].character.point())
                >= 1. - 1e-8
        );
        assert!(!same_cell(
            w.slimes[0].point(),
            w.players[&1].character.point()
        ));
        w.maps[0].objects.clear();
        let destination = Point {
            x: start.x + 6.,
            y: start.y,
        };
        w.message(
            1,
            ClientMessage::Move {
                x: destination.x,
                y: destination.y,
            },
        );
        for _ in 0..60 {
            w.step();
            assert!(
                w.slimes[0]
                    .point()
                    .distance(w.players[&1].character.point())
                    >= 1. - 1e-8
            );
            assert!(!same_cell(
                w.slimes[0].point(),
                w.players[&1].character.point()
            ));
        }
        assert!(w.players[&1].character.point().distance(destination) < 0.15);
    }

    #[test]
    fn enemies_cannot_stack_or_charge_through_players_and_dead_bodies_do_not_block() {
        let mut w = world();
        w.maps[0].objects.clear(); // Isolate actor collision from scenery in this lane.
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        let player = w.players[&1].character.point();
        w.slimes[0] = Slime::new(
            0,
            &SlimeSpawn {
                ambush: None,
                kind: "beetle".into(),
                zone: 0,
                x: player.x + 1.,
                y: player.y,
            },
        );
        w.slimes[0].state = "lunge".into();
        w.slimes[0].st = 0.3;
        w.slimes[0].target = Some(1);
        w.slimes[0].goal = player;
        for _ in 0..12 {
            w.update_slime(0);
            assert!(!same_cell(w.slimes[0].point(), player));
            assert!(w.slimes[0].point().distance(player) >= 1. - 1e-8);
        }
        assert!(
            w.players[&1].character.hp < 120.,
            "Charge damage still lands at contact"
        );
        let blocked = w.slimes[0].point();
        w.slimes[1] = Slime::new(
            1,
            &SlimeSpawn {
                ambush: None,
                kind: "green".into(),
                zone: 0,
                x: blocked.x + 2.,
                y: blocked.y,
            },
        );
        w.slimes[1].state = "wander".into();
        w.slimes[1].st = 100.;
        w.slimes[1].goal = blocked;
        w.slimes[0].state = "windup".into();
        w.slimes[0].st = 100.;
        // Put the player out of awareness so this exercises wandering against another enemy.
        w.players.get_mut(&1).unwrap().character.x = 70.;
        for _ in 0..100 {
            w.update_slime(1);
            assert!(!same_cell(w.slimes[0].point(), w.slimes[1].point()));
        }
        w.slimes[0].dead = true;
        let mut entered = false;
        for _ in 0..100 {
            w.update_slime(1);
            entered |= same_cell(w.slimes[1].point(), blocked);
        }
        assert!(entered, "A dead enemy releases its occupied tile");
    }

    #[test]
    fn players_can_share_respawn_and_saved_tiles_while_enemies_spawn_clear() {
        let mut w = world();
        let _a = join(&mut w, 1, Class::Warrior);
        let _b = join(&mut w, 2, Class::Mage);
        let camp = w.maps[0].spawn;
        {
            let a = w.players.get_mut(&1).unwrap();
            a.character.x = camp.x;
            a.character.y = camp.y;
        }
        let occupied = w.players[&1].character.point();
        let p = w.players.get_mut(&2).unwrap();
        p.character.x = camp.x;
        p.character.y = camp.y;
        p.character.hp = 0.;
        p.dead_time = 3.2;
        w.update_player(2);
        assert!(w.players[&2].character.ghost);
        assert!(same_cell(w.players[&2].character.point(), occupied));
        let enemy_spawn = w.maps[0].slimes[0].clone();
        w.players.get_mut(&1).unwrap().character.x = enemy_spawn.x;
        w.players.get_mut(&1).unwrap().character.y = enemy_spawn.y;
        w.slimes[0].dead = true;
        w.slimes[0].respawn = TICK;
        w.update_slime(0);
        assert!(!w.slimes[0].dead);
        assert!(!same_cell(
            w.slimes[0].point(),
            w.players[&1].character.point()
        ));
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(3, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        let saved = w.players[&3].character.point();
        w.leave(3);
        w.players.get_mut(&2).unwrap().character.x = saved.x;
        w.players.get_mut(&2).unwrap().character.y = saved.y;
        let (tx, _rx) = mpsc::channel(256);
        w.join(4, Some(token), None, tx).unwrap();
        assert!(same_cell(w.players[&4].character.point(), saved));
        let locations: Vec<_> = w.maps[0]
            .slimes
            .iter()
            .filter(|s| s.kind == "big")
            .cloned()
            .collect();
        for (session, spawn) in [1, 2].into_iter().zip(locations) {
            w.players.get_mut(&session).unwrap().character.x = spawn.x;
            w.players.get_mut(&session).unwrap().character.y = spawn.y;
        }
        w.time = w.next_king_spawn;
        w.update_king_spawn();
        let king = w
            .slimes
            .iter()
            .find(|s| s.kind == "big" && !s.dead)
            .unwrap();
        assert!(!actor_blocked(
            king.point(),
            king.r,
            &w.actor_bodies(king.zone, None, Some(king.id))
        ));
    }

    #[test]
    fn king_timer_spawns_one_random_location_and_announces_it() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        assert!((KING_SPAWN_MIN..KING_SPAWN_MAX).contains(&w.next_king_spawn));
        assert!(
            w.slimes
                .iter()
                .filter(|s| s.kind == "big")
                .all(|s| s.dead && s.hp == 0. && s.die_t >= 2.)
        );
        let deadline = w.next_king_spawn;
        w.time = deadline - TICK;
        w.update_king_spawn();
        assert!(w.slimes.iter().filter(|s| s.kind == "big").all(|s| s.dead));
        w.time = deadline;
        w.update_king_spawn();
        let kings: Vec<_> = w
            .slimes
            .iter()
            .filter(|s| s.kind == "big" && !s.dead)
            .collect();
        assert_eq!(kings.len(), 1);
        assert_eq!(kings[0].hp, 600.);
        let id = kings[0].id;
        assert_eq!(kings[0].x, w.maps[0].slimes[id].x);
        assert_eq!(kings[0].y, w.maps[0].slimes[id].y);
        assert_eq!(rx.try_recv().unwrap()["type"], "system"); // Join notice.
        assert!(
            rx.try_recv().unwrap()["text"]
                .as_str()
                .unwrap()
                .contains("King Slime")
        );
        w.time += KING_SPAWN_MAX * 10.;
        w.update_king_spawn();
        assert_eq!(
            w.slimes
                .iter()
                .filter(|s| s.kind == "big" && !s.dead)
                .count(),
            1
        );
        assert!(rx.try_recv().is_err());

        // Both timer length and location vary with the server RNG, deterministically here.
        let mut locations = std::collections::BTreeSet::new();
        let mut delays = std::collections::BTreeSet::new();
        for seed in 1..=32 {
            let mut w = world();
            w.rng = seed;
            let delay = w.king_spawn_delay();
            assert!((KING_SPAWN_MIN..KING_SPAWN_MAX).contains(&delay));
            delays.insert(delay.to_bits());
            w.time = w.next_king_spawn;
            w.update_king_spawn();
            locations.insert(
                w.slimes
                    .iter()
                    .find(|s| s.kind == "big" && !s.dead)
                    .unwrap()
                    .id,
            );
        }
        assert_eq!(locations.len(), 2);
        assert!(delays.len() > 1);
    }

    #[test]
    fn king_spawn_announcement_stays_in_greenmeadow() {
        let mut w = world();
        let mut meadow = join(&mut w, 1, Class::Warrior);
        let mut crags = join(&mut w, 2, Class::Mage);
        w.players.get_mut(&2).unwrap().character.zone = 1;
        while meadow.try_recv().is_ok() {}
        while crags.try_recv().is_ok() {}
        w.time = w.next_king_spawn;
        w.update_king_spawn();
        let announcement = meadow.try_recv().unwrap();
        assert_eq!(announcement["type"], "announce");
        assert_eq!(
            announcement["text"],
            "A King Slime has emerged in Greenmeadow!"
        );
        assert!(meadow.try_recv().is_err());
        assert!(crags.try_recv().is_err());
        assert_eq!(
            w.slimes
                .iter()
                .filter(|s| s.kind == "big" && !s.dead)
                .count(),
            1
        );
    }

    #[test]
    fn king_defeat_reschedules_without_fast_respawn_or_duplicate_rewards() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.time = w.next_king_spawn;
        w.update_king_spawn();
        let id = w
            .slimes
            .iter()
            .find(|s| s.kind == "big" && !s.dead)
            .unwrap()
            .id;
        w.hit_slime(id, 1, 1000., false);
        let deadline = w.next_king_spawn;
        assert!((KING_SPAWN_MIN..KING_SPAWN_MAX).contains(&(deadline - w.time)));
        w.hit_slime(id, 1, 1000., false);
        assert_eq!(w.next_king_spawn, deadline);
        assert_eq!(w.players[&1].character.kills, 1);
        assert_eq!(
            w.players[&1].character.xp, 44,
            "half XP in Greenmeadow plus the 15% level bonus"
        );
        assert_eq!(w.drops.iter().filter(|d| d.item.is_none()).count(), 1);
        assert_eq!(
            w.drops
                .iter()
                .filter(|d| d
                    .item
                    .as_deref()
                    .is_some_and(|id| item(id).unwrap().kind == "material"))
                .count(),
            1
        );
        // Recipe drops can precede the coin pile. The authored 30 gold is halved by MOB_GOLD_SCALE.
        let coins = w.drops.iter().find(|drop| drop.item.is_none()).unwrap();
        assert_eq!(coins.value, 15);
        for _ in 0..500 {
            w.time += TICK;
            w.update_king_spawn();
            w.update_slime(id);
        }
        assert!(
            w.slimes[id].dead,
            "Kings must not use the normal 22-second respawn"
        );
        w.time = deadline - TICK;
        w.update_king_spawn();
        assert!(w.slimes.iter().filter(|s| s.kind == "big").all(|s| s.dead));
        w.time = deadline;
        w.update_king_spawn();
        assert_eq!(
            w.slimes
                .iter()
                .filter(|s| s.kind == "big" && !s.dead)
                .count(),
            1
        );
        assert_eq!(
            w.slimes
                .iter()
                .find(|s| s.kind == "big" && !s.dead)
                .unwrap()
                .hp,
            600.
        );
        assert_eq!(w.players[&1].character.kills, 1);
    }

    #[test]
    fn harder_enemies_spawn_clear_and_charge_with_authoritative_damage() {
        let w = world();
        assert_eq!(w.slimes.iter().filter(|s| s.kind == "beetle").count(), 22);
        for s in &w.slimes {
            let mut point = s.point();
            w.maps[s.zone].collide(&mut point, s.r);
            assert!(
                point.distance(s.point()) < 1e-6,
                "{} spawn is blocked",
                s.kind
            );
            // (Sleeping ambushers wake inside the camp their ward or escort guards.)
            assert!(
                w.spawns[s.id].ambush.is_some() || !w.maps[s.zone].in_city(s.point()),
                "{} spawn stands inside a camp",
                s.kind
            );
        }
        for (kind, hp, damage, windup) in [("beetle", 240., 22., 0.4), ("big", 600., 30., 0.35)] {
            let mut w = world();
            let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
            let point = w.players[&1].character.point();
            // Arrange one enemy nearby; exercise its actual chase, windup and charge AI.
            w.slimes[0] = Slime::new(
                0,
                &SlimeSpawn {
                    ambush: None,
                    kind: kind.into(),
                    zone: 0,
                    x: point.x + 1.,
                    y: point.y,
                },
            );
            w.slimes[0].atk_cd = 0.;
            w.update_slime(0);
            assert_eq!(w.slimes[0].max_hp, hp);
            assert_eq!(w.slimes[0].state, "windup");
            assert_eq!(w.snapshot_for(0)["slimes"][0]["windupTime"], windup);
            assert_eq!(w.players[&1].character.hp, 120.);
            for _ in 0..20 {
                w.time += TICK;
                w.update_slime(0);
            }
            let defense = w.players[&1].character.look.stats(1).1;
            let taken = ((damage - defense) * DAMAGE_TAKEN_SCALE).round().max(1.);
            assert_eq!(w.players[&1].character.hp, 120. - taken);
        }
    }

    #[test]
    fn god_mode_stops_all_player_damage_and_is_off_by_default() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        assert!(!w.god_mode);
        w.time += 5.;
        w.hurt_player(1, 30., Point::default());
        assert!(w.players[&1].character.hp < 120., "normal worlds hurt");
        w.god_mode = true;
        let hp = w.players[&1].character.hp;
        w.time += 5.;
        w.hurt_player(1, 500., Point::default());
        assert_eq!(w.players[&1].character.hp, hp);
    }

    #[test]
    fn zone_data_is_valid_and_portals_connect_clear_arrival_points() {
        let w = world();
        assert!(zone_count(&w) >= 45, "{} file zones", zone_count(&w));
        assert_eq!(w.spawns.len(), w.slimes.len());
        assert_eq!(w.maps[1].name, "Emberfall Crags");
        assert_eq!(w.maps[1].levels, Some([5, 10]));
        for kind in ["wisp", "spider", "wraith", "golem"] {
            assert!(
                w.slimes.iter().any(|s| s.kind == kind && s.zone == 1),
                "no {kind} in the Crags"
            );
            assert_ne!(
                Slime::stats(kind),
                Slime::stats("green"),
                "{kind} has stats"
            );
            assert!(Slime::default_level(kind) >= 5);
        }
        assert!(
            w.slimes
                .iter()
                .filter(|s| s.zone == 0 && !overlay_enemy(&s.kind))
                .all(|s| Slime::default_level(&s.kind) <= 10),
            "Greenmeadow's enemies stay low level (its elites reach 10)"
        );
        for s in &w.slimes {
            let mut point = s.point();
            w.maps[s.zone].collide(&mut point, s.r);
            assert!(
                point.distance(s.point()) < 1e-6,
                "{} spawn is blocked",
                s.kind
            );
            assert!(
                w.spawns[s.id].ambush.is_some() || !w.maps[s.zone].in_city(s.point()),
                "{} spawn at ({}, {}) in zone {} stands inside a camp",
                s.kind,
                s.x,
                s.y,
                s.zone
            );
        }
        for (zone, map) in w.maps.iter().enumerate() {
            if map.name == "The Arena" {
                assert!(map.portals.is_empty());
                continue;
            }
            assert!(!map.portals.is_empty(), "zone {zone} has no portal");
            // A seam or a vaulted opening has no arrival disc: the walker's own position carries across.
            for portal in map
                .portals
                .iter()
                .filter(|p| p.seam.is_none() && p.vault.is_none())
            {
                let target = &w.maps[portal.to];
                let mut arrival = Point {
                    x: portal.tx,
                    y: portal.ty,
                };
                target.collide(&mut arrival, PLAYER_RADIUS);
                assert!(
                    arrival.distance(Point {
                        x: portal.tx,
                        y: portal.ty
                    }) < 1e-6,
                    "{} arrival in zone {} collides at ({}, {})",
                    portal.id,
                    portal.to,
                    portal.tx,
                    portal.ty
                );
                assert!(
                    target
                        .portals
                        .iter()
                        .filter(|b| b.seam.is_none() && b.vault.is_none())
                        .all(|back| arrival.distance(Point {
                        x: back.x,
                        y: back.y
                    }) > back.r + 0.5),
                    "arrival from {} would trigger a portal at once",
                    portal.id
                );
                if !map.sealed_template {
                    assert!(
                        target
                            .portals
                            .iter()
                            .any(|back| back.to == w.public_zone(zone)),
                        "{} has no way back",
                        portal.id
                    );
                }
            }
        }
        // No enemy starts near either arrival point.
        for (zone, map) in w.maps.iter().enumerate() {
            for portal in map
                .portals
                .iter()
                .filter(|p| p.seam.is_none() && p.vault.is_none())
            {
                for s in w
                    .slimes
                    .iter()
                    .filter(|s| s.zone == portal.to && w.spawns[s.id].ambush.is_none())
                {
                    assert!(
                        s.point().distance(Point {
                            x: portal.tx,
                            y: portal.ty
                        }) > 8.,
                        "{} spawns beside the arrival from zone {zone}",
                        s.kind
                    );
                }
            }
        }
    }

    #[test]
    fn yearwheel_dungeon_floor_plans_have_private_copies_and_safe_return_routes() {
        let w = world();
        let source: serde_json::Value =
            serde_json::from_str(include_str!("../../world/map.txt")).unwrap();
        let expected = [
            (36, "The Blooming Labyrinth", 28, 97),
            (37, "The Solar Crucible", 28, 98),
            (38, "The Amber Archive", 28, 99),
            (39, "The Silent Solstice", 28, 99),
        ];
        for (zone, name, parent, level) in expected {
            let map = &w.maps[zone];
            assert_eq!(map.name, name);
            assert!(!map.sealed_template);
            assert_eq!((map.players, map.copies, map.min_level), (5, 4, level));
            assert_eq!(
                w.instances.iter().filter(|i| i.template == zone).count(),
                4,
                "{name} must have four isolated party copies"
            );
            assert_eq!(map.slimes.iter().filter(|s| s.ambush.is_none()).count(), 12);
            assert_eq!(map.portals.len(), 2);
            let back = &map.portals[0];
            assert_eq!(back.to, parent);
            assert!(
                w.maps[parent].portals.iter().any(|p| p.to == zone),
                "{name} must have an entrance from its parent"
            );
            let arrival = Point {
                x: back.tx,
                y: back.ty,
            };
            assert!(free_for_player(&w.maps[parent], arrival));
            let steps = walk_steps(map, map.spawn);
            let room_centres = source["zones"][zone - 1]["rooms"].as_array().unwrap();
            for room in room_centres {
                let box_ = room.as_array().unwrap();
                let x = (box_[0].as_i64().unwrap() + box_[2].as_i64().unwrap()) / 2;
                let y = (box_[1].as_i64().unwrap() + box_[3].as_i64().unwrap()) / 2;
                assert!(
                    steps.contains_key(&((x * 2) as i32, (y * 2) as i32)),
                    "{name} room at ({x}, {y}) is unreachable with Rust collision"
                );
            }
            assert!(
                steps.contains_key(&((back.x * 2.) as i32, (back.y * 2.) as i32)),
                "{name} return portal is unreachable"
            );
        }
    }

    #[test]
    fn sealed_dungeon_rejects_an_inbound_portal_even_if_one_is_misconfigured() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.time = 2.;
        let here = w.players[&1].character.point();
        w.maps[0].portals.push(Portal {
            walk: None,
            id: "accidental_sealed_gate".into(),
            name: "Accidental Sealed Gate".into(),
            x: here.x,
            y: here.y,
            r: 1.,
            to: 36,
            tx: 48.,
            ty: 83.,
            after_clear: false,
            muster: false,
            needs_quest: None,
            needs_boss: None,
            seam: None,
            vault: None,
            vault_half: None,
        });
        w.use_portal(1);
        assert_eq!(w.players[&1].character.zone, 0);
    }

    #[test]
    fn enemy_levels_roll_two_either_side_of_each_kinds_default() {
        let mut w = World::new(Store::open(std::path::Path::new(":memory:")).unwrap());
        // Emberwake's enemies take their levels from the Emberwake catalogue, not from the kind tables.
        for s in w
            .slimes
            .iter()
            .filter(|s| {
                !overlay_enemy(&s.kind) && !s.kind.starts_with("ew_") && !w.maps[s.zone].gm_only
            })
        {
            let default = if crate::cathedral::enemy(&s.kind).is_some()
                || w.maps[s.zone].final_boss == "moonwell_echo"
            {
                w.maps[s.zone].min_level
            } else {
                Slime::default_level(&s.kind)
            };
            assert!(
                (default.saturating_sub(2).max(1)..=default + 2).contains(&s.level),
                "{} level {} is outside {default}±2",
                s.kind,
                s.level
            );
            // A dungeon's enemies never roll (they stay at their level) and a view of an unused copy lists none.
            if w.is_instance(s.zone) {
                assert_eq!(
                    s.level, default,
                    "{} keeps its level inside a dungeon",
                    s.kind
                );
                continue;
            }
            let view = w.snapshot_for(s.zone);
            let listed = view["slimes"]
                .as_array()
                .unwrap()
                .iter()
                .find(|e| e["id"] == s.id)
                .unwrap();
            assert_eq!(listed["level"], s.level);
            assert_eq!(listed["zone"], s.zone);
        }
        for kind in [
            "green", "blue", "beetle", "big", "wisp", "spider", "wraith", "golem",
        ] {
            let default = Slime::default_level(kind) as i32;
            let mut seen = std::collections::BTreeSet::new();
            let kills = 1000;
            for _ in 0..kills {
                seen.insert(w.roll_level(kind) as i32);
            }
            let expected: std::collections::BTreeSet<_> =
                ((default - 2).max(1)..=default + 2).collect();
            assert_eq!(
                seen, expected,
                "{kind} should cover its whole spread, never below 1"
            );
        }
        // With no spread every enemy sits exactly on its default.
        let w = world();
        assert!(
            w.slimes
                .iter()
                .filter(|s| {
                    !overlay_enemy(&s.kind) && !s.kind.starts_with("ew_") && !w.maps[s.zone].gm_only
                })
                .all(|s| s.level
                    == if crate::cathedral::enemy(&s.kind).is_some()
                        || w.maps[s.zone].final_boss == "moonwell_echo"
                    {
                        w.maps[s.zone].min_level
                    } else {
                        Slime::default_level(&s.kind)
                    })
        );
    }

    #[test]
    fn level_changes_health_damage_xp_and_gold_around_the_default() {
        let spawn = |kind: &str| SlimeSpawn {
            ambush: None,
            kind: kind.into(),
            x: 10.,
            y: 10.,
            zone: 0,
        };
        let base = Slime::with_level(0, &spawn("beetle"), 5);
        assert_eq!(
            (base.max_hp, base.damage, base.xp, base.gold),
            (240., 22., 35, 10)
        );
        let high = Slime::with_level(0, &spawn("beetle"), 7);
        assert_eq!(
            (high.max_hp, high.damage, high.xp, high.gold),
            (298., 27., 40, 12)
        );
        let low = Slime::with_level(0, &spawn("beetle"), 3);
        assert_eq!(
            (low.max_hp, low.damage, low.xp, low.gold),
            (182., 17., 30, 8)
        );
        assert_eq!(high.r, base.r, "level never changes body size");
        // The rolled enemy level sets the base XP, the level bonus and the gold.
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let id = w.slimes.iter().position(|s| s.kind == "beetle").unwrap();
        w.slimes[id] = Slime::with_level(id, &w.spawns[id].clone(), 7);
        w.hit_slime(id, 1, 5000., false);
        assert_eq!(w.players[&1].character.xp, 46);
        assert_eq!(
            w.drops.iter().find(|d| d.item.is_none()).unwrap().value,
            6,
            "a kill drops half the rolled gold"
        );
    }

    #[test]
    fn respawning_enemies_roll_a_fresh_level() {
        let mut w = World::new(Store::open(std::path::Path::new(":memory:")).unwrap());
        let _rx = join(&mut w, 1, Class::Warrior);
        let id = w.slimes.iter().position(|s| s.kind == "spider").unwrap();
        let mut seen = std::collections::BTreeSet::new();
        for _ in 0..80 {
            w.slimes[id].dead = true;
            w.slimes[id].respawn = TICK;
            w.update_slime(id);
            assert!(!w.slimes[id].dead);
            let level = w.slimes[id].level;
            assert!((5..=9).contains(&level));
            let expected = (420. * (1. + 0.12 * (level as f64 - 7.))).round();
            assert_eq!(w.slimes[id].max_hp, expected);
            assert_eq!(w.slimes[id].hp, expected);
            seen.insert(level);
        }
        assert!(seen.len() >= 4, "levels barely vary: {seen:?}");
    }

    #[test]
    fn portals_move_players_between_zones_save_the_zone_and_never_bounce() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        off_pier(&mut w, 1);
        assert_eq!(w.players[&1].character.zone, 0);
        // Greenmeadow and the Crags share a border: stepping over the line moves the hero by the seam's shift.
        w.time += PORTAL_DELAY + 0.1;
        let arrival = cross_seam(&mut w, 1, 0, 1);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 1);
        assert!(c.point().distance(arrival) < 1e-6);
        assert_eq!(w.snapshot_for(1)["players"][0]["zone"], 1);
        assert!(
            w.snapshot_for(0)["players"].as_array().unwrap().is_empty(),
            "players appear only in their own zone's view"
        );
        assert_eq!(
            w.store.load(&token).unwrap().unwrap().zone,
            1,
            "the zone saves at once"
        );
        // (A seamless crossing sends no "entering" notice: the world simply continues.)
        // Standing where the crossing put the hero, moving on, does not bounce back; the way back needs the line.
        w.use_portal(1);
        assert_eq!(w.players[&1].character.zone, 1, "no instant bounce");
        w.time += PORTAL_DELAY + 0.1;
        let back = cross_seam(&mut w, 1, 1, 0);
        assert_eq!(w.players[&1].character.zone, 0);
        assert!(w.players[&1].character.point().distance(back) < 1e-6);
        // Resuming a saved zone puts the character back where it was.
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.players.get_mut(&1).unwrap().character.x = 40.;
        w.players.get_mut(&1).unwrap().character.y = 80.;
        w.leave(1);
        let (tx, _rx2) = mpsc::channel(256);
        w.join(2, Some(token.clone()), None, tx).unwrap();
        assert_eq!(w.players[&2].character.zone, 1);
        assert!(
            w.players[&2]
                .character
                .point()
                .distance(Point { x: 40., y: 80. })
                < 1e-6
        );
    }

    #[test]
    fn updated_travel_links_work_in_both_directions() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        for (zone, id) in [
            (6, "sky_gate"),
            (14, "prism_orrery_gate"),
            (16, "moonspore_orrery_gate"),
            (19, "stormglass_sun_gate"),
            (22, "tangle_worldheart_gate"),
            (23, "canopy_hollow_gate"),
            (23, "canopy_lapis_gate"),
            (27, "cairn_frostwake_gate"),
        ] {
            let to = w.maps[zone].portals.iter().find(|p| p.id == id).unwrap().to;
            let back_id = w.maps[to]
                .portals
                .iter()
                .find(|p| p.to == zone)
                .unwrap()
                .id
                .clone();
            w.players.get_mut(&1).unwrap().character.level = 99;
            let arrival = cross_portal(&mut w, 1, zone, id);
            let c = &w.players[&1].character;
            assert_eq!(c.zone, to, "{id} destination");
            assert!(c.point().distance(arrival) < 1e-6, "{id} arrival");
            let arrival = cross_portal(&mut w, 1, to, &back_id);
            let c = &w.players[&1].character;
            assert_eq!(c.zone, zone, "{id} return");
            assert!(c.point().distance(arrival) < 1e-6, "{id} return arrival");
        }
    }

    #[test]
    fn a_dead_player_cannot_use_a_portal_and_respawns_in_their_own_zone() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        let gate = w.maps[0].portals[0].clone();
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.x = gate.x;
            p.character.y = gate.y;
            p.character.hp = 0.;
        }
        w.update_player(1);
        assert_eq!(w.players[&1].character.zone, 0);
        // Dying in the Crags turns you into a ghost at the Crags' nearest camp/graveyard, and reaching your corpse brings you back at half HP.
        let corpse_at = Point { x: 10., y: 10. };
        let expected_graveyard = w.nearest_graveyard(1, corpse_at, false);
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = 1;
            p.character.x = corpse_at.x;
            p.character.y = corpse_at.y;
            p.dead_time = 3.3;
        }
        w.update_player(1);
        let c = &w.players[&1].character;
        assert_eq!(c.zone, 1);
        assert!(c.ghost);
        assert_eq!(c.hp, 0.);
        assert!(c.point().distance(expected_graveyard) < 1.);
        // Moving within 15 tiles stays ghost until the player presses Resurrect.
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.x = corpse_at.x;
            p.character.y = corpse_at.y;
        }
        w.update_player(1);
        assert!(w.players[&1].character.ghost);
        w.message(1, ClientMessage::Resurrect);
        let c = &w.players[&1].character;
        assert!(!c.ghost);
        assert!(c.corpse.is_none());
        assert_eq!(c.hp, (c.max_hp() * 0.5).round().max(1.));
        assert!(c.point().distance(corpse_at) < 1.);
    }

    #[test]
    fn zones_do_not_share_targets_attacks_events_or_drops() {
        let mut w = world();
        let mut rx1 = join(&mut w, 1, Class::Warrior);
        let (tx2, mut rx2) = mpsc::channel(256);
        let look = Look {
            name: "Second".into(),
            ..Look::default()
        };
        w.join(2, None, Some(look), tx2).unwrap();
        let wisp = w.slimes.iter().position(|s| s.kind == "wisp").unwrap();
        let spot = w.slimes[wisp].point();
        // A meadow player cannot target, hit or aggravate a Crags enemy standing at the same coordinates.
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.x = spot.x - 0.9;
            p.character.y = spot.y;
            p.face = Point { x: 1., y: 0. };
        }
        w.message(1, ClientMessage::Target { id: wisp });
        assert!(
            w.players[&1].target.is_none(),
            "other-zone targets are refused"
        );
        for _ in 0..20 {
            w.strike(1);
        }
        assert_eq!(w.slimes[wisp].hp, w.slimes[wisp].max_hp);
        w.slimes[wisp].atk_cd = 0.;
        w.update_slime(wisp);
        assert_eq!(w.slimes[wisp].state, "idle", "no chase across zones");
        // Once the player stands in the Crags the same enemy is a valid target and hurts.
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.message(1, ClientMessage::Target { id: wisp });
        assert_eq!(w.players[&1].target, Some(wisp));
        for _ in 0..20 {
            w.strike(1);
        }
        assert!(w.slimes[wisp].hp < w.slimes[wisp].max_hp);
        // Events go only to the zone they happened in.
        while rx1.try_recv().is_ok() {}
        while rx2.try_recv().is_ok() {}
        let actor = w.players[&1].character.id.clone();
        w.event("hit", &actor, spot, 5., false);
        assert!(rx1.try_recv().is_ok_and(|v| v["kind"] == "hit"));
        assert!(
            rx2.try_recv().is_err(),
            "a Crags event must not reach the meadow"
        );
        // A kill's loot belongs to the Crags: the killer cannot collect it from the meadow.
        w.hit_slime(wisp, 1, 100_000., false);
        assert!(w.drops.iter().all(|d| d.zone == 1) && !w.drops.is_empty());
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.zone = 0;
        c.x = spot.x;
        c.y = spot.y;
        for d in &mut w.drops {
            d.t = 1.;
        }
        let gold = w.players[&1].character.gold;
        w.update_drops();
        assert_eq!(w.players[&1].character.gold, gold);
        assert!(!w.drops.is_empty());
        w.players.get_mut(&1).unwrap().character.zone = 1;
        w.update_drops();
        assert!(w.players[&1].character.gold > gold);
    }

    #[test]
    fn crag_monsters_charge_with_their_own_authoritative_damage_and_rewards() {
        for (kind, hp, damage, windup, gold, material_id, xp) in [
            ("wisp", 280., 34., 0.35, 18, "ember_core", 70),
            ("spider", 420., 42., 0.4, 26, "magma_fang", 80),
            ("wraith", 520., 52., 0.5, 36, "ash_veil", 85),
            ("golem", 1100., 64., 0.6, 55, "basalt_heart", 95),
        ] {
            let mut w = world();
            let _rx = join(&mut w, 1, Class::Warrior);
            let id = w.slimes.iter().position(|s| s.kind == kind).unwrap();
            {
                let p = w.players.get_mut(&1).unwrap();
                p.character.zone = 1;
                p.character.x = w.slimes[id].x - 1.;
                p.character.y = w.slimes[id].y;
                p.character.hp = 1000.;
            }
            let point = w.players[&1].character.point();
            w.slimes[id] = Slime::new(
                id,
                &SlimeSpawn {
                    ambush: None,
                    kind: kind.into(),
                    x: point.x + 1.,
                    y: point.y,
                    zone: 1,
                },
            );
            w.slimes[id].atk_cd = 0.;
            w.update_slime(id);
            assert_eq!(w.slimes[id].max_hp, hp, "{kind} health");
            assert_eq!(w.slimes[id].state, "windup", "{kind} winds up");
            let view = w.snapshot_for(1);
            let listed = view["slimes"]
                .as_array()
                .unwrap()
                .iter()
                .find(|e| e["id"] == id)
                .unwrap();
            assert_eq!(listed["windupTime"], windup);
            for _ in 0..60 {
                w.time += TICK;
                w.update_slime(id);
                if w.players[&1].character.hp < 1000. {
                    break;
                }
            }
            let defense = w.players[&1].character.look.stats(1).1;
            let taken = ((damage - defense) * DAMAGE_TAKEN_SCALE).round().max(1.);
            assert_eq!(w.players[&1].character.hp, 1000. - taken, "{kind} damage");
            // Killing one pays its XP, gold and material in its own zone.
            let xp = crate::model::level_adjusted_xp(xp, w.players[&1].character.level, w.slimes[id].level);
            w.hit_slime(id, 1, 100_000., false);
            let c = &w.players[&1].character;
            assert_eq!(c.kills, 1);
            let paid: u32 = (1..c.level).map(xp_to_level).sum::<u32>() + c.xp;
            assert_eq!(paid, xp, "{kind} xp");
            assert_eq!(
                w.drops.iter().find(|d| d.item.is_none()).unwrap().value,
                mob_gold(gold),
                "{kind} gold"
            );
            assert!(
                w.drops
                    .iter()
                    .any(|d| d.item.as_deref() == Some(material_id)),
                "{kind} material"
            );
        }
    }

    #[test]
    fn leveling_follows_the_level_table_and_carries_remaining_xp() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        assert_eq!(w.players[&1].character.xp_need(), 100);
        // A level-2 green pays 28 in Greenmeadow and gets a 3% bonus for a level-1 hero.
        let kill = |w: &mut World| {
            w.hit_slime(0, 1, 1000., false);
            w.slimes[0].respawn = TICK;
            w.update_slime(0);
        };
        kill(&mut w);
        assert_eq!(w.players[&1].character.level, 1);
        assert_eq!(w.players[&1].character.xp, 29);
        kill(&mut w);
        kill(&mut w);
        assert_eq!(w.players[&1].character.level, 1);
        assert_eq!(w.players[&1].character.xp, 87);
        w.hit_slime(0, 1, 1000., false);
        assert_eq!(w.players[&1].character.level, 2);
        assert_eq!(w.players[&1].character.xp, 16);
        assert_eq!(w.players[&1].character.xp_need(), 200);
        assert_eq!(w.players[&1].character.hp, 140.);
    }

    #[test]
    fn beetle_rewards_once_and_respawns_with_full_health() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        let id = w.slimes.iter().position(|s| s.kind == "beetle").unwrap();
        w.hit_slime(id, 1, 1000., false);
        w.hit_slime(id, 1, 1000., false);
        assert_eq!(w.players[&1].character.kills, 1);
        assert_eq!(
            w.players[&1].character.xp, 39,
            "half XP in Greenmeadow plus the 12% level bonus"
        );
        assert_eq!(w.drops.iter().filter(|d| d.item.is_none()).count(), 1);
        assert_eq!(
            w.drops
                .iter()
                .filter(|d| d
                    .item
                    .as_deref()
                    .is_some_and(|id| item(id).unwrap().kind == "material"))
                .count(),
            1
        );
        // Authored 10 gold, halved by MOB_GOLD_SCALE.
        assert_eq!(w.drops[0].value, 5);
        w.slimes[id].respawn = TICK;
        w.update_slime(id);
        assert!(!w.slimes[id].dead);
        assert_eq!(w.slimes[id].hp, 240.);
        assert_eq!(w.slimes[id].kind, "beetle");
    }

    #[test]
    fn npc_services_check_distance_price_health_and_offer_ids() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(rx.try_recv().unwrap()["type"], "system");
        assert_eq!(rx.try_recv().unwrap()["type"], "error");
        stand_at(&mut w, 1, "apothecary");
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.hp = 40.;
        c.gold = 7;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(w.players[&1].character.hp, 40.);
        assert_eq!(w.players[&1].character.gold, 7);
        w.time += 1.;
        w.players.get_mut(&1).unwrap().character.gold = 8;
        w.interact(1, "apothecary", Some("unknown"));
        assert_eq!(w.players[&1].character.gold, 8);
        w.time += 1.;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(w.players[&1].character.hp, 100.);
        assert_eq!(w.players[&1].character.gold, 0);
        // Repeated requests cannot bypass the service cooldown.
        w.players.get_mut(&1).unwrap().character.gold = 8;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(w.players[&1].character.gold, 8);
        w.time += 1.;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(w.players[&1].character.hp, 120.);
        w.time += 1.;
        w.players.get_mut(&1).unwrap().character.gold = 8;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(
            w.players[&1].character.gold, 8,
            "full-health shoppers are not charged"
        );
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        w.time += 1.;
        w.interact(1, "apothecary", Some("tonic"));
        assert_eq!(w.players[&1].character.hp, 0.);
    }

    #[test]
    fn sanctuary_heals_and_armorer_fits_each_class_and_city_is_safe() {
        for class in [Class::Warrior, Class::Mage, Class::Assassin] {
            let mut w = world();
            let _rx = join(&mut w, 1, class);
            stand_at(&mut w, 1, "healer");
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.hp = 10.;
            w.interact(1, "healer", Some("blessing"));
            assert_eq!(w.players[&1].character.hp, class.health());
            assert_eq!(w.players[&1].character.gold, 0);
            w.time += 1.;
            stand_at(&mut w, 1, "smith");
            w.interact(1, "smith", Some("fitting"));
            assert!(w.players[&1].character.look.validate().is_ok());
            assert!(w.players[&1].character.look.stats(1).1 > 0.);
            w.hurt_player(1, 1000., Point::default());
            assert_eq!(w.players[&1].character.hp, class.health());
            // A slime pursuing an adventurer loses its target at the city gate.
            let city = w.maps[0].city.clone().unwrap();
            w.slimes[0].x = (city.x0 + city.x1) / 2.;
            w.slimes[0].y = city.y0 - 1.5;
            w.slimes[0].target = Some(1);
            w.slimes[0].state = "chase".into();
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.x = (city.x0 + city.x1) / 2.;
            c.y = city.y0 + 1.5;
            w.update_slime(0);
            assert!(w.slimes[0].target.is_none());
            assert!(!w.maps[0].in_city(w.slimes[0].point()));
        }
    }

    #[test]
    fn movement_is_normalized_and_stale_input_stops() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let start = w.players[&1].character.point();
        w.message(1, ClientMessage::Input { dx: 1., dy: 1. });
        w.step();
        assert!((start.distance(w.players[&1].character.point()) - 5.2 * TICK).abs() < 1e-6);
        for _ in 0..20 {
            w.step();
        }
        let point = w.players[&1].character.point();
        for _ in 0..20 {
            w.step();
        }
        assert!(point.distance(w.players[&1].character.point()) < 1e-8);
        w.message(1, ClientMessage::Move { x: f64::NAN, y: 5. });
        assert!(w.players[&1].goal.is_none());
        w.message(1, ClientMessage::Input { dx: 100., dy: 0. });
        assert_eq!(w.players[&1].input.x, 0.);
    }
    #[test]
    fn shared_kill_rewards_once_and_slime_respawns() {
        let mut w = world();
        let _a = join(&mut w, 1, Class::Warrior);
        let _b = join(&mut w, 2, Class::Mage);
        w.hit_slime(0, 1, 1000., false);
        w.hit_slime(0, 2, 1000., false);
        assert!(w.slimes[0].dead);
        assert_eq!(w.players[&1].character.kills, 1);
        assert_eq!(w.players[&2].character.kills, 0);
        assert_eq!(w.drops.iter().filter(|d| d.item.is_none()).count(), 1);
        assert_eq!(
            w.drops
                .iter()
                .filter(|d| d
                    .item
                    .as_deref()
                    .is_some_and(|id| item(id).unwrap().kind == "material"))
                .count(),
            1
        );
        assert_eq!(w.players[&1].character.xp, 29);
        w.slimes[0].respawn = TICK;
        w.step();
        assert!(!w.slimes[0].dead);
        assert_eq!(w.slimes[0].hp, 60.);
    }
    #[test]
    fn attack_cooldown_range_equipment_and_respawn() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        w.start_attack(1);
        w.start_attack(1);
        assert_eq!(w.players[&1].cooldown, 0.55);
        let health: Vec<_> = w.slimes.iter().map(|s| s.hp).collect();
        w.strike(1);
        assert_eq!(w.slimes.iter().map(|s| s.hp).collect::<Vec<_>>(), health);
        assert_eq!(w.players[&1].character.look.stats(1), (30., 3.));
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.add_item("warrior_armor_azure_l10_purple", 1);
        c.add_item("warrior_weapon_royal_l10_purple", 1);
        // The purple level 10 armor and sword need level 10: owned but refused at level 1, worn at 20.
        let azure_armor = || ClientMessage::Equip {
            slots: Default::default(),
            armor: Some("azure_l10_purple".into()),
            weapon: None,
        };
        w.message(1, azure_armor());
        assert_eq!(w.players[&1].character.look.warrior_armor, "crimson");
        w.players.get_mut(&1).unwrap().character.level = 20;
        let (azure, royal) = (
            item("warrior_armor_azure_l10_purple").unwrap(),
            item("warrior_weapon_royal_l10_purple").unwrap(),
        );
        w.message(1, azure_armor());
        w.message(
            1,
            ClientMessage::Equip {
                slots: Default::default(),
                armor: None,
                weapon: Some("royal_l10_purple".into()),
            },
        );
        assert_eq!(
            w.players[&1].character.look.stats(20),
            (
                22. + 80. + royal.attack + azure.attack,
                azure.defense + royal.defense
            )
        );
        w.message(
            1,
            ClientMessage::Equip {
                slots: Default::default(),
                armor: Some("godmode".into()),
                weapon: Some("royal_l10_purple".into()),
            },
        );
        assert_eq!(
            w.players[&1].character.look.warrior_armor,
            "azure_l10_purple"
        );
        w.hurt_player(1, 1000., Point::default());
        assert_eq!(w.players[&1].character.hp, 0.);
        w.players.get_mut(&1).unwrap().dead_time = 3.2;
        w.step();
        assert!(
            w.players[&1].character.ghost,
            "a fallen hero wakes as a ghost at a graveyard (corpse run)"
        );
        assert_eq!(
            w.players[&1].character.look.warrior_weapon,
            "royal_l10_purple"
        );
    }
    #[test]
    fn projectile_hits_nearest_and_dash_is_class_limited() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        for (i, s) in w.slimes.iter_mut().enumerate() {
            s.x = 50. + i as f64;
            s.y = 50.;
        }
        let at = arena(&mut w, 1);
        w.slimes[0].x = at.x + 1.3;
        w.slimes[0].y = at.y;
        w.slimes[1].x = at.x + 1.5;
        w.slimes[1].y = at.y;
        w.slimes[0].hp = 60.;
        w.slimes[1].hp = 60.;
        w.players.get_mut(&1).unwrap().face = Point { x: 1., y: 0. };
        // A strike can miss (10% hit chance loss), so fire until one bolt lands.
        for _ in 0..40 {
            w.strike(1);
            w.update_bolts();
            if w.slimes[0].hp < 60. {
                break;
            }
        }
        assert!(w.slimes[0].hp < 60.);
        assert_eq!(w.slimes[1].hp, 60.);
        for _ in 0..60 {
            w.update_bolts();
        }
        assert!(w.bolts.is_empty());
        w.message(1, ClientMessage::Dash { dx: 1., dy: 0. });
        assert_eq!(w.players[&1].dash, 0.);
        let _b = join(&mut w, 2, Class::Assassin);
        w.message(2, ClientMessage::Dash { dx: 1., dy: 0. });
        assert_eq!(w.players[&2].dash, 0.18);
        w.message(2, ClientMessage::Dash { dx: 0., dy: 1. });
        assert_eq!(w.players[&2].dash_direction.x, 1.);
    }
    #[test]
    fn player_shots_and_targeted_skills_stop_at_a_wall() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Hunter);
        w.maps[0].objects = vec![crate::model::Obstacle {
            surface: Default::default(),
            low: false,
            x: 32.,
            y: 30.,
            r: 0.,
            width: 1.,
            depth: 3.,
        }];
        for (i, s) in w.slimes.iter_mut().enumerate() {
            s.x = 70. + i as f64 * 0.01;
            s.y = 70.;
        }
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.x = 30.;
        c.y = 30.;
        c.level = 20;
        w.slimes[0].x = 34.;
        w.slimes[0].y = 30.;
        w.players.get_mut(&1).unwrap().target = Some(0);
        let hp = w.slimes[0].hp;
        w.start_attack(1);
        assert_eq!(
            w.players[&1].cooldown, 0.,
            "blocked target costs no attack cooldown"
        );
        let resource = w.players[&1].character.resource();
        w.use_skill(1, "powershot", Point { x: 1., y: 0. });
        assert_eq!(w.players[&1].character.resource(), resource);
        assert!(w.players[&1].skill_cd.is_empty());
        w.players.get_mut(&1).unwrap().target = None;
        w.players.get_mut(&1).unwrap().face = Point { x: 1., y: 0. };
        w.strike(1);
        for _ in 0..20 {
            w.update_bolts();
        }
        assert_eq!(
            w.slimes[0].hp, hp,
            "untargeted bolts cannot pass through the wall"
        );
        assert!(w.bolts.is_empty());
        w.maps[0].objects.clear();
        w.players.get_mut(&1).unwrap().target = Some(0);
        w.start_attack(1);
        assert!(w.players[&1].cooldown > 0.);
    }
    #[test]
    fn duplicate_character_session_is_rejected() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_string();
        let (tx, _rx2) = mpsc::channel(256);
        assert!(
            w.join(2, Some(token.clone()), None, tx)
                .unwrap_err()
                .contains("already online")
        );
        w.players.get_mut(&1).unwrap().character.gold = 42;
        w.leave(1);
        let (tx, _rx3) = mpsc::channel(256);
        w.join(3, Some(token), None, tx).unwrap();
        assert_eq!(w.players[&3].character.gold, 42);
    }

    #[test]
    fn account_characters_are_owned_resumed_and_capped_and_leave_no_key() {
        let mut w = world();
        let ann = w.store.sso_account("Ann").unwrap();
        let bob = w.store.sso_account("Bob").unwrap();
        let join_account =
            |w: &mut World, session, who: &str, character: Option<String>, look: Option<Look>| {
                let (tx, rx) = mpsc::channel(256);
                let result = w.join_as(
                    session,
                    Identity::Account {
                        id: who.to_owned(),
                        gm: false,
                        character,
                        look,
                    },
                    tx,
                );
                (result, rx)
            };
        let look = |name: &str| Look {
            name: name.into(),
            ..Look::default()
        };
        let (welcome, _rx) = join_account(&mut w, 1, &ann.id, None, Some(look("Annie")));
        let welcome = welcome.unwrap();
        assert!(
            welcome["token"].is_null(),
            "an account character is never issued a key"
        );
        let id = welcome["id"].as_str().unwrap().to_owned();
        assert_eq!(w.store.account_characters(&ann.id).unwrap().len(), 1);
        w.players.get_mut(&1).unwrap().character.gold = 77;
        w.leave(1);
        // Resumes by id for its own account, with what it earned...
        let (welcome, _rx) = join_account(&mut w, 2, &ann.id, Some(id.clone()), None);
        welcome.unwrap();
        assert_eq!(w.players[&2].character.gold, 77);
        // ...once at a time...
        let (again, _rx2) = join_account(&mut w, 3, &ann.id, Some(id.clone()), None);
        assert!(again.unwrap_err().contains("already online"));
        w.leave(2);
        // ...and never for another account, nor through the guest key path.
        let (stolen, _rx3) = join_account(&mut w, 4, &bob.id, Some(id.clone()), None);
        assert!(stolen.unwrap_err().contains("not on your account"));
        let (tx, _rx4) = mpsc::channel(256);
        assert!(w.join(5, Some("a".repeat(64)), None, tx).is_err());
        // A new character needs a valid look and room under the cap.
        let (nameless, _rx5) = join_account(&mut w, 6, &ann.id, None, None);
        assert!(nameless.unwrap_err().contains("Create a character"));
        for n in 1..MAX_ACCOUNT_CHARACTERS {
            let (made, _rx) = join_account(
                &mut w,
                10 + n as u64,
                &ann.id,
                None,
                Some(look(&format!("Alt{n}"))),
            );
            made.unwrap();
            w.leave(10 + n as u64);
        }
        assert_eq!(
            w.store.account_characters(&ann.id).unwrap().len(),
            MAX_ACCOUNT_CHARACTERS
        );
        let (full, _rx6) = join_account(&mut w, 30, &ann.id, None, Some(look("TooMany")));
        assert!(full.unwrap_err().contains("already has"));
        assert_eq!(
            w.store.account_characters(&ann.id).unwrap().len(),
            MAX_ACCOUNT_CHARACTERS
        );
        // Guests are unaffected: they still get a key and no owner.
        let (tx, _rx7) = mpsc::channel(256);
        let guest = w.join(40, None, Some(Look::default()), tx).unwrap();
        assert!(guest["token"].is_string());
        assert_eq!(w.store.account_characters(&bob.id).unwrap().len(), 0);
    }

    #[test]
    fn playable_races_survive_guest_and_account_reconnects_with_ordinary_class_stats() {
        let legacy: Look =
            serde_json::from_str(r#"{"name":"Lina","class":"hunter","gender":"female"}"#).unwrap();
        assert_eq!(legacy.race, Race::Human);
        assert!(serde_json::from_str::<Look>(r#"{"race":"typo"}"#).is_err());
        for (key, race) in [
            ("mothkin", Race::Mothkin),
            ("tidekin", Race::Tidekin),
            ("gnome", Race::Gnome),
        ] {
            check_playable_race(&legacy, key, race);
        }
    }

    fn check_playable_race(legacy: &Look, key: &str, race: Race) {
        let mut w = world();
        let look: Look =
            serde_json::from_value(json!({"name":"Neris","class":"hunter","gender":"female","race":key}))
                .unwrap();

        let (tx, _rx) = mpsc::channel(256);
        let guest = w.join(1, None, Some(look.clone()), tx).unwrap();
        let token = guest["token"].as_str().unwrap().to_owned();
        assert_eq!(guest["snapshot"]["players"][0]["look"]["race"], key);
        assert_eq!(guest["snapshot"]["players"][0]["r"], PLAYER_RADIUS);
        let (tx, _rx) = mpsc::channel(256);
        w.join(2, None, Some(legacy.clone()), tx).unwrap();
        let guest = &w.players[&1].character;
        let human = &w.players[&2].character;
        assert_eq!(guest.max_hp(), human.max_hp());
        assert_eq!(guest.look.class, human.look.class);
        assert_eq!(guest.level, human.level);
        assert_eq!(guest.zone, human.zone);
        assert_eq!(guest.landing, human.landing);
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(3, Some(token), None, tx).unwrap();
        assert_eq!(w.players[&3].character.look.race, race);

        let owner = w
            .store
            .create_account("moonhunter", "unused")
            .unwrap()
            .unwrap();
        let join_account = |w: &mut World, session, character, look| {
            let (tx, _rx) = mpsc::channel(256);
            w.join_as(
                session,
                Identity::Account {
                    id: owner.id.clone(),
                    gm: false,
                    character,
                    look,
                },
                tx,
            )
            .unwrap()
        };
        let account = join_account(
            &mut w,
            4,
            None,
            Some(Look {
                name: "Sivre".into(),
                ..look
            }),
        );
        let id = account["id"].as_str().unwrap().to_owned();
        w.leave(4);
        join_account(&mut w, 5, Some(id), None);
        assert_eq!(w.players[&5].character.appearance_look().race, race);
    }

    #[test]
    fn only_the_living_killer_collects_a_drop() {
        let mut w = world();
        let _a = join(&mut w, 1, Class::Mage);
        let _b = join(&mut w, 2, Class::Warrior);
        w.hit_slime(0, 1, 1000., false);
        let point = Point {
            x: w.drops[0].x,
            y: w.drops[0].y,
        };
        for d in &mut w.drops {
            d.t = 1.;
        }
        let other = &mut w.players.get_mut(&2).unwrap().character;
        other.x = point.x;
        other.y = point.y;
        w.update_drops();
        assert_eq!(w.players[&2].character.gold, 0);
        assert_eq!(w.drops.iter().filter(|d| d.item.is_none()).count(), 1);
        assert_eq!(
            w.drops
                .iter()
                .filter(|d| d
                    .item
                    .as_deref()
                    .is_some_and(|id| item(id).unwrap().kind == "material"))
                .count(),
            1
        );
        let owner = &mut w.players.get_mut(&1).unwrap().character;
        owner.x = point.x;
        owner.y = point.y;
        owner.hp = 0.;
        w.update_drops();
        assert_eq!(w.players[&1].character.gold, 0);
        w.players.get_mut(&1).unwrap().character.hp = 80.;
        let value = w.drops[0].value;
        w.update_drops();
        assert_eq!(w.players[&1].character.gold, value);
        assert!(w.drops.is_empty());
        assert_eq!(w.players[&1].character.quantity("slime_gel"), 1);
        assert_eq!(w.players[&2].character.quantity("slime_gel"), 0);
        w.update_drops();
        assert_eq!(w.players[&1].character.gold, value);
    }

    // ---- skills ----
    /// Parks every enemy far away with huge health so a test places only the ones it needs.
    fn arena(w: &mut World, level: u32) -> Point {
        for (i, s) in w.slimes.iter_mut().enumerate() {
            s.x = 85. + (i % 8) as f64 * 1.5;
            s.y = 5. + (i / 8) as f64 * 1.5;
            s.hp = 1.0e6;
        }
        off_pier(w, 1);
        let p = w.players.get_mut(&1).unwrap();
        p.character.level = level;
        p.character.resource = Some(p.character.max_resource());
        p.character.attributes.accuracy = 20;
        p.face = Point { x: 1., y: 0. };
        p.character.point()
    }
    fn put(w: &mut World, i: usize, at: Point, dx: f64, dy: f64) {
        w.slimes[i].x = at.x + dx;
        w.slimes[i].y = at.y + dy;
        w.slimes[i].hp = 1.0e6;
    }
    fn hp_lost(w: &World, i: usize) -> bool {
        w.slimes[i].hp < 1.0e6
    }
    fn skill(w: &mut World, id: &str) {
        w.use_skill(1, id, Point { x: 1., y: 0. });
    }
    /// MELEE-REACH: a melee player's blow now lands from the longer `Class::reach()` and not one step beyond it.
    #[test]
    fn melee_players_hit_from_the_longer_reach_and_not_beyond() {
        for (class, reach) in [
            (Class::Warrior, 1.7),
            (Class::Assassin, 1.4),
            (Class::Priest, 1.9),
        ] {
            assert_eq!(class.reach(), reach);
            for (extra, lands) in [(-0.05, true), (0.05, false)] {
                let mut w = world();
                let _rx = join(&mut w, 1, class);
                let at = arena(&mut w, 20);
                w.maps[0].objects.clear();
                for i in 1..w.slimes.len() {
                    put(&mut w, i, at, 400., 400.);
                }
                let r = w.slimes[0].r;
                put(&mut w, 0, at, reach + r + extra, 0.);
                w.strike(1);
                assert_eq!(hp_lost(&w, 0), lands, "{class:?} at reach {extra:+}");
            }
        }
    }
    /// MELEE-REACH: a melee monster starts its wind-up from the longer distance, and not from beyond it.
    #[test]
    fn melee_monsters_wind_up_from_the_longer_reach_and_not_beyond() {
        for (extra, state) in [(-0.05, "windup"), (0.1, "chase")] {
            let mut w = world();
            let _rx = join(&mut w, 1, Class::Warrior);
            w.maps[0].objects.clear();
            // New characters start on the Greenmeadow pier, which is a sanctuary: stand on open ground (an enemy spawn).
            let player = w.slimes[0].point();
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                (c.x, c.y) = (player.x, player.y);
            }
            for i in 1..w.slimes.len() {
                w.slimes[i].x = player.x + 400.;
                w.slimes[i].y = player.y + 400.;
            }
            w.slimes[0] = Slime::new(
                0,
                &SlimeSpawn {
                    ambush: None,
                    kind: "beetle".into(),
                    zone: 0,
                    x: player.x + 3.,
                    y: player.y,
                },
            );
            let r = w.slimes[0].r;
            w.slimes[0].x = player.x + ENEMY_WINDUP_REACH + r + extra;
            w.slimes[0].hx = w.slimes[0].x;
            w.slimes[0].hy = w.slimes[0].y;
            w.slimes[0].state = "chase".into();
            w.slimes[0].target = Some(1);
            w.slimes[0].atk_cd = 0.;
            w.update_slime(0);
            assert_eq!(w.slimes[0].state, state, "offset {extra:+}");
        }
    }
    #[test]
    fn ranged_mobs_retreat_during_recovery_only_below_twenty_percent() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        let spawn_x = OPEN_GROUND.x + 2.5;
        let spawn_y = OPEN_GROUND.y;
        for kind in ["archer", "acolyte", "crow", "skyray", "weaver"] {
            let spawn = SlimeSpawn {
                ambush: None,
                kind: kind.into(),
                zone: 0,
                x: spawn_x,
                y: spawn_y,
            };
            for (health, cooldown, retreats, state) in [
                (1., 10., false, "chase"),
                (0.201, 10., false, "chase"),
                (0.2, 10., false, "chase"),
                (0.199, 10., kind != "weaver", "chase"),
                (0.199, 0., false, "windup"),
            ] {
                let mut enemy = Slime::new(0, &spawn);
                enemy.hp = enemy.max_hp * health;
                enemy.atk_cd = cooldown;
                enemy.state = "chase".into();
                enemy.target = Some(1);
                w.slimes[0] = enemy;

                w.update_slime(0);

                let enemy = &w.slimes[0];
                assert_eq!(enemy.state, state, "{kind} at {health:.3} health");
                if retreats {
                    assert!(enemy.x > spawn_x, "{kind} should retreat below 20% health");
                } else {
                    assert_eq!(enemy.x, spawn_x, "{kind} at {health} should hold position");
                }
                assert_eq!(enemy.y, spawn_y);
                assert_eq!(enemy.target, Some(1));
            }
        }
    }

    /// ENEMY-CHASE-CLOSE-RANGE: open-world enemies keep chasing past `HOME_LEASH_RANGE` while the target is close,
    /// and return home only once the target leaves close range.
    #[test]
    fn open_world_enemy_keeps_chasing_past_home_leash_when_target_is_close_and_returns_when_far() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.maps[0].objects.clear();
        let home = w.slimes[0].point();
        for i in 1..w.slimes.len() {
            w.slimes[i].x = home.x + 400.;
            w.slimes[i].y = home.y + 400.;
        }
        w.slimes[0] = Slime::new(
            0,
            &SlimeSpawn {
                ambush: None,
                kind: "green".into(),
                zone: 0,
                x: home.x,
                y: home.y,
            },
        );
        // Place the enemy beyond HOME_LEASH_RANGE, with the player still within CLOSE_CHASE_RANGE.
        let enemy_x = home.x + HOME_LEASH_RANGE + 2.;
        w.slimes[0].x = enemy_x;
        w.slimes[0].y = home.y;
        w.slimes[0].state = "chase".into();
        w.slimes[0].target = Some(1);
        w.slimes[0].atk_cd = 10.;
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.zone = 0;
            c.x = enemy_x + 3.;
            c.y = home.y;
        }
        w.update_slime(0);
        assert_eq!(w.slimes[0].state, "chase");
        assert_eq!(w.slimes[0].target, Some(1));
        assert!(
            w.slimes[0].x > enemy_x,
            "enemy must continue pursuing toward close target"
        );
        // Once cooldown expires while close past HOME_LEASH_RANGE, the enemy still winds up and hits.
        w.slimes[0].atk_cd = 0.;
        w.players.get_mut(&1).unwrap().character.x = w.slimes[0].x + 1.2;
        w.update_slime(0);
        assert_eq!(w.slimes[0].state, "windup");
        for _ in 0..30 {
            w.update_slime(0);
        }
        assert!(
            w.players[&1].character.hp < 120.,
            "enemy past home leash must still land melee attacks on close target"
        );
        assert_ne!(w.slimes[0].state, "return");
        // Moving outside CLOSE_CHASE_RANGE past the home leash drops chase and returns home.
        {
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.x = w.slimes[0].x + CLOSE_CHASE_RANGE + 1.;
            c.y = home.y;
        }
        w.update_slime(0);
        assert_eq!(w.slimes[0].target, None);
        assert_eq!(w.slimes[0].state, "return");
    }
    /// ENEMY-CHASE-CLOSE-RANGE: dungeon and raid enemies keep unlimited chase beyond both home and close ranges.
    #[test]
    fn dungeon_and_raid_enemies_keep_unlimited_chase_past_close_and_home_ranges() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let dungeon_zone = w
            .instances
            .iter()
            .find(|i| !w.maps[i.template].raid)
            .map(|i| i.zone)
            .expect("dungeon instance");
        let raid_zone = w
            .instances
            .iter()
            .find(|i| w.maps[i.template].raid)
            .map(|i| i.zone)
            .expect("raid instance");
        for zone in [dungeon_zone, raid_zone] {
            w.maps[zone].objects.clear();
            let id = w
                .slimes
                .iter()
                .position(|s| s.zone == zone && !s.dead)
                .expect("living enemy in instance");
            let home = w.slimes[id].point();
            w.slimes[id].x = home.x + HOME_LEASH_RANGE + 15.;
            w.slimes[id].y = home.y;
            w.slimes[id].state = "chase".into();
            w.slimes[id].target = Some(1);
            w.slimes[id].atk_cd = 10.;
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.zone = zone;
                c.x = w.slimes[id].x + CLOSE_CHASE_RANGE + 10.;
                c.y = home.y;
            }
            w.update_slime(id);
            assert_eq!(w.slimes[id].state, "chase", "zone {zone} unlimited chase");
            assert_eq!(w.slimes[id].target, Some(1), "zone {zone} target kept");
        }
    }
    /// ENEMY-CHASE-CLOSE-RANGE: an enemy overlapped by a bystander player still steps out toward its chase target.
    #[test]
    fn enemy_walks_out_of_player_overlap_when_chasing() {
        let mut w = world();
        let _rx1 = join(&mut w, 1, Class::Warrior);
        let _rx2 = join(&mut w, 2, Class::Mage);
        w.maps[0].objects.clear();
        let origin = w.slimes[0].point();
        for i in 1..w.slimes.len() {
            w.slimes[i].x = origin.x + 400.;
            w.slimes[i].y = origin.y + 400.;
        }
        w.slimes[0] = Slime::new(
            0,
            &SlimeSpawn {
                ambush: None,
                kind: "green".into(),
                zone: 0,
                x: origin.x,
                y: origin.y,
            },
        );
        w.slimes[0].state = "chase".into();
        w.slimes[0].target = Some(1);
        w.slimes[0].atk_cd = 10.;
        // Bystander stands directly on the enemy; target stands 4 tiles east.
        {
            let p2 = &mut w.players.get_mut(&2).unwrap().character;
            p2.zone = 0;
            p2.x = origin.x;
            p2.y = origin.y;
        }
        {
            let p1 = &mut w.players.get_mut(&1).unwrap().character;
            p1.zone = 0;
            p1.x = origin.x + 4.;
            p1.y = origin.y;
        }
        w.update_slime(0);
        assert!(
            w.slimes[0].x > origin.x,
            "enemy must step out of bystander overlap toward target"
        );
    }
    #[test]
    fn autoattack_resumes_after_every_class_skill() {
        for def in skills::SKILLS.iter() {
            let (class, id) = (def.class, def.id.as_str());
            let mut w = world();
            let mut rx = join(&mut w, 1, class);
            let at = arena(&mut w, 99);
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.hp = c.max_hp() * 0.4; // Healing skills must have someone to heal.
            w.maps[0].objects.clear();
            put(&mut w, 0, at, if class.ranged() { 4. } else { 1.2 }, 0.);
            w.message(1, ClientMessage::Target { id: 0 });
            w.update_player(1);
            assert!(w.players[&1].cooldown > 0., "{id}: autoattack started");
            // Cast during the basic attack, then release every key. No second skill or click.
            w.message(
                1,
                ClientMessage::Skill {
                    id: id.into(),
                    fx: 1.,
                    fy: 0.,
                },
            );
            w.message(1, ClientMessage::Input { dx: 0., dy: 0. });
            assert!(
                w.players[&1].skill_cd.contains_key(id),
                "{id}: cast succeeded"
            );
            while rx.try_recv().is_ok() {}
            for _ in 0..80 {
                w.update_player(1);
            }
            let shots = events(&mut rx, if class.ranged() { "cast" } else { "swing" }).len();
            assert!(
                shots >= 2,
                "{id}: expected repeated basic attacks after the skill, got {shots}"
            );
            assert_eq!(w.players[&1].target, Some(0), "{id}: target kept");
        }
    }
    #[test]
    fn movement_skills_keep_autoattack_target_until_manually_cancelled() {
        for (class, id) in [
            (Class::Hunter, "rollaway"),
            (Class::Mage, "blink"),
            (Class::Warrior, "charge"),
            (Class::Assassin, "lunge"),
            (Class::Assassin, "shadowstep"),
        ] {
            for cancel in [
                ClientMessage::Stop,
                ClientMessage::Input { dx: 1., dy: 0. },
                ClientMessage::Move { x: 60., y: 60. },
            ] {
                let mut w = world();
                let mut rx = join(&mut w, 1, class);
                let at = arena(&mut w, 99);
                w.maps[0].objects.clear();
                put(&mut w, 0, at, 4., 0.);
                w.message(1, ClientMessage::Target { id: 0 });
                if id == "shadowstep" {
                    w.message(1, ClientMessage::Dash { dx: 1., dy: 0. });
                } else {
                    skill(&mut w, id);
                }
                assert!(w.players[&1].dash > 0., "{id}: skill started");
                assert_eq!(w.players[&1].target, Some(0), "{id}: target kept");
                assert!(w.players[&1].goal.is_none());
                assert_eq!(w.players[&1].input.x, 0.);
                while rx.try_recv().is_ok() {}
                w.message(1, cancel);
                for _ in 0..30 {
                    w.update_player(1);
                }
                assert!(
                    w.players[&1].target.is_none(),
                    "{id}: manual cancellation wins"
                );
                assert!(
                    w.bolts.is_empty(),
                    "{id}: no unwanted basic arrows after cancellation"
                );
                assert!(
                    events(&mut rx, if class.ranged() { "cast" } else { "swing" }).is_empty(),
                    "{id}: no basic attacks after cancellation"
                );
            }
        }
    }
    #[test]
    fn assassin_shadowstep_resumes_autoattack() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Assassin);
        let at = arena(&mut w, 99);
        w.maps[0].objects.clear();
        put(&mut w, 0, at, 1.2, 0.);
        w.message(1, ClientMessage::Target { id: 0 });
        w.update_player(1);
        w.message(1, ClientMessage::Dash { dx: 1., dy: 0. });
        assert!(w.players[&1].dash > 0.);
        while rx.try_recv().is_ok() {}
        for _ in 0..80 {
            w.update_player(1);
        }
        assert_eq!(w.players[&1].target, Some(0));
        assert!(
            events(&mut rx, "swing").len() >= 2,
            "Shadowstep must resume repeated basic attacks"
        );
    }
    #[test]
    fn hunter_rollaway_never_acquires_an_unselected_or_dead_target() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Hunter);
        let at = arena(&mut w, 99);
        w.maps[0].objects.clear();
        put(&mut w, 0, at, 4., 0.);
        skill(&mut w, "rollaway");
        for _ in 0..30 {
            w.update_player(1);
        }
        assert!(
            w.bolts.is_empty(),
            "rolling without a target starts no attack"
        );
        w.message(1, ClientMessage::Target { id: 0 });
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "rollaway");
        w.slimes[0].dead = true;
        for _ in 0..30 {
            w.update_player(1);
        }
        assert!(w.players[&1].target.is_none(), "dead target is dropped");
        assert!(w.bolts.is_empty(), "no basic arrows at a dead target");
    }
    #[test]
    fn reworked_high_level_skills_have_different_combat_shapes() {
        for (class, skill_id, ahead, behind, outside) in [
            (Class::Warrior, "earthshatter", 4., -2., 5.8),
            (Class::Mage, "starfall", 8., -3., 15.),
            (Class::Assassin, "thousandcuts", 2., -2., 5.),
            (Class::Hunter, "arrowstorm", 2., -2., 6.),
        ] {
            let mut w = world();
            let _rx = join(&mut w, 1, class);
            let at = arena(&mut w, 40);
            put(&mut w, 0, at, ahead, 0.);
            put(&mut w, 1, at, behind, 0.);
            put(&mut w, 2, at, outside, 0.);
            skill(&mut w, skill_id);
            assert!(hp_lost(&w, 0), "{skill_id} hits the intended enemy");
            assert!(!hp_lost(&w, 2), "{skill_id} keeps its range");
            assert_eq!(
                hp_lost(&w, 1),
                skill_id == "arrowstorm",
                "{skill_id} front/back shape"
            );
        }
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Priest);
        arena(&mut w, 28);
        let p = w.players.get_mut(&1).unwrap();
        let max = p.character.max_hp();
        p.character.hp = max * 0.2;
        skill(&mut w, "guardianlight");
        assert!(
            (w.players[&1].character.hp - max * 0.85).abs() < 1e-8,
            "Guardian Light restores a fraction of the priest's own maximum health"
        );
    }
    fn events(rx: &mut mpsc::Receiver<Value>, kind: &str) -> Vec<Value> {
        let mut found = vec![];
        while let Ok(v) = rx.try_recv() {
            if v["type"] == "event" && v["kind"] == kind {
                found.push(v);
            }
        }
        found
    }
    #[test]
    fn skills_unlock_by_level_and_a_locked_skill_costs_nothing() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let at = arena(&mut w, 1);
        put(&mut w, 0, at, 1., 0.);
        while rx.try_recv().is_ok() {}
        skill(&mut w, "cleave");
        let error = rx.try_recv().unwrap();
        assert_eq!(error["text"], "Cleave unlocks at level 4.");
        assert!(!hp_lost(&w, 0) && w.players[&1].skill_cd.is_empty());
        w.use_skill(1, "twinbolt", Point { x: 1., y: 0. });
        assert_eq!(rx.try_recv().unwrap()["type"], "error");
        w.players.get_mut(&1).unwrap().character.level = 4;
        skill(&mut w, "cleave");
        assert!(hp_lost(&w, 0));
        let left = w.players[&1].skill_cd["cleave"];
        assert!((left - 3. * w.players[&1].character.cooldown_multiplier()).abs() < 1e-9);
        assert_eq!(w.snapshot_for(0)["players"][0]["skillCd"]["cleave"], left);
        // On cooldown: a second cast changes nothing.
        let hp = w.slimes[0].hp;
        skill(&mut w, "cleave");
        assert_eq!(w.slimes[0].hp, hp);
        for _ in 0..61 {
            w.update_player(1);
        }
        assert!(w.players[&1].skill_cd.is_empty());
    }
    #[test]
    fn a_dead_player_and_a_dashing_player_cannot_cast() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let at = arena(&mut w, 20);
        put(&mut w, 0, at, 1., 0.);
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        skill(&mut w, "whirlwind");
        assert!(!hp_lost(&w, 0));
        let p = w.players.get_mut(&1).unwrap();
        p.character.hp = 50.;
        p.dash = 0.1;
        skill(&mut w, "whirlwind");
        assert!(!hp_lost(&w, 0) && w.players[&1].skill_cd.is_empty());
    }
    #[test]
    fn cone_hits_the_front_arc_and_nova_hits_everything_in_radius_only() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let at = arena(&mut w, 36);
        put(&mut w, 0, at, 1.2, 0.);
        put(&mut w, 1, at, 0., 1.2);
        put(&mut w, 2, at, -1.5, 0.);
        put(&mut w, 3, at, 4., 0.);
        skill(&mut w, "cleave");
        assert!(hp_lost(&w, 0) && hp_lost(&w, 1));
        assert!(!hp_lost(&w, 2) && !hp_lost(&w, 3));
        skill(&mut w, "whirlwind");
        assert!(hp_lost(&w, 2) && !hp_lost(&w, 3));
        skill(&mut w, "earthshatter");
        assert!(hp_lost(&w, 3));
    }
    #[test]
    fn skill_kills_grant_the_xp_and_a_level_up_names_the_skills_it_unlocks() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Mage);
        let at = arena(&mut w, 1);
        let need = w.players[&1].character.xp_need();
        w.players.get_mut(&1).unwrap().character.xp = need - 1;
        put(&mut w, 0, at, 1., 0.);
        w.slimes[0].hp = 1.;
        w.hit_slime(0, 1, 5., false);
        let ups = events(&mut rx, "levelup");
        assert_eq!(ups.len(), 1);
        assert_eq!(ups[0]["level"], 2);
        assert_eq!(ups[0]["unlocked"], json!([]));
        assert_eq!(ups[0]["value"], 1.);
        // A multi-level jump lists every skill passed.
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.level = 9;
        let id = w.players[&1].character.id.clone();
        w.level_up_event(&id, at, 7);
        let ups = events(&mut rx, "levelup");
        assert_eq!(
            ups.last().unwrap()["unlocked"],
            json!(["twinbolt", "twinbolt", "arcaneward"])
        );
    }
    #[test]
    fn buffs_scale_damage_cut_incoming_damage_expire_and_clear_on_death() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        arena(&mut w, 20);
        w.players.get_mut(&1).unwrap().character.attributes.accuracy = 20;
        let plain: f64 = (0..200).map(|_| w.roll_damage(1, 1.).0).sum();
        skill(&mut w, "battlecry");
        assert_eq!(
            w.snapshot_for(0)["players"][0]["buffs"][0]["id"],
            "battlecry"
        );
        let buffed: f64 = (0..200).map(|_| w.roll_damage(1, 1.).0).sum();
        assert!(buffed > plain * 1.2, "{buffed} vs {plain}");
        // Incoming damage: 40 against the starting defence, with and without the wall.
        let hp = |w: &mut World, shield: bool| {
            let p = w.players.get_mut(&1).unwrap();
            p.character.hp = p.character.max_hp();
            p.last_hurt = -99.;
            p.buffs.clear();
            if shield {
                p.skill_cd.clear();
                skill(w, "shieldwall");
            }
            let before = w.players[&1].character.hp;
            w.hurt_player(1, 40., Point::default());
            before - w.players[&1].character.hp
        };
        let open = hp(&mut w, false);
        let walled = hp(&mut w, true);
        assert!(
            walled > 0. && (walled - (open * 0.4).round()).abs() <= 1.,
            "{walled} vs {open}"
        );
        for _ in 0..121 {
            w.update_player(1);
        }
        assert!(w.players[&1].buffs.is_empty());
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        w.players.get_mut(&1).unwrap().character.level = 32;
        skill(&mut w, "berserk");
        assert_eq!(w.players[&1].buff(BuffKind::Haste), 0.4);
        w.players.get_mut(&1).unwrap().last_hurt = -99.;
        w.hurt_player(1, 1.0e6, Point::default());
        assert!(w.players[&1].buffs.is_empty());
    }
    #[test]
    fn evasion_and_deadly_focus_raise_dodge_and_crit() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Assassin);
        arena(&mut w, 32);
        let base_dodge = w.players[&1].character.dodge_chance();
        skill(&mut w, "evasion");
        skill(&mut w, "deadlyfocus");
        let p = &w.players[&1];
        assert_eq!(p.buff(BuffKind::Dodge), 0.6);
        assert_eq!(p.buff(BuffKind::Crit), 0.4);
        assert!(base_dodge + p.buff(BuffKind::Dodge) <= 0.95 + base_dodge);
        // Recasting refreshes rather than stacks.
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "evasion");
        assert_eq!(w.players[&1].buff(BuffKind::Dodge), 0.6);
    }
    #[test]
    fn healing_is_capped_and_lifesteal_returns_a_share_of_damage_dealt() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let at = arena(&mut w, 28);
        let max = w.players[&1].character.max_hp();
        w.players.get_mut(&1).unwrap().character.hp = 10.;
        skill(&mut w, "secondwind");
        assert_eq!(w.players[&1].character.hp, 10. + (max * 0.4).min(max - 10.));
        w.players.get_mut(&1).unwrap().character.hp = max - 1.;
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "secondwind");
        assert_eq!(w.players[&1].character.hp, max);
        let beat = events(&mut rx, "skill");
        assert_eq!(beat.last().unwrap()["heal"], 1.);
        put(&mut w, 0, at, 1., 0.);
        w.players.get_mut(&1).unwrap().character.level = 40;
        let max = w.players[&1].character.max_hp();
        w.players.get_mut(&1).unwrap().character.hp = 5.;
        skill(&mut w, "titanswrath");
        let dealt = 1.0e6 - w.slimes[0].hp;
        assert!(dealt > 0.);
        assert!((w.players[&1].character.hp - (5. + dealt * 0.25).min(max)).abs() < 1.);
    }
    #[test]
    fn dashes_hit_each_enemy_once_and_blink_only_moves() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Assassin);
        let at = arena(&mut w, 20);
        put(&mut w, 0, at, 2., 0.);
        w.use_skill(1, "lunge", Point { x: 1., y: 0. });
        let mut hits = 0;
        let mut last = 1.0e6;
        for _ in 0..8 {
            w.update_player(1);
            if w.slimes[0].hp < last {
                hits += 1;
                last = w.slimes[0].hp;
            }
        }
        assert_eq!(hits, 1, "one dash strikes an enemy once");
        assert!(
            w.players[&1].character.x > at.x + 1.5,
            "the lunge moved the player"
        );
        assert_eq!(w.players[&1].dash, 0.);
        let _b = join(&mut w, 2, Class::Mage);
        off_pier(&mut w, 2);
        let (m, start) = (2, w.players[&2].character.point());
        // Blink unlocks at level 24.
        w.players.get_mut(&2).unwrap().character.level = 24;
        w.players.get_mut(&2).unwrap().character.reset_resource();
        w.use_skill(m, "blink", Point { x: 1., y: 0. });
        for _ in 0..4 {
            w.update_player(2);
        }
        let moved = w.players[&2].character.x - start.x;
        assert!(moved > 3., "blink travels {moved}");
        assert_eq!(w.players[&2].dash_mult, 0.);
        assert!(w.players[&2].attack == 0., "blink plays no attack");
    }
    #[test]
    fn hunter_shots_fly_along_the_line_to_the_target_in_sixteen_directions() {
        for id in [
            "",
            "powershot",
            "multishot",
            "piercingarrow",
            "explosivearrow",
        ] {
            for k in 0..16 {
                let mut w = world();
                let _rx = join(&mut w, 1, Class::Hunter);
                let at = arena(&mut w, 99);
                let angle = k as f64 * std::f64::consts::TAU / 16.;
                let (dx, dy) = (angle.cos(), angle.sin());
                put(&mut w, 0, at, 4. * dx, 4. * dy);
                let aim = Point { x: dx, y: dy };
                if id.is_empty() {
                    w.players.get_mut(&1).unwrap().face = aim;
                    w.strike(1);
                } else {
                    w.use_skill(1, id, aim);
                }
                assert!(!w.bolts.is_empty(), "{id} at {k}: no bolt");
                let middle = &w.bolts[w.bolts.len() / 2];
                assert!(
                    (middle.fx - dx).abs() < 1e-9 && (middle.fy - dy).abs() < 1e-9,
                    "{id} at {k}: flies ({}, {}), the target is along ({dx}, {dy})",
                    middle.fx,
                    middle.fy
                );
                for _ in 0..40 {
                    w.update_bolts();
                }
                assert!(
                    hp_lost(&w, 0),
                    "{id} at {k}: the arrow never reached the target"
                );
            }
        }
    }
    #[test]
    fn volleys_fire_the_right_bolts_and_fireball_explodes_on_neighbours() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Mage);
        let at = arena(&mut w, 20);
        skill(&mut w, "twinbolt");
        assert_eq!(w.bolts.len(), 2);
        assert_eq!(
            serde_json::to_value(&w.bolts[0]).unwrap()["skill"],
            "twinbolt"
        );
        assert!((w.bolts[0].fy + w.bolts[1].fy).abs() < 1e-9 && w.bolts[0].fy != 0.);
        w.bolts.clear();
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "barrage");
        assert_eq!(w.bolts.len(), 5);
        w.bolts.clear();
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        put(&mut w, 0, at, 3., 0.);
        put(&mut w, 1, at, 3., 1.5);
        put(&mut w, 2, at, 3., 6.);
        skill(&mut w, "fireball");
        for _ in 0..20 {
            w.update_bolts();
        }
        assert!(
            hp_lost(&w, 0) && hp_lost(&w, 1),
            "the blast hits the neighbour"
        );
        assert!(!hp_lost(&w, 2));
        assert!(w.bolts.is_empty());
        let impacts: Vec<_> = std::iter::from_fn(|| rx.try_recv().ok())
            .filter(|event| event["kind"] == "boltImpact" && event["skill"] == "fireball")
            .collect();
        assert_eq!(impacts.len(), 1, "the landed fireball has one blast cue");
        assert_eq!(impacts[0]["radius"], 2.0);
    }
    #[test]
    fn knife_ring_goes_every_direction_and_each_knife_hits_alone() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Assassin);
        let at = arena(&mut w, 36);
        skill(&mut w, "knifering");
        assert_eq!(w.bolts.len(), 12);
        let sum: (f64, f64) = w
            .bolts
            .iter()
            .fold((0., 0.), |a, b| (a.0 + b.fx, a.1 + b.fy));
        assert!(
            sum.0.abs() < 1e-6 && sum.1.abs() < 1e-6,
            "evenly spread: {sum:?}"
        );
        put(&mut w, 0, at, 0., -3.);
        for _ in 0..20 {
            w.update_bolts();
        }
        assert!(hp_lost(&w, 0));
        assert!(w.slimes[0].hp > 1.0e6 - 1000., "only one knife reached it");
    }
    #[test]
    fn strike_skills_need_an_enemy_and_flurry_lands_every_hit() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Assassin);
        let at = arena(&mut w, 20);
        while rx.try_recv().is_ok() {}
        skill(&mut w, "flurry");
        assert_eq!(rx.try_recv().unwrap()["text"], "No enemy in range.");
        assert!(w.players[&1].skill_cd.is_empty(), "a fizzled cast is free");
        put(&mut w, 0, at, 1.5, 0.);
        skill(&mut w, "flurry");
        assert!(hp_lost(&w, 0));
        assert!(w.players[&1].skill_cd.contains_key("flurry"));
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        let mut rx2 = {
            let (tx, rx) = mpsc::channel(256);
            w.players.get_mut(&1).unwrap().peer = tx;
            rx
        };
        skill(&mut w, "flurry");
        let mut count = 0;
        let mut skill_points = 0;
        while let Ok(v) = rx2.try_recv() {
            if v["kind"] == "hit" || v["kind"] == "miss" {
                count += 1;
            }
            if v["kind"] == "skill" {
                skill_points = v["points"].as_array().unwrap().len();
            }
        }
        assert_eq!(count, 4);
        assert_eq!(skill_points, 4);
    }
    #[test]
    fn chain_lightning_jumps_to_distinct_enemies_and_meteor_lands_on_the_target() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Mage);
        let at = arena(&mut w, 28);
        for n in 0..6 {
            put(&mut w, n, at, 2. + n as f64 * 2., 0.);
        }
        skill(&mut w, "chainlightning");
        let lost = (0..6).filter(|&n| hp_lost(&w, n)).count();
        assert_eq!(lost, 5, "five targets, never the same one twice");
        let cast = events(&mut rx, "skill");
        assert_eq!(cast.last().unwrap()["points"].as_array().unwrap().len(), 5);
        // Meteor: centred on the selected enemy, hitting its neighbours but not distant ones.
        for n in 0..6 {
            put(&mut w, n, at, 40., 0.);
        }
        put(&mut w, 0, at, 4., 3.);
        put(&mut w, 1, at, 5., 3.);
        put(&mut w, 2, at, 4., -3.);
        w.players.get_mut(&1).unwrap().target = Some(0);
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "meteor");
        assert!(hp_lost(&w, 0) && hp_lost(&w, 1) && !hp_lost(&w, 2));
        // With no target it lands on the ground ahead.
        for n in 0..6 {
            put(&mut w, n, at, 40., 0.);
        }
        put(&mut w, 3, at, 4.5, 0.);
        w.players.get_mut(&1).unwrap().target = None;
        w.players.get_mut(&1).unwrap().skill_cd.clear();
        skill(&mut w, "meteor");
        assert!(hp_lost(&w, 3));
    }
    #[test]
    fn skills_are_zone_local_and_use_only_the_players_own_class_table() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let at = arena(&mut w, 20);
        put(&mut w, 0, at, 1., 0.);
        w.slimes[0].zone = 1;
        skill(&mut w, "whirlwind");
        assert!(!hp_lost(&w, 0), "enemies in another zone are untouched");
        w.use_skill(1, "meteor", Point { x: 1., y: 0. });
        assert!(
            w.players[&1].skill_cd.contains_key("whirlwind")
                && !w.players[&1].skill_cd.contains_key("meteor")
        );
    }
    #[test]
    fn start_level_applies_only_to_new_characters_and_defaults_to_one() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        assert_eq!(w.players[&1].character.level, 1);
        let token = welcome["token"].as_str().unwrap().to_string();
        w.leave(1);
        w.start_level = 9;
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert_eq!(
            w.players[&1].character.level, 1,
            "a saved character is not boosted"
        );
        let (tx, _rx) = mpsc::channel(256);
        w.join(
            2,
            None,
            Some(Look {
                name: "Other".into(),
                ..Look::default()
            }),
            tx,
        )
        .unwrap();
        let c = &w.players[&2].character;
        assert_eq!((c.level, c.hp), (9, c.max_hp()));
    }

    fn debug_world() -> (World, mpsc::Receiver<Value>) {
        let mut w = world();
        w.test_commands = true;
        let rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        (w, rx)
    }
    fn dbg(w: &mut World, command: DebugCommand) -> Result<Value, String> {
        w.run_debug(1, command)
    }
    fn ch(w: &World) -> &Character {
        &w.players[&1].character
    }
    fn packets(rx: &mut mpsc::Receiver<Value>, kind: &str) -> Vec<Value> {
        let mut found = vec![];
        while let Ok(v) = rx.try_recv() {
            if v["type"] == kind {
                found.push(v);
            }
        }
        found
    }

    #[test]
    fn combat_events_name_the_enemy_and_the_skill_for_the_system_log() {
        let (mut w, mut rx) = debug_world();
        let kind = w.slimes[0].kind.clone();
        let level = w.slimes[0].level;
        w.slimes[0].zone = w.players[&1].character.zone;
        w.slimes[0].dead = false;
        w.slimes[0].hp = w.slimes[0].max_hp;
        w.cur_skill = "cleave".into();
        w.hit_slime(0, 1, 3., false);
        w.cur_skill.clear();
        let point = w.players[&1].character.point();
        w.time = 10.;
        w.players.get_mut(&1).unwrap().god = false;
        w.hurt_player_by(1, 20., point, &kind, level);
        let events = packets(&mut rx, "event");
        let hit = events.iter().find(|e| e["kind"] == "hit").unwrap();
        assert_eq!(hit["enemy"], kind.as_str());
        assert_eq!(hit["level"], level);
        assert_eq!(hit["skill"], "cleave");
        assert_eq!(hit["killed"], false);
        let hurt = events.iter().find(|e| e["kind"] == "hurt").unwrap();
        assert_eq!(hurt["enemy"], kind.as_str());
        assert_eq!(hurt["level"], level);
        w.slimes[0].hp = 1.;
        w.hit_slime(0, 1, 50., false);
        let die = packets(&mut rx, "event")
            .into_iter()
            .find(|e| e["kind"] == "slimeDie")
            .unwrap();
        assert_eq!(die["enemy"], kind.as_str());
        assert!(die["xp"].as_u64().unwrap() > 0);
    }

    #[test]
    fn debug_commands_are_refused_unless_the_server_enables_them() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        off_pier(&mut w, 1);
        assert!(!w.test_commands, "off by default");
        w.message(
            1,
            serde_json::from_str(
                r#"{"type":"debug","ref":7,"command":{"op":"set_level","level":20}}"#,
            )
            .unwrap(),
        );
        assert_eq!(ch(&w).level, 1);
        let reply = packets(&mut rx, "debug").pop().unwrap();
        assert_eq!(
            (reply["ok"].clone(), reply["ref"].clone()),
            (json!(false), json!(7))
        );
        w.test_commands = true;
        w.message(
            1,
            serde_json::from_str(
                r#"{"type":"debug","ref":8,"command":{"op":"set_level","level":20}}"#,
            )
            .unwrap(),
        );
        assert_eq!(ch(&w).level, 20);
        let reply = packets(&mut rx, "debug").pop().unwrap();
        assert_eq!(
            (reply["ok"].clone(), reply["ref"].clone()),
            (json!(true), json!(8))
        );
        // Unknown operations and fields never parse.
        assert!(
            serde_json::from_str::<ClientMessage>(
                r#"{"type":"debug","command":{"op":"set_level","level":2,"hp":9}}"#
            )
            .is_err()
        );
        assert!(
            serde_json::from_str::<ClientMessage>(r#"{"type":"debug","command":{"op":"nuke"}}"#)
                .is_err()
        );
    }

    #[test]
    fn set_level_restores_health_announces_unlocks_and_lowering_resets_trained_stats() {
        let (mut w, mut rx) = debug_world();
        let result = dbg(&mut w, DebugCommand::SetLevel { level: 20 }).unwrap();
        let c = ch(&w);
        assert_eq!((c.level, c.xp, c.hp), (20, 0, c.max_hp()));
        // Every skill, rank and passive learned from level 1 to 20 (the passives arrived with the milestone work).
        let learned = skills::unlocked(c.look.class, 1, 20).len();
        assert!(learned >= 10, "{learned} unlocks");
        assert_eq!(result["unlocked"].as_array().unwrap().len(), learned);
        let up = packets(&mut rx, "event")
            .into_iter()
            .find(|e| e["kind"] == "levelup")
            .unwrap();
        assert_eq!(up["level"], 20);
        w.players.get_mut(&1).unwrap().character.attributes.strength = 5;
        dbg(&mut w, DebugCommand::SetLevel { level: 3 }).unwrap();
        assert_eq!(ch(&w).attributes, Attributes::default());
        assert_eq!(ch(&w).stat_points(), 6);
        assert!(dbg(&mut w, DebugCommand::SetLevel { level: 0 }).is_err());
        assert!(dbg(&mut w, DebugCommand::SetLevel { level: 100 }).is_err());
        assert!(dbg(&mut w, DebugCommand::SetLevel { level: 101 }).is_err());
        dbg(&mut w, DebugCommand::SetLevel { level: 99 }).unwrap();
        dbg(&mut w, DebugCommand::GiveXp { amount: 50_000 }).unwrap();
        assert_eq!((ch(&w).level, ch(&w).xp), (99, 0), "/xp does nothing at the cap");
        dbg(&mut w, DebugCommand::SetLevel { level: 3 }).unwrap();
        dbg(&mut w, DebugCommand::GiveXp { amount: 2_000 }).unwrap();
        assert!(ch(&w).level > 3, "xp still levels through grant_xp");
    }

    #[test]
    fn teleport_collides_changes_zone_and_survives_a_save() {
        let mut w = world();
        w.test_commands = true;
        let (tx, _rx) = mpsc::channel(256);
        let token = w.join(1, None, Some(Look::default()), tx).unwrap()["token"]
            .as_str()
            .unwrap()
            .to_owned();
        let near = w.maps[1].spawn;
        let result = dbg(
            &mut w,
            DebugCommand::Teleport {
                zone: 1,
                x: near.x,
                y: near.y,
            },
        )
        .unwrap();
        assert_eq!(result["zone"], 1);
        assert_eq!(ch(&w).zone, 1);
        // An obstacle centre is pushed out, a far coordinate is clamped inside the map.
        let o = w.maps[0].objects[0].clone();
        dbg(
            &mut w,
            DebugCommand::Teleport {
                zone: 0,
                x: o.x,
                y: o.y,
            },
        )
        .unwrap();
        let mut again = ch(&w).point();
        w.maps[0].collide(&mut again, PLAYER_RADIUS);
        assert!(again.distance(ch(&w).point()) < 1e-6);
        dbg(
            &mut w,
            DebugCommand::Teleport {
                zone: 0,
                x: 9_999.,
                y: -9_999.,
            },
        )
        .unwrap();
        let size = w.maps[0].size as f64;
        assert!(ch(&w).x <= size - 0.7 && ch(&w).y >= 0.7);
        assert!(
            dbg(
                &mut w,
                DebugCommand::Teleport {
                    // Zone 99 is a private dungeon copy now; no map has this many.
                    zone: 9_999,
                    x: 5.,
                    y: 5.
                }
            )
            .is_err()
        );
        assert!(
            dbg(
                &mut w,
                DebugCommand::Teleport {
                    zone: 0,
                    x: f64::NAN,
                    y: 1.
                }
            )
            .is_err()
        );
        dbg(
            &mut w,
            DebugCommand::Teleport {
                zone: 1,
                x: near.x,
                y: near.y,
            },
        )
        .unwrap();
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert_eq!(ch(&w).zone, 1, "teleport saves the character");
    }

    #[test]
    fn give_and_take_items_respect_capacity_equipment_and_bags() {
        let (mut w, _rx) = debug_world();
        dbg(
            &mut w,
            DebugCommand::GiveItem {
                item: "slime_gel".into(),
                quantity: 30,
                force: false,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).quantity("slime_gel"), 30);
        assert!(
            dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: "nope".into(),
                    quantity: 1,
                    force: false
                }
            )
            .is_err()
        );
        assert!(
            dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: "slime_gel".into(),
                    quantity: 0,
                    force: false
                }
            )
            .is_err()
        );
        // Fill every cell: more distinct items than the 16-cell backpack exist, so the last ones are refused.
        let all: Vec<String> = ITEMS
            .iter()
            .filter(|i| i.kind != "bag")
            .map(|i| i.id.clone())
            .collect();
        for id in &all {
            let _ = dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: id.clone(),
                    quantity: 1,
                    force: false,
                },
            );
        }
        assert_eq!(
            ch(&w).bag_used(),
            ch(&w).bag_capacity(),
            "bags fill to capacity and stop"
        );
        let missing = all
            .iter()
            .find(|id| ch(&w).quantity(id) == 0)
            .unwrap()
            .clone();
        assert!(
            dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: missing.clone(),
                    quantity: 1,
                    force: false
                }
            )
            .is_err()
        );
        // A fitted bag is a bag, not a stack, adds its cells even when the pack is full, and stops at four.
        dbg(
            &mut w,
            DebugCommand::GiveItem {
                item: "linen_satchel".into(),
                quantity: 1,
                force: false,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).bag_capacity(), 22);
        dbg(
            &mut w,
            DebugCommand::GiveItem {
                item: missing.clone(),
                quantity: 1,
                force: false,
            },
        )
        .unwrap();
        for _ in 0..3 {
            dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: "linen_satchel".into(),
                    quantity: 1,
                    force: false,
                },
            )
            .unwrap();
        }
        assert_eq!(ch(&w).bag_capacity(), 16 + 4 * 6);
        assert!(
            dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: "linen_satchel".into(),
                    quantity: 1,
                    force: false
                }
            )
            .is_err()
        );
        // Force ignores capacity: with every cell used, a stack of a new item still lands.
        let stuffed = ITEMS
            .iter()
            .find(|i| i.kind == "material")
            .unwrap()
            .id
            .clone();
        dbg(
            &mut w,
            DebugCommand::GiveItem {
                item: stuffed.clone(),
                quantity: 5,
                force: true,
            },
        )
        .unwrap();
        assert!(ch(&w).quantity(&stuffed) >= 5);
        // A bag cannot be taken while its cells hold items.
        for id in &all {
            let _ = dbg(
                &mut w,
                DebugCommand::GiveItem {
                    item: id.clone(),
                    quantity: 1,
                    force: false,
                },
            );
        }
        dbg(
            &mut w,
            DebugCommand::TakeItem {
                item: "linen_satchel".into(),
                quantity: 1,
            },
        )
        .ok();
        assert!(ch(&w).bag_used() <= ch(&w).bag_capacity());
        // Worn copies cannot be taken; spare ones can.
        let worn = ch(&w).look.warrior_weapon.clone();
        let worn_id = equipment(Class::Warrior, "weapon", &worn)
            .unwrap()
            .id
            .clone();
        // Gear takes a cell per copy now, so the bags above may be too full to hold a spare: add one by force.
        dbg(
            &mut w,
            DebugCommand::GiveItem {
                item: worn_id.clone(),
                quantity: 1,
                force: true,
            },
        )
        .unwrap();
        let owned = ch(&w).quantity(&worn_id);
        assert!(
            dbg(
                &mut w,
                DebugCommand::TakeItem {
                    item: worn_id.clone(),
                    quantity: owned
                }
            )
            .is_err(),
            "the worn copy stays"
        );
        dbg(
            &mut w,
            DebugCommand::TakeItem {
                item: worn_id.clone(),
                quantity: owned - 1,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).quantity(&worn_id), 1);
        let gel = ch(&w).quantity("slime_gel");
        dbg(
            &mut w,
            DebugCommand::TakeItem {
                item: "slime_gel".into(),
                quantity: gel,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).quantity("slime_gel"), 0);
        assert!(ch(&w).inventory.iter().all(|s| s.quantity > 0));
    }

    #[test]
    fn dropped_items_are_collected_through_the_ordinary_pickup() {
        let (mut w, _rx) = debug_world();
        dbg(
            &mut w,
            DebugCommand::DropItem {
                item: "royal_jelly".into(),
                quantity: 2,
            },
        )
        .unwrap();
        assert_eq!(w.drops.len(), 1);
        for _ in 0..60 {
            w.step();
        }
        assert_eq!(ch(&w).quantity("royal_jelly"), 2);
    }

    #[test]
    fn finishing_a_hand_in_quest_by_shortcut_puts_the_items_in_the_bag_and_takes_them_again() {
        let (mut w, _rx) = debug_world();
        let result = dbg(
            &mut w,
            DebugCommand::Quest {
                id: "city_tribute".into(),
                action: QuestDebug::Finish,
            },
        )
        .unwrap();
        let claimed: Vec<_> = result["claimed"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap())
            .collect();
        assert_eq!(
            claimed,
            ["city_welcome", "city_archive", "city_stone", "city_tribute"]
        );
        let gold: u32 = w.maps[CITY]
            .quests
            .iter()
            .filter(|q| claimed.contains(&q.id.as_str()))
            .map(|q| ch(&w).quest_gold(q.reward_gold))
            .sum();
        assert_eq!(ch(&w).gold, gold);
        assert!(
            ch(&w)
                .inventory
                .iter()
                .all(|s| item(&s.item).unwrap().kind != "material"),
            "every handed-in item was taken: {:?}",
            ch(&w).inventory
        );
    }

    #[test]
    fn finishing_a_quest_walks_its_prerequisites_and_pays_each_reward_once() {
        let (mut w, _rx) = debug_world();
        let chain: Vec<_> = w.maps[0]
            .quests
            .iter()
            .map(|q| (q.id.clone(), q.requires.clone()))
            .collect();
        let (deep, _) = chain.iter().find(|(_, r)| r.is_some()).unwrap().clone();
        let result = dbg(
            &mut w,
            DebugCommand::Quest {
                id: deep.clone(),
                action: QuestDebug::Finish,
            },
        )
        .unwrap();
        let claimed: Vec<_> = result["claimed"]
            .as_array()
            .unwrap()
            .iter()
            .map(|v| v.as_str().unwrap().to_owned())
            .collect();
        assert!(
            claimed.len() >= 2 && claimed.last() == Some(&deep),
            "prerequisites first, then the quest"
        );
        let reward_gold: u32 = w.maps[0]
            .quests
            .iter()
            .filter(|q| claimed.contains(&q.id))
            .map(|q| ch(&w).quest_gold(q.reward_gold))
            .sum();
        assert_eq!(ch(&w).gold, reward_gold);
        for id in &claimed {
            let q = ch(&w).quests.iter().find(|q| &q.id == id).unwrap();
            assert!(q.claimed && q.completions == 1);
        }
        // Finishing a one-time quest twice pays nothing more.
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: deep.clone(),
                action: QuestDebug::Finish,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).gold, reward_gold);
        // A repeatable quest pays again on every finish.
        let repeat = w.maps[0]
            .quests
            .iter()
            .find(|q| q.repeatable)
            .unwrap()
            .id
            .clone();
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: repeat.clone(),
                action: QuestDebug::Finish,
            },
        )
        .unwrap();
        let once = ch(&w)
            .quests
            .iter()
            .find(|q| q.id == repeat)
            .unwrap()
            .completions;
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: repeat.clone(),
                action: QuestDebug::Finish,
            },
        )
        .unwrap();
        assert_eq!(
            ch(&w)
                .quests
                .iter()
                .find(|q| q.id == repeat)
                .unwrap()
                .completions,
            once + 1
        );
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: repeat.clone(),
                action: QuestDebug::Reset,
            },
        )
        .unwrap();
        assert!(ch(&w).quests.iter().all(|q| q.id != repeat));
        assert!(
            dbg(
                &mut w,
                DebugCommand::Quest {
                    id: "nope".into(),
                    action: QuestDebug::Finish
                }
            )
            .is_err()
        );
    }

    #[test]
    fn quest_steps_follow_the_real_rules_one_at_a_time() {
        let (mut w, _rx) = debug_world();
        let (id, needs) = w.maps[0]
            .quests
            .iter()
            .find(|q| q.requires.is_some())
            .map(|q| (q.id.clone(), q.requires.clone().unwrap()))
            .unwrap();
        assert!(
            dbg(
                &mut w,
                DebugCommand::Quest {
                    id: id.clone(),
                    action: QuestDebug::Accept
                }
            )
            .is_err(),
            "accept still needs the prerequisite"
        );
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: needs.clone(),
                action: QuestDebug::Accept,
            },
        )
        .unwrap();
        assert!(
            dbg(
                &mut w,
                DebugCommand::Quest {
                    id: needs.clone(),
                    action: QuestDebug::Claim
                }
            )
            .is_err(),
            "claim needs filled objectives"
        );
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: needs.clone(),
                action: QuestDebug::Complete,
            },
        )
        .unwrap();
        let q = ch(&w).quests.iter().find(|q| q.id == needs).unwrap();
        assert!(!q.claimed);
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: needs.clone(),
                action: QuestDebug::Claim,
            },
        )
        .unwrap();
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: id.clone(),
                action: QuestDebug::Accept,
            },
        )
        .unwrap();
    }

    #[test]
    fn kill_enemy_uses_the_real_kill_path_for_xp_quests_and_loot() {
        let (mut w, _rx) = debug_world();
        let target = w.slimes.iter().find(|s| s.kind == "green").unwrap().id;
        let zone = w.slimes[target].zone;
        let at = w.slimes[target].point();
        dbg(
            &mut w,
            DebugCommand::Teleport {
                zone,
                x: at.x + 3.,
                y: at.y,
            },
        )
        .unwrap();
        let bounty = w.maps[0]
            .quests
            .iter()
            .find(|q| q.objectives.iter().any(|o| o.kind == "kill"))
            .unwrap()
            .id
            .clone();
        dbg(
            &mut w,
            DebugCommand::Quest {
                id: bounty.clone(),
                action: QuestDebug::Accept,
            },
        )
        .ok();
        let (xp, kills) = (ch(&w).xp, ch(&w).kills);
        dbg(&mut w, DebugCommand::KillEnemy { id: target }).unwrap();
        assert!(w.slimes[target].dead);
        assert_eq!(ch(&w).kills, kills + 1);
        assert!(ch(&w).xp > xp);
        assert!(
            w.drops
                .iter()
                .any(|d| d.item.as_deref() == Some("slime_gel")),
            "material drops for the killer"
        );
        assert!(
            dbg(&mut w, DebugCommand::KillEnemy { id: target }).is_err(),
            "already dead"
        );
        assert!(dbg(&mut w, DebugCommand::KillEnemy { id: 99_999 }).is_err());
        let far = w.slimes.iter().find(|s| s.zone == 1).unwrap().id;
        assert!(
            dbg(&mut w, DebugCommand::KillEnemy { id: far }).is_err(),
            "other zones are out of reach"
        );
        dbg(&mut w, DebugCommand::RespawnEnemy { id: target }).unwrap();
        w.step();
        assert!(!w.slimes[target].dead);
        assert!(
            dbg(&mut w, DebugCommand::RespawnEnemy { id: target }).is_err(),
            "alive already"
        );
    }

    #[test]
    fn spawn_enemy_puts_a_fighting_enemy_where_asked_in_the_players_zone() {
        let (mut w, _rx) = debug_world();
        let here = w.players[&1].character.point();
        let spot = Point {
            x: here.x + 4.,
            y: here.y,
        };
        let spawned = dbg(
            &mut w,
            DebugCommand::SpawnEnemy {
                kind: "yellow".into(),
                x: spot.x,
                y: spot.y,
                level: Some(9),
            },
        )
        .unwrap();
        let id = spawned["id"].as_u64().unwrap() as usize;
        let e = &w.slimes[id];
        assert_eq!(
            (e.kind.as_str(), e.level, e.dead, e.zone),
            ("yellow", 9, false, w.players[&1].character.zone)
        );
        assert!(
            e.point().distance(spot) < 1.5,
            "lands on the spot or the nearest free ground"
        );
        assert_eq!(
            e.hp,
            Slime::with_level(
                id,
                &SlimeSpawn {
                    ambush: None,
                    x: 0.,
                    y: 0.,
                    kind: "yellow".into(),
                    zone: 0
                },
                9
            )
            .hp
        );
        assert!((spawned["x"].as_f64().unwrap() - e.x).abs() < 1e-9);
        assert!(
            w.players[&1].character.point().distance(e.point()) >= 1.,
            "never on top of the player"
        );
        // The default level is the kind's own, with no random spread.
        let again = dbg(
            &mut w,
            DebugCommand::SpawnEnemy {
                kind: "yellow".into(),
                x: spot.x,
                y: spot.y + 3.,
                level: None,
            },
        )
        .unwrap();
        assert_eq!(again["level"], Slime::default_level("yellow"));
        // It is an ordinary enemy: the real kill path pays out.
        let (xp, kills) = (ch(&w).xp, ch(&w).kills);
        dbg(
            &mut w,
            DebugCommand::KillEnemy {
                id: again["id"].as_u64().unwrap() as usize,
            },
        )
        .unwrap();
        assert_eq!(ch(&w).kills, kills + 1);
        assert!(ch(&w).xp > xp);
        // A dead slot is reused before a living enemy is moved.
        let dead = w
            .slimes
            .iter()
            .find(|s| s.dead && s.kind == "yellow")
            .unwrap()
            .id;
        let reuse = dbg(
            &mut w,
            DebugCommand::SpawnEnemy {
                kind: "yellow".into(),
                x: spot.x,
                y: spot.y + 3.,
                level: None,
            },
        )
        .unwrap();
        assert_eq!(reuse["id"], dead);
    }

    #[test]
    fn spawn_enemy_refuses_kings_unknown_kinds_bad_levels_and_numbers() {
        let (mut w, _rx) = debug_world();
        let bad = |kind: &str, x: f64, level: Option<u32>| DebugCommand::SpawnEnemy {
            kind: kind.into(),
            x,
            y: 40.,
            level,
        };
        assert!(
            dbg(&mut w, bad("big", 40., None))
                .unwrap_err()
                .contains("summon_king")
        );
        assert!(
            dbg(&mut w, bad("dragon", 40., None))
                .unwrap_err()
                .contains("No enemy of that kind")
        );
        assert!(dbg(&mut w, bad("green", f64::NAN, None)).is_err());
        assert!(dbg(&mut w, bad("green", f64::INFINITY, None)).is_err());
        assert!(dbg(&mut w, bad("green", 40., Some(0))).is_err());
        assert!(dbg(&mut w, bad("green", 40., Some(101))).is_err());
        // Disabled servers refuse it like every other shortcut.
        w.test_commands = false;
        let (tx, mut rx) = mpsc::channel(8);
        w.players.get_mut(&1).unwrap().peer = tx;
        w.debug(1, Some(7), bad("green", 40., None));
        assert_eq!(rx.try_recv().unwrap()["ok"], false);
    }

    #[test]
    fn a_spawned_enemy_never_lands_in_the_city_or_inside_an_obstacle() {
        let (mut w, _rx) = debug_world();
        let city = w.maps[0]
            .city
            .as_ref()
            .expect("the meadow has a city")
            .clone();
        let centre = Point {
            x: (city.x0 + city.x1) / 2.,
            y: (city.y0 + city.y1) / 2.,
        };
        let spawned = dbg(
            &mut w,
            DebugCommand::SpawnEnemy {
                kind: "green".into(),
                x: centre.x,
                y: centre.y,
                level: None,
            },
        )
        .unwrap();
        let at = Point {
            x: spawned["x"].as_f64().unwrap(),
            y: spawned["y"].as_f64().unwrap(),
        };
        assert!(!w.maps[0].in_city(at), "enemies stay out of the sanctuary");
        let (ox, oy) = (w.maps[0].objects[0].x, w.maps[0].objects[0].y);
        let inside = dbg(
            &mut w,
            DebugCommand::SpawnEnemy {
                kind: "green".into(),
                x: ox,
                y: oy,
                level: None,
            },
        )
        .unwrap();
        let mut moved = Point {
            x: inside["x"].as_f64().unwrap(),
            y: inside["y"].as_f64().unwrap(),
        };
        let before = moved;
        w.maps[0].collide(&mut moved, 0.3);
        assert!(moved.distance(before) < 1e-6, "not inside a tree or a wall");
    }

    #[test]
    fn king_can_be_summoned_once_and_never_respawned_by_id() {
        let (mut w, _rx) = debug_world();
        let king = w.slimes.iter().find(|s| s.kind == "big").unwrap().id;
        assert!(dbg(&mut w, DebugCommand::RespawnEnemy { id: king }).is_err());
        dbg(&mut w, DebugCommand::SummonKing).unwrap();
        w.step();
        assert_eq!(
            w.slimes
                .iter()
                .filter(|s| s.kind == "big" && !s.dead)
                .count(),
            1
        );
        assert!(dbg(&mut w, DebugCommand::SummonKing).is_err());
    }

    fn join_gm(
        w: &mut World,
        session: u64,
        account: &crate::store::Account,
        name: &str,
    ) -> Result<(), String> {
        let (tx, rx) = mpsc::channel(256);
        std::mem::forget(rx);
        w.join_as(
            session,
            Identity::Account {
                id: account.id.clone(),
                gm: account.is_gm(),
                character: None,
                look: Some(Look {
                    name: name.into(),
                    class: Class::Mage,
                    gender: Gender::Female,
                    ..Look::default()
                }),
            },
            tx,
        )
        .map(|_| ())
    }

    #[test]
    fn only_the_sso_login_sork_is_a_game_master() {
        let w = world();
        assert!(w.store.sso_account("Sork").unwrap().is_gm());
        assert!(w.store.sso_account("sork").unwrap().is_gm());
        assert!(!w.store.sso_account("Ann").unwrap().is_gm());
        let game = w.store.create_account("Sork", "x").unwrap().unwrap();
        assert!(
            !game.is_gm(),
            "a game account may pick any free name but gets nothing"
        );
    }

    #[test]
    fn gm_strike_uses_worn_weapon_and_normal_kill_path() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let _normal = join(&mut w, 2, Class::Warrior);
        let strong = w
            .slimes
            .iter()
            .enumerate()
            // The Chained Forge wardens carry health phases that cap a single blow (world/boss_mechanics.rs).
            .filter(|(_, s)| !s.dead && !s.kind.starts_with("cf_") && !w.maps[s.zone].gm_only)
            .max_by(|a, b| a.1.hp.total_cmp(&b.1.hp))
            .unwrap()
            .0;
        let zone = w.slimes[strong].zone;
        w.players.get_mut(&1).unwrap().character.zone = zone;
        w.players.get_mut(&2).unwrap().character.zone = zone;
        let hp = w.slimes[strong].hp;
        assert!(hp > 1_000_000.);
        assert_eq!(
            w.hit_slime(strong, 2, 0., false),
            0.,
            "ordinary misses remain misses"
        );
        assert!(!w.slimes[strong].dead);
        let before = w.players[&1].character.xp;
        assert_eq!(w.hit_slime(strong, 1, 0., false), hp);
        assert!(w.slimes[strong].dead);
        assert!(
            w.players[&1].character.xp > before,
            "the normal reward path pays XP"
        );

        let second = w
            .slimes
            .iter()
            .position(|s| !s.dead && s.zone == zone)
            .unwrap();
        w.players.get_mut(&1).unwrap().character.look.warrior_weapon = "none".into();
        assert_eq!(w.hit_slime(second, 1, 1., false), 1.);
        assert!(
            !w.slimes[second].dead,
            "removing the weapon removes the strike"
        );
    }

    #[test]
    fn gm_strike_reaches_the_toughest_living_enemy_in_every_populated_zone() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let strongest: Vec<usize> = (0..w.maps.len())
            .filter(|&zone| !w.maps[zone].gm_only) // training dummies never die
            .filter_map(|zone| {
                w.slimes
                    .iter()
                    .enumerate()
                    // The Chained Forge wardens carry health phases that cap a single blow.
                    .filter(|(_, s)| s.zone == zone && !s.dead && !s.kind.starts_with("cf_"))
                    .max_by(|a, b| a.1.hp.total_cmp(&b.1.hp))
                    .map(|(id, _)| id)
            })
            .collect();
        assert!(
            strongest.len() >= 15,
            "include outdoor zones and dungeon copies"
        );
        assert!(w.players[&1].character.stats().1.is_finite());
        for id in strongest {
            let (zone, hp) = (w.slimes[id].zone, w.slimes[id].hp);
            assert!(hp.is_finite() && hp > 0.);
            w.players.get_mut(&1).unwrap().character.zone = zone;
            let dealt = w.hit_slime(id, 1, 0., false);
            assert_eq!(dealt, hp, "zone {zone}, {}", w.slimes[id].kind);
            assert!(w.slimes[id].dead, "zone {zone}");
        }
    }

    #[test]
    fn the_game_master_takes_one_damage_from_the_hardest_hit_in_the_data() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let defense = w.players[&1].character.stats().1;
        assert!(defense >= 500_000., "{defense}");
        let (worst, kind, level, zone) = w
            .slimes
            .iter()
            .map(|s| (s.damage, s.kind.clone(), s.level, s.zone))
            .max_by(|a, b| a.0.total_cmp(&b.0))
            .unwrap();
        assert!(worst.is_finite() && worst > 40_000., "{worst}");
        assert!(
            worst < defense,
            "{kind} L{level} hits for {worst} against {defense}"
        );
        // Through the real damage path: shown to the zone, off cooldown, no dodge.
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = zone;
            p.visible_zone = zone;
            p.hidden = false;
            p.last_hurt = -10.;
            p.character.x = 1.;
            p.character.y = 1.;
        }
        while w.maps[zone].in_city(w.players[&1].character.point()) {
            w.players.get_mut(&1).unwrap().character.x += 1.;
        }
        let hp = w.players[&1].character.hp;
        let mut taken = 0.;
        for _ in 0..40 {
            w.players.get_mut(&1).unwrap().last_hurt = -10.;
            w.hurt_player_by(1, worst, Point::default(), &kind, level);
            taken = hp - w.players[&1].character.hp;
            if taken > 0. {
                break;
            }
        }
        assert_eq!(taken, 1., "the hardest hit floors at 1 damage");
        // A huge value does not wrap, overflow or poison the character.
        w.players.get_mut(&1).unwrap().last_hurt = -10.;
        w.hurt_player_by(1, f64::MAX, Point::default(), &kind, level);
        assert!(w.players[&1].character.hp.is_finite());
    }

    #[test]
    fn the_game_master_gets_normal_damage_against_players_in_duels_and_world_pvp() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let _rx = join(&mut w, 2, Class::Warrior);
        let (gm_id, guest) = (
            w.players[&1].character.id.clone(),
            w.players[&2].character.id.clone(),
        );
        let (zone, spot) = (0, Point { x: 20., y: 20. });
        for session in [1u64, 2] {
            let p = w.players.get_mut(&session).unwrap();
            p.character.zone = zone;
            p.character.x = spot.x + session as f64 * 0.5;
            p.character.y = spot.y;
            p.visible_zone = zone;
            p.hidden = false;
        }
        assert!(
            !w.maps[zone].in_city(spot),
            "the probe must stand outside the city"
        );
        // The guest has far more health than any hit, so a one-shot rule would show as a lost-everything hit.
        let huge = 1.0e12;
        let mut lost = Vec::new();
        for mode in ["flag", "duel"] {
            {
                let p = w.players.get_mut(&2).unwrap();
                p.character.hp = huge;
                p.pvp_flag = mode == "flag";
                w.players.get_mut(&1).unwrap().pvp_flag = mode == "flag";
            }
            if mode == "duel" {
                w.pvp_command(1, PvpCommand::DuelRequest { id: guest.clone() });
                w.pvp_command(2, PvpCommand::DuelAccept { id: gm_id.clone() });
            }
            for _ in 0..60 {
                w.players.get_mut(&1).unwrap().cooldown = 0.;
                w.pvp_command(1, PvpCommand::Attack { id: guest.clone() });
                if w.players[&2].character.hp < huge {
                    break;
                }
            }
            lost.push(huge - w.players[&2].character.hp);
        }
        for (mode, taken) in ["flag", "duel"].iter().zip(&lost) {
            assert!(*taken > 0., "{mode}: the hit landed");
            assert!(
                *taken < 5_000.,
                "{mode}: the GM's PvP hit is the normal formula, not the target's health: {taken}"
            );
        }
        assert!(w.players[&2].character.hp > 0.9e12);
    }

    #[test]
    fn only_the_game_masters_own_golden_weapon_strikes_so_mercenaries_and_players_hit_normally() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let strong = w
            .slimes
            .iter()
            .enumerate()
            .filter(|(_, s)| !s.dead && !w.maps[s.zone].gm_only)
            .max_by(|a, b| a.1.hp.total_cmp(&b.1.hp))
            .unwrap()
            .0;
        let zone = w.slimes[strong].zone;
        let hp = w.slimes[strong].hp;
        {
            // An ordinary character that somehow holds and wears the golden sword.
            let c = &mut w.players.get_mut(&1).unwrap().character;
            c.zone = zone;
            c.add_item("warrior_weapon_gm", 1);
            c.look.warrior_weapon = "gm".into();
            assert!(!c.gm);
        }
        assert_eq!(
            w.hit_slime(strong, 1, 1., false),
            1.,
            "no strike without the gm flag"
        );
        assert_eq!(w.slimes[strong].hp, hp - 1.);
        // A hired fighter is built with the flag off, so it can never strike.
        assert!(!Character::mercenary(Class::Warrior, 60, "Hired").gm);
        // A client cannot raise the flag: it comes only from the account when the character is created.
        assert!(!w.players[&1].character.gm);
    }

    #[test]
    fn gm_visibility_is_per_viewer_transient_and_server_authorized() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let gm = w.players[&1].character.id.clone();
        let mut normal = join(&mut w, 2, Class::Warrior);
        let guest = w.players[&2].character.id.clone();
        let raw = w.snapshot_for(0);
        let mut normal_view = raw.clone();
        crate::visibility::filter_view(&mut normal_view, &guest);
        assert!(
            normal_view["players"]
                .as_array()
                .unwrap()
                .iter()
                .all(|p| p["id"] != gm)
        );
        assert_eq!(normal_view["online"], 1);
        assert!(!normal_view.to_string().contains(&gm));
        let mut gm_view = raw;
        crate::visibility::filter_view(&mut gm_view, &gm);
        assert!(
            gm_view["players"]
                .as_array()
                .unwrap()
                .iter()
                .any(|p| p["id"] == gm && p["hidden"] == true)
        );
        assert_eq!(gm_view["online"], 2);
        assert!(!gm_view.to_string().contains("\"session\""));

        w.message(
            2,
            ClientMessage::Debug {
                reference: Some(11),
                command: DebugCommand::Visibility { mode: "on".into() },
            },
        );
        assert!(
            drain(&mut normal)
                .iter()
                .any(|v| v["ref"] == 11 && v["ok"] == false)
        );
        assert!(w.players[&1].is_hidden());
        assert_eq!(w.set_visibility(1, "on").unwrap()["hidden"], false);
        let mut shown = w.snapshot_for(0);
        crate::visibility::filter_view(&mut shown, &guest);
        assert!(
            shown["players"]
                .as_array()
                .unwrap()
                .iter()
                .any(|p| p["id"] == gm)
        );
        assert_eq!(w.set_visibility(1, "off").unwrap()["hidden"], true);
        assert!(!w.players[&1].pvp_flag);

        // An enemy beside only the GM does not acquire a target.
        let enemy = w
            .slimes
            .iter()
            .position(|s| s.zone == 0 && !s.dead)
            .unwrap();
        let at = w.slimes[enemy].point();
        w.players.get_mut(&1).unwrap().character.x = at.x + 1.;
        w.players.get_mut(&1).unwrap().character.y = at.y + 1.;
        w.players.get_mut(&2).unwrap().character.zone = 1;
        w.slimes[enemy].target = None;
        w.update_slime(enemy);
        assert_ne!(w.slimes[enemy].target, Some(1));

        w.players.get_mut(&1).unwrap().character.zone = 1;
        assert!(
            w.players[&1].is_hidden(),
            "a zone change hides before a broadcast"
        );
        w.hide_gms_after_zone_change();
        assert!(w.players[&1].hidden);
        w.leave(1);
        let (peer, _rx) = mpsc::channel(256);
        let welcome = w
            .join_as(
                3,
                Identity::Account {
                    id: sork.id,
                    gm: true,
                    character: Some(gm.clone()),
                    look: None,
                },
                peer,
            )
            .unwrap();
        assert_eq!(
            welcome["snapshot"]["players"]
                .as_array()
                .unwrap()
                .iter()
                .find(|p| p["id"] == gm)
                .unwrap()["hidden"],
            true
        );
    }

    #[test]
    fn pickup_event_reports_the_awarded_copys_effective_rarity() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let p = &w.players[&1].character;
        let (owner, zone, at) = (p.id.clone(), p.zone, p.point());
        let base = item("warrior_weapon_royal").unwrap();
        let gear = GearInstance {
            id: 0,
            item: base.id.clone(),
            rarity: "epic".into(),
            attack: base.attack,
            defense: base.defense,
            bonus_stats: base.bonus_stats.clone(),
            rolled_stats: Default::default(),
            rank: 0,
            trade_until: 0,
            trade_with: vec![],
            wear: 0,
            enchant: None,
        };
        w.loot_drop_with_gear(&owner, zone, at, &base.id, Some(gear));
        w.drops.last_mut().unwrap().t = 1.;
        w.update_drops();
        let packet = drain(&mut rx)
            .into_iter()
            .find(|v| v["kind"] == "itemPickup")
            .unwrap();
        assert_eq!(packet["actor"], owner);
        assert_eq!(packet["rarity"], "epic");
        assert_eq!(packet["item"], base.id);
    }

    #[test]
    fn the_gm_character_is_an_extra_slot_built_by_the_server() {
        let mut w = world();
        let sork = w.store.sso_account("Sork").unwrap();
        // Five ordinary characters fill the ordinary slots; the sixth is the administrator.
        for n in 0..MAX_ACCOUNT_CHARACTERS {
            join_gm(&mut w, 1, &sork, &format!("Hero{n}")).unwrap();
            w.leave(1);
        }
        assert!(
            join_gm(&mut w, 1, &sork, "Hero9").is_err(),
            "the ordinary cap still holds"
        );
        // Whatever class and body the client asks for, the server builds the golden male Warrior.
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let c = &w.players[&1].character;
        assert!(c.gm);
        assert_eq!(c.look.name, "[GM]Sork");
        assert_eq!(
            (c.look.class, c.look.gender),
            (Class::Warrior, Gender::Male)
        );
        assert_eq!(
            (
                c.look.warrior_armor.as_str(),
                c.look.warrior_weapon.as_str(),
                c.look.head.as_str()
            ),
            ("gm", "gm", "gm")
        );
        for id in GM_GEAR {
            assert_eq!(c.quantity(id), 1, "{id}");
        }
        assert!(c.bag_used() <= c.bag_capacity());
        assert_eq!(w.store.account_characters(&sork.id).unwrap().len(), 6);
        assert_eq!(w.store.account_character_count(&sork.id).unwrap(), 5);
        w.leave(1);
        assert!(
            join_gm(&mut w, 1, &sork, GM_NAME).is_err(),
            "only one administrator character"
        );
        // The stored character comes back as the administrator.
        let entry = w.store.account_characters(&sork.id).unwrap().pop().unwrap();
        assert!(entry.gm);
    }

    #[test]
    fn nobody_else_can_take_a_gm_name_or_the_golden_gear() {
        let mut w = world();
        let ann = w.store.sso_account("Ann").unwrap();
        let game = w.store.create_account("Sork", "x").unwrap().unwrap();
        for who in [&ann, &game] {
            assert!(join_gm(&mut w, 1, who, GM_NAME).is_err());
            assert!(join_gm(&mut w, 1, who, "[gm]Ann").is_err());
            assert!(join_gm(&mut w, 1, who, "Ann [GM]").is_err());
        }
        let sork = w.store.sso_account("Sork").unwrap();
        assert!(
            join_gm(&mut w, 1, &sork, "[GM]Other").is_err(),
            "even Sork gets only [GM]Sork"
        );
        let (tx, _rx) = mpsc::channel(8);
        let look = Look {
            name: "[GM]Guest".into(),
            ..Look::default()
        };
        assert!(w.join(2, None, Some(look), tx).is_err(), "guests too");
        // A look that asks for the gear in its draft is reset to the starters.
        let (tx, _rx) = mpsc::channel(8);
        let look = Look {
            warrior_armor: "gm".into(),
            warrior_weapon: "gm".into(),
            ..Look::default()
        };
        w.join(3, None, Some(look), tx).unwrap();
        let c = &w.players[&3].character;
        assert!(!c.gm);
        assert_eq!(
            (
                c.look.warrior_armor.as_str(),
                c.look.warrior_weapon.as_str()
            ),
            ("crimson", "sword")
        );
        let mut c = c.clone();
        assert!(
            c.equip_owned("gm", "gm").is_err(),
            "not owned, so not wearable"
        );
        c.add_item("warrior_weapon_gm", 1);
        assert!(c.sell_item("warrior_weapon_gm", 1).is_err());
    }

    #[test]
    fn a_game_master_runs_the_debug_commands_on_a_public_server_and_nobody_else_does() {
        let mut w = world();
        assert!(!w.test_commands);
        let sork = w.store.sso_account("Sork").unwrap();
        join_gm(&mut w, 1, &sork, GM_NAME).unwrap();
        let _ = join(&mut w, 2, Class::Warrior);
        let (tx, mut gm_rx) = mpsc::channel(64);
        w.players.get_mut(&1).unwrap().peer = tx;
        let run = |w: &mut World, session: u64, text: &str| {
            w.message(
                session,
                serde_json::from_str(&format!(r#"{{"type":"debug","ref":1,"command":{text}}}"#))
                    .unwrap(),
            );
        };
        run(&mut w, 1, r#"{"op":"set_level","level":30}"#);
        assert_eq!(w.players[&1].character.level, 30);
        assert_eq!(packets(&mut gm_rx, "debug").pop().unwrap()["ok"], true);
        run(
            &mut w,
            1,
            r#"{"op":"give_item","item":"slime_gel","quantity":3}"#,
        );
        assert_eq!(w.players[&1].character.quantity("slime_gel"), 3);
        run(&mut w, 1, r#"{"op":"teleport","zone":1,"x":40.0,"y":40.0}"#);
        assert_eq!(w.players[&1].character.zone, 1);
        // Another player is refused every one of them.
        run(&mut w, 2, r#"{"op":"set_level","level":30}"#);
        assert_eq!(w.players[&2].character.level, 1);
        // God mode is personal: the world flag stays off and the other player still takes damage.
        run(&mut w, 1, r#"{"op":"set_god_mode","enabled":true}"#);
        assert!(w.players[&1].god && !w.god_mode && !w.players[&2].god);
        assert_eq!(w.players[&1].snapshot()["god"], true);
        assert_eq!(w.players[&1].snapshot()["gm"], true);
        let before = w.players[&1].character.hp;
        w.hurt_player(1, 50., Point::default());
        assert_eq!(w.players[&1].character.hp, before);
        run(&mut w, 2, r#"{"op":"set_god_mode","enabled":true}"#);
        assert!(!w.god_mode && !w.players[&2].god, "refused for a non-GM");
        // Goto finds a player by name, in any zone.
        let name = w.players[&2].character.look.name.clone();
        let zone = w.players[&2].character.zone;
        run(
            &mut w,
            1,
            &format!(r#"{{"op":"goto","name":"{}"}}"#, name.to_uppercase()),
        );
        assert_eq!(w.players[&1].character.zone, zone);
        run(&mut w, 1, r#"{"op":"goto","name":"nobody"}"#);
        assert_eq!(packets(&mut gm_rx, "debug").pop().unwrap()["ok"], false);
        // A target inside a private dungeon copy: the GM lands in that copy's zone id, not the template's.
        let copy = w.maps.len() - 1;
        w.players.get_mut(&2).unwrap().character.zone = copy;
        run(
            &mut w,
            1,
            &format!(r#"{{"op":"goto","name":"{}"}}"#, name.to_lowercase()),
        );
        assert_eq!(w.players[&1].character.zone, copy);
    }

    #[test]
    fn die_hp_cooldowns_stats_and_god_mode_shortcuts() {
        let (mut w, _rx) = debug_world();
        dbg(&mut w, DebugCommand::SetLevel { level: 20 }).unwrap();
        w.players
            .get_mut(&1)
            .unwrap()
            .skill_cd
            .insert("whirlwind".into(), 9.);
        w.players.get_mut(&1).unwrap().cooldown = 5.;
        dbg(&mut w, DebugCommand::ResetCooldowns).unwrap();
        assert!(w.players[&1].skill_cd.is_empty() && w.players[&1].cooldown == 0.);
        dbg(&mut w, DebugCommand::Die).unwrap();
        assert!(ch(&w).hp <= 0.);
        assert!(dbg(&mut w, DebugCommand::Die).is_err());
        assert!(dbg(&mut w, DebugCommand::SetHp { hp: 0. }).is_err());
        dbg(&mut w, DebugCommand::SetHp { hp: 1e9 }).unwrap();
        assert_eq!(ch(&w).hp, ch(&w).max_hp(), "revives and clamps to max");
        dbg(&mut w, DebugCommand::SetGold { gold: 777 }).unwrap();
        assert_eq!(ch(&w).gold, 777);
        // Dying at level 20 with an empty bar cost a level.
        dbg(&mut w, DebugCommand::SetLevel { level: 20 }).unwrap();
        w.players.get_mut(&1).unwrap().character.attributes.strength = 4;
        dbg(&mut w, DebugCommand::ResetStats).unwrap();
        assert_eq!(ch(&w).stat_points(), 57);
        assert!(!w.god_mode);
        dbg(&mut w, DebugCommand::SetGodMode { enabled: true }).unwrap();
        assert!(w.god_mode);
    }

    // ----- durability (docs/durability.md) -----
    fn wear_necklace(w: &mut World, wear: u8) {
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.add_item("necklace_upgrade", 1);
        c.equipment
            .insert("necklace".into(), "necklace_upgrade".into());
        c.materialize_gear_instances();
        c.gear_instances
            .iter_mut()
            .find(|g| g.item == "necklace_upgrade")
            .unwrap()
            .wear = wear;
    }
    fn necklace_wear(w: &World) -> u8 {
        ch(w)
            .gear_instances
            .iter()
            .find(|g| g.item == "necklace_upgrade")
            .unwrap()
            .wear
    }

    #[test]
    fn racial_gnome_repair_quote_matches_single_and_bulk_costs() {
        let (mut w, mut rx) = debug_world();
        wear_necklace(&mut w, 40);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.look.race = Race::Gnome;
        c.gold = 50;
        stand_at(&mut w, 1, "smith");
        drain(&mut rx);
        w.interact(1, "smith", None);
        let quote = packets(&mut rx, "dialogue").pop().unwrap();
        assert_eq!(quote["repairQuote"][0][1], 22);
        let id = quote["repairQuote"][0][0].as_u64().unwrap();
        w.interact(1, "smith", Some(&format!("repair:{id}")));
        assert_eq!((necklace_wear(&w), ch(&w).gold), (0, 28));
        wear_necklace(&mut w, 40);
        w.interact(1, "smith", Some("repair_all"));
        assert_eq!((necklace_wear(&w), ch(&w).gold), (0, 6));
    }
    fn notices(rx: &mut mpsc::Receiver<Value>) -> Vec<String> {
        packets(rx, "notice")
            .iter()
            .filter_map(|v| v["text"].as_str().map(str::to_owned))
            .collect()
    }

    #[test]
    fn dying_wears_the_worn_gear_and_costs_no_xp_or_level() {
        let (mut w, mut rx) = debug_world();
        dbg(&mut w, DebugCommand::SetLevel { level: 20 }).unwrap();
        w.players.get_mut(&1).unwrap().character.xp = 10;
        wear_necklace(&mut w, 0);
        drain(&mut rx);
        dbg(&mut w, DebugCommand::Die).unwrap();
        assert_eq!((ch(&w).level, ch(&w).xp), (20, 10), "a death takes no XP");
        assert_eq!(necklace_wear(&w), 10);
        let text = notices(&mut rx).join("|");
        assert!(text.contains("lost durability"), "{text}");
        assert!(!text.contains("XP"), "{text}");
        // An empty bar at level 1 loses nothing either.
        dbg(&mut w, DebugCommand::SetHp { hp: 1e9 }).unwrap();
        dbg(&mut w, DebugCommand::SetLevel { level: 1 }).unwrap();
        w.players.get_mut(&1).unwrap().character.xp = 0;
        dbg(&mut w, DebugCommand::Die).unwrap();
        assert_eq!((ch(&w).level, ch(&w).xp), (1, 0));
        assert_eq!(necklace_wear(&w), 20);
    }

    #[test]
    fn the_tenth_death_names_the_broken_pieces_and_they_stay_worn() {
        let (mut w, mut rx) = debug_world();
        wear_necklace(&mut w, 90);
        drain(&mut rx);
        dbg(&mut w, DebugCommand::Die).unwrap();
        assert_eq!(necklace_wear(&w), 100);
        let text = notices(&mut rx).join("|");
        assert!(text.contains("Broken pieces: 1"), "{text}");
        assert_eq!(
            ch(&w).equipment.get("necklace").map(String::as_str),
            Some("necklace_upgrade")
        );
    }

    #[test]
    fn mercenaries_and_adventurers_have_no_durability() {
        let (mut w, _rx) = debug_world();
        wear_necklace(&mut w, 0);
        w.players.get_mut(&1).unwrap().merc = Some("owner".into());
        dbg(&mut w, DebugCommand::Die).unwrap();
        assert_eq!(necklace_wear(&w), 0);
    }

    #[test]
    fn a_hub_smith_repairs_for_gold_but_not_in_combat_and_others_do_not() {
        let (mut w, mut rx) = debug_world();
        wear_necklace(&mut w, 40);
        let c = &mut w.players.get_mut(&1).unwrap().character;
        c.gold = 100;
        stand_at(&mut w, 1, "smith");
        w.players.get_mut(&1).unwrap().combat_left = 5.;
        drain(&mut rx);
        w.interact(1, "smith", Some("repair_all"));
        assert_eq!((necklace_wear(&w), ch(&w).gold), (40, 100));
        let packet = packets(&mut rx, "dialogue").pop().unwrap();
        assert_eq!(packet["notice"], "Leave combat before repairing gear.");
        assert_eq!(packet["repairQuote"][0][1], 24, "{packet}");

        w.players.get_mut(&1).unwrap().combat_left = 0.;
        w.time += 1.;
        w.interact(1, "smith", Some("repair_all"));
        assert_eq!((necklace_wear(&w), ch(&w).gold), (0, 76));
        let packet = packets(&mut rx, "dialogue").pop().unwrap();
        assert_eq!(packet["notice"], "Repaired one piece for 24 copper.");

        // A townsperson without the offer refuses.
        wear_necklace(&mut w, 40);
        stand_at(&mut w, 1, "healer");
        w.time += 1.;
        w.interact(1, "healer", Some("repair_all"));
        assert_eq!(necklace_wear(&w), 40);
        let packet = packets(&mut rx, "dialogue").pop().unwrap();
        assert_eq!(packet["notice"], "This townsperson does not repair gear.");
    }

    #[test]
    fn every_hub_smith_offers_repair() {
        let w = world();
        for (zone, npc) in [
            (0, "smith"),
            (4, "city_smith"),
            (9, "nacre_smith"),
            (17, "asterion_smith"),
        ] {
            let found = w.maps[zone].npcs.iter().find(|n| n.id == npc).unwrap();
            assert!(found.offers.iter().any(|o| o.id == "repair"), "{npc}");
        }
    }

    #[test]
    fn dungeon_repair_smiths_are_reachable_at_every_entrance_and_copy() {
        let w = world();
        assert!(!w.instances.is_empty());
        for instance in w.instances.iter().filter(|i| !w.is_arena_zone(i.zone)) {
            let map = &w.maps[instance.zone];
            let id = format!("dungeon_repair_{}", instance.template);
            let npc = map
                .npcs
                .iter()
                .find(|n| n.id == id)
                .unwrap_or_else(|| panic!("{}: no entrance smith", map.name));
            let point = npc.position_at(0.);
            assert!(
                map.spawn.distance(point) <= 6.1,
                "{}: far from entrance",
                map.name
            );
            assert!(
                map.line_clear(map.spawn, point, PLAYER_RADIUS),
                "{}: blocked entrance smith",
                map.name
            );
            assert!(npc.offers.iter().any(|o| o.id == "repair"));
            assert!(
                map.portals
                    .iter()
                    .all(|p| point.distance(Point { x: p.x, y: p.y }) > p.r + 1.7)
            );
        }
    }

    #[test]
    fn dungeon_repair_quotes_and_charges_four_times_town_price() {
        for zone in [5, 46] {
            let (mut w, mut rx) = debug_world();
            wear_necklace(&mut w, 40);
            let id = format!("dungeon_repair_{zone}");
            let npc = w.maps[zone]
                .npcs
                .iter()
                .find(|n| n.id == id)
                .unwrap()
                .clone();
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = zone;
            p.character.x = npc.x;
            p.character.y = npc.y;
            p.character.gold = 95;
            p.combat_left = 0.;
            drain(&mut rx);
            w.interact(1, &id, None);
            let packet = packets(&mut rx, "dialogue").pop().unwrap();
            assert_eq!(packet["repairMultiplier"], 4);
            assert_eq!(packet["repairQuote"][0][1], 96);
            w.interact(1, &id, Some("repair_all"));
            assert_eq!((necklace_wear(&w), ch(&w).gold), (40, 95));
            let packet = packets(&mut rx, "dialogue").pop().unwrap();
            assert_eq!(packet["notice"], "You cannot afford that repair.");
            w.players.get_mut(&1).unwrap().character.gold = 200;
            let copy = w.players[&1]
                .character
                .gear_instances
                .iter()
                .find(|g| g.wear > 0)
                .unwrap()
                .id;
            w.interact(1, &id, Some(&format!("repair:{copy}")));
            assert_eq!((necklace_wear(&w), ch(&w).gold), (0, 104));
            wear_necklace(&mut w, 40);
            w.interact(1, &id, Some("repair_all"));
            assert_eq!((necklace_wear(&w), ch(&w).gold), (0, 8));
        }
    }

    // ----- food and potions -----
    fn drain(rx: &mut mpsc::Receiver<Value>) -> Vec<Value> {
        std::iter::from_fn(|| rx.try_recv().ok()).collect()
    }
    fn hurt_to(w: &mut World, hp: f64) {
        let p = w.players.get_mut(&1).unwrap();
        p.character.hp = hp;
        // A recent hit keeps natural regeneration out of the arithmetic.
        p.last_hurt = 1.0e9;
    }
    fn hp(w: &World) -> f64 {
        w.players[&1].character.hp
    }
    fn have(w: &World, id: &str) -> u32 {
        w.players[&1].character.quantity(id)
    }
    fn seconds(w: &mut World, s: f64) {
        for _ in 0..(s / TICK).round() as usize {
            w.step();
        }
    }
    fn gold(w: &World) -> u32 {
        w.players[&1].character.gold
    }
    fn stock(w: &mut World, id: &str, n: u32) {
        w.players.get_mut(&1).unwrap().character.add_item(id, n);
    }

    #[test]
    fn baker_and_apothecary_sell_food_and_potions_for_gold_in_range_with_room() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        w.players.get_mut(&1).unwrap().character.gold = 100;
        w.time += 1.;
        w.interact(1, "baker", Some("buy_traveler_stew"));
        assert_eq!(have(&w, "traveler_stew"), 0, "too far away to buy");
        quest_interact(&mut w, "baker", Some("buy_traveler_stew"));
        quest_interact(&mut w, "baker", Some("buy_traveler_stew"));
        let (stew, potion) = (
            item("traveler_stew").unwrap().price,
            item("health_potion").unwrap().price,
        );
        assert_eq!((have(&w, "traveler_stew"), gold(&w)), (2, 100 - 2 * stew));
        quest_interact(&mut w, "baker", Some("buy_health_potion"));
        assert_eq!(
            have(&w, "health_potion"),
            0,
            "the baker does not sell potions"
        );
        quest_interact(&mut w, "apothecary", Some("buy_health_potion"));
        assert_eq!(
            (have(&w, "health_potion"), gold(&w)),
            (1, 100 - 2 * stew - potion)
        );
        w.players.get_mut(&1).unwrap().character.gold = potion - 1;
        quest_interact(&mut w, "apothecary", Some("buy_health_potion"));
        assert_eq!(
            (have(&w, "health_potion"), gold(&w)),
            (1, potion - 1),
            "one gold short is not enough"
        );
        for id in ["traveler_stew", "health_potion"] {
            let it = item(id).unwrap();
            assert!(
                it.sell > 0 && it.sell < it.price,
                "{id} sells for less than it costs"
            );
        }
        // A full pack refuses a new kind of item but still takes more of one it already holds.
        w.players.get_mut(&1).unwrap().character.gold = 100;
        w.players
            .get_mut(&1)
            .unwrap()
            .character
            .inventory
            .retain(|s| s.item != "health_potion");
        let c = &mut w.players.get_mut(&1).unwrap().character;
        for i in ITEMS.iter().filter(|i| i.kind == "material") {
            if c.bag_used() >= c.bag_capacity() {
                break;
            }
            c.add_item(&i.id, 1);
        }
        for i in ITEMS
            .iter()
            .filter(|i| i.rarity != "common" && i.kind != "material")
        {
            if c.bag_used() >= c.bag_capacity() {
                break;
            }
            c.add_item(&i.id, 1);
        }
        assert_eq!(c.bag_used(), c.bag_capacity(), "fixture fills the pack");
        quest_interact(&mut w, "apothecary", Some("buy_health_potion"));
        assert_eq!(have(&w, "health_potion"), 0, "no room for a new stack");
        assert_eq!(gold(&w), 100, "nothing is charged without room");
        quest_interact(&mut w, "baker", Some("buy_traveler_stew"));
        assert_eq!(
            (have(&w, "traveler_stew"), gold(&w)),
            (3, 100 - stew),
            "an existing stack still grows"
        );
    }

    #[test]
    fn a_potion_heals_at_once_shares_one_sixty_second_cooldown_and_is_never_wasted() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        let max = w.players[&1].character.max_hp();
        stock(&mut w, "health_potion", 3);
        hurt_to(&mut w, max);
        w.use_item(1, "health_potion");
        assert_eq!(have(&w, "health_potion"), 3, "full health keeps the potion");
        assert!(drain(&mut rx).iter().any(|m| m["type"] == "error"));
        hurt_to(&mut w, 1.);
        w.use_item(1, "health_potion");
        assert_eq!(
            (hp(&w), have(&w, "health_potion")),
            (61., 2),
            "60 HP, immediately"
        );
        let seen = drain(&mut rx);
        let drunk = seen.iter().find(|m| m["kind"] == "consume").unwrap();
        assert_eq!(
            (drunk["item"].as_str(), drunk["value"].as_f64()),
            (Some("health_potion"), Some(60.))
        );
        assert!(
            (w.snapshot_for(0)["players"][0]["potionCd"]
                .as_f64()
                .unwrap()
                - 60.)
                .abs()
                < 1e-9
        );
        // The cooldown refuses a second potion without spending it.
        hurt_to(&mut w, 1.);
        seconds(&mut w, 30.);
        w.use_item(1, "health_potion");
        assert_eq!((hp(&w), have(&w, "health_potion")), (1., 2));
        let text = drain(&mut rx)
            .iter()
            .find(|m| m["type"] == "error")
            .unwrap()["text"]
            .to_string();
        assert!(text.contains("30 s"), "{text}");
        seconds(&mut w, 29.9);
        w.use_item(1, "health_potion");
        assert_eq!(have(&w, "health_potion"), 2, "still cooling down at 59.9 s");
        seconds(&mut w, 0.2);
        w.use_item(1, "health_potion");
        assert_eq!(
            (hp(&w), have(&w, "health_potion")),
            (61., 1),
            "ready after 60 s"
        );
        // Healing stops at the maximum.
        hurt_to(&mut w, max - 10.);
        seconds(&mut w, 60.2);
        w.use_item(1, "health_potion");
        assert_eq!((hp(&w), have(&w, "health_potion")), (max, 0));
        assert_eq!(
            drain(&mut rx)
                .iter()
                .rfind(|m| m["kind"] == "consume")
                .unwrap()["value"],
            10.
        );
    }

    #[test]
    fn mana_items_restore_each_classes_resource_without_wasting_full_stacks() {
        for class in [
            Class::Warrior,
            Class::Mage,
            Class::Assassin,
            Class::Priest,
            Class::Hunter,
        ] {
            let mut w = world();
            let mut rx = join(&mut w, 1, class);
            stock(&mut w, "mana_potion_l20", 2);
            stock(&mut w, "traveler_stew", 1);
            {
                let c = &mut w.players.get_mut(&1).unwrap().character;
                c.level = 20;
                c.hp = c.max_hp();
                c.resource = Some(0.);
            }
            w.use_item(1, "mana_potion_l20");
            let c = &w.players[&1].character;
            let expected = consumables::resource_amount(item("mana_potion_l20").unwrap(), c)
                .min(c.max_resource());
            assert!((c.resource() - expected).abs() < 0.01, "{class:?}");
            assert_eq!(c.quantity("mana_potion_l20"), 1);
            let event = drain(&mut rx)
                .into_iter()
                .find(|m| m["kind"] == "consume")
                .unwrap();
            assert_eq!(event["resourceType"], class.resource_type());
            // Existing food stacks restore the same resource over time, even when health is full.
            w.players.get_mut(&1).unwrap().character.resource = Some(0.);
            w.use_item(1, "traveler_stew");
            assert_eq!(w.players[&1].character.quantity("traveler_stew"), 0);
            for _ in 0..20 {
                w.update_food(1);
            }
            assert!(w.players[&1].character.resource() > 0., "{class:?} meal");
            let max_resource = w.players[&1].character.max_resource();
            w.players.get_mut(&1).unwrap().character.resource = Some(max_resource);
            w.players.get_mut(&1).unwrap().potion_cd = 0.;
            w.use_item(1, "mana_potion_l20");
            assert_eq!(
                w.players[&1].character.quantity("mana_potion_l20"),
                1,
                "{class:?} full resource"
            );
            assert!(drain(&mut rx).iter().any(|m| m["type"] == "error"
                && m["text"].as_str().unwrap_or("").contains("already full")));
        }
    }

    #[test]
    fn food_heals_sixty_over_eight_seconds_and_only_one_meal_works_at_a_time() {
        let mut w = world();
        let mut rx = join(&mut w, 1, Class::Warrior);
        stock(&mut w, "traveler_stew", 3);
        hurt_to(&mut w, 1.);
        w.use_item(1, "traveler_stew");
        assert_eq!(
            (hp(&w), have(&w, "traveler_stew")),
            (1., 2),
            "nothing arrives at once"
        );
        let snap = w.snapshot_for(0);
        let buff = &snap["players"][0]["buffs"][0];
        assert_eq!(
            (
                buff["id"].as_str(),
                buff["kind"].as_str(),
                buff["time"].as_f64()
            ),
            (Some("traveler_stew"), Some("regen"), Some(8.))
        );
        seconds(&mut w, 4.);
        assert!(
            (hp(&w) - 31.).abs() < 1.,
            "half after four seconds, got {}",
            hp(&w)
        );
        // A second meal is refused and keeps its place in the pack.
        let mut ticks: Vec<_> = drain(&mut rx)
            .into_iter()
            .filter(|m| m["kind"] == "regen")
            .collect();
        w.use_item(1, "traveler_stew");
        assert_eq!(have(&w, "traveler_stew"), 2);
        assert_eq!(w.players[&1].buffs.len(), 1, "no stacking");
        let refused = drain(&mut rx);
        assert!(refused.iter().any(|m| m["type"] == "error"));
        ticks.extend(refused.into_iter().filter(|m| m["kind"] == "regen"));
        seconds(&mut w, 4.1);
        assert!(
            (hp(&w) - 61.).abs() < 0.01,
            "exactly 60 in all, got {}",
            hp(&w)
        );
        assert!(w.players[&1].buffs.is_empty());
        seconds(&mut w, 2.);
        assert!(
            (hp(&w) - 61.).abs() < 0.01,
            "the meal does not keep healing"
        );
        // The announced pieces add up to the meal, about once a second.
        ticks.extend(drain(&mut rx).into_iter().filter(|m| m["kind"] == "regen"));
        assert!(
            (7..=9).contains(&ticks.len()),
            "{} announcements",
            ticks.len()
        );
        let total: f64 = ticks.iter().map(|m| m["value"].as_f64().unwrap()).sum();
        assert!(
            (total - 60.).abs() <= ticks.len() as f64 * 0.5,
            "announced {total}"
        );
        // Once it is over another still waits for the shared meal cooldown, then can be eaten.
        hurt_to(&mut w, 1.);
        w.use_item(1, "traveler_stew");
        assert_eq!(
            have(&w, "traveler_stew"),
            2,
            "the meal cooldown is not over"
        );
        seconds(&mut w, 21.);
        w.use_item(1, "traveler_stew");
        assert_eq!(have(&w, "traveler_stew"), 1);
        seconds(&mut w, 8.1);
        assert!((hp(&w) - 61.).abs() < 0.01);
    }

    #[test]
    fn food_stops_at_full_health_and_resource_and_potions_work_during_it() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        let max = w.players[&1].character.max_hp();
        stock(&mut w, "traveler_stew", 2);
        stock(&mut w, "health_potion", 1);
        hurt_to(&mut w, max);
        w.players.get_mut(&1).unwrap().character.resource = Some(100.);
        w.use_item(1, "traveler_stew");
        assert_eq!(have(&w, "traveler_stew"), 2, "no meal at full health");
        hurt_to(&mut w, max - 30.);
        w.use_item(1, "traveler_stew");
        seconds(&mut w, 8.1);
        assert_eq!(hp(&w), max, "capped at the maximum");
        seconds(&mut w, 22.); // the shared meal cooldown is 30 s from the start of a meal
        // Food and a potion are different effects and may overlap.
        hurt_to(&mut w, 1.);
        w.use_item(1, "traveler_stew");
        seconds(&mut w, 1.);
        w.use_item(1, "health_potion");
        assert!(hp(&w) > 60., "the potion lands during the meal: {}", hp(&w));
        // Dying ends the meal.
        stock(&mut w, "traveler_stew", 1);
        w.players.get_mut(&1).unwrap().character.hp = 0.;
        w.step();
        assert!(w.players[&1].buffs.is_empty());
        w.use_item(1, "traveler_stew");
        assert!(w.players[&1].buffs.is_empty(), "the dead cannot eat");
        assert_eq!(have(&w, "traveler_stew"), 1);
    }

    #[test]
    fn only_owned_usable_items_can_be_used_and_the_pack_is_saved() {
        let mut w = world();
        let (tx, mut rx) = mpsc::channel(256);
        let look = Look {
            class: Class::Mage,
            ..Look::default()
        };
        let welcome = w.join(1, None, Some(look), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        hurt_to(&mut w, 1.);
        for id in [
            "traveler_stew",
            "health_potion",
            "slime_gel",
            "mage_armor_runic",
            "nonsense",
            "linen_satchel",
        ] {
            w.use_item(1, id);
        }
        let errors = drain(&mut rx)
            .into_iter()
            .filter(|m| m["type"] == "error")
            .count();
        assert_eq!(errors, 6, "every refusal tells the player");
        assert_eq!(
            (hp(&w), w.players[&1].buffs.len(), w.players[&1].potion_cd),
            (1., 0, 0.)
        );
        stock(&mut w, "health_potion", 1);
        w.use_item(1, "health_potion");
        assert_eq!(have(&w, "health_potion"), 0);
        assert!(
            w.players[&1]
                .character
                .inventory
                .iter()
                .all(|s| s.quantity > 0),
            "no empty stacks"
        );
        let stored = w.store.load(&token).unwrap().unwrap();
        assert_eq!(
            stored.quantity("health_potion"),
            0,
            "the drunk potion is saved"
        );
    }

    #[test]
    fn the_potion_cooldown_survives_logging_out_and_a_cleared_cooldown_stays_cleared() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        stock(&mut w, "health_potion", 3);
        hurt_to(&mut w, 1.);
        w.use_item(1, "health_potion");
        let ready = w.players[&1].character.potion_ready;
        assert!(
            (ready as i64 - unix_now() as i64 - 60).abs() <= 1,
            "the end is saved as a wall-clock second"
        );
        // Leaving and returning cannot skip the wait; the drunk potion and the end time are both saved.
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token.clone()), None, tx).unwrap();
        let left = w.players[&1].potion_cd;
        assert!(
            left > 58. && left <= 60.,
            "still waiting after a relog: {left}"
        );
        hurt_to(&mut w, 1.);
        w.use_item(1, "health_potion");
        assert_eq!(
            (hp(&w), have(&w, "health_potion")),
            (1., 2),
            "the relog did not reset the cooldown"
        );
        // A cooldown that has already passed does not come back.
        w.leave(1);
        let mut saved = w.store.load(&token).unwrap().unwrap();
        saved.potion_ready = unix_now().saturating_sub(5);
        w.store.save_many(std::iter::once(&saved)).unwrap();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert_eq!(w.players[&1].potion_cd, 0.);
        // The test shortcut clears both halves, or a relog would bring the wait back.
        hurt_to(&mut w, 1.);
        w.use_item(1, "health_potion");
        assert!(w.players[&1].potion_cd > 0.);
        w.test_commands = true;
        w.debug(1, None, DebugCommand::ResetCooldowns);
        assert_eq!(
            (
                w.players[&1].potion_cd,
                w.players[&1].character.potion_ready
            ),
            (0., 0)
        );
    }
    #[test]
    fn every_meal_tier_shares_one_cooldown_that_survives_a_relog_and_is_refused_without_a_cost() {
        let mut w = world();
        let (tx, mut rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        w.players.get_mut(&1).unwrap().character.level = 10;
        stock(&mut w, "traveler_stew", 2);
        stock(&mut w, "traveler_stew_l10", 2);
        hurt_to(&mut w, 1.);
        w.use_item(1, "traveler_stew");
        assert_eq!(
            w.players[&1].meal_cd, 30.,
            "the catalog sets the shared wait"
        );
        assert_eq!(w.snapshot_for(0)["players"][0]["mealCd"], json!(30.));
        let ready = w.players[&1].character.meal_ready;
        assert!(
            (ready as i64 - unix_now() as i64 - 30).abs() <= 1,
            "the end is saved as a wall-clock second"
        );
        // Once the eight-second meal is over, another tier is still refused, and so is the same tier.
        seconds(&mut w, 9.);
        assert!(w.players[&1].buffs.is_empty());
        let _ = drain(&mut rx);
        for id in ["traveler_stew_l10", "traveler_stew"] {
            w.use_item(1, id);
        }
        assert_eq!(
            (have(&w, "traveler_stew"), have(&w, "traveler_stew_l10")),
            (1, 2),
            "a refused meal is not consumed"
        );
        assert!(w.players[&1].buffs.is_empty(), "no second meal started");
        let refusals: Vec<_> = drain(&mut rx)
            .into_iter()
            .filter(|m| m["type"] == "error")
            .collect();
        assert_eq!(refusals.len(), 2);
        assert!(
            refusals[0]["text"]
                .as_str()
                .unwrap()
                .starts_with("Meals are still recovering")
        );
        // A potion has its own timer: eating does not start it and drinking does not start the meal wait.
        stock(&mut w, "health_potion", 1);
        w.use_item(1, "health_potion");
        assert_eq!(
            have(&w, "health_potion"),
            0,
            "a potion works during the meal wait"
        );
        // The wait survives a relog (the meal buff itself does not).
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token.clone()), None, tx).unwrap();
        let left = w.players[&1].meal_cd;
        assert!(
            left > 20. && left <= 30.,
            "still waiting after a relog: {left}"
        );
        w.use_item(1, "traveler_stew_l10");
        assert_eq!(
            have(&w, "traveler_stew_l10"),
            2,
            "the relog did not reset the wait"
        );
        // It runs out with time, then either tier works and restarts it.
        seconds(&mut w, 30.);
        assert_eq!(w.players[&1].meal_cd, 0.);
        w.use_item(1, "traveler_stew_l10");
        assert_eq!(have(&w, "traveler_stew_l10"), 1);
        assert_eq!(w.players[&1].meal_cd, 30.);
        // A wait that already passed while logged out does not come back.
        w.leave(1);
        let mut saved = w.store.load(&token).unwrap().unwrap();
        saved.meal_ready = unix_now().saturating_sub(5);
        w.store.save_many(std::iter::once(&saved)).unwrap();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert_eq!(w.players[&1].meal_cd, 0.);
        // The test shortcut clears both halves, or a relog would bring the wait back.
        w.players.get_mut(&1).unwrap().meal_cd = 12.;
        w.players.get_mut(&1).unwrap().character.meal_ready = unix_now() + 12;
        w.test_commands = true;
        w.debug(1, None, DebugCommand::ResetCooldowns);
        assert_eq!(
            (w.players[&1].meal_cd, w.players[&1].character.meal_ready),
            (0., 0)
        );
    }
    #[test]
    fn standing_in_a_cell_uncovers_it_and_the_fog_is_saved_per_zone() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        // The fog is a 3 x 3 grid per zone: the bit of the cell holding (x, y) on a zone `size` wide.
        let bit = |size: f64, x: f64, y: f64| {
            let cell = |v: f64| ((v / size * 3.).floor().max(0.) as u16).min(2);
            1u16 << (cell(y) * 3 + cell(x))
        };
        let meadow = w.maps[0].size as f64;
        let start = w.players[&1].character.point();
        w.step();
        let first = bit(meadow, start.x, start.y);
        assert_eq!(w.players[&1].character.explored, [first]);
        assert_eq!(w.players[&1].snapshot()["explored"], json!([first]));
        // Walking within the cell adds nothing; stepping into the next one adds exactly one.
        w.players.get_mut(&1).unwrap().character.x = start.x + 2.;
        w.step();
        assert_eq!(w.players[&1].character.explored, [first]);
        let next = bit(meadow, start.x + meadow / 3., start.y);
        assert_ne!(next, first);
        w.players.get_mut(&1).unwrap().character.x = start.x + meadow / 3.;
        w.step();
        assert_eq!(w.players[&1].character.explored, [first | next]);
        // Another zone has its own mask, and the first stays as it was.
        w.test_commands = true;
        w.debug(
            1,
            None,
            DebugCommand::Teleport {
                zone: 1,
                x: 48.,
                y: 86.,
            },
        );
        w.step();
        let crags = bit(w.maps[1].size as f64, 48., 86.);
        assert_eq!(w.players[&1].character.explored, [first | next, crags]);
        // It survives logging out and back in.
        w.leave(1);
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, Some(token), None, tx).unwrap();
        assert_eq!(w.players[&1].character.explored, [first | next, crags]);
    }

    #[test]
    fn the_test_shortcut_uncovers_every_cell_of_every_zone() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        w.test_commands = true;
        w.debug(1, None, DebugCommand::ExploreAll);
        assert_eq!(w.players[&1].character.explored, vec![511; zone_count(&w)]);
        w.test_commands = false;
        w.players.get_mut(&1).unwrap().character.explored.clear();
        w.debug(1, None, DebugCommand::ExploreAll);
        assert!(
            w.players[&1].character.explored.is_empty(),
            "the public service refuses it"
        );
    }

    #[test]
    fn the_dead_uncover_nothing() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        w.join(1, None, Some(Look::default()), tx).unwrap();
        let p = w.players.get_mut(&1).unwrap();
        p.character.hp = 0.;
        p.character.x = 80.;
        p.character.y = 10.;
        w.step();
        assert_eq!(w.players[&1].character.explored, Vec::<u16>::new());
    }

    #[test]
    fn corpse_run_spawns_ghost_at_nearest_graveyard_and_resurrects_at_half_hp() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Mage);
        let camp_city = w.maps[0]
            .camps
            .iter()
            .max_by(|a, b| {
                Point {
                    x: (a.x0 + a.x1) * 0.5,
                    y: (a.y0 + a.y1) * 0.5,
                }
                .distance(w.maps[0].spawn)
                .total_cmp(
                    &Point {
                        x: (b.x0 + b.x1) * 0.5,
                        y: (b.y0 + b.y1) * 0.5,
                    }
                    .distance(w.maps[0].spawn),
                )
            })
            .expect("Greenmeadow has outlying camps")
            .clone();
        let camp = Point {
            x: (camp_city.x0 + camp_city.x1) * 0.5,
            y: (camp_city.y0 + camp_city.y1) * 0.5,
        };
        let death_at = (1..=40)
            .filter_map(|dx| {
                let pt = Point {
                    x: camp_city.x1 + f64::from(dx),
                    y: camp.y,
                };
                let mut check = pt;
                w.maps[0].collide(&mut check, PLAYER_RADIUS);
                (!w.maps[0].in_city(pt) && check.distance(pt) < 0.01).then_some(pt)
            })
            .next()
            .expect("open ground outside camp");
        w.time += 2.;
        {
            let p = w.players.get_mut(&1).unwrap();
            p.cutscene_until = 0.;
            p.character.zone = 0;
            p.character.x = death_at.x;
            p.character.y = death_at.y;
            p.face = Point { x: 1., y: 0. };
        }
        w.hurt_player_by(1, 1e9, death_at, "slime", 1);
        assert_eq!(w.players[&1].character.hp, 0.);
        assert!(!w.players[&1].character.ghost);
        assert_eq!(
            w.players[&1].character.corpse.as_ref().map(|c| (c.zone, c.x, c.y)),
            Some((0, death_at.x, death_at.y))
        );

        w.players.get_mut(&1).unwrap().dead_time = 3.2;
        w.update_player(1);

        let c = &w.players[&1].character;
        assert!(c.ghost);
        assert_eq!(c.hp, 0.);
        assert!(
            c.point().distance(camp) < 2. && camp.distance(w.maps[0].spawn) > 20.,
            "ghost should spawn at nearest graveyard camp ({camp:?}), got {:?}",
            c.point()
        );

        // Snapshot exposes ghost flag, personal corpse, and rendered corpse list.
        let p_snap = w.players[&1].snapshot();
        assert_eq!(p_snap["ghost"], true);
        assert_eq!(p_snap["corpse"]["zone"], 0);
        let snap = w.snapshot_for(0);
        assert_eq!(
            snap["corpses"].as_array().map(|a| a.len()),
            Some(1),
            "corpses list includes the ghost's own body"
        );
        // The body lies as it fell (facing east) while the ghost turns and walks about.
        w.players.get_mut(&1).unwrap().face = Point { x: -1., y: 0. };
        let turned = w.snapshot_for(0);
        assert_eq!(
            (turned["corpses"][0]["fx"].as_f64(), turned["corpses"][0]["fy"].as_f64()),
            (Some(1.), Some(0.)),
            "the corpse keeps the facing it died with"
        );

        // Ghost is peaceful: hostile enemies ignore it and attacks/mounts are ignored.
        let ghost_pos = w.players[&1].character.point();
        w.slimes[0].zone = 0;
        w.slimes[0].dead = false;
        w.slimes[0].hp = 60.;
        w.slimes[0].x = ghost_pos.x + 1.;
        w.slimes[0].y = ghost_pos.y;
        w.slimes[0].hx = ghost_pos.x + 1.;
        w.slimes[0].hy = ghost_pos.y;
        w.slimes[0].target = Some(1);
        w.slimes[0].state = "chase".into();
        w.start_attack(1);
        assert_eq!(w.players[&1].attack, 0.);
        for _ in 0..5 {
            w.step();
        }
        assert_ne!(w.slimes[0].target, Some(1));
        assert!(w.players[&1].character.ghost);

        // Ghost can walk via Move goal from Alderhaven spawn (250, 167) toward (242, 163).
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.x = w.maps[0].spawn.x;
            p.character.y = w.maps[0].spawn.y;
            p.character.ghost = true;
            p.character.hp = 0.;
        }
        w.message(1, ClientMessage::Move { x: 242., y: 163. });
        for _ in 0..20 {
            w.step();
        }
        let moved_pt = w.players[&1].character.point();
        assert!(
            moved_pt.distance(w.maps[0].spawn) > 1.0,
            "ghost should walk from spawn via Move goal, stayed at {moved_pt:?}"
        );

        // Moving within 15 tiles does NOT auto-resurrect; pressing Resurrect beyond 15 tiles fails;
        // pressing Resurrect within 15 tiles resurrects at the ghost's current safe position at half HP.
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.x = (death_at.x - 18.0).clamp(1., w.maps[0].size as f64 - 1.);
            p.character.y = death_at.y;
        }
        w.message(1, ClientMessage::Resurrect);
        assert!(
            w.players[&1].character.ghost,
            "resurrecting beyond 15 tiles must fail"
        );
        let safe_near = (2..=14)
            .rev()
            .filter_map(|dx| {
                let pt = Point {
                    x: (death_at.x - f64::from(dx)).clamp(1., w.maps[0].size as f64 - 1.),
                    y: death_at.y,
                };
                let mut check = pt;
                w.maps[0].collide(&mut check, PLAYER_RADIUS);
                (pt.distance(death_at) <= 15.0 && check.distance(pt) < 0.01).then_some(pt)
            })
            .next()
            .expect("open ground within 15 tiles of death_at");
        {
            let p = w.players.get_mut(&1).unwrap();
            p.stop();
            p.character.x = safe_near.x;
            p.character.y = safe_near.y;
        }
        w.update_player(1);
        assert!(
            w.players[&1].character.ghost,
            "walking within 15 tiles must not auto-resurrect"
        );
        w.message(1, ClientMessage::Resurrect);
        let c = &w.players[&1].character;
        assert!(!c.ghost);
        assert!(c.corpse.is_none());
        assert_eq!(c.hp, (c.max_hp() * 0.5).round().max(1.));
        assert!(c.point().distance(safe_near) < 0.01);
        let p_after = w.players[&1].snapshot();
        assert_eq!(p_after["ghost"], false);
        assert!(p_after["corpse"].is_null());
        let snap_after = w.snapshot_for(0);
        assert_eq!(snap_after["corpses"].as_array().map(|a| a.len()), Some(0));
    }

    #[test]
    fn corpse_run_spirit_guide_drains_50_percent_durability_and_applies_resurrection_sickness() {
        let mut w = world();
        let _rx = join(&mut w, 1, Class::Warrior);
        // Equip a non-starter sword/armor to verify 50% durability drain cleanly.
        let weapon_id = crate::items::ITEMS
            .iter()
            .find(|i| !i.starter && i.rarity != "gm" && i.kind == "weapon" && i.class == Some(Class::Warrior))
            .expect("non-starter warrior weapon")
            .id
            .clone();
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.level = 100;
            p.character.attributes.strength = 40;
            p.character.attributes.stamina = 40;
            p.character.attributes.agility = 40;
            p.character.attributes.dexterity = 20;
            p.character.add_item(&weapon_id, 1);
            p.character.equipment.insert("weapon".into(), weapon_id.clone());
            p.character.materialize_gear_instances();
            p.character.hp = p.character.max_hp();
        }
        let baseline_attrs = w.players[&1].character.effective_attributes();
        let baseline_stats = w.players[&1].character.stats();
        let baseline_hp = w.players[&1].character.max_hp();
        let baseline_crit = w.players[&1].character.crit_chance();
        let baseline_dodge = w.players[&1].character.dodge_chance();

        let guide = w.maps[0]
            .npcs
            .iter()
            .find(|n| n.art.as_deref() == Some("spirit_guide"))
            .expect("Spirit Guide in Greenmeadow")
            .clone();
        // Regular NPC blocked for ghost, Spirit Guide allowed and resurrects with penalties.
        let other_npc_id = w.maps[0]
            .npcs
            .iter()
            .find(|n| n.art.as_deref() != Some("spirit_guide") && n.buys)
            .expect("merchant in Greenmeadow")
            .id
            .clone();
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.zone = 0;
            p.character.hp = 0.;
            p.character.ghost = true;
            p.character.corpse = Some(Corpse {
                zone: 0,
                x: 20.,
                y: 20.,
                fx: 0.,
                fy: 0.,
            });
            p.character.x = guide.x;
            p.character.y = guide.y;
        }
        w.message(
            1,
            ClientMessage::Interact {
                npc: other_npc_id,
                offer: None,
            },
        );
        assert!(w.players[&1].character.ghost);

        w.message(
            1,
            ClientMessage::Interact {
                npc: guide.id.clone(),
                offer: Some("spirit_resurrect".into()),
            },
        );
        let c = &w.players[&1].character;
        assert!(!c.ghost);
        assert!(c.corpse.is_none());
        assert_eq!(c.resurrection_sickness, RESURRECTION_SICKNESS_DURATION);
        let copy = c.worn_gear_instance(&weapon_id, 0).unwrap();
        assert_eq!(copy.durability(), 50, "50% durability drained");
        let sick_attrs = c.effective_attributes();
        let sick_stats = c.stats();
        let sick_hp = c.max_hp();
        assert!((sick_attrs.strength as f64 - baseline_attrs.strength as f64 * 0.25).abs() <= 1.0);
        assert!((sick_stats.0 - baseline_stats.0 * 0.25).abs() < 0.05);
        assert!((sick_stats.1 - baseline_stats.1 * 0.25).abs() < 0.05);
        assert!((sick_hp - baseline_hp * 0.25).abs() < 0.05);
        assert!((c.crit_chance() - baseline_crit * 0.25).abs() < 0.01);
        assert!((c.dodge_chance() - baseline_dodge * 0.25).abs() < 0.01);

        // Once sickness wears off, stats return to 100%.
        w.players.get_mut(&1).unwrap().character.resurrection_sickness = TICK;
        w.update_player(1);
        let c = &w.players[&1].character;
        assert_eq!(c.resurrection_sickness, 0.);
        assert!((c.max_hp() - baseline_hp).abs() < 0.05);
        assert!((c.stats().0 - baseline_stats.0).abs() < 0.05);
    }

    #[test]
    fn corpse_run_rejoining_with_missing_instance_corpse_recovers_safely() {
        let mut w = world();
        let (tx, _rx) = mpsc::channel(256);
        let welcome = w.join(1, None, Some(Look::default()), tx).unwrap();
        let token = welcome["token"].as_str().unwrap().to_owned();
        {
            let p = w.players.get_mut(&1).unwrap();
            p.character.hp = 0.;
            p.character.ghost = true;
            p.character.corpse = Some(Corpse {
                zone: 9999,
                x: 25.,
                y: 25.,
                fx: 0.,
                fy: 0.,
            });
            p.character.zone = 0;
        }
        w.leave(1);
        let (tx2, _rx2) = mpsc::channel(256);
        w.join(1, Some(token), None, tx2).unwrap();
        let c = &w.players[&1].character;
        assert!(!c.ghost);
        assert!(c.corpse.is_none());
        assert!(c.zone < w.maps.len());
        assert_eq!(c.hp, (c.max_hp() * 0.5).round().max(1.));
    }
    #[test]
    fn corpse_run_dungeon_and_raid_deaths_restart_alive_at_entrance() {
        for (idx, (zone, rally)) in [
            (5usize, None),
            (46usize, Some(Point { x: 151., y: 45. })),
        ]
        .into_iter()
        .enumerate()
        {
            let mut w = world();
            assert!(w.is_instance(zone));
            w.enter_instance(zone);
            if let Some(inst) = w.instances.iter_mut().find(|i| i.zone == zone) {
                inst.rally = rally;
            }
            let session = 10 + idx as u64;
            let (tx, _rx) = mpsc::channel(256);
            w.join(session, None, Some(Look::default()), tx).unwrap();
            let death_pt = Point {
                x: w.maps[zone].spawn.x + 15.,
                y: w.maps[zone].spawn.y + 15.,
            };
            {
                let p = w.players.get_mut(&session).unwrap();
                p.character.zone = zone;
                p.character.x = death_pt.x;
                p.character.y = death_pt.y;
                p.character.hp = 10.;
                p.fallen = false;
                p.pack_death = false;
            }
            w.hurt_player(session, 10_000., Point { x: 0., y: 0. });
            {
                let p = &w.players[&session];
                assert_eq!(p.character.hp, 0.);
                assert!(!p.character.ghost, "instance death must not set ghost");
                assert!(
                    p.character.corpse.is_none(),
                    "instance death must not leave a corpse"
                );
            }
            w.players.get_mut(&session).unwrap().dead_time = 3.2;
            w.update_player(session);
            let expected = rally.unwrap_or(w.maps[zone].spawn);
            let p = &w.players[&session];
            assert!(!p.character.ghost);
            assert!(p.character.corpse.is_none());
            assert_eq!(p.character.hp, p.character.max_hp());
            assert!(
                p.character.point().distance(expected) < 2.,
                "zone {zone}: expected respawn near {expected:?}, got {:?}",
                p.character.point()
            );
        }
    }
}
