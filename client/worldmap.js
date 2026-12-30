'use strict';
// World map (M, or the button under the minimap). Everything is drawn from window.WORLD_MAP, so a zone added to
// world/map.txt appears with its real ground, obstacles, camp, gates and spawn points; the only hand-made part is
// the painted overview geometry owned by world/atlas-geography.txt. Interiors open through entrance markers.
// The overview uses the owner’s supplied artwork; detailed maps use authoritative zone terrain.
// Walking crossings follow shared painted borders. Press a region to open its detailed map.
(() => {
  const $ = id => document.getElementById(id);
  const NS = 'http://www.w3.org/2000/svg';
  // Traced painted borders and interactive labels share the world-data overlay.
  const ATLAS = window.WORLD_MAP.atlas;
  const STAGE = { w: ATLAS.width, h: ATLAS.height };
  const PROVINCES = new Map(ATLAS.regions.map(r => [r.zone, r]));
  const LAYOUT = Array(1 + (window.WORLD_MAP.zones || []).length).fill(null);
  for (const r of ATLAS.regions) {
    const [x,y,w,h] = r.box; LAYOUT[r.zone] = { x,y,w,h,s:Math.max(w,h),polygon:r.polygon };
  }
  for (const city of ATLAS.cities) if (!LAYOUT[city.zone]) LAYOUT[city.zone] = { x:city.at[0]-45,y:city.at[1]-45,w:90,h:90,s:90 };
  const GROUND = { chained_forge:'#63332e', emberwake:'#49414d', blackhour:'#211b2e', longship:'#123b46', skybridge:'#222e4d', nornroot:'#44374f', meadow: '#6a9440', ember: '#6b4a34', frost: '#dce8f2', fen: '#46562f', city: '#6a9440', asterion: '#364a72', moonwell:'#153d58', stormglass:'#263b51', sunward:'#7ba048', ribbonwild:'#d98db2', tanglecrown:'#287a5b', worldtree:'#2f9369', lapiserg:'#d3a468', frostwake:'#c8e6f1', cairnspine:'#6b7378', yearwheel:'#a6cf9b', heartwood:'#806244', vault: '#07080e', eye_below: '#102b3d', elder_hollow: '#31492f', thousandfold: '#40264d', rain_crown: '#1c5251', seed_vault: '#415532', sunken_astrolabe: '#254e59', thunderheart_gate: '#273f60', blooming_labyrinth:'#36553f', solar_crucible:'#754530', amber_archive:'#735238', silent_solstice:'#3b5872', wyrd: '#6a5430', sky: '#34548c', deep: '#0b3550', nacre: '#286776', astral: '#39776f', prismwaste: '#ad887e', orrery: '#37394e', moonspore: '#1c4244', cathedral_left: '#123b38', cathedral_right: '#442c3e', cathedral_main: '#161529' };
  const DIRT = { chained_forge:'#b4a09c', emberwake:"#b39170", blackhour:'#8d7ca3', longship:'#bf9c71', skybridge:'#8fd8f2', nornroot:'#c4a77f', meadow: '#b48d5e', ember: '#a08468', frost: '#9fb7cc', fen: '#8a6a40', city: '#b6a98c', asterion: '#9ec6d9', moonwell:'#a8d5cf', stormglass:'#9ebdc1', sunward:'#d8bd83', ribbonwild:'#ffe3a0', tanglecrown:'#b99a62', worldtree:'#bd9662', lapiserg:'#efd59e', frostwake:'#8abfd3', cairnspine:'#b7a07b', yearwheel:'#f0d6a7', heartwood:'#b18a5f', vault: '#3a3f55', eye_below: '#386c78', elder_hollow: '#819965', thousandfold: '#ae779d', rain_crown: '#6aa895', seed_vault: '#b6a676', sunken_astrolabe: '#c0ac79', thunderheart_gate: '#a9cde3', blooming_labyrinth:'#deb4cd', solar_crucible:'#e9bb79', amber_archive:'#eac286', silent_solstice:'#b8d5e8', wyrd: '#b89860', sky: '#eac6ee', deep: '#c8c29a', nacre: '#addbd3', astral: '#d7bc84', prismwaste: '#ead7a8', orrery: '#ad907b', moonspore: '#a5c4a8', cathedral_left: '#50877c', cathedral_right: '#967086', cathedral_main: '#514568' };
  const PORTAL = { chained_forge:'#77e5df', emberwake:"#ffbc70", blackhour:'#8aece1', longship:'#79dcc4', skybridge:'#7fe5ff', nornroot:'#edd293', meadow: '#7ae8c8', ember: '#ff8a3a', frost: '#8fd8ff', fen: '#b8e060', city: '#ffd36a', asterion: '#d9e8ff', moonwell:'#f8e8ad', stormglass:'#aaf2f0', sunward:'#f8da90', ribbonwild:'#ff86b9', tanglecrown:'#a6e5ae', worldtree:'#c8f7a7', lapiserg:'#79d5d3', frostwake:'#9af0da', cairnspine:'#f2cb89', yearwheel:'#ffe7a4', heartwood:'#ffe0a1', vault: '#59d9ff', eye_below: '#a3eee5', elder_hollow: '#d7ecaa', thousandfold: '#ffdcb4', rain_crown: '#c2f5db', seed_vault: '#f3df9a', sunken_astrolabe: '#a3e9ed', thunderheart_gate: '#d1eaff', blooming_labyrinth:'#f7c3df', solar_crucible:'#ffe0a0', amber_archive:'#f6d99d', silent_solstice:'#e6f3ff', wyrd: '#e0963a', sky: '#9fc4ff', deep: '#4fe0e8', nacre: '#b0ffe6', astral: '#c4b6ff', prismwaste: '#ffe3ac', orrery: '#f4c981', moonspore: '#c4f4af', cathedral_left: '#64daca', cathedral_right: '#f29cb4', cathedral_main: '#d5b9ff' };
  const BLURB = { chained_forge:'Ten halls descend beneath Asterion to Eldmarr and his nine Wardens. A level-99 raid for ten fighters.', emberwake:'A volcanic road beyond Asterion. Three elites guard the failing chains; Eldmarr speaks behind the sealed Nine-Chain Door.',
    blackhour: 'A level-99 midnight clockwork foundry beneath the Equinox Crossing. Five blue-geared fighters face giant machines for exclusive purple Nullforged equipment.',
    longship: 'A private level-35 wreck west of Keelhaven: a pointed hull, split cargo hatch, drowned capstan and Captain Svala at the prow.',
    skybridge: 'A private level-30 sanctuary of broken rainbow-glass arches below Bifrost Reach, with three guardians and the Bifrost Archon.',
    nornroot: 'A private level-25 barrow beneath the Norn Stones in Wyrdwood, with three guardians and a loom of unwritten fates.',
    meadow: 'Green pastures round the walled town of Alderhaven.',
    ember: 'Lava fords and ash-grey crags above Cinderwatch Camp.',
    frost: 'Four rings of ice that spiral up to a summit bowl.',
    fen: 'A dusk fen round a dark lake, lit by the lanterns of Lanternmere.',
    wyrd: 'An autumn forest, a troll bridge and a storm-wracked moor, between Hollowmoot and Skuldwatch.',
    sky: 'Floating islands over the storm, joined by rainbow-shard bridges, around Heimdall\'s Perch.',
    deep: 'The sea floor under the storm: the Shallows round Keelhaven and the Net, a labyrinth of living coral with Ran\'s Court at its heart.',
    nacre: 'A peaceful merfolk city of 120 shell homes, coral gardens and a Meeting Stone beside the three-wing Drowned Cathedral.',
    astral: 'A grassy impact basin of starglass groves and living constellations, reached from Nacrehold.',
    prismwaste: 'A salt and mirror desert beyond Astralhollow, with three broken ridges and the Last Shade refuge.',
    orrery: 'A vast broken clock beyond the Prismwaste, with the Stillpoint refuge and two dangerous winding courts.',
    moonspore: 'A fallen moon feeds a luminous fungal forest. Lamplight Refuge lies below three elite courts.',
    asterion: 'Seven rings of glass-roof houses turn around a singing astrolabe. A Meeting Stone opens the Moonwell below.',
    moonwell: 'A starlit water garden of floating petal islands and four guardians, beneath the Meeting Stone.',
    stormglass: 'Black sand and white lightning beyond Asterion. Breakwater Camp guards the open Eye Below.',
    eye_below: 'A private level-65 descent through deepglass halls, three wardens and a living lens.',
    elder_hollow: 'A private level-70 descent through living roots, three guardians and the Elder Heart.',
    thousandfold: 'A private level-75 palace of silk galleries, living paper and three guardians.',
    rain_crown: 'An open private level-80 jade temple with rain halls and three guardians.',
    seed_vault: 'An open private level-80 seed chamber beneath Veyrroot, with living roots and three guardians.',
    sunken_astrolabe: 'An open private level-85 brass observatory beneath the Lapis Erg, with a buried sky and three guardians.',
    thunderheart_gate: 'An open private level-95 storm chamber beneath the Cairnspine, with three charged guardians.',
    blooming_labyrinth: 'An open private level-97 maze of spring roots and glass petals, with three guardians.',
    solar_crucible: 'An open level-98 brass forge beneath Solhaven, with three solar guardians.',
    amber_archive: 'An open level-99 library of living records beneath Harvestwatch.',
    silent_solstice: 'An open level-99 frozen court beneath Rimehold.',
    sunward: 'A clear river divides sunlit grass, apple rows and old oakwood. Millbridge watches the Elder Hollow beneath the roots.',
    ribbonwild: 'A bright processional wheel of color courts and silk tents. The Thousandfold Pavilion opens through its gilded mask doors.',
    tanglecrown: 'A dense rain jungle with braided channels, giant kapok trees and root bridges. Banyan Landing guards the open Rain Crown Temple.',
    worldtree: 'Veyrroot is an open city of branch rings, leaf-roof markets and hanging rooms in one enormous jungle tree.',
    heartwood: 'The hollow heart of Veyrroot holds amber archives and the living pith. The Seed Vault opens into the living roots below.',
    lapiserg: 'Ochre dunes encircle three turquoise oases. Azure Wells leads to an open brass astrolabe beneath the sand.',
    frostwake: 'A snow-bright shelf split by blue crevasses. Frostwake Station watches three elite territories under the aurora.',
    cairnspine: 'Four slate switchbacks climb through giant boulders and white leafless trees. Boulderwatch guards the open Thunderheart Gate.',
    yearwheel: 'The world turns through four immense seasons. Springmere, Solhaven, Harvestwatch and Rimehold circle the Equinox Crossing, The four seasonal dungeons open beneath their courts.',
    cathedral_left:'The Flooded Cloister: level 40, four bosses, a private five-player wing.',
    cathedral_right:'The Coral Reliquary: level 45, four bosses, a private five-player wing.',
    cathedral_main:'The Grand Nave: level 50, four bosses, a private five-player wing.',
    vault: 'A dungeon of bones and torchlight under the Meeting Stone, for a party of five.',
  };
  // Base level and a dot colour for every enemy kind (the level matches Slime::default_level in server/src/world.rs;
  // the test compares the two).
  const KINDS = {
    gmi_dummy: ['Training Dummy', 1, '#d5bc82'],
    ew_ashback: ['Ashback Salamander', 95, '#e99055'],
    ew_glasswing: ['Obsidian Glasswing', 96, '#a4b9cf'],
    ew_slagjaw: ['Slagjaw Burrower', 97, '#dca16b'],
    ew_cinderhorn: ['Cinderhorn Ram', 98, '#cd785b'],
    ew_chainmaw: ['Chainmaw, the First Shackle', 97, '#f2b16a'],
    ew_bellows: ['Yrsa, the Living Bellows', 99, '#88cbd3'],
    ew_crown: ['The Uncrowned Ember', 99, '#eab776'],

    green: ['Green Slime', 2, '#4fd25f'], blue: ['Blue Slime', 3, '#4aa8ff'], pink: ['Pink Slime', 3, '#ff7bbd'], yellow: ['Golden Slime', 4, '#ffd23f'],
    beetle: ['Ironhide Beetle', 5, '#8aafbf'], big: ['King Slime', 6, '#8f6bff'],
    wisp: ['Cinder Wisp', 5, '#ee6a1c'], spider: ['Magma Spider', 7, '#b09ab8'], wraith: ['Ash Wraith', 8, '#a89cd0'], golem: ['Basalt Golem', 10, '#c0b8c0'],
    cinderlord: ['Cinderlord (Elite · 2 players)', 10, '#ffb13b'],
    crab: ['Rime Crab', 10, '#6fb3dc'], wolf: ['Frostfang Wolf', 12, '#9fb4c8'], yeti: ['Glacier Yeti', 13, '#e4eef8'], wyrm: ['Rime Wyrm', 15, '#6bc6e8'],
    gloomroot: ['Gloomroot Colossus (Elite · 5 players)', 20, '#4fe0c8'],
    toad: ['Fen Toad', 15, '#8bc34a'], croc: ['Mire Crocodile', 17, '#a9c45a'], knight: ['Drowned Knight', 18, '#8fc0a8'], hydra: ['Mire Hydra', 20, '#c4e8b0'],
    thrall: ['Vault Thrall', 19, '#d8d2bc'], archer: ['Bone Archer (ranged)', 19, '#e6dfc4'], acolyte: ['Hollow Acolyte (ranged)', 20, '#b46bff'],
    gatewarden: ['Hrolf Bonegate (Boss)', 20, '#ffd24a'], choir: ['Valka, the Hollow Choir (Boss)', 20, '#7be0ff'],
    colossus: ['Ironwake, the Vault Colossus (Boss)', 21, '#ff9a3a'], hollowking: ['Haldor, the Hollow King (Boss)', 21, '#9cff8f'],
    boar: ['Rotfang Boar', 21, '#d0603a'], crow: ['Gallowcrow (ranged)', 23, '#9a84d6'], troll: ['Mosshide Troll', 25, '#6fb064'], weaver: ['Wyrdweaver (ranged)', 27, '#c070e8'],
    galehound: ['Galehound', 30, '#9fc0ee'], prismgolem: ['Prism Golem', 31, '#a9a0f0'], skyray: ['Skyray (ranged)', 32, '#6a86d0'], einherjar: ['Hollow Einherjar', 33, '#8ad0e8'], thunderroc: ['Thunderroc', 35, '#f0c070'],
    draugr: ['Drowned Draugr', 35, '#8ac4b8'], angler: ['Lantern Angler (ranged)', 36, '#9ffff0'], moray: ['Gnashing Moray', 37, '#c8e070'], siren: ['Siren (ranged)', 38, '#ff9ae8'], shellback: ['Shellback', 39, '#a8d090'], kraken: ['The Kraken (Elite · 5 players)', 40, '#b890f0'], hvitserk: ['Hvitserk (Elite · 3 players)', 37, '#e0b43a'], ghostmaw: ['Ghostmaw (Elite · 3 players)', 39, '#d8f0f8'],
    voidmoth: ['Void Moth', 40, '#c7a8ff'], crystalwyrm: ['Crystalwyrm', 41, '#6de8ff'], orbitbeetle: ['Orbit Beetle', 42, '#f4a43a'], eclipsedryad: ['Eclipse Dryad', 43, '#9ed17a'], meteorgolem: ['Meteor Golem', 45, '#b39bd1'],
    cometmaw: ['Cometmaw (Elite · 3 players)', 42, '#8fd8ff'], eclipsequeen: ['Eclipse Queen (Elite · 3 players)', 44, '#c49af0'], orbitwarden: ['Orbit Warden (Elite · 3 players)', 45, '#ffd68a'],
    miragejackal: ['Mirage Jackal',45,'#e7b990'], shardscarab:['Shard Scarab',46,'#99e6dc'], glassharrier:['Glass Harrier',47,'#d5c5ff'], prismsentinel:['Prism Sentinel',48,'#d5e9ed'], mirrorqueen:['Mirror Queen (Elite · 3 players)',49,'#e7b8ff'], sunshard:['Sunshard (Elite · 5 players)',50,'#ffd58a'],
    bronzemantis:['Bronze Mantis',50,'#c8a66b'], gearling:['Gearling',51,'#9bc2be'], orbitseer:['Orbit Seer (ranged)',52,'#a3dce4'], chronoguard:['Chronoguard',53,'#b4a7ba'], pendulummatron:['Pendulum Matron (Elite · 3 players)',54,'#e1b5a9'], epochengine:['Epoch Engine (Elite · 5 players)',55,'#dab47d'], mainspringwyrm:['Mainspring Wyrm (Elite)',53,'#e6c27a'], shatterhorn:['Shatterhorn (Elite)',48,'#f0a8d0'], lamphermit:['Lamphouse Hermit (Elite · 3 players)',63,'#9fd2e8'], stormtusk:['Stormtusk (Elite)',62,'#d4ecff'],
    glowcapgrazer:['Glowcap Grazer',55,'#bbffae'], silkwing:['Silkwing',56,'#c7f8ee'], rootlurker:['Rootlurker',57,'#c9ae83'], lanternwraith:['Lantern Wraith (ranged)',58,'#b8ffa5'], mireheart:['Mireheart (Elite · 3 players)',58,'#efb9ba'], silverwidow:['Silver Widow (Elite · 3 players)',59,'#e9b9ff'], nightbloom:['Nightbloom (Elite · 5 players)',60,'#eafca1'],
    dew_moth:['Dew Moth',60,'#a8d5cf'], lumen_eel:['Lumen Eel',60,'#9af2d7'], rootbell:['Rootbell',60,'#f8e8ad'],
    tideglass_heron:['Tideglass Heron (Boss · 5 players)',60,'#a8d5cf'], hourpetal_stag:['Hourpetal Stag (Boss · 5 players)',60,'#f8e8ad'], moonskein_weaver:['Moonskein Weaver (Boss · 5 players)',60,'#f0a6be'],
    moonwell_echo:['Moonwell Echo (Boss · 5 players)',60,'#91f6e2'],
    saltclaw:['Saltclaw',60,'#d5e6d6'], stormgull:['Stormgull',61,'#f2f1db'],
    glassray:['Glassray',62,'#b7eee5'], breakersentinel:['Breaker Sentinel',64,'#d3d3c4'],
    maelstromheart:['Maelstrom Heart (Elite · 5 players)',65,'#f3efff'],
    meadowhare:['Meadow Hare',65,'#eed4a1'],sunbacksnail:['Sunback Snail',66,'#f2ebbd'],
    brushfox:['Brush Fox',67,'#d57b49'],spadebadger:['Spadeclaw Badger',68,'#e7e1c8'],
    honeyjaw:['Old Honeyjaw (Elite · 3 players)',69,'#ffe497'],
    wickerwarden:['Wicker Warden (Elite · 5 players)',70,'#fce3a2'],
    ribbongecko:['Ribbon Gecko',70,'#31c7bd'],balloonbeetle:['Balloon Beetle',71,'#b277db'],
    paintedmacaw:['Painted Macaw',72,'#52bbdf'],jesterling:['Jesterling',73,'#d36ab3'],
    paradegryphon:['Parade Gryphon (Elite · 3 players)',74,'#f7bb72'],
    maskcolossus:['Masquerade Colossus (Elite · 5 players)',75,'#ae94dc'], whorlshell:['Whorlshell (Elite · 3 players)',73,'#f2b8e8'],
    orchidmantis:['Orchid Mantis',75,'#d5ef83'],canopyglider:['Canopy Glider',76,'#59c0b5'],
    poolcaiman:['Blackwater Caiman',77,'#6ea58c'],drumgorilla:['Drum Gorilla',78,'#c69a70'],
    jadeanaconda:['Jade Anaconda (Elite · 3 players)',79,'#4dc098'], rootcentipede:['Hollowroot Centipede (Elite · 3 players)',77,'#c8e68a'],
    crownjaguar:['Crown Jaguar (Elite · 5 players)',80,'#f1ce73'],
    sapbeetle:['Sap Beetle',80,'#e3ae59'],lanternhornet:['Lantern Hornet',80,'#d7cf74'],
    mosslemur:['Moss Lemur',80,'#c8d68a'],barkmimic:['Bark Mimic',80,'#c5a479'],
    sandhopper:['Sandhopper',80,'#ca9958'],dunefennec:['Dune Fennec',81,'#d6a278'],glassscorpion:['Glass Scorpion',82,'#71bed0'],sunvulture:['Sun Vulture',83,'#c69b76'],
    avalanchebear:['Avalanche Bear (Elite)',92,'#cfe0f2'],harrowox:['Harrow Ox (Elite)',69,'#b8a07a'],equinoxstag:['Equinox Stag (Elite)',98,'#d49a52'],lanternqueen:['Lantern Queen (Elite · 3 players)',82,'#f6e27a'],barkcolossus:['Heartbark Colossus (Elite · 5 players)',84,'#b6965f'],dunecolossus:['Dune Colossus (Elite · 3 players)',84,'#d2a274'],mirageroc:['Mirage Roc (Elite · 5 players)',85,'#8dc3c6'],
    snowhare:['Snow Hare',85,'#c8dce4'],iceotter:['Ice Otter',86,'#86b3c5'],frostheron:['Frost Heron',87,'#b4d7e0'],glaciercrab:['Glacier Crab',88,'#66b4d0'],
    bellmammoth:['Bell Mammoth (Elite · 3 players)',88,'#d8ab68'],auroramanta:['Aurora Manta (Elite · 4 players)',89,'#68bcb8'],crevasseleviathan:['Crevasse Leviathan (Elite · 5 players)',90,'#77c9e4'],
    screeferret:['Scree Ferret',90,'#c4a78a'],stoneibex:['Stone Ibex',91,'#baa88c'],slateraven:['Slate Raven',92,'#828fa0'],ridgeadder:['Ridge Adder',93,'#a1ad87'],
    cairnbehemoth:['Cairn Behemoth (Elite · 3 players)',93,'#d0b38d'],whitebarktitan:['Whitebark Titan (Elite · 4 players)',94,'#e7dfc8'],stormcondor:['Storm Condor (Elite · 5 players)',95,'#91c9c7'],
    brooknewt:['Brook Newt',95,'#76c9ae'],sundarter:['Sun Darter',96,'#ffcf63'],acornmimic:['Acorn Mimic',97,'#c17b48'],snowstoat:['Snow Stoat',98,'#d9f5f9'],
    bloomtortoise:['Bloom Tortoise (Elite)',95,'#9bd579'],petalchimera:['Petal Chimera (Elite)',96,'#ec91c2'],rainseraph:['Rain Seraph (Elite)',97,'#8dd9dc'],
    glasslion:['Glass Lion (Elite)',96,'#ffc06d'],sunwheel:['Sunwheel (Elite)',97,'#ffe67d'],firephoenix:['Fire Phoenix (Elite)',98,'#f18c58'],
    lanternowl:['Lantern Owl (Elite)',97,'#e5a76e'],harvestreaper:['Harvest Reaper (Elite)',98,'#ac6c4b'],ambermantis:['Amber Mantis (Elite)',99,'#f2b861'],
    rimesaber:['Rime Saber (Elite)',97,'#a4d9ed'],snowgiant:['Snow Giant (Elite)',98,'#d8eff7'],longnightwyrm:['Longnight Wyrm (Elite)',99,'#9abbd9'],
    ram: ['Stormram', 29, '#8fe0ff'], oakhorn: ['Oakhorn (Elite · 3 players)', 25, '#ff9a3a'], hrungnir: ['Hrungnir (Elite · 5 players)', 30, '#7ab4ff'],
    slagmaw: ['Slagmaw (Elite)', 10, '#e0702a'], ashwing: ['Ashwing (Elite)', 10, '#8a8078'], grinch: ['The Grinch (Elite)', 1, '#badb73'],
    bloomwarden: ['The Bloomwarden (Elite)', 1, '#ef829d'], birchcrown: ['The Birchcrown Guardian (Elite)', 1, '#ef829d'], briarheart: ['The Briarheart (Elite)', 1, '#e8c967'],
    starrocketeer: ['The Starfire Rocketeer (Elite)', 1, '#e8c967'], hoarhorn: ['Hoarhorn (Elite)', 15, '#d8e4ee'], whitewail: ['Whitewail (Elite)', 15, '#eef6fc'],
    shardback: ['Shardback (Elite)', 15, '#7ac8ee'], hollow_rider: ['The Hollow Rider (Elite)', 1, '#ffbd62'], bellowmaw: ['Bellowmaw (Elite)', 20, '#a8c860'],
    rustmarshal: ['Rustmarshal (Elite)', 20, '#b86a3a'], hangedking: ['The Hanged King (Elite)', 26, '#b8a8c8'], skoll: ['Sköll, the Gale-Alpha (Elite)', 31, '#e4f0ff'],
    shardking: ['The Shard-King (Elite)', 33, '#bfe9ff'], heimdallr: ["Heimdall's Shade (Elite)", 35, '#cfd8f0'], ambergolem: ['Amber Sap Golem (Elite)', 83, '#f2b445'],
    cobaltbasilisk: ['Cobalt Basilisk (Elite)', 83, '#9ad0f0'], oldtusker: ['Old Tusker (Elite)', 7, '#8a6548'], orchardqueen: ['The Orchard Queen (Elite)', 7, '#f8d040'],
    tidecrusher: ['Tidecrusher (Elite)', 7, '#5cae94'],
  };
  for (const e of CATHEDRAL_ENEMIES) KINDS[e.kind]=[e.name+(e.boss?' (Boss)':''),e.level,e.color];
  const kindInfo = kind => KINDS[kind] || [kind, 1, '#ff6b8a'];
  const travelMasters = z => (z.npcs || []).filter(n => n.travelStop);
  const isInterior = z => z && (z.players > 0 || z.interior || z.theme === 'heartwood');
  const onWorldSheet = z => z && !!z.place?.polygon && !z.sealedTemplate && z.theme !== 'arena';
  const SEALED = { year_bloom_gate: 'Blooming Labyrinth', year_solar_gate: 'Solar Crucible', year_amber_gate: 'Amber Archive', year_solstice_gate: 'Silent Solstice' };
  // Fog of war: the server saves which of a zone's 3x3 cells the character has stood in (Field.explored, one bitmask per
  // zone). Nothing from an unvisited cell is shown: not its ground, gates, camp, enemies or people.
  const CELLS = 9;
  const maskOf = i => { const e = window.Field?.explored; return e ? (e[i] || 0) : (1 << CELLS) - 1; };
  const visited = i => maskOf(i) !== 0;
  const charted = i => { let n = 0; for (let b = maskOf(i); b; b >>= 1) n += b & 1; return n; };
  const known = (i, x, y) => window.Field.fog.seen(i, x, y);
  function el(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined && text !== null) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  let zones = null, graph = [], tiles = [], nameNodes = [], fogSignature = '', view = 'world', current = 0, previousFocus = null, highlight = null, selectedPerson = null, tickTimer = 0, tileY = .54;
  const cache = new Map();

  function load() {
    if (zones) return zones;
    const W = window.WORLD_MAP;
    zones = [{ ...W, theme: 'meadow', name: W.name || 'Greenmeadow', levels: W.levels || [1,5], paths: W.paths || window.Field?.meadowPaths || [] },
      ...(W.zones || []).map(z => ({ theme: 'ember', paths: [], ...z }))];
    zones.forEach((z, i) => {
      z.portals ||= [];
      const levels = z.levels || (() => { const l = z.slimes.filter(s => s.kind !== 'big').map(s => kindInfo(s.kind)[1]); return l.length ? [Math.min(...l), Math.max(...l)] : null; })();
      z.range = levels;
      z.place = LAYOUT[i];
    });
    // Each directed edge is a real gate. The graph also keeps the city and private dungeon branches.
    graph = zones.map((z, i) => z.portals.filter(p => Number.isInteger(p.to) && zones[p.to] && p.to !== i).map(p => ({ to: p.to, id: p.id, x: p.x, y: p.y })));
    return zones;
  }
  function route(from, to) {
    if (from === to) return [from];
    const queue = [from], prev = new Map([[from, -1]]);
    for (const zone of queue) for (const gate of graph[zone] || []) {
      if (!visited(gate.to) || prev.has(gate.to)) continue;
      prev.set(gate.to, zone);
      if (gate.to === to) { const path = [to]; for (let n = zone; n !== -1; n = prev.get(n)) path.unshift(n); return path; }
      queue.push(gate.to);
    }
    return [];
  }

  // ---------- ground ----------
  function objectColour(o, theme) {
    if(o.kind.startsWith('ew_')) return o.kind==='ew_lava'?'#ed864a':o.kind==='ew_door'?'#f0bd80':'#82717a';
    const fen = theme === 'fen', frost = theme === 'frost', ember = theme === 'ember', wyrd = theme === 'wyrd';
    switch (o.kind) {
      case 'skypine': return '#52c0a0';
      case 'prism': return '#b9a0ff';
      case 'orrery': return '#f4c981';
      case 'moonspore': return '#c4f4af';
      case 'column': return '#e8ecff';
      case 'skyrock': return '#aab6d8';
      case 'cloudpuff': return '#f0f4ff';
      case 'wardstone': case 'windcairn': case 'spirelight': case 'pylon': case 'hallgate': return '#ffd36a';
      case 'nest': return '#8a6a4a';
      case 'reefwall': return '#d86a78';
      case 'kelp': return '#2a8a5a';
      case 'coral': case 'anemone': return '#e0708a';
      case 'tidebell': return '#ffd36a';
      case 'clam': case 'sunkencolumn': return '#d8d4c4';
      case 'shiprib': case 'anchor': return '#8a6a4a';
      case 'deeprock': case 'vent': return '#5a6678';
      case 'pearllamp': return '#c8fff0';
      case 'lava': return '#ff6a2a';
      case 'ice': return '#4f93c8';
      case 'water': return theme === 'sunward' ? '#70bcd4' : wyrd ? '#2f6f9a' : theme === 'frost' ? '#2f77c0' : fen ? '#244f5c' : '#3f86a4';
      case 'oak_tree': case 'apple_tree': case 'willow_tree': return '#285d30';
      case 'birch_tree': return '#538547';
      case 'hawthorn_bush': return '#6a9d51';
      case 'wildflowers': return '#efe49d';
      case 'vale_cottage': case 'watermill': case 'meadow_cottage': case 'meadow_mill': return '#f2d9ad';
      case 'chapel_ruin': return '#c4bca8';
      case 'elder_hollow_gate': return '#f8df91';
      case 'stone_bridge': return '#e0d3ac';
      case 'fan_topiary': return '#58c5d0';
      case 'worldheart_trunk': case 'hollow_arch': return '#e9d78c';
      case 'heartwood_vault': return '#ffe0a1';
      case 'heartwood_core': return '#a5e6af';
      case 'lapis_astrolabe': return '#f0d59c';
      case 'lapis_oasis': return '#5dc5c4';
      case 'lapis_date_palm': return '#6ea77a';
      case 'hanging_pod': case 'canopy_market': case 'amber_library': return '#b8d181';
      case 'festival_bloom': return '#f4c65e';
      case 'ribbon_pole': case 'pinwheel': case 'confetti_lantern': return '#ef6998';
      case 'silk_pavilion': case 'painted_stall': return '#f7d36f';
      case 'rw_blossom_tree': return '#f0a0c4';
      case 'parade_standard': case 'mask_dais': case 'grand_pavilion_gate': return '#fff0b5';
      case 'jungle_water': case 'jade_pool': return '#48b4bb';
      case 'kapok_tree': case 'strangler_fig': return '#1d6047';
      case 'banana_palm': case 'giant_fern': case 'hanging_vines': return '#68b871';
      case 'orchid_cluster': case 'glow_mushroom': return '#e3a5c2';
      case 'banyan_lodge': case 'boardwalk_stall': case 'root_bridge': return '#c9b075';
      case 'jaguar_totem': case 'rain_crown_temple': return '#f0d889';
      case 'crag': return '#4a4a58';
      case 'pine': return '#1f4a3a';
      case 'beacon': return '#ff9a2e';
      case 'gallows': case 'ribcage': return '#d8d0b8';
      case 'elderash': return '#8a5a2a';
      case 'thicket': return '#6a2f58';
      case 'tree': return wyrd ? '#a8451e' : fen ? '#1b4a2a' : frost ? '#1f5a52' : ember ? '#150f13' : '#1f6b3a';
      case 'spire': return wyrd ? '#d8d8c8' : fen ? '#b8c0b0' : frost ? '#8ccdf0' : '#4b3b5e';
      case 'crag_peak': return '#d8d2cc';
      case 'rime_peak': return '#eef3f8';
      case 'rock': return wyrd ? '#7a7a80' : fen ? '#6b7a68' : frost ? '#7f93aa' : ember ? '#6a6672' : '#8a93a8';
      case 'rampart': return '#6f7078';
      case 'eye_wall': return '#527c8e';
      case 'eye_lamp': case 'eye_lens': case 'eye_rune': return '#a3eee5';
      case 'span_wall': return '#526894';
      case 'span_brazier': case 'span_prism': case 'span_obelisk': case 'span_arch': return '#9bf0ff';
      case 'elder_wall': return '#6e6043';
      case 'elder_lantern': case 'elder_crown': case 'elder_seed': return '#c9e29e';
      case 'vaultwall': return '#5d6482';
      case 'pillar': return '#a3abc0';
      case 'brazier': return '#ff9a3a';
      case 'torch': return '#ffcf6a';
      case 'sarcophagus': return '#6a7088';
      case 'bones': return '#d6cfb6';
      case 'tower': return '#3f6a8a';
      case 'stall': return '#e0a040';
      case 'aetherhouse': return o.color || '#b9e4dc';
      case 'astrolabe': case 'moonobelisk': case 'glasslamp': return '#f2dfb2';
      case 'nacrehouse': case 'nacrestall': case 'house': case 'chapel': return o.color || '#a08060';
      case 'crystal': case 'obelisk': return '#a4e9e3';
      case 'astraltree': return '#244f64';
      case 'starstone': return '#637994';
      case 'starbloom': return '#d8afe9';
      case 'astralshrub': return '#5eaa91';
      case 'astrolamp': case 'starwell': return '#ffe2a0';
      case 'astralhouse': case 'observatory': return '#94bbc5';
      case 'mirrorwall': return '#e8d9ef';
      case 'sunspire': case 'lens_pillar': return '#ffe3ae';
      case 'glassstone': return '#9b8ca8';
      case 'saltbrush': return '#d8c9c3';
      case 'mooncaps': case 'sporelamp': case 'glowmoss': return '#c4f4af';
      case 'gloomstalk': case 'sporefern': return '#618f76';
      case 'moonstone': case 'moonwell': case 'moonaltar': return '#b5cbb8';
      case 'moonmirror': return '#f8e8ad';
      case 'moonlily': return '#c6e4d6';
      case 'moonreed': return '#9af2d7';
      case 'lamphouse': return '#97b9a2';
      case 'shade_tent': return '#a5798f';
      case 'bush': return fen ? '#3f6a3a' : frost ? '#4a8a78' : ember ? '#3a2a30' : '#2f8a45';
      default: return '#8a7a62';
    }
  }
  const FEATURE = new Set(['lava', 'ice', 'water', 'thicket']);
  const RADIUS = { crag: 1.3, pine: 1.4, elderash: 3.5, lava: 1.5, water: 1.1, ice: 1.15, thicket: 1.15, tree: 1.4, bush: .8, rock: .9, spire: 1, lamp: .5, flowers: .5 };
  // What lies past the zone's outline: the sea along a coast, deeper farther out, and the neighbouring lands faint in the dusk.
  function beyond(g, z, k) {
    const n = z.size, kind = new Uint8Array(n * n), dist = new Uint16Array(n * n); let front = [];
    z.shapeFloor.forEach((row, y) => { for (let x = 0; x < n; x++) if (row[x] === '#') { kind[y * n + x] = 1; front.push(y * n + x); } });
    const edge = (x, y) => { const e = z.shapeEdge?.[y]?.[x]; return !e || e === ' ' ? 0 : e.charCodeAt(0); };
    for (let d = 1; front.length; d++) { const next = []; for (const i of front) { const x = i % n, y = (i / n) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= n || b >= n) continue; const j = b * n + a; if (kind[j]) continue; kind[j] = edge(a, b) || (kind[i] === 1 ? 108 : kind[i]); dist[j] = d; next.push(j); } } front = next; }
    const blend = (p, q, t) => { const v = MapInk.rgb(p), w = MapInk.rgb(q); return `rgb(${v.map((e, i) => Math.round(e + (w[i] - e) * t))})`; }, nb = z.shape?.neighbours || [], NIGHT = '#101c26', memo = new Map();
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const q = kind[y * n + x], d = dist[y * n + x]; if (q === 1) continue; const key = q * 1000 + Math.min(d, 60); let c = memo.get(key);
      if (!c) { const land = q >= 65 && q <= 90 ? GROUND[zones[nb[q - 65]]?.theme] || '#4a5040' : q === 108 || q === 98 ? '#4a5040' : null; c = land ? blend(land, NIGHT, Math.min(.84, .46 + d / 60)) : d <= 1 ? '#8fc4c0' : d <= 3 ? '#4f97a4' : blend('#2f7288', '#163448', Math.min(1, d / 34)); memo.set(key, c); }
      g.fillStyle = c; g.fillRect(x * k, y * k, k + .6, k + .6);
    }
  }
  function paint(index, px) {
    const showSpirit = !!window.Field?.hero?.dead;
    const key = `${index}:${px}:${showSpirit ? 1 : 0}`; if (cache.has(key)) { const c = cache.get(key); cache.delete(key); cache.set(key, c); return c; }
    const z = zones[index], k = px / z.size, c = document.createElement('canvas'); c.width = c.height = px;
    const g = c.getContext('2d');
    g.fillStyle = GROUND[z.theme] || '#6a8f7e'; g.fillRect(0, 0, px, px);
    if(z.gmOnly)for(let y=0;y<z.size;y++)for(let x=0;x<z.size;x++){g.fillStyle=GMIsland.ground(x,y,0,false,0);g.fillRect(x*k,y*k,k+.1,k+.1);}
    if(z.theme==='yearwheel'){const half=px/2;for(const [x,y,c] of [[0,0,'#c3dfeb'],[half,0,'#c88055'],[0,half,'#8acb83'],[half,half,'#ecc274']]){g.fillStyle=c;g.fillRect(x,y,half,half);}g.fillStyle='#f5e4b4';g.beginPath();g.arc(half,half,px*.028,0,6.283);g.fill();}
    let seed = 7 + index * 131; const rnd = () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296;
    if (z.theme !== 'sky') for (let n = 0; n < 70; n++) { g.fillStyle = rnd() < .5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.07)'; g.beginPath(); g.arc(rnd() * px, rnd() * px, (4 + rnd() * 9) * k, 0, 6.283); g.fill(); }
    if (z.groundSpans) { const own = window.Field?.groundPalette?.(z.theme) || []; for (const [y, a, b, q] of z.groundSpans) if (own[q]) { g.fillStyle = own[q]; g.fillRect(a * k, y * k, (b - a + 1) * k + .6, k + .6); } }   // the kinds of ground the zone is made of
    g.lineCap = g.lineJoin = 'round'; g.strokeStyle = g.fillStyle = DIRT[z.theme] || '#dac8a0'; g.lineWidth = 2.8 * k;
    for (const p of z.paths || []) { g.beginPath(); p.forEach(([x, y], i) => i ? g.lineTo(x * k, y * k) : g.moveTo(x * k, y * k)); g.stroke(); }
    if (z.theme === 'meadow') { const o = z.shape ? z.shape.offset : [0, 0]; g.beginPath(); g.arc((36 + o[0]) * k, (36 + o[1]) * k, 3.5 * k, 0, 6.283); g.fill(); }
    if (z.shapeFloor) beyond(g, z, k);
    (z.sky || []).forEach((row, y) => { for (let x = 0; x < z.size; x++) { const c = row[x]; if (c && c !== ' ') { g.fillStyle = c === '=' ? '#f0c8f4' : '#8ad4b8'; g.fillRect(x * k, y * k, k + .6, k + .6); } } });   // floating islands and their bridges
    (z.moonwellFloor || []).forEach((row,y)=>{for(let x=0;x<z.size;x++){const c=row[x];if(c&&c!==' '){g.fillStyle=c==='='?'#f8e8ad':'#a8d5cf';g.fillRect(x*k,y*k,k+.6,k+.6);}}});
    (z.forgeFloor || z.blackhourFloor || z.longshipFloor || []).forEach((row,y)=>{for(let x=0;x<z.size;x++)if(row[x]==='='){g.fillStyle=z.forgeFloor?'#b4a09c':z.blackhourFloor?'#87749b':Math.abs(x+.5-64)<2?'#668c80':'#bf9c71';g.fillRect(x*k,y*k,k+.6,k+.6);}});
    for (const [x0, y0, x1, y1] of (z.forgeFloor || z.longshipFloor || z.blackhourFloor ? [] : z.rooms || [])) { g.fillStyle = '#2f3347'; g.fillRect(x0 * k, y0 * k, (x1 - x0) * k, (y1 - y0) * k); }   // a dungeon's floor
    const PAVE = z.theme === 'asterion' ? {1:'#9ec6d9',2:'#edd9ad',3:'#c99bbf'} : { 1: '#b6a98c', 2: '#ece2c8', 3: '#b8765a' };
    for (const r of z.roads || []) {
      g.fillStyle = g.strokeStyle = PAVE[r.t] || '#b6a98c';
      if (r.x0 !== undefined) g.fillRect(r.x0 * k, r.y0 * k, (r.x1 - r.x0) * k, (r.y1 - r.y0) * k);
      else if (r.r0 !== undefined) { g.lineWidth = (r.r1 - r.r0) * k; g.beginPath(); g.arc(r.x * k, r.y * k, (r.r0 + r.r1) / 2 * k, 0, 6.283); g.stroke(); }
      else { g.beginPath(); g.arc(r.x * k, r.y * k, r.r * k, 0, 6.283); g.fill(); }
    }
    if (z.city && z.theme !== 'city' && z.theme !== 'nacre' && z.theme !== 'asterion') for (const t of [z.city, ...(z.camps || [])]) {
      g.fillStyle = { meadow: '#d8cbb0', ember: '#88705d', frost: '#8fa6bd', fen: '#6a5238', wyrd: '#8a6a44', sky: '#cdd2f2', deep: '#4a7a82', astral: '#8fa9b2', prismwaste: '#c5a58d', orrery: '#a58a77', moonspore: '#719b83', stormglass:'#55798a', sunward:'#76ad56', ribbonwild:'#e5a8c5',tanglecrown:'#65ad70',lapiserg:'#d6ad72',yearwheel:'#e9daa9' }[z.theme];
      g.fillRect(t.x0 * k, t.y0 * k, (t.x1 - t.x0) * k, (t.y1 - t.y0) * k);
    }
    const objects = (z.objects || []).filter(o => o.kind !== 'post' && o.kind !== 'void');
    const colourOf = o => z.theme==='yearwheel' ? (o.kind.includes('gate')?'#ffe9a6':o.kind.includes('lodge')?'#e5c3a2':o.kind.includes('pool')?'#75c8d0':['#84bd79','#e7a950','#bf6e45','#b5dce5'][(o.x<200?(o.y<200?3:0):(o.y<200?2:1))]) : objectColour(o, z.theme);
    const radiusOf = o => (o.kind === 'water' || o.kind === 'ew_lava' ? o.r : RADIUS[o.kind] || .8) * k, fluid = objects.filter(o => (FEATURE.has(o.kind) || o.kind === 'ew_lava') && !o.width);
    // Water, ice and lava first with their banks, all banks before all surfaces, so pools that touch become one; then the sheet is painted, and what stands on it is drawn on top.
    for (const o of fluid) { g.fillStyle = MapInk.tone(colourOf(o), o.kind === 'thicket' ? -.3 : /lava/.test(o.kind) ? -.62 : .42); g.beginPath(); g.arc(o.x * k, o.y * k, radiusOf(o) + .5 * k, 0, 6.283); g.fill(); }
    for (const o of fluid) { g.fillStyle = colourOf(o); g.beginPath(); g.arc(o.x * k, o.y * k, Math.max(1, radiusOf(o)), 0, 6.283); g.fill(); }
    MapInk.finish(c, k, 7 + index, z.players || z.rooms ? { warp: .28, relief: .7 } : z.gmOnly ? { warp: .4 } : {});
    for (const o of objects.filter(o => !fluid.includes(o)).sort((a, b) => a.y - b.y)) {
      const fill = /^(grand)?fountain$/.test(o.kind) ? '#58a8d8' : o.kind === 'meetingstone' ? '#59d9ff' : colourOf(o), r = /fountain|meetingstone/.test(o.kind) ? Math.max(2, (o.r || 1) * k) : Math.max(1, radiusOf(o));
      MapInk.mark(g, o.kind, o.x * k, o.y * k, o.width ? k : r, fill, o.width ? Math.max(1.4, o.width * k) : 0, o.width ? Math.max(1.4, o.depth * k) : 0);
    }
    if (z.city && z.theme !== 'city' && z.theme !== 'nacre' && z.theme !== 'asterion') for (const t of [z.city, ...(z.camps || [])]) { g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(t.plaza.x * k, t.plaza.y * k, Math.max(2, 2.4 * k), 0, 6.283); g.fill(); }
    for (const n of (z.npcs||[]).filter(n=>(!n.season||window.Seasonal?.isActive(n.season))&&(showSpirit||n.art!=='spirit_guide'))) { g.fillStyle = '#f5d477'; g.beginPath(); g.arc(n.x * k, n.y * k, Math.max(1, .55 * k), 0, 6.283); g.fill(); }
    cache.set(key, c); let kept = 0; for (const [old, m] of [...cache].reverse()) { kept += m.width * m.height * 4; if (kept > 30e6 && m !== c) { cache.delete(old); m.width = m.height = 0; } }      // some 30 MB of maps stay, the last ones opened
    return c;
  }
  function copy(canvas, source) { canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); canvas.getContext('2d').drawImage(source, 0, 0, canvas.width, canvas.height); }

  // ---------- world view ----------
  const rangeText = z => z.range ? (z.range[0] === z.range[1] ? `Lv ${z.range[0]}` : `Lv ${z.range[0]}–${z.range[1]}`) + (z.players ? ` · ${z.players} players` : '') : 'Safe city';
  const shortName = name => {
    const words = name.replace(/^The /, '').replace(/ — .*/, '').split(/\s+/);
    const choice = words.at(-1);
    return choice.length <= 10 ? choice : choice.slice(0, 8) + '…';
  };
  function portalSide(z, p) {
    const dx = p.x / z.size - .5, dy = p.y / z.size - .5;
    return Math.abs(dx) >= Math.abs(dy) ? [Math.sign(dx) || 1, 0] : [0, Math.sign(dy) || 1];
  }
  function returnGate(from, p) {
    return zones[p.to].portals.filter(q => q.to === from).sort((a, b) =>
      Math.hypot(a.x - p.tx, a.y - p.ty) - Math.hypot(b.x - p.tx, b.y - p.ty))[0];
  }
  function connectionKind(i, p, back) {
    const a = zones[i], b = zones[p.to];
    if (a.players || b.players) return 'dungeon';
    if (a.theme === 'heartwood' || b.theme === 'heartwood') return 'interior';
    if (TRANSPORT_GATES.has(p.id)) return 'portal';
    const sa = portalSide(a, p), sb = back && portalSide(b, back);
    return !sb || (sa[0] === sb[0] && sa[1] === sb[1]) ? 'portal' : 'path';
  }
  function portalPoint(z, p) {
    const a = z.place, dx = p.x / z.size - .5, dy = p.y / z.size - .5, n = Math.hypot(dx, dy) || 1;
    return [a.x + a.s / 2 + dx / n * a.s * .48,
            a.y + a.s * tileY / 2 + dy / n * a.s * tileY * .48];
  }
  function svgNode(tag, attrs) { const n = document.createElementNS(NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); return n; }
  function islandPoints(place, index, pad = 0, vertical = tileY) {
    const { x, y, s } = place, cx = x + s / 2, cy = y + s * vertical / 2, points = [];
    for (let n = 0; n < 16; n++) {
      const angle = n / 16 * Math.PI * 2, wobble = 1 + .075 * Math.sin(index * 7 + n * 4.7) + .055 * Math.cos(index * 3 + n * 2.9);
      points.push([cx + Math.cos(angle) * (s / 2 + pad) * wobble,
                   cy + Math.sin(angle) * (s / 2 + pad) * vertical * wobble]);
    }
    return points;
  }
  const pointPath = points => 'M ' + points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join(' L ') + ' Z';
  function islandClip(index) {
    const square = { x: 0, y: 0, s: 100 };
    return 'polygon(' + islandPoints(square, index, 0, 1).map(([x, y]) => `${x.toFixed(1)}% ${y.toFixed(1)}%`).join(',') + ')';
  }
  // ---- the world sheet: continents, coasts, scenery and names ----
  // Ordinary gates form continuous land. Transport/interior gates and private dungeons have distinct
  // connections, so a magical door never masquerades as a geographic neighbour or an invented sea crossing.
  const TRANSPORT_GATES = new Set(['sky_gate', 'stormrift_down', 'maelstrom_down', 'maelstrom_up', 'nacre_gate', 'nacre_deep_gate', 'nacre_astral_gate', 'astral_nacre_gate']);
  const NAMES = { 'Emberwake Caldera': 'Emberwake', 'The Chained Forge': 'Chained Forge', 'Nornroot Barrow': 'Nornroot', 'The Shattered Span': 'Shattered Span', 'The Drowned Longship': 'Longship', 'The Black Hour Foundry': 'Black Hour', 'Greenmeadow': 'Greenmeadow', 'Emberfall Crags': 'Emberfall', 'Rimeveil Glacier': 'Rimeveil', 'Gloamfen': 'Gloamfen', 'Skaldholm': 'Skaldholm', 'The Undervault': 'Undervault', 'Wyrdwood': 'Wyrdwood',
    'Bifrost Reach': 'Bifrost Reach', 'Rán\'s Deep': 'Rán\'s Deep', 'Nacrehold': 'Nacrehold', 'The Drowned Cathedral — Flooded Cloister': 'Cloister', 'The Drowned Cathedral — Coral Reliquary': 'Reliquary', 'The Drowned Cathedral — Grand Nave': 'Grand Nave',
    'Astralhollow': 'Astralhollow', 'The Prismwaste': 'Prismwaste', 'The Obsidian Orrery': 'Orrery', 'The Moonspore Canopy': 'Moonspore', 'Asterion': 'Asterion', 'The Moonwell': 'Moonwell', 'The Stormglass Flats': 'Stormglass', 'Sunward Vale': 'Sunward Vale',
    'The Ribbonwild': 'Ribbonwild', 'The Tanglecrown': 'Tanglecrown', 'Veyrroot Canopy': 'Veyrroot', 'Veyrroot Heartwood': 'Heartwood', 'The Lapis Erg': 'Lapis Erg', 'Frostwake Shelf': 'Frostwake', 'The Cairnspine': 'Cairnspine', 'The Yearwheel': 'Yearwheel',
    'The Eye Below': 'Eye Below', 'The Elder Hollow': 'Elder Hollow', 'The Thousandfold Pavilion': 'Pavilion', 'Temple of the Rain Crown': 'Rain Crown', 'The Seed Vault': 'Seed Vault', 'The Sunken Astrolabe': 'Astrolabe', 'The Thunderheart Gate': 'Thunderheart',
    'The Blooming Labyrinth': 'Blooming', 'The Solar Crucible': 'Crucible', 'The Amber Archive': 'Amber Archive', 'The Silent Solstice': 'Solstice' };
  const labelName = z => NAMES[z.name] || shortName(z.name);
  const DECOR = { ember: 'peak', cairnspine: 'peak', frost: 'snow', frostwake: 'snow', wyrd: 'pine', fen: 'reed', meadow: 'tree', sunward: 'tree', tanglecrown: 'palm', worldtree: 'palm', heartwood: 'palm', moonspore: 'shroom',
    lapiserg: 'dune', prismwaste: 'crystal', astral: 'crystal', ribbonwild: 'flag', yearwheel: 'tree', sky: 'cloud', deep: 'coral', nacre: 'coral', asterion: 'spire', orrery: 'spire', city: 'tree' };
  // One small scenery picture at (x, y), `u` stage units across, drawn into `g`.
  function sceneryIcon(g, kind, x, y, u, rnd) {
    const add = (tag, attrs) => g.append(svgNode(tag, attrs));
    const tri = (cx, base, w, h, fill) => add('path', { d: `M ${cx - w} ${base} L ${cx} ${base - h} L ${cx + w} ${base} Z`, fill });
    switch (kind) {
      case 'peak': case 'snow':
        tri(x - u * .45, y + u * .2, u * .55, u * .85, kind === 'peak' ? '#6a5750' : '#8d9db0'); tri(x + u * .2, y + u * .35, u * .7, u * 1.1, kind === 'peak' ? '#8a7467' : '#b9c9d8');
        add('path', { d: `M ${x + u * .2 - u * .22} ${y + u * .35 - u * .82} L ${x + u * .2} ${y + u * .35 - u * 1.1} L ${x + u * .2 + u * .22} ${y + u * .35 - u * .82} Z`, fill: kind === 'peak' ? '#ff9a4a' : '#ffffff' }); break;
      case 'pine': tri(x, y + u * .5, u * .42, u * .9, '#1e4a30'); tri(x, y + u * .1, u * .34, u * .7, '#2d6b43'); break;
      case 'tree': add('rect', { x: x - u * .07, y: y + u * .1, width: u * .14, height: u * .35, fill: '#5a3d26' }); add('circle', { cx: x, cy: y - u * .1, r: u * .42, fill: '#2f7a3c' }); add('circle', { cx: x - u * .12, cy: y - u * .2, r: u * .2, fill: '#4aa052' }); break;
      case 'palm': add('path', { d: `M ${x} ${y + u * .5} Q ${x + u * .12} ${y} ${x} ${y - u * .4}`, stroke: '#6a4a2a', 'stroke-width': u * .12, fill: 'none' });
        for (const a of [-2.5, -1.7, -.9, -.2]) add('path', { d: `M ${x} ${y - u * .4} q ${Math.cos(a) * u * .45} ${Math.sin(a) * u * .3 - u * .1} ${Math.cos(a) * u * .75} ${Math.sin(a) * u * .1 + u * .3}`, stroke: '#2f9a58', 'stroke-width': u * .13, fill: 'none', 'stroke-linecap': 'round' }); break;
      case 'reed': for (const dx of [-.3, 0, .3]) add('path', { d: `M ${x + dx * u} ${y + u * .4} q ${dx * u * .3} ${-u * .5} ${dx * u * .1} ${-u * .8}`, stroke: '#7a9a5a', 'stroke-width': u * .08, fill: 'none' }); break;
      case 'dune': add('path', { d: `M ${x - u * .7} ${y + u * .3} Q ${x - u * .2} ${y - u * .45} ${x + u * .25} ${y + u * .05} Q ${x + u * .5} ${y + u * .25} ${x + u * .75} ${y + u * .3} Z`, fill: '#e3bd80' }); break;
      case 'crystal': add('path', { d: `M ${x - u * .2} ${y + u * .4} L ${x - u * .3} ${y - u * .1} L ${x} ${y - u * .7} L ${x + u * .3} ${y - u * .1} L ${x + u * .2} ${y + u * .4} Z`, fill: '#c9b4ff' }); add('path', { d: `M ${x} ${y - u * .7} L ${x + u * .3} ${y - u * .1} L ${x + u * .2} ${y + u * .4} L ${x} ${y + u * .3} Z`, fill: '#9a84e0' }); break;
      case 'shroom': add('rect', { x: x - u * .08, y: y, width: u * .16, height: u * .4, fill: '#e8e4d0' }); add('path', { d: `M ${x - u * .42} ${y + u * .05} Q ${x} ${y - u * .7} ${x + u * .42} ${y + u * .05} Z`, fill: '#8fe8b8' }); break;
      case 'flag': add('path', { d: `M ${x} ${y + u * .45} L ${x} ${y - u * .5}`, stroke: '#ffe9a6', 'stroke-width': u * .08 }); add('path', { d: `M ${x} ${y - u * .5} L ${x + u * .55} ${y - u * .32} L ${x} ${y - u * .12} Z`, fill: '#ef6998' }); break;
      case 'cloud': add('path', { d: `M ${x - u * .5} ${y + u * .2} a ${u * .3} ${u * .3} 0 0 1 ${u * .15} ${-u * .45} a ${u * .4} ${u * .4} 0 0 1 ${u * .65} ${u * .1} a ${u * .25} ${u * .25} 0 0 1 ${u * .1} ${u * .35} Z`, fill: '#f0f4ff', 'fill-opacity': .9 }); break;
      case 'coral': add('path', { d: `M ${x} ${y + u * .4} L ${x} ${y - u * .2} M ${x} ${y} L ${x - u * .3} ${y - u * .4} M ${x} ${y - u * .1} L ${x + u * .3} ${y - u * .5}`, stroke: '#e0708a', 'stroke-width': u * .13, 'stroke-linecap': 'round', fill: 'none' }); break;
      case 'spire': add('path', { d: `M ${x - u * .18} ${y + u * .45} L ${x - u * .1} ${y - u * .5} L ${x} ${y - u * .8} L ${x + u * .1} ${y - u * .5} L ${x + u * .18} ${y + u * .45} Z`, fill: '#d9e8ff' }); break;
    }
  }
  function polygonPath(g, points) {
    g.moveTo(points[0][0],points[0][1]);
    for (const [x,y] of points.slice(1)) g.lineTo(x,y);
    g.closePath();
  }
  function insidePolygon(points,x,y) {
    let inside=false;
    for(let i=0,j=points.length-1;i<points.length;j=i++) {
      const a=points[i],b=points[j];
      if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0]) inside=!inside;
    }
    return inside;
  }
  function atlasPosition(index,x,y) {
    const city=ATLAS.cities.find(c=>c.zone===index&&c.parent!==index);
    if(city) return [city.at[0]+(x/zones[index].size-.5)*100,city.at[1]+(y/zones[index].size-.5)*100];
    const a=LAYOUT[index];
    if(a?.polygon && zones[index].shape) {
      const sh=zones[index].shape; let p=[(x+sh.T[0])/sh.k,(y+sh.T[1])/sh.k];
      const r=PROVINCES.get(index),center=r.label||r.seed;
      for(let q=0;q<20&&!insidePolygon(r.polygon,...p);q++) p=[p[0]*.8+center[0]*.2,p[1]*.8+center[1]*.2];
      return p;
    }
    if(a?.polygon) {
      const r=PROVINCES.get(index),center=r.label||r.seed;
      let p=[a.x+x/zones[index].size*a.w,a.y+y/zones[index].size*a.h];
      for(let k=0;k<20&&!insidePolygon(r.polygon,...p);k++) p=[p[0]*.8+center[0]*.2,p[1]*.8+center[1]*.2];
      return p;
    }
    const parent=parentOf(index),gate=zones[parent]?.portals.find(p=>p.to===index);
    return gate ? atlasPosition(parent,gate.x,gate.y) : (PROVINCES.get(parent)||PROVINCES.get(0)).seed;   // the GM island has no gate in Greenmeadow
  }
  const atlasArt = new Image();
  atlasArt.src = ATLAS.background;
  atlasArt.addEventListener('load', () => { if ($('wm-world')?.querySelector('.wm-sea')) bakeAtlas(); });
  // A continuous cloud bank is masked to the island coastline, leaving the ocean
  // and compass visible. Explored ground cuts holes through the cloud layer.
  function islandMask(width, height, padding) {
    // Trace the painted shoreline independently of the inset gameplay provinces.
    // Coordinates are in the original 1758 x 895 artwork; this single silhouette
    // includes all the land between provinces and the northern floating islands.
    const shore = [[710,0],[700,41],[550,42],[535,30],[515,21],[490,16],
      [445,27],[420,34],[371,45],[341,66],[304,90],[278,119],[247,128],
      [236,151],[226,174],[220,203],[204,239],[185,272],[159,306],
      [145,336],[134,365],[134,407],[134,451],[124,492],[126,535],
      [131,573],[145,622],[169,671],[188,696],[199,727],[222,754],
      [252,772],[296,782],[353,787],[400,797],[438,810],[479,830],
      [521,837],[553,833],[588,835],[610,848],[656,854],[686,864],
      [710,871],[748,861],[791,848],[837,829],[880,823],[919,798],
      [947,782],[994,775],[1056,777],[1103,788],[1158,795],[1238,785],
      [1337,785],[1397,779],[1458,744],[1514,710],[1557,673],[1590,631],
      [1612,589],[1630,547],[1633,503],[1628,457],[1623,417],[1617,386],
      [1608,346],[1593,313],[1566,291],[1546,263],[1528,254],[1513,250],
      [1505,231],[1504,202],[1493,171],[1488,131],[1484,104],[1464,84],
      [1424,70],[1377,58],[1341,48],[1337,22],[1310,19],[1252,24],
      [1189,26],[1152,28],[1128,16],[1112,28],[1092,42],[1050,54],
      [1010,67],[975,62],[935,55],[893,45],[855,36],[815,18],[780,0]];
    const mask = document.createElement('canvas');
    mask.width = width + padding * 2; mask.height = height + padding * 2;
    const g = mask.getContext('2d'); g.translate(padding, padding);
    g.scale(width / 1758, height / 895); g.fillStyle = g.strokeStyle = '#fff';
    // Expand well beyond the coast so the blur fades entirely over water.
    g.lineJoin = 'round'; g.lineWidth = 144;
    g.beginPath(); polygonPath(g, shore); g.fill(); g.stroke();
    return mask;
  }
  let atlasClouds = null;
  function cloudBank() {
    if (atlasClouds) return atlasClouds;
    const c = document.createElement('canvas');
    c.width = Math.ceil(STAGE.w / 2); c.height = Math.ceil(STAGE.h / 2);
    const g = c.getContext('2d'), img = g.createImageData(c.width, c.height);
    const hash = (x, y) => {
      let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
    };
    const noise = (x, y) => {
      const ix = Math.floor(x), iy = Math.floor(y);
      let u = x - ix, v = y - iy;
      u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v);
      const a = hash(ix, iy), b = hash(ix + 1, iy), d = hash(ix, iy + 1), e = hash(ix + 1, iy + 1);
      return a + (b - a) * u + (d - a) * v + (a - b - d + e) * u * v;
    };
    for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) {
      // Warped broad billows, overlapping smaller wisps and a light-facing rim.
      const wx = x + 65 * noise(x / 150 + 17, y / 150 + 31);
      const wy = y + 55 * noise(x / 150 + 71, y / 150 + 13);
      let body = 0, amplitude = .55;
      for (let scale = 110; scale >= 3; scale /= 2, amplitude *= .5)
        body += amplitude * noise(wx / scale, wy / scale);
      const puff = Math.min(1, Math.max(0, (body - .22) * 1.8));
      const light = (noise(wx / 40, wy / 40) - noise((wx + 9) / 40, (wy + 13) / 40)) * 32;
      const i = (y * c.width + x) * 4;
      img.data[i] = 61 + puff * 111 + light;
      img.data[i + 1] = 79 + puff * 108 + light;
      img.data[i + 2] = 99 + puff * 99 + light;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Padding keeps land at the image boundary opaque during the coastal blur.
    const padding = 48, mask = islandMask(c.width, c.height, padding);
    // Feather only the coastal alpha, preserving the cloud texture's detail.
    g.globalCompositeOperation = 'destination-in'; g.filter = 'blur(12px)';
    g.drawImage(mask, -padding, -padding); g.filter = 'none';
    mask.width = mask.height = 0;
    atlasClouds = c; return c;
  }
  let coastalLookup = null;
  function extendCoastalClear(clear) {
    if (!coastalLookup) {
      // Assign the offshore cloud apron to the nearest authored land point.
      // Keep province interiors as their own sources, so neighbouring unknown
      // land never clears just because a nearby stretch of coast was explored.
      const w = Math.ceil(STAGE.w / 2), h = Math.ceil(STAGE.h / 2);
      const land = document.createElement('canvas'); land.width = w; land.height = h;
      const g = land.getContext('2d'); g.scale(w / STAGE.w, h / STAGE.h);
      g.fillStyle = '#fff'; g.beginPath();
      for (const r of ATLAS.regions) polygonPath(g, r.polygon);
      g.fill();
      const pixels = g.getImageData(0, 0, w, h).data;
      const nearest = new Int32Array(w * h).fill(-1), queue = new Int32Array(w * h);
      let head = 0, tail = 0;
      for (let i = 0; i < nearest.length; i++) if (pixels[i * 4 + 3] === 255) {
        nearest[i] = i; queue[tail++] = i;
      }
      const add = (from, to) => {
        if (nearest[to] !== -1) return;
        nearest[to] = nearest[from]; queue[tail++] = to;
      };
      while (head < tail) {
        const i = queue[head++], x = i % w;
        if (x > 0) add(i, i - 1);
        if (x + 1 < w) add(i, i + 1);
        if (i >= w) add(i, i - w);
        if (i + w < nearest.length) add(i, i + w);
      }
      land.width = land.height = 0;
      coastalLookup = { w, h, nearest };
    }
    const { w, h, nearest } = coastalLookup;
    const water = document.createElement('canvas'); water.width = w; water.height = h;
    const g = water.getContext('2d'); g.drawImage(clear, 0, 0, w, h);
    const source = g.getImageData(0, 0, w, h).data, extended = g.createImageData(w, h);
    for (let i = 0; i < nearest.length; i++) {
      if (nearest[i] === i || nearest[i] < 0) continue;
      const p = i * 4;
      extended.data[p] = extended.data[p + 1] = extended.data[p + 2] = 255;
      extended.data[p + 3] = source[nearest[i] * 4 + 3];
    }
    g.putImageData(extended, 0, 0);
    clear.getContext('2d').drawImage(water, 0, 0, STAGE.w, STAGE.h);
    water.width = water.height = 0;
  }
  function bakeAtlas() {
    const cv = $('wm-world').querySelector('.wm-sea'); if (!cv) return;
    if (!atlasArt.complete || !atlasArt.naturalWidth) { cv.hidden = true; return; }
    const g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height);
    g.drawImage(atlasArt, 0, 0, STAGE.w, STAGE.h);
    if (ATLAS.regions.some(r => charted(r.zone) < CELLS)) {
      const fog = document.createElement('canvas'), clear = document.createElement('canvas');
      fog.width = clear.width = STAGE.w; fog.height = clear.height = STAGE.h;
      const fg = fog.getContext('2d'), cg = clear.getContext('2d');
      fg.drawImage(cloudBank(), 0, 0, STAGE.w, STAGE.h);
      for (const r of ATLAS.regions) {
        if (!visited(r.zone)) continue;
        const a = zones[r.zone].place, local = document.createElement('canvas');
        local.width = local.height = 220;
        const lg = local.getContext('2d');
        lg.fillStyle = '#fff'; lg.fillRect(0, 0, 220, 220);
        lg.globalCompositeOperation = 'destination-out';
        window.Field.fog.paint(lg, 220, 220, r.zone);
        cg.save(); cg.beginPath(); polygonPath(cg, r.polygon); cg.clip();
        cg.drawImage(local, a.x, a.y, a.w, a.h); cg.restore();
        local.width = local.height = 0;
      }
      extendCoastalClear(clear);
      fg.globalCompositeOperation = 'destination-out';
      fg.filter = 'blur(9px)'; fg.drawImage(clear, 0, 0);
      fg.filter = 'none'; fg.drawImage(clear, 0, 0);
      g.drawImage(fog, 0, 0);
      fog.width = fog.height = clear.width = clear.height = 0;
    }
    cv.hidden = false;
  }
  let worldScroll=[0,0], worldZoom=1;
  function sizeWorld() {
    const body=$('wm-body'),stage=$('wm-world');
    if (!open() || view !== 'world') return;
    // Use the full inner box so scrollbars appearing during zoom do not change the fit scale.
    const width=body.offsetWidth-2*body.clientLeft,height=body.offsetHeight-2*body.clientTop;
    const scaleK=body.getBoundingClientRect().width/(body.offsetWidth||1)||1;
    const minW=matchMedia('(pointer: coarse)').matches?Math.ceil(1200/scaleK):0;
    const w=Math.floor(Math.max(Math.min(width,height*STAGE.w/STAGE.h),minW))*worldZoom,h=w*STAGE.h/STAGE.w;
    Object.assign(stage.style,{width:`${w}px`,height:`${h}px`,marginLeft:`${Math.max(0,(width-w)/2)}px`,marginTop:`${Math.max(0,(height-h)/2)}px`});
    layoutEntrances(stage);
  }
  $('wm-body').addEventListener('wheel',event=>{
    if (!open() || view !== 'world' || !event.deltaY) return;
    event.preventDefault();
    const body=$('wm-body'),stage=$('wm-world'),frame=body.getBoundingClientRect();
    // Window resizing uses CSS scale; wheel coordinates arrive in screen pixels.
    const k=frame.width/body.offsetWidth,x=(event.clientX-frame.left)/k-body.clientLeft,y=(event.clientY-frame.top)/k-body.clientTop;
    const px=(body.scrollLeft+x-stage.offsetLeft)/stage.offsetWidth,py=(body.scrollTop+y-stage.offsetTop)/stage.offsetHeight;
    const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?body.clientHeight:1);
    worldZoom=Math.max(1,Math.min(4,worldZoom*Math.exp(-delta*.002)));
    sizeWorld();
    body.scrollLeft=stage.offsetLeft+px*stage.offsetWidth-x;
    body.scrollTop=stage.offsetTop+py*stage.offsetHeight-y;
    worldScroll=[body.scrollLeft,body.scrollTop];
  },{passive:false});
  new ResizeObserver(()=>sizeWorld()).observe($('wm-body'),{box:'border-box'});
  function buildWorld() {
    const stage=$('wm-world');stage.replaceChildren();tiles=Array(zones.length).fill(null);nameNodes=Array(zones.length).fill(null);tileY=1;
    const sea=el('canvas','','wm-sea');sea.width=STAGE.w;sea.height=STAGE.h;sea.setAttribute('aria-hidden','true');stage.append(sea);
    for(const r of ATLAS.regions) {
      const i=r.zone,z=zones[i],{x,y,w,h}=z.place,tile=el('button','','wm-tile');tile.type='button';tile.dataset.zone=String(i);tile.dataset.theme=z.theme;tile.dataset.branch=z.players?'dungeon':z.city&&!z.slimes.length?'city':'wild';
      Object.assign(tile.style,{left:`${x/STAGE.w*100}%`,top:`${y/STAGE.h*100}%`,width:`${w/STAGE.w*100}%`,height:`${h/STAGE.h*100}%`,clipPath:'polygon('+r.polygon.map(p=>`${(p[0]-x)/w*100}% ${(p[1]-y)/h*100}%`).join(',')+')'});
      tile.setAttribute('aria-label',`${r.name}. Open its map`);
      const hidden=el('span','','wm-tile-label');hidden.append(el('b',r.name),el('small',rangeText(z)));tile.append(hidden);
      const you=el('i','','wm-you');you.hidden=true;tile.append(you);tile.addEventListener('click',()=>zoomTo(i));stage.append(tile);tiles[i]=tile;
      const name=el('button','','wm-name');name.type='button';name.dataset.zone=String(i);name.dataset.kind='zone';
      name.append(el('b',r.name.replace(/^The /,'')),el('small',rangeText(z)));name.addEventListener('click',()=>zoomTo(i));
      const point=r.label||r.seed;Object.assign(name.style,{left:`${point[0]/STAGE.w*100}%`,top:`${point[1]/STAGE.h*100}%`});stage.append(name);nameNodes[i]=name;
    }
    for(const city of ATLAS.cities) {
      const b=el('button','','wm-city');b.type='button';b.dataset.zone=String(city.zone);b.dataset.parent=String(city.parent);b.setAttribute('aria-label',`${city.label}. Open its map`);
      b.append(el('span','', 'wm-city-ring'),el('b',city.label));
      Object.assign(b.style,{left:`${city.at[0]/STAGE.w*100}%`,top:`${city.at[1]/STAGE.h*100}%`});
      b.addEventListener('click',()=>{renderZone(city.zone);setView('zone');$('wm-back').focus();});stage.append(b);
    }
    buildEntrances(stage);refreshFog();
  }
  function parentOf(index) {
    // Interiors may be nested (the Seed Vault is inside Heartwood).
    const seen = new Set();
    while (!PROVINCES.has(index) && !seen.has(index)) {
      seen.add(index);
      const city=ATLAS.cities.find(c=>c.zone===index&&c.parent!==index);
      if(city){index=city.parent;continue;}
      const parent = zones.findIndex((z, i) => i !== index && !z.players && z.portals.some(p => p.to === index));
      if (parent < 0) break;
      index = parent;
    }
    return index;
  }
  function buildEntrances(stage) {
    const entries=[];
    zones.forEach((z,source)=>{
      if(z.players||z.theme==='arena')return;
      for(const p of z.portals)if(isInterior(zones[p.to])&&!zones[p.to].sealedTemplate) entries.push({source,p,parent:parentOf(source)});
    });
    for(const {source,p,parent} of entries) {
      if(!PROVINCES.has(parent))continue;
      const marker=el('button','◆','wm-entrance');marker.type='button';marker.dataset.parent=String(parent);marker.dataset.source=String(source);marker.dataset.portal=p.id;marker.dataset.to=String(p.to);
      marker.title=zones[p.to].name;marker.setAttribute('aria-label',`${zones[p.to].name}. Open its map`);
      marker.addEventListener('click',()=>{renderZone(p.to);setView('zone');$('wm-back').focus();});stage.append(marker);
    }
    layoutEntrances(stage);
    document.fonts.ready.then(()=>{if(stage.isConnected)layoutEntrances(stage);});
  }
  function layoutEntrances(stage) {
    const frame=stage.getBoundingClientRect(),scale=frame.width/STAGE.w;if(!scale)return;
    const occupied=[...stage.querySelectorAll('.wm-name,.wm-city,.wm-city b')].map(n=>{
      const b=n.getBoundingClientRect();return{x:(b.left-frame.left)/scale,y:(b.top-frame.top)/scale,w:b.width/scale,h:b.height/scale};
    }).filter(b=>b.w&&b.h);
    for(const marker of stage.querySelectorAll('.wm-entrance')) {
      const source=+marker.dataset.source,p=zones[source].portals.find(p=>p.id===marker.dataset.portal),region=PROVINCES.get(+marker.dataset.parent);
      const hidden=marker.hidden;marker.hidden=false;const size=marker.getBoundingClientRect().width/scale;marker.hidden=hidden;
      const target=atlasPosition(source,p.x,p.y),pad=size/2+2;
      const [x,y,w,h]=region.box;
      const clear=(px,py)=>!occupied.some(b=>px+pad>b.x&&px-pad<b.x+b.w&&py+pad>b.y&&py-pad<b.y+b.h);
      const search=(x0,y0,x1,y1,ok)=>{const found=[];for(let py=y0;py<=y1;py+=6)for(let px=x0;px<=x1;px+=6){if(px<pad||px>STAGE.w-pad||py<pad||py>STAGE.h-pad)continue;if(ok(px,py)&&clear(px,py))found.push([px,py]);}return found;};
      const nearest=list=>list.sort((a,b)=>Math.hypot(a[0]-target[0],a[1]-target[1])-Math.hypot(b[0]-target[0],b[1]-target[1]))[0];
      const at=nearest(search(x,y,x+w,y+h,(px,py)=>insidePolygon(region.polygon,px,py)))
        ||nearest(search(x-40,y-40,x+w+40,y+h+40,()=>true))
        ||nearest(search(pad,pad,STAGE.w-pad,STAGE.h-pad,()=>true))
        ||target;
      Object.assign(marker.style,{left:`${at[0]/STAGE.w*100}%`,top:`${at[1]/STAGE.h*100}%`});
      occupied.push({x:at[0]-size/2,y:at[1]-size/2,w:size,h:size});
    }
  }

  function refreshFog() {
    fogSignature=JSON.stringify(window.Field.explored);
    for(const r of ATLAS.regions) {
      const i=r.zone,z=zones[i],unseen=!visited(i),tile=tiles[i],name=nameNodes[i];
      tile.disabled=unseen;tile.dataset.fog=unseen?'full':'partial';tile.setAttribute('aria-label',unseen?'Unexplored zone':`${r.name}. Open its map`);
      tile.querySelector('b').textContent=unseen?'':r.name;
      name.hidden=unseen;name.disabled=unseen;name.dataset.fog=unseen?'full':'partial';name.querySelector('b').textContent=unseen?'':r.name.replace(/^The /,'');name.querySelector('small').textContent=unseen?'':rangeText(z);
    }
    for(const city of $('wm-world').querySelectorAll('.wm-city')) {
      const index=+city.dataset.zone;city.hidden=!visited(+city.dataset.parent)&&!visited(index);
    }
    for(const marker of $('wm-world').querySelectorAll('.wm-entrance')) {
      const source=+marker.dataset.source,p=zones[source].portals.find(p=>p.id===marker.dataset.portal);marker.hidden=!known(source,p.x,p.y);
    }
    bakeAtlas();layoutEntrances($('wm-world'));
  }

  // ---------- zone view ----------
  function drawDots(z) {
    const canvas = $('wm-dots'), g = canvas.getContext('2d'), k = canvas.width / z.size;
    g.clearRect(0, 0, canvas.width, canvas.height);
    for (const s of z.slimes || []) {
      if (!known(current, s.x, s.y)) continue;
      const [, , col] = kindInfo(s.kind), dim = highlight && highlight !== s.kind;
      g.globalAlpha = dim ? .18 : 1; g.fillStyle = col; g.strokeStyle = '#10141c'; g.lineWidth = highlight === s.kind ? 3 : 1.5;
      g.beginPath(); g.arc(s.x * k, s.y * k, (highlight === s.kind ? 1.3 : .95) * k, 0, 6.283); g.fill(); g.stroke();
    }
    g.globalAlpha = 1;
  }
  const pos = (z, x, y) => ({ left: `${x / z.size * 100}%`, top: `${y / z.size * 100}%` });
  // Overview coordinates stay inside the province's organic border; detail maps remain exact.
  const youPos = (z,x,y) => {
    const [wx,wy]=atlasPosition(zones.indexOf(z),x,y),a=z.place;
    return {left:`${(wx-a.x)/a.w*100}%`,top:`${(wy-a.y)/a.h*100}%`};
  };
  function renderZone(index) {
    if (current !== index) selectedPerson = null;
    const z = zones[index]; current = index;
    const sheet = $('wm-ground'), px = !window.Water?.software && Math.min(innerWidth, innerHeight) * devicePixelRatio > 860 ? 1536 : 768; if (sheet.width !== px) sheet.width = sheet.height = px;      // no finer than the screen can show
    copy(sheet, paint(index, px)); highlight = null; drawDots(z);
    const fg = $('wm-fog').getContext('2d'); fg.clearRect(0, 0, 768, 768); window.Field.fog.paint(fg, 768, 768, index);
    const markers = $('wm-markers'); markers.replaceChildren();
    for (const p of z.portals) {
      const dest = zones[p.to]; if (dest?.gmOnly && !window.Field?.hero?.gm || !dest || !known(index, p.x, p.y)) continue;
      const gate = el('button', '', 'wm-gate'); gate.type = 'button'; gate.classList.toggle('wm-path-gate',!!p.walk); gate.dataset.portal = p.id; gate.dataset.to = String(p.to); gate.style.setProperty('--glow', PORTAL[dest.theme]);
      Object.assign(gate.style, pos(z, p.x, p.y));
      gate.classList.toggle('low', p.y / z.size > .85); gate.classList.toggle('right', p.x / z.size > .72); gate.classList.toggle('high', p.y / z.size < .08);
      const near = z.portals.find(o => o !== p && known(index, o.x, o.y) && Math.hypot(o.x - p.x, o.y - p.y) < z.size * .14);   // close gates put their labels on opposite sides
      if (near) gate.classList.add(p.x < near.x ? 'west' : 'east');
      const away = visited(p.to) || isInterior(dest);
      gate.append(el('span', away ? `to ${dest.name}` : 'to unexplored lands', 'wm-gate-label'));
      gate.setAttribute('aria-label', away ? `${p.name}, leads to ${dest.name}. Open its map` : `${p.name}, leads to unexplored lands`);
      if (!away) { gate.disabled = true; gate.dataset.unexplored = 'true'; }
      gate.addEventListener('click', () => { highlight = null; renderZone(p.to); setView('zone'); });
      markers.append(gate);
    }
    for (const o of z.objects || []) {
      const name = SEALED[o.kind]; if (!name || !known(index, o.x, o.y)) continue;
      const seal = el('span', `◆ ${name} · sealed`, 'wm-sealed');
      seal.setAttribute('role', 'img'); seal.setAttribute('aria-label', `${name}, sealed dungeon entrance`);
      Object.assign(seal.style, pos(z, o.x, o.y)); markers.append(seal);
    }
    for (const c of [z.city, ...(z.camps || [])].filter(Boolean)) if (known(index, c.plaza.x, c.plaza.y)) {
      const hub = el('span', c.name === z.name ? 'City centre' : c.name, 'wm-hub'); hub.dataset.hub = 'true';
      Object.assign(hub.style, pos(z, c.plaza.x, c.plaza.y)); markers.append(hub);
    }
    for (const n of travelMasters(z)) {
      const marker = el('span', '', 'wm-travel'); marker.dataset.npc = n.id;
      marker.setAttribute('role', 'img'); marker.setAttribute('aria-label', `${n.name}, travel master at ${n.travelStop}`);
      marker.append(el('i', '✦'), el('b', 'Travel Master'));
      Object.assign(marker.style, pos(z, n.x, n.y)); markers.append(marker);
    }
    const me = el('span', '', 'wm-me'); me.append(el('i'), el('b', 'You')); me.hidden = true; me.dataset.me = 'true'; markers.append(me);
    const corpse = el('span', '', 'wm-corpse'); corpse.title = 'Your Corpse'; corpse.hidden = true; markers.append(corpse);
    markers.append(el('div', '', 'wm-party'));
    side(z); markPerson(z); tick();
  }
  function people(z) {
    const questPeople = new Set();
    for (const q of z.quests || []) {
      questPeople.add(q.npc);
      for (const o of q.objectives || []) if (o.kind === 'talk') questPeople.add(o.target);
    }
    const showSpirit = !!window.Field?.hero?.dead;
    return (z.npcs || []).filter(n=>(!n.season||window.Seasonal?.isActive(n.season))&&(showSpirit||n.art!=='spirit_guide')).filter(n => n.travelStop || n.buys || n.offers?.length || questPeople.has(n.id))
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  function services(n) {
    const labels = [];
    if (n.buys) labels.push('Buys items');
    if (n.offers?.some(o => o.mount)) labels.push('Mounts');
    if (n.offers?.some(o => o.id === 'repair')) labels.push('Repairs');
    if (n.offers?.some(o => o.id === 'mail')) labels.push('Mailbox');
    if (n.offers?.some(o => o.id === 'bank')) labels.push('Bank');
    if (n.offers?.some(o => o.merc)) labels.push('Mercenaries');
    if (n.travelStop) labels.push('Spark Travel');
    return labels;
  }
  function markPerson(z) {
    $('wm-markers').querySelector('.wm-person')?.remove();
    const n = people(z).find(n => n.id === selectedPerson);
    if (!n) return;
    // A town directory gives an address even before that corner is explored;
    // its pin does not uncover terrain, monsters or other map information.
    const marker = el('span', '', 'wm-person'); marker.dataset.npc = n.id;
    marker.dataset.side = n.x / z.size > .65 ? 'right' : 'left';
    marker.setAttribute('role', 'img'); marker.setAttribute('aria-label', n.name);
    marker.append(el('i', '◆'), el('b', n.name));
    Object.assign(marker.style, pos(z, n.x, n.y)); $('wm-markers').append(marker);
    for (const b of $('wm-side').querySelectorAll('.wm-person-button')) b.setAttribute('aria-pressed', String(b.dataset.npc === selectedPerson));
  }
  function directory(z, box) {
    const entries = people(z); if (!entries.length) return;
    box.append(el('h5', 'People & services', 'wm-side-title'));
    box.append(el('p', 'Choose a person to show their location.', 'wm-people-help'));
    const search = el('input'); search.type = 'search'; search.placeholder = 'Find a person or service';
    search.setAttribute('aria-label', 'Find a person or service'); search.className = 'wm-people-search';
    const list = el('ul', '', 'wm-people-list');
    for (const n of entries) {
      const row = el('li'), b = el('button', '', 'wm-person-button'); b.type = 'button'; b.dataset.npc = n.id;
      b.setAttribute('aria-pressed', String(selectedPerson === n.id));
      b.append(el('b', n.name), el('span', n.role || ''));
      for (const text of services(n)) b.append(el('small', text));
      row.dataset.search = [n.name, n.role, ...services(n)].map(s => window.Locale?.translate(s || '') || s || '').join(' ').toLocaleLowerCase();
      b.addEventListener('click', () => { selectedPerson = n.id; markPerson(z); });
      row.append(b); list.append(row);
    }
    const empty = el('p', 'No matching people.', 'wm-people-help'); empty.hidden = true;
    search.addEventListener('input', () => {
      const term = search.value.trim().toLocaleLowerCase();
      for (const row of list.children) row.hidden = !row.dataset.search.includes(term);
      empty.hidden = [...list.children].some(row => !row.hidden);
    });
    box.append(search, list, empty);
  }
  function side(z) {
    const box = $('wm-side'); box.replaceChildren();
    box.append(el('h4', z.name, 'wm-side-name'), el('p', z.tagline || BLURB[z.theme] || '', 'wm-side-blurb'));
    if (visited(current)) directory(z, box);
    const facts = el('ul', '', 'wm-facts');
    facts.append(el('li', z.range ? (z.players ? `Dungeon for ${z.players} players of level ${z.range[0]}` : `Recommended levels ${z.range[0]}–${z.range[1]}`) : 'No enemies inside the walls'));
    facts.append(el('li', `Charted ${charted(current)} of ${CELLS} places`, 'wm-charted'));
    const path = route(window.Field.zone || 0, current);
    facts.append(el('li', path.length === 1 ? 'You are here' : path.length ? `Route: ${path.map(i => zones[i].name).join(' → ')}` : 'No charted route yet', 'wm-route-text'));
    for (const c of [z.city, ...(z.camps || [])].filter(Boolean)) if (known(current, c.plaza.x, c.plaza.y)) facts.append(el('li', `${c.name}: sanctuary${z.camps?.length ? '' : `, ${(z.quests || []).length} quest${(z.quests || []).length === 1 ? '' : 's'}`}`));
    if (z.camps?.length) facts.append(el('li', `${(z.quests || []).length} quests across ${1 + z.camps.length} hubs`));
    box.append(facts);
    box.append(el('h5', 'Quest markers', 'wm-side-title'));
    const legend = el('ul', '', 'wm-quest-legend');
    for (const [symbol, text, state] of [['!', 'Available', 'available'], ['?', 'Ready to turn in', 'ready'], ['?', 'Repeatable', 'repeatable'], ['◇', 'Tracked quest', 'tracked']]) {
      const row = el('li'), icon = el('i', symbol); icon.dataset.state = state; row.append(icon, el('span', text)); legend.append(row);
    }
    box.append(legend);
    if (travelMasters(z).length) {
      box.append(el('h5', 'Travel Masters ✦', 'wm-side-title'));
      const list = el('ul', '', 'wm-travel-list');
      for (const n of travelMasters(z)) list.append(el('li', `${n.name} · ${n.travelStop}`));
      box.append(list);
    }
    const counts = new Map(); for (const s of (z.slimes || []).filter(s => known(current, s.x, s.y))) counts.set(s.kind, (counts.get(s.kind) || 0) + 1);
    if (counts.size) {
      box.append(el('h5', 'Enemies', 'wm-side-title'));
      const list = el('ul', '', 'wm-kinds');
      [...counts].sort((a, b) => kindInfo(a[0])[1] - kindInfo(b[0])[1]).forEach(([kind, n]) => {
        const [name, baseLevel, col] = kindInfo(kind), level = z.cathedralWing ? z.min_level : baseLevel, row = el('li'), b = el('button', '', 'wm-kind'); b.type = 'button'; b.dataset.kind = kind;
        const dot = el('i'); dot.style.background = col;
        b.append(dot, el('span', name), el('small', kind === 'big' ? 'king, rare' : `Lv ${level} · ${n}`));
        const on = () => { highlight = kind; drawDots(z); }, off = () => { highlight = null; drawDots(z); };
        b.addEventListener('pointerenter', on); b.addEventListener('pointerleave', off); b.addEventListener('focus', on); b.addEventListener('blur', off);
        row.append(b); list.append(row);
      });
      box.append(list);
    }
  }

  // ---------- live markers ----------
  let questMarkers = null;
  function updateQuestMarkers() {
    const list = window.Quests?.mapMarkers(current) || [];
    if (questMarkers === list && $('wm-markers').querySelector('.wm-quests')) return;
    questMarkers = list;
    $('wm-markers').querySelector('.wm-quests')?.remove();
    const layer = el('div', '', 'wm-quests');
    for (const q of list) {
      const marker = el('span', '', 'wm-quest');
      if (q.state !== 'tracked') marker.textContent = q.symbol;
      marker.dataset.state = q.state;
      if (q.npc) marker.dataset.npc = q.npc;
      if (q.quest) marker.dataset.quest = q.quest;
      marker.setAttribute('role', 'img'); marker.setAttribute('aria-label', q.label); marker.title = q.label;
      marker.style.setProperty('--quest-color', q.color);
      Object.assign(marker.style, pos(zones[current], q.x, q.y)); layer.append(marker);
    }
    $('wm-markers').append(layer);
  }
  function tick() {
    if (!open()) return;
    if ((window.Field?.hero?.dead && !window.Field?.hero?.ghost) || !window.Online?.connected) { close(); return; }
    if (JSON.stringify(window.Field.explored) !== fogSignature) { refreshFog(); if (view === 'zone') renderZone(current); }
    const hero = window.Field.hero, here = window.Field.zone || 0, parent = parentOf(here);
    zones.forEach((z, i) => {
      const you = tiles[i]?.querySelector('.wm-you'); if (!you) return;
      you.hidden = i !== here; if (i === here) Object.assign(you.style, youPos(z, hero.x, hero.y));
      tiles[i].dataset.here = String(i === parent); if (nameNodes[i]) nameNodes[i].dataset.here = String(i === parent);
    });
    for (const marker of $('wm-world').querySelectorAll('.wm-entrance,.wm-city')) marker.dataset.here = String(Number(marker.dataset.to ?? marker.dataset.zone) === here);
    if (view !== 'zone') return;
    updateQuestMarkers();
    const z = zones[current], me = $('wm-markers').querySelector('.wm-me'), corpseMark = $('wm-markers').querySelector('.wm-corpse');
    me.hidden = here !== current; if (!me.hidden) Object.assign(me.style, pos(z, hero.x, hero.y));
    if (corpseMark) { const c = hero.corpse; corpseMark.hidden = !c || c.zone !== current; if (!corpseMark.hidden) Object.assign(corpseMark.style, pos(z, c.x, c.y)); }
    const party = $('wm-markers').querySelector('.wm-party');
    const mates = here === current ? (window.Field.remotePlayers || []).filter(r => window.Social?.isPartyMember(r.id) && known(here, r.x, r.y)) : [];
    party.replaceChildren(...mates.map(r => { const m = el('i', '', 'wm-mate'); m.title = r.name || 'Party member'; Object.assign(m.style, pos(z, r.x, r.y)); return m; }));
    $('wm-here').textContent = here === current ? 'You are here' : `You are in ${zones[here].name}`;
  }

  // ---------- Spark Travel: the destination is chosen on the world view ----------
  // The travel master's offers (name, fare, stops, reason) come from the server; the map only places them.
  let travel = null;
  const stationIndex = new Map();
  function station(id) {
    if (!stationIndex.size) zones.forEach((z, zone) => { for (const n of z.npcs || []) if (n.travelStop) stationIndex.set(n.id, { zone, n }); });
    return stationIndex.get(id);
  }
  const stationAt = id => { const s = station(id); return atlasPosition(s.zone, s.n.x, s.n.y); };
  const stagePos = at => ({ left: `${at[0] / STAGE.w * 100}%`, top: `${at[1] / STAGE.h * 100}%` });
  function sparkCard(entry, pinned) {
    const card = $('wm-spark-card'), line = $('wm-spark-line');
    for (const b of $('wm-spark').querySelectorAll('.wm-spark')) b.dataset.shown = String(!!entry && b.dataset.station === entry.id);
    if (!entry) { card.hidden = true; line.setAttribute('points', ''); return; }
    const d = entry.offer, at = stationAt(entry.id);
    const parts = [el('b', entry.name)];
    if (entry.state === 'here') parts.push(el('span', 'You are here', 'wm-spark-note'));
    else {
      if (d.stops?.length > 2) parts.push(el('small', d.stops.join(' → ')));
      parts.push(d.available ? el('span', Money.text(d.cost), 'wm-spark-cost') : el('span', d.reason, 'wm-spark-note'));
      if (d.available && pinned) {
        const fly = el('button', 'Fly', 'wm-spark-fly'); fly.type = 'button'; fly.addEventListener('click', () => sparkFly(entry)); parts.push(fly);
      }
    }
    card.replaceChildren(...parts); card.hidden = false; card.dataset.pinned = String(!!pinned);
    // Keep the card inside the map: under the station near the top edge, pulled inwards near the sides.
    card.dataset.below = String(at[1] < STAGE.h * .3); card.dataset.side = at[0] < STAGE.w * .16 ? 'left' : at[0] > STAGE.w * .84 ? 'right' : 'mid';
    Object.assign(card.style, stagePos(at));
    const ids = (d?.stops || []).map(name => travel.byName.get(name)).filter(Boolean);
    line.setAttribute('points', entry.state === 'here' ? '' : ids.map(id => stationAt(id).map(v => v.toFixed(1)).join(',')).join(' '));
  }
  function sparkFly(entry) {
    const npc = travel.npc;
    close();
    window.Online.send({ type: 'interact', npc: npc.id, offer: `spark:${entry.id}` });
  }
  function buildTravel() {
    const stage = $('wm-world'), layer = el('div', '', 'wm-spark-layer'); layer.id = 'wm-spark';
    const lines = svgNode('svg', { viewBox: `0 0 ${STAGE.w} ${STAGE.h}`, preserveAspectRatio: 'none', class: 'wm-spark-lines', 'aria-hidden': 'true' });
    const line = svgNode('polyline', { id: 'wm-spark-line', class: 'wm-spark-route', fill: 'none', points: '' }); lines.append(line);
    const card = el('div', '', 'wm-spark-card'); card.id = 'wm-spark-card'; card.hidden = true;
    layer.append(lines);
    const discovered = new Set(travel.known), own = station(travel.npc.id);
    const entries = [{ id: travel.npc.id, name: own.n.travelStop, state: 'here', offer: null }];
    for (const d of travel.options) {
      const s = station(d.id); if (!s) continue;
      const state = d.available ? 'open' : discovered.has(d.id) ? 'blocked' : 'unknown';
      // A station nobody has told the hero about shows only where the hero has already charted the ground.
      if (state === 'unknown' && !known(s.zone, s.n.x, s.n.y)) continue;
      entries.push({ id: d.id, name: d.name, state, offer: d });
    }
    travel.entries = entries;
    for (const entry of entries) {
      const b = el('button', '', 'wm-spark'); b.type = 'button'; b.dataset.station = entry.id; b.dataset.state = entry.state;
      b.append(el('i'));
      const d = entry.offer;
      b.setAttribute('aria-label', entry.state === 'here' ? `${entry.name}. You are here` : d.available ? `${entry.name}. ${Money.text(d.cost)}` : `${entry.name}. ${d.reason}`);
      if (entry.state !== 'open') b.setAttribute('aria-disabled', 'true');
      Object.assign(b.style, stagePos(stationAt(entry.id)));
      const on = () => sparkCard(entry, false), off = () => sparkCard(travel?.pinned || null, !!travel?.pinned);
      b.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') on(); });
      b.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse') off(); });
      b.addEventListener('focus', () => { if (entry.state !== 'here' && !travel.pinned) on(); });
      b.addEventListener('blur', () => { if (travel && !travel.pinned) off(); });
      b.addEventListener('click', event => {
        if (entry.state === 'here') return;
        // A mouse or the keyboard flies at once; a finger first shows the name and fare, with a Fly button.
        const finger = event.pointerType === 'touch' || event.pointerType === 'pen';
        if (entry.state === 'open' && !finger) { sparkFly(entry); return; }
        travel.pinned = entry; sparkCard(entry, true);
      });
      layer.append(b);
    }
    layer.append(card);
    layer.addEventListener('pointerdown', event => { if (event.target === layer && travel.pinned) { travel.pinned = null; sparkCard(null); } });
    stage.append(layer);
  }
  function showTravel(npc, options, knownStops) {
    if (!show()) return false;
    travel = { npc, options: options || [], known: knownStops || [], pinned: null, byName: new Map() };
    zones.forEach(z => { for (const n of z.npcs || []) if (n.travelStop) travel.byName.set(n.travelStop, n.id); });
    $('wm-body').dataset.mode = 'travel';
    $('wm-title-zone').replaceChildren(' › ', el('span', 'Spark Travel'));
    $('wm-foot').hidden = true; $('wm-foot-travel').hidden = false;
    buildTravel();
    $('wm-spark').querySelector('[data-state="here"]')?.focus({ preventScroll: true });
    return true;
  }
  function endTravel() {
    if (!travel) return;
    travel = null; $('wm-spark')?.remove(); delete $('wm-body').dataset.mode;
    $('wm-foot').hidden = false; $('wm-foot-travel').hidden = true;
  }

  // ---------- world and zone views ----------
  function setView(next) {
    if (travel && next === 'zone') return;                          // choosing a destination stays on the world view
    const body = $('wm-body');
    if (view === 'world' && next === 'zone') worldScroll = [body.scrollLeft, body.scrollTop];
    view = next; $('wm-body').dataset.view = next; $('wm-zone').hidden = next !== 'zone'; $('wm-world').hidden = next !== 'world';
    $('wm-back').hidden = next === 'world';
    $('wm-title-zone').textContent = next === 'zone' ? ` › ${zones[current].name}` : '';
    if (next === 'zone') { const zv = $('wm-zone'); zv.classList.remove('wm-fade'); void zv.offsetWidth; zv.classList.add('wm-fade'); }
    if (next === 'world') sizeWorld();
    [body.scrollLeft, body.scrollTop] = next === 'world' ? worldScroll : [0, 0];
    tick();
  }
  function zoomTo(index) {
    if (!visited(index)) return;
    renderZone(index);
    setView('zone'); $('wm-back').focus();
  }
  function toWorld() {
    setView('world'); (document.querySelector(`.wm-city[data-zone="${current}"]`) || document.querySelector(`.wm-entrance[data-to="${current}"]`) || tiles[current])?.focus({ preventScroll: true });
  }
  const open = () => !$('worldmap').hidden;
  function canShow() {
    return !$('scene-game').hidden && window.Online?.connected && (!window.Field?.hero?.dead || !!window.Field?.hero?.ghost) && !open() && $('pause').hidden && $('equipment').hidden
      && $('npc-dialogue').hidden && !window.Skillbar?.open && !window.Quests?.open && !window.Social?.open && !window.City?.open && !window.Settings?.active;
  }
  function show() {
    if (!canShow()) return false;
    load(); previousFocus = document.activeElement;
    window.Field.setPaused(true); $('worldmap').hidden = false;
    if (!tiles.length) buildWorld(); else if (JSON.stringify(window.Field.explored) !== fogSignature) refreshFog();
    worldZoom=1; worldScroll=[0,0]; setView('world');
    if(zones[window.Field.zone]?.gmOnly){renderZone(window.Field.zone);setView('zone');}
    const here = window.Field.zone || 0, tile = tiles[parentOf(here)] || tiles[0];
    tile.focus({ preventScroll: true });
    clearInterval(tickTimer); tickTimer = setInterval(tick, 250);
    return true;
  }
  function close(resume = true) {
    if (!open()) return;
    clearInterval(tickTimer); endTravel();
    const world = $('wm-world'); world.style.transition = world.style.transform = world.style.opacity = world.style.willChange = '';
    $('worldmap').hidden = true; setView('world');
    if (resume) { window.Field?.setPaused(false); previousFocus?.focus?.({ preventScroll: true }); }
  }
  const back = () => view === 'zone' ? toWorld() : close();

  $('wm-close').addEventListener('click', () => close());
  $('wm-back').addEventListener('click', () => toWorld());
  $('wm-open').addEventListener('click', () => show());
  $('minimap').addEventListener('click', () => show());
  $('worldmap').addEventListener('pointerdown', event => { if (event.target === $('worldmap')) close(); });
  // Registered before game.js, so an open map keeps every key and M never reaches the other panels.
  addEventListener('keydown', event => {
    if ($('scene-game').hidden || event.ctrlKey || event.altKey || event.metaKey) return;
    const key = event.key.toLowerCase(), typing = Keys.typing(event);
    if (open()) {
      if (key === 'tab') {                                          // keep focus inside the panel
        const buttons = [...$('worldmap').querySelectorAll('button:not(:disabled), input:not(:disabled)')].filter(b => b.offsetParent);
        const first = buttons[0], last = buttons.at(-1); event.stopImmediatePropagation();
        if (event.shiftKey && (document.activeElement === first || !buttons.includes(document.activeElement))) { event.preventDefault(); last.focus(); }
        else if (!event.shiftKey && (document.activeElement === last || !buttons.includes(document.activeElement))) { event.preventDefault(); first.focus(); }
        return;
      }
      event.stopImmediatePropagation();
      if (typing && !Keys.is(event, 'menu')) return;
      if (key === 'enter' || key === ' ') return;                   // let the focused button act
      event.preventDefault();
      if (event.repeat) return;
      if (key === 'escape' || key === 'backspace') back();
      else if (Keys.is(event, 'map')) close();
      return;
    }
    if (!Keys.is(event, 'map') || event.repeat || typing) return;   // the other sound key mutes in the field
    if (show()) { event.preventDefault(); event.stopImmediatePropagation(); }
  }, true);

  window.WorldMap = {
    show, showTravel, close, layout: sizeWorld, get open() { return open(); }, get travel() { return !!travel; }, get view() { return view; }, get zone() { return current; },
    seasonChanged(){if(open()&&view==='zone')renderZone(current);},
    reset() { close(false); },
    // For the tests: the layout and kind table the map was written against.
    _layout: LAYOUT, _parent: parentOf, _kinds: KINDS, get _graph() { load(); return graph; }, _route: route,
  };
})();
