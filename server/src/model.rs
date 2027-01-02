use serde::{Deserialize, Serialize};

pub const TICK: f64 = 0.05;
pub const MAX_PLAYERS: usize = 128;
/// Name of the administrator character (see `Character::gm`).
pub const GM_NAME: &str = "[GM]Sork";

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
pub struct Point {
    pub x: f64,
    pub y: f64,
}
impl Point {
    pub fn distance(self, other: Self) -> f64 {
        (self.x - other.x).hypot(self.y - other.y)
    }
    pub fn direction(self, other: Self) -> Self {
        normalize(other.x - self.x, other.y - self.y)
    }
}
pub fn normalize(x: f64, y: f64) -> Point {
    if !x.is_finite() || !y.is_finite() {
        return Point::default();
    }
    let n = x.hypot(y);
    if n < 1e-8 || !n.is_finite() {
        Point::default()
    } else {
        Point { x: x / n, y: y / n }
    }
}

/// Body type of the character's sprites. Every class has both; it changes only how the character looks.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Gender {
    #[default]
    Male,
    Female,
}

/// Race affects appearance only. Characters saved before race selection are human.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Race {
    #[default]
    Human,
    Mothkin,
    Tidekin,
    Gnome,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Class {
    #[default]
    Warrior,
    Mage,
    Assassin,
    Priest,
    Hunter,
}
impl Class {
    /// Classes that loose a projectile instead of hitting everything within reach.
    pub fn ranged(self) -> bool {
        matches!(self, Self::Mage | Self::Hunter)
    }
    pub fn resource_type(self) -> &'static str {
        match self {
            Self::Warrior => "rage",
            Self::Assassin | Self::Hunter => "energy",
            Self::Mage | Self::Priest => "mana",
        }
    }
    pub fn health(self) -> f64 {
        match self {
            Self::Warrior => 120.,
            Self::Mage => 80.,
            Self::Assassin => 90.,
            Self::Priest => 100.,
            Self::Hunter => 95.,
        }
    }
    pub fn speed(self) -> f64 {
        match self {
            Self::Warrior => 5.2,
            Self::Mage => 5.6,
            Self::Assassin => 6.6,
            Self::Priest => 5.4,
            Self::Hunter => 6.,
        }
    }
    pub fn reach(self) -> f64 {
        match self {
            Self::Warrior => 1.7,
            Self::Mage => 5.5,
            Self::Assassin => 1.4,
            Self::Priest => 1.9,
            Self::Hunter => 7.,
        }
    }
    pub fn duration(self) -> f64 {
        match self {
            Self::Warrior => 0.42,
            Self::Mage => 0.56,
            Self::Assassin => 0.4,
            Self::Priest => 0.4,
            Self::Hunter => 0.4,
        }
    }
    pub fn impact(self) -> f64 {
        match self {
            Self::Warrior => 0.21,
            Self::Mage => 0.28,
            Self::Assassin => 0.2,
            Self::Priest => 0.2,
            Self::Hunter => 0.2,
        }
    }
    pub fn cooldown(self) -> f64 {
        match self {
            Self::Warrior => 0.55,
            Self::Mage => 0.7,
            Self::Assassin => 0.46,
            Self::Priest => 0.62,
            Self::Hunter => 0.58,
        }
    }
}

/// Hairstyles to choose from besides the class's own, for men and for women.
pub const HAIR_STYLES: u8 = 5;
/// Faces to choose from besides the original one, for men and for women.
pub const FACE_STYLES: u8 = 5;

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct Look {
    pub name: String,
    pub class: Class,
    pub gender: Gender,
    pub race: Race,
    pub hair_color: u8,
    /// 0 = the class's own hair, 1 to `HAIR_STYLES` = one of the styles of the character's gender (client/hairstyles.js).
    pub hair_style: u8,
    /// 0 = the original face, 1 to `FACE_STYLES` = one of the faces of the character's gender (client/hairstyles.js).
    pub face_style: u8,
    pub skin: u8,
    pub warrior_armor: String,
    pub warrior_weapon: String,
    pub mage_armor: String,
    pub mage_weapon: String,
    pub assassin_armor: String,
    pub assassin_weapon: String,
    pub priest_armor: String,
    pub priest_weapon: String,
    pub hunter_armor: String,
    pub hunter_weapon: String,
    /// Worn head, shoulder and glove pieces of the character's own class (a variant name, or "none"). They come from
    /// the headgear, shoulders and gloves equipment slots and only change how the character looks.
    pub head: String,
    pub shoulders: String,
    pub gloves: String,
    /// Worn class-independent pieces (Ironhide Helm and Pauldrons, Duelist Gloves, Wayfarer Pants, Moonstone Necklace,
    /// Amber Ring): their `variant` in items.txt, or "none". The same art is drawn on every class. A generic helm,
    /// pauldrons or gloves occupy `head`, `shoulders` and `gloves` (they replace a class piece); the rest have layers of
    /// their own.
    pub pants: String,
    pub necklace: String,
    pub cloak: String,
    pub accessory: String,
}
/// Variant names of the class-independent pieces, per look field. Keep in step with scripts/generic_gear.py.
impl Default for Look {
    fn default() -> Self {
        Self {
            name: "Adventurer".into(),
            class: Class::Warrior,
            gender: Gender::Male,
            race: Race::Human,
            hair_color: 0,
            hair_style: 0,
            face_style: 0,
            skin: 0,
            warrior_armor: "crimson".into(),
            warrior_weapon: "sword".into(),
            mage_armor: "apprentice".into(),
            mage_weapon: "ash".into(),
            assassin_armor: "shadow".into(),
            assassin_weapon: "daggers".into(),
            priest_armor: "pilgrim".into(),
            priest_weapon: "mace".into(),
            hunter_armor: "scout".into(),
            hunter_weapon: "shortbow".into(),
            head: "none".into(),
            shoulders: "none".into(),
            gloves: "none".into(),
            pants: "none".into(),
            necklace: "none".into(),
            cloak: "none".into(),
            accessory: "none".into(),
        }
    }
}
impl Look {
    /// A new character starts with nothing worn: worn pieces come from the equipment slots, never from the client's
    /// draft (which still carries the previous character's hood, helm or gloves).
    pub fn clear_worn(&mut self) {
        for piece in [
            &mut self.head,
            &mut self.shoulders,
            &mut self.gloves,
            &mut self.pants,
            &mut self.necklace,
            &mut self.cloak,
            &mut self.accessory,
        ] {
            *piece = "none".into();
        }
    }
    /// "[GM]" in a name is reserved for the administrator character, so nobody else can pass as one.
    pub fn name_is_reserved(&self) -> bool {
        self.name.to_lowercase().contains("[gm]")
    }
    pub fn validate(&self) -> Result<(), &'static str> {
        let len = self.name.trim().chars().count();
        if !(2..=16).contains(&len) || self.name.chars().any(char::is_control) {
            return Err("Use a name of 2–16 characters.");
        }
        if self.hair_color > 5
            || self.hair_style > HAIR_STYLES
            || self.face_style > FACE_STYLES
            || self.skin > 3
        {
            return Err("Invalid appearance.");
        }
        // Every worn name must be a piece in the catalog: the class's own armor and weapon for each class, the class's
        // own (or a class-independent) head, shoulders and gloves, and class-independent pants, necklace and ring.
        let known = |class: Option<Class>, kind: &str, piece: &String| {
            piece == "none"
                || crate::items::ITEMS.iter().any(|i| {
                    i.kind == kind
                        && i.variant.as_deref() == Some(piece.as_str())
                        && (i.class == class
                            || (class.is_some()
                                && i.class.is_none()
                                && (i.source.as_deref() == Some("orange_pool")
                                    || (kind != "armor" && kind != "weapon"))))
                })
        };
        let own = Some(self.class);
        let class_gear = [
            (Class::Warrior, &self.warrior_armor, &self.warrior_weapon),
            (Class::Mage, &self.mage_armor, &self.mage_weapon),
            (Class::Assassin, &self.assassin_armor, &self.assassin_weapon),
            (Class::Priest, &self.priest_armor, &self.priest_weapon),
            (Class::Hunter, &self.hunter_armor, &self.hunter_weapon),
        ];
        if class_gear.iter().any(|(class, armor, weapon)| {
            !known(Some(*class), "armor", armor) || !known(Some(*class), "weapon", weapon)
        }) || !known(own, "headgear", &self.head)
            || !known(own, "shoulders", &self.shoulders)
            || !known(own, "gloves", &self.gloves)
            || !known(None, "pants", &self.pants)
            || !known(None, "necklace", &self.necklace)
            || !known(None, "cloak", &self.cloak)
            || !known(None, "accessory", &self.accessory)
        {
            return Err("Invalid equipment.");
        }
        Ok(())
    }
    pub fn equip(&mut self, armor: &str, weapon: &str) -> Result<(), &'static str> {
        let mut next = self.clone();
        match self.class {
            Class::Warrior => {
                next.warrior_armor = armor.into();
                next.warrior_weapon = weapon.into();
            }
            Class::Mage => {
                next.mage_armor = armor.into();
                next.mage_weapon = weapon.into();
            }
            Class::Assassin => {
                next.assassin_armor = armor.into();
                next.assassin_weapon = weapon.into();
            }
            Class::Priest => {
                next.priest_armor = armor.into();
                next.priest_weapon = weapon.into();
            }
            Class::Hunter => {
                next.hunter_armor = armor.into();
                next.hunter_weapon = weapon.into();
            }
        }
        next.validate()?;
        *self = next;
        Ok(())
    }
    pub fn stats(&self, level: u32) -> (f64, f64) {
        let (base, armor, weapon) = match self.class {
            Class::Warrior => (
                22.,
                self.warrior_armor.as_str(),
                self.warrior_weapon.as_str(),
            ),
            Class::Mage => (20., self.mage_armor.as_str(), self.mage_weapon.as_str()),
            Class::Assassin => (
                18.,
                self.assassin_armor.as_str(),
                self.assassin_weapon.as_str(),
            ),
            Class::Priest => (20., self.priest_armor.as_str(), self.priest_weapon.as_str()),
            Class::Hunter => (19., self.hunter_armor.as_str(), self.hunter_weapon.as_str()),
        };
        // A piece above the character's level adds nothing (see Item::required_level).
        let worn = |kind, variant| {
            crate::items::equipment(self.class, kind, variant).filter(|i| i.required_level <= level)
        };
        let defense = worn("armor", armor).map_or(0., |i| i.defense);
        let bonus = worn("weapon", weapon).map_or(0., |i| i.attack);
        // Gear that carries both stats (green and better) brings its secondary one too.
        let attack_extra = worn("armor", armor).map_or(0., |i| i.attack);
        let defense_extra = worn("weapon", weapon).map_or(0., |i| i.defense);
        (
            base + level as f64 * 4. + bonus + attack_extra,
            defense + defense_extra,
        )
    }
}

