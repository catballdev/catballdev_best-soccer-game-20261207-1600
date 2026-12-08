import { BALL, FIELD, PLAYER, clamp, normalize } from './config.js';
import { getPlayer, nearestPlayer, recordOut } from './model.js';

export function setPlayerIntent(player, x, y, sprint = false) {
  const direction = normalize(x, y);
  player.actionX = x === 0 && y === 0 ? 0 : direction.x;
  player.actionY = x === 0 && y === 0 ? 0 : direction.y;
  player.sprinting = Boolean(sprint);
}

export function movePlayer(player, dt) {
  const hasInput = Math.hypot(player.actionX, player.actionY) > 0.01;
  const canSprint = player.role !== 'keeper' && player.sprinting && player.stamina > 1 && hasInput && player.stumbleTimer <= 0;
  const owner = player.hasBall;
  const speedFactor = owner ? PLAYER.dribbleFactor : 1;
  const topSpeed = (canSprint ? PLAYER.sprintSpeed : player.role === 'keeper' ? PLAYER.keeperSpeed : PLAYER.maxSpeed) * speedFactor;
  const desiredX = player.actionX * topSpeed;
  const desiredY = player.actionY * topSpeed;
  const accel = hasInput ? PLAYER.acceleration : PLAYER.braking;
  player.vx = approach(player.vx, desiredX, accel * dt);
  player.vy = approach(player.vy, desiredY, accel * dt);
  const speed = Math.hypot(player.vx, player.vy);
  if (speed > topSpeed && speed > 0) {
    player.vx = player.vx / speed * topSpeed;
    player.vy = player.vy / speed * topSpeed;
  }
  if (player.stumbleTimer > 0) {
    player.stumbleTimer = Math.max(0, player.stumbleTimer - dt);
    player.vx *= Math.exp(-5 * dt);
    player.vy *= Math.exp(-5 * dt);
  }
  player.x = clamp(player.x + player.vx * dt, PLAYER.radius, FIELD.width - PLAYER.radius);
  player.y = clamp(player.y + player.vy * dt, PLAYER.radius, FIELD.height - PLAYER.radius);
  if (speed > 14) {
    player.facingX = player.vx / speed;
    player.facingY = player.vy / speed;
  }
  if (canSprint) player.stamina = Math.max(0, player.stamina - PLAYER.staminaDrain * dt);
  else player.stamina = Math.min(PLAYER.staminaMax, player.stamina + PLAYER.staminaRecover * dt);
  player.runPhase += (2.4 + Math.min(speed, PLAYER.sprintSpeed) / 28) * dt;
  player.stealCooldown = Math.max(0, player.stealCooldown - dt);
  player.kickCooldown = Math.max(0, player.kickCooldown - dt);
}

function approach(value, target, delta) {
  if (value < target) return Math.min(target, value + delta);
  return Math.max(target, value - delta);
}

export function updateBallPhysics(match, dt) {
  const ball = match.ball;
  const owner = getPlayer(match, ball.ownerId);
  if (owner) {
    const facing = normalize(owner.facingX || (owner.teamId === 0 ? 1 : -1), owner.facingY);
    ball.x = owner.x + facing.x * 20;
    ball.y = owner.y + facing.y * 20;
    ball.z = 2 + Math.max(0, Math.sin(owner.runPhase * 2)) * 1.5;
    ball.vx = owner.vx;
    ball.vy = owner.vy;
    ball.vz = 0;
    ball.spin += Math.hypot(owner.vx, owner.vy) * dt * 0.03;
    return;
  }
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  ball.z += ball.vz * dt;
  if (ball.z > 0 || ball.vz > 0) {
    ball.vz -= BALL.gravity * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 70) ball.vz = -ball.vz * 0.32;
      else ball.vz = 0;
    }
  }
  const decay = Math.pow(BALL.frictionPerSecond, dt);
  ball.vx *= decay;
  ball.vy *= decay;
  ball.spin += Math.hypot(ball.vx, ball.vy) * dt * 0.045;
  if (ball.z < BALL.crossbarHeight && ball.x > -FIELD.goalDepth && ball.x < FIELD.width + FIELD.goalDepth && Math.abs(ball.y - FIELD.height / 2) < FIELD.goalWidth / 2 + 8) {
    collideWithGoalFrame(ball);
  }
  collideBallWithPlayers(match);
}

