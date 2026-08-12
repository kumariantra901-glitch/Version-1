/* =========================================================
   THE LAST ROOM — script.js
   Systems: GameState, SaveSystem, AudioManager, SceneManager,
   DialogueSystem, ChoiceSystem, PuzzleSystem, EndingSystem, UIManager
   ========================================================= */

'use strict';

/* ---------------------------------------------------------
   1. GAME STATE
--------------------------------------------------------- */
const GameState = (() => {
  const SAVE_KEY = 'lastroom_save_v1';

  const defaults = () => ({
    currentLocation: 'bedroom',
    flags: {
      introDone: false,
      lightFlickered: false,
      noteRead: false,
      keyFound: false,
      scratchSeen: false,
      photoSeenCount: 0,
      photoMentioned: false,
      paintingSeen: false,
      notebookSeen: false,
      chairMoved: false,
      chairEventDone: false,
      phoneEventReady: false,
      phoneEventDone: false,
      phoneAnswered: false,
      drawerSolved: false,
      drawerKeyTaken: false,
      drawerNoteRead: false,
      basementUnlocked: false,
      doorAjarSeen: false,
      photoPuzzleSolved: false,
      followedSound: false,
      basementChoiceMade: false,
      studyUnlocked: false,
      studyDocsRead: false,
      studyLetterRead: false,
      time213Understood: false,
      actIVComplete: false,
      lastRoomUnlocked: false,
      finalChoiceMade: false
    },
    stats: { trust: 0, curiosity: 0, fear: 0, memory: 0 },
    clues: [],
    visited: {},
    endingsUnlocked: [],
    lastEnding: null,
    settings: { muted: false, textSpeed: 'normal', reducedMotion: false, highContrast: false }
  });

  let state = defaults();
  let changeListeners = [];

  function onChange(cb) { changeListeners.push(cb); }
  function notifyChange() { changeListeners.forEach(cb => { try { cb(); } catch (e) { /* listener error shouldn't break save */ } }); }

  function reset() { state = defaults(); save(); }

  function newPlaythrough() {
    const d = defaults();
    state.currentLocation = d.currentLocation;
    state.flags = d.flags;
    state.stats = d.stats;
    state.clues = d.clues;
    state.visited = d.visited;
    // deliberately preserve endingsUnlocked, lastEnding, and settings across a fresh playthrough
    save();
  }

  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (e) { /* storage unavailable */ }
    notifyChange();
  }

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        state = Object.assign(defaults(), parsed);
        state.flags = Object.assign(defaults().flags, parsed.flags || {});
        state.stats = Object.assign(defaults().stats, parsed.stats || {});
        state.settings = Object.assign(defaults().settings, parsed.settings || {});
        return true;
      }
    } catch (e) { /* corrupted save, ignore */ }
    return false;
  }

  function hasSave() {
    try { return !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
  }

  function setFlag(name, value = true) { state.flags[name] = value; save(); }
  function getFlag(name) { return !!state.flags[name]; }

  function addStat(name, amount) {
    state.stats[name] = (state.stats[name] || 0) + amount;
    save();
  }

  function addClue(id, title, text) {
    if (state.clues.find(c => c.id === id)) return;
    state.clues.push({ id, title, text });
    save();
  }

  function visit(loc) {
    state.visited[loc] = (state.visited[loc] || 0) + 1;
    save();
    return state.visited[loc];
  }

  function visitCount(loc) { return state.visited[loc] || 0; }

  function unlockEnding(id) {
    if (!state.endingsUnlocked.includes(id)) state.endingsUnlocked.push(id);
    state.lastEnding = id;
    save();
  }

  return {
    get: () => state,
    reset, newPlaythrough, save, load, hasSave, onChange,
    setFlag, getFlag, addStat, addClue,
    visit, visitCount, unlockEnding
  };
})();

/* ---------------------------------------------------------
   2. AUDIO MANAGER  (generated tones — no external files required)
--------------------------------------------------------- */
const AudioManager = (() => {
  let ctx = null, masterGain = null, droneNodes = null, started = false;

  function ensureContext() {
    if (ctx) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
      masterGain = ctx.createGain();
      masterGain.gain.value = GameState.get().settings.muted ? 0 : 0.5;
      masterGain.connect(ctx.destination);
    } catch (e) { ctx = null; }
  }

  function startAmbience() {
    if (!ctx || started) return;
    started = true;
    const drone = ctx.createOscillator();
    drone.type = 'sine';
    drone.frequency.value = 55;
    const drone2 = ctx.createOscillator();
    drone2.type = 'sine';
    drone2.frequency.value = 82.5;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300;
    const gain = ctx.createGain();
    gain.gain.value = 0.035;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.06;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.015;
    lfo.connect(lfoGain).connect(gain.gain);
    drone.connect(filter); drone2.connect(filter);
    filter.connect(gain).connect(masterGain);
    drone.start(); drone2.start(); lfo.start();
    droneNodes = { drone, drone2, lfo };
  }

  function blip({ freq = 440, dur = 0.18, type = 'sine', vol = 0.12, delay = 0 } = {}) {
    if (!ctx) return;
    const t0 = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(0, t0);
    g.gain.linearRampToValueAtTime(vol, t0 + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g).connect(masterGain);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  function clueChime() { blip({ freq: 660, dur: 0.9, type: 'sine', vol: 0.07 }); blip({ freq: 990, dur: 1.1, type: 'sine', vol: 0.05, delay: 0.12 }); }
  function doorSound() { blip({ freq: 90, dur: 0.6, type: 'sawtooth', vol: 0.05 }); }
  function phoneRing() {
    for (let i = 0; i < 2; i++) blip({ freq: 480, dur: 0.35, type: 'square', vol: 0.06, delay: i * 0.55 });
  }
  function clockTick() { blip({ freq: 1200, dur: 0.05, type: 'square', vol: 0.03 }); }
  function tenseSting() { blip({ freq: 60, dur: 1.6, type: 'sawtooth', vol: 0.06 }); }

  function setMuted(muted) {
    if (masterGain) masterGain.gain.value = muted ? 0 : 0.5;
  }

  function userGesture() {
    // must be called from a click handler to satisfy autoplay policies
    ensureContext();
    if (ctx && ctx.state === 'suspended') ctx.resume();
    startAmbience();
  }

  return { userGesture, setMuted, clueChime, doorSound, phoneRing, clockTick, tenseSting };
})();