#[derive(Clone, Debug, PartialEq, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Corpse {
    pub zone: usize,
    pub x: f64,
    pub y: f64,
    /// The way the body faced when it fell: it lies still like that while its ghost walks (0, 0 in an old save: the ghost's own facing).
    #[serde(default)]
    pub fx: f64,
    #[serde(default)]
    pub fy: f64,
}
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FishingLog {
    #[serde(flatten)]
    pub proficiency: crate::profession::Skill,
    pub total: u64,
    pub legendary: u64,
    pub longest_streak: u64,
    pub species: std::collections::BTreeMap<String, FishRecord>,
}
impl FishingLog {
    pub fn initialize_skill(&mut self) {
        let prior_catches = (self.total / 2).min(u64::from(crate::profession::SKILL_BAND - 1));
        self.proficiency.initialize(1 + prior_catches as u16);
    }
}
#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FishRecord {
    pub count: u64,
    pub best_kg: u32,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Character {
    pub id: String,
    pub look: Look,
    pub x: f64,
    pub y: f64,
    pub hp: f64,
    /// The old absolute HP save is rescaled once to the larger level-based health pool on load.
    #[serde(default)]
    pub health_curve_version: u8,
    /// Saved mana; missing legacy values start full. Energy and rage reset on joining.
    #[serde(default)]
    pub resource: Option<f64>,
    pub level: u32,
    pub xp: u32,
    /// Offline-earned bonus XP and the last authoritative online checkpoint.
    #[serde(default)]
    pub rested: crate::rested::Rested,
    #[serde(default)]
    pub festival_spirit: crate::festival::Spirit,
    /// Seconds this character has been online (`/played`): counted every tick while a real player is in the world.
    #[serde(default)]
    pub played_secs: f64,
    #[serde(default)]
    pub fishing: FishingLog,
    #[serde(default)]
    pub enchanting: crate::enchanting::Progress,
    #[serde(
        default,
        skip_serializing_if = "crate::blacksmithing::Progress::is_untrained"
    )]
    pub blacksmithing: crate::blacksmithing::Progress,
    #[serde(
        default,
        skip_serializing_if = "crate::alchemy::Progress::is_untrained"
    )]
    pub alchemy: crate::alchemy::Progress,
    #[serde(skip)]
    pub alchemy_health: f64,
    pub gold: u32,
    pub kills: u32,
    #[serde(default)]
    pub quests: Vec<QuestProgress>,
    /// Automatic quests explicitly abandoned by the player stay dismissed until retaken.
    #[serde(default)]
    pub abandoned_quests: Vec<String>,
    /// Set only when the character is created on Greenmeadow's dock; cleared when they step off it and its quest finds them.
    #[serde(default)]
    pub landing: bool,
    #[serde(default)]
    pub seasonal_claims: std::collections::BTreeMap<String, u32>,
    #[serde(default)]
    pub seasonal_started: std::collections::BTreeMap<String, u32>,
    #[serde(default)]
    pub seasonal_rolls: std::collections::BTreeMap<String, u32>,
    #[serde(default)]
    pub inventory: Vec<crate::items::ItemStack>,
    #[serde(default)]
    pub equipment: std::collections::BTreeMap<String, String>,
    /// Permanent wardrobe and slot overrides; defaults preserve old saves.
    #[serde(default)]
    pub wardrobe: crate::transmog::Wardrobe,
    /// Per-copy gear data is materialized when an item service is used. Legacy stacks remain valid.
    #[serde(default)]
    pub gear_instances: Vec<crate::items::GearInstance>,
    #[serde(default)]
    pub next_gear_id: u64,
    #[serde(default)]
    pub bags: Vec<String>,
    #[serde(default)]
    pub attributes: Attributes,
    /// Earned point budget preserved when a reset follows a death-related level loss.
    #[serde(default)]
    pub stat_budget_floor: u32,
    /// Number of paid stat resets; defaults to zero for existing characters.
    #[serde(default)]
    pub stat_resets: u32,
    /// Index of the zone the character stands in; 0 is Greenmeadow and Alderhaven.
    #[serde(default)]
    pub zone: usize,
    /// Character ids of mutual friends. Both sides list each other; names and levels are looked up when shown.
    #[serde(default)]
    pub friends: Vec<String>,
    /// Unix second when the potion cooldown ends. Wall-clock, so logging out or a restart cannot skip the wait.
    #[serde(default)]
    pub potion_ready: u64,
    /// Unix second when the shared meal cooldown ends, counted from the start of the last meal. Wall-clock like `potion_ready`.
    #[serde(default)]
    pub meal_ready: u64,
    /// Fog of war: for each zone (indexed by zone number) a bitmask of the `FOG_GRID` x `FOG_GRID` map cells the
    /// character has stood in, bit `row * FOG_GRID + column`. The maps show only these cells.
    #[serde(default)]
    pub explored: Vec<u16>,
    /// The crossing cutscenes this hero has seen (`world/cutscene.rs`): `sky_up`, `sky_down`, `dive`, `surface`. Each plays once.
    #[serde(default)]
    pub cutscenes: Vec<String>,
    /// Permanent achievement evidence, completions and selected title (docs/achievements.md).
    #[serde(default)]
    pub achievements: crate::achievements::Progress,
    /// The administrator character of a GM account (see `Account::is_gm`): may use the debug commands and wears the
    /// golden GM gear. Set only by the server when that character is created; a client's look can never carry it.
    #[serde(default)]
    pub gm: bool,
    /// Original GM character while using island test loadouts. Saved across reconnects.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub gm_island_backup: Option<Box<Character>>,
    /// Fellowship points earned by killing in a party (see `world/partyxp.rs`). The party's level comes from the
    /// average of its members' points, so it survives a restart and a party that is rebuilt.
    #[serde(default)]
    pub party_points: u32,
    /// Travel masters spoken to. A route requires every stop, including the intermediate ones.
    #[serde(default)]
    pub travel_stops: Vec<String>,
    /// Saved flight, so reconnecting or restarting resumes without another fare or an unsafe landing.
    #[serde(default)]
    pub spark_travel: Option<SparkTravel>,
    /// Legacy "owns the horse" flag from before there were several mounts. Old saves migrate from it
    /// (`normalize_mounts`), and it stays true while `mounts` is not empty so older clients keep working.
    #[serde(default)]
    pub mount_owned: bool,
    /// Owned mounts in the order they were acquired, and the selected one the mount key summons.
    #[serde(default)]
    pub mounts: Vec<String>,
    #[serde(default)]
    pub mount: String,
    #[serde(default)]
    pub mounted: bool,
    /// Rebirths done at tier 1..=5 (docs/rebirth.md). Every perk is derived from these counts, so a rebalance needs no
    /// save migration and an old save is simply never reborn.
    #[serde(default)]
    pub rebirth_tiers: [u32; 5],
    /// The mount coat tint a reborn character chose: 0 for none, else the rebirth tier (2 to 5) whose colour the
    /// mount wears. Cosmetic only; it can never name a tier above the highest one reached.
    #[serde(default)]
    pub mount_tint: u32,
    /// Starter pieces this character has been given. Catalog growth grants only the ones not listed, so a starter piece
    /// that was sold or banked is never handed out again.
    #[serde(default)]
    pub starters_granted: Vec<String>,
    /// The character's own store, the same in the five big cities (docs/bank.md, `crate::bank`).
    #[serde(default)]
    pub bank: crate::bank::Bank,
    /// Where the fallen hero's physical body lies while running back as a ghost (`CORPSE-RUN-GHOST-RESPAWN`).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub corpse: Option<Corpse>,
    /// True once the fallen hero has released to the nearest graveyard/camp as a spirit until reaching `corpse`.
    #[serde(default)]
    pub ghost: bool,
    /// Remaining seconds of Resurrection Sickness (all stats reduced to 25%) after Spirit Guide resurrection.
    #[serde(default)]
    pub resurrection_sickness: f64,
    /// Completed early-level tutorial milestones (`TUTORIAL_MILESTONES`).
    #[serde(default)]
    pub tutorial_done: Vec<String>,
    /// True once the player disables the guided early-level tutorial.
    #[serde(default)]
    pub tutorial_disabled: bool,
    /// Schema marker so legacy characters above level 5 auto-skip onboarding once while new heroes keep it.
    #[serde(default)]
    pub tutorial_version: u8,
    /// 0 for a save from before the quest-only items (`QUEST-ITEM-DROPS`): the next login converts and trims (`quest_drops::migrate_quest_items`).
    #[serde(default)]
    pub quest_items_version: u8,
}
pub const TUTORIAL_MILESTONES: &[&str] = &[
    "first_quest",
    "levelup_stats",
    "equip_gear",
    "new_skill",
    "consumables",
    "merchant",
    // `tutorial_version` 2 (TUTORIAL-MORE-STEPS): combat and quests, the world, services and social.
    "target_attack",
    "loot",
    "quest_turnin",
    "first_death",
    "map",
    "spark_travel",
    "elite",
    "rested",
    "repair",
    "bags_full",
    "mail_bank",
    "party_mercs",
    "profession_fishing",
    "profession_blacksmithing",
    "profession_enchanting",
    "profession_alchemy",
];
/// The first two onboarding migrations skip only the steps they originally introduced.
pub const TUTORIAL_V1_COUNT: usize = 6;
pub const TUTORIAL_V2_COUNT: usize = 18;
pub const TUTORIAL_VETERAN_LEVEL: u32 = 5;
/// An amount of money as the player reads it. Every stored amount is whole copper: 100 copper = 1 silver, 100 silver = 1 gold
/// (`COIN-DENOMINATIONS`). Zero parts are left out, and nothing is "0 copper".
pub fn money_text(copper: u32) -> String {
    let (gold, silver, copper) = (copper / 10_000, copper / 100 % 100, copper % 100);
    let mut parts = vec![];
    if gold > 0 {
        parts.push(format!("{gold} gold"));
    }
    if silver > 0 {
        parts.push(format!("{silver} silver"));
    }
    if copper > 0 || parts.is_empty() {
        parts.push(format!("{copper} copper"));
    }
    parts.join(" ")
}
/// The highest level a hero can reach. XP is not earned past it (`grant_xp`), the debug commands stop at it, and `levels.txt` is unchanged.
pub const MAX_LEVEL: u32 = 99;

impl Character {
    /// One-way migration for pre-tutorial saves: characters already past level 5 mark onboarding done so
    /// veterans aren't prompted, while brand-new or low-level characters keep every milestone.
    pub fn migrate_tutorial(&mut self) {
        // Version 1 added the first six steps, version 2 the other twelve: each step of the ladder marks its own ids done for a veteran
        // (above level 5) and never touches the ones from another version, so a hero who was in the middle of version 1 keeps their progress.
        let mark = |c: &mut Character, ids: &[&str]| {
            for &id in ids {
                if !c.tutorial_done.iter().any(|done| done == id) {
                    c.tutorial_done.push(id.to_string());
                }
            }
        };
        if self.tutorial_version == 0 {
            if self.level > TUTORIAL_VETERAN_LEVEL {
                mark(self, &TUTORIAL_MILESTONES[..TUTORIAL_V1_COUNT]);
            }
            self.tutorial_version = 1;
        }
        if self.tutorial_version == 1 {
            if self.level > TUTORIAL_VETERAN_LEVEL {
                mark(
                    self,
                    &TUTORIAL_MILESTONES[TUTORIAL_V1_COUNT..TUTORIAL_V2_COUNT],
                );
            }
            self.tutorial_version = 2;
        }
    }

    pub fn complete_tutorial(&mut self, id: &str) -> bool {
        if !TUTORIAL_MILESTONES.contains(&id) {
            return false;
        }
        self.tutorial_version = self.tutorial_version.max(2);
        if !self.tutorial_done.iter().any(|done| done == id) {
            self.tutorial_done.push(id.to_string());
        }
        true
    }

    pub fn reset_tutorial(&mut self) {
        self.tutorial_done.clear();
        self.tutorial_disabled = false;
        self.tutorial_version = self.tutorial_version.max(1);
    }
}
pub const RESURRECTION_SICKNESS_DURATION: f64 = 600.;
pub const RESURRECTION_SICKNESS_SCALE: f64 = 0.25;
/// Every mount uses the same 1.6× movement multiplier; its acquisition and permitted environment differ (docs/mounts.md).
pub struct MountDef {
    pub id: &'static str,
    pub name: &'static str,
    /// Character level needed to get it (buy, hatch or use its licence).
    pub level: u32,
    pub speed: f64,
}
pub const MOUNT_SPEED: f64 = 1.6;
pub const MOUNTS: [MountDef; 12] = [
    MountDef {
        id: "seahorse",
        name: "seahorse",
        level: 35,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "rocket",
        name: "Starflight Rocket",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "roseheart",
        name: "Roseheart Unicorn",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "sunwoven",
        name: "Sunwoven Stag",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "springtide",
        name: "Springtide Bunny",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "reindeer",
        name: "red-nosed reindeer",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "nightmare",
        name: "nightmare steed",
        level: 1,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "horse",
        name: "riding horse",
        level: 50,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "raptor",
        name: "raptor",
        level: 75,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "lizard",
        name: "lizard",
        level: 80,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "sabertooth",
        name: "sabertooth",
        level: 95,
        speed: MOUNT_SPEED,
    },
    MountDef {
        id: "gryphon",
        name: "gryphon",
        level: 95,
        speed: MOUNT_SPEED,
    },
];
pub fn mount_def(id: &str) -> Option<&'static MountDef> {
    MOUNTS.iter().find(|m| m.id == id)
}
pub fn mount_speed(id: &str) -> Option<f64> {
    mount_def(id).map(|m| m.speed)
}
#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SparkTravel {
    pub destination: String,
    pub stops: Vec<String>,
    pub points: Vec<SparkPoint>,
    pub next: usize,
}
#[derive(Clone, Debug, Deserialize, Serialize)]
pub struct SparkPoint {
    pub zone: usize,
    pub x: f64,
    pub y: f64,
    pub stop: Option<String>,
}
impl Character {
    /// A hired mercenary: this class and level with the class's starter gear and a few potions, every stat point in the
    /// class's main stat (a quarter in stamina). It is never saved and has no account.
    pub fn mercenary(class: Class, level: u32, name: &str) -> Self {
        let look = Look {
            name: name.into(),
            class,
            ..Look::default()
        };
        let mut c = Character {
            id: uuid::Uuid::new_v4().to_string(),
            hp: class.health(),
            health_curve_version: 1,
            resource: None,
            look,
            x: 0.,
            y: 0.,
            level,
            xp: 0,
            rested: Default::default(),
            festival_spirit: Default::default(),
            played_secs: 0.,
            fishing: FishingLog::default(),
            gold: 0,
            kills: 0,
            quests: vec![],
            abandoned_quests: vec![],
            seasonal_claims: Default::default(),
            seasonal_started: Default::default(),
            seasonal_rolls: Default::default(),
            inventory: vec![],
            equipment: Default::default(),
            wardrobe: Default::default(),
            gear_instances: vec![],
            enchanting: Default::default(),
            blacksmithing: Default::default(),
            alchemy: Default::default(),
            alchemy_health: 0.,
            next_gear_id: 1,
            bags: vec![],
            attributes: Attributes::default(),
            stat_budget_floor: 0,
            stat_resets: 0,
            zone: 0,
            friends: vec![],
            potion_ready: 0,
            meal_ready: 0,
            explored: vec![],
            cutscenes: vec![],
            achievements: Default::default(),
            gm: false,
            gm_island_backup: None,
            party_points: 0,
            travel_stops: vec![],
            spark_travel: None,
            mount_owned: false,
            mounts: vec![],
            mount: String::new(),
            mounted: false,
            rebirth_tiers: [0; 5],
            mount_tint: 0,
            starters_granted: vec![],
            bank: Default::default(),
            corpse: None,
            ghost: false,
            resurrection_sickness: 0.,
            tutorial_done: vec![],
            tutorial_disabled: false,
            tutorial_version: 2,
            quest_items_version: 1,
            landing: false,
        };
        c.seed_inventory();
        if let Some(piece) = crate::items::ITEMS
            .iter()
            .filter(|i| {
                i.kind == "cloak"
                    && i.rarity == "uncommon"
                    && i.source.is_none()
                    && !i.id.ends_with("_b")
                    && !i.id.ends_with("_c")
                    && !i
                        .variant
                        .as_deref()
                        .is_some_and(|v| v.starts_with("bespoke_"))
                    && i.required_level <= level
            })
            .max_by_key(|i| i.required_level)
        {
            c.add_item(&piece.id, 1);
            c.equipment.insert("cloak".into(), piece.id.clone());
            c.sync_look();
        }
        // The best potions the mercenary's level allows: health for everyone, mana for casters.
        if let Some(i) = crate::items::best_tier("health_potion", level) {
            c.add_item(&i.id, 3);
        }
        if class.resource_type() == "mana"
            && let Some(i) = crate::items::best_tier("mana_potion", level)
        {
            c.add_item(&i.id, 3);
        }
        // Use the player's recommended spread, including the starter equipment and level-appropriate cloak.
        // The old fixed 75% damage-stat spread out-damaged geared players.
        let _ = c.allocate_recommended();
        c.hp = c.max_hp();
        c.reset_resource();
        c
    }
}

