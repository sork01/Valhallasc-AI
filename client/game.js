'use strict';
(() => {
  // ---------- tiny persistent state ----------
  const KEY = 'valhallasc.save.v1';
  const FLOATING_TEXT = ['damage', 'incoming', 'healing', 'misses', 'loot', 'xp', 'professions', 'combat', 'skills', 'levels', 'notices'];
  const defaults = { lang: /^ko/i.test(navigator.language || '') ? 'ko' : /^sv/i.test(navigator.language || '') ? 'sv' : 'en', sound: true, masterVol: 1, musicVol: .35, sfxVol: 1, night: 1, weather: 1, weatherAudio: .7, lowGraphics: false, showFps: false, touchGraphicsSuggested: false, ui: {}, uiScale: .8, winScale: {}, panelSize: {}, char: null, draft: null };
  let save = { ...defaults };
  try { Object.assign(save, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* private mode */ }
  save.combatSounds = save.combatSounds === 'recorded' ? 'recorded' : 'synthesized';
  const vol = v => Number.isFinite(+v) ? Math.max(0, Math.min(1, +v)) : 1;
  save.masterVol = vol(save.masterVol); save.musicVol = vol(save.musicVol); save.sfxVol = vol(save.sfxVol); save.night = vol(save.night); save.weather = vol(save.weather); save.weatherAudio = vol(save.weatherAudio);
  // Sork's own arrangement (2026-10-21) is what a player gets until they move something (uiSet / panelSizeSet): offsets in cqw from the stylesheet positions, sizes in cqw.
  const DEFAULT_UI = { map: { x: 1.4, y: -1.4 }, travel: { x: 1.33, y: -2.26 }, bags: { x: 1.37, y: 0.49 }, social: { x: 1.42, y: 0.66 }, chat: { x: -1.28, y: 0.53 }, frame: { x: -1.4, y: -1.4 }, party: { x: 61.04, y: 17.53 }, buffs: { x: -1.24, y: -2.79 }, quests: { x: -1.4, y: -2.48 }, dps: { x: 22, y: 0 } };
  const DEFAULT_PANEL_SIZE = { quests: { w: 19.61, h: 31.28 }, chat: { w: 34.2, h: 7.95 } };
  const has = o => !!o && typeof o === 'object' && Object.keys(o).length > 0; // a layout saved before the flags existed counts as chosen
  const persist = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch (e) { /* ignore */ } };

  // ---------- text ----------
  const T = {
    en: {
      soundOn: 'Sound on (N)', soundOff: 'Sound off (N)',
      back: 'Back', toTitle: 'Back to Title', newChar: 'New Character',
      ccTitle: 'Assemble Your Warband!', forged: 'Forged in Battle!',
      warriorDesc: 'A brave sword-and-shield vanguard. High health, strong melee attacks, and armor ready for the front lines.',
      arms: 'Weapons', warriorTip: 'Click the Warrior to swing. Change armor and weapons in the field with E.',
      warriorLoading: 'Calling the Warrior…', warriorError: 'Warrior sprites could not load. Select Warrior again to retry.',
      warriorArmorNames: ['Simple cloth', 'Crimson guard', 'Azure guard'], warriorWeaponNames: ['Empty hands', 'Sword & shield', 'Royal sword & shield'],
      mageDesc: 'A rune caster with powerful ranged spells. Equip robes and staffs to change your look and strength.',
      equipment: 'Character (E)', gender: 'Body', male: 'Male', female: 'Female', hair: 'Hair', hairStyle: 'Hairstyle', hairNames: Hairstyles.NAMES, faceStyle: 'Face', faceNames: Hairstyles.FACES, weapon: 'Staff', mageTip: 'Click the Mage to cast. Robes and staffs can be changed in the field with E.',
      mageLoading: 'Summoning the Mage…', mageError: 'Mage sprites could not load. Select Mage again to retry.',
      mageArmorNames: ['Simple cloth', 'Apprentice', 'Runic'], mageWeaponNames: ['Empty hands', 'Ash staff', 'Crystal staff'],
      assassinDesc: 'A swift duelist with twin blades and deadly critical strikes. Shadowstep through danger with ‹dash›.',
      blades: 'Blades', assassinTip: 'Click the Assassin to slash. Change outfits and blades in the field with E.',
      assassinLoading: 'Calling the Assassin…', assassinError: 'Assassin sprites could not load. Select Assassin again to retry.',
      assassinArmorNames: ['Simple cloth', 'Nightweave', 'Moonveil'], assassinWeaponNames: ['Empty hands', 'Twin daggers', 'Moonfang'],
      priestDesc: 'A golden-haired healer in ivory and crimson robes. Mend and ward your party, then smite what is left standing with a mace and holy light.',
      maces: 'Mace', priestTip: 'Click the Priest to strike. Change robes and maces in the field with E.',
      priestLoading: 'Calling the Priest…', priestError: 'Priest sprites could not load. Select Priest again to retry.',
      priestArmorNames: ['Simple cloth', 'Pilgrim robes', 'Dawnweave'], priestWeaponNames: ['Empty hands', 'Oak mace', 'Sunbreaker'],
      hunterDesc: 'A ranger in a feathered headband with a bow and a quiver. Pick enemies off from far away, roll clear of trouble and rain arrows on whatever is left.',
      bows: 'Bows', hunterTip: 'Click the Hunter to loose an arrow. Change coats and bows in the field with E.',
      hunterLoading: 'Calling the Hunter…', hunterError: 'Hunter sprites could not load. Select Hunter again to retry.',
      hunterArmorNames: ['Simple cloth', 'Scout\u2019s Jerkin', 'Wildwarden Coat'], hunterWeaponNames: ['Empty hands', 'Hunter\u2019s Shortbow', 'Wildwarden Longbow'],
      areaName: 'Greenmeadow Field', gold: 'gold', slain: 'enemies', paused: 'Paused', resume: 'Resume',
      defeated: 'Defeated!', defeatedSub: 'Releasing your spirit…', defeatedStartSub: 'You wake up back at the start…', defeatedWait: 'You have fallen. Wait for the fight to end.', ghostForm: 'Spirit Form', ghostSub: 'Return to your body to resurrect', ghostResurrect: 'Resurrect', lvl: 'Lv',
      name: 'Name', namePh: 'Your name', random: 'Random name',
      race: 'Race', human: 'Human', mothkin: 'Mothkin', tidekin: 'Tidekin', gnome: 'Gnome',
      humanPassive: ['Resourcefulness', 'Earn 5% more coin from quest turn-ins.'],
      mothkinPassive: ['Moonlit Forager', 'Gather alchemy flowers 15% faster during the world’s night.'],
      tidekinPassive: ['Water Sense', 'Wait 10% less time for a bite when fishing in water.'],
      gnomePassive: ['Haggler', 'Pay 10% less for shop stock, equipment repairs, and Spark Travel.'],
      noGear: 'No gear', facingNames: ['Front', 'Front left', 'Left side', 'Back left', 'Back view', 'Back right', 'Right side', 'Front right'],
      hairBeard: 'Hair & Beard', skin: 'Skin', armor: 'Armor', armorNames: ['Crimson', 'Azure', 'Verdant'], runes: 'Runes',
      tip: 'Tip: click the Warrior’s axe, mug, head, beard or fish!',
      health: 'Health', attack: 'Attack', defense: 'Defense', speed: 'Speed',
    },
    ko: {
      soundOn: '소리 켜짐 (N)', soundOff: '소리 꺼짐 (N)',
      back: '뒤로', toTitle: '타이틀로', newChar: '새 캐릭터',
      ccTitle: '워밴드를 결성하라!', forged: '전투로 단련되어!',
      warriorDesc: '검과 방패를 든 용감한 선봉장. 높은 체력과 강력한 근접 공격으로 최전선을 지킵니다.',
      arms: '무기', warriorTip: '워리어를 눌러 검을 휘두르세요. 필드에서 E 키로 갑옷과 무기를 바꿀 수 있습니다.',
      warriorLoading: '워리어 소환 중…', warriorError: '워리어를 불러오지 못했습니다. 다시 선택해 주세요.',
      warriorArmorNames: ['기본 옷', '진홍 갑옷', '청람 갑옷'], warriorWeaponNames: ['맨손', '검과 방패', '왕실 검과 방패'],
      mageDesc: '강력한 원거리 주문을 사용하는 마법사. 로브와 지팡이를 바꾸면 외형과 능력이 달라집니다.',
      equipment: '장비 (E)', gender: '체형', male: '남성', female: '여성', hair: '머리', hairStyle: '머리 모양', hairNames: { male: ['직업 기본', '모히칸', '상투', '사자 갈기', '곱슬머리', '전사의 땋은 머리'], female: ['직업 기본', '양갈래', '쌍둥이 만두머리', '픽시 컷', '땋은 왕관', '옆으로 땋은 머리'] }, faceStyle: '얼굴', faceNames: { male: ['기본 얼굴', '흉터 난 노장', '덥수룩한 수염', '주근깨 소년', '염소수염', '팔자 콧수염'], female: ['기본 얼굴', '온화한 얼굴', '전투 화장', '주근깨', '짙은 눈화장', '예언자'] }, weapon: '지팡이', mageTip: '마법사를 눌러 주문을 시전하세요. 필드에서 E 키로 장비를 바꿀 수 있습니다.',
      mageLoading: '마법사 소환 중…', mageError: '마법사를 불러오지 못했습니다. 다시 선택해 주세요.',
      mageArmorNames: ['기본 옷', '견습 로브', '룬 로브'], mageWeaponNames: ['맨손', '나무 지팡이', '수정 지팡이'],
      assassinDesc: '쌍검과 치명타를 사용하는 민첩한 암살자. ‹dash› 키로 위험을 뚫고 질주하세요.',
      blades: '쌍검', assassinTip: '암살자를 눌러 베기를 시전하세요. 필드에서 E 키로 장비를 바꿀 수 있습니다.',
      assassinLoading: '암살자 소환 중…', assassinError: '암살자를 불러오지 못했습니다. 다시 선택해 주세요.',
      assassinArmorNames: ['기본 옷', '밤의 의복', '달의 장막'], assassinWeaponNames: ['맨손', '쌍단검', '달송곳니'],
      priestDesc: '상아색과 진홍색 로브를 걸친 금발의 치유 사제. 파티를 치유하고 보호하며, 철퇴와 성스러운 빛으로 적을 응징합니다.',
      maces: '철퇴', priestTip: '사제를 눌러 철퇴를 휘두르세요. 필드에서 E 키로 장비를 바꿀 수 있습니다.',
      priestLoading: '사제 소환 중…', priestError: '사제를 불러오지 못했습니다. 다시 선택해 주세요.',
      priestArmorNames: ['기본 옷', '순례자의 로브', '새벽의 제복'], priestWeaponNames: ['맨손', '참나무 철퇴', '태양 파쇄자'],
      hunterDesc: '깃털 머리띠를 두른 활과 화살통의 사냥꾼. 멀리서 적을 쓰러뜨리고, 위험에서 굴러 벗어나며, 화살비를 퍼붓습니다.',
      bows: '활', hunterTip: '사냥꾼을 눌러 화살을 쏘세요. 필드에서 E 키로 장비를 바꿀 수 있습니다.',
      hunterLoading: '사냥꾼 소환 중…', hunterError: '사냥꾼을 불러오지 못했습니다. 다시 선택해 주세요.',
      hunterArmorNames: ['기본 옷', '정찰병의 조끼', '와일드워든 코트'], hunterWeaponNames: ['맨손', '사냥꾼의 단궁', '와일드워든 장궁'],
      areaName: '푸른 초원', gold: '골드', slain: '적', paused: '일시정지', resume: '계속하기',
      defeated: '쓰러졌다!', defeatedSub: '영혼을 해방하는 중…', defeatedStartSub: '시작 지점에서 깨어납니다…', defeatedWait: '쓰러졌습니다. 전투가 끝날 때까지 기다리세요.', ghostForm: '영혼 상태', ghostSub: '시신으로 돌아가 부활하세요', ghostResurrect: '부활', lvl: 'Lv',
      name: '이름', namePh: '이름 입력', random: '무작위 이름',
      race: '종족', human: '인간', mothkin: '나방족', tidekin: '물결족', gnome: '노움',
      humanPassive: ['수완', '퀘스트를 완료할 때 동전을 5% 더 받습니다.'],
      mothkinPassive: ['달빛 채집가', '게임 내 밤에는 연금술 꽃을 15% 더 빠르게 채집합니다.'],
      tidekinPassive: ['물의 감각', '물에서 낚시할 때 입질까지 기다리는 시간이 10% 줄어듭니다.'],
      gnomePassive: ['흥정꾼', '상점 물품, 장비 수리, 스파크 여행에 10% 할인을 받습니다.'],
      noGear: '장비 없음', facingNames: ['정면', '왼쪽 앞', '왼쪽', '왼쪽 뒤', '뒷면', '오른쪽 뒤', '오른쪽', '오른쪽 앞'],
      hairBeard: '머리·수염', skin: '피부', armor: '갑옷', armorNames: ['진홍', '청람', '초록'], runes: '룬',
      tip: '팁: 워리어의 도끼, 맥주잔, 머리, 수염, 물고기를 눌러 보세요!',
      health: '체력', attack: '공격', defense: '방어', speed: '속도',
    },
  };
  const t = k => {
    const value = (T[save.lang] || T.en)[k];
    return save.lang === 'sv' ? (Array.isArray(value) ? value.map(window.Locale.translate) : window.Locale.translate(value)) : value;
  };
  addEventListener('keymap-change', () => applyI18n());
  const applyI18n = () => {
    document.documentElement.lang = save.lang;
    document.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  };

  // ---------- helpers ----------
  const $ = id => document.getElementById(id);
  const stage = $('stage');
  const scenes = { splash: $('scene-splash'), login: $('scene-login'), chars: $('scene-chars'), create: $('scene-create'), game: $('scene-game') };
  let scene = 'splash';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function show(name) {
    scene = name;
    stage.dataset.scene = name;
    for (const [k, el] of Object.entries(scenes)) el.hidden = k !== name;
    if (name === 'create') enterCreate(); else leaveCreate();
    if (name === 'game') enterGame(); else leaveGame();
    if (name === 'splash') $('start').focus({ preventScroll: true });
    if (name === 'login') Account.enter(); else if (name === 'chars') Account.enterChars();
    syncMusic();
  }

  // ---------- audio (recorded combat and the original synthesized effects) ----------
  let ac = null, masterGain = null;
  function audio() {
    if (!ac) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      ac = new Audio();
      masterGain = ac.createGain();
      masterGain.gain.value = taper(save.masterVol);
      masterGain.connect(ac.destination);
      window.setLoopMusicOutput?.(ac, masterGain);
    }
    if (ac && ac.state === 'suspended') ac.resume();
    return ac;
  }

  // Every effect plays through one gain node so the Settings slider can scale them together. The slider is
  // squared (a perceptual taper), so 100% is exactly the loudness the game always had.
  const taper = v => v * v;
  let sfxGain = null;
  function sfxOut(c) {
    if (!sfxGain || sfxGain.context !== c) { sfxGain = c.createGain(); sfxGain.connect(masterGain); }
    sfxGain.gain.value = save.sound ? taper(save.sfxVol) : 0;
    return sfxGain;
  }

  // Two quiet filtered noise beds share the effects bus. They are created only after a user
  // gesture has unlocked audio, then faded to zero inside or when weather clears.
  let weatherSound = null, nextThunder = 0;
  function ensureWeatherSound() {
    if (weatherSound || !ac || ac.state !== 'running') return;
    const c = ac, buffer = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
    const bus = c.createGain(); bus.gain.value = 0; bus.connect(sfxOut(c));
    const make = (frequency, type) => {
      const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
      source.buffer = buffer; source.loop = true; filter.type = type; filter.frequency.value = frequency;
      gain.gain.value = 0; source.connect(filter).connect(gain).connect(bus); source.start();
      return gain;
    };
    weatherSound = {bus,rain:make(1750,'lowpass'),wind:make(310,'bandpass')};
  }
  function weatherThunder(c, amount) {
    const source = c.createBufferSource(), filter = c.createBiquadFilter(), gain = c.createGain();
    const buffer = c.createBuffer(1, Math.round(c.sampleRate * 2.8), c.sampleRate), samples = buffer.getChannelData(0);
    for(let i=0;i<samples.length;i++) samples[i]=(Math.random()*2-1)*(1-i/samples.length);
    source.buffer=buffer;filter.type='lowpass';filter.frequency.value=240;
    const now=c.currentTime;gain.gain.setValueAtTime(.0001,now);
    gain.gain.exponentialRampToValueAtTime(amount,now+.12);
    gain.gain.exponentialRampToValueAtTime(.0001,now+2.8);
    source.connect(filter).connect(gain).connect(weatherSound.bus);source.start(now);source.stop(now+2.8);
  }
  function updateWeatherSound() {
    if (!ac || ac.state !== 'running') return;
    ensureWeatherSound(); if (!weatherSound) return;
    const state = window.Weather?.state, audible = scene === 'game' && save.sound && state && !state.inside;
    const type = audible ? state.type : 'clear';
    const level = .06;
    const rain = (type === 'rain' || type === 'thunderstorm') ? level : 0;
    const wind = (type === 'wind' || type === 'sandstorm') ? level * .75 : 0;
    const volume = audible ? taper(save.weatherAudio) * (save.musicVol > 0 ? .55 : 1) : 0;
    const now = ac.currentTime;
    for (const [gain,target] of [[weatherSound.bus,volume],[weatherSound.rain,rain],[weatherSound.wind,wind]]) {
      gain.gain.cancelScheduledValues(now);gain.gain.setTargetAtTime(target,now,.45);
    }
    if (type === 'thunderstorm' && volume > 0 && now >= nextThunder) {
      weatherThunder(ac,level*.8);nextThunder=now+13.7;
    }
  }
  setInterval(updateWeatherSound, 250);
  window.WeatherAudio = {get active(){return !!weatherSound;},get levels(){return weatherSound ? [weatherSound.rain.gain.value*weatherSound.bus.gain.value,weatherSound.wind.gain.value*weatherSound.bus.gain.value] : [0,0];}};

  // ---------- background music (music.js) ----------
  // Browsers only let audio start after a tap or key press, so the score begins on the first one
  // (on the title screen that is the tap that awakens the horn) and then plays on every screen.
  let music = null, fmusic = null, cmusic = null, rmusic = null, gmusic = null, smusic = null, vmusic = null, wmusic = null, kmusic = null, dmusic = null, nmusic = null, amusic = null, pmusic = null, omusic = null, mmusic = null, moonwellMusic = null, hmusic = null, tmusic = null, qmusic = null, jmusic = null, whmusic = null, lmusic = null, fwMusic = null, cairnMusic = null, yearMusic = null, cathedralMusic = [], eyeMusic = null, elderMusic = null, pavilionMusic = null, rainMusic = null, seedMusic = null, sunkenMusic = null, thunderMusic = null, bloomMusic = null, solarMusic = null, amberMusic = null, solsticeMusic = null, nornrootMusic = null, skybridgeMusic = null, blackhourMusic = null, longshipMusic = null, emberwakeMusic = null, emberwakeNightMusic = null, musicZone = 0;
  let nightMusic = null, meadowNightMusic = null, cragsNightMusic = null, rimeNightMusic = null, fenNightMusic = null, cityNightMusic = null, wyrdNightMusic = null, skyNightMusic = null, deepNightMusic = null, nacreNightMusic = null, astralNightMusic = null, prismNightMusic = null, orreryNightMusic = null, moonsporeNightMusic = null, asterionNightMusic = null, stormglassNightMusic = null, sunwardNightMusic = null, ribbonwildNightMusic = null, tanglecrownNightMusic = null, veyrrootNightMusic = null, lapisNightMusic = null, frostwakeNightMusic = null, cairnNightMusic = null, yearwheelNightMusic = null, activeNightMusic = null, stormglassMusic = null, activeScore = null, musicTransition = null;
  let raidMusic = null, eldmarrMusic = null, raidFinalFight = false, cutsceneScore = null;
  const nightScores = new Map(); // zones with an explicit night score, including the Deep and Orrery
  function ensureMusic() {
    const c = audio(); if (!c || !window.createMusic) return;
    ensureWeatherSound();
    if (!music) { music = window.createMusic(c); c.addEventListener('statechange', ensureMusic); }
    if (!nightMusic && window.createNightMusic) nightMusic = window.createNightMusic(c);
    if (!meadowNightMusic && window.createMeadowNightMusic) { meadowNightMusic = window.createMeadowNightMusic(c); nightScores.set(0, meadowNightMusic); }
    if (!cragsNightMusic && window.createCragsNightMusic) { cragsNightMusic = window.createCragsNightMusic(c); nightScores.set(1, cragsNightMusic); }
    if (!rimeNightMusic && window.createRimeNightMusic) { rimeNightMusic = window.createRimeNightMusic(c); nightScores.set(2, rimeNightMusic); }
    if (!fenNightMusic && window.createFenNightMusic) { fenNightMusic = window.createFenNightMusic(c); nightScores.set(3, fenNightMusic); }
    if (!cityNightMusic && window.createCityNightMusic) { cityNightMusic = window.createCityNightMusic(c); nightScores.set(4, cityNightMusic); }
    if (!wyrdNightMusic && window.createWyrdNightMusic) { wyrdNightMusic = window.createWyrdNightMusic(c); nightScores.set(6, wyrdNightMusic); }
    if (!skyNightMusic && window.createSkyNightMusic) { skyNightMusic = window.createSkyNightMusic(c); nightScores.set(7, skyNightMusic); }
    if (!deepNightMusic && window.createDeepNightMusic) { deepNightMusic = window.createDeepNightMusic(c); nightScores.set(8, deepNightMusic); }
    if (!nacreNightMusic && window.createNacreNightMusic) { nacreNightMusic = window.createNacreNightMusic(c); nightScores.set(9, nacreNightMusic); }
    if (!astralNightMusic && window.createAstralNightMusic) { astralNightMusic = window.createAstralNightMusic(c); nightScores.set(13, astralNightMusic); }
    if (!prismNightMusic && window.createPrismNightMusic) { prismNightMusic = window.createPrismNightMusic(c); nightScores.set(14, prismNightMusic); }
    if (!orreryNightMusic && window.createOrreryNightMusic) { orreryNightMusic = window.createOrreryNightMusic(c); nightScores.set(15, orreryNightMusic); }
    if (!moonsporeNightMusic && window.createMoonsporeNightMusic) { moonsporeNightMusic = window.createMoonsporeNightMusic(c); nightScores.set(16, moonsporeNightMusic); }
    if (!asterionNightMusic && window.createAsterionNightMusic) { asterionNightMusic = window.createAsterionNightMusic(c); nightScores.set(17, asterionNightMusic); }
    if (!stormglassNightMusic && window.createStormglassNightMusic) { stormglassNightMusic = window.createStormglassNightMusic(c); nightScores.set(19, stormglassNightMusic); }
    if (!sunwardNightMusic && window.createSunwardNightMusic) { sunwardNightMusic = window.createSunwardNightMusic(c); nightScores.set(20, sunwardNightMusic); }
    if (!ribbonwildNightMusic && window.createRibbonwildNightMusic) { ribbonwildNightMusic = window.createRibbonwildNightMusic(c); nightScores.set(21, ribbonwildNightMusic); }
    if (!tanglecrownNightMusic && window.createTanglecrownNightMusic) { tanglecrownNightMusic = window.createTanglecrownNightMusic(c); nightScores.set(22, tanglecrownNightMusic); }
    if (!veyrrootNightMusic && window.createVeyrrootNightMusic) { veyrrootNightMusic = window.createVeyrrootNightMusic(c); nightScores.set(23, veyrrootNightMusic); }
    if (!lapisNightMusic && window.createLapisNightMusic) { lapisNightMusic = window.createLapisNightMusic(c); nightScores.set(25, lapisNightMusic); }
    if (!frostwakeNightMusic && window.createFrostwakeNightMusic) { frostwakeNightMusic = window.createFrostwakeNightMusic(c); nightScores.set(26, frostwakeNightMusic); }
    if (!cairnNightMusic && window.createCairnNightMusic) { cairnNightMusic = window.createCairnNightMusic(c); nightScores.set(27, cairnNightMusic); }
    if (!yearwheelNightMusic && window.createYearwheelNightMusic) { yearwheelNightMusic = window.createYearwheelNightMusic(c); nightScores.set(28, yearwheelNightMusic); }
    if (!fmusic && window.createFieldMusic) fmusic = window.createFieldMusic(c);
    if (!cmusic && window.createCragMusic) cmusic = window.createCragMusic(c);
    if (!rmusic && window.createRimeMusic) rmusic = window.createRimeMusic(c);
    if (!gmusic && window.createFenMusic) gmusic = window.createFenMusic(c);
    if (!smusic && window.createCityMusic) smusic = window.createCityMusic(c);
    if (!vmusic && window.createVaultMusic) vmusic = window.createVaultMusic(c);
    if (!wmusic && window.createWyrdMusic) wmusic = window.createWyrdMusic(c);
    if (!kmusic && window.createSkyMusic) kmusic = window.createSkyMusic(c);
    if (!dmusic && window.createDeepMusic) dmusic = window.createDeepMusic(c);
    if (!nmusic && window.createNacreMusic) nmusic = window.createNacreMusic(c);
    if (!amusic && window.createAstralMusic) amusic = window.createAstralMusic(c);
    if (!pmusic && window.createPrismMusic) pmusic = window.createPrismMusic(c);
    if (!omusic && window.createOrreryMusic) omusic = window.createOrreryMusic(c);
    if (!mmusic && window.createMoonsporeMusic) mmusic = window.createMoonsporeMusic(c);
    if (!moonwellMusic && window.createMoonwellMusic) moonwellMusic = window.createMoonwellMusic(c);
    if (!hmusic && window.createAsterionMusic) hmusic = window.createAsterionMusic(c);
    if (!stormglassMusic && window.createStormglassMusic) stormglassMusic = window.createStormglassMusic(c);
    if (!tmusic && window.createSunwardMusic) tmusic = window.createSunwardMusic(c);
    if (!qmusic && window.createRibbonwildMusic) qmusic = window.createRibbonwildMusic(c);
    if (!jmusic && window.createTanglecrownMusic) jmusic = window.createTanglecrownMusic(c);
    if (!whmusic && window.createWorldheartMusic) whmusic = window.createWorldheartMusic(c);
    if (!lmusic && window.createLapisMusic) lmusic = window.createLapisMusic(c);
    if (!fwMusic && window.createFrostwakeMusic) fwMusic = window.createFrostwakeMusic(c);
    if (!cairnMusic && window.createCairnMusic) cairnMusic = window.createCairnMusic(c);
    if (!yearMusic && window.createYearwheelMusic) yearMusic = window.createYearwheelMusic(c);
    if (!eyeMusic && window.createEyeBelowMusic) eyeMusic = window.createEyeBelowMusic(c);
    if (!elderMusic && window.createElderHollowMusic) elderMusic = window.createElderHollowMusic(c);
    if (!pavilionMusic && window.createPavilionMusic) pavilionMusic = window.createPavilionMusic(c);
    if (!rainMusic && window.createRainCrownMusic) rainMusic = window.createRainCrownMusic(c);
    if (!seedMusic && window.createSeedVaultMusic) seedMusic = window.createSeedVaultMusic(c);
    if (!sunkenMusic && window.createSunkenMusic) sunkenMusic = window.createSunkenMusic(c);
    if (!thunderMusic && window.createThunderMusic) thunderMusic = window.createThunderMusic(c);
    if (!bloomMusic && window.createBloomMusic) bloomMusic = window.createBloomMusic(c);
    if (!solarMusic && window.createSolarMusic) solarMusic = window.createSolarMusic(c);
    if (!amberMusic && window.createAmberMusic) amberMusic = window.createAmberMusic(c);
    if (!nornrootMusic && window.createNornrootMusic) nornrootMusic = window.createNornrootMusic(c);
    if (!skybridgeMusic && window.createSkybridgeMusic) skybridgeMusic = window.createSkybridgeMusic(c);
    if (!blackhourMusic && window.createBlackhourMusic) blackhourMusic = window.createBlackhourMusic(c);
    if (!raidMusic && window.createRaidMusic) raidMusic = window.createRaidMusic(c);
    if (!eldmarrMusic && window.createEldmarrMusic) eldmarrMusic = window.createEldmarrMusic(c);
    if (!emberwakeMusic && window.createEmberwakeMusic) emberwakeMusic = window.createEmberwakeMusic(c);
    if (!emberwakeNightMusic && window.createEmberwakeNightMusic) { emberwakeNightMusic = window.createEmberwakeNightMusic(c); nightScores.set(45, emberwakeNightMusic); }
    if (!longshipMusic && window.createLongshipMusic) longshipMusic = window.createLongshipMusic(c);
    if (!solsticeMusic && window.createSolsticeMusic) solsticeMusic = window.createSolsticeMusic(c);
    if (!cathedralMusic.length && window.createCathedralMusic) cathedralMusic = [0,1,2].map(i => window.createCathedralMusic(c,i));
    syncMusic();
  }
  // the field has its own theme; the title and creation screens share the snowy one (one plays at a time, fading over)
  function syncMusic() {
    if (!ac || ac.state !== 'running') return;
    // In the game each zone selects its score; Greenmeadow and Alderhaven share the folk tune.
    const here = scene === 'game' ? (WORLD_MAP.zones?.[musicZone - 1]?.gmOnly && yearMusic ? yearMusic : musicZone === 46 ? (raidFinalFight ? eldmarrMusic : raidMusic) : musicZone === 45 && emberwakeMusic ? emberwakeMusic : musicZone === 44 && blackhourMusic ? blackhourMusic : musicZone === 43 && longshipMusic ? longshipMusic : musicZone === 42 && skybridgeMusic ? skybridgeMusic : musicZone === 41 && nornrootMusic ? nornrootMusic : musicZone === 28 && yearMusic ? yearMusic : musicZone === 27 && cairnMusic ? cairnMusic : musicZone === 26 && fwMusic ? fwMusic : musicZone === 25 && lmusic ? lmusic : (musicZone === 23 || musicZone === 24) && whmusic ? whmusic : musicZone === 22 && jmusic ? jmusic : musicZone === 21 && qmusic ? qmusic : musicZone === 19 && stormglassMusic ? stormglassMusic : musicZone === 20 && tmusic ? tmusic : musicZone === 17 && hmusic ? hmusic : musicZone === 18 && moonwellMusic ? moonwellMusic : musicZone === 16 && mmusic ? mmusic : musicZone === 29 && eyeMusic ? eyeMusic : musicZone === 30 && elderMusic ? elderMusic : musicZone === 31 && pavilionMusic ? pavilionMusic : musicZone === 32 && rainMusic ? rainMusic : musicZone === 33 && seedMusic ? seedMusic : musicZone === 34 && sunkenMusic ? sunkenMusic : musicZone === 35 && thunderMusic ? thunderMusic : musicZone === 36 && bloomMusic ? bloomMusic : musicZone === 37 && solarMusic ? solarMusic : musicZone === 38 && amberMusic ? amberMusic : musicZone === 39 && solsticeMusic ? solsticeMusic : (musicZone >= 30 && musicZone <= 33) && vmusic ? vmusic : musicZone === 15 && omusic ? omusic : musicZone === 14 && pmusic ? pmusic : musicZone === 13 && amusic ? amusic : musicZone >= 10 && musicZone <= 12 && cathedralMusic[musicZone - 10] ? cathedralMusic[musicZone - 10] : musicZone === 9 && nmusic ? nmusic : musicZone === 8 && dmusic ? dmusic : musicZone === 7 && kmusic ? kmusic : musicZone === 6 && wmusic ? wmusic : musicZone === 5 ? vmusic : musicZone === 4 && smusic ? smusic : musicZone === 3 && gmusic ? gmusic : musicZone === 2 && rmusic ? rmusic : musicZone > 0 && cmusic ? cmusic : fmusic) : null;
    activeScore = here;
    activeNightMusic = scene === 'game' ? (nightScores.get(musicZone) || nightMusic) : null;
    applyMusicLevel(3);
    syncNightMusic();
  }
  function musicNightMix() { return scene === 'game' ? (window.DayNight?.getNightMix(nightScores.has(musicZone)) || 0) : 0; }
  function syncNightMusic() {
    if (!ac || ac.state !== 'running') return;
    if (!musicTransition) musicTransition = window.createMusicTransition(ac);
    // Scores have independent tempos and harmonies: change at dusk/dawn through silence.
    musicTransition(scene === 'game' ? (musicNightMix() >= .5 && activeNightMusic ? activeNightMusic : activeScore) : music);
  }
  setInterval(syncNightMusic, 100);
  function applyMusicLevel(secs = 1.5) {
    if (cutsceneScore) cutsceneScore.setLevel(save.sound ? .55 * taper(save.musicVol) : 0, secs);
    if (music) music.setLevel(save.sound && !cutsceneScore ? (scene === 'splash' ? 1 : .55) * taper(save.musicVol) : 0, secs);
    const volume = save.sound && !cutsceneScore ? taper(save.musicVol) : 0;
    for (const m of [fmusic, cmusic, rmusic, gmusic, smusic, vmusic, wmusic, kmusic, dmusic, nmusic, amusic, pmusic, omusic, mmusic, moonwellMusic, hmusic, stormglassMusic, tmusic, qmusic, jmusic, whmusic, lmusic, fwMusic, cairnMusic, yearMusic, eyeMusic, elderMusic, pavilionMusic, rainMusic, seedMusic, sunkenMusic, thunderMusic, bloomMusic, solarMusic, amberMusic, solsticeMusic, nornrootMusic, skybridgeMusic, blackhourMusic, longshipMusic, emberwakeMusic, raidMusic, eldmarrMusic, ...cathedralMusic]) if (m) m.setLevel(volume, secs);
    for (const m of [nightMusic, ...nightScores.values()]) if (m) m.setLevel(volume, secs);
  }
  // Dip every field score under a short fanfare so it is heard over the music.
  function duckMusic(secs) { for (const m of [fmusic, cmusic, rmusic, gmusic, smusic, vmusic, wmusic, kmusic, dmusic, nmusic, amusic, pmusic, omusic, mmusic, moonwellMusic, hmusic, stormglassMusic, tmusic, qmusic, jmusic, whmusic, lmusic, fwMusic, cairnMusic, yearMusic, eyeMusic, elderMusic, pavilionMusic, rainMusic, seedMusic, sunkenMusic, thunderMusic, bloomMusic, solarMusic, amberMusic, solsticeMusic, nornrootMusic, skybridgeMusic, blackhourMusic, longshipMusic, emberwakeMusic, raidMusic, eldmarrMusic, nightMusic, ...nightScores.values(), ...cathedralMusic]) if (m?.running && m.duck) m.duck(secs); }
  function unlockAudio() { const c = audio(); if (c) c.resume().then(ensureMusic).catch(() => {}); }
  ['pointerdown', 'keydown', 'touchstart'].forEach(ev => addEventListener(ev, unlockAudio, { capture: true }));
  // Safari's pinch gesture zooms the page past the stage and strands the player; the game never wants it.
  ['gesturestart', 'gesturechange', 'gestureend'].forEach(ev => document.addEventListener(ev, e => e.preventDefault(), { passive: false }));
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) ac.suspend(); else ac.resume(); });
  const toast = $('toast');
  let toastT = 0;
  function showToast(msg) { toast.textContent = msg; toast.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('show'), 1600); }
  addEventListener('keydown', e => {                      // M = mute / unmute all sound (in the field: N, because M is the world map)
    if (!Keys.is(e, 'sound')) return;
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (Keys.is(e, 'map') && scene === 'game' && !window.Settings?.active) return;   // in the field the map key opens the world map; the other sound key always mutes
    window.Prefs.set({ sound: !save.sound }); showToast(t(save.sound ? 'soundOn' : 'soundOff').replace('(N)', `(${Keys.label('sound', false)})`));
  });
  function blip(freq = 660, dur = .08, vol = .05) {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const o = c.createOscillator(), g = c.createGain(), now = c.currentTime;
    o.type = 'triangle'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    o.connect(g).connect(sfxOut(c)); o.start(now); o.stop(now + dur + .02);
  }
  function horn() {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    if (music) music.duck(2.6);
    const now = c.currentTime, dur = 2.6;
    const out = c.createGain(); out.gain.value = .0001;
    out.gain.exponentialRampToValueAtTime(.35, now + .35);
    out.gain.setValueAtTime(.35, now + 1.6);
    out.gain.exponentialRampToValueAtTime(.0001, now + dur);
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 3;
    lp.frequency.setValueAtTime(300, now); lp.frequency.exponentialRampToValueAtTime(1400, now + .9);
    lp.frequency.exponentialRampToValueAtTime(500, now + dur);
    const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.5; vg.gain.value = 3;
    vib.connect(vg);
    // a fifth apart, like a real war horn
    for (const [f, type, v] of [[98, 'sawtooth', .6], [147, 'sawtooth', .35], [196, 'square', .15]]) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f * .94, now); o.frequency.exponentialRampToValueAtTime(f, now + .3);
      vg.connect(o.frequency); g.gain.value = v;
      o.connect(g).connect(lp); o.start(now); o.stop(now + dur + .1);
    }
    vib.start(now); vib.stop(now + dur + .1);
    // cheap echo off the mountains
    const d = c.createDelay(1); d.delayTime.value = .32;
    const fb = c.createGain(); fb.gain.value = .35;
    lp.connect(out); lp.connect(d); d.connect(fb).connect(d); d.connect(out);
    out.connect(sfxOut(c));
  }

  function el(tag, props = {}, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'class') n.className = v; else if (k === 'text') n.textContent = v; else n.setAttribute(k, v);
    }
    n.append(...kids);
    return n;
  }

  // ---------- voices and effects (synthesised) ----------
  function voice(f0, dur = .85, vol = .5, breath = true, female = false) {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(f0, now); o.frequency.linearRampToValueAtTime(f0 * 1.5, now + dur * .14); o.frequency.exponentialRampToValueAtTime(f0 * .85, now + dur);
    g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + Math.min(.05, dur * .2)); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    // Female vowels have their own resonances and a lighter, gently moving tone.
    for (const fr of female ? [900, 1550, 3100] : [700, 1150, 2600]) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = fr; bp.Q.value = female ? 3.5 : 5; o.connect(bp); bp.connect(g); }
    if (female) {
      const vibrato = c.createOscillator(), depth = c.createGain();
      vibrato.frequency.value = 6.2; depth.gain.value = f0 * .018;
      vibrato.connect(depth).connect(o.frequency); vibrato.start(now); vibrato.stop(now + dur + .05);
      vibrato.onended = () => { vibrato.disconnect(); depth.disconnect(); };
    }
    g.connect(sfxOut(c)); o.start(now); o.stop(now + dur + .05);
    if (!breath) return;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * .3), c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const n = c.createBufferSource(), hp = c.createBiquadFilter(), ng = c.createGain();
    n.buffer = buf; hp.type = 'highpass'; hp.frequency.value = female ? 2200 : 1500; ng.gain.value = (female ? .12 : .18) * vol;
    n.connect(hp).connect(ng).connect(sfxOut(c)); n.start(now);
  }
  function characterVoice(f0, dur, vol, breath = true) {
    const female = (scene === 'game' ? window.Field?.hero?.look : cfg)?.gender === 'female';
    voice(f0 * (female ? 1.8 : 1), dur, vol, breath, female);
  }
  const shout = () => characterVoice(140, .85, .55);
  const grunt = () => characterVoice(105, .3, .4, false);
  const laughSound = () => { for (let i = 0; i < 5; i++) setTimeout(() => characterVoice(150 + (i % 2) * 30, .17, .34, false), i * 180); };
  function tone(freqs, dur, vol, type = 'sine') {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const now = c.currentTime;
    for (const fr of freqs) {
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = fr;
      g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
      o.connect(g).connect(sfxOut(c)); o.start(now); o.stop(now + dur + .05);
    }
  }
  const clang = () => tone([520, 1310, 2210, 3080], 1.1, .12);
  const clink = () => tone([1760, 2637, 3520], .35, .1);

  // ---------- character creation ----------
  const OPT = window.WARRIOR_OPTS;
  const modular = c => ['warrior', 'mage', 'assassin', 'priest', 'hunter'].includes(c?.class);
  const spriteClass = c => (c?.class === 'warrior' ? WarriorSprite : c?.class === 'assassin' ? AssassinSprite : c?.class === 'priest' ? PriestSprite : c?.class === 'hunter' ? HunterSprite : MageSprite).variant(c);
  const equipmentKeys = c => [c.class + 'Armor', c.class + 'Weapon'];
  const NAMES = ['Bjorn', 'Ragna', 'Thora', 'Ulfar', 'Freya', 'Gunnar', 'Sunwoo', 'Haneul', 'Minjae', 'Dolgi', 'Eirik', 'Seoyun', 'Astrid', 'Jihoon'];
  const randName = () => NAMES[Math.floor(Math.random() * NAMES.length)];
  const defaultCfg = () => ({ name: randName(), class: 'warrior', gender: 'male', race: 'human', hairStyle: 0, faceStyle: 0, hairColor: 0, skin: 0, armor: 0, rune: 0, warriorArmor: 'crimson', warriorWeapon: 'sword', mageArmor: 'apprentice', mageWeapon: 'ash', assassinArmor: 'shadow', assassinWeapon: 'daggers', priestArmor: 'pilgrim', priestWeapon: 'mace', hunterArmor: 'scout', hunterWeapon: 'shortbow' });
  const idx = (v, n) => { v = Math.floor(+v); return v >= 0 && v < n ? v : 0; };
  let cfg = defaultCfg();
  const load = c => {
    cfg = Object.assign(defaultCfg(), c || {});
    cfg.name = String(cfg.name || '').slice(0, 16);
    cfg.hairColor = idx(cfg.hairColor, OPT.hairColors.length); cfg.skin = idx(cfg.skin, OPT.skinColors.length);
    cfg.armor = idx(cfg.armor, OPT.armors); cfg.rune = idx(cfg.rune, OPT.runeHues.length);
    cfg.class = ['mage', 'assassin', 'priest', 'hunter'].includes(cfg.class) ? cfg.class : 'warrior';
    cfg.gender = cfg.gender === 'female' ? 'female' : 'male'; cfg.hairStyle = Hairstyles.valid(cfg.hairStyle); cfg.faceStyle = Hairstyles.valid(cfg.faceStyle);
    cfg.race = MageSprite.RACES.includes(cfg.race) ? cfg.race : 'human';
    if (modular(cfg)) { cfg.hairColor = idx(cfg.hairColor, spriteClass(cfg).HAIR.length); cfg.skin = idx(cfg.skin, spriteClass(cfg).skinPalette(cfg).length); }
    const warriorGear = WarriorSprite.equipment(cfg); cfg.warriorArmor = warriorGear.armor; cfg.warriorWeapon = warriorGear.weapon;
    const gear = MageSprite.equipment(cfg); cfg.mageArmor = gear.armor; cfg.mageWeapon = gear.weapon;
    const assassinGear = AssassinSprite.equipment(cfg); cfg.assassinArmor = assassinGear.armor; cfg.assassinWeapon = assassinGear.weapon;
    const priestGear = PriestSprite.equipment(cfg); cfg.priestArmor = priestGear.armor; cfg.priestWeapon = priestGear.weapon;
    const hunterGear = HunterSprite.equipment(cfg); cfg.hunterArmor = hunterGear.armor; cfg.hunterWeapon = hunterGear.weapon;
  };
  load(save.draft);
  if (save.char) { const draft = cfg; load(save.char); save.char = { ...cfg }; cfg = draft; persist(); }
  const saveDraft = () => { save.draft = { ...cfg }; persist(); };

  // the Warrior: WebGL-animated painting (warriorview.js); falls back to the still image without WebGL
  const wcv = $('wcv');
  const view = new window.WarriorView(wcv, name => onWarrior(name));
  view.reduced = reduced;
  window.valhalla = { view, get music() { return music; }, get fmusic() { return fmusic; }, get cmusic() { return cmusic; }, get rmusic() { return rmusic; }, get gmusic() { return gmusic; }, get smusic() { return smusic; }, get vmusic() { return vmusic; }, get wmusic() { return wmusic; }, get kmusic() { return kmusic; }, get dmusic() { return dmusic; }, get nmusic() { return nmusic; }, get amusic() { return amusic; }, get pmusic() { return pmusic; }, get omusic() { return omusic; }, get mmusic() { return mmusic; }, get moonwellMusic() { return moonwellMusic; }, get hmusic() { return hmusic; }, get tmusic() { return tmusic; }, get qmusic() { return qmusic; }, get jmusic() { return jmusic; }, get whmusic() { return whmusic; }, get lmusic() { return lmusic; }, get fwMusic() { return fwMusic; }, get cairnMusic() { return cairnMusic; }, get yearMusic() { return yearMusic; }, get nornrootMusic() { return nornrootMusic; }, get skybridgeMusic() { return skybridgeMusic; }, get blackhourMusic() { return blackhourMusic; }, get emberwakeMusic() { return emberwakeMusic; }, get emberwakeNightMusic() { return emberwakeNightMusic; }, get longshipMusic() { return longshipMusic; }, get cathedralMusic() { return cathedralMusic; }, get ctx() { return ac; } };   // debug handle (also used by the tests)
  Object.defineProperties(window.valhalla, { raidMusic: { get: () => raidMusic }, eldmarrMusic: { get: () => eldmarrMusic } });
  Object.defineProperty(window.valhalla, 'nightMusic', { get: () => nightMusic });
  Object.defineProperty(window.valhalla, 'meadowNightMusic', { get: () => meadowNightMusic });
  Object.defineProperty(window.valhalla, 'cragsNightMusic', { get: () => cragsNightMusic });
  Object.defineProperty(window.valhalla, 'rimeNightMusic', { get: () => rimeNightMusic });
  Object.defineProperty(window.valhalla, 'fenNightMusic', { get: () => fenNightMusic });
  Object.defineProperty(window.valhalla, 'cityNightMusic', { get: () => cityNightMusic });
  Object.defineProperty(window.valhalla, 'wyrdNightMusic', { get: () => wyrdNightMusic });
  Object.defineProperty(window.valhalla, 'skyNightMusic', { get: () => skyNightMusic });
  Object.defineProperty(window.valhalla, 'deepNightMusic', { get: () => deepNightMusic });
  Object.defineProperty(window.valhalla, 'nacreNightMusic', { get: () => nacreNightMusic });
  Object.defineProperty(window.valhalla, 'astralNightMusic', { get: () => astralNightMusic });
  Object.defineProperty(window.valhalla, 'prismNightMusic', { get: () => prismNightMusic });
  Object.defineProperty(window.valhalla, 'orreryNightMusic', { get: () => orreryNightMusic });
  Object.defineProperty(window.valhalla, 'moonsporeNightMusic', { get: () => moonsporeNightMusic });
  Object.defineProperty(window.valhalla, 'asterionNightMusic', { get: () => asterionNightMusic });
  Object.defineProperty(window.valhalla, 'stormglassNightMusic', { get: () => stormglassNightMusic });
  Object.defineProperty(window.valhalla, 'sunwardNightMusic', { get: () => sunwardNightMusic });
  Object.defineProperty(window.valhalla, 'ribbonwildNightMusic', { get: () => ribbonwildNightMusic });
  Object.defineProperty(window.valhalla, 'tanglecrownNightMusic', { get: () => tanglecrownNightMusic });
  Object.defineProperty(window.valhalla, 'veyrrootNightMusic', { get: () => veyrrootNightMusic });
  Object.defineProperty(window.valhalla, 'lapisNightMusic', { get: () => lapisNightMusic });
  Object.defineProperty(window.valhalla, 'frostwakeNightMusic', { get: () => frostwakeNightMusic });
  Object.defineProperty(window.valhalla, 'cairnNightMusic', { get: () => cairnNightMusic });
  Object.defineProperty(window.valhalla, 'yearwheelNightMusic', { get: () => yearwheelNightMusic });
  Object.defineProperty(window.valhalla, 'activeNightMusic', { get: () => activeNightMusic });
  Object.defineProperty(window.valhalla, 'stormglassMusic', { get: () => stormglassMusic });
  if (view.ok) {
    view.load('assets/warrior.webp', 'assets/warrior_mask.png').then(() => { view.bind(); view.set(cfg); if (scene === 'create' && !modular(cfg)) view.setActive(true); }).catch(() => fallbackWarrior());
  } else fallbackWarrior();
  function fallbackWarrior() {
    view.ok = false;
    const img = el('img', { class: 'wfallback', src: 'assets/warrior.webp', alt: 'Warrior' });
    wcv.replaceWith(img);
    img.hidden = modular(cfg);
  }

  // One sprite per class and body type: spriteViews.mage is the male Mage, spriteViews.mageF the female one.
  const spriteViews = { warrior: null, mage: null, assassin: null, priest: null, hunter: null, warriorF: null, mageF: null, assassinF: null, priestF: null, hunterF: null }, spritePromises = {};
  let mageRaf = 0, castStart = -10, previewFacing = 0;
  const viewKey = c => c.class + (c.gender === 'female' ? 'F' : '');
  const currentSprite = c => spriteViews[viewKey(c)];
  const magecv = $('magecv'); magecv.width = 300; magecv.height = 394;
  window.addEventListener('spriteprogress', e => { const s = $('mage-status'); if (!s.hidden && s.dataset.base) s.textContent = `${window.Locale?.translate?.(s.dataset.base) ?? s.dataset.base} ${e.detail[0]}/${e.detail[1]}`; });
  async function ensureMage(type = cfg.class, gender = cfg.gender) {
    const key = viewKey({ class: type, gender }), here = () => viewKey(cfg) === key, playing = () => scene === 'game' && !!save.char && viewKey(save.char) === key;
    if (spriteViews[key]) return spriteViews[key];
    if (spritePromises[key]) return spritePromises[key];
    const look = playing() ? save.char : cfg;
    $('mage-status').dataset.base = $('mage-status').textContent = t(type + 'Loading'); $('mage-status').hidden = !here();
    spritePromises[key] = spriteClass({ class: type, gender }).load(look).then(sprite => {
      spriteViews[key] = sprite;
      if (here()) { sprite.set(playing() ? save.char : cfg); $('mage-status').hidden = true; }
      if (scene === 'create' && here()) { $('go').disabled = false; paintMage(performance.now()); }
      return sprite;
    }).catch(error => {
      if (here()) { $('mage-status').textContent = t(type + 'Error'); $('mage-status').hidden = false; }
      throw error;
    }).finally(() => { spritePromises[key] = null; });
    return spritePromises[key];
  }
  function paintMage(now) {
    const mage = currentSprite(cfg);
    if (!mage) return;
    const g = magecv.getContext('2d'); g.clearRect(0, 0, magecv.width, magecv.height);
    g.save(); g.translate(150, 346);
    // A small rune platform grounds the sprite at the same foot anchor.
    g.strokeStyle = '#8acfff'; g.lineWidth = 2; g.globalAlpha = .65;
    g.beginPath(); g.ellipse(0, 0, 88, 25, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    const age = (now - castStart) / 1000;
    const angle = previewFacing * Math.PI / 4;
    const h = { fx: Math.cos(angle) - Math.sin(angle), fy: Math.cos(angle) + Math.sin(angle), atkT: age >= 0 && age < mage.meta.attack.duration ? age : 0, walk: 0 };
    mage.draw(g, h, reduced ? 0 : now / 1000, 2.7);
    if (cfg.class === 'mage' && h.atkT > .24 && h.atkT < .5) {
      g.scale(...mage.bodyScale);
      g.fillStyle = '#e6f8ff'; g.shadowColor = '#59d9ff'; g.shadowBlur = 15;
      g.beginPath(); g.arc(49, -180, 6 * (1 - (h.atkT - .24) / .26), 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }
  function animateMage(now) {
    if (scene !== 'create' || !modular(cfg) || reduced) return;
    paintMage(now); mageRaf = requestAnimationFrame(animateMage);
  }
  function castPreview() { castStart = performance.now(); if (cfg.class !== 'mage') noiseBurst(.14, 1400, 2800, .08); else tone([587, 880, 1175], .4, .035); paintMage(castStart + (reduced ? 200 : 0)); }
  magecv.addEventListener('click', castPreview);
  for (const [id, step] of [['create-turn-left', 1], ['create-turn-right', -1]]) $(id).addEventListener('click', () => {
    previewFacing = (previewFacing + step + 8) % 8;
    $('create-facing').textContent = t('facingNames')[previewFacing];
    castStart = -10; paintMage(performance.now()); blip(760);
  });
  Object.defineProperty(window.valhalla, 'warrior', { get: () => spriteViews.warrior });
  Object.defineProperty(window.valhalla, 'mage', { get: () => spriteViews.mage });
  Object.defineProperty(window.valhalla, 'assassin', { get: () => spriteViews.assassin });
  Object.defineProperty(window.valhalla, 'priest', { get: () => spriteViews.priest });
  Object.defineProperty(window.valhalla, 'hunter', { get: () => spriteViews.hunter });
  Object.defineProperty(window.valhalla, 'sprites', { get: () => spriteViews });

  function onWarrior(name) {
    switch (name) {
      case 'attack:start': blip(300, .2, .08); break;
      case 'attack:shout': shout(); break;
      case 'attack:strike': clang(); burstSparks(70, 'blade', '#ffc857', 1.5); slashT = performance.now() / 1000; stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 520); break;
      case 'cheers:clink': clink(); burstSparks(26, 'mug', '#fff6d6', .45); break;
      case 'cheers:laugh': case 'laugh:laugh': laughSound(); break;
      case 'beard:hmm': characterVoice(90, .4, .35, false); break;
      case 'fish:splash': blip(900, .08, .06); burstSparks(14, 'fish', '#bfe8ff', .5); break;
      case 'flex:grunt': grunt(); break;
    }
  }

  // controls
  const custom = $('custom');
  const row = (label, ...kids) => el('div', { class: 'row' }, el('span', { class: 'lab', text: label }), el('div', { class: 'ctl' }, ...kids));
  function renderRacialPassive(container, race) {
    const [name, description] = t((MageSprite.RACES.includes(race) ? race : 'human') + 'Passive');
    container.replaceChildren(el('strong', { text: name }), document.createTextNode(' · ' + description));
  }
  const opt = (k, v, cls, label, color) => {
    const b = el('button', { class: cls, type: 'button', 'data-k': k, 'data-v': String(v), 'aria-label': label, 'aria-pressed': 'false' });
    if (color) b.style.setProperty('--c', color);
    return b;
  };
  function gearSelect(key, selected, change, inField = false) {
    const armor = key.endsWith('Armor'), type = ['warrior', 'assassin', 'priest', 'hunter'].find(c => key.startsWith(c)) || 'mage';
    const C = spriteClass({ class: type }), values = Object.keys(armor ? C.ARMOR : C.WEAPON);
    const names = t(type + (armor ? 'ArmorNames' : 'WeaponNames'));
    const label = t(armor ? 'armor' : { warrior: 'arms', assassin: 'blades', priest: 'maces', hunter: 'bows' }[type] || 'weapon');
    const select = el('select', { class: 'gear-pick', 'aria-label': label, id: (inField ? 'field-' : 'create-') + key });
    values.forEach((v, i) => {
      const item = WORLD_ITEMS.find(item => item.class === type && item.kind === (armor ? 'armor' : 'weapon') && item.variant === v);
      if (v === 'none' || (inField ? Inventory.quantity(item?.id) > 0 : item?.starter)) select.append(el('option', { value: v, text: names[i] }));
    });
    if (![...select.options].some(o => o.value === selected)) { selected = [...select.options].find(o => o.value !== 'none')?.value || 'none'; change(selected); }
    select.value = selected; select.addEventListener('change', () => change(select.value));
    return row(label, select);
  }
  let hairPicker = null, facePicker = null; const hairOf = {};      // the hair and the face last chosen for each body
  function buildControls() {
    custom.replaceChildren(); hairPicker = facePicker = null;
    const input = el('input', { class: 'field', id: 'name', type: 'text', maxlength: '16', autocomplete: 'off', placeholder: t('namePh'), 'aria-label': t('name') });
    input.value = cfg.name;
    input.addEventListener('input', () => { cfg.name = input.value; saveDraft(); input.classList.remove('bad'); });
    const dice = el('button', { class: 'arrow', type: 'button', 'aria-label': t('random'), text: '↻' });
    dice.addEventListener('click', () => { cfg.name = randName(); input.value = cfg.name; saveDraft(); blip(700); });
    custom.append(row(t('name'), input, dice));
    const race = el('select', { class: 'gear-pick', id: 'create-race', 'aria-label': t('race'), 'aria-describedby': 'create-racial-passive' });
    for (const value of MageSprite.RACES) race.append(el('option', { value, text: t(value) }));
    race.value = cfg.race;
    race.addEventListener('change', () => {
      cfg.race = race.value;
      buildControls(); refresh(); $('create-race').focus({ preventScroll: true }); blip(760);
    });
    custom.append(row(t('race'), race));
    const passive = el('p', { class: 'tip racial-passive', id: 'create-racial-passive' });
    renderRacialPassive(passive, cfg.race);
    custom.append(passive);
    if (modular(cfg)) {      // every class comes in a male and a female body; the choice is part of the look, fixed once the character is made
      const seg = el('div', { class: 'seg', role: 'group', 'aria-label': t('gender') });
      for (const g of ['male', 'female']) {
        const b = el('button', { class: 'segb', type: 'button', id: 'gender-' + g, 'data-gender': g, 'aria-pressed': String(cfg.gender === g), text: t(g) });
        b.addEventListener('click', () => { if (cfg.gender === g) return; hairOf[cfg.gender] = [cfg.hairStyle, cfg.faceStyle]; cfg.gender = g; [cfg.hairStyle, cfg.faceStyle] = hairOf[g] || [0, 0]; buildControls(); refresh(); updateClass(); castPreview(); blip(760); });
        seg.append(b);
      }
      custom.append(row(t('gender'), seg));
    }
    const sw = (k, list, labelKey) => { const d = el('div', { class: 'swatches' }); list.forEach((c, i) => d.append(opt(k, i, 'sw', `${t(labelKey)} ${i + 1}`, c))); return d; };
    const isModular = modular(cfg), C = spriteClass(cfg);
    custom.append(row(t(isModular ? 'hair' : 'hairBeard'), sw('hairColor', isModular ? C.HAIR : OPT.hairSwatch, isModular ? 'hair' : 'hairBeard')));
    if (isModular) { facePicker = Hairstyles.picker({ kind: 'face', label: t('faceStyle'), names: t('faceNames') }); custom.append(row(t('faceStyle'), facePicker.root)); facePicker.set(cfg.faceStyle); facePicker.update(C, cfg);
      hairPicker = Hairstyles.picker({ label: t('hairStyle'), names: t('hairNames') }); custom.append(row(t('hairStyle'), hairPicker.root)); hairPicker.set(cfg.hairStyle); hairPicker.update(C, cfg); }
    custom.append(row(t('skin'), sw('skin', isModular ? C.skinPalette(cfg) : OPT.skinSwatch, 'skin')));
    if (isModular) {
      for (const key of equipmentKeys(cfg)) custom.append(gearSelect(key, cfg[key], value => { cfg[key] = value; refresh(); blip(760); }));
      const clear = el('button', { class: 'btn ghost cc-no-gear', id: 'create-no-gear', type: 'button', text: t('noGear'), title: 'Starter gear stays in your bag.' });
      clear.addEventListener('click', () => {
        for (const key of [...equipmentKeys(cfg), 'head', 'shoulders', 'gloves', 'pants', 'necklace', 'accessory', 'cloak']) cfg[key] = 'none';
        buildControls(); refresh(); $('create-no-gear').focus({ preventScroll: true }); blip(760);
      });
      custom.append(clear);
      custom.append(el('p', { class: 'tip', text: t(cfg.class + 'Tip') })); return;
    }
    const tiles = el('div', { class: 'tiles' });
    for (let i = 0; i < OPT.armors; i++) { const b = opt('armor', i, 'tile', t('armorNames')[i]); b.append(el('i', { class: 'ti ti' + i }), el('span', { text: t('armorNames')[i] })); tiles.append(b); }
    custom.append(row(t('armor'), tiles));
    custom.append(row(t('runes'), sw('rune', OPT.runeSwatch, 'runes')));
    custom.append(el('p', { class: 'tip', text: t('tip') }));
  }
  custom.addEventListener('click', onPick);
  function onPick(e) {
    const b = e.target.closest('button[data-k]'); if (!b) return;
    cfg[b.dataset.k] = +b.dataset.v;
    refresh(); blip(760);
  }
  function refresh() {
    custom.querySelectorAll('button[data-k]').forEach(b => b.setAttribute('aria-pressed', String(String(cfg[b.dataset.k]) === b.dataset.v)));
    hairPicker?.set(cfg.hairStyle); hairPicker?.update(spriteClass(cfg), cfg); facePicker?.set(cfg.faceStyle); facePicker?.update(spriteClass(cfg), cfg);
    view.set(cfg); const sprite = currentSprite(cfg); if (sprite) { sprite.set(cfg); paintMage(performance.now()); } saveDraft();
  }
  function updateClass() {
    const isModular = modular(cfg), name = cfg.class[0].toUpperCase() + cfg.class.slice(1);
    $('create-facing').textContent = t('facingNames')[previewFacing];
    $('class-name').textContent = { warrior: 'WARRIOR (워리어)', mage: 'MAGE (마법사)', assassin: 'ASSASSIN (암살자)', priest: 'PRIEST (사제)', hunter: 'HUNTER (사냥꾼)' }[cfg.class];
    $('class-desc').dataset.i18n = cfg.class + 'Desc'; $('class-desc').textContent = t($('class-desc').dataset.i18n);
    $('custom-title').textContent = `[Customize ${name}]`; $('custom-panel').setAttribute('aria-label', 'Customize ' + name);
    for (const name of ['warrior', 'mage', 'assassin', 'priest', 'hunter']) { const b = $('cls-' + name); b.classList.toggle('on', name === cfg.class); b.setAttribute('aria-pressed', String(name === cfg.class)); }
    document.querySelector('#wcv, .wfallback').hidden = isModular; magecv.hidden = !isModular; $('mage-status').hidden = !isModular || !!currentSprite(cfg);
    magecv.setAttribute('aria-label', cfg.class === 'warrior' ? 'Warrior preview. Click to swing the sword.' : cfg.class === 'assassin' ? 'Assassin preview. Click to slash.' : cfg.class === 'priest' ? 'Priest preview. Click to strike with the mace.' : cfg.class === 'hunter' ? 'Hunter preview. Click to shoot an arrow.' : 'Mage preview. Click to cast a spell.');
    cancelAnimationFrame(mageRaf);
    if (view.ok) view.setActive(scene === 'create' && !isModular);
    $('go').disabled = isModular && !currentSprite(cfg);
    if (isModular) { ensureMage(cfg.class, cfg.gender).catch(() => {}); if (scene === 'create') animateMage(performance.now()); }
    const values = cfg.class === 'assassin' ? [68, 80, 38, 95] : cfg.class === 'priest' ? [75, 55, 50, 70] : cfg.class === 'hunter' ? [70, 85, 40, 85] : cfg.class === 'mage' ? [60, 90, 35, 55] : [92, 88, 60, 34];
    $('stats').replaceChildren(...['health', 'attack', 'defense', 'speed'].flatMap((k, j) => [
      el('dt', { text: t(k) }), (() => { const d = el('dd'), i = el('i'); i.style.setProperty('--v', values[j] + '%'); d.append(i); return d; })()]));
  }

  let introTimer = 0;
  function enterCreate() {
    if (save.char && !save.draft) load(save.char);
    buildControls(); refresh(); updateClass();
    scenes.create.scrollTop = 0;
    if (view.ok && !modular(cfg)) view.resize();
    clearTimeout(introTimer); introTimer = setTimeout(() => { if (modular(cfg)) castPreview(); else if (view.ok) view.play('attack'); }, 450);
    $('cls-' + cfg.class).focus({ preventScroll: true });
  }
  function leaveCreate() { clearTimeout(introTimer); cancelAnimationFrame(mageRaf); if (view.ok) view.setActive(false); }
  for (const name of ['warrior', 'mage', 'assassin', 'priest', 'hunter']) $('cls-' + name).addEventListener('click', () => {
    if (cfg.class !== name) { cfg.class = name; if (modular(cfg)) cfg.skin = idx(cfg.skin, spriteClass(cfg).skinPalette(cfg).length); buildControls(); refresh(); }
    updateClass(); if (modular(cfg)) castPreview(); else if (view.ok) view.play('attack');
  });
  $('back').addEventListener('click', () => { blip(520); show('splash'); });
  $('go').addEventListener('click', () => {
    const nm = $('name'); const name = nm.value.trim();
    if (name.length < 2) { nm.classList.add('bad'); nm.focus(); blip(200, .15, .08); return; }
    cfg.name = name.slice(0, 16);
    let emptySlots = equipmentKeys(cfg).filter(key => cfg[key] === 'none').map(key => key.endsWith('Armor') ? 'chest' : 'hands');
    if (emptySlots.length === 2) emptySlots = ['headgear', 'shoulders', 'chest', 'pants', 'gloves', 'hands', 'necklace', 'cloak', 'accessory1', 'accessory2'];
    Online.newCharacter({ emptySlots }); save.char = { ...cfg }; save.draft = null; persist();
    clang(); horn(); show('game');
  });

  // ---------- the field: first map (field.js) ----------
  const hud = { lv: $('hud-lv'), hp: $('hp-fill'), hpT: $('hp-text'), xp: $('xp-fill') };
  let portraitTarget = null, portraitReady = false;
  // Health and resources read as whole numbers: health rounds up while alive (never 0 while living), resources round down.
  const wholeHp = v => Math.max(0, Math.ceil((v || 0) - 1e-9)), wholeMax = v => Math.round(v || 0), wholeRes = v => Math.max(0, Math.floor((v || 0) + 1e-9));
  function onHud(s) {
    hud.hp.style.width = (s.hp / s.maxHp * 100).toFixed(1) + '%'; hud.hpT.textContent = `${Math.min(wholeHp(s.hp), wholeMax(s.maxHp))} / ${wholeMax(s.maxHp)}`;
    const target = s.target, targetBadge = $('hud-target');
    targetBadge.hidden = !target;
    targetBadge.classList.toggle('is-elite', !!target && !target.player && !!target.elite);
    if (target) {
      $('hud-target-name').textContent = target.name;
      $('hud-target-level').textContent = ` Lv ${target.level}`;
      const targetColor = target.player || target.npc ? '' : Field.enemyLevelColor(target.level, s.level);
      $('hud-target-name').style.color = targetColor;
      $('hud-target-level').style.color = targetColor;
      // A townsperson has no health: the bar shows their role instead, full and neutral.
      const bar = $('hud-target-hp'), npc = !!target.npc;
      bar.classList.toggle('npc', npc);
      if (npc) {
        $('hud-target-fill').style.width = '100%'; $('hud-target-text').textContent = target.role || '';
        bar.removeAttribute('aria-valuenow'); bar.removeAttribute('aria-valuemax'); bar.setAttribute('aria-label', 'Role');
      } else {
        $('hud-target-fill').style.width = `${Math.max(0, Math.min(100, target.hp / target.maxHp * 100))}%`;
        $('hud-target-text').textContent = target.kind === 'gmi_dummy' ? 'Immortal' : `${Math.min(wholeHp(target.hp), wholeMax(target.maxHp))} / ${wholeMax(target.maxHp)}`;
        bar.setAttribute('aria-valuenow', wholeHp(target.hp)); bar.setAttribute('aria-valuemax', wholeMax(target.maxHp)); bar.setAttribute('aria-label', 'Target health');
      }
      if (portraitTarget !== target.id || !portraitReady) {
        portraitTarget = target.id;
        portraitReady = Field.drawTargetPortrait(target, $('hud-target-face'));
      }
    } else { portraitTarget = null; portraitReady = false; }
    window.PortraitMenu?.target(target || null, { sanctuary: !!s.hub || s.area === 'Alderhaven' });
    const resource = $('resource-bar'), kind = s.resourceType || 'rage', current = s.resource || 0, max = wholeMax(s.maxResource) || 100;
    resource.dataset.type = kind; resource.setAttribute('aria-label', kind[0].toUpperCase() + kind.slice(1));
    resource.setAttribute('aria-valuenow', wholeRes(current)); resource.setAttribute('aria-valuemax', max);
    resource.title = kind === 'energy' ? (s.class === 'hunter' ? 'Energy · regenerates 15 per second, including in combat · food and resource potions restore it' : 'Energy · regenerates 10 per second, including in combat · food and resource potions restore it') : kind === 'rage' ? 'Rage · gain 1 per 4 damage dealt and 1 per 2 damage taken · fades outside combat' : 'Mana · each skill cast has a 10% chance to restore 20% of maximum mana · food and mana potions restore it';
    $('resource-fill').style.width = (current / max * 100).toFixed(1) + '%';
    $('resource-text').textContent = `${kind[0].toUpperCase() + kind.slice(1)} ${Math.min(wholeRes(current), max)} / ${max}`;
    hud.xp.style.width = s.maxLevel ? '100%' : (s.xp / s.xpNeed * 100).toFixed(1) + '%'; hud.xp.parentElement.classList.toggle('max-level', !!s.maxLevel); hud.lv.textContent = ` ${t('lvl')} ${s.level}${s.maxLevel ? ' · ' + (window.Locale?.translate('Max level') || 'Max level') : ''}`; window.Quests?.setLevel(s.level);
    window.Rested?.update(s);
    Money.set($('bag-gold'), s.gold);
    const mount = $('mount-toggle');
    mount.disabled = !s.mountOwned || !!s.sparkTravel || s.hp <= 0 || (s.inCombat && !s.mounted) || !!s.players;
    const mountKey = Keys.label('mount', false);
    mount.textContent = s.mounted ? `Dismount · ${mountKey}` : s.mountOwned ? `${window.Mounts?.name(s.mount) || 'Mount'} · ${mountKey} · 160% walking speed` : `Horse · ${mountKey}`;
    mount.title = s.mountOwned ? (s.mounted ? 'Dismount' : `Ride the selected mount at 160% of normal walking speed (${mountKey}). Change it in the Character window.`) : `Buy a horse from Stable-hand Greta in Skaldholm at level 50 for ${Money.text(500000)}. All mounts are listed in the Character window.`;
    const inCity = !!s.hub || s.area === 'Alderhaven', title = $('area-title'), away = s.zone > 0;
    if (title.dataset.area !== s.area) { title.dataset.area = s.area; title.classList.remove('show'); if (!window.Field.seamless) { void title.offsetWidth; title.classList.add('show'); } }
    title.querySelector('b').textContent = away ? s.area : inCity ? (s.hub && s.hub !== 'Alderhaven' ? s.hub : 'Alderhaven · Fountain Square') : s.area !== 'Greenmeadow' ? s.area : t('areaName');
    title.querySelector('span').textContent = away ? (s.hub ? `${s.hub} · Sanctuary · quests · supplies` : s.players ? `Dungeon · ${s.players} players · level ${s.levels[0]} · ${s.tagline || 'private to your party'}` : s.levels ? `Recommended levels ${s.levels[0]}–${s.levels[1]} · stay close to the gate` : (s.tagline || 'Unexplored lands')) : inCity ? 'Sanctuary · shops · townspeople' : s.area !== 'Greenmeadow' ? 'Greenmeadow' : '푸른 초원';
    const statuses = [
      { id: 'daze', left: s.daze, time: 4, name: 'Dazed', icon: 'starfall', description: 'Movement speed is reduced by 50%.', debuff: true },
      { id: 'stun', left: s.stun, time: 3, name: 'Stunned', icon: 'starfall', description: 'Cannot move, attack or cast.', debuff: true },
      { id: 'root', left: s.root, time: 3, name: 'Rooted', icon: 'storm', description: 'Cannot move or dash.', debuff: true },
      { id: 'wound', left: s.woundLeft, time: 10, name: 'Wounded', icon: 'cuts', description: 'Healing received is reduced by 50%.', debuff: true },
      { id: 'resurrection_sickness', left: s.resurrectionSickness, time: 600, name: 'Resurrection Sickness', short: 'Sickness', icon: 'cuts', description: 'All stats are reduced to 25%.', debuff: true },
    ].filter(b => b.left > 0 && s.hp > 0).map(b => ({ ...b, kind: 'status' }));
    if ($('ghost-resurrect')) $('ghost-resurrect').disabled = !s.ghost || !s.corpseInRange;
    if ($('ghost-sub')) {
      $('ghost-sub').textContent = !s.ghost ? t('ghostSub')
        : s.corpseInRange ? 'Press Resurrect to return to life'
        : typeof s.corpseDist === 'number' ? `Return to your body (${Math.ceil(s.corpseDist)} tiles away)`
        : t('ghostSub');
    }
    if(s.festivalBuff?.left>0)statuses.push({id:'festivalspirit',kind:'status',left:s.festivalBuff.left,time:7200,name:'Festival Spirit',icon:'blessing',description:'+10% attack and +50% experience. Lasts two hours; time continues offline. Another completed dance refreshes it.'});
    renderBuffs([...(s.buffs || []), ...statuses]);
    const nextRaidFinalFight = !!s.raidFinalFight;
    if ((s.zone || 0) !== musicZone || nextRaidFinalFight !== raidFinalFight) {
      musicZone = s.zone || 0; raidFinalFight = nextRaidFinalFight; syncMusic();
    }
    $('city-travel').hidden = !s.sparkTravel && (inCity || (away && !s.camp));
    $('city-travel').disabled = !!s.sparkTravel;
    $('city-travel').textContent = s.sparkTravel ? `Spark Travel · ${s.sparkTravel.destination}…` : s.traveling ? (away ? `Walking to ${(s.camp || 'camp').split(' ')[0]}…` : 'Walking to Alderhaven…') : (away ? `Visit ${s.camp || 'the camp'} ↓` : 'Visit Alderhaven ↓');
  }
  // ---------- level-up banner, flash and active effects ----------
  const luBanner = $('levelup-banner'), luFlash = $('levelup-flash'), buffBar = $('buff-bar');
  let luTimer = 0;
  function restart(node, cls) { node.classList.remove(cls); void node.offsetWidth; node.classList.add(cls); }
  function levelBanner(ev) {
    if (!ev?.level) return;
    const seen = new Map(), unlocks = ev.unlocked || [];
    const totals = new Map(); for (const id of unlocks) totals.set(id, (totals.get(id) || 0) + 1);
    const learned = unlocks.map(id => {
      const passive = WORLD_PASSIVES.find(s => s.id === id);
      if (passive) return { k: { ...passive, icon: { warrior: 'shield', mage: 'starfall', assassin: 'focus', priest: 'blessing', hunter: 'eagle' }[passive.class] }, passive: true, description: passive.description };
      const k = WORLD_SKILLS.find(s => s.id === id);
      if (!k) return null;
      const milestones = [{ level: k.level, description: k.description }, ...(k.ranks || [])].filter(r => r.level <= ev.level);
      const index = seen.get(id) || 0; seen.set(id, index + 1);
      const first = Math.max(0, milestones.length - totals.get(id));
      const earned = milestones[first + index];
      return { k, rankNumber: earned && first + index + 1, capstone: !!earned?.capstone, description: earned?.description || k.description };
    }).filter(Boolean);
    $('lu-level').textContent = `Level ${ev.level}`;
    $('lu-skills').replaceChildren(...learned.map(({ k, rankNumber, description, passive, capstone }) => {
      const row = el('div', { class: 'lu-skill' }), glyph = el('span', { class: 'skill-icon' }); glyph.innerHTML = Skillbar.icon(k.icon);
      row.append(glyph, el('b', { text: passive ? `New passive: ${k.name}` : capstone ? `Capstone: ${k.name}` : rankNumber > 1 ? `Rank ${rankNumber}: ${k.name}` : `New skill: ${k.name}` }), el('small', { text: description })); return row;
    }));
    const rebirthHint = window.Rebirth?.hint(ev.level);
    $('lu-hint').textContent = rebirthHint || (learned.length ? `Press ${Keys.label('skills', false)} to view your skills and passives` : `Fully healed · spend stat points in Character (${Keys.label('character', false)})`);
    luBanner.hidden = false; restart(luBanner, 'show'); restart(luFlash, 'show');
    restart($('hud-lv'), 'lv-pop'); restart(document.querySelector('.bar.xp'), 'xp-flash');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    clearTimeout(luTimer); luTimer = setTimeout(() => { luBanner.hidden = true; luBanner.classList.remove('show'); luFlash.classList.remove('show'); }, calm ? 3200 : 5200);
  }
  let buffTip = null, buffTipState = null;
  function formatBuffRemaining(b) {
    const seconds = Math.max(0, Math.ceil(b.left));
    const span = (b.id === 'festivalspirit' || b.id === 'resurrection_sickness' || seconds >= 60)
      ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : `${seconds}s`;
    const translate = window.Locale?.translate || (text => text);
    return translate(`${span} remaining`);
  }
  function suppressNativeTitle(chip, on) {
    if (on) { if (chip.hasAttribute('title')) { chip.dataset.nativeTitle = chip.getAttribute('title'); chip.removeAttribute('title'); } }
    else if (chip.dataset.nativeTitle !== undefined && !chip.hasAttribute('title')) { chip.setAttribute('title', chip.dataset.nativeTitle); delete chip.dataset.nativeTitle; }
  }
  function positionBuffTooltip(anchor) {
    if (!buffTip || buffTip.hidden) return;
    const r = anchor.getBoundingClientRect(), tr = buffTip.getBoundingClientRect();
    const top = r.bottom + 8 + tr.height <= innerHeight - 8 ? r.bottom + 8 : Math.max(8, r.top - tr.height - 8);
    buffTip.style.left = Math.max(8, Math.min(innerWidth - tr.width - 8, r.left)) + 'px';
    buffTip.style.top = Math.max(8, Math.min(innerHeight - tr.height - 8, top)) + 'px';
  }
  function hideBuffTooltip() {
    if (buffTipState?.chip) suppressNativeTitle(buffTipState.chip, false);
    buffTipState = null;
    if (buffTip) buffTip.hidden = true;
  }
  function showBuffTooltip(chip, b, pinned = false) {
    if (document.querySelector('.stage')?.classList.contains('ui-editing')) return;
    if (b.id === 'festivalspirit' && !chip.querySelector('.festival-buff-detail')?.hidden) { hideBuffTooltip(); return; }
    if (!buffTip) { buffTip = el('div', { id: 'buff-tooltip', class: 'item-tooltip buff-tooltip', role: 'tooltip', hidden: true }); document.body.append(buffTip); }
    const translate = window.Locale?.translate || (text => text);
    const meta = chip._buffMeta || {};
    const timeEl = el('small', { class: 'buff-tooltip-time', text: formatBuffRemaining(b) });
    const parts = [el('b', { text: meta.name || translate(b.id) }), el('small', { class: 'buff-tooltip-type', text: translate(meta.polarity === 'debuff' ? 'Debuff' : 'Buff') })];
    if (meta.description) parts.push(el('p', { text: meta.description }));
    parts.push(timeEl);
    if (buffTipState?.chip && buffTipState.chip !== chip) suppressNativeTitle(buffTipState.chip, false);
    suppressNativeTitle(chip, true);
    buffTip.dataset.polarity = meta.polarity || 'buff';
    buffTip.replaceChildren(...parts);
    buffTip.hidden = false;
    buffTipState = { id: b.id, chip, timeEl, pinned };
    positionBuffTooltip(chip);
  }
  document.addEventListener('pointerdown', e => {
    if (buffTipState?.pinned && !buffBar.contains(e.target)) hideBuffTooltip();
  });
  function renderBuffs(list) {
    const key = `${Field.hero?.maxHp || 0}:${list.map(b => `${b.id}:${b.debuff ? 1 : 0}`).join()}`;
    if (buffBar.dataset.key !== key) {
      const openId = buffTipState?.id, wasPinned = !!buffTipState?.pinned;
      buffBar.dataset.key = key;
      buffBar.replaceChildren(...list.map(b => {
        const food = WORLD_ITEMS.find(k => k.id === b.id.replace(/^meal:/, '')), def = b.kind === 'status' ? b : WORLD_SKILLS.find(k => k.id === b.id) || (food && { name: food.name, icon: 'food', description: b.id.startsWith('meal:') ? Inventory.foodBonus(food) : Inventory.effect(food) });
        const translate = window.Locale?.translate || (text => text);
        const name = translate(def?.name || b.id);
        const description = translate(def?.description || '');
        const polarity = b.debuff ? 'debuff' : 'buff';
        const chip = el('span', { class: 'buff-chip', 'data-buff': b.id, 'data-kind': b.kind, 'data-polarity': polarity, title: `${name}: ${description}` }), glyph = el('span', { class: 'skill-icon' });
        chip.tabIndex = 0;
        chip._buffMeta = { name, description, polarity, current: b };
        glyph.innerHTML = b.kind === 'alchemy' && food ? Inventory.icon(food) : Skillbar.icon(def?.icon || 'attack'); chip.append(glyph);
        if (b.kind === 'status') chip.append(el('b', { text: translate(b.short || b.name) }));
        chip.append(el('i'));
        chip.addEventListener('pointerenter', e => { if (e.pointerType !== 'touch') showBuffTooltip(chip, chip._buffMeta.current, false); });
        chip.addEventListener('pointerleave', () => { if (buffTipState?.chip === chip && !buffTipState.pinned) hideBuffTooltip(); else suppressNativeTitle(chip, false); });
        chip.addEventListener('focus', () => showBuffTooltip(chip, chip._buffMeta.current, false));
        chip.addEventListener('blur', () => { if (buffTipState?.chip === chip) hideBuffTooltip(); else suppressNativeTitle(chip, false); });
        if (b.id !== 'festivalspirit') {
          chip.addEventListener('click', e => {
            if (e.pointerType === 'mouse' && buffTipState?.chip === chip && !buffTipState.pinned) return;
            if (buffTipState?.chip === chip && buffTipState.pinned) hideBuffTooltip();
            else showBuffTooltip(chip, chip._buffMeta.current, true);
          });
        }
        if(b.id==='festivalspirit'){
          chip.setAttribute('role','button');chip.setAttribute('aria-expanded','false');
          const detail=el('span',{class:'festival-buff-detail',text:`${name}: ${description}`});detail.hidden=true;chip.append(detail);
          const toggle=()=>{detail.hidden=!detail.hidden;chip.setAttribute('aria-expanded',String(!detail.hidden));if(!detail.hidden)hideBuffTooltip();};
          chip.addEventListener('click',toggle);chip.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}else if(e.key==='Escape'){detail.hidden=true;chip.setAttribute('aria-expanded','false');}});
        }
        return chip;
      }));
      if (openId) {
        const nextChip = [...buffBar.children].find(c => c.dataset.buff === openId);
        const nextBuff = list.find(x => x.id === openId);
        if (nextChip && nextBuff) showBuffTooltip(nextChip, nextBuff, wasPinned);
        else hideBuffTooltip();
      }
    }
    for (const chip of buffBar.children) { const b = list.find(x => x.id === chip.dataset.buff); if (b) {
      if (chip._buffMeta) chip._buffMeta.current = b;
      const seconds = Math.ceil(b.left), label = b.kind === 'status' ? `${b.name} · ${seconds}s` : '';
      chip.querySelector('i').textContent = (b.id === 'festivalspirit' || b.id === 'resurrection_sickness' || b.id.startsWith('meal:') || (b.kind === 'alchemy' && b.time >= 60)) ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : b.kind === 'status' ? `${seconds}s` : seconds;
      if (label) chip.setAttribute('aria-label', label);
      chip.style.setProperty('--left', Math.max(0, Math.min(1, b.left / b.time)));
    } }
    if (buffTipState) {
      const b = list.find(x => x.id === buffTipState.id);
      if (!b || !buffTipState.chip.isConnected) hideBuffTooltip();
      else { buffTipState.timeEl.textContent = formatBuffRemaining(b); positionBuffTooltip(buffTipState.chip); }
    }
  }
  function noiseBurst(dur, f0, f1, vol, q = 1.2, type = 'bandpass') {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const now = c.currentTime, len = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, now); f.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    s.connect(f); f.connect(g); g.connect(sfxOut(c)); s.start(now);
  }
  function sweep(f0, f1, dur, vol, type = 'sine') {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const now = c.currentTime, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, now); o.frequency.exponentialRampToValueAtTime(f1, now + dur);
    g.gain.setValueAtTime(vol, now); g.gain.exponentialRampToValueAtTime(.0001, now + dur);
    o.connect(g).connect(sfxOut(c)); o.start(now); o.stop(now + dur + .02);
  }
  // Short, pitched combat voices. Each family has a different pitch and waveform; distance and
  // the shared effects bus control their level. Four enemy voices at once is the crowd ceiling.
  const enemyVoices = new Set();
  const familySound = kind => {
    if (/(slime|moth|beetle|spider|scarab|mantis|crab|hornet|scorpion|widow|leech|silkwing)/.test(kind)) return 'insect';
    if (/(wraith|ghost|draugr|thrall|skeleton|bone|hollow|reaper|harbinger|mour[n]?sister|choir|zealot)/.test(kind)) return 'undead';
    if (/(golem|sentinel|construct|gear|engine|clock|guard|bastion|colossus|statue|warden)/.test(kind)) return 'construct';
    if (/(root|bloom|thorn|spore|flower|dryad|wicker|bark|seed|petal|mireheart)/.test(kind)) return 'plant';
    if (/(tide|water|eel|ray|moray|angler|siren|kraken|caiman|otter|leviathan|shell|coral|pearl|astro|rain)/.test(kind)) return 'water';
    if (/(archer|cantor|acolyte|seer|oracle|sibyl|mage|weaver|spark|sunwheel|wisp)/.test(kind)) return 'ranged';
    return 'beast';
  };
  const voiceSpec = {
    beast:[180,95,'sawtooth'], insect:[650,160,'square'], undead:[290,75,'triangle'],
    construct:[120,65,'square'], plant:[390,105,'triangle'], water:[480,155,'sine'], ranged:[870,240,'sine'],
    sword:[920,370,'triangle'], mace:[185,70,'sawtooth'], dagger:[1450,540,'triangle'],
    staff:[510,160,'sine'], bow:[340,610,'sawtooth'], arrow:[1180,240,'triangle'], spell:[690,1350,'sine'],
  };
  function recordedVoice(family, stage, level, enemy = false, finalBoss = false, heavy = false) {
    if (save.combatSounds !== 'recorded' || !save.sound || level <= 0) return false;
    const c = audio();
    return !!c && !!window.RecordedCombat?.play(c, sfxOut(c), family, stage, level, enemy ? enemyVoices : null, finalBoss, heavy);
  }
  function combatVoice(family, stage, level, enemy = false, finalBoss = false, heavy = false) {
    if (!save.sound || level <= 0) return;
    if (recordedVoice(family, stage, level, enemy, finalBoss, heavy)) return;
    const c = audio(); if (!c) return;
    if (enemy && enemyVoices.size >= 4) return;
    const [base, low, shape] = voiceSpec[family] || voiceSpec.beast;
    const death = stage === 'death', miss = stage === 'miss';
    const duration = death ? finalBoss ? .85 : heavy ? .58 : .43 : miss ? .12 : .19;
    const from = (death ? base * .75 : miss ? base * 1.5 : base) * (finalBoss ? .58 : 1);
    const to = (death ? low * .5 : miss ? base * 1.15 : low) * (finalBoss ? .58 : 1);
    const now = c.currentTime, oscillator = c.createOscillator(), gain = c.createGain();
    oscillator.type = shape; oscillator.frequency.setValueAtTime(from, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(25, to), now + duration);
    gain.gain.setValueAtTime(.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(.0002, level * (death ? .3 : .24)), now + .018);
    gain.gain.exponentialRampToValueAtTime(.0001, now + duration);
    oscillator.connect(gain).connect(sfxOut(c));
    if (enemy) { enemyVoices.add(oscillator); oscillator.onended = () => enemyVoices.delete(oscillator); }
    oscillator.start(now); oscillator.stop(now + duration + .02);
  }
  const audibleLevel = (ev, own = false) => {
    if (own) return 1;
    const h = window.Field?.hero;
    if (!h || !Number.isFinite(ev?.x) || !Number.isFinite(ev?.y)) return 0;
    return Math.max(0, Math.min(.55, (15 - Math.hypot(ev.x-h.x, ev.y-h.y)) / 26));
  };
  const swingFamily = className => ({warrior:'sword', priest:'mace', assassin:'dagger', mage:'staff', hunter:'bow'})[className] || 'staff';
  const lastSwingSound = new Map(), recentSwings = [];
  function combatSwing(ev) {
    const c = audio(); if (!c) return;
    const actor = ev.actorId || (ev.own ? 'self' : 'other');
    if (c.currentTime - (lastSwingSound.get(actor) ?? -1) < .09) return;
    if (lastSwingSound.size > 128) for (const [id,at] of lastSwingSound) if (c.currentTime-at > 5) lastSwingSound.delete(id);
    while (recentSwings.length && c.currentTime - recentSwings[0] > .15) recentSwings.shift();
    if (!ev.own && recentSwings.length >= 3) return;
    lastSwingSound.set(actor, c.currentTime); recentSwings.push(c.currentTime);
    const level = audibleLevel(ev, ev.own) * (ev.own ? 1 : .7);
    if (!level) return;
    const family = swingFamily(ev.className);
    combatVoice(family, 'swing', level);
    if (family === 'bow') setTimeout(() => combatVoice('arrow', 'swing', level * .7), 170);
    if (family === 'dagger') setTimeout(() => combatVoice('dagger', 'swing', level * .6), 80);
  }
  // Boss mechanics (BOSSMECH-CLIENT): four short cues written in dybase2 (project "Valhalla Boss Mechanic Cues"), played through
  // the effects bus. A telegraph starts with `warn`, lands with `land`; `shield` and `broken` mark the shield going up and falling.
  const bossCueBuffers = {};
  const BOSS_CUES = { chains: ['broken', .65], heat: ['land', .6], seats: ['land', .6], heave: ['land', .35], chain_broken: ['broken', .35], cast: ['warn', .5], reverse: ['warn', .4], land: ['land', .6], shield: ['shield', .45], frozen: ['shield', .35], broken: ['broken', .5], down: ['land', .4], split: ['land', .4], rise: ['broken', .4] };
  function bossMechSound(event) {
    const cue = BOSS_CUES[event?.phase];
    if (!cue || !save.sound) return;
    if (window.__valhallaTestSprites) (window.__bossCueLog ||= []).push(cue[0]);
    const c = audio(); if (!c) return;
    const buffer = bossCueBuffers[cue[0]] ||= fetch(`assets/sfx_boss_${cue[0]}.mp3`).then(r => r.arrayBuffer()).then(b => c.decodeAudioData(b)).catch(() => null);
    buffer.then(b => { if (!b || !save.sound) return; const source = c.createBufferSource(), gain = c.createGain(); gain.gain.value = cue[1]; source.buffer = b; source.connect(gain); gain.connect(sfxOut(c)); source.start(); });
  }
  // FISHING-SOUND-BEGIN: recorded cues share the ordinary Sound/SFX bus.
  const fishingCueBuffers = {};
  function fishingSound(cue) {
    if (!['cast', 'plop', 'bite', 'reel', 'catch', 'legendary', 'lava'].includes(cue) || !save.sound) return;
    const c = audio(); if (!c) return;
    const requested = performance.now();
    const buffer = fishingCueBuffers[cue] ||= fetch(`assets/sfx_fish_${cue}.mp3`).then(r => { if (!r.ok) throw Error('fish_audio'); return r.arrayBuffer(); }).then(b => c.decodeAudioData(b)).catch(() => { delete fishingCueBuffers[cue]; return null; });
    buffer.then(b => {
      if (!b || !save.sound || scene !== 'game' || performance.now() - requested > 1200) return;
      const source = c.createBufferSource(); source.buffer = b; source.connect(sfxOut(c)); source.start();
    });
  }
  // FISHING-SOUND-END
  const professionCueBuffers = {};
  function loadProfessionCue(c, key) {
    return professionCueBuffers[key] ||= fetch(`assets/sfx_${key}.mp3`).then(r => {
      if (!r.ok) throw Error('profession_audio');
      return r.arrayBuffer();
    }).then(b => c.decodeAudioData(b)).catch(() => { delete professionCueBuffers[key]; return null; });
  }
  function primeMiningSound() {
    const c = save.sound && audio();
    if (c) loadProfessionCue(c, 'smith_strike');
  }
  function professionSound(profession, cue) {
    if (!save.sound) return;
    const c = audio(); if (!c) return;
    const requested = performance.now();
    const key = profession + '_' + cue;
    const maxDelay = key === 'smith_strike' ? 220 : 1200;
    loadProfessionCue(c, key).then(b => {
      if (!b || !save.sound || scene !== 'game' || performance.now() - requested > maxDelay) return;
      const source = c.createBufferSource();
      source.buffer = b; source.connect(sfxOut(c)); source.start();
    });
  }
  const SFX = {
    fishingSound,
    smithSound(cue) { if (['strike', 'smelt', 'forge'].includes(cue)) professionSound('smith', cue); },
    alchemySound(cue) { if (['pick', 'brew', 'drink'].includes(cue)) professionSound('alchemy', cue); },

    bossMech: bossMechSound,
    forgeProc: ev => {
      const base = {warrior:110, mage:440, assassin:220, priest:660, hunter:330}[ev.weapon] || 220;
      const gain = audibleLevel(ev, ev.actor === Online.id) * .055;
      sweep(base * 2, base, .18, gain, 'triangle');
      tone([base * 3, base * 4], .16, gain * .55);
    },
    shadowstep: () => noiseBurst(.16, 900, 3200, .065),
    cast: () => { sweep(330, 990, .25, .065, 'triangle'); tone([1175], .2, .025); },
    combatSwing,
    enemyAttack: ev => combatVoice(familySound(ev.kind), 'attack', audibleLevel(ev) * (ev.boss ? 1.6 : ev.elite ? 1.25 : 1), true),
    enemyHurt: ev => combatVoice(familySound(ev.kind), 'hurt', audibleLevel(ev) * .65, true),
    enemyDeath: ev => combatVoice(familySound(ev.kind), 'death', audibleLevel(ev) * (ev.finalBoss ? 2 : ev.boss ? 1.6 : ev.elite ? 1.25 : 1), true, !!ev.finalBoss, !!(ev.boss || ev.elite)),
    miss: () => { if (!recordedVoice('sword', 'miss', .4)) combatVoice('ranged', 'miss', .55); },
    hit: () => { if (recordedVoice('impact', 'hit', .8)) return; sweep(190, 70, .13, .22); noiseBurst(.07, 1800, 900, .08); sweep(420, 180, .16, .08, 'triangle'); },
    crit: () => { if (recordedVoice('impact', 'hit', 1.1, false, false, true)) return; SFX.hit(); tone([1320, 1980], .3, .07); },
    hurt: () => { const female = Field.hero?.look?.gender === 'female'; if (!recordedVoice(female ? 'player-female' : 'player', 'hurt', .8)) characterVoice(115, .32, .32, false); },
    pickup: () => tone([1568], .12, .05),
    // A potion is a quick gulp that rises; a meal is two soft low notes.
    consume: ev => { if (ev?.value > 0) { sweep(240, 620, .16, .08, 'triangle'); tone([1175, 1568], .25, .04); } else { tone([330, 440], .18, .05, 'triangle'); } },
    // A rising whoosh, a run up the scale, then a full major chord with sparkles on top.
    // A slow rising chord in a lower key than the level-up, then a bright bloom: the old life ending, the new one starting.
    rebirth: () => {
      duckMusic(4);
      sweep(90, 700, 1.1, .12, 'sine'); noiseBurst(1, 200, 5000, .1, .7);
      [262, 330, 392, 523].forEach((f, i) => setTimeout(() => tone([f, f * 2], 1.3, .08, 'triangle'), 200 + i * 220));
      setTimeout(() => { tone([523, 659, 784, 1047], 2.6, .08, 'triangle'); tone([131, 196], 2.6, .09, 'sine'); }, 1200);
    },
    levelup: () => {
      duckMusic(3.2);
      if (recordedVoice('levelup', 'celebrate', 1)) return;
      sweep(180, 1900, .7, .14, 'sawtooth'); noiseBurst(.8, 300, 7000, .13, .8);
      [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => setTimeout(() => tone([f, f * 2], .55, .1, 'triangle'), 120 + i * 85));
      setTimeout(() => { tone([523, 659, 784, 1047, 1319], 2.2, .08, 'triangle'); tone([262, 392], 2.2, .09, 'sine'); }, 780);
      for (let i = 0; i < 9; i++) setTimeout(() => tone([2093 + Math.random() * 2093], .3, .035), 900 + i * 110 + Math.random() * 60);
    },
    skill: ev => {
      const def = WORLD_SKILLS.find(k => k.id === ev?.skill), kind = def?.effect.effect;
      if (def && recordedVoice('skill', def.id, .85)) return;
      if (kind === 'nova') { sweep(220, 55, .45, .26, 'sawtooth'); noiseBurst(.4, 1200, 200, .18); }
      else if (kind === 'cone' || kind === 'strike') { noiseBurst(.22, 700, 3200, .16, 1.4); sweep(900, 300, .15, .06, 'triangle'); }
      else if (kind === 'volley') SFX.cast();
      else if (kind === 'dash') { noiseBurst(.25, 300, 3600, .15, 1); if (def.effect.mult === 0) sweep(1400, 200, .2, .08); }
      else if (kind === 'chain') { noiseBurst(.35, 3000, 6000, .16, 3); sweep(1800, 400, .3, .05, 'square'); }
      else if (kind === 'meteor') { sweep(1400, 180, .38, .1, 'sawtooth'); setTimeout(() => { sweep(160, 40, .6, .35); noiseBurst(.5, 900, 120, .25); }, 380); }
      else if (kind === 'buff') tone([523, 784, 1047], .6, .05, 'triangle');
      else if (kind === 'heal' || kind === 'mend') { tone([659, 880, 1319], .8, .05, 'sine'); tone([1760, 2637], .5, .03); }
    },
    healed: () => { tone([880, 1319, 1760], .5, .04, 'sine'); },
    death: () => { const female = Field.hero?.look?.gender === 'female'; if (!recordedVoice(female ? 'player-female' : 'player', 'death', 1)) characterVoice(78, .95, .38); },
    respawn: () => tone([392, 587], .5, .06),
    portal: () => { sweep(180, 720, .5, .09, 'sine'); tone([523, 784, 1047], .5, .05); },
  };
  // A struck bell cadence, with quiet metallic overtones; independent of the level-up fanfare.
  function achievementSound() {
    if (!save.sound) return;
    if (recordedVoice('achievement', 'celebrate', .9)) return;
    const c = audio(); if (!c) return;
    const now = c.currentTime, bus = sfxOut(c);
    for (const [frequency, delay] of [[1174.66, 0], [880, .18], [987.77, .46], [493.88, .46]]) {
      for (const [ratio, volume, decay] of [[1, .14, 1.2], [2.756, .035, .65], [5.404, .012, .28]]) {
        const oscillator = c.createOscillator(), gain = c.createGain(), start = now + delay;
        oscillator.type = 'sine'; oscillator.frequency.value = frequency * ratio;
        gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(volume, start + .006);
        gain.gain.exponentialRampToValueAtTime(.0001, start + decay);
        oscillator.connect(gain).connect(bus); oscillator.start(start); oscillator.stop(start + decay + .02);
      }
    }
  }
  window.AchievementAudio = { play: achievementSound };
  window.QuestAudio = { play() {
    if (!save.sound) return;
    const c = audio(); if (!c || c.state !== 'running') return;
    const now = c.currentTime, bus = sfxOut(c);
    for (const [frequency, delay] of [[1046.5, 0], [1568, .12]]) {
      const oscillator = c.createOscillator(), gain = c.createGain(), start = now + delay;
      oscillator.type = 'sine'; oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0, start); gain.gain.linearRampToValueAtTime(.09, start + .006);
      gain.gain.exponentialRampToValueAtTime(.0001, start + .48);
      oscillator.connect(gain).connect(bus); oscillator.start(start); oscillator.stop(start + .5);
    }
  } };
  // Sounds of the crossing cutscenes (client/cutscene.js), synthesised and routed through the effect bus like every other effect.
  function cutsceneSound(kind, delay = 0) {
    if (!save.sound) return;
    const c = audio(); if (!c || c.state !== 'running') return;
    const out = sfxOut(c), now = c.currentTime + delay;
    const noise = dur => { const b = c.createBuffer(1, Math.max(1, Math.floor(c.sampleRate * dur)), c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; const s = c.createBufferSource(); s.buffer = b; return s; };
    const shape = (gain, peak, attack, dur) => { gain.gain.setValueAtTime(.0001, now); gain.gain.exponentialRampToValueAtTime(peak, now + attack); gain.gain.exponentialRampToValueAtTime(.0001, now + dur); };
    const sweep = (dur, from, to, peak, q = 1.2) => {   // a band of noise whose centre glides: wind and rushing water
      const n = noise(dur), f = c.createBiquadFilter(), g = c.createGain();
      f.type = 'bandpass'; f.Q.value = q; f.frequency.setValueAtTime(from, now); f.frequency.exponentialRampToValueAtTime(to, now + dur);
      shape(g, peak, Math.min(.6, dur / 3), dur); n.connect(f).connect(g).connect(out); n.start(now); n.stop(now + dur + .05);
    };
    const tone = (type, f0, f1, dur, peak, at = 0) => {
      const o = c.createOscillator(), g = c.createGain(), t0 = now + at;
      o.type = type; o.frequency.setValueAtTime(f0, t0); o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
      g.gain.setValueAtTime(.0001, t0); g.gain.exponentialRampToValueAtTime(peak, t0 + .01); g.gain.exponentialRampToValueAtTime(.0001, t0 + dur);
      o.connect(g).connect(out); o.start(t0); o.stop(t0 + dur + .03);
    };
    if (kind === 'rush_up') sweep(4.4, 260, 2600, .22);
    else if (kind === 'rush_down') sweep(4.4, 2600, 240, .22);
    else if (kind === 'clank') { tone('square', 980, 620, .16, .07); tone('triangle', 1470, 930, .2, .05, .02); tone('square', 760, 480, .14, .05, .14); sweep(.12, 3000, 1800, .08, 4); }
    else if (kind === 'splash') { sweep(.9, 3200, 380, .34, .7); tone('sine', 220, 60, .35, .16); }
    else if (kind === 'bubbles') for (let i = 0; i < 14; i++) tone('sine', 380 + Math.random() * 500, 900 + Math.random() * 900, .07 + Math.random() * .05, .035, i * .2 + Math.random() * .1);
    else if (kind === 'sea_bed') {   // the sea under the whole opening: swells of low water, a thin wind in the sail
      const n = noise(62), f = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), depth = c.createGain();
      f.type = 'lowpass'; f.frequency.value = 520; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(.16, now + 3); g.gain.setValueAtTime(.16, now + 56); g.gain.exponentialRampToValueAtTime(.0001, now + 62);
      lfo.frequency.value = .16; depth.gain.value = .07; lfo.connect(depth).connect(g.gain);
      n.connect(f).connect(g).connect(out); n.start(now); n.stop(now + 62.1); lfo.start(now); lfo.stop(now + 62.1);
      const w = noise(62), wf = c.createBiquadFilter(), wg = c.createGain();
      wf.type = 'bandpass'; wf.frequency.value = 1400; wf.Q.value = .6; wg.gain.setValueAtTime(.0001, now); wg.gain.exponentialRampToValueAtTime(.035, now + 6); wg.gain.setValueAtTime(.035, now + 54); wg.gain.exponentialRampToValueAtTime(.0001, now + 62);
      w.connect(wf).connect(wg).connect(out); w.start(now); w.stop(now + 62.1);
    }
    else if (kind === 'creak') tone('sawtooth', 190 + Math.random() * 60, 120 + Math.random() * 40, .45, .03);
    else if (kind === 'ember') {   // a low rumble under the history, swelling and dying away
      for (const [fr, vol] of [[46, .12], [61, .08]]) {
        const o = c.createOscillator(), g = c.createGain(), t = c.createOscillator(), td = c.createGain();
        o.type = 'sine'; o.frequency.value = fr; g.gain.setValueAtTime(.0001, now); g.gain.exponentialRampToValueAtTime(vol, now + 4); g.gain.setValueAtTime(vol, now + 28); g.gain.exponentialRampToValueAtTime(.0001, now + 34);
        t.frequency.value = 5.5; td.gain.value = vol * .35; t.connect(td).connect(g.gain); o.connect(g).connect(out); o.start(now); o.stop(now + 34.1); t.start(now); t.stop(now + 34.1);
      }
    }
    else if (kind === 'chord') for (const [i, fr] of [220, 329.6, 440, 554.4].entries()) tone('sine', fr * .5, fr, 4.2, .05, i * .25);
    else if (kind === 'thud') { tone('sine', 150, 42, .32, .22); sweep(.18, 900, 200, .1, 1.5); }
  }
  const narrationBuffers = new Map();
  let narrationSource = null, narrationSerial = 0;
  function stopNarration() {
    narrationSerial++;
    if (narrationSource) {
      const source = narrationSource; narrationSource = null;
      try { source.stop(); } catch { /* already ended */ }
      source.disconnect();
    }
  }
  function narrationBuffer(url, c) {
    if (!narrationBuffers.has(url)) narrationBuffers.set(url, fetch(url)
      .then(response => { if (!response.ok) throw Error('Narration unavailable'); return response.arrayBuffer(); })
      .then(bytes => c.decodeAudioData(bytes)).catch(() => { narrationBuffers.delete(url); return null; }));
    return narrationBuffers.get(url);
  }
  function prepareNarration(urls) {
    if (!save.sound || !urls.length) return Promise.resolve([]);
    const c = audio(); return c ? Promise.all(urls.map(url => narrationBuffer(url, c))) : Promise.resolve([]);
  }
  async function narrate(url, elapsed = 0) {
    stopNarration();
    if (!save.sound) return false;
    const c = audio(); if (!c) return false;
    const serial = narrationSerial, requested = performance.now(), buffer = await narrationBuffer(url, c);
    if (!buffer || serial !== narrationSerial || !save.sound || c.state !== 'running') return false;
    // Network/decode delays must not queue old speech over a later caption.
    const offset = Math.max(0, elapsed + (performance.now() - requested) / 1000 - .12);
    if (offset >= buffer.duration) return false;
    const source = c.createBufferSource(); source.buffer = buffer;
    source.connect(sfxOut(c)); narrationSource = source;
    source.onended = () => { source.disconnect(); if (narrationSource === source) narrationSource = null; };
    source.start(c.currentTime, offset); return true;
  }
  function setCutsceneScore(url) {
    if (!cutsceneScore && !url) return;
    cutsceneScore?.stop(); cutsceneScore = null;
    if (url) {
      const c = audio();
      if (c && window.createCutsceneMusic) {
        cutsceneScore = window.createCutsceneMusic(c, url, () => window.Cutscene?.state?.el || 0, masterGain);
        cutsceneScore.start();
      }
    }
    applyMusicLevel(.35); syncNightMusic();
  }
  window.CutsceneAudio = { play: cutsceneSound, prepareNarration, narrate, stopNarration, setScore: setCutsceneScore,
    get score() { return cutsceneScore; }, get narrating() { return !!narrationSource; } };

  function onField(name, data) {
    if (SFX[name]) SFX[name](data);
    if (name === 'setTier') showToast(`${data.name}: ${data.tier}-piece bonus ${data.active ? 'active' : 'lost'}`);
    if (name === 'rarePickup') rarePickup(data);
    if (name === 'levelup') levelBanner(data);
    if (name === 'rebirth') window.Rebirth?.celebrate(data);
    if (name === 'spriteError') showToast(t((save.char?.class || 'mage') + 'Error'));
    if (name === 'death') {
      $('dead-msg').hidden = !!Field.hero?.ghost;
      $('ghost-msg').hidden = !Field.hero?.ghost;
      $('dead-sub').textContent = t(Field.inInstance ? 'defeatedStartSub' : 'defeatedSub');
    }
    if (name === 'ghost') { $('dead-msg').hidden = true; $('ghost-msg').hidden = false; }
    if (name === 'unghost' || name === 'respawn') { $('ghost-msg').hidden = true; window.City?.close?.(false); }
    if (name === 'respawn') $('dead-msg').hidden = true;
    // Down in a boss fight: the line says to wait for the fight instead of promising to wake at the start.
    if (name === 'fallen' || name === 'rallied' || name === 'respawn') {
      const wait = name === 'fallen';
      $('dead-wait').hidden = !wait; $('dead-sub').hidden = wait;
    }
  }
  if (window.__valhallaTestSprites) window.__combatAudioTest = { familySound, play:onField, active:() => enemyVoices.size, bus:() => sfxGain };
  const rarePickupBox = $('rare-pickup');
  let rarePickupTimer = 0;
  function rarePickup(event) {
    const item = WORLD_ITEMS.find(i => i.id === event?.item);
    const rarity = event?.rarity || item?.rarity;
    const labels = { uncommon: 'green', rare: 'blue', epic: 'purple', legendary: 'orange', hierloom: 'golden Hierloom' };
    if (!labels[rarity]) return;
    rarePickupBox.dataset.rarity = rarity;
    rarePickupBox.querySelector('b').textContent = `You picked up a ${labels[rarity]} item!`;
    rarePickupBox.querySelector('span').textContent = event.name || item?.name || '';
    rarePickupBox.hidden = false;
    restart(rarePickupBox, 'show');
    clearTimeout(rarePickupTimer);
    rarePickupTimer = setTimeout(() => { rarePickupBox.hidden = true; rarePickupBox.classList.remove('show'); }, rarity === 'legendary' ? 4800 : 3200);
  }
  // The hero's face in the HUD, painted again when a drawn race body arrives after the first picture.
  let portraitOf = null; addEventListener('models-change', () => { if (portraitOf) setTimeout(() => paintPortrait(portraitOf)); });
  function paintPortrait(sprite) {
    portraitOf = sprite;
    const p = $('hud-portrait'), draw = () => { p.style.backgroundImage = `url(${sprite.portrait()})`; }, arriving = sprite.arriving;
    draw();
    // A 3D head can still be on its way: painted over the drawn one as soon as it is in.
    for (const ms of [250, 700, 1500, 3000, 6000, 12000, 25000]) setTimeout(() => { if (window.Figures3D?.on && !sprite.modelled && portraitOf === sprite) draw(); }, ms);
    arriving?.then(() => { if (sprite.arriving === arriving) draw(); });
  }
  function enterGame() {
    primeMiningSound();
    if (save.sound && save.combatSounds === 'recorded') { const c = audio(); if (c) window.RecordedCombat?.prime(c); }
    const c = save.char || cfg, p = $('hud-portrait');
    if (modular(c)) {
      p.style.backgroundImage = ''; p.style.backgroundSize = 'cover'; p.style.backgroundPosition = 'center';
      ensureMage(c.class, c.gender).then(sprite => { if (scene === 'game' && save.char && viewKey(save.char) === viewKey(c)) { sprite.set(save.char); paintPortrait(sprite); } }).catch(() => showToast(t(c.class + 'Error')));
    } else if (view.ok && view.loaded) {
      view.set(c); p.style.backgroundImage = `url(${view.snapshot()})`; p.style.backgroundSize = '200% auto'; p.style.backgroundPosition = '57% 26%';
    } else { p.style.backgroundImage = 'url(assets/warrior.webp)'; p.style.backgroundSize = '250% auto'; p.style.backgroundPosition = '57% 8%'; }
    $('hud-name').textContent = c.name; $('pause').hidden = true; $('equipment').hidden = true; $('dead-msg').hidden = true;
    setCharacterTab('stats');
    Field.start({ canvas: $('fieldcv'), mini: $('minimap'), char: c, opts: OPT, onHud, onEvent: onField,
      onCharacter: look => {
        save.char = { ...look }; persist(); $('hud-name').textContent = look.name;
        const sprite = currentSprite(look);
        if (sprite) { sprite.set(look); paintPortrait(sprite); }
        if (!$('equipment').hidden) renderEquipment();
      },
      slimeSprites: { png: 'assets/slimes_%k.png', json: 'assets/slimes.txt' } });
    window.Settings?.refresh();
    const at = $('area-title'); at.classList.remove('show'); void at.offsetWidth; at.classList.add('show');
  }
  function leaveGame() { window.Settings?.close(false); if (window.Field) Field.stop(); }
  const CHARACTER_TABS = ['stats', 'sets', 'achievements', 'professions', 'mounts', 'rebirth'];
  const professionPanel = $('character-professions'), professionList = $('profession-skills');
  const professionRows = Array.from(professionList?.children || [], row => ({
    id: row.dataset.profession, value: row.querySelector('b'), bar: row.querySelector('progress'),
  }));
  function renderProfessions(skills) {
    if ($('equipment').hidden || !professionPanel || professionPanel.hidden) return;
    const available = professionRows.every(({id}) => Number.isInteger(skills?.[id]?.skill) && skills[id].maxSkill > 0);
    if (professionList.hidden === available) {
      professionList.hidden = !available;
      $('profession-skills-unavailable').hidden = available;
    }
    if (!available) return;
    for (const {id, value, bar} of professionRows) {
      const {skill, maxSkill} = skills[id];
      if (bar.max !== maxSkill) bar.max = maxSkill;
      if (bar.value !== skill) bar.value = skill;
      const text = skill + ' / ' + maxSkill;
      if (value.textContent !== text) value.textContent = text;
    }
  }
  let equipmentFocus = null, equipmentArtPending = null, characterTab = 'stats';
  function setCharacterTab(tab = 'stats') {
    characterTab = CHARACTER_TABS.includes(tab) ? tab : 'stats';
    const win = document.querySelector('#equipment .character-window');
    if (win) win.dataset.tab = characterTab;
    for (const button of document.querySelectorAll('#equipment .character-tab')) {
      const active = button.dataset.tab === characterTab;
      button.setAttribute('aria-selected', String(active));
      button.tabIndex = active ? 0 : -1;
      const panel = $(button.getAttribute('aria-controls'));
      if (panel) panel.hidden = !active;
    }
    if (characterTab !== 'stats') window.Attributes?.close?.();
    if (!$('equipment').hidden) {
      if (characterTab === 'achievements') window.Achievements?.onShow?.();
      else renderEquipment();
      if (characterTab === 'professions') renderProfessions(Field.hero?.professions);
      window.Settings?.applyScale?.();
    }
  }
  function setPause(on) { window.Enchanting?.close(); window.Fishing?.close(false); window.Attributes?.close?.(); window.Settings?.close(false); window.Skillbar?.close(false); window.Quests?.close(false); City.close(false); Inventory.hideTooltip(); hideBuffTooltip(); const wasEquipment = !$('equipment').hidden; $('equipment').hidden = true; $('pause').hidden = !on; Field.setPaused(on); if (on) $('p-resume').focus({ preventScroll: true }); else if (wasEquipment && equipmentFocus?.isConnected && !equipmentFocus.closest('[hidden]')) equipmentFocus.focus({ preventScroll: true }); }
  function renderEquipment() {
    const c = save.char, mage = c && currentSprite(c); if (!c || !mage) return;
    mage.set(c);
    const artKey=JSON.stringify(c),missing=mage.artLater?[]:Object.entries(mage.equipment).filter(([slot,art])=>art&&art!=='none'&&!mage.source.parts[slot+'_'+art]).map(([slot,art])=>slot+'_'+art);
    if(missing.length&&equipmentArtPending!==artKey){
      equipmentArtPending=artKey;
      Promise.all(missing.map(part=>mage.source.ensure(part))).then(()=>{
        if(equipmentArtPending===artKey)equipmentArtPending=null;
        if(!$('equipment').hidden&&JSON.stringify(save.char)===artKey&&missing.every(part=>mage.source.parts[part]))renderEquipment();
      }).catch(()=>{if(equipmentArtPending===artKey)equipmentArtPending=null;});
    }
    const canvas = $('equipmentcv'); canvas.width = 320; canvas.height = 420;
    const g = canvas.getContext('2d'); g.translate(160, 365); mage.draw(g, { fx: 1, fy: 1, walk: 0 }, 0, 2.8);
    const stats = Field.equipmentStats;
    $('character-subtitle').textContent = `${c.name} · Level ${Field.hero.level} ${c.class[0].toUpperCase() + c.class.slice(1)}`;
    renderRacialPassive($('character-racial-passive'), c.race);
    $('equipment-stats').textContent = `${t('attack')}: ${Number(stats.attack.toFixed(1))} · ${t('defense')}: ${Number(stats.defense.toFixed(1))}`;
    window.Attributes?.render();
    window.Mounts?.render();
    window.Rebirth?.render();
    paintPortrait(mage);
    Inventory.render(document.getElementById('inventory-list'));
    Inventory.renderEquipped(document.getElementById('equipped-slots'));
    Inventory.renderSets();
  }
  function openEquipment(view = 'both', tab) {
    window.Skillbar?.close(false);
    window.Quests?.close(false);
    City.close(false);
    if (scene !== 'game' || !Online.connected || Field.hero.dead || !modular(save.char)) return;
    const wasHidden = $('equipment').hidden;
    if (wasHidden) equipmentFocus = document.activeElement;
    const workspace = document.querySelector('.equipment-workspace');
    workspace.dataset.view = view; workspace.setAttribute('aria-labelledby', view === 'bags' ? 'bag-title' : 'equipment-title');
    $('pause').hidden = true; $('equipment').hidden = false; Field.setPaused(true);
    setCharacterTab(tab || (wasHidden ? 'stats' : characterTab));
    $('equipmentcv').setAttribute('aria-label', 'Equipped ' + save.char.class);
    Inventory.renderEquipped($('equipped-slots'));
    ensureMage(save.char.class, save.char.gender).then(renderEquipment).catch(() => showToast(t(save.char.class + 'Error')));
    if (view === 'bags') $('bag-sort').focus({ preventScroll: true });
    else if (characterTab === 'stats') $('field-' + save.char.class + 'Armor')?.focus({ preventScroll: true });
    else $('character-tab-' + characterTab)?.focus({ preventScroll: true });
  }
  window.CharacterPane = { open: tab => openEquipment('both', tab), close: () => { if (!$('equipment').hidden) setPause(false); }, setTab: setCharacterTab, updateProfessions: renderProfessions, get tab() { return characterTab; } };
  addEventListener('keydown', e => {
    if (scene !== 'game' || e.defaultPrevented || e.repeat) return;
    const isEsc = e.key === 'Escape' || Keys.is(e, 'menu'), isChar = Keys.is(e, 'character'), isBags = Keys.is(e, 'bags'), gearKey = isChar || isBags;
    const closesEquipment = !$('equipment').hidden && gearKey && e.target?.tagName === 'SELECT';
    if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '') && !isEsc && !closesEquipment) return;
    if (window.Skillbar?.open || window.Settings?.active) return;
    if (window.Quests?.open) {
      if (gearKey || Keys.is(e, 'skills')) { e.preventDefault(); Quests.close(false); if (gearKey) openEquipment(); else Skillbar.show(); }
      else if (isEsc || Keys.is(e, 'quests')) { e.preventDefault(); Quests.close(); }
      return;
    }
    if (Keys.is(e, 'quests')) { e.preventDefault(); window.Quests?.show(); return; }
    if (City.open && isEsc) { e.preventDefault(); City.close(); return; }
    if (isEsc) { e.preventDefault(); if (!$('equipment').hidden) setPause(false); else setPause($('pause').hidden); }
    if (gearKey) {
      e.preventDefault();
      const view = 'both';
      if ($('equipment').hidden) openEquipment(view);
      else if (document.querySelector('.equipment-workspace').dataset.view !== view) openEquipment(view);
      else setPause(false);
    }
  });
  $('city-travel').addEventListener('click', () => Field.visitCity());
  $('ghost-resurrect')?.addEventListener('click', () => Online.send({ type: 'resurrect' }));
  $('mount-toggle').addEventListener('click', () => Field.toggleMount());
  $('p-characters').addEventListener('click', async () => {
    const list = $('character-list'); list.hidden = !list.hidden;
    if (list.hidden) return;
    await Online.refreshCharacters();
    list.replaceChildren(...Online.characters.map(slot => {
      const button = document.createElement('button'); button.type = 'button'; button.className = 'btn ghost';
      button.textContent = `${slot.look.name} · ${slot.look.class}`;
      button.addEventListener('click', () => { if (slot.key === Online.currentKey) { setPause(false); list.hidden = true; return; } const look = Online.select(slot.key); leaveGame(); save.char = look; persist(); enterGame(); list.hidden = true; });
      return button;
    }));
    if (!list.children.length) list.textContent = 'Your character will appear here after connecting.';
  });
  Keys.register('menu', () => { if (scene !== 'game') return false; setPause($('pause').hidden); return true; });
  Keys.register('bags', () => { if (scene !== 'game') return false; openEquipment(); return true; });
  $('inventory-open').addEventListener('click', () => openEquipment());
  $('bag-expand').addEventListener('click', () => { setPause(false); Field.visitNpc('merchant'); });
  $('bags-close').addEventListener('click', () => setPause(false));
  $('bag-character').addEventListener('click', () => openEquipment(document.querySelector('.equipment-workspace').dataset.view === 'bags' ? 'both' : 'bags'));
  addEventListener('inventory-change', () => { if (!$('equipment').hidden) renderEquipment(); });
  addEventListener('character-stats-change', () => { if (!$('equipment').hidden) renderEquipment(); });
  for (const button of document.querySelectorAll('#equipment .character-tab')) button.addEventListener('click', () => setCharacterTab(button.dataset.tab));
  $('equipment').addEventListener('keydown', event => {
    if (['ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(event.key) && event.target.matches?.('.character-tab[role="tab"]')) {
      event.preventDefault();
      const i = CHARACTER_TABS.indexOf(event.target.dataset.tab);
      const next = event.key === 'Home' ? CHARACTER_TABS[0] : event.key === 'End' ? CHARACTER_TABS.at(-1)
        : CHARACTER_TABS[(i + (event.key === 'ArrowRight' ? 1 : CHARACTER_TABS.length - 1)) % CHARACTER_TABS.length];
      setCharacterTab(next);
      $('character-tab-' + next)?.focus({ preventScroll: true });
      return;
    }
    if (event.key !== 'Tab') return;
    const nodes = [...$('equipment').querySelectorAll('button:not(:disabled), select:not(:disabled), input:not(:disabled), [tabindex="0"]')];
    const visible = nodes.filter(n => n.getClientRects().length > 0), first = visible[0], last = visible.at(-1);
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
  });
  $('equipment-close').addEventListener('click', () => setPause(false));
  $('p-resume').addEventListener('click', () => setPause(false));
  $('p-title').addEventListener('click', () => show('splash'));
  $('p-new').addEventListener('click', () => {
    if (Online.mode === 'account' && Online.account && Online.characters.length >= Online.account.max) { showToast(`Your account already has ${Online.account.max} characters. Delete one first.`); return; }
    load(save.char || cfg); save.draft = { ...cfg }; persist(); show('create'); });

  // ---------- awaken the horn ----------
  let starting = false;
  function awaken() {
    if (starting || scene !== 'splash') return;
    starting = true;
    horn();
    const f = $('flash');
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
    if (!reduced) { stage.classList.add('shake'); setTimeout(() => stage.classList.remove('shake'), 520); }
    burst = 1;
    setTimeout(() => { show('login'); starting = false; }, reduced ? 100 : 900);
  }
  $('start').addEventListener('click', awaken);

  // ---------- sign-in (account.js): guest, game account or gunning.se SSO ----------
  // save.char always belongs to the current mode. A guest's look is set aside while an account plays, and comes back after.
  function setMode(mode) {
    if (mode === 'account' && save.mode !== 'account') { save.guestChar = save.char; save.char = null; save.mode = 'account'; persist(); }
    else if (mode === 'guest' && save.mode === 'account') { save.char = save.guestChar || null; delete save.guestChar; save.mode = 'guest'; persist(); }
    if (mode === 'account') Online.useAccount(); else Online.useGuest();
  }
  Account.init({
    show,
    guest() { setMode('guest'); show(Online.characters.length ? 'chars' : 'create'); },
    account() { setMode('account'); },
    play(look) { save.char = { ...look }; save.draft = null; persist(); show('game'); },
    create() { load(save.char || cfg); save.draft = { ...cfg }; persist(); Online.newCharacter(); show('create'); },
    // The game master's own character: the server builds it (golden Warrior), so only the reserved name is sent.
    createGm() { const draft = { ...cfg }; load({ name: '[GM]Sork', class: 'warrior', gender: 'male' }); Online.newCharacter(); save.char = { ...cfg }; cfg = draft; save.draft = null; persist(); show('game'); },
  });

  // ---------- effects: snow, embers, twinkling stars ----------
  const cv = $('fx'), ctx = cv.getContext('2d');
  let W = 0, H = 0, dpr = 1, burst = 0;
  const snow = [], embers = [], stars = [];
  const FIRE = { x: .5, y: .8 };
  const motes = [];

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
  }
  const rnd = (a, b) => a + Math.random() * (b - a);
  function initFx() {
    snow.length = embers.length = stars.length = 0;
    for (let i = 0; i < 140; i++) snow.push({ x: Math.random(), y: Math.random(), r: rnd(.0008, .0028), v: rnd(.03, .09), sway: rnd(0, 6.28), sp: rnd(.4, 1.2) });
    for (let i = 0; i < 36; i++) embers.push(newEmber(true));
    for (let i = 0; i < 40; i++) motes.push(newMote(true));
    for (let i = 0; i < 26; i++) stars.push({ x: rnd(.02, .98), y: rnd(.02, .32), ph: rnd(0, 6.28), sp: rnd(.6, 1.8), s: rnd(.004, .010) });
  }
  function newEmber(scatter) {
    return { x: FIRE.x + rnd(-.02, .02), y: scatter ? rnd(.5, .78) : FIRE.y + rnd(-.03, .01), vx: rnd(-.015, .015), vy: -rnd(.05, .14), life: rnd(1.2, 3), age: scatter ? rnd(0, 1) : 0, r: rnd(.0009, .0024) };
  }
  function newMote(scatter) {
    const x = rnd(.25, .62);
    return { x, y: scatter ? rnd(.2, .62) : rnd(.5, .62), vx: rnd(-.006, .006), vy: -rnd(.012, .04), life: rnd(4, 9), age: scatter ? rnd(0, 4) : 0, r: rnd(.0009, .0024) };
  }
  function sparkle(x, y, s, a) {
    ctx.globalAlpha = a; ctx.fillStyle = '#e8fbff';
    ctx.beginPath();
    ctx.moveTo(x, y - s); ctx.quadraticCurveTo(x, y, x + s, y); ctx.quadraticCurveTo(x, y, x, y + s);
    ctx.quadraticCurveTo(x, y, x - s, y); ctx.quadraticCurveTo(x, y, x, y - s); ctx.fill();
  }

  const sparksList = [];
  let slashT = 0;
  function emitSpark(x, y, col, power = 1) {
    const a = -Math.PI / 2 + rnd(-1.2, 1.2), sp = rnd(60, 220) * power;
    sparksList.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: rnd(.5, 1.2), age: 0, r: rnd(1.2, 3), col, g: power < .6 ? -30 : 260 });
  }
  function burstSparks(n, where = 'blade', col = '#ffc857', power = 1) {
    if (!view.ok || !view.loaded || reduced) return;
    const cr = cv.getBoundingClientRect(), [x, y] = view.anchor(where);
    for (let i = 0; i < n; i++) emitSpark(x - cr.left + rnd(-25, 25), y - cr.top + rnd(-25, 25), col, power);
  }
  let sparkAcc = 0;
  function drawCreate(dt, now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#fff';
    for (const p of snow) {
      p.y += p.v * dt; p.sway += p.sp * dt; p.x += Math.sin(p.sway) * .012 * dt;
      if (p.y > 1.02) { p.y = -.02; p.x = Math.random(); }
      ctx.globalAlpha = .5 + p.r * 120;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r * W, 0, 6.283); ctx.fill();
    }
    sparkAcc += dt * 7;                                           // the runes throw off a few cyan sparks
    if (sparkAcc >= 1) { const n = Math.floor(sparkAcc); sparkAcc -= n; burstSparks(n, 'blade', '#9af0ff', .5); }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparksList.length - 1; i >= 0; i--) {
      const s = sparksList[i];
      s.age += dt; if (s.age > s.life) { sparksList.splice(i, 1); continue; }
      s.vy += s.g * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      ctx.globalAlpha = 1 - s.age / s.life; ctx.fillStyle = s.col;
      ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 6.283); ctx.fill();
    }
    // slash arc: the blade's sweep, drawn as a fading glowing crescent
    const age = now / 1000 - slashT;
    if (slashT && age >= 0 && age < .42 && view.ok && view.loaded) {
      const cr = cv.getBoundingClientRect(), g = view.slashGeometry();
      const k = Math.min(1, age / .16), end = g.a0 + .2 - 1.35 * (k * (2 - k)), fade = 1 - age / .42;
      ctx.lineCap = 'round';
      for (const [w, col, al] of [[26, '#59d9ff', .35], [14, '#bff6ff', .7], [5, '#ffffff', 1]]) {
        ctx.globalAlpha = al * fade; ctx.strokeStyle = col; ctx.lineWidth = w * fade + 2;
        ctx.beginPath(); ctx.arc(g.cx - cr.left, g.cy - cr.top, g.r * 1.05, g.a0 + .2, end, true); ctx.stroke();
      }
    }
    ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
  }

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, .05); last = now;
    if (scene === 'create') { drawCreate(dt, now); return; }
    if (scene !== 'splash') return;               // nothing to paint on other scenes
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const t0 = now / 1000;

    for (const s of stars) {
      const a = .5 + .5 * Math.sin(t0 * s.sp + s.ph);
      if (a > .15) sparkle(s.x * W, s.y * H, s.s * W * (.5 + a * .6), a * .85);
    }
    ctx.fillStyle = '#fff';
    for (const p of snow) {
      p.y += p.v * dt * (burst ? 2.5 : 1); p.sway += p.sp * dt;
      p.x += Math.sin(p.sway) * .012 * dt;
      if (p.y > 1.02) { p.y = -.02; p.x = Math.random(); }
      ctx.globalAlpha = .55 + p.r * 120;
      ctx.beginPath(); ctx.arc(p.x * W, p.y * H, p.r * W, 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      m.age += dt; m.x += (m.vx + Math.sin(t0 * .8 + i) * .004) * dt; m.y += m.vy * dt;
      if (m.age > m.life) { motes[i] = newMote(false); continue; }
      const k = Math.sin(Math.PI * m.age / m.life);
      ctx.globalAlpha = k * .8; ctx.fillStyle = '#9af0ff';
      ctx.beginPath(); ctx.arc(m.x * W, m.y * H, m.r * W * (1 + k * .6), 0, 6.283); ctx.fill();
    }
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      e.age += dt; e.x += (e.vx + Math.sin(t0 * 3 + i) * .01) * dt; e.y += e.vy * dt * (burst ? 2.5 : 1);
      if (e.age > e.life) { embers[i] = newEmber(false); continue; }
      const k = 1 - e.age / e.life;
      ctx.globalAlpha = k * .95; ctx.fillStyle = k > .55 ? '#ffd27a' : '#ff7a2a';
      ctx.beginPath(); ctx.arc(e.x * W, e.y * H, e.r * W * (.5 + k), 0, 6.283); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    if (burst) burst = Math.max(0, burst - dt);
  }

  // ---------- boot ----------
  applyI18n();
  buildControls(); updateClass();
  if (!reduced) {
    resize(); initFx();
    new ResizeObserver(resize).observe(cv);
    requestAnimationFrame(frame);
  } else {
    // reduced motion: keep it still, no canvas loop
    cv.remove();
  }
  // Preferences shared with settings.js (volumes and the HUD layout); it never touches localStorage itself.
  window.Prefs = {
    get lang() { return save.lang; },
    get master() { return save.masterVol; },
    get music() { return save.musicVol; }, get sfx() { return save.sfxVol; }, get sound() { return save.sound; },
    get floatingText() { return Object.fromEntries(FLOATING_TEXT.map(key => [key, save.floatingText?.[key] !== false])); },
    get combatSounds() { return save.combatSounds; },
    get touchSkills() { return save.touchSkills && typeof save.touchSkills === 'object' ? save.touchSkills : {}; },
    get questArrow() { return save.questArrow === true; },
    get trackOre() { return save.trackOre !== false; },
    get trackFlowers() { return save.trackFlowers !== false; },
    get lowGraphics() { return save.lowGraphics === true; },
    get showFps() { return save.showFps === true; },
    get dpsMeter() { return save.dpsMeter !== false; },
    get touchGraphicsSuggested() { return save.touchGraphicsSuggested === true; },
    get night() { return save.night; },
    get weather() { return save.weather; },
    get weatherAudio() { return save.weatherAudio; },
    get layout() { return !save.uiSet && !has(save.ui) ? DEFAULT_UI : save.ui && typeof save.ui === 'object' ? save.ui : {}; },
    // Keep explicit choices; untouched devices start at 60% on touch and 80% on a mouse.
    get uiScale() { return save.uiScaleSet && Number.isFinite(+save.uiScale) ? Math.max(.6, Math.min(1.5, +save.uiScale)) : matchMedia('(pointer: coarse)').matches ? .6 : .8; },
    // Key bindings the player changed ({action: [code, code]}); keymap.js merges them over the shipped keys.
    get minimapZoom() { return [1, 2, 3, 4].includes(+save.minimapZoom) ? +save.minimapZoom : 2; },
    get keys() { return save.keys && typeof save.keys === 'object' ? save.keys : {}; },
    get winScale() { return save.winScale && typeof save.winScale === 'object' ? save.winScale : {}; },
    get panelSize() { return !save.panelSizeSet && !has(save.panelSize) ? DEFAULT_PANEL_SIZE : save.panelSize && typeof save.panelSize === 'object' ? save.panelSize : {}; },
    set(patch) {
      if ('floatingText' in patch) save.floatingText = Object.fromEntries(FLOATING_TEXT.map(key => [key, typeof patch.floatingText?.[key] === 'boolean' ? patch.floatingText[key] : save.floatingText?.[key] !== false]));
      if ('lang' in patch && ['en', 'sv', 'ko'].includes(patch.lang) && patch.lang !== save.lang) {
        save.lang = patch.lang; persist(); location.reload(); return;
      }
      if ('masterVol' in patch) {
        save.masterVol = vol(patch.masterVol);
        if (masterGain) masterGain.gain.value = taper(save.masterVol);
      }
      if ('musicVol' in patch) save.musicVol = vol(patch.musicVol);
      if ('sfxVol' in patch) save.sfxVol = vol(patch.sfxVol);
      if ('sound' in patch) save.sound = !!patch.sound;
      if ('combatSounds' in patch && ['recorded', 'synthesized'].includes(patch.combatSounds)) { save.combatSounds = patch.combatSounds; window.RecordedCombat?.stop(); }
      if (!save.sound) { window.RecordedCombat?.stop(); stopNarration(); }
      if (patch.sound && scene === 'game') primeMiningSound();
      if (save.sound && save.combatSounds === 'recorded') { const c = audio(); if (c) window.RecordedCombat?.prime(c); }
      if ('touchSkills' in patch) save.touchSkills = patch.touchSkills && typeof patch.touchSkills === 'object' ? patch.touchSkills : {};
      if ('questArrow' in patch) save.questArrow = !!patch.questArrow;
      if ('trackOre' in patch) save.trackOre = !!patch.trackOre;
      if ('trackFlowers' in patch) save.trackFlowers = !!patch.trackFlowers;
      if ('lowGraphics' in patch) save.lowGraphics = !!patch.lowGraphics;
      if ('showFps' in patch) save.showFps = !!patch.showFps;
      if ('dpsMeter' in patch) save.dpsMeter = !!patch.dpsMeter;
      if ('touchGraphicsSuggested' in patch) save.touchGraphicsSuggested = !!patch.touchGraphicsSuggested;
      if ('night' in patch) save.night = vol(patch.night);
      if ('weather' in patch) save.weather = vol(patch.weather);
      if ('weatherAudio' in patch) save.weatherAudio = vol(patch.weatherAudio);
      if ('ui' in patch) { save.ui = patch.ui || {}; save.uiSet = !!patch.ui; } // null = back to the shipped arrangement
      if ('uiScale' in patch && Number.isFinite(+patch.uiScale)) { save.uiScale = Math.max(.6, Math.min(1.5, +patch.uiScale)); save.uiScaleSet = true; }
      if ('winScale' in patch) save.winScale = patch.winScale;
      if ('minimapZoom' in patch && [1, 2, 3, 4].includes(+patch.minimapZoom)) save.minimapZoom = +patch.minimapZoom;
      if ('keys' in patch) save.keys = patch.keys && typeof patch.keys === 'object' ? patch.keys : {};
      if ('panelSize' in patch) { save.panelSize = patch.panelSize || {}; save.panelSizeSet = !!patch.panelSize; }
      persist(); applyMusicLevel(.4);
      if (sfxGain) sfxGain.gain.value = save.sound ? taper(save.sfxVol) : 0;
      dispatchEvent(new Event('prefs-change'));
    },
    preview() { SFX.hit(); },
  };
  ensureMusic();
  show('splash');
})();