function collideWithGoalFrame(ball) {
  const goalTop = FIELD.height / 2 - FIELD.goalWidth / 2;
  const goalBottom = FIELD.height / 2 + FIELD.goalWidth / 2;
  for (const y of [goalTop, goalBottom]) {
    const nearPostX = ball.x < FIELD.width / 2 ? 0 : FIELD.width;
    if (Math.abs(ball.x - nearPostX) < BALL.radius + 3 && Math.abs(ball.y - y) < BALL.radius + 3) {
      const dx = ball.x - nearPostX;
      const dy = ball.y - y;
      const n = normalize(dx, dy);
      ball.x = nearPostX + n.x * (BALL.radius + 3.5);
      ball.y = y + n.y * (BALL.radius + 3.5);
      const dot = ball.vx * n.x + ball.vy * n.y;
      ball.vx = (ball.vx - 2 * dot * n.x) * BALL.postBounce;
      ball.vy = (ball.vy - 2 * dot * n.y) * BALL.postBounce;
    }
  }
  const barX = ball.x < FIELD.width / 2 ? 0 : FIELD.width;
  const barY = FIELD.height / 2;
  if (Math.abs(ball.x - barX) < BALL.radius + 3 && Math.abs(ball.y - barY) < 4 && ball.z > BALL.crossbarHeight - 6) {
    ball.vx = -ball.vx * BALL.postBounce;
    ball.vy *= BALL.postBounce;
    ball.vz = Math.abs(ball.vz) * BALL.postBounce;
  }
}

function collideBallWithPlayers(match) {
  const ball = match.ball;
  if (ball.z > 15) return;
  for (const team of match.teams) {
    for (const player of team.players) {
      if (player.id === ball.ownerId) continue;
      const dx = ball.x - player.x;
      const dy = ball.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > PLAYER.radius + BALL.radius || d < 0.001) continue;
      const nx = dx / d;
      const ny = dy / d;
      ball.x = player.x + nx * (PLAYER.radius + BALL.radius + 0.5);
      ball.y = player.y + ny * (PLAYER.radius + BALL.radius + 0.5);
      const toward = ball.vx * nx + ball.vy * ny;
      if (toward < 0) {
        ball.vx -= (1 + BALL.wallBounce) * toward * nx;
        ball.vy -= (1 + BALL.wallBounce) * toward * ny;
      }
      if (Math.hypot(ball.vx, ball.vy) < 105) {
        ball.ownerId = player.id;
        ball.lastTouchId = player.id;
        ball.lastTeamId = player.teamId;
        player.hasBall = true;
      }
    }
  }
}