// Monster damage rises far faster than the old linear player health formula. Keep the old
// formula as the stat/gear baseline and grow its result with level. A saved character's current
// health is migrated proportionally on load, so reconnecting does not leave them almost dead.
const PLAYER_HEALTH_CURVE: &[(u32, f64)] = &[
    (1, 1.0),
    (10, 1.0),
    (15, 1.5),
    (20, 3.0),
    (30, 4.0),
    (40, 5.0),
    (50, 8.0),
    (60, 11.0),
    (70, 14.0),
    (80, 18.0),
    (90, 20.0),
    (99, 36.0),
];

pub(crate) fn interpolate_level_scale(points: &[(u32, f64)], level: u32) -> f64 {
    let upper = points
        .partition_point(|(at, _)| *at < level)
        .min(points.len() - 1);
    if upper == 0 {
        return points[0].1;
    }
    let (lo_level, lo) = points[upper - 1];
    let (hi_level, hi) = points[upper];
    let fraction = (level.saturating_sub(lo_level) as f64 / (hi_level - lo_level) as f64).min(1.);
    lo + (hi - lo) * fraction
}

fn player_health_scale(level: u32) -> f64 {
    interpolate_level_scale(PLAYER_HEALTH_CURVE, level)
}
/// Every zone is cut into this many cells a side for the fog of war: nine spots to uncover per map.
pub const FOG_GRID: usize = 3;
/// Permanently trained points. Base class combat values stay unchanged until trained.
#[derive(Clone, Debug, Default, Deserialize, Serialize, PartialEq)]
#[serde(default)]
pub struct Attributes {
    pub strength: u32,
    pub agility: u32,
    pub intellect: u32,
    pub stamina: u32,
    pub dexterity: u32,
    pub accuracy: u32,
}
/// XP to go from level L to L+1, for levels 1..=98, from world/levels.txt.
static LEVEL_XP: std::sync::LazyLock<Vec<u32>> = std::sync::LazyLock::new(|| {
    serde_json::from_str(include_str!("../../world/levels.txt")).expect("valid level table")
});
/// XP a character needs to go from `level` to the next. Past the end of the table each level adds what the last
/// one did, so nothing breaks above 98.
pub fn xp_to_level(level: u32) -> u32 {
    let table = &*LEVEL_XP;
    let level = level.max(1) as usize;
    match table.get(level - 1) {
        Some(need) => *need,
        None => {
            let last = table.len();
            let step = table[last - 1] - table[last - 2];
            table[last - 1] + step * (level - last) as u32
        }
    }
}
/// XP an enemy of `level` pays: 45 + 5 per level, so a same-level kill is half a level at level 1 and a fraction of a
/// percent at level 98.
pub fn enemy_xp(level: u32) -> u32 {
    45 + 5 * level.max(1)
}
pub const XP_LEVEL_MIN_GAP: i64 = -7;
pub const XP_LEVEL_RATES: [u32; 13] = [30, 40, 50, 60, 70, 80, 90, 100, 103, 106, 109, 112, 115];

/// Scale a quest or kill's base XP by its level relative to the recipient.
/// Round to the nearest XP and keep at least one XP for a positive reward.
pub fn level_adjusted_xp(base: u32, recipient_level: u32, reward_level: u32) -> u32 {
    if base == 0 {
        return 0;
    }
    let gap = i64::from(reward_level) - i64::from(recipient_level);
    let index = (gap - XP_LEVEL_MIN_GAP).clamp(0, XP_LEVEL_RATES.len() as i64 - 1) as usize;
    let scaled = (u64::from(base) * u64::from(XP_LEVEL_RATES[index]) + 50) / 100;
    scaled.clamp(1, u64::from(u32::MAX)) as u32
}

impl Character {
    pub fn stat_scale(&self) -> f64 {
        if self.resurrection_sickness > 0. {
            RESURRECTION_SICKNESS_SCALE
        } else {
            1.
        }
    }
    pub fn max_resource(&self) -> f64 {
        let base = if self.look.class.resource_type() == "mana" {
            (100.
                + self.level.saturating_sub(1) as f64 * 10.
                + self.unscaled_effective_attributes().intellect as f64 * 5.)
                * self.stat_scale()
        } else {
            100.
        };
        base * (1. + self.set_stat_bonus("resource"))
    }
    pub fn resource(&self) -> f64 {
        self.resource
            .unwrap_or_else(|| {
                if self.look.class == Class::Warrior {
                    0.
                } else {
                    self.max_resource()
                }
            })
            .clamp(0., self.max_resource())
    }
    /// Migrates the single horse flag to the mount set, drops unknown and repeated IDs, keeps the selection valid
    /// and the legacy flag in step. Safe to run on every load.
    pub fn normalize_mounts(&mut self) {
        if self.mount_owned && self.mounts.is_empty() {
            self.mounts.push("horse".into());
        }
        let mut seen = std::collections::HashSet::new();
        self.mounts
            .retain(|m| mount_speed(m).is_some() && seen.insert(m.clone()));
        if !self.mounts.contains(&self.mount) {
            self.mount = self.mounts.first().cloned().unwrap_or_default();
        }
        self.mount_owned = !self.mounts.is_empty();
        if !self.mount_owned {
            self.mounted = false;
        }
    }
    pub fn owns_mount(&self, id: &str) -> bool {
        self.mounts.iter().any(|m| m == id)
    }
    /// Adds a mount; it becomes the selected one only if it is the first. False for an unknown or owned mount.
    pub fn grant_mount(&mut self, id: &str) -> bool {
        if mount_speed(id).is_none() || self.owns_mount(id) {
            return false;
        }
        self.mounts.push(id.into());
        if self.mount.is_empty() {
            self.mount = id.into();
        }
        self.mount_owned = true;
        true
    }
    /// Picks the mount the mount key summons. Refused, with no change, for one the character does not own.
    pub fn select_mount(&mut self, id: &str) -> Result<(), String> {
        if !self.owns_mount(id) {
            return Err("You do not own that mount.".into());
        }
        self.mount = id.into();
        Ok(())
    }
    /// Travel speed multiplier while riding the selected mount.
    pub fn mount_speed(&self) -> f64 {
        mount_speed(&self.mount).unwrap_or(1.)
    }
    pub fn change_resource(&mut self, amount: f64) {
        self.resource = Some((self.resource() + amount).clamp(0., self.max_resource()));
    }
    pub fn reset_resource(&mut self) {
        self.resource = Some(if self.look.class == Class::Warrior {
            0.
        } else {
            self.max_resource()
        });
    }
    pub fn max_hp(&self) -> f64 {
        self.legacy_max_hp()
            * player_health_scale(self.level)
            * (1. + self.set_stat_bonus("health"))
            * (1. + self.alchemy_health)
            * self.stat_scale()
    }
    pub fn legacy_max_hp(&self) -> f64 {
        self.look.class.health()
            + self.level.saturating_sub(1) as f64 * 20.
            + self.unscaled_effective_attributes().stamina as f64 * 8.
    }
    pub fn stat_points(&self) -> u32 {
        let a = &self.attributes;
        self.level
            .saturating_sub(1)
            .saturating_mul(3)
            .max(self.stat_budget_floor)
            .saturating_sub(
                a.strength
                    .saturating_add(a.agility)
                    .saturating_add(a.intellect)
                    .saturating_add(a.stamina)
                    .saturating_add(a.dexterity)
                    .saturating_add(a.accuracy),
            )
    }
    pub fn trained_points(&self) -> u32 {
        let a = &self.attributes;
        a.strength
            .saturating_add(a.agility)
            .saturating_add(a.intellect)
            .saturating_add(a.stamina)
            .saturating_add(a.dexterity)
            .saturating_add(a.accuracy)
    }
    /// A level-scaled service, with each prior reset adding one base price (up to 5x).
    pub fn stat_reset_price(&self) -> u32 {
        let price = 5_000_u32
            .saturating_add(50_u32.saturating_mul(self.level.saturating_mul(self.level)))
            .saturating_mul(self.stat_resets.saturating_add(1).min(5));
        crate::perks::minus_percent(price, self.rebirth_reset_percent())
    }
    pub fn reset_trained_stats(&mut self) -> Result<u32, String> {
        if self.hp <= 0. {
            return Err("You cannot reset stats while defeated.".into());
        }
        if self.mounted {
            return Err("Dismount before resetting stats.".into());
        }
        if self.trained_points() == 0 {
            return Err("You have no trained points to reset.".into());
        }
        let price = self.stat_reset_price();
        if self.gold < price {
            return Err(format!(
                "You need {} to reset your stats.",
                money_text(price)
            ));
        }
        let refunded = self.trained_points();
        self.gold -= price;
        self.stat_budget_floor = self.stat_budget_floor.max(refunded);
        self.attributes = Attributes::default();
        self.stat_resets = self.stat_resets.saturating_add(1);
        self.hp = self.hp.min(self.max_hp());
        self.resource = Some(self.resource());
        Ok(refunded)
    }
    pub fn allocate_stat(&mut self, stat: &str) -> Result<(), &'static str> {
        if self.hp <= 0. {
            return Err("You cannot train stats while defeated.");
        }
        if self.stat_points() == 0 {
            return Err("Level up to earn more stat points.");
        }
        if (stat == "accuracy" && self.attributes.accuracy >= 20)
            || (stat == "dexterity" && self.attributes.dexterity >= 70)
        {
            return Err("That stat has reached its maximum. Choose another stat.");
        }
        let value = match stat {
            "strength" => &mut self.attributes.strength,
            "agility" => &mut self.attributes.agility,
            "intellect" => &mut self.attributes.intellect,
            "stamina" => &mut self.attributes.stamina,
            "dexterity" => &mut self.attributes.dexterity,
            "accuracy" => &mut self.attributes.accuracy,
            _ => return Err("Unknown stat."),
        };
        *value += 1;
        if stat == "stamina" {
            self.hp = (self.hp + 8.).min(self.max_hp());
        }
        Ok(())
    }
    /// Spend only unallocated points toward the class's effective-stat spread.
    pub fn allocate_recommended(&mut self) -> Result<Attributes, &'static str> {
        if self.hp <= 0. {
            return Err("You cannot train stats while defeated.");
        }
        let points = self.stat_points();
        if points == 0 {
            return Err("You have no stat points to spend.");
        }
        let weights: [u32; 6] = match self.look.class {
            Class::Warrior => [40, 5, 0, 30, 10, 15],
            Class::Mage => [0, 5, 45, 25, 10, 15],
            Class::Assassin => [10, 40, 0, 20, 15, 15],
            Class::Priest => [0, 5, 45, 30, 5, 15],
            Class::Hunter => [5, 40, 0, 25, 15, 15],
        };
        let names = [
            "strength",
            "agility",
            "intellect",
            "stamina",
            "dexterity",
            "accuracy",
        ];
        let before = self.attributes.clone();
        let mut next = self.clone();
        for _ in 0..points {
            let effective = next.unscaled_effective_attributes();
            let values = [
                effective.strength,
                effective.agility,
                effective.intellect,
                effective.stamina,
                effective.dexterity,
                effective.accuracy,
            ];
            let trained = &next.attributes;
            let total = values.iter().copied().sum::<u32>() + next.stat_points();
            let best = (0..names.len())
                .filter(|&i| weights[i] > 0)
                .filter(|&i| i != 4 || (trained.dexterity < 70 && effective.dexterity < 70))
                .filter(|&i| i != 5 || (trained.accuracy < 20 && effective.accuracy < 20))
                .max_by(|&a, &b| {
                    let score = |i| total as i64 * weights[i] as i64 - values[i] as i64 * 100;
                    score(a)
                        .cmp(&score(b))
                        .then_with(|| weights[a].cmp(&weights[b]))
                        .then_with(|| b.cmp(&a))
                })
                .ok_or("No recommended stat can accept another point.")?;
            next.allocate_stat(names[best])?;
        }
        let after = &next.attributes;
        let spent = Attributes {
            strength: after.strength - before.strength,
            agility: after.agility - before.agility,
            intellect: after.intellect - before.intellect,
            stamina: after.stamina - before.stamina,
            dexterity: after.dexterity - before.dexterity,
            accuracy: after.accuracy - before.accuracy,
        };
        *self = next;
        Ok(spent)
    }
    pub fn crit_chance(&self) -> f64 {
        ((if self.look.class == Class::Assassin {
            0.28
        } else {
            0.14
        }) + self.unscaled_effective_attributes().agility as f64 * 0.005)
            .min(0.60)
            * self.stat_scale()
    }
    pub fn cooldown_multiplier(&self) -> f64 {
        1. - (self.effective_attributes().intellect as f64 * 0.01).min(0.30)
    }
    pub fn dodge_chance(&self) -> f64 {
        (self.unscaled_effective_attributes().dexterity as f64 * 0.005).min(0.35)
            * self.stat_scale()
    }
    pub fn hit_chance(&self) -> f64 {
        (0.90 + self.effective_attributes().accuracy as f64 * 0.005).min(1.)
    }
    pub fn attack_cooldown(&self) -> f64 {
        (self.look.class.cooldown() * self.cooldown_multiplier()).max(self.look.class.duration())
    }
    pub fn xp_need(&self) -> u32 {
        xp_to_level(self.level)
    }
    /// Marks the map cell under the character as seen; true when it was new.
    #[cfg(test)]
    pub fn explore(&mut self, size: u32) -> bool {
        self.explore_in(self.zone, size)
    }
    /// The same for zone `zone` (a private dungeon copy marks its template's fog).
    pub fn explore_in(&mut self, zone: usize, size: u32) -> bool {
        let cell = |v: f64| {
            ((v / size as f64 * FOG_GRID as f64).floor().max(0.) as usize).min(FOG_GRID - 1)
        };
        let bit = 1u16 << (cell(self.y) * FOG_GRID + cell(self.x));
        if self.explored.len() <= zone {
            self.explored.resize(zone + 1, 0);
        }
        let fresh = self.explored[zone] & bit == 0;
        self.explored[zone] |= bit;
        fresh
    }
    pub fn point(&self) -> Point {
        Point {
            x: self.x,
            y: self.y,
        }
    }
    /// True at the highest level: XP stops counting there.
    pub fn at_max_level(&self) -> bool {
        self.level >= MAX_LEVEL
    }
    pub fn grant_xp(&mut self, xp: u32) -> u32 {
        if self.at_max_level() {
            self.xp = 0;
            return 0;
        }
        self.xp = self.xp.saturating_add(xp);
        let mut levels = 0;
        while self.xp >= self.xp_need() && self.level < MAX_LEVEL {
            self.xp -= self.xp_need();
            self.level += 1;
            self.hp = self.max_hp();
            if self.look.class.resource_type() == "mana" {
                self.reset_resource();
            }
            levels += 1;
        }
        if self.at_max_level() {
            self.xp = 0;
        }
        levels
    }
    /// One-way load migration: a save above the cap (only debug commands could get one there) comes down to it.
    pub fn clamp_level(&mut self) {
        if self.level > MAX_LEVEL {
            self.level = MAX_LEVEL;
            self.xp = 0;
            self.hp = self.hp.min(self.max_hp());
        }
    }

    pub(crate) fn quest_slots_left(&self) -> usize {
        const ACTIVE_QUEST_LIMIT: usize = 20;
        ACTIVE_QUEST_LIMIT.saturating_sub(self.quests.iter().filter(|quest| !quest.claimed).count())
    }
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct QuestProgress {
    pub id: String,
    pub counts: Vec<u32>,
    pub claimed: bool,
    pub completions: u32,
}

