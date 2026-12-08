import { BALL, CANVAS, FIELD, MATCH, TEAMS, clamp, distance, normalize } from './config.js';
import { createMatch, advanceMatch, getPlayer, registerGoal, startMatch, updateBestPlayer } from './model.js';
import { updateAI } from './ai.js';
import { attemptSteal, movePlayer, releaseBall, resolvePlayerCollisions, restartBallFromOut, setPlayerIntent, tryControlBall, updateBallPhysics } from './physics.js';
import { renderGame } from './render.js';
import { drawHUD } from './hud.js';
import { createAudioEngine } from './audio.js';
import { createInput } from './input.js';

const canvas = document.querySelector('#game-canvas');
const context = canvas.getContext('2d', { alpha: false });
const query = new URLSearchParams(window.location.search);
const seedValue = Number(query.get('seed'));
const seed = Number.isFinite(seedValue) ? seedValue >>> 0 : 20261208;
const shotMode = ['start', 'play', 'goal', 'end'].includes(query.get('shot')) ? query.get('shot') : null;
const match = createMatch(seed);
const audio = createAudioEngine();
match.shotMode = Boolean(shotMode);
match.userControlledId = null;
if (shotMode) prepareScreenshotScene(match, shotMode);
const input = createInput(canvas, match, audio);
let accumulator = 0;
let previousTime = performance.now();
let previousPhase = match.phase;
let chargeForHud = 0;

function animationFrame(now) {
  const frameSeconds = Math.min(0.25, Math.max(0, (now - previousTime) / 1000));
  previousTime = now;
  if (!match.shotMode) {
    accumulator += frameSeconds;
    while (accumulator >= MATCH.fixedStep) {
      fixedUpdate(MATCH.fixedStep);
      accumulator -= MATCH.fixedStep;
    }
  }
  const controlledPlayerId = match.shotMode ? sceneControlledPlayer(match) : match.userControlledId;
  renderGame(context, match, { controlledPlayerId });
  drawHUD(context, match, { controlledPlayerId, charge: chargeForHud });
  requestAnimationFrame(animationFrame);
}

function fixedUpdate(dt) {
  const controlled = chooseControlledPlayer(match);
  match.userControlledId = match.aiControl ? null : controlled?.id ?? null;
  const command = input.readInput(dt, controlled);
  if (match.phase === 'playing' && !match.paused) {
    if (command.activity) {
      match.inputQuiet = 0;
      match.aiControl = false;
    } else if (!match.aiControl) {
      match.inputQuiet += dt;
      if (match.inputQuiet >= MATCH.demoAfter) match.aiControl = true;
    }
  }
  const humanId = match.aiControl ? null : controlled?.id ?? null;
  match.userControlledId = humanId;
  chargeForHud = command.charge;
  if (match.phase === 'playing' && !match.paused) {
    updateAI(match, dt, humanId);
    const humanPlayer = getPlayer(match, humanId);
    if (humanPlayer) {
      setPlayerIntent(humanPlayer, command.moveX, command.moveY, command.sprint);
      if (command.passRequested) attemptHumanPass(match, humanPlayer, command.passTargetId);
      if (command.shotReleased && match.ball.ownerId === humanPlayer.id) attemptHumanShot(match, humanPlayer, command.releasedCharge);
    }
    playQueuedAction(match);
    for (const team of match.teams) for (const player of team.players) movePlayer(player, dt);
    resolvePlayerCollisions(match);
    attemptNearbySteals(match);
    tryControlBall(match);
    updateBallPhysics(match, dt);
    const crossing = checkGoalState();
    if (crossing?.type === 'high-out') restartBallFromOut(match);
    else if (ballOutside(match)) restartBallFromOut(match);
  }
  advanceMatch(match, dt);
  if (previousPhase !== match.phase) {
    if (match.phase === 'end') audio.play('end');
    if (match.phase === 'goal') audio.play('goal');
    previousPhase = match.phase;
  }
  audio.setAmbience(match.ambience);
  selectVisualPlayers(match, humanId);
}