/* ---------------------------------------------------------
   3. CONTENT — locations, objects, puzzles
--------------------------------------------------------- */
const LOCATIONS = {
  bedroom: {
    name: 'Bedroom',
    bgClass: 'bg-bedroom',
    exits: [{ to: 'hallway', label: 'Hallway', locked: () => !GameState.getFlag('keyFound'), lockedNote: 'The door is locked.' }],
    hotspots: [
      { id: 'note', x: 62, y: 58, label: 'Note', important: true, doneFlag: 'noteRead' },
      { id: 'photo1', x: 30, y: 55, label: 'Photograph' },
      { id: 'clock', x: 78, y: 30, label: 'Clock' },
      { id: 'door', x: 50, y: 40, label: 'Door', doneFlag: 'scratchSeen' },
      { id: 'key', x: 40, y: 70, label: 'Nightstand', doneFlag: 'keyFound' }
    ]
  },
  hallway: {
    name: 'Hallway',
    bgClass: 'bg-hallway',
    exits: [
      { to: 'livingroom', label: 'Living Room' },
      { to: 'kitchen', label: 'Kitchen' },
      { to: 'basement', label: 'Basement', locked: () => !GameState.getFlag('basementUnlocked'), lockedNote: 'The basement door won\u2019t budge yet.' },
      { to: 'study', label: 'Study', locked: () => !GameState.getFlag('studyUnlocked'), lockedNote: 'Locked. It needs a key.' },
      { to: 'lastroom', label: 'The Last Room', locked: () => !GameState.getFlag('lastRoomUnlocked'), lockedNote: 'This door isn\u2019t ready for you. Not yet.' }
    ],
    hotspots: [
      { id: 'painting', x: 65, y: 42, label: 'Painting', doneFlag: 'paintingSeen' }
    ]
  },
  livingroom: {
    name: 'Living Room',
    bgClass: 'bg-livingroom',
    exits: [{ to: 'hallway', label: 'Hallway' }],
    hotspots: [
      { id: 'telephone', x: 40, y: 62, label: 'Telephone' },
      { id: 'notebook', x: 68, y: 55, label: 'Notebook', doneFlag: 'notebookSeen' }
    ]
  },
  kitchen: {
    name: 'Kitchen',
    bgClass: 'bg-kitchen',
    exits: [{ to: 'hallway', label: 'Hallway' }],
    hotspots: [
      { id: 'chair', x: 25, y: 62, label: 'Chair' },
      { id: 'drawer', x: 60, y: 58, label: 'Drawer', important: true, doneFlag: 'drawerSolved' }
    ]
  },
  study: {
    name: 'Study',
    bgClass: 'bg-study',
    exits: [{ to: 'hallway', label: 'Hallway' }],
    hotspots: [
      { id: 'documents', x: 45, y: 55, label: 'Documents', important: true, doneFlag: 'studyDocsRead' },
      { id: 'letter', x: 65, y: 45, label: 'Folded Letter', doneFlag: 'studyLetterRead' }
    ]
  },
  basement: {
    name: 'Basement',
    bgClass: 'bg-basement',
    exits: [{ to: 'hallway', label: 'Hallway' }],
    hotspots: [
      { id: 'photobox', x: 50, y: 60, label: 'Old Photographs', important: true, doneFlag: 'photoPuzzleSolved' }
    ]
  },
  lastroom: {
    name: 'The Last Room',
    bgClass: 'bg-lastroom',
    exits: [{ to: 'hallway', label: 'Hallway' }],
    hotspots: [
      { id: 'thedoor', x: 50, y: 50, label: 'The Door', important: true }
    ]
  }
};

/* ---------------------------------------------------------
   4. UI HELPERS / ELEMENT REFS
--------------------------------------------------------- */
const $ = (sel) => document.querySelector(sel);
const els = {
  app: $('#app'),
  screens: document.querySelectorAll('.screen'),
  sceneBg: $('#scene-bg'),
  hotspots: $('#hotspots'),
  locationLabel: $('#location-label'),
  locationNav: $('#location-nav'),
  dialoguePanel: $('#dialogue-panel'),
  dialogueSpeaker: $('#dialogue-speaker'),
  dialogueText: $('#dialogue-text'),
  dialogueContinue: $('#dialogue-continue'),
  choicePanel: $('#choice-panel'),
  journalPanel: $('#journal-panel'),
  journalList: $('#journal-list'),
  puzzleOverlay: $('#puzzle-overlay'),
  cluecount: $('#clue-count'),
  continueBtn: $('#continue-btn')
};

function showScreen(id) {
  els.screens.forEach(s => s.classList.toggle('active', s.id === id));
}

/* ---------------------------------------------------------
   5. DIALOGUE SYSTEM
--------------------------------------------------------- */
const DialogueSystem = (() => {
  let queue = [];
  let onAllDone = null;
  let typing = false;
  let currentFullText = '';
  let typeTimer = null;

  function speedMs() {
    const s = GameState.get().settings.textSpeed;
    if (s === 'slow') return 42;
    if (s === 'fast') return 10;
    if (s === 'instant') return 0;
    return 22;
  }

  function say(lines, done) {
    clearInterval(typeTimer);
    typing = false;
    queue = Array.isArray(lines) ? lines.slice() : [lines];
    onAllDone = done || null;
    els.choicePanel.hidden = true;
    els.dialoguePanel.hidden = false;
    els.hotspots.style.pointerEvents = 'none';
    next();
  }

  function next() {
    if (typing) { finishTyping(); return; }
    const line = queue.shift();
    if (line === undefined) {
      els.dialoguePanel.hidden = true;
      if (els.choicePanel.hidden) els.hotspots.style.pointerEvents = 'auto';
      const cb = onAllDone; onAllDone = null;
      if (cb) cb();
      return;
    }
    const text = typeof line === 'string' ? line : line.text;
    const speaker = typeof line === 'object' ? line.speaker : null;
    if (speaker) { els.dialogueSpeaker.hidden = false; els.dialogueSpeaker.textContent = speaker; }
    else { els.dialogueSpeaker.hidden = true; }
    typeText(text);
  }

  function typeText(text) {
    currentFullText = text;
    els.dialogueText.textContent = '';
    typing = true;
    const ms = speedMs();
    if (ms === 0) { els.dialogueText.textContent = text; typing = false; return; }
    let i = 0;
    clearInterval(typeTimer);
    typeTimer = setInterval(() => {
      i++;
      els.dialogueText.textContent = text.slice(0, i);
      if (i >= text.length) { clearInterval(typeTimer); typing = false; }
    }, ms);
  }

  function finishTyping() {
    clearInterval(typeTimer);
    els.dialogueText.textContent = currentFullText;
    typing = false;
  }

  function init() {
    els.dialogueContinue.addEventListener('click', next);
    els.dialoguePanel.addEventListener('click', (e) => { if (e.target === els.dialoguePanel) next(); });
    document.addEventListener('keydown', (e) => {
      if (!els.dialoguePanel.hidden && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); next(); }
    });
  }

  return { say, init };
})();