#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Quest {
    pub id: String,
    pub title: String,
    pub npc: String,
    pub requires: Option<String>,
    pub repeatable: bool,
    /// Recommended character level, used to scale the authored XP at turn-in.
    pub level: u32,
    pub reward_xp: u32,
    pub reward_gold: u32,
    /// Guaranteed gear, granted atomically with XP and gold when there is bag space.
    #[serde(default)]
    pub reward_item: Option<String>,
    /// Optional class-specific choice, keyed by the serialized class name. A player may claim
    /// exactly one listed piece; the choice is checked again by the server at turn-in.
    #[serde(default)]
    pub reward_choices: std::collections::HashMap<String, Vec<String>>,
    /// A mount granted with the reward (an id in `MOUNTS`), once, when the quest is claimed.
    #[serde(default)]
    pub reward_mount: Option<String>,
    /// Shared kill objectives for living, nearby contributors to an elite fight.
    #[serde(default)]
    pub group: bool,
    /// How many fighters a group quest wants. Its giver rents mercenaries to fill a party up to this number.
    #[serde(default)]
    pub recommended_players: u32,
    pub objectives: Vec<QuestObjective>,
    /// A progression quest: it is accepted for the character by itself once they reach this level, so
    /// nobody has to be found to take it. The giver is still where it is handed in.
    #[serde(default)]
    pub auto_level: Option<u32>,
    /// The lowest character level that may take the quest; 0 lets anyone.
    #[serde(default)]
    pub min_level: u32,
    /// A rewardless direction to the next story giver, resolved when that chapter is accepted.
    #[serde(default)]
    pub handoff_to: Option<String>,
    /// Greenmeadow's landing quest: never handed out by level or by a giver, only when a new hero steps off the dock
    /// (`Map::dock`, world/landing.rs). It also carries `auto_level`, so no giver offers it and no one can accept it.
    #[serde(default)]
    pub landing: bool,
}
#[derive(Clone, Deserialize)]
pub struct QuestObjective {
    pub kind: String,
    pub target: String,
    pub count: u32,
    /// For a `bring` objective that asks for a quest-only item: the chance (0.30 to 0.80) that a kill of one of its monsters drops it.
    #[serde(default, rename = "dropChance")]
    pub drop_chance: Option<f64>,
}
/// What the bag holds towards a `bring` objective: the target item, plus the ordinary material a quest-only item is made from
/// (`QUEST-ITEM-DROPS`), so a hero's own slime gel counts even when no quest item dropped for them.
fn bring_have(character: &Character, target: &str) -> u32 {
    let extra = crate::items::item(target)
        .and_then(|i| i.quest_material.as_deref())
        .map_or(0, |m| character.quantity(m));
    character.quantity(target).saturating_add(extra)
}
impl Quest {
    /// The level of an arena gauntlet quest (`docs/arena-quests.md`): its one objective is `gauntlet` with the target
    /// `L<level>`, and the count is the number of fights.
    pub fn gauntlet_level(&self) -> Option<u32> {
        self.objectives
            .iter()
            .find(|o| o.kind == "gauntlet")
            .and_then(|o| o.target.strip_prefix('L')?.parse().ok())
    }
    /// Whether any objective asks the player to hand in items ("bring").
    pub fn has_bring(&self) -> bool {
        self.objectives.iter().any(|o| o.kind == "bring")
    }
    /// "bring" objectives count what the bag holds right now (up to the count), so selling or dropping an item
    /// takes its progress back and an item collected before accepting the quest already counts.
    pub fn sync_bring(&self, character: &mut Character) {
        let Some(at) = character
            .quests
            .iter()
            .position(|q| q.id == self.id && !q.claimed)
        else {
            return;
        };
        for (i, o) in self.objectives.iter().enumerate() {
            if o.kind == "bring" {
                let have = bring_have(character, &o.target).min(o.count);
                let counts = &mut character.quests[at].counts;
                if counts.len() <= i {
                    counts.resize(i + 1, 0);
                }
                counts[i] = have;
            }
        }
    }
    /// Takes the handed-in items out of the bag; call only after `ready` agreed.
    pub fn take_bring(&self, character: &mut Character) {
        for o in self.objectives.iter().filter(|o| o.kind == "bring") {
            // The quest item goes first; what it lacks is made up from the ordinary material it comes from (`bring_have`).
            let mut owed = o.count;
            let sources = std::iter::once(o.target.clone())
                .chain(crate::items::item(&o.target).and_then(|i| i.quest_material.clone()));
            for id in sources {
                if let Some(stack) = character.inventory.iter_mut().find(|s| s.item == id) {
                    let used = stack.quantity.min(owed);
                    stack.quantity -= used;
                    owed -= used;
                }
            }
        }
        character.inventory.retain(|s| s.quantity > 0);
    }
    /// The Empty Seat (Eldmarr's story: chapters `es_NN` and their `es_go_NN` directions) cannot be abandoned (owner, 2026-11-07).
    pub fn abandonable(&self) -> bool {
        !self.id.starts_with("es_")
    }
    pub fn unlocked(&self, character: &Character) -> bool {
        self.requires.as_ref().is_none_or(|id| {
            character
                .quests
                .iter()
                .any(|q| &q.id == id && q.completions > 0)
        })
    }
    pub fn ready(&self, progress: &QuestProgress) -> bool {
        !progress.claimed
            && self
                .objectives
                .iter()
                .enumerate()
                .all(|(i, o)| progress.counts.get(i).copied().unwrap_or(0) >= o.count)
    }
}

/// Marks `visit` objectives done for the places the character stands in (a place's `id` is the objective's target).
/// Returns the names of the places just reached for the first time.
pub fn sync_visits(character: &mut Character, maps: &[Map]) -> Vec<String> {
    let mut reached = Vec::new();
    let Some(map) = maps.get(character.zone).filter(|m| !m.places.is_empty()) else {
        return reached;
    };
    let here = character.point();
    for i in 0..character.quests.len() {
        if character.quests[i].claimed {
            continue;
        }
        let Some(quest) = map.quests.iter().find(|q| q.id == character.quests[i].id) else {
            continue;
        };
        for (n, objective) in quest.objectives.iter().enumerate() {
            if objective.kind != "visit" {
                continue;
            }
            let Some(place) = map.places.iter().find(|p| p.id == objective.target) else {
                continue;
            };
            if here.distance(Point {
                x: place.x,
                y: place.y,
            }) > place.r
            {
                continue;
            }
            let counts = &mut character.quests[i].counts;
            if counts.len() <= n {
                counts.resize(n + 1, 0);
            }
            if counts[n] < objective.count {
                counts[n] = objective.count;
                reached.push(place.name.clone());
            }
        }
    }
    reached
}

/// Accepts every progression quest the character has reached the level for and marks "reach" objectives
/// done for the zone they stand in or have already explored. Returns the titles of the quests that
/// just arrived. Cheap enough for every tick: it only walks the quest list.
pub fn sync_progression(character: &mut Character, maps: &[Map]) -> Vec<String> {
    let mut arrived = Vec::new();
    let room = character.quest_slots_left();
    for quest in maps.iter().flat_map(|m| &m.quests) {
        if arrived.len() == room {
            break;
        }
        if quest
            .auto_level
            .is_some_and(|level| character.level >= level)
            && !quest.landing
            && quest.unlocked(character)
            && !character.abandoned_quests.contains(&quest.id)
            && !character.quests.iter().any(|q| q.id == quest.id)
            && !quest
                .handoff_to
                .as_ref()
                .is_some_and(|id| character.quests.iter().any(|p| &p.id == id))
        {
            character.quests.push(QuestProgress {
                id: quest.id.clone(),
                counts: vec![0; quest.objectives.len()],
                claimed: false,
                completions: 0,
            });
            arrived.push(quest.title.clone());
        }
    }
    // Keep a handoff until the next chapter is actually accepted, including below its level gate.
    let resolved: Vec<_> = maps
        .iter()
        .flat_map(|m| &m.quests)
        .filter(|q| {
            q.handoff_to
                .as_ref()
                .is_some_and(|id| character.quests.iter().any(|p| &p.id == id))
        })
        .map(|q| q.id.as_str())
        .collect();
    for p in &mut character.quests {
        if !p.claimed && resolved.contains(&p.id.as_str()) {
            p.claimed = true;
            p.completions = 1;
            p.counts.fill(1);
        }
    }
    let here = character.zone;
    for i in 0..character.quests.len() {
        if character.quests[i].claimed {
            continue;
        }
        let Some(quest) = maps
            .iter()
            .flat_map(|m| &m.quests)
            .find(|q| q.id == character.quests[i].id)
        else {
            continue;
        };
        for (n, objective) in quest.objectives.iter().enumerate() {
            if objective.kind != "reach" {
                continue;
            }
            let Some(zone) = maps.iter().position(|m| m.name == objective.target) else {
                continue;
            };
            let been = zone == here || character.explored.get(zone).is_some_and(|&seen| seen != 0);
            let counts = &mut character.quests[i].counts;
            if counts.len() <= n {
                counts.resize(n + 1, 0);
            }
            if been {
                counts[n] = objective.count;
            }
        }
    }
    arrived
}

