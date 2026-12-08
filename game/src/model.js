import { FIELD, FORMATIONS, MATCH, PLAYER, clamp } from './config.js';
import { createRandom, randomInt } from './rng.js';

const ROSTERS = [
  ['Tide', 'Coral', 'Wave', 'Skipper', 'Mako'],
  ['Vesper', 'Fable', 'Ember', 'Sable', 'Pip']
];

function makePlayer(teamId, index, x, y, role) {
  const team = teamId;
  const name = ROSTERS[team][index];
  return {
    id: teamId * 5 + index, teamId, index, name, role,
    x, y, vx: 0, vy: 0, facingX: teamId === 0 ? 1 : -1, facingY: 0,
    stamina: PLAYER.staminaMax, actionX: 0, actionY: 0,
    decisionTimer: 0, reactionTimer: 0, roleTask: 'hold', taskX: x, taskY: y,
    stealCooldown: 0, tackleTimer: 0, stumbleTimer: 0, kickCooldown: 0,
    runPhase: index * 0.9, selected: false, sprinting: false, hasBall: false,
    stats: { goals: 0, assists: 0, passes: 0, tackles: 0, saves: 0, rating: 6.0 }
  };
}

function positionFor(teamId, index) {
  const formation = FORMATIONS[index];
  return { x: teamId === 0 ? formation.x : FIELD.width - formation.x, y: formation.y };
}

export function createMatch(seed = 1) {
  const random = createRandom(seed);
  const teams = [0, 1].map(teamId => ({
    id: teamId, score: 0, name: teamId === 0 ? '霓虹海豚' : '午夜狐狸',
    players: FORMATIONS.map((formation, index) => {
      const point = positionFor(teamId, index);
      return makePlayer(teamId, index, point.x, point.y, formation.role);
    })
  }));
  const match = {
    seed: seed >>> 0, random, teams, phase: 'start', elapsed: 0,
    remaining: MATCH.duration, kickoffTimer: 0, goalTimer: 0, outTimer: 0,
    scores: [0, 0], goalLog: [], bestPlayerId: null,
    ball: { x: FIELD.width / 2, y: FIELD.height / 2, vx: 0, vy: 0, z: 0, vz: 0, spin: 0, ownerId: null, lastTouchId: null, lastTeamId: null, lastPasserId: null, lastPassTime: -Infinity, flight: false },
    particles: [], ambience: 0.15, crowdPeak: 0, outMessage: '',
    playerTeam: 0, difficulty: 'pro', paused: false, inputQuiet: 0,
    goalScorerId: null, goalTeamId: null, celebrationSeed: randomInt(random, 0, 0x7fffffff),
    aiControl: false, kickoffTeamId: 0, passFlash: 0
  };
  arrangeKickoff(match, 0, true);
  return match;
}

export function getPlayer(match, playerId) {
  if (playerId === null || playerId === undefined) return null;
  return match.teams[Math.floor(playerId / 5)]?.players[playerId % 5] ?? null;
}

export function arrangeKickoff(match, kickoffTeamId = 0, initial = false) {
  match.kickoffTeamId = kickoffTeamId;
  for (const team of match.teams) {
    for (let index = 0; index < team.players.length; index += 1) {
      const player = team.players[index];
      const base = positionFor(team.id, index);
      player.x = base.x;
      player.y = base.y;
      player.vx = 0;
      player.vy = 0;
      player.actionX = 0;
      player.actionY = 0;
      player.hasBall = false;
      player.roleTask = 'hold';
      if (team.id !== kickoffTeamId && index > 0) {
        player.x = team.id === 0 ? Math.min(base.x, FIELD.width / 2 - 20) : Math.max(base.x, FIELD.width / 2 + 20);
      }
    }
  }
  const ball = match.ball;
  ball.x = FIELD.width / 2;
  ball.y = FIELD.height / 2;
  ball.vx = 0;
  ball.vy = 0;
  ball.z = 0;
  ball.vz = 0;
  ball.flight = false;
  ball.ownerId = null;
  ball.lastTouchId = null;
  ball.lastTeamId = null;
  ball.lastPasserId = null;
  ball.lastPassTime = -Infinity;
  const kickoffPlayer = match.teams[kickoffTeamId].players[3];
  kickoffPlayer.x = FIELD.width / 2 - (kickoffTeamId === 0 ? 22 : -22);
  kickoffPlayer.y = FIELD.height / 2;
  match.kickoffTimer = initial ? 0 : MATCH.kickoffPause;
  match.outMessage = '';
  updateBestPlayer(match);
}

export function startMatch(match, difficulty = 'pro') {
  match.difficulty = difficulty;
  match.phase = 'playing';
  match.paused = false;
  match.aiControl = false;
  match.inputQuiet = 0;
  match.elapsed = 0;
  match.remaining = MATCH.duration;
  match.scores = [0, 0];
  match.goalLog.length = 0;
  match.teams.forEach(team => team.players.forEach(player => {
    player.stats = { goals: 0, assists: 0, passes: 0, tackles: 0, saves: 0, rating: 6.0 };
    player.stamina = PLAYER.staminaMax;
  }));
  arrangeKickoff(match, 0, true);
}

export function setMatchPhase(match, phase) {
  match.phase = phase;
  match.paused = false;
}