/* ---------------------------------------------------------
   6. CHOICE SYSTEM
--------------------------------------------------------- */
const ChoiceSystem = (() => {
  function offer(options) {
    els.dialoguePanel.hidden = true;
    els.choicePanel.hidden = false;
    els.choicePanel.innerHTML = '';
    els.hotspots.style.pointerEvents = 'none';
    options.forEach(opt => {
      const btn = document.createElement('button');
      btn.className = 'choice-btn';
      btn.textContent = opt.label;
      btn.addEventListener('click', () => {
        els.choicePanel.hidden = true;
        if (els.dialoguePanel.hidden) els.hotspots.style.pointerEvents = 'auto';
        if (opt.effect) opt.effect();
        if (opt.next) opt.next();
      });
      els.choicePanel.appendChild(btn);
    });
    els.choicePanel.querySelector('.choice-btn')?.focus();
  }
  return { offer };
})();

/* ---------------------------------------------------------
   7. PUZZLE SYSTEM
--------------------------------------------------------- */
const PuzzleSystem = (() => {
  function drawerPuzzle(onSolve, onCancel) {
    const digits = [0, 0, 0, 0];
    const CODE = [2, 1, 3, 4];
    els.puzzleOverlay.hidden = false;
    els.puzzleOverlay.innerHTML = `
      <div class="puzzle-box">
        <h3>The Drawer</h3>
        <p class="puzzle-hint">A four-digit dial. Somewhere in this house, someone already told you the order.</p>
        <div class="dial-row" id="dial-row"></div>
        <div class="puzzle-feedback" id="puzzle-feedback"></div>
        <div class="puzzle-actions">
          <button class="menu-btn small" id="puzzle-try">Try</button>
          <button class="menu-btn small" id="puzzle-cancel">Not now</button>
        </div>
      </div>`;
    const row = $('#dial-row');
    digits.forEach((_, idx) => {
      const dial = document.createElement('div');
      dial.className = 'dial';
      dial.innerHTML = `
        <button data-idx="${idx}" data-dir="up" aria-label="increase digit">▲</button>
        <div class="dial-value" id="dv-${idx}">0</div>
        <button data-idx="${idx}" data-dir="down" aria-label="decrease digit">▼</button>`;
      row.appendChild(dial);
    });
    row.addEventListener('click', (e) => {
      const btn = e.target.closest('button[data-idx]');
      if (!btn) return;
      const idx = +btn.dataset.idx;
      const dir = btn.dataset.dir;
      digits[idx] = (digits[idx] + (dir === 'up' ? 1 : 9)) % 10;
      $(`#dv-${idx}`).textContent = digits[idx];
    });
    $('#puzzle-try').addEventListener('click', () => {
      if (digits.every((d, i) => d === CODE[i])) {
        AudioManager.clueChime();
        els.puzzleOverlay.hidden = true;
        onSolve();
      } else {
        $('#puzzle-feedback').textContent = 'The drawer doesn\u2019t move.';
      }
    });
    $('#puzzle-cancel').addEventListener('click', () => { els.puzzleOverlay.hidden = true; if (onCancel) onCancel(); });
  }

  function photoPuzzle(onSolve, onCancel) {
    const cards = [
      { id: 'a', label: 'Midday', order: 2 },
      { id: 'b', label: 'Dusk', order: 4 },
      { id: 'c', label: 'Dawn', order: 1 },
      { id: 'd', label: 'Afternoon', order: 3 }
    ];
    // shuffle display order only
    const shuffled = [...cards].sort(() => Math.random() - 0.5);
    let selected = [];
    els.puzzleOverlay.hidden = false;
    els.puzzleOverlay.innerHTML = `
      <div class="puzzle-box">
        <h3>The Photographs</h3>
        <p class="puzzle-hint">Four photographs of the same window. Put the light back in order, from first to last.</p>
        <div class="photo-grid" id="photo-grid"></div>
        <div class="puzzle-feedback" id="puzzle-feedback"></div>
        <div class="puzzle-actions">
          <button class="menu-btn small" id="puzzle-try">Check order</button>
          <button class="menu-btn small" id="puzzle-reset">Reset</button>
          <button class="menu-btn small" id="puzzle-cancel">Not now</button>
        </div>
      </div>`;
    const grid = $('#photo-grid');
    shuffled.forEach(c => {
      const card = document.createElement('button');
      card.className = 'photo-card';
      card.dataset.id = c.id;
      card.innerHTML = `<span class="order-badge"></span><span>${c.label}</span>`;
      card.addEventListener('click', () => {
        if (card.classList.contains('selected')) {
          selected = selected.filter(x => x !== c.id);
          card.classList.remove('selected');
          refreshBadges();
          return;
        }
        if (selected.length >= 4) return;
        selected.push(c.id);
        card.classList.add('selected');
        refreshBadges();
      });
      grid.appendChild(card);
    });
    function refreshBadges() {
      grid.querySelectorAll('.photo-card').forEach(card => {
        const pos = selected.indexOf(card.dataset.id);
        card.querySelector('.order-badge').textContent = pos >= 0 ? (pos + 1) : '';
      });
    }
    $('#puzzle-reset').addEventListener('click', () => {
      selected = [];
      grid.querySelectorAll('.photo-card').forEach(c => c.classList.remove('selected'));
      refreshBadges();
    });
    $('#puzzle-try').addEventListener('click', () => {
      const correctOrder = ['c', 'a', 'd', 'b']; // dawn, midday, afternoon, dusk
      if (selected.length === 4 && selected.every((id, i) => id === correctOrder[i])) {
        AudioManager.clueChime();
        els.puzzleOverlay.hidden = true;
        onSolve();
      } else {
        $('#puzzle-feedback').textContent = 'Something about that order still feels wrong.';
      }
    });
    $('#puzzle-cancel').addEventListener('click', () => { els.puzzleOverlay.hidden = true; if (onCancel) onCancel(); });
  }

  return { drawerPuzzle, photoPuzzle };
})();