function checkGoalState() {
  const ball = match.ball;
  const left = ball.x + BALL.radius < 0;
  const right = ball.x - BALL.radius > FIELD.width;
  if (!left && !right) return null;
  const betweenPosts = Math.abs(ball.y - FIELD.height / 2) < FIELD.goalWidth / 2 - BALL.radius * 0.2;
  if (betweenPosts && ball.z <= BALL.crossbarHeight) {
    const scoringTeam = left ? 1 : 0;
    const shooter = getPlayer(match, ball.lastTouchId);
    const scorerId = shooter?.teamId === scoringTeam ? shooter.id : null;
    const passer = getPlayer(match, ball.lastPasserId);
    const assistId = passer?.teamId === scoringTeam && match.elapsed - ball.lastPassTime <= 10 ? passer.id : null;
    registerGoal(match, scoringTeam, scorerId, assistId);
    return { type: 'goal', teamId: scoringTeam };
  }
  return { type: 'high-out' };
}

function ballOutside(state) {
  const ball = state.ball;
  return ball.y < -BALL.radius || ball.y > FIELD.height + BALL.radius || ball.x < -FIELD.goalDepth - BALL.radius || ball.x > FIELD.width + FIELD.goalDepth + BALL.radius;
}

function chooseControlledPlayer(state) {
  if (state.aiControl) return null;
  const possession = getPlayer(state, state.ball.ownerId);
  if (possession?.teamId === state.playerTeam && possession.role !== 'keeper') return possession;
  let nearest = null;
  let best = Infinity;
  for (const player of state.teams[state.playerTeam].players.slice(1)) {
    const d = distance(player.x, player.y, state.ball.x, state.ball.y);
    if (d < best) { best = d; nearest = player; }
  }
  return nearest;
}

function selectVisualPlayers(state, controlledId) {
  for (const team of state.teams) for (const player of team.players) player.selected = player.id === controlledId;
}

function attemptHumanShot(state, player, charge) {
  let direction;
  if (Math.hypot(player.actionX, player.actionY) > 0.2) direction = normalize(player.actionX, player.actionY);
  else if (Math.hypot(player.vx, player.vy) > 70) direction = normalize(player.vx, player.vy);
  else {
    const directionX = player.teamId === 0 ? 1 : -1;
    const correctionY = clamp((FIELD.height / 2 - player.y) * 0.14, -58, 58);
    direction = normalize(directionX, correctionY / 150);
  }
  releaseBall(state, player, state.ball.x + direction.x * 500, state.ball.y + direction.y * 500, { shot: true, charge, aimError: 0 });
  state.lastAction = { type: 'shot', playerId: player.id, strength: charge };
}

function attemptHumanPass(state, passer, targetId) {
  if (state.ball.ownerId !== passer.id) return;
  let receiver = getPlayer(state, targetId);
  if (!receiver || receiver.teamId !== passer.teamId || receiver.id === passer.id) receiver = bestPassTarget(state, passer);
  if (!receiver) return;
  const lead = 0.25;
  releaseBall(state, passer, receiver.x + receiver.vx * lead, receiver.y + receiver.vy * lead, { pass: true });
  state.lastAction = { type: 'pass', playerId: passer.id };
}

function bestPassTarget(state, passer) {
  let best = null;
  let bestValue = -Infinity;
  const direction = passer.teamId === 0 ? 1 : -1;
  for (const receiver of state.teams[passer.teamId].players) {
    if (receiver.id === passer.id || receiver.role === 'keeper') continue;
    let nearest = FIELD.width;
    for (const opponent of state.teams[1 - passer.teamId].players) nearest = Math.min(nearest, distance(receiver.x, receiver.y, opponent.x, opponent.y));
    const advance = (receiver.x - passer.x) * direction;
    const value = advance * 0.003 + Math.min(nearest, 180) * 0.004 - distance(passer.x, passer.y, receiver.x, receiver.y) * 0.0007;
    if (value > bestValue) { best = receiver; bestValue = value; }
  }
  return best;
}

function attemptNearbySteals(state) {
  const owner = getPlayer(state, state.ball.ownerId);
  if (!owner) return;
  for (const player of state.teams[1 - owner.teamId].players) {
    if (distance(player.x, player.y, owner.x, owner.y) <= 27 && player.stealCooldown <= 0) {
      if (attemptSteal(state, player, state.random)) break;
    }
  }
}