export function checkGoalCrossing(match) {
  if (match.phase !== 'playing') return null;
  const ball = match.ball;
  const left = ball.x + 1 < -ballRadius(match);
  const right = ball.x - 1 > FIELD.width + ballRadius(match);
  const withinPosts = Math.abs(ball.y - FIELD.height / 2) <= FIELD.goalWidth / 2 - 2;
  if ((left || right) && withinPosts && ball.z <= 26) {
    const scoringTeam = left ? 1 : 0;
    const scorer = getPlayer(match, ball.lastTouchId);
    const shooter = scorer?.teamId === scoringTeam ? scorer : null;
    registerGoal(match, scoringTeam, shooter?.id ?? null);
    return { type: 'goal', teamId: scoringTeam, scorerId: shooter?.id ?? null };
  }
  if (left || right) return { type: 'high-out', side: left ? 'left' : 'right' };
  return null;
}

function ballRadius(match) {
  return match.ball.radius ?? 9;
}

export function registerGoal(match, teamId, scorerId = null, assistId = null) {
  if (match.phase !== 'playing') return false;
  match.scores[teamId] += 1;
  match.teams[teamId].score = match.scores[teamId];
  const scorer = getPlayer(match, scorerId);
  const helper = getPlayer(match, assistId);
  if (scorer) scorer.stats.goals += 1;
  if (helper && helper.id !== scorerId) helper.stats.assists += 1;
  match.goalLog.push({ teamId, scorerId, scorerName: scorer?.name ?? '無名球員', assistId: helper?.id ?? null, seconds: Math.max(0, Math.floor(match.elapsed)) });
  match.phase = 'goal';
  match.goalTimer = MATCH.goalPause;
  match.goalScorerId = scorerId;
  match.goalTeamId = teamId;
  for (const team of match.teams) for (const player of team.players) player.hasBall = false;
  match.ball.ownerId = null;
  match.ball.vx = 0;
  match.ball.vy = 0;
  match.ball.vz = 0;
  match.particles.length = 0;
  for (let i = 0; i < 56; i += 1) {
    const angle = match.random() * Math.PI * 2;
    const speed = 80 + match.random() * 320;
    match.particles.push({ x: match.ball.x, y: match.ball.y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1.2 + match.random() * 1.2, maxLife: 2.4, size: 2 + match.random() * 5, colorIndex: i % 3 });
  }
  updateBestPlayer(match);
  return true;
}

export function registerAssistCandidate(match, playerId) {
  const player = getPlayer(match, playerId);
  if (player) player.stats.passes += 1;
}

export function updateBestPlayer(match) {
  let best = null;
  for (const team of match.teams) {
    for (const player of team.players) {
      const stats = player.stats;
      stats.rating = clamp(6 + stats.goals * 1.1 + stats.assists * 0.65 + stats.tackles * 0.12 + stats.saves * 0.24 + stats.passes * 0.025, 6, 10);
      if (!best || stats.rating > best.stats.rating || (stats.rating === best.stats.rating && stats.goals > best.stats.goals)) best = player;
    }
  }
  match.bestPlayerId = best?.id ?? null;
  return best;
}

export function advanceMatch(match, dt) {
  updateParticles(match, dt);
  if (match.paused) return;
  if (match.phase === 'goal') {
    match.goalTimer = Math.max(0, match.goalTimer - dt);
    if (match.goalTimer === 0) {
      const concedingTeam = match.goalTeamId === 0 ? 1 : 0;
      arrangeKickoff(match, concedingTeam, false);
      match.phase = 'playing';
    }
    return;
  }
  if (match.phase !== 'playing') return;
  if (match.kickoffTimer > 0) {
    match.kickoffTimer = Math.max(0, match.kickoffTimer - dt);
    if (match.kickoffTimer === 0 && match.ball.ownerId === null) {
      const kickoffPlayer = match.teams[match.kickoffTeamId].players[3];
      if (Math.hypot(kickoffPlayer.x - match.ball.x, kickoffPlayer.y - match.ball.y) < 45) {
        match.ball.ownerId = kickoffPlayer.id;
        kickoffPlayer.hasBall = true;
      }
    }
  }
  match.elapsed += dt;
  match.remaining = Math.max(0, MATCH.duration - match.elapsed);
  match.ambience = clamp(0.17 + (match.scores[0] + match.scores[1]) * 0.08 + (1 - match.remaining / MATCH.duration) * 0.25, 0.1, 0.7);
  if (match.remaining <= 0) {
    match.phase = 'end';
    match.remaining = 0;
    match.paused = false;
    updateBestPlayer(match);
  }
  match.outTimer = Math.max(0, match.outTimer - dt);
  match.passFlash = Math.max(0, match.passFlash - dt);
}

function updateParticles(match, dt) {
  for (let i = match.particles.length - 1; i >= 0; i -= 1) {
    const particle = match.particles[i];
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vx *= Math.exp(-1.4 * dt);
    particle.vy *= Math.exp(-1.4 * dt);
    particle.life -= dt;
    if (particle.life <= 0) match.particles.splice(i, 1);
  }
}

export function recordOut(match, message) {
  match.outMessage = message;
  match.outTimer = MATCH.outPause;
}

export function currentPossession(match) {
  const owner = getPlayer(match, match.ball.ownerId);
  return owner ? owner.teamId : match.ball.lastTeamId;
}

export function nearestPlayer(match, x, y, teamId, excludeKeeper = false) {
  let nearest = null;
  let bestDistance = Infinity;
  for (const player of match.teams[teamId].players) {
    if (excludeKeeper && player.role === 'keeper') continue;
    const distance = Math.hypot(player.x - x, player.y - y);
    if (distance < bestDistance) { nearest = player; bestDistance = distance; }
  }
  return nearest;
}