/* ---------------------------------------------------------
   8. SCENE MANAGER
--------------------------------------------------------- */
const SceneManager = (() => {
  function render(locId) {
    const loc = LOCATIONS[locId];
    GameState.get().currentLocation = locId;
    GameState.save();
    els.sceneBg.className = 'scene-bg pan ' + loc.bgClass;
    els.locationLabel.textContent = loc.name;
    renderHotspots(loc);
    renderNav(loc);
  }

  function renderHotspots(loc) {
    els.hotspots.innerHTML = '';
    loc.hotspots.forEach(h => {
      const btn = document.createElement('button');
      const isDone = h.doneFlag && GameState.getFlag(h.doneFlag);
      btn.className = 'hotspot' + (h.important ? ' important' : '') + (isDone ? ' done' : '');
      btn.style.left = h.x + '%';
      btn.style.top = h.y + '%';
      btn.innerHTML = `<span class="dot"></span><span class="label">${h.label}</span>`;
      btn.addEventListener('click', () => ObjectSystem.interact(GameState.get().currentLocation, h.id, btn));
      els.hotspots.appendChild(btn);
    });
  }

  function renderNav(loc) {
    els.locationNav.innerHTML = '';
    loc.exits.forEach(ex => {
      const locked = ex.locked ? ex.locked() : false;
      const btn = document.createElement('button');
      btn.className = 'nav-btn';
      btn.textContent = locked ? ex.label + ' \u2014 locked' : ex.label;
      if (locked) {
        btn.addEventListener('click', () => DialogueSystem.say(ex.lockedNote || 'It won\u2019t open.'));
      } else {
        btn.addEventListener('click', () => goTo(ex.to));
      }
      els.locationNav.appendChild(btn);
    });
  }

  function flicker() {
    els.sceneBg.classList.remove('scene-flicker');
    void els.sceneBg.offsetWidth;
    els.sceneBg.classList.add('scene-flicker');
  }

  let transitioning = false;

  function goTo(locId) {
    if (transitioning) return; // ignore rapid double-clicks / double-navigation mid-transition
    transitioning = true;
    els.locationNav.querySelectorAll('.nav-btn').forEach(b => b.disabled = true);
    AudioManager.doorSound();
    els.sceneBg.style.opacity = 0.15;
    setTimeout(() => {
      render(locId);
      els.sceneBg.style.opacity = 1;
      transitioning = false;
      StoryEngine.onArrive(locId);
    }, 260);
  }

  return { render, goTo, flicker };
})();