pub fn quest_progress(character: &mut Character, quests: &[Quest], kind: &str, target: &str) {
    for progress in character.quests.iter_mut().filter(|q| !q.claimed) {
        let Some(quest) = quests.iter().find(|q| q.id == progress.id) else {
            continue;
        };
        for (i, objective) in quest.objectives.iter().enumerate() {
            let matches = objective.target == target
                || objective.target == "any"
                || (objective.target == "slime"
                    && ["green", "blue", "pink", "yellow"].contains(&target));
            if objective.kind == kind
                && matches
                && let Some(count) = progress.counts.get_mut(i)
            {
                *count = count.saturating_add(1).min(objective.count);
            }
        }
    }
}

#[derive(Debug, Deserialize)]
#[serde(tag = "type", rename_all = "snake_case", deny_unknown_fields)]
pub enum ClientMessage {
    Mine {
        id: u64,
    },
    Blacksmithing {
        request: crate::blacksmithing::Command,
    },
    Alchemy {
        request: crate::alchemy::Command,
    },
    PickFlower {
        id: u64,
    },
    Enchanting {
        request: crate::enchanting::Command,
    },
    Transmogrify {
        npc: String,
        changes: std::collections::BTreeMap<String, String>,
        /// A new hairstyle, free of charge.
        #[serde(default)]
        hair: Option<u8>,
        /// A new face, free of charge.
        #[serde(default)]
        face: Option<u8>,
    },
    Fish {
        #[serde(default)]
        auto_aim: bool,
    },
    ShopPresence {
        open: bool,
    },
    Join {
        version: u32,
        token: Option<String>,
        look: Option<Box<Look>>,
        /// A login session from /api (an account join). `character` picks one the account owns; without it `look` makes a new one.
        #[serde(default)]
        session: Option<String>,
        #[serde(default)]
        character: Option<String>,
        /// The client can inflate raw-deflate binary frames: snapshots then arrive compressed (`send_snapshot`).
        #[serde(default)]
        compress: bool,
    },
    Input {
        dx: f64,
        dy: f64,
    },
    Stop,
    Move {
        x: f64,
        y: f64,
    },
    Target {
        id: usize,
    },
    Attack {
        fx: f64,
        fy: f64,
    },
    Dash {
        dx: f64,
        dy: f64,
    },
    Skill {
        id: String,
        fx: f64,
        fy: f64,
    },
    UseItem {
        item: String,
        #[serde(default)]
        bag_slot: Option<usize>,
    },
    Mount {
        mounted: bool,
    },
    SelectMount {
        mount: String,
    },
    /// Chooses the mount coat tint earned by a rebirth tier (2 to 5), or 0 for the plain coat.
    SelectMountTint {
        tier: u32,
    },
    /// Reads the authoritative achievement catalog and this character's progress.
    Achievements,
    SelectTitle {
        achievement: String,
    },
    /// Asks whether a rebirth is possible now and what it would do; the answer carries the nonce `Rebirth` needs.
    RebirthPreview,
    Rebirth {
        nonce: String,
    },
    OpenChest {
        id: u64,
    },
    /// Reads the sign before a final boss (server/src/world/boss_signs.rs); `sign` is the boss's kind.
    SignRead {
        sign: String,
    },
    /// Names the loose gear copy the next `Equip` of its item should wear (every copy has a cell of its own).
    PreferCopy {
        copy: u64,
    },
    Equip {
        armor: Option<String>,
        weapon: Option<String>,
        #[serde(default)]
        slots: std::collections::BTreeMap<String, String>,
    },
    AllocateStat {
        stat: String,
    },
    AllocateRecommended,
    QuestAbandon {
        id: String,
    },
    QuestRestore {
        id: String,
    },
    Interact {
        npc: String,
        offer: Option<String>,
    },
    /// Manually resurrects a ghost within `CORPSE_RESURRECT_RANGE` of its corpse at half health.
    Resurrect,
    ShopOpen {
        npc: String,
    },
    BuyStock {
        npc: String,
        offer: String,
        quantity: u32,
    },
    SellBatch {
        npc: String,
        items: Vec<SaleLine>,
    },
    DiscardQuestItem {
        npc: String,
        item: String,
        quantity: u32,
    },
    BuyBack {
        npc: String,
        id: u64,
    },
    /// The bank (docs/bank.md, server/src/world/bank.rs). Each names the banker the window was opened with.
    Mail {
        npc: String,
        request: crate::mail::Request,
    },
    BankOpen {
        npc: String,
    },
    BankDeposit {
        npc: String,
        item: String,
        quantity: u32,
        /// One loose gear copy by id (then `quantity` is 1); without it the first loose copies go.
        #[serde(default)]
        copy: Option<u64>,
    },
    BankWithdraw {
        npc: String,
        item: String,
        quantity: u32,
        #[serde(default)]
        copy: Option<u64>,
    },
    BankGold {
        npc: String,
        deposit: bool,
        amount: u32,
    },
    BankExpand {
        npc: String,
    },
    Chat {
        text: String,
    },
    RaidCross {
        id: String,
    },
    /// Friends and parties (server/src/world/social.rs).
    Social {
        command: SocialCommand,
    },
    /// Two-player item and gold exchange (server/src/world/trade.rs).
    Trade {
        command: TradeCommand,
    },
    /// Consensual duels, open-world opt-in combat and private arena matches.
    Pvp {
        command: PvpCommand,
    },
    /// Asks for the read-only gear and stat sheet of a nearby character (server/src/world/inspect.rs).
    Inspect {
        id: String,
    },
    /// A vote on a party loot roll (server/src/world/rolls.rs).
    Roll {
        id: u64,
        choice: RollChoice,
    },
    Ping {
        nonce: u64,
    },
    Tutorial {
        command: TutorialCommand,
    },
    /// Test-server shortcuts (VALHALLA_TEST_COMMANDS=1); every other server refuses them.
    Debug {
        #[serde(default, rename = "ref")]
        reference: Option<u64>,
        command: DebugCommand,
    },
}

#[derive(Debug, Deserialize, Clone)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum TutorialCommand {
    Complete { id: String },
    Disable,
    Reset,
}

#[derive(Debug, Deserialize, Clone)]
#[serde(deny_unknown_fields)]
pub struct SaleLine {
    pub item: String,
    pub quantity: u32,
    #[serde(default)]
    pub copy: Option<u64>,
}

