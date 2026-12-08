import { CANVAS, FIELD, PLAYER, clamp, normalize } from './config.js';
import { startMatch, getPlayer } from './model.js';
import { getHudButtons } from './hud.js';
import { getFieldViewport } from './render.js';

const MOVEMENT_KEYS = new Set(['w', 'a', 's', 'd', 'arrowup', 'arrowleft', 'arrowdown', 'arrowright']);

export function createInput(canvas, match, audio) {
  const keys = new Set();
  const state = {
    charge: 0, charging: false, shotReleased: false, releasedCharge: 0,
    passRequested: false, passTargetId: null, mouseTarget: null,
    activity: false, keyMovementActive: false, menuAction: null, disposed: false
  };

  function activateAudio() {
    audio?.start();
  }

  function onKeyDown(event) {
    const key = normalizeKey(event.key);
    if (key === ' ' || key.startsWith('arrow')) event.preventDefault();
    if (state.disposed || match.shotMode) return;
    activateAudio();
    if (!keys.has(key)) state.activity = true;
    if (key === 'escape' && !event.repeat) {
      if (match.phase === 'playing') match.paused = !match.paused;
      return;
    }
    if (key === 'enter' && !event.repeat) {
      if (match.phase === 'start') { startMatch(match, match.difficulty); state.menuAction = 'start'; audio?.play('start'); }
      else if (match.phase === 'end') { startMatch(match, match.difficulty); state.menuAction = 'replay'; audio?.play('start'); }
      return;
    }
    if (key === ' ' && !event.repeat && match.phase === 'playing' && !match.paused) {
      state.charging = true;
      state.charge = 0.06;
    }
    if (key === 'x' && !event.repeat && match.phase === 'playing' && !match.paused) state.passRequested = true;
    keys.add(key);
  }

  function onKeyUp(event) {
    const key = normalizeKey(event.key);
    keys.delete(key);
    if (key === ' ' && state.charging) {
      state.charging = false;
      state.shotReleased = true;
      state.releasedCharge = Math.max(0.08, state.charge);
      state.charge = 0;
    }
  }

  function onMouseDown(event) {
    if (state.disposed || match.shotMode) return;
    event.preventDefault();
    activateAudio();
    state.activity = true;
    const point = canvasPoint(canvas, event.clientX, event.clientY);
    const menuButton = getHudButtons(match).find(button => point.x >= button.x && point.x <= button.x + button.width && point.y >= button.y && point.y <= button.y + button.height);
    if (menuButton) {
      handleMenuButton(match, menuButton.id, audio);
      state.menuAction = menuButton.id;
      return;
    }
    if (match.phase !== 'playing' || match.paused) return;
    const fieldPoint = canvasToField(point);
    if (!fieldPoint) return;
    const teammate = findClickedTeammate(match, fieldPoint.x, fieldPoint.y);
    if (teammate) {
      state.passTargetId = teammate.id;
      state.passRequested = true;
    } else {
      state.mouseTarget = fieldPoint;
    }
  }

  function onContextMenu(event) { event.preventDefault(); }
  function onWindowBlur() { keys.clear(); state.charging = false; state.charge = 0; }

  window.addEventListener('keydown', onKeyDown, { passive: false });
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onWindowBlur);
  canvas.addEventListener('pointerdown', onMouseDown);
  canvas.addEventListener('contextmenu', onContextMenu);
  canvas.tabIndex = 0;

  function readInput(dt, player) {
    state.keyMovementActive = [...keys].some(key => MOVEMENT_KEYS.has(key));
    let x = (keys.has('d') || keys.has('arrowright') ? 1 : 0) - (keys.has('a') || keys.has('arrowleft') ? 1 : 0);
    let y = (keys.has('s') || keys.has('arrowdown') ? 1 : 0) - (keys.has('w') || keys.has('arrowup') ? 1 : 0);
    if (x === 0 && y === 0 && state.mouseTarget && player) {
      const dx = state.mouseTarget.x - player.x;
      const dy = state.mouseTarget.y - player.y;
      if (Math.hypot(dx, dy) > 18) { const direction = normalize(dx, dy); x = direction.x; y = direction.y; }
      else state.mouseTarget = null;
    }
    const movement = normalize(x, y);
    if (x === 0 && y === 0) { movement.x = 0; movement.y = 0; }
    if (state.charging && match.phase === 'playing' && !match.paused) state.charge = Math.min(1, state.charge + dt * 0.82);
    const snapshot = {
      moveX: movement.x, moveY: movement.y,
      sprint: keys.has('shift') && Math.hypot(x, y) > 0,
      charge: state.charging ? state.charge : 0,
      shotReleased: state.shotReleased,
      releasedCharge: state.releasedCharge,
      passRequested: state.passRequested,
      passTargetId: state.passTargetId,
      activity: state.activity || x !== 0 || y !== 0 || keys.has('shift') || state.charging,
      menuAction: state.menuAction
    };
    state.shotReleased = false;
    state.passRequested = false;
    state.passTargetId = null;
    state.activity = false;
    state.menuAction = null;
    return snapshot;
  }

  function dispose() {
    if (state.disposed) return;
    state.disposed = true;
    window.removeEventListener('keydown', onKeyDown);
    window.removeEventListener('keyup', onKeyUp);
    window.removeEventListener('blur', onWindowBlur);
    canvas.removeEventListener('pointerdown', onMouseDown);
    canvas.removeEventListener('contextmenu', onContextMenu);
  }

  return { readInput, dispose, get charging() { return state.charging; } };
}

function normalizeKey(key) {
  return key.toLowerCase();
}

function canvasPoint(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return { x: (clientX - rect.left) * CANVAS.width / rect.width, y: (clientY - rect.top) * CANVAS.height / rect.height };
}

function canvasToField(point) {
  const viewport = getFieldViewport();
  const x = (point.x - viewport.x) / viewport.scale;
  const y = (point.y - viewport.y) / viewport.scale;
  if (x < 0 || y < 0 || x > FIELD.width || y > FIELD.height) return null;
  return { x: clamp(x, 0, FIELD.width), y: clamp(y, 0, FIELD.height) };
}

function findClickedTeammate(match, x, y) {
  let selected = null;
  let closest = 34;
  for (const player of match.teams[match.playerTeam].players.slice(1)) {
    const d = Math.hypot(player.x - x, player.y - y);
    if (d < closest) { selected = player; closest = d; }
  }
  return selected;
}

function handleMenuButton(match, id, audio) {
  if (id === 'amateur' || id === 'pro' || id === 'legend') {
    match.difficulty = id;
    return;
  }
  if (id === 'start' || id === 'replay') {
    startMatch(match, match.difficulty);
    audio?.play('start');
    return;
  }
  if (id === 'pauseResume') match.paused = false;
}