/* ---------------------------------------------------------
   9. OBJECT INTERACTIONS
--------------------------------------------------------- */
const ObjectSystem = (() => {
  function markDone(btn) { if (btn) btn.classList.add('done'); }

  function interact(loc, id, btn) {
    const key = loc + ':' + id;
    const handler = HANDLERS[key];
    if (handler) handler(btn);
  }

  const HANDLERS = {
    'bedroom:note': (btn) => {
      if (!GameState.getFlag('noteRead')) {
        GameState.setFlag('noteRead', true);
        GameState.addClue('note1', 'The Note', '\u201cYou have been here before.\u201d Underneath, in the same hand: \u201cWhatever happens, do not open the last room.\u201d');
        AudioManager.clueChime();
        DialogueSystem.say(['A folded page on the nightstand, addressed to no one.', '\u201cYou have been here before.\u201d', 'Underneath, smaller: \u201cWhatever happens, do not open the last room.\u201d']);
      } else {
        DialogueSystem.say('The handwriting still looks unsettlingly familiar.');
      }
    },
    'bedroom:photo1': (btn) => {
      const count = GameState.get().flags.photoSeenCount + 1;
      GameState.setFlag('photoSeenCount', count);
      if (count === 1) {
        GameState.addClue('photo1', 'The Photograph', 'Three people stand in front of this house. The date on the back has been scratched off.');
        AudioManager.clueChime();
        DialogueSystem.say(['A photograph in a plain frame. Three people, standing where the porch would be.', 'On the back, a date \u2014 or where one used to be. Someone scratched it out.']);
      } else if (count === 2) {
        GameState.addClue('photo2', 'The Second Photograph', 'The same photograph. Four people now. There were three, the first time you looked.');
        AudioManager.tenseSting();
        DialogueSystem.say(['You pick the photograph back up out of habit.', 'There are four people in it now.', 'You counted three. You\u2019re sure you counted three.'], () => {
          ChoiceSystem.offer([
            { label: 'Say nothing. Keep moving.', effect: () => GameState.addStat('fear', 1) },
            { label: 'Say it out loud, just to hear it.', effect: () => { GameState.addStat('memory', 1); DialogueSystem.say('\u201cThere are four of you now,\u201d you say, to an empty room that doesn\u2019t answer.'); } }
          ]);
        });
      } else {
        DialogueSystem.say('You put the photograph back down. You\u2019d rather not look again.');
      }
    },
    'bedroom:clock': () => {
      DialogueSystem.say('The clock has stopped. 2:13. You don\u2019t know why, but the time feels familiar.');
    },
    'bedroom:door': (btn) => {
      if (!GameState.getFlag('scratchSeen')) {
        GameState.setFlag('scratchSeen', true);
        GameState.addClue('scratch', 'Scratch Marks', 'Four parallel lines, low, near the frame. Not decorative. Not old, either.');
        AudioManager.clueChime();
        DialogueSystem.say(['Low on the door frame: four parallel scratches, close together.', 'They are not old. The wood underneath is still pale.']);
      } else {
        DialogueSystem.say(GameState.getFlag('keyFound') ? 'The door is unlocked now. You\u2019d rather not touch the marks again.' : 'The door is locked. The marks are still there, low on the frame.');
      }
    },
    'bedroom:key': (btn) => {
      if (!GameState.getFlag('keyFound')) {
        GameState.setFlag('keyFound', true);
        GameState.addClue('key1', 'A Small Key', 'Cold, brass, worn smooth in one particular spot \u2014 as if a thumb had rested there many, many times.');
        AudioManager.clueChime();
        DialogueSystem.say(['Under the pillow, cold against your fingers: a small brass key.', 'One spot on it has been worn completely smooth.'], () => {
          markDone(btn);
          SceneManager.render('bedroom');
          ChoiceSystem.offer([
            { label: 'Unlock the door and step out now.', effect: () => GameState.addStat('curiosity', 1) },
            { label: 'Wait. Listen, before you open it.', effect: () => { GameState.addStat('fear', 1); DialogueSystem.say('You stand at the door a long moment. The house, on the other side, is perfectly silent. That doesn\u2019t make you feel better.'); } }
          ]);
        });
        return;
      }
      DialogueSystem.say('Nothing else in the drawer.');
    },

    'hallway:painting': (btn) => {
      if (!GameState.getFlag('paintingSeen')) {
        GameState.setFlag('paintingSeen', true);
        GameState.addClue('painting', 'The Plaque', 'A small brass plaque on the painting\u2019s frame, engraved with a single number: 4.');
        AudioManager.clueChime();
        DialogueSystem.say(['A painting of a house that looks uncomfortably like this one.', 'A brass plaque on the frame reads a single number: 4.']);
      } else {
        DialogueSystem.say('Same painting. Same number. You\u2019re starting to notice numbers everywhere.');
      }
    },

    'livingroom:telephone': (btn) => {
      DialogueSystem.say('An old telephone, the cord coiled neatly. It looks recently dusted.');
    },
    'livingroom:notebook': (btn) => {
      if (!GameState.getFlag('notebookSeen')) {
        GameState.setFlag('notebookSeen', true);
        GameState.addClue('notebook', 'The Notebook', 'Page after page of the same handwriting: \u201cTwo, one, three. Always in that order. There\u2019s one more, at the end.\u201d');
        AudioManager.clueChime();
        DialogueSystem.say(['A notebook, its pages soft from handling.', 'The same line, written over and over: \u201cTwo, one, three. Always in that order.\u201d', 'And underneath, smaller: \u201cThere\u2019s one more. At the end.\u201d']);
      } else {
        DialogueSystem.say('You\u2019ve already read this notebook. The words haven\u2019t changed. You checked.');
      }
    },

    'kitchen:chair': (btn) => {
      const n = GameState.visit('kitchen_chair_look');
      if (n === 1) {
        DialogueSystem.say('A kitchen table, four chairs pushed neatly in.');
      } else if (!GameState.getFlag('chairEventDone')) {
        GameState.setFlag('chairEventDone', true);
        DialogueSystem.say('One of the chairs is pulled out slightly. Not far. Just enough that you notice.');
      } else {
        DialogueSystem.say('The chair is still out. You leave it alone.');
      }
    },
    'kitchen:drawer': (btn) => {
      if (GameState.getFlag('drawerSolved')) {
        DialogueSystem.say('The drawer is already open. Empty now, except for dust in the shape of what used to be inside it.');
        return;
      }
      DialogueSystem.say('A drawer, locked, with a small four-digit dial set into the front.', () => {
        PuzzleSystem.drawerPuzzle(() => {
          GameState.setFlag('drawerSolved', true);
          GameState.setFlag('studyUnlocked', true);
          GameState.addClue('drawerkey', 'The Study Key', 'A second key, and a folded note, both sitting exactly where the numbers said they would be.');
          markDone(btn);
          DialogueSystem.say(['The dial clicks, and the drawer slides open.', 'Inside: a small iron key, and a note, folded once.'], () => {
            ChoiceSystem.offer([
              { label: 'Unfold the note and read it.', effect: () => {
                  GameState.setFlag('drawerNoteRead', true);
                  GameState.addStat('memory', 1);
                  GameState.addClue('drawernote', 'A Folded Note', 'Someone else has been keeping track of you. The handwriting matches the notebook.');
                  AudioManager.clueChime();
                  DialogueSystem.say('\u201cThe study door needs this key,\u201d it reads. \u201cYou already know that. You just don\u2019t remember knowing it.\u201d');
                }},
              { label: 'Pocket it unread. Take the key.', effect: () => GameState.addStat('curiosity', 1) }
            ]);
          });
        });
      });
    },

    'study:documents': (btn) => {
      if (GameState.getFlag('studyDocsRead')) {
        DialogueSystem.say('You\u2019ve already been through these. The dates still don\u2019t make sense.');
        return;
      }
      GameState.setFlag('studyDocsRead', true);
      GameState.addClue('studydocs', 'The Study Documents', 'Records of visits to this house, dated across decades \u2014 some before you were born, in a hand that keeps circling back to 2:13.');
      AudioManager.clueChime();
      DialogueSystem.say([
        'Filing boxes, neatly labeled by year. You open the nearest one out of curiosity.',
        'Records. Visits, logged in careful handwriting. Dates, times.',
        'Most of them list the same time: 2:13 AM.',
        'Some of the dates are decades old. Older than you are. You keep reading anyway.'
      ], () => {
        GameState.setFlag('time213Understood', true);
        DialogueSystem.say('2:13 isn\u2019t a time this house is keeping. It\u2019s a time this house is waiting for \u2014 over and over, with whoever happens to be standing in it.', () => {
          checkActIVComplete(btn);
        });
      });
    },
    'study:letter': (btn) => {
      if (GameState.getFlag('studyLetterRead')) {
        DialogueSystem.say('You\u2019ve read this already. You still don\u2019t know what to do with it.');
        return;
      }
      DialogueSystem.say('A second letter, separate from the boxes, tucked under the desk blotter, addressed \u2014 somehow \u2014 to you.', () => {
        ChoiceSystem.offer([
          { label: 'Open it and read it.', effect: () => {
              GameState.setFlag('studyLetterRead', true);
              GameState.addStat('memory', 2);
              GameState.addClue('studyletter', 'Who I Was', 'A letter that answers a question you hadn\u2019t thought to ask \u2014 about a version of you this house remembers, and you don\u2019t.');
              AudioManager.clueChime();
              DialogueSystem.say(['You break the seal.', '\u201cIf you\u2019re reading this, you\u2019re further along than I ever got. Whatever you decide about the last room \u2014 it already happened once. This is just the part where you find out how.\u201d'], () => checkActIVComplete(btn));
            }},
          { label: 'Leave it closed. Put it back.', effect: () => checkActIVComplete(btn) }
        ]);
      });
    },

    'basement:photobox': (btn) => {
      if (GameState.getFlag('photoPuzzleSolved')) {
        DialogueSystem.say('The photographs are still arranged the way you left them. You don\u2019t disturb them again.');
        return;
      }
      DialogueSystem.say('A box of photographs, all of the same window, taken at different times of day.', () => {
        PuzzleSystem.photoPuzzle(() => {
          GameState.setFlag('photoPuzzleSolved', true);
          markDone(btn);
          GameState.addClue('basementphotos', 'The Ordered Photographs', 'Arranged from dawn to dusk, the light in the window barely changes. Something has been standing just outside it in every frame.');
          DialogueSystem.say(['In order, the photographs tell a small, quiet story.', 'The light in the window barely moves across all four. But something \u2014 a shape, waist-high \u2014 stands just outside it. In every single one.'], () => {
            ChoiceSystem.offer([
              { label: 'Take the photographs with you.', effect: () => GameState.addStat('memory', 1) },
              { label: 'Leave them exactly where they were.', effect: () => GameState.addStat('fear', 1) }
            ], () => afterBasementPuzzle());
          });
        });
      });
    },
    'lastroom:thedoor': (btn) => {
      StoryEngine.finalChoice();
    }
  };

  function checkActIVComplete(btn) {
    markDone(btn);
    if (GameState.getFlag('studyDocsRead') && !GameState.getFlag('actIVComplete')) {
      GameState.setFlag('actIVComplete', true);
      GameState.setFlag('lastRoomUnlocked', true);
      SceneManager.render(GameState.get().currentLocation);
    }
  }

  function afterBasementPuzzle() {
    // no-op hook, reserved for future chaining
  }

  return { interact };
})();

