'use strict';
// The same client works in Windows and Linux browsers. The Rust server hosts it.
(() => {
  const endpoint = new URL('ws', location.href);
  endpoint.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const storageKey = 'valhallasc.characters.v1:' + endpoint.href;
  let saved = { current: null, characters: [] };
  try { const raw = JSON.parse(localStorage.getItem(storageKey) || 'null'); if (raw && Array.isArray(raw.characters)) saved = raw; } catch (_) {}
  const persist = () => { try { localStorage.setItem(storageKey, JSON.stringify(saved)); } catch (_) { status('Character key could not be saved. Keep this window open.', false); } };
  // A logged-in account (game login or gunning.se SSO) keeps its characters on the server; only the session key and the
  // per-character UI layouts live here. Guests are the original flow above: a server-issued key per character.
  const accountKey = 'valhallasc.account.v1:' + endpoint.href;
  let acct = { session: null, name: null, kind: null, current: null, slots: {} };
  try { const raw = JSON.parse(localStorage.getItem(accountKey) || 'null'); if (raw && typeof raw === 'object') acct = { ...acct, ...raw, slots: raw.slots || {} }; } catch (_) {}
  const persistAccount = () => { try { localStorage.setItem(accountKey, JSON.stringify(acct)); } catch (_) {} };
  let mode = 'guest', accountList = [], accountMax = 5, accountGm = false, characterGm = false;
  // Where the current character's local layouts live: its guest slot, or its entry under the account.
  const layoutSlot = () => mode === 'account' ? (acct.current ? (acct.slots[acct.current] ||= {}) : null) : saved.characters.find(c => c.token === saved.current);
  const persistSlot = () => mode === 'account' ? persistAccount() : persist();
  let socket = null, generation = 0, active = false, callbacks = {}, look = null, retryTimer = 0, heartbeat = 0, failures = 0;
  let renamePending=false;
  let connected = false, id = null, initialEmptySlots = [], busySince = null;
  const $ = name => document.getElementById(name);
  function serviceError(packet) {
    if ((packet.ok === false || packet.type === 'dialogue') && /bag.*(?:full|space|room)|inventory.*(?:full|space)/i.test(packet.notice || '')) {
      window.Field?.error(packet.notice);
    }
  }
  function status(text, ready) {
    $('network-status').textContent = text;
    $('network-status').dataset.state = ready ? 'online' : 'offline';
  }
  // `/played`: the server sends whole seconds online; days, hours and minutes are shown in the player's language (English fallback).
  // PLAYED-BEGIN (tests/played-text.cjs runs this block)
  const PLAYED = {
    en: { head: 'Time played: ', units: [['day', 'days'], ['hour', 'hours'], ['minute', 'minutes']] },
    sv: { head: 'Speltid: ', units: [['dag', 'dagar'], ['timme', 'timmar'], ['minut', 'minuter']] },
  };
  function playedText(seconds) {
    const total = Math.max(0, Math.floor((Number(seconds) || 0) / 60)), L = PLAYED[window.Locale?.language] || PLAYED.en;
    const parts = [Math.floor(total / 1440), Math.floor(total / 60) % 24, total % 60];
    return L.head + parts.map((n, i) => n + ' ' + L.units[i][n === 1 ? 0 : 1]).join(', ');
  }
  // PLAYED-END
  function log(text, name, channel, kind, includeSystem = true) {
    if (!name) text = window.Locale?.translate(text) || text;
    const line = document.createElement('p');
    if (channel) line.className = 'chat-' + channel;
    if (name) { const label = document.createElement('b'); label.textContent = name + ': '; if (name.startsWith('[GM]')) label.className = 'gm'; line.append(label); }
    line.append(document.createTextNode(text)); $('chat-log').append(line);
    while ($('chat-log').children.length > 80) $('chat-log').firstElementChild.remove();
    $('chat-log').scrollTop = $('chat-log').scrollHeight;
    if (!includeSystem) return;
    if (!name || channel === 'npc') window.SystemLog?.notice?.(text, kind, channel === 'refused', name);
    else window.SystemLog?.chat?.(text, name, channel);
  }
  // The loading screen shows one of five paintings picked at random; it keeps its picture while it stays open (retries do not swap it).
  const LOADING_ART = 5;
  // A tip for the bottom of the screen, changing every few seconds while it stays open.
  let loadToken = 0, tipTimer = 0;
  function showTip() { const tip = $('loading-tip'); if (tip && window.LoadingTips) tip.textContent = window.LoadingTips.next(); }
  // `panel`: show the connection panel (message and buttons) over the picture. A normal first connection shows only the title and a tip.
  function overlay(text, fatal = false, panel = true) {
    const screen = $('connection-overlay'); loadToken++;
    if (screen.hidden || !screen.dataset?.art) {
      // Only paintings that are already decoded are picked, so the screen appears at once; all five are fetched when the page starts.
      const pool = window.LoadGate?.art.ready.length ? window.LoadGate.art.ready : Array.from({ length: LOADING_ART }, (_, i) => i + 1);
      const n = [...pool].sort((a, b) => a - b)[Math.floor(Math.random() * pool.length)];
      if (screen.dataset) screen.dataset.art = String(n); screen.style?.setProperty?.('--loading-art', `url("${new URL(`assets/loading_${n}.webp`, document.baseURI || location.href).href}")`);
      showTip();
    }
    if (!tipTimer) tipTimer = setInterval(() => { if (screen.hidden) { clearInterval(tipTimer); tipTimer = 0; } else showTip(); }, 7000);
    screen.classList?.toggle('show-panel', !!panel);
    screen.hidden = false; $('connection-text').textContent = text;
    $('connection-retry').hidden = fatal;
  }
  // Welcome received: keep the loading screen until every image and file the world asked for has arrived, then drop it.
  function finishLoading() {
    const screen = $('connection-overlay'), mine = ++loadToken;
    screen.classList?.remove('show-panel');
    const close = () => { if (mine === loadToken && connected) screen.hidden = true; };
    if (!window.LoadGate) { close(); return; }
    window.LoadGate.whenIdle().then(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))).then(close);
  }
  function send(message) {
    if (!connected || socket?.readyState !== WebSocket.OPEN) return false;
    socket.send(JSON.stringify(message)); return true;
  }
  // While rendering is busy, only the newest complete snapshot needs applying.
  // Flush before other packet kinds so transaction/event order is preserved.
  let pendingSnapshot = null, snapshotFrame = 0;
  function clearSnapshot() {
    if (snapshotFrame) cancelAnimationFrame(snapshotFrame);
    snapshotFrame = 0; pendingSnapshot = null;
  }
  function flushSnapshot() {
    const packet = pendingSnapshot; clearSnapshot();
    if (packet) applySnapshot(packet);
  }
  let cooling = 0;
  function applySnapshot(packet) {
    if (!connected) return;
    const character = packet.players.find(p => p.id === id);
    const initialSlot = layoutSlot();
    if (character?.equipment && initialSlot?.initialEmptySlots?.every(slot => {
      if (slot === 'chest' || slot === 'hands') return character.look?.[character.look.class + (slot === 'chest' ? 'Armor' : 'Weapon')] === 'none';
      return !character.equipment[slot] || character.equipment[slot] === 'none';
    })) {
      delete initialSlot.initialEmptySlots; persistSlot();
    }
    const away = character?.zone > 0 ? WORLD_MAP.zones?.[character.zone - 1]?.name : null;
    status(`${away || window.Field?.areaName || 'Greenmeadow'} · ${packet.online} online`, true);
    const slot = mode === 'guest' ? saved.characters.find(c => c.token === saved.current) : null;
    if (character) { window.GM?.onSelf?.(character); window.Mail?.onUnread(character.mailUnread || 0, character.mailTotal); }
    if (character) window.Trade?.onSnapshot(character);
    if (character) window.Shop?.onSnapshot(character);
    if (character) window.SystemLog?.snapshot?.(character);
    if (character && slot && JSON.stringify(slot.look) !== JSON.stringify(character.look)) { slot.look = character.look; persist(); }
    callbacks.onSnapshot?.(packet); window.DpsMeter?.update(packet.damageMeter);
    // A cooldown that has just begun greys its button now: on a slow machine the next frame can be a while away.
    const h = window.Field?.hero, now = (h?.atkCd > 0 ? 1 : 0) + (h?.dashCd > 0 ? 2 : 0); if (now !== cooling) { cooling = now; window.Skillbar?.update?.(); }
    if (character) window.Tutorial?.onSnapshot(character);
  }
  function connect() {
    clearTimeout(retryTimer); clearInterval(heartbeat);
    if (!active) return;
    const currentGeneration = ++generation; clearSnapshot();
    const old = socket; socket = null; old?.close();
    connected = false;
    status('Connecting to Veyrheim…', false); overlay('Connecting to the world…', false, failures > 0);
    // Offer deflated snapshots only when the inflater loaded.
    const deflateOffer = () => (window.pako?.inflateRaw ? { compress: true } : {});
    const ws = new WebSocket(endpoint); socket = ws;
    let fatal = false, waitingForRelease = false, joinTimeout = 0;
    const current = () => active && currentGeneration === generation && socket === ws;
    ws.onopen = () => {
      if (!current()) { ws.close(); return; }
      ws.send(JSON.stringify(mode === 'account'
        ? { type: 'join', version: 1, session: acct.session, character: acct.current, look: acct.current && !renamePending ? null : look, ...deflateOffer() }
        : { type: 'join', version: 1, token: saved.current, look: saved.current && !renamePending ? null : look, ...deflateOffer() }));
      joinTimeout = setTimeout(() => { if (current() && !connected) ws.close(); }, 15000);
    };
    // Snapshots may arrive deflated (raw deflate in a binary frame; the server does it when the join asked for it).
    // Inflated synchronously (pako): the browser's stream API took seconds per backlog under load, and sync keeps order.
    ws.binaryType = 'arraybuffer';
    ws.onmessage = event => {
      if (typeof event.data === 'string') { onFrame(event); return; }
      let text; try { text = window.pako.inflateRaw(new Uint8Array(event.data), { to: 'string' }); } catch (_) { return; }
      onFrame({ data: text });
    };
    const onFrame = event => {
      if (!current()) return;
      let packet; try { packet = JSON.parse(event.data); } catch (_) { return; }
      if (packet.type !== 'snapshot') flushSnapshot();
      window.SystemLog?.packet?.(packet);
      switch (packet.type) {
        case 'welcome': {
          clearTimeout(joinTimeout); renamePending=false; $('name-change-form').hidden=true; connected = true; failures = 0; busySince = null; id = packet.id;
          const character = packet.snapshot.players.find(p => p.id === id);
          if (mode === 'account') { acct.current = packet.id; persistAccount(); }
          else if (packet.token) {
            saved.current = packet.token;
            saved.characters.push({ token: packet.token, look: character.look }); persist();
          }
          // Creation choices use the ordinary authoritative equip action. Keep
          // the intent until a snapshot confirms it, including across reconnects.
          const initialSlot = layoutSlot();
          if (initialEmptySlots.length && initialSlot) {
            initialSlot.initialEmptySlots = initialEmptySlots; initialEmptySlots = []; persistSlot();
          }
          if (initialSlot?.initialEmptySlots?.length) send({ type: 'equip', slots: Object.fromEntries(initialSlot.initialEmptySlots.map(slot => [slot, 'none'])) });
          characterGm = character?.gm === true; window.GM?.onSelf?.(character);
          window.Quests?.setXpCurve?.(packet.xpCurve);
          window.Fishing?.reset(); window.Blacksmithing?.reset(); window.Alchemy?.reset(); callbacks.onWelcome?.(packet);
          window.DpsMeter?.update(packet.snapshot.damageMeter);
          window.Social?.reset(); window.Trade?.reset(); window.Inspect?.reset(); window.Bank?.reset(); window.Mail?.reset(); window.BossSign?.reset(); window.Pvp?.reset(); window.PortraitMenu?.supported(!!character?.inspectSupported); window.Trade?.onSnapshot(character); send({ type: 'social', command: { op: 'refresh' } }); if (character?.pvpSupported) send({ type: 'pvp', command: { op: 'refresh' } });
          window.Mail?.onUnread(character?.mailUnread || 0, character?.mailTotal);
          if (character) window.SystemLog?.welcome?.(character);
          finishLoading(); $('chat-input').disabled = false;
          heartbeat = setInterval(() => send({ type: 'ping', nonce: Date.now() }), 5000);
          const L = (a, all) => Keys.label(a, all), T = window.Locale?.translate || (x => x), word = text => T(text).toLowerCase();
          log(`${T('Welcome to Veyrheim.')} ${L('character', false)}: ${word('Character')} · ${L('bags').replace(' / ', '/')}: ${word('Bags')} · ${L('skills', false)}: ${word('Skills')} · ${Keys.skillRange()}: ${word('Skillbar')} · ${L('quests', false)}: ${word('Quests')} · ${L('friends', false)}: ${word('Friends')} · ${L('party', false)}: ${word('Party')} · ${L('talk', false)}: ${word('Talk or read')} · ${L('chat', false)}: ${word('Chat')}. ${T('Type /p to talk to your party.')}`);
          if(character?.level>=99&&!character.quests?.some(q=>q.id==='raid_key'&&q.completions>0)) log('The Chained Forge now requires The Ember Key for every hero, including past raiders. Speak to Iarn Emberkeeper at the Emberwake camp.');
          break;
        }
        case 'snapshot': {
          if (!connected) break;
          pendingSnapshot = packet;
          if (!snapshotFrame) snapshotFrame = requestAnimationFrame(() => { if (current()) flushSnapshot(); });
          break;
        }
        case 'event': window.SystemLog?.event(packet, id); callbacks.onEvent?.(packet); break;
        case 'dialogue': serviceError(packet); window.City?.dialogue(packet); break;
        case 'chat': window.Field?.bubble(packet.id, packet.text, packet.channel === 'party'); log(packet.text, packet.channel === 'party' ? `[Party] ${packet.name}` : packet.name, packet.channel); break;
        case 'npc_say': {      // a townsperson speaks to this hero (the dock's skipper greets a new arrival)
          const npc = window.City?.npcs?.find(n => n.id === packet.npc), text = window.Locale?.translate(packet.text) || packet.text;
          window.Field?.bubble('npc:' + packet.npc, text); log(text, npc?.name || packet.npc, 'npc'); break;
        }
        case 'system': log(packet.text, null, null, packet.kind); break;
        case 'played': log(playedText(packet.seconds)); break;
        case 'cutscene': window.Cutscene?.play(packet.scenes, { skippable: packet.skippable === true }); break;
        case 'announce': log(packet.text, null, packet.kind === 'error' ? 'refused' : null, packet.kind); window.Announce?.show(packet.text, packet.kind); break;
        case 'notice': window.Achievements?.onNotice(packet); if (packet.ok === false) window.Field?.error(packet.text); log(packet.text, null, packet.ok === false ? 'refused' : 'notice', packet.kind); window.Social?.onNotice(packet); break;
        case 'debug': window.GM?.onReply(packet); break;
        case 'social': window.Social?.onState(packet); break;
        case 'enchanting': window.Enchanting?.onPacket(packet); break;
        case 'blacksmithing': window.Blacksmithing?.onPacket(packet); break;
        case 'alchemy': window.Alchemy?.onPacket(packet); break;
        case 'picking': window.Alchemy?.picking(packet); break;
        case 'mining': window.Blacksmithing?.mining(packet); break;
        case 'trade': serviceError(packet); window.Trade?.onPacket(packet); break;
        case 'inspect': window.Inspect?.onPacket(packet); break;
        case 'shop': serviceError(packet); window.Shop?.onPacket(packet); break;
        case 'mail': serviceError(packet); window.Mail?.onPacket(packet); break;
        case 'mail_unread': window.Mail?.onUnread(packet.count, packet.total); break;
        case 'bank': serviceError(packet); window.Bank?.onPacket(packet); break;
        case 'sign': window.BossSign?.onPacket(packet); break;
        case 'achievements': window.Achievements?.receive(packet); break;
        case 'rebirthPreview': window.Rebirth?.onPreview(packet); break;
        case 'pvp': window.Pvp?.onPacket(packet); break;
        case 'roll': window.Rolls?.onPacket(packet); break;
        case 'party': window.Social?.onParty(packet.party); break;
        case 'who': window.Social?.onWho(packet.players); break;
        case 'error':
          if (!packet.fatal) window.Field?.error(packet.text);
          // An interrupted socket can remain on the server until its heartbeat
          // expires. Wait for that slot without discarding the saved identity.
          if (packet.fatal && packet.code !== 'auth' && packet.text === 'This character is already online in another window.') {
            busySince ??= Date.now();
            if (Date.now() - busySince < 90000) { waitingForRelease = true; ws.close(); break; }
          }
          if(packet.code==='name'){$('name-change-form').hidden=false;$('connection-overlay').classList?.add('show-panel');$('new-character-name').focus();}
          log(packet.text); window.Transmog?.error(); window.Attributes?.error?.(); window.Rolls?.reopen(); window.Bank?.onError(packet.text); window.Rebirth?.onError(packet.text);
          if (packet.code === 'auth') { acct.session = null; accountList = []; persistAccount(); }
          if (packet.fatal) { fatal = true; connected = false; overlay(packet.text, packet.text !== 'This character is already online in another window.'); status('Unable to enter world', false); ws.close(); }
          break;
      }
    };
    ws.onerror = () => {};
    ws.onclose = () => {
      clearTimeout(joinTimeout);
      if (!current()) return;
      clearSnapshot(); clearInterval(heartbeat);
      connected = false; characterGm = false; window.GM?.onSelf?.(null); window.Attributes?.error?.(); window.Achievements?.reset(); window.Fishing?.reset(); window.Blacksmithing?.reset(); window.Alchemy?.reset(); window.Inventory?.hideTooltip(); window.Tutorial?.onSnapshot(null); window.Settings?.close(false); window.Skillbar?.close(false); window.Quests?.close(false); window.WorldMap?.close(false); window.Social?.reset(); window.Trade?.reset(); window.Inspect?.reset(); window.Bank?.reset(); window.Mail?.reset(); window.BossSign?.reset(); window.Pvp?.reset(); window.Rolls?.reset(); window.City?.close(); $('equipment').hidden = true; $('chat-input').disabled = true; callbacks.onDisconnect?.();
      if (fatal) return;
      status('Disconnected · reconnecting…', false);
      overlay(waitingForRelease ? 'Waiting for your previous connection to close…' : 'Connection lost. Reconnecting to your character…');
      retryTimer = setTimeout(connect, Math.min(5000, 500 * 2 ** Math.min(failures++, 4)));
    };
  }
  window.Online = {
    start(options) {
      this.stop(); callbacks = options; look = options.look; active = true; failures = 0;
      $('chat').hidden = false; connect();
    },
    stop() {
      window.DpsMeter?.reset(); window.Achievements?.reset(); window.Fishing?.reset(); window.Blacksmithing?.reset(); window.Alchemy?.reset();
      active = false; generation++; clearSnapshot(); connected = false; id = null; busySince = null; window.Social?.reset(); window.Trade?.reset(); window.Inspect?.reset(); window.Bank?.reset(); window.Mail?.reset(); window.BossSign?.reset(); window.Pvp?.reset(); window.Rolls?.reset();
      clearTimeout(retryTimer); clearInterval(heartbeat);
      socket?.close(); socket = null;
      $('chat').hidden = true; loadToken++; $('connection-overlay').hidden = true;
      $('network-status').textContent = 'Valhalla · Shared world';
    },
    newCharacter({ emptySlots = [] } = {}) { initialEmptySlots = [...emptySlots]; if (mode === 'account') { acct.current = null; persistAccount(); } else { saved.current = null; persist(); } },
    // Characters in the current mode as {key, look, level?}: a guest's key is its server key, an account's is the character id.
    select(key) {
      if (mode === 'account') {
        const entry = accountList.find(c => c.id === key); if (!entry) return null;
        acct.current = key; persistAccount(); return { ...entry.look };
      }
      const slot = saved.characters.find(c => c.token === key); if (!slot) return null;
      saved.current = key; persist(); return { ...slot.look };
    },
    get currentKey() { return mode === 'account' ? acct.current : saved.current; },
    // The same value under its original name: skillbar.js, inventory.js and the tests use it to notice a character change.
    get currentToken() { return mode === 'account' ? acct.current : saved.current; },
    get bagLayout() { return layoutSlot()?.bagLayout || null; },
    saveBagLayout(layout) { const slot = layoutSlot(); if (!slot) return; slot.bagLayout = [...layout]; persistSlot(); },
    get skillSlots() { return layoutSlot()?.skillSlots || null; },
    // The level the layout was last saved at: skills unlocked above it are placed into free slots.
    get skillLevel() { return layoutSlot()?.skillLevel; },
    saveSkillSlots(slots, level) {
      const slot = layoutSlot(); if (!slot) return;
      slot.skillSlots = [...slots]; if (level) slot.skillLevel = level; persistSlot();
    },
    get characters() {
      return mode === 'account' ? accountList.map(c => ({ key: c.id, look: { ...c.look }, level: c.level, gm: c.gm === true, bank: c.bank }))
        : saved.characters.map(c => ({ key: c.token, look: { ...c.look } }));
    },
    // ----- accounts -----
    get mode() { return mode; },
    useGuest() { mode = 'guest'; },
    useAccount() { mode = 'account'; },
    get account() { return acct.session ? { name: acct.name, kind: acct.kind, max: accountMax, gm: accountGm } : null; },
    // True while the character in the world is the administrator character; the server decides it, this only shows the console.
    get gm() { return characterGm; },
    log,
    logChat(text) { log(text, null, null, null, false); },
    async api(path, body) {
      try {
        const res = await fetch(new URL('api/' + path, location.href), {
          method: 'POST', credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json', ...(acct.session && path !== 'login' && path !== 'register' ? { Authorization: 'Bearer ' + acct.session } : {}) },
          body: JSON.stringify(body ?? {}),
        });
        const data = await res.json().catch(() => null);
        const result = data && typeof data === 'object' && !Array.isArray(data) ? data : { ok: false, error: 'The server sent an unexpected answer.' };
        if (res.status === 429) {
          result.ok = false; result.rateLimited = true;
          const header = res.headers.get('Retry-After');
          const headerSeconds = header && /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
          const bodySeconds = Number(result.retryAfter);
          const seconds = Number.isFinite(bodySeconds) && bodySeconds > 0 ? bodySeconds : headerSeconds;
          if (Number.isFinite(seconds) && seconds > 0) result.retryAfter = Math.ceil(seconds);
        }
        return result;
      } catch (_) { return { ok: false, error: 'Could not reach the server.' }; }
    },
    // Adopts a successful login/session answer: the session key (when issued), the name and the character list.
    adopt(data) {
      if (!data?.ok) return data;
      if (data.session) { if (data.session !== acct.session) acct.current = null; acct.session = data.session; }
      acct.name = data.account.name; acct.kind = data.account.kind; accountMax = data.max || 5; accountGm = data.gm === true;
      accountList = data.characters || []; persistAccount(); return data;
    },
    async login(username, password) { return this.adopt(await this.api('login', { username, password })); },
    async register(username, password) { return this.adopt(await this.api('register', { username, password })); },
    async sso() { return this.adopt(await this.api('sso')); },
    // Checks the stored session and refreshes the character list. A rejected session is forgotten.
    async resume() {
      if (!acct.session) return null;
      const data = await this.api('session');
      if (data.ok) return this.adopt(data);
      if (data.error && !/reach|unexpected/.test(data.error)) { acct.session = null; accountList = []; persistAccount(); }
      return data;
    },
    async refreshCharacters() { return mode === 'account' ? this.resume() : null; },
    async deleteCharacter(id) {
      const data = this.adopt(await this.api('character/delete', { id }));
      if (data?.ok && acct.current === id) { acct.current = null; delete acct.slots[id]; persistAccount(); }
      return data;
    },
    async logout() {
      if (acct.session) await this.api('logout');
      acct = { ...acct, session: null, name: null, kind: null, current: null }; accountList = []; persistAccount();
    },
    get connected() { return connected; },
    get id() { return id; }, send,
    focusChat() {
      if (!active || !connected) return false;
      $('stage').classList.add('touch-chat-open'); $('chat-input').focus({ preventScroll: true }); return true;
    },
  };
  $('chat-form').addEventListener('submit', event => {
    event.preventDefault(); const input = $('chat-input'), text = input.value.trim();
    if (text.startsWith('/') && (window.GM?.command(text) || window.Social?.command(text))) input.value = '';
    else if (text && send({ type: 'chat', text })) input.value = '';
    input.blur(); $('stage').classList.remove('touch-chat-open');
  });
  $('chat-input').addEventListener('focus', () => { if (window.Field?.stopMoving) window.Field.stopMoving(); else { window.Field?.clearInput(); send({ type: 'stop' }); } });
  $('chat-input').addEventListener('keydown', event => {
    event.stopPropagation(); if (event.key === 'Escape') { event.preventDefault(); event.currentTarget.blur(); $('stage').classList.remove('touch-chat-open'); }
  });
  addEventListener('keydown', event => {
    // A button left focused by a mouse click must not swallow Enter (it would re-press the button instead of opening the chat box).
    if (event.defaultPrevented || event.target?.closest('.pause:not([hidden]), #equipment:not([hidden])')) return;
    if (Keys.is(event, 'chat') && active && connected && !Keys.typing(event)) {
      event.preventDefault(); document.activeElement?.blur?.(); window.Online.focusChat();
    }
  });
  addEventListener('blur', () => { window.Field?.clearInput(); send({ type: 'stop' }); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { window.Field?.clearInput(); send({ type: 'stop' }); } });
  $('name-change-form').addEventListener('submit',event=>{
    event.preventDefault();const name=$('new-character-name').value.trim();if(!name)return;
    look={...(look||{}),name};renamePending=true;connect();
  });
  $('connection-retry').addEventListener('click', () => { busySince = null; connect(); });
  $('connection-title').addEventListener('click', () => $('p-title').click());
  $('connection-new').addEventListener('click', () => $('p-new').click());
})();