/// A target is the character id (from the friends list, the online list or an invite), or else a name that
/// must match exactly one online player.
/// What a party member says about a piece of gear that dropped: need it (to wear it), want it for the gold, or pass.
#[derive(Debug, Deserialize, serde::Serialize, Clone, Copy, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum RollChoice {
    Need,
    Greed,
    Pass,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum SocialCommand {
    Refresh,
    Who,
    /// How long this character has been online: answered with one `played` packet.
    Played,
    FriendRequest {
        id: Option<String>,
        name: Option<String>,
    },
    FriendAccept {
        id: String,
    },
    FriendDecline {
        id: String,
    },
    FriendRemove {
        id: String,
    },
    PartyInvite {
        id: Option<String>,
        name: Option<String>,
    },
    PartyAccept {
        id: String,
    },
    PartyDecline {
        id: String,
    },
    SummonAccept {
        id: String,
    },
    SummonDecline {
        id: String,
    },
    PartyLeave,
    PartyKick {
        id: String,
    },
    PartyPromote {
        id: String,
    },
    /// The leader turns the party into a raid (up to ten members) or back into a party of five.
    PartyRaid {
        on: bool,
    },
    PartyChat {
        text: String,
    },
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum TradeCommand {
    Request {
        id: String,
    },
    Accept {
        id: String,
    },
    Decline {
        id: String,
    },
    Offer {
        items: Vec<crate::items::ItemStack>,
        gold: u32,
    },
    OfferCopies {
        items: Vec<crate::items::ItemStack>,
        copies: Vec<u64>,
        gold: u32,
    },
    Confirm,
    Cancel,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum PvpCommand {
    Flag { enabled: bool },
    DuelRequest { id: String },
    DuelAccept { id: String },
    DuelDecline { id: String },
    DuelCancel,
    ArenaQueue { size: usize },
    ArenaLeave,
    ArenaTarget { id: String },
    Attack { id: String },
    Refresh,
}

#[derive(Debug, Deserialize)]
#[serde(tag = "op", rename_all = "snake_case", deny_unknown_fields)]
pub enum DebugCommand {
    SeasonTime {
        unix: Option<u64>,
    },
    SetLevel {
        level: u32,
    },
    GiveXp {
        amount: u32,
    },
    /// Sets the rebirth counts of the character (test worlds only), to look at or exercise a perk without playing for it.
    SetRebirth {
        tiers: [u32; 5],
    },
    GiveMount {
        mount: String,
    },
    SetGold {
        gold: u32,
    },
    SetResource {
        amount: f64,
    },
    SetHp {
        hp: f64,
    },
    Die,
    ResetStats,
    ResetCooldowns,
    /// Set a shared world hour, or resume a frozen private clock from its current hour.
    SetTime {
        hour: Option<f64>,
        #[serde(default)]
        freeze: bool,
    },
    SetWeather {
        kind: String,
        intensity: Option<String>,
    },
    /// Uncovers every cell of every zone, so tests of the maps and the ground need not walk them all.
    ExploreAll,
    /// Lets this session play the crossing cutscenes on a test server, where they are off unless asked for (`World::cutscene_opt_in`).
    EnableCutscenes,
    SetGodMode {
        enabled: bool,
    },
    /// GM-only visibility. Private test commands cannot grant it to normal characters.
    Visibility {
        mode: String,
    },
    /// Test shortcut: puts a treasure chest `distance` tiles in front of the player (a random placed tile when absent).
    SpawnChest {
        #[serde(default)]
        distance: Option<f64>,
    },
    Teleport {
        zone: usize,
        x: f64,
        y: f64,
    },
    /// Teleports to the online player with this name (a game master's `/goto`).
    Goto {
        name: String,
    },
    GiveItem {
        item: String,
        quantity: u32,
        #[serde(default)]
        force: bool,
    },
    TakeItem {
        item: String,
        quantity: u32,
    },
    DropItem {
        item: String,
        quantity: u32,
    },
    Quest {
        id: String,
        action: QuestDebug,
    },
    KillEnemy {
        id: usize,
    },
    RespawnEnemy {
        id: usize,
    },
    /// Puts an enemy of this kind at (x, y) in the player's zone, on the nearest free ground. It reuses a dead enemy of
    /// that kind when there is one (else the first living one), at `level` (default: the kind's own level, no random spread).
    SpawnEnemy {
        kind: String,
        x: f64,
        y: f64,
        #[serde(default)]
        level: Option<u32>,
    },
    SummonKing,
    /// The game master's test menu (`world/gm_test.rs`): the dungeons, the gauntlet quest levels and the current tuning.
    GmTestInfo,
    /// Strictly GM-only island services. Mutations require the relevant nearby NPC.
    GmIsland {
        action: String,
        #[serde(default)]
        npc: Option<String>,
        #[serde(default)]
        kind: Option<String>,
        #[serde(default)]
        level: Option<u32>,
        #[serde(default)]
        class: Option<Class>,
        #[serde(default)]
        gear: Option<String>,
        #[serde(default)]
        count: Option<u32>,
    },
    /// GM-only activity history. Never included in normal snapshots.
    GmActivity {
        #[serde(default)]
        before: Option<i64>,
        #[serde(default)]
        query: String,
        #[serde(default)]
        category: String,
        #[serde(default)]
        warnings: bool,
    },
    /// Enters a copy of a dungeon at its door, its final boss or a pack, optionally at the dungeon's level, in a full
    /// gear set (`green`, `blue`, `purple`) and with four hired fighters.
    GmDungeonEnter {
        zone: usize,
        at: String,
        #[serde(default)]
        pack: usize,
        #[serde(default)]
        level: bool,
        #[serde(default)]
        gear: Option<String>,
        #[serde(default)]
        mercs: bool,
    },
    /// Resets the dungeon copy the game master stands in, without leaving it.
    GmDungeonReset,
    /// `status` shows the enrage clocks of the bosses in this copy, `skip` moves them to their enrage start.
    GmEnrage {
        action: String,
    },
    /// Starts an arena gauntlet at a quest level without the quest, at fight 1 to 5.
    GmGauntlet {
        level: u32,
        fight: usize,
    },
    /// Sets one test multiplier (`pack_damage`, `boss_health`, `enrage_start`, `opponent_health`, `opponent_damage`) for
    /// this dungeon copy or gauntlet run, or `reset` clears them. In memory only.
    GmTune {
        key: String,
        #[serde(default)]
        value: f64,
    },
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum QuestDebug {
    Accept,
    Complete,
    Claim,
    Finish,
    Reset,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum FishingSurface {
    Water,
    Seafoam,
    JungleWater,
    YearSpringPool,
    FrostwakeFrozenPool,
    JadePool,
    LapisOasis,
    Lava,
    EwLava,
    Void,
    #[default]
    #[serde(other)]
    Other,
}
/// Object kinds drawn lower than a person's chest (under 80 px, measured by tests/tools/object-heights.cjs). They stop
/// walking but not sight or shots. Walls and water stay out of the list whatever their height; an unlisted kind blocks.
static LOW_OBJECTS: std::sync::LazyLock<std::collections::HashSet<String>> =
    std::sync::LazyLock::new(|| {
        serde_json::from_str(include_str!("../../world/low-objects.txt")).expect("low objects")
    });
#[derive(Deserialize)]
struct RawObstacle {
    #[serde(default)]
    kind: String,
    x: f64,
    y: f64,
    r: f64,
    #[serde(default)]
    width: f64,
    #[serde(default)]
    depth: f64,
}
impl From<RawObstacle> for Obstacle {
    fn from(o: RawObstacle) -> Self {
        use serde::de::{IntoDeserializer, value::Error};
        let kind = IntoDeserializer::<Error>::into_deserializer(o.kind.as_str());
        Obstacle {
            surface: FishingSurface::deserialize(kind).unwrap_or_default(),
            low: LOW_OBJECTS.contains(&o.kind),
            x: o.x,
            y: o.y,
            r: o.r,
            width: o.width,
            depth: o.depth,
        }
    }
}
#[derive(Clone, Deserialize)]
#[serde(from = "RawObstacle")]
pub struct Obstacle {
    pub surface: FishingSurface,
    /// Low scenery: solid to walk into, but seen and shot over.
    pub low: bool,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub width: f64,
    pub depth: f64,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct Offer {
    pub id: String,
    pub label: String,
    pub cost: u32,
    #[serde(default)]
    pub heal: f64,
    #[serde(default)]
    pub gear: bool,
    #[serde(default)]
    pub bag: Option<String>,
    /// An item the offer sells.
    #[serde(default)]
    pub item: Option<String>,
    /// A mercenary the offer rents: a class name, or "dismiss" to send them all away (see world/mercs.rs).
    #[serde(default)]
    pub merc: Option<String>,
    /// A mercenary offer that needs no quest: it only asks for gold and a free seat in a party of five (the Meeting Stone).
    #[serde(default)]
    pub open: bool,
    /// A mercenary offer that hires every free seat of a raid group (the quartermaster at a raid door): no quest, the
    /// usual price each, and the fighters follow only into the raid.
    #[serde(default)]
    pub raid: bool,
    /// Sells the best tier of the item's family for the buyer's level, at that tier's price (consumables, cloaks and green weapons).
    #[serde(default)]
    pub tiered: bool,
    /// Sells this mount (an id in `MOUNTS`) once the buyer has its level and the gold, and, when `needs` names an
    /// item (the Gryphon Egg), the item too, which is used up.
    #[serde(default)]
    pub mount: Option<String>,
    #[serde(default)]
    pub needs: Option<String>,
}
#[derive(Clone, Deserialize, Serialize)]
pub struct Npc {
    pub id: String,
    pub name: String,
    pub role: String,
    pub x: f64,
    pub y: f64,
    pub dialogue: String,
    pub offers: Vec<Offer>,
    #[serde(default)]
    pub art: Option<String>,
    #[serde(default)]
    pub buys: bool,
    #[serde(default, rename = "travelStop")]
    pub travel_stop: Option<String>,
    #[serde(default, rename = "travelLinks")]
    pub travel_links: Vec<String>,
    /// A closed loop of waypoints the NPC walks, at `speed` tiles per second, standing `pause` seconds at each corner.
    /// Empty means it stays at (x, y). The position is a pure function of the world clock (plus `phase` seconds),
    /// so the server and every client agree on it without any message.
    #[serde(default, skip_serializing)]
    pub route: Vec<[f64; 2]>,
    #[serde(default, skip_serializing)]
    pub speed: f64,
    #[serde(default, skip_serializing)]
    pub pause: f64,
    #[serde(default, skip_serializing)]
    pub phase: f64,
    /// A stranded person who joins whoever speaks to them while their escort quest is active (see world/escort.rs).
    #[serde(default, skip_serializing)]
    pub escort: Option<EscortDef>,
}
/// How an escortable NPC travels: who they are, how tough, the walked route (free of obstacles) and where ambushers wake.
#[derive(Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EscortDef {
    /// The quest whose escort objective this person serves.
    pub quest: String,
    pub class: String,
    #[serde(default)]
    pub female: bool,
    #[serde(default)]
    pub hair_color: u8,
    #[serde(default)]
    pub skin: u8,
    /// Level of the escorted hero: it decides their health (the walkers are tough, not fighters).
    pub level: u32,
    /// Walking speed in tiles per second.
    pub speed: f64,
    /// Waypoints from the starting place to safety; the last one is where the journey ends.
    pub route: Vec<[f64; 2]>,
    /// Ambushes: when the escort comes within `r` of `at`, every sleeping enemy tagged `tag` attacks.
    #[serde(default)]
    pub ambush: Vec<AmbushDef>,
}
#[derive(Clone, Deserialize)]
pub struct AmbushDef {
    pub at: [f64; 2],
    pub r: f64,
    pub tag: String,
}
/// A named spot a `visit`, `hold` or `chime` objective can name (a beacon, a glade, a standing stone, a ward, a tidebell).
#[derive(Clone, Deserialize)]
pub struct Place {
    pub id: String,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    /// The larger channeling radius for a hold objective.
    #[serde(default, rename = "holdRadius")]
    hold_radius: Option<f64>,
    /// A ward a `hold` objective names: when the hero's own progress reaches `at` seconds, every sleeping enemy
    /// tagged `tag` attacks (world/hold.rs).
    #[serde(default)]
    pub waves: Vec<Wave>,
    /// A tidebell a `chime` objective names (its target is this chain id): walking into the circle rings it for `burn` seconds
    /// (world/chime.rs). Empty for every other place.
    #[serde(default)]
    pub chain: String,
    #[serde(default)]
    pub burn: f64,
}
impl Place {
    pub fn hold_radius(&self) -> f64 {
        self.hold_radius.unwrap_or(self.r)
    }
}
#[derive(Clone, Deserialize)]
pub struct Wave {
    pub at: u32,
    pub tag: String,
}
impl Npc {
    /// Where this NPC stands at world time `time` (seconds). client/city.js `routePoint` computes the same thing.
    pub fn position_at(&self, time: f64) -> Point {
        let at = |p: [f64; 2]| Point { x: p[0], y: p[1] };
        if self.route.len() < 2 || self.speed <= 0. {
            return Point {
                x: self.x,
                y: self.y,
            };
        }
        let n = self.route.len();
        let leg = |i: usize| {
            let (a, b) = (self.route[i], self.route[(i + 1) % n]);
            (a[0] - b[0]).hypot(a[1] - b[1])
        };
        let cycle: f64 = (0..n).map(|i| self.pause + leg(i) / self.speed).sum();
        let mut t = (time + self.phase).rem_euclid(cycle);
        for i in 0..n {
            if t < self.pause {
                return at(self.route[i]);
            }
            t -= self.pause;
            let walk = leg(i) / self.speed;
            if t < walk {
                let (a, b) = (self.route[i], self.route[(i + 1) % n]);
                let f = t / walk;
                return Point {
                    x: a[0] + (b[0] - a[0]) * f,
                    y: a[1] + (b[1] - a[1]) * f,
                };
            }
            t -= walk;
        }
        at(self.route[0])
    }
}
#[derive(Clone, Deserialize)]
pub struct City {
    pub x0: f64,
    pub x1: f64,
    pub y0: f64,
    pub y1: f64,
}
impl City {
    pub fn contains(&self, point: Point) -> bool {
        point.x >= self.x0 && point.x <= self.x1 && point.y >= self.y0 && point.y <= self.y1
    }
}
#[derive(Clone, Deserialize)]
pub struct SlimeSpawn {
    pub x: f64,
    pub y: f64,
    pub kind: String,
    /// An ambusher: the escort ("<npc id>#<n>") or ward wave ("<place id>#<n>") that wakes it. It sleeps (dead, never respawning) until then.
    #[serde(default)]
    pub ambush: Option<String>,
    /// Filled in when the zones' spawns are flattened into the world's enemy list.
    #[serde(skip)]
    pub zone: usize,
}
/// Walking into this disc moves a player to another zone's arrival point.
#[derive(Clone, Deserialize, Serialize)]
pub struct Portal {
    pub id: String,
    pub name: String,
    pub x: f64,
    pub y: f64,
    pub r: f64,
    pub to: usize,
    pub tx: f64,
    pub ty: f64,
    /// Ordinary outdoor path: authoritative outward walking direction, no portal effects.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub walk: Option<[i8; 2]>,
    /// An entrance into a raid's isolated muster chamber; the inner gate still needs ten fighters.
    #[serde(default)]
    pub muster: bool,
    /// Only usable once the instance it stands in has been cleared (its final boss is down).
    #[serde(default)]
    pub after_clear: bool,
    /// Id of a quest the character must have completed before this door opens.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub needs_quest: Option<String>,
    /// A copy-local lift unlocks when this boss is dead; reset restores the boss.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub needs_boss: Option<String>,
    /// A border you can cross anywhere along its length (docs/zone-shapes.md): the whole shared edge of two shaped zones.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seam: Option<Seam>,
    /// A vault in a landmark city's wall (docs/zone-shapes-pilot.md): the gate and the city's own arch are one doorway seen from two
    /// zones, so the walker keeps its place relative to it: the arrival is `here + vault`, no hop, and the client shows no banner,
    /// journey notice or chat line (held movement carries on like across a seam).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vault: Option<[f64; 2]>,
    /// Half the width of the vault's opening: the crossing happens anywhere across the opening (past the arch's centre), not only at
    /// the gate point, so there is no way round it inside the arch.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub vault_half: Option<f64>,
}
/// The shared border of two shaped zones. Both zones use one tile scale, so the other side is the same line shifted by
/// `shift`. The land runs a few tiles past the line (the zone's margin) so a walker can step across it; the moment the
/// walker is past the line the server moves it by `shift`, to the same spot of the other zone: no hop, no message.
#[derive(Clone, Deserialize, Serialize)]
pub struct Seam {
    pub points: Vec<[f64; 2]>,
    pub shift: [f64; 2],
    /// +1 when the other zone lies to the left of the polyline's direction (cross product positive), -1 when to the right.
    pub side: f64,
}
impl Seam {
    /// Past the line by less than this is a crossing; the margin of land beyond the line is a little deeper.
    pub const REACH: f64 = 3.;
    /// How far `p` is from the border line.
    pub fn distance(&self, p: Point) -> f64 {
        self.points
            .windows(2)
            .map(|pair| {
                let (a, b) = (pair[0], pair[1]);
                let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
                let len2 = dx * dx + dy * dy;
                let t = if len2 < 1e-12 {
                    0.
                } else {
                    (((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2).clamp(0., 1.)
                };
                (p.x - a[0] - dx * t).hypot(p.y - a[1] - dy * t)
            })
            .fold(f64::MAX, f64::min)
    }
    /// The walker's new position when it stands beyond the border line, or None while it is still on this side.
    pub fn crossing(&self, p: Point) -> Option<Point> {
        let mut best: Option<(f64, f64)> = None;
        for pair in self.points.windows(2) {
            let (a, b) = (pair[0], pair[1]);
            let (dx, dy) = (b[0] - a[0], b[1] - a[1]);
            let len2 = dx * dx + dy * dy;
            let t = if len2 < 1e-12 {
                0.
            } else {
                (((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2).clamp(0., 1.)
            };
            let d = (p.x - a[0] - dx * t).hypot(p.y - a[1] - dy * t);
            if best.is_none_or(|(bd, _)| d < bd) {
                best = Some((d, dx * (p.y - a[1]) - dy * (p.x - a[0])));
            }
        }
        let (d, cross) = best?;
        (d < Self::REACH && cross * self.side > 0.).then_some(Point {
            x: p.x + self.shift[0],
            y: p.y + self.shift[1],
        })
    }
}
#[derive(Clone, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RaidCross {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub shard: String,
    pub boss_name: String,
    pub color: String,
}
/// The pier new heroes arrive on (scripts/greenmeadow_dock.py): the box of its planks, where a new character
/// starts, and the quest that finds them when they leave it.
#[derive(Clone, Debug, Deserialize)]
pub struct Dock {
    #[serde(default)]
    pub ship: Option<DockShip>,
    pub x0: f64,
    pub x1: f64,
    pub y0: f64,
    pub y1: f64,
    pub start: Point,
    pub quest: String,
    /// The NPC who greets a new arrival on the pier, and what they say (once, shortly after the hero appears).
    #[serde(default)]
    pub greeter: Option<String>,
    #[serde(default)]
    pub greeting: Option<String>,
}
#[derive(Clone, Debug, Deserialize)]
pub struct DockShip {
    pub x: f64,
    pub y0: f64,
    pub y1: f64,
    pub beam: f64,
}
impl Dock {
    pub fn contains(&self, p: Point) -> bool {
        p.x >= self.x0 && p.x <= self.x1 && p.y >= self.y0 && p.y <= self.y1
    }
}

#[derive(Clone, Deserialize)]
pub struct Map {
    #[serde(default)]
    pub crosses: Vec<RaidCross>,
    #[serde(default)]
    pub name: String,
    /// The zone's look (`deep`, `nacre`, `ember`, ...): the client's theme name, read here only for `underwater`.
    #[serde(default)]
    pub theme: String,
    /// Server-owned admission rule, independent of client UI and private test shortcuts.
    #[serde(default, rename = "gmOnly")]
    pub gm_only: bool,
    pub size: u32,
    pub spawn: Point,
    pub objects: Vec<Obstacle>,
    #[serde(default, rename = "fishingSpots")]
    pub fishing_spots: Vec<Point>,
    /// Existing painted outline: only empty floor cells with coast code c are sea.
    #[serde(default, rename = "shapeFloor")]
    pub shape_floor: Vec<String>,
    #[serde(default, rename = "shapeEdge")]
    pub shape_edge: Vec<String>,
    /// Built on first use; see `object_grid.rs`.
    #[serde(skip)]
    pub grid: crate::object_grid::GridSlot,
    pub slimes: Vec<SlimeSpawn>,
    #[serde(default)]
    pub npcs: Vec<Npc>,
    #[serde(default)]
    pub quests: Vec<Quest>,
    pub city: Option<City>,
    /// Further sanctuaries of a zone with more than one hub (the Wyrdwood's Skuldwatch): `city` is the first.
    #[serde(default)]
    pub camps: Vec<City>,
    /// Greenmeadow's landing pier: new characters start on it and get its quest when they step off.
    #[serde(default)]
    pub dock: Option<Dock>,
    #[serde(default)]
    pub portals: Vec<Portal>,
    /// Spots that `visit` quest objectives name: standing inside one marks the objective done.
    #[serde(default)]
    pub places: Vec<Place>,
    /// Recommended character levels, shown when a portal is used.
    #[serde(default)]
    pub levels: Option<[u32; 2]>,
    /// Further zones; only the top-level map carries them, as zones 1, 2, ...
    #[serde(default)]
    pub zones: Vec<Map>,
    /// A dungeon: how many private copies of this zone exist (0 for an ordinary shared zone). The zone itself is
    /// the first copy and the world appends the rest, each with `template` set (see world/instances.rs).
    #[serde(default)]
    pub copies: u32,
    /// Whole-map indoor flag for future buildings and caves; weather and daylight stop here.
    #[serde(default)]
    pub interior: bool,
    /// A finished floor plan whose outdoor entrance is still sealed. The
    /// server refuses inbound portals until the dungeon's OPEN task removes it.
    #[serde(default, rename = "sealedTemplate")]
    pub sealed_template: bool,
    /// The enemy kind whose death clears the dungeon and opens its `after_clear` portals.
    #[serde(default)]
    pub final_boss: String,
    /// A dungeon's recommended party size (shown when its door is used).
    #[serde(default)]
    pub players: u32,
    /// The character level a dungeon's door asks for; a lower level cannot step in (0: anyone may).
    #[serde(default)]
    pub min_level: u32,
    /// A raid: the door asks for a group of exactly `social::RAID_MAX` fighters (mercenaries count) and the
    /// mercenaries in it never roll for loot (see world/social.rs and world/rolls.rs).
    #[serde(default)]
    pub raid: bool,
    /// A dungeon's rooms as `[x0, y0, x1, y1]` tile rectangles (chests are only placed inside them).
    #[serde(default)]
    pub rooms: Vec<[f64; 4]>,
    /// Set by the world on the extra copies of a dungeon: the zone they copy.
    #[serde(skip)]
    pub template: Option<usize>,
}
impl Default for Map {
    fn default() -> Self {
        serde_json::from_str(include_str!("../../world/map.txt")).expect("valid bundled world map")
    }
}
/// Themes that lie under water: Ran's Deep, Nacrehold, the three Drowned Cathedral wings, the Moonwell and the Drowned
/// Longship. A hero in one of them wears lead shoes (`world/leadshoes.rs`).
pub const UNDERWATER_THEMES: [&str; 7] = [
    "deep",
    "nacre",
    "cathedral_left",
    "cathedral_right",
    "cathedral_main",
    "moonwell",
    "longship",
];
impl Map {
    pub fn underwater(&self) -> bool {
        UNDERWATER_THEMES.contains(&self.theme.as_str())
    }
    /// Seahorses swim only underwater; ordinary mounts ride only on land.
    /// Private dungeons retain their existing no-mount rule.
    pub fn allows_mount(&self, id: &str) -> bool {
        self.players == 0 && mount_def(id).is_some() && self.underwater() == (id == "seahorse")
    }
    /// True when a straight walk stays clear of every solid object.
    pub fn line_clear(&self, start: Point, end: Point, radius: f64) -> bool {
        self.trace(start, end, radius, false)
    }
    /// True when nothing tall stands between two points: sight and shots pass over low scenery.
    pub fn sight_clear(&self, start: Point, end: Point, radius: f64) -> bool {
        self.trace(start, end, radius, true)
    }
    fn trace(&self, start: Point, end: Point, radius: f64, sight: bool) -> bool {
        if ![start.x, start.y, end.x, end.y, radius]
            .iter()
            .all(|v| v.is_finite())
        {
            return false;
        }
        let size = self.size as f64;
        if [start.x, start.y, end.x, end.y]
            .iter()
            .any(|v| *v < 0. || *v > size)
        {
            return false;
        }
        match self.grid.get(&self.objects, self.size) {
            Some(grid) => !grid.along((start.x, start.y), (end.x, end.y), radius, |id| {
                let o = &self.objects[id as usize];
                !(sight && o.low) && Self::blocks_line(o, start, end, radius)
            }),
            None => self.trace_scan(start, end, radius, sight),
        }
    }
    fn trace_scan(&self, start: Point, end: Point, radius: f64, sight: bool) -> bool {
        !self
            .objects
            .iter()
            .any(|o| !(sight && o.low) && Self::blocks_line(o, start, end, radius))
    }
    fn blocks_line(o: &Obstacle, start: Point, end: Point, radius: f64) -> bool {
        if o.width > 0. && o.depth > 0. {
            let mut lo: f64 = 0.;
            let mut hi: f64 = 1.;
            for (a, b, min, max) in [
                (
                    start.x,
                    end.x,
                    o.x - o.width / 2. - radius,
                    o.x + o.width / 2. + radius,
                ),
                (
                    start.y,
                    end.y,
                    o.y - o.depth / 2. - radius,
                    o.y + o.depth / 2. + radius,
                ),
            ] {
                let d = b - a;
                if d.abs() < 1e-10 {
                    if a < min || a > max {
                        return false;
                    }
                } else {
                    let t1 = (min - a) / d;
                    let t2 = (max - a) / d;
                    lo = lo.max(t1.min(t2));
                    hi = hi.min(t1.max(t2));
                }
            }
            lo <= hi
        } else {
            let dx = end.x - start.x;
            let dy = end.y - start.y;
            let len2 = dx * dx + dy * dy;
            let t = if len2 < 1e-12 {
                0.
            } else {
                ((o.x - start.x) * dx + (o.y - start.y) * dy) / len2
            }
            .clamp(0., 1.);
            (start.x + t * dx - o.x).hypot(start.y + t * dy - o.y) <= o.r + radius
        }
    }
    pub fn in_city(&self, point: Point) -> bool {
        self.city
            .iter()
            .chain(&self.camps)
            .any(|city| city.contains(point))
    }
    pub fn collide(&self, p: &mut Point, radius: f64) {
        let Some(grid) = self.grid.get(&self.objects, self.size) else {
            return self.collide_scan(p, radius);
        };
        let mut near = Vec::with_capacity(32);
        for _ in 0..2 {
            // File order, as the scan: a push moves `p`, so what is near is asked again for the obstacles still to come.
            let mut from = 0;
            'pass: loop {
                grid.in_box(
                    p.x - radius,
                    p.y - radius,
                    p.x + radius,
                    p.y + radius,
                    from,
                    &mut near,
                );
                for &id in &near {
                    let before = (p.x, p.y);
                    Self::push_out(&self.objects[id as usize], p, radius);
                    if before != (p.x, p.y) {
                        from = id + 1;
                        continue 'pass;
                    }
                }
                break;
            }
            p.x = p.x.clamp(0.7, self.size as f64 - 0.7);
            p.y = p.y.clamp(0.7, self.size as f64 - 0.7);
        }
    }
    fn collide_scan(&self, p: &mut Point, radius: f64) {
        for _ in 0..2 {
            for o in &self.objects {
                Self::push_out(o, p, radius);
            }
            p.x = p.x.clamp(0.7, self.size as f64 - 0.7);
            p.y = p.y.clamp(0.7, self.size as f64 - 0.7);
        }
    }
    fn push_out(o: &Obstacle, p: &mut Point, radius: f64) {
        if o.width > 0. && o.depth > 0. {
            // Expanded footprints also prevent dashes through buildings and walls.
            let hx = o.width / 2. + radius;
            let hy = o.depth / 2. + radius;
            let dx = p.x - o.x;
            let dy = p.y - o.y;
            if dx.abs() < hx && dy.abs() < hy {
                if hx - dx.abs() < hy - dy.abs() {
                    p.x = o.x + if dx < 0. { -hx } else { hx };
                } else {
                    p.y = o.y + if dy < 0. { -hy } else { hy };
                }
            }
            return;
        }
        let d = p.distance(Point { x: o.x, y: o.y });
        let min = radius + o.r;
        if d < min {
            let n = if d < 1e-8 {
                Point { x: 1., y: 0. }
            } else {
                normalize(p.x - o.x, p.y - o.y)
            };
            p.x = o.x + n.x * min;
            p.y = o.y + n.y * min;
        }
    }
    pub fn walk(&self, p: &mut Point, direction: Point, distance: f64, radius: f64) {
        // Substeps prevent a dash from tunnelling through small obstacles.
        let steps = (distance.abs() / 0.15).ceil().max(1.) as usize;
        for _ in 0..steps {
            p.x += direction.x * distance / steps as f64;
            p.y += direction.y * distance / steps as f64;
            self.collide(p, radius);
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The grid must change nothing: every zone, random points and radii, near obstacles and far, sight lines short and long.
    #[test]
    fn grid_matches_the_full_scan() {
        let world: Map = serde_json::from_str(include_str!("../../world/map.txt")).unwrap();
        let mut seed = 0x2545_f491_4f6c_dd1du64;
        let mut roll = move || {
            seed ^= seed << 13;
            seed ^= seed >> 7;
            seed ^= seed << 17;
            (seed >> 11) as f64 / (1u64 << 53) as f64
        };
        let (mut pushed, mut blocked, mut clear) = (0, 0, 0);
        for map in std::iter::once(&world).chain(world.zones.iter()) {
            assert!(map.grid.get(&map.objects, map.size).is_some());
            let size = map.size as f64;
            for k in 0..4000 {
                // half the points beside an obstacle, so pushes and chains of pushes really happen
                let (x, y) = match (k % 2 == 0, map.objects.len()) {
                    (true, n) if n > 0 => {
                        let o = &map.objects[(roll() * n as f64) as usize];
                        (
                            o.x + (roll() - 0.5) * (o.width + 3.),
                            o.y + (roll() - 0.5) * (o.depth + 3.),
                        )
                    }
                    _ => (roll() * (size + 8.) - 4., roll() * (size + 8.) - 4.),
                };
                let radius = [0., 0.05, 0.1, 0.3, 0.75, 1.2, 3.][k % 7];
                let (mut a, mut b) = (Point { x, y }, Point { x, y });
                map.collide(&mut a, radius);
                map.collide_scan(&mut b, radius);
                assert_eq!(
                    (a.x, a.y),
                    (b.x, b.y),
                    "{} collide at {x},{y} r {radius}",
                    map.name
                );
                pushed += usize::from((a.x, a.y) != (x, y));
                let reach = [1., 6., 25., 120., size][k % 5];
                let end = Point {
                    x: (x + (roll() - 0.5) * reach).clamp(0., size),
                    y: (y + (roll() - 0.5) * reach).clamp(0., size),
                };
                let start = Point {
                    x: x.clamp(0., size),
                    y: y.clamp(0., size),
                };
                let clear_now = map.line_clear(start, end, radius);
                assert_eq!(
                    clear_now,
                    map.trace_scan(start, end, radius, false),
                    "{} line {start:?} to {end:?} r {radius}",
                    map.name
                );
                assert_eq!(
                    map.sight_clear(start, end, radius),
                    map.trace_scan(start, end, radius, true),
                    "{} sight {start:?} to {end:?} r {radius}",
                    map.name
                );
                if clear_now {
                    clear += 1;
                } else {
                    blocked += 1;
                }
            }
        }
        assert!(
            pushed > 10000 && blocked > 10000 && clear > 10000,
            "{pushed} {blocked} {clear}"
        );
    }

    #[test]
    fn a_map_whose_obstacles_were_replaced_uses_the_scan() {
        let mut map = Map {
            objects: vec![Obstacle {
                surface: Default::default(),
                low: false,
                x: 5.,
                y: 5.,
                r: 1.,
                width: 0.,
                depth: 0.,
            }],
            size: 16,
            ..Map::default()
        };
        assert!(!map.line_clear(Point { x: 1., y: 5. }, Point { x: 9., y: 5. }, 0.));
        map.objects = vec![Obstacle {
            surface: Default::default(),
            low: false,
            x: 5.,
            y: 9.,
            r: 1.,
            width: 0.,
            depth: 0.,
        }];
        assert!(map.line_clear(Point { x: 1., y: 5. }, Point { x: 9., y: 5. }, 0.));
        let mut clone_source = map.clone();
        clone_source.objects[0].y = 5.;
        assert!(!clone_source.line_clear(Point { x: 1., y: 5. }, Point { x: 9., y: 5. }, 0.));
    }

    #[test]
    fn sight_lines_stop_at_rectangular_walls_and_round_obstacles() {
        let mut map = Map {
            objects: vec![Obstacle {
                surface: Default::default(),
                low: false,
                x: 5.,
                y: 5.,
                width: 1.,
                depth: 3.,
                r: 0.,
            }],
            ..Map::default()
        };
        let a = Point { x: 2., y: 5. };
        let b = Point { x: 8., y: 5. };
        assert!(!map.line_clear(a, b, 0.05));
        assert!(!map.line_clear(Point { x: 2., y: 3. }, Point { x: 8., y: 7. }, 0.05));
        assert!(map.line_clear(Point { x: 2., y: 2. }, Point { x: 8., y: 2. }, 0.05));
        assert!(
            !map.line_clear(Point { x: 2., y: 3.48 }, Point { x: 8., y: 3.48 }, 0.05),
            "a shot grazing a wall corner is blocked"
        );
        assert!(
            map.line_clear(Point { x: 2., y: 3.40 }, Point { x: 8., y: 3.40 }, 0.05),
            "a clear corner gap stays usable"
        );
        map.objects = vec![Obstacle {
            surface: Default::default(),
            low: false,
            x: 5.,
            y: 5.,
            width: 0.,
            depth: 0.,
            r: 0.7,
        }];
        assert!(!map.line_clear(a, b, 0.05));
        assert!(map.line_clear(Point { x: 2., y: 3. }, Point { x: 8., y: 3. }, 0.05));
        let world = Map::default();
        let (dungeon, wall) = world
            .zones
            .iter()
            .filter(|z| z.players > 0)
            .find_map(|zone| {
                zone.objects
                    .iter()
                    .find(|o| {
                        o.width > 0.
                            && o.depth > 0.
                            && o.x > o.width / 2. + 1.
                            && o.x + o.width / 2. + 1. < zone.size as f64
                    })
                    .map(|wall| (zone, wall))
            })
            .expect("a real dungeon wall");
        assert!(!dungeon.line_clear(
            Point {
                x: wall.x - wall.width / 2. - 0.5,
                y: wall.y
            },
            Point {
                x: wall.x + wall.width / 2. + 0.5,
                y: wall.y
            },
            0.05,
        ));
    }

    #[test]
    fn low_scenery_is_seen_over_while_tall_things_walls_water_and_lava_block() {
        let a = Point { x: 2., y: 5. };
        let b = Point { x: 8., y: 5. };
        let one = |kind: &str, extra: &str| Map {
            objects: vec![
                serde_json::from_str(&format!(r#"{{"kind":"{kind}","x":5,"y":5{extra}}}"#))
                    .unwrap(),
            ],
            size: 16,
            ..Map::default()
        };
        for kind in [
            "rock",
            "bush",
            "hawthorn_bush",
            "bench",
            "barrels",
            "campfire",
            "deeprock",
        ] {
            let map = one(kind, r#","r":1.2"#);
            assert!(map.sight_clear(a, b, 0.05), "{kind} is low");
            assert!(!map.line_clear(a, b, 0.05), "{kind} still stops a walker");
        }
        for kind in [
            "tree",
            "pine",
            "cairn_boulder",
            "ew_basalt",
            "water",
            "jungle_water",
            "lava",
            "ew_lava",
            "void",
            "a_new_kind",
        ] {
            assert!(
                !one(kind, r#","r":0.4"#).sight_clear(a, b, 0.05),
                "{kind} blocks sight"
            );
        }
        for kind in [
            "wall",
            "rampart",
            "cathedralwall",
            "span_balustrade",
            "house",
        ] {
            assert!(
                !one(kind, r#","r":0,"width":1,"depth":3"#).sight_clear(a, b, 0.05),
                "{kind} blocks sight"
            );
        }
        let water = one("water", r#","r":1"#);
        assert!(water.objects[0].surface == FishingSurface::Water && !water.objects[0].low);
        for kind in LOW_OBJECTS.iter() {
            assert!(
                !["wall", "rampart", "hull", "water", "lava", "void"]
                    .iter()
                    .any(|part| kind.contains(part)),
                "{kind} must block sight"
            );
        }
        let world = Map::default();
        assert!(world.objects.iter().any(|o| o.low) && world.objects.iter().any(|o| !o.low));
    }

    #[test]
    fn gender_defaults_to_male_round_trips_and_rejects_unknown_values() {
        assert_eq!(Look::default().gender, Gender::Male);
        // A look saved before genders existed has no field and stays male.
        let old: Look = serde_json::from_str(r#"{"name":"Ragna","class":"mage"}"#).unwrap();
        assert_eq!(old.gender, Gender::Male);
        for class in ["warrior", "mage", "assassin", "priest", "hunter"] {
            let text = format!(r#"{{"name":"Freya","class":"{class}","gender":"female"}}"#);
            let look: Look = serde_json::from_str(&text).unwrap();
            assert_eq!(look.gender, Gender::Female, "{class}");
            assert!(look.validate().is_ok(), "{class}");
            let sent = serde_json::to_value(&look).unwrap();
            assert_eq!(
                sent["gender"], "female",
                "other players see it as lowercase text"
            );
        }
        assert!(serde_json::from_str::<Look>(r#"{"gender":"other"}"#).is_err());
        assert!(serde_json::from_str::<Look>(r#"{"gender":2}"#).is_err());
    }

    #[test]
    fn money_is_split_into_gold_silver_and_copper_with_zero_parts_left_out() {
        assert_eq!(money_text(0), "0 copper");
        assert_eq!(money_text(5), "5 copper");
        assert_eq!(money_text(99), "99 copper");
        assert_eq!(money_text(100), "1 silver");
        assert_eq!(money_text(101), "1 silver 1 copper");
        assert_eq!(money_text(10_000), "1 gold");
        assert_eq!(money_text(10_001), "1 gold 1 copper");
        assert_eq!(money_text(500_000), "50 gold");
        assert_eq!(money_text(123_456), "12 gold 34 silver 56 copper");
        assert_eq!(money_text(u32::MAX), "429496 gold 72 silver 95 copper");
    }

    #[test]
    fn level_table_drives_xp_and_enemies_pay_forty_five_plus_five_per_level() {
        assert_eq!(
            [1, 2, 3, 4, 10, 25, 98].map(xp_to_level),
            [100, 200, 400, 600, 2100, 9600, 118300]
        );
        assert!(
            (1..98).all(|l| xp_to_level(l + 1) > xp_to_level(l)),
            "the table only grows"
        );
        assert_eq!(
            xp_to_level(99),
            118300 + 2300,
            "levels past the table keep the last step"
        );
        assert_eq!(xp_to_level(0), 100);
        assert_eq!([1, 2, 5, 10, 98].map(enemy_xp), [50, 55, 70, 95, 535]);
    }

    #[test]
    fn xp_level_curve_covers_each_step_and_both_bounds() {
        let expected = [
            30, 30, 30, 30, 40, 50, 60, 70, 80, 90, 100, 103, 106, 109, 112, 115, 115,
        ];
        for (level, xp) in (10..=26).zip(expected) {
            assert_eq!(
                level_adjusted_xp(100, 20, level),
                xp,
                "reward level {level}"
            );
        }
        assert_eq!(level_adjusted_xp(25, 20, 10), 8, "round half up");
        assert_eq!(level_adjusted_xp(1, 20, 10), 1, "keep positive rewards");
        assert_eq!(level_adjusted_xp(0, 20, 30), 0);
        assert_eq!(level_adjusted_xp(u32::MAX, 1, u32::MAX), u32::MAX);
    }

    #[test]
    fn city_footprints_block_walks_and_dashes_but_gate_is_open() {
        let map = Map::default();
        let city = map.city.clone().expect("Greenmeadow has a city");
        assert!(map.in_city(Point {
            x: (city.x0 + city.x1) / 2.,
            y: (city.y0 + city.y1) / 2.,
        }));
        // A house stops a walker coming from the west: it never reaches the house's middle.
        let house = map
            .objects
            .iter()
            .find(|o| {
                o.width > 1.
                    && o.depth > 1.
                    && o.r == 0.
                    && city.contains(Point { x: o.x, y: o.y })
                    && map.in_city(Point {
                        x: o.x - o.width / 2. - 3.,
                        y: o.y,
                    })
            })
            .expect("a house in the city");
        let mut point = Point {
            x: house.x - house.width / 2. - 3.,
            y: house.y,
        };
        map.walk(&mut point, Point { x: 1., y: 0. }, 8., 0.3);
        assert!(point.x < house.x - 0.1, "the house is solid: {point:?}");
        assert!(map.in_city(point));
        for npc in &map.npcs {
            let original = Point { x: npc.x, y: npc.y };
            let mut resolved = original;
            map.collide(&mut resolved, 0.3);
            assert!(
                resolved.distance(original) < 1e-6,
                "{} stands inside an obstacle",
                npc.id
            );
        }
    }

    #[test]
    fn collision_blocks_dash_tunnelling_and_resolves_centres() {
        let map = Map {
            grid: Default::default(),
            fishing_spots: vec![],
            shape_floor: vec![],
            shape_edge: vec![],
            crosses: vec![],
            name: String::new(),
            theme: String::new(),
            gm_only: false,
            size: 72,
            rooms: vec![],
            spawn: Point::default(),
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
            objects: vec![Obstacle {
                surface: Default::default(),
                low: false,
                x: 5.,
                y: 5.,
                r: 0.4,
                width: 0.,
                depth: 0.,
            }],
        };
        let mut point = Point { x: 3., y: 5. };
        map.walk(&mut point, Point { x: 1., y: 0. }, 2.7, 0.3);
        assert!(point.x <= 4.3 + 1e-8);
        point = Point { x: 5., y: 5. };
        map.collide(&mut point, 0.3);
        assert!((point.distance(Point { x: 5., y: 5. }) - 0.7).abs() < 1e-8);
        point = Point { x: -100., y: 1000. };
        map.collide(&mut point, 0.3);
        assert_eq!(point.x, 0.7);
        assert_eq!(point.y, 71.3);
    }
    #[test]
    fn explore_marks_the_cell_under_the_character_and_clamps_the_edges() {
        let mut c = crate::store::Store::open(std::path::Path::new(":memory:"))
            .unwrap()
            .create(Look::default(), Point::default())
            .unwrap()
            .0;
        assert!(c.explored.is_empty());
        (c.x, c.y) = (0., 0.);
        assert!(c.explore(96));
        assert!(!c.explore(96), "the same cell twice is not new");
        (c.x, c.y) = (96., 96.);
        assert!(c.explore(96), "the far edge belongs to the last cell");
        (c.x, c.y) = (-3., 500.);
        assert!(
            c.explore(96),
            "a point outside is clamped to the nearest cell"
        );
        assert_eq!(c.explored, [1 | (1 << 8) | (1 << 6)]);
        // A 160-wide city has the same nine cells, each bigger.
        c.zone = 4;
        (c.x, c.y) = (80., 80.);
        c.explore(160);
        assert_eq!(c.explored.len(), 5);
        assert_eq!(c.explored[4], 1 << 4);
        assert_eq!(c.explored[1], 0);
    }
}