// ChoiceSystem.offer supports an optional third arg via wrapper below
(function patchChoiceOfferForCallback() {
  const originalOffer = ChoiceSystem.offer;
  ChoiceSystem.offer = function (options, afterAll) {
    if (!afterAll) return originalOffer(options);
    const wrapped = options.map(o => ({
      label: o.label,
      effect: o.effect,
      next: () => { if (o.next) o.next(); afterAll(); }
    }));
    return originalOffer(wrapped);
  };
})();

/* ---------------------------------------------------------
   10. STORY ENGINE — cinematic events tied to state, per-location arrivals
--------------------------------------------------------- */
const StoryEngine = (() => {
  function beginIntro() {
    SceneManager.render('bedroom');
    GameState.visit('bedroom');
    DialogueSystem.say([
      '2:13 AM.',
      'You don\u2019t remember falling asleep here.',
      'The room is unfamiliar. The house around it is quiet \u2014 too quiet to be empty.'
    ], () => {
      GameState.setFlag('introDone', true);
      setTimeout(() => {
        SceneManager.flicker();
        GameState.setFlag('lightFlickered', true);
      }, 500);
    });
  }

  function onArrive(locId) {
    const n = GameState.visit(locId);

    if (locId === 'hallway' && n === 1) {
      DialogueSystem.say('The hallway stretches further than the house looked from outside.');
    }
    if (locId === 'hallway' && GameState.getFlag('photoPuzzleSolved') && !GameState.getFlag('doorAjarSeen')) {
      GameState.setFlag('doorAjarSeen', true);
      DialogueSystem.say('The basement door, which you\u2019re sure you closed, is standing slightly open.');
    }

    if (locId === 'kitchen') {
      GameState.setFlag('basementUnlocked', true);
      if (n === 1) DialogueSystem.say('A kitchen, tidy and cold. A door beside the pantry must lead down \u2014 it wasn\u2019t locked when you tried it.');
    }

    maybeTriggerPhoneEvent(locId);
    maybeTriggerFootstepsEvent(locId);
    maybeTriggerLastRoomIntro(locId);
  }

  // Re-arm any pending timed/one-shot events for the player's current location without
  // re-incrementing visit counters or replaying first-visit flavor text. Used after a
  // save/continue, so an event that was "armed" but interrupted mid-transition isn't lost.
  function onContinue(locId) {
    if (locId === 'kitchen' && GameState.visitCount('kitchen') > 0) {
      GameState.setFlag('basementUnlocked', true);
    }
    maybeTriggerPhoneEvent(locId);
    maybeTriggerFootstepsEvent(locId);
    maybeTriggerLastRoomIntro(locId);
  }

  function maybeTriggerPhoneEvent(locId) {
    if (locId !== 'livingroom') return;
    if (GameState.getFlag('phoneEventDone') || !GameState.getFlag('noteRead')) return;
    setTimeout(() => {
      // re-check in case state changed during the delay (e.g. player navigated away)
      if (GameState.getFlag('phoneEventDone') || GameState.get().currentLocation !== 'livingroom') return;
      GameState.setFlag('phoneEventDone', true);
      AudioManager.phoneRing();
      DialogueSystem.say('The telephone rings. Once.', () => {
        ChoiceSystem.offer([
          { label: 'Answer it.', effect: () => {
              GameState.setFlag('phoneAnswered', true);
              GameState.addStat('memory', 1);
              GameState.addClue('phonecall', 'The Phone Call', 'A recording. A voice, young and unmistakably your own, reciting an address you\u2019ve never lived at.');
              AudioManager.clueChime();
              DialogueSystem.say(['Silence, at first. Then a faint recording plays \u2014 a child reciting an address, over and over.', 'You know that voice. It takes you a moment to understand why.']);
            }},
          { label: 'Let it ring.', effect: () => { GameState.addStat('fear', 1); DialogueSystem.say('You let it ring out. The silence afterward feels heavier than the ringing did.'); } }
        ]);
      });
    }, 700);
  }

  function maybeTriggerFootstepsEvent(locId) {
    if (locId !== 'basement') return;
    if (!GameState.getFlag('photoPuzzleSolved') || GameState.getFlag('basementChoiceMade')) return;
    setTimeout(() => {
      if (GameState.getFlag('basementChoiceMade') || GameState.get().currentLocation !== 'basement') return;
      GameState.setFlag('basementChoiceMade', true);
      DialogueSystem.say('Somewhere above you, faint, unhurried: footsteps. This house doesn\u2019t have a floor above this one.', () => {
        ChoiceSystem.offer([
          { label: 'Follow the sound.', effect: () => {
              GameState.setFlag('followedSound', true);
              GameState.addStat('fear', 1);
              GameState.addClue('upstairs', 'Something Upstairs', 'Footsteps directly overhead, unhurried, in a house with no second floor to hold them.');
              AudioManager.tenseSting();
              DialogueSystem.say(['You climb stairs that shouldn\u2019t lead anywhere and find them ending, cleanly, at a blank wall.', 'The footsteps stop the moment you do.']);
            }},
          { label: 'Return to the bedroom instead.', effect: () => { GameState.addStat('trust', 1); DialogueSystem.say('You decide some sounds don\u2019t need following. You head back the way you came.'); } }
        ]);
      });
    }, 500);
  }

  function maybeTriggerLastRoomIntro(locId) {
    if (locId !== 'lastroom' || GameState.getFlag('finalChoiceMade')) return;
    setTimeout(() => {
      if (GameState.get().currentLocation !== 'lastroom' || GameState.getFlag('finalChoiceMade')) return;
      DialogueSystem.say([
        'The house goes silent behind you \u2014 not quiet. Silent, the way a held breath is silent.',
        'In your pocket, the small key turns warm. The clock you never picked up reads 2:14.',
        'For the first time all night, time has moved.'
      ]);
    }, 400);
  }

  function finalChoice() {
    if (GameState.getFlag('finalChoiceMade')) return;
    ChoiceSystem.offer([
      { label: 'Open the door.', effect: () => { GameState.setFlag('finalChoiceMade', true); EndingSystem.resolve('open'); } },
      { label: 'Walk away.', effect: () => { GameState.setFlag('finalChoiceMade', true); EndingSystem.resolve('walkaway'); } }
    ]);
  }

  return { beginIntro, onArrive, onContinue, finalChoice };
})();