function playQueuedAction(state) {
  if (!state.lastAction) return;
  const { type, strength = 0.55 } = state.lastAction;
  audio.play(type === 'shot' ? 'kick' : 'pass', strength);
  state.lastAction = null;
}

function prepareScreenshotScene(state, mode) {
  state.shotMode = true;
  state.paused = false;
  state.aiControl = false;
  state.playerTeam = 0;
  if (mode === 'start') return;
  state.phase = mode === 'end' ? 'end' : 'playing';
  state.elapsed = mode === 'end' ? 120 : mode === 'goal' ? 43 : 45;
  state.remaining = mode === 'end' ? 0 : mode === 'goal' ? 77 : 75;
  state.scores = [0, 0];
  state.teams[0].score = 0;
  state.teams[1].score = 0;
  placeScreenshotPlayers(state, mode);
  if (mode === 'play') {
    state.phase = 'playing';
    state.scores = [1, 0];
    state.teams[0].score = 1;
    state.ball.ownerId = 4;
    state.ball.lastTouchId = 4;
    state.ball.lastTeamId = 0;
    state.teams[0].players[4].hasBall = true;
    state.ball.x = state.teams[0].players[4].x + 20;
    state.ball.y = state.teams[0].players[4].y;
    state.userControlledId = 4;
  } else if (mode === 'goal') {
    state.phase = 'playing';
    state.ball.x = FIELD.width + 10;
    state.ball.y = FIELD.height / 2;
    state.ball.lastTouchId = 4;
    state.ball.lastTeamId = 0;
    registerGoal(state, 0, 4, 3);
    state.userControlledId = 4;
    state.goalTimer = 1.65;
  } else {
    state.phase = 'end';
    state.scores = [3, 2];
    state.teams[0].score = 3;
    state.teams[1].score = 2;
    const goals = [
      { teamId: 0, scorerId: 4, scorerName: 'Mako', seconds: 18 },
      { teamId: 1, scorerId: 7, scorerName: 'Ember', seconds: 32 },
      { teamId: 0, scorerId: 3, scorerName: 'Skipper', seconds: 56 },
      { teamId: 1, scorerId: 8, scorerName: 'Sable', seconds: 81 },
      { teamId: 0, scorerId: 4, scorerName: 'Mako', seconds: 103 }
    ];
    state.goalLog = goals;
    getPlayer(state, 4).stats.goals = 2;
    getPlayer(state, 3).stats.goals = 1;
    getPlayer(state, 7).stats.goals = 1;
    getPlayer(state, 8).stats.goals = 1;
    getPlayer(state, 3).stats.assists = 1;
    updateBestPlayer(state);
  }
}

function placeScreenshotPlayers(state, mode) {
  const teamZero = [
    [32, 340], [245, 210], [295, 505], [687, 265], [mode === 'goal' ? 1008 : 854, mode === 'goal' ? 350 : 340]
  ];
  const teamOne = [
    [1018, 350], [858, 235], [885, 490], [700, 207], [718, 455]
  ];
  for (let teamId = 0; teamId < 2; teamId += 1) {
    const positions = teamId === 0 ? teamZero : teamOne;
    for (let index = 0; index < 5; index += 1) {
      const player = state.teams[teamId].players[index];
      [player.x, player.y] = positions[index];
      player.vx = 0;
      player.vy = 0;
      player.hasBall = false;
      player.facingX = teamId === 0 ? 1 : -1;
      player.facingY = 0;
      player.stamina = 70 + index * 5;
    }
  }
  if (mode === 'goal') {
    state.teams[0].players[1].x = 968; state.teams[0].players[1].y = 274;
    state.teams[0].players[2].x = 942; state.teams[0].players[2].y = 444;
    state.teams[1].players[1].x = 920; state.teams[1].players[1].y = 270;
    state.teams[1].players[2].x = 920; state.teams[1].players[2].y = 416;
    state.teams[0].players[4].hasBall = true;
  }
}

function sceneControlledPlayer(state) {
  return state.userControlledId ?? (state.phase === 'start' ? null : 4);
}

requestAnimationFrame(animationFrame);