export function resolvePlayerCollisions(match) {
  const allPlayers = match.teams.flatMap(team => team.players);
  for (let i = 0; i < allPlayers.length; i += 1) {
    for (let j = i + 1; j < allPlayers.length; j += 1) {
      const a = allPlayers[i];
      const b = allPlayers[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const minDistance = PLAYER.radius * 1.55;
      if (d >= minDistance || d < 0.001) continue;
      const overlap = (minDistance - d) * 0.5;
      const nx = dx / d;
      const ny = dy / d;
      a.x = clamp(a.x - nx * overlap, PLAYER.radius, FIELD.width - PLAYER.radius);
      a.y = clamp(a.y - ny * overlap, PLAYER.radius, FIELD.height - PLAYER.radius);
      b.x = clamp(b.x + nx * overlap, PLAYER.radius, FIELD.width - PLAYER.radius);
      b.y = clamp(b.y + ny * overlap, PLAYER.radius, FIELD.height - PLAYER.radius);
      const relative = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (relative < 0) {
        const impulse = relative * 0.24;
        a.vx += nx * impulse;
        a.vy += ny * impulse;
        b.vx -= nx * impulse;
        b.vy -= ny * impulse;
      }
    }
  }
}

export function tryControlBall(match) {
  const ball = match.ball;
  if (ball.z > 20) return null;
  if (ball.ownerId !== null) {
    const owner = getPlayer(match, ball.ownerId);
    if (owner) owner.hasBall = true;
    return owner;
  }
  let closest = null;
  let closestDistance = Infinity;
  for (const team of match.teams) {
    for (const player of team.players) {
      const reach = player.role === 'keeper' ? BALL.controlReach + 8 : BALL.controlReach;
      const d = Math.hypot(player.x - ball.x, player.y - ball.y);
      if (d <= reach && d < closestDistance && player.kickCooldown <= 0) {
        closest = player;
        closestDistance = d;
      }
    }
  }
  if (closest) {
    ball.ownerId = closest.id;
    ball.lastTouchId = closest.id;
    ball.lastTeamId = closest.teamId;
    closest.hasBall = true;
    closest.facingX = closest.teamId === 0 ? 1 : -1;
    return closest;
  }
  return null;
}

export function attemptSteal(match, player, random) {
  const owner = getPlayer(match, match.ball.ownerId);
  if (!owner || owner.teamId === player.teamId || player.stealCooldown > 0 || player.stumbleTimer > 0) return false;
  const d = Math.hypot(player.x - owner.x, player.y - owner.y);
  if (d > PLAYER.tackleReach) return false;
  const chance = clamp(0.22 + (PLAYER.tackleReach - d) / 42 + (player.stamina / 100) * 0.16, 0.12, 0.62);
  player.stealCooldown = PLAYER.stealCooldown;
  if (random() < chance) {
    owner.hasBall = false;
    owner.stumbleTimer = 0.18;
    match.ball.ownerId = player.id;
    match.ball.lastTouchId = player.id;
    match.ball.lastTeamId = player.teamId;
    player.hasBall = true;
    player.stats.tackles += 1;
    player.facingX = player.teamId === 0 ? 1 : -1;
    return true;
  }
  player.stumbleTimer = 0.42;
  return false;
}

export function releaseBall(match, player, targetX, targetY, options = {}) {
  if (!player || match.ball.ownerId !== player.id) return false;
  const ball = match.ball;
  const direction = normalize(targetX - ball.x, targetY - ball.y);
  const charge = clamp(options.charge ?? 0.45, 0, 1);
  const shot = Boolean(options.shot);
  player.hasBall = false;
  player.kickCooldown = 0.24;
  ball.ownerId = null;
  ball.lastTouchId = player.id;
  ball.lastTeamId = player.teamId;
  if (options.pass) {
    ball.lastPasserId = player.id;
    ball.lastPassTime = match.elapsed;
  }
  ball.flight = shot || Boolean(options.pass);
  if (shot) {
    const speed = BALL.shotMinSpeed + (BALL.shotMaxSpeed - BALL.shotMinSpeed) * charge;
    const aimError = options.aimError ?? 0;
    const angle = Math.atan2(direction.y, direction.x) + (options.errorSign ?? 1) * aimError;
    ball.vx = Math.cos(angle) * speed;
    ball.vy = Math.sin(angle) * speed;
    ball.vz = 110 + charge * 105;
    ball.spin += charge * 2.2;
  } else {
    const speed = options.pass ? BALL.passSpeed : BALL.passSpeed * 0.82;
    ball.vx = direction.x * speed + player.vx * 0.22;
    ball.vy = direction.y * speed + player.vy * 0.22;
    ball.vz = options.pass ? 9 : 0;
    ball.spin += 1.3;
  }
  return true;
}

export function restartBallFromOut(match) {
  const ball = match.ball;
  const lastTeam = ball.lastTeamId;
  const restartTeam = lastTeam === null ? (ball.x < FIELD.width / 2 ? 0 : 1) : 1 - lastTeam;
  const y = clamp(ball.y, 28, FIELD.height - 28);
  const x = clamp(ball.x, 28, FIELD.width - 28);
  const receiver = nearestPlayer(match, x, y, restartTeam, false);
  for (const team of match.teams) for (const player of team.players) player.hasBall = false;
  ball.x = receiver.x;
  ball.y = receiver.y;
  ball.vx = 0;
  ball.vy = 0;
  ball.vz = 0;
  ball.z = 0;
  ball.ownerId = receiver.id;
  ball.lastTouchId = receiver.id;
  ball.lastTeamId = restartTeam;
  ball.lastPasserId = null;
  ball.lastPassTime = -Infinity;
  receiver.hasBall = true;
  recordOut(match, restartTeam === 0 ? '霓虹海豚重新開球' : '午夜狐狸重新開球');
  return restartTeam;
}

export function clearBallOwner(match) {
  for (const team of match.teams) for (const player of team.players) player.hasBall = false;
  match.ball.ownerId = null;
}