/* ---------------------------------------------------------
   11. ENDING SYSTEM
--------------------------------------------------------- */
const EndingSystem = (() => {
  const ENDINGS = {
    escape: {
      name: 'The Escape', eyebrow: 'ENDING I',
      text: 'You find a door that shouldn\u2019t exist \u2014 plain, unremarkable, at the end of a hallway you\u2019re sure you already searched. It opens. Cold air. Real air. You don\u2019t look back; looking back has never gone well for anyone in a house like this.\n\nBlocks away, your phone finds a signal again. One new photo sits in your camera roll, timestamped 2:13 AM. You don\u2019t remember taking it. In it, the house has one more window than it should.'
    },
    house: {
      name: 'The House', eyebrow: 'ENDING II',
      text: 'You decide the hallway isn\u2019t worth the risk tonight. Better to wait for daylight, to think clearly. You head back to the bedroom.\n\nThe bed is exactly as you left it. The clock on the nightstand reads 2:13. It read 2:13 the entire time you were gone, and it will read 2:13 when you open your eyes here again \u2014 in a house that has never once let the sun in.'
    },
    memory: {
      name: 'The Memory', eyebrow: 'ENDING III',
      text: 'The last room doesn\u2019t hold a monster. It holds a bed too small for you now, wallpaper you\u2019d have picked out yourself at six years old, a window painted shut by somebody trying to keep something in, or out.\n\nYou stand in the doorway a long time. Whatever you braced yourself to find, it wasn\u2019t this. It\u2019s only a room. It has been waiting, patiently, for you to remember it \u2014 not to hurt you. Somehow, that\u2019s worse.'
    },
    lastroom: {
      name: 'The Last Room', eyebrow: 'ENDING IV',
      text: 'The door gives way more easily than four locks should allow. Inside: a single chair, facing away from you, and a smell like a struck match.\n\nYou don\u2019t understand what you\u2019re looking at, and nobody is going to explain it before the door swings shut behind you, on its own. Some questions, it turns out, you just have to live inside of.'
    },
    truend: {
      name: '2:13', eyebrow: 'TRUE ENDING',
      text: 'Every clue you found points at the same hour. Not a time on a clock \u2014 a threshold. The note on the nightstand wasn\u2019t a warning left by a stranger. Look at the handwriting again. It\u2019s yours: from a hand that hasn\u2019t written it yet, or already has, more times than either of you can count.\n\nYou open the last room, and you are, at last, entirely unsurprised to find yourself standing inside it \u2014 holding a pen, folding a note, writing the only words this house has ever needed from you: You have been here before.'
    }
  };
  const ORDER = ['escape', 'house', 'memory', 'lastroom', 'truend'];

  function resolve(choice) {
    const s = GameState.get();
    const clueCount = s.clues.length;
    let id;

    if (choice === 'walkaway') {
      id = clueCount >= 7 ? 'escape' : 'house';
    } else {
      const trueReqs = s.flags.noteRead && s.flags.photoSeenCount >= 2 && s.flags.drawerSolved &&
        s.flags.photoPuzzleSolved && s.flags.phoneAnswered && s.flags.studyLetterRead && s.flags.time213Understood;
      if (trueReqs) id = 'truend';
      else if (s.flags.studyLetterRead) id = 'memory';
      else id = 'lastroom';
    }

    GameState.unlockEnding(id);
    show(id);
  }

  function show(id) {
    const e = ENDINGS[id];
    $('#ending-eyebrow').textContent = e.eyebrow;
    $('#ending-title').textContent = e.name;
    $('#ending-text').innerHTML = e.text.split('\n\n').map(p => `<p style="margin-bottom:16px;">${p}</p>`).join('');
    showScreen('screen-ending-result');
  }

  function renderGallery() {
    const grid = $('#endings-grid');
    grid.innerHTML = '';
    const unlocked = GameState.get().endingsUnlocked;
    ORDER.forEach((id, i) => {
      const e = ENDINGS[id];
      const has = unlocked.includes(id);
      const card = document.createElement('div');
      card.className = 'ending-card' + (has ? '' : ' locked');
      card.innerHTML = has
        ? `<div class="ending-locked-label">Ending ${i + 1}</div><div class="ending-name">${e.name}</div>`
        : `<div class="ending-locked-label">Ending ${i + 1}</div><div class="ending-name">??? \u2014 Locked</div>`;
      grid.appendChild(card);
    });
  }

  return { resolve, renderGallery };
})();

/* ---------------------------------------------------------
   12. UI MANAGER — screens, settings, journal, top-level wiring
--------------------------------------------------------- */
const UIManager = (() => {
  let settingsReturnTo = 'screen-title';

  function applySettingsToDOM() {
    const s = GameState.get().settings;
    document.body.classList.toggle('reduced-motion', s.reducedMotion);
    document.body.classList.toggle('high-contrast', s.highContrast);
    $('#setting-mute').checked = s.muted;
    $('#setting-textspeed').value = s.textSpeed;
    $('#setting-motion').checked = s.reducedMotion;
    $('#setting-contrast').checked = s.highContrast;
    $('#mute-btn').textContent = s.muted ? '\u266E' : '\u266A';
    AudioManager.setMuted(s.muted);
  }

  function renderJournal() {
    const clues = GameState.get().clues;
    els.journalList.innerHTML = '';
    if (!clues.length) {
      els.journalList.innerHTML = '<li class="empty">Nothing yet. Look closer.</li>';
      return;
    }
    clues.forEach(c => {
      const li = document.createElement('li');
      li.innerHTML = `<b>${c.title}</b>${c.text}`;
      els.journalList.appendChild(li);
    });
  }

  function updateClueCount() {
    els.cluecount.textContent = GameState.get().clues.length;
  }

  function wire() {
    // top-level menu buttons (data-action)
    document.body.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.dataset.action;
      AudioManager.userGesture();
      if (action === 'begin') {
        GameState.newPlaythrough();
        showScreen('screen-game');
        StoryEngine.beginIntro();
      } else if (action === 'continue') {
        showScreen('screen-game');
        SceneManager.render(GameState.get().currentLocation);
        StoryEngine.onContinue(GameState.get().currentLocation);
      } else if (action === 'settings') {
        settingsReturnTo = document.querySelector('#screen-game').classList.contains('active') ? 'screen-game' : 'screen-title';
        applySettingsToDOM();
        showScreen('screen-settings');
      } else if (action === 'back-from-settings') {
        showScreen(settingsReturnTo);
      } else if (action === 'credits') {
        showScreen('screen-credits');
      } else if (action === 'endings') {
        EndingSystem.renderGallery();
        showScreen('screen-endings');
      } else if (action === 'back-to-title') {
        showScreen('screen-title');
        refreshTitleScreen();
      } else if (action === 'play-again') {
        GameState.newPlaythrough();
        showScreen('screen-game');
        StoryEngine.beginIntro();
      }
    });

    $('#journal-btn').addEventListener('click', () => { renderJournal(); els.journalPanel.hidden = false; });
    $('#journal-close').addEventListener('click', () => { els.journalPanel.hidden = true; });
    $('#pause-btn').addEventListener('click', () => { settingsReturnTo = 'screen-game'; applySettingsToDOM(); showScreen('screen-settings'); });

    $('#mute-btn').addEventListener('click', () => {
      const s = GameState.get().settings;
      s.muted = !s.muted;
      GameState.save();
      applySettingsToDOM();
    });

    $('#setting-mute').addEventListener('change', (e) => { GameState.get().settings.muted = e.target.checked; GameState.save(); applySettingsToDOM(); });
    $('#setting-textspeed').addEventListener('change', (e) => { GameState.get().settings.textSpeed = e.target.value; GameState.save(); });
    $('#setting-motion').addEventListener('change', (e) => { GameState.get().settings.reducedMotion = e.target.checked; GameState.save(); applySettingsToDOM(); });
    $('#setting-contrast').addEventListener('change', (e) => { GameState.get().settings.highContrast = e.target.checked; GameState.save(); applySettingsToDOM(); });

    $('#reset-btn').addEventListener('click', () => {
      if (confirm('Reset all progress, including unlocked endings? This cannot be undone.')) {
        GameState.reset();
        refreshTitleScreen();
        showScreen('screen-title');
      }
    });

    // clue count updates instantly via GameState.onChange (see init()); no polling needed.
  }

  function refreshTitleScreen() {
    els.continueBtn.hidden = !(GameState.hasSave() && GameState.get().flags.introDone && !GameState.get().flags.finalChoiceMade);
  }

  let initialized = false;
  function init() {
    if (initialized) return;
    initialized = true;
    GameState.load();
    applySettingsToDOM();
    refreshTitleScreen();
    wire();
    DialogueSystem.init();
    GameState.onChange(updateClueCount);
    updateClueCount();
  }

  return { init, applySettingsToDOM, refreshTitleScreen: () => refreshTitleScreen() };
})();

/* ---------------------------------------------------------
   13. BOOT
--------------------------------------------------------- */
document.addEventListener('DOMContentLoaded', () => {
  UIManager.init();
});
