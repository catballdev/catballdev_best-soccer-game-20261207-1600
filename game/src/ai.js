import { AI_LEVELS, BALL, FIELD, PLAYER, clamp, distance, normalize } from './config.js';
import { getPlayer } from './model.js';
import { releaseBall, setPlayerIntent } from './physics.js';

function attackDirection(teamId) {
  return teamId === 0 ? 1 : -1;
}

function ownGoalX(teamId) {
  return teamId === 0 ? 0 : FIELD.width;
}

function targetGoalX(teamId) {
  return teamId === 0 ? FIELD.width : 0;
}

function formationAnchor(teamId, playerIndex) {
  const anchors = [
    { x: 42, y: 340 }, { x: 230, y: 205 }, { x: 230, y: 475 },
    { x: 390, y: 285 }, { x: 390, y: 395 }
  ];
  const point = anchors[playerIndex];
  return { x: teamId === 0 ? point.x : FIELD.width - point.x, y: point.y };
}

function addNoise(match, value, amount) {
  return value + (match.random() * 2 - 1) * amount;
}

function goalkeeperTarget(match, player, threat) {
  const direction = attackDirection(player.teamId);
  const ownX = ownGoalX(player.teamId);
  const ball = match.ball;
  const ballY = ball.y + ball.vy * 0.18;
  const distanceToGoal = Math.abs(ball.x - ownX);
  const angleFactor = clamp((300 - distanceToGoal) / 300, 0, 1);
  const targetY = clamp(ballY, FIELD.height / 2 - FIELD.goalWidth * 0.48, FIELD.height / 2 + FIELD.goalWidth * 0.48);
  const targetX = ownX + direction * (12 + angleFactor * 44);
  if (threat && distanceToGoal < 280 && Math.abs(ball.y - player.y) > 18) {
    player.diveTimer = Math.max(player.diveTimer ?? 0, 0.36);
    player.diveDirection = Math.sign(ball.y - player.y);
  }
  if (player.diveTimer > 0) {
    player.diveTimer = Math.max(0, player.diveTimer - 1 / 60);
    const diveY = player.y + (player.diveDirection || 0) * 76;
    return { x: targetX, y: clamp(diveY, FIELD.height / 2 - 85, FIELD.height / 2 + 85), sprint: true };
  }
  return { x: targetX, y: targetY, sprint: distance(player.x, player.y, targetX, targetY) > 40 };
}

export function estimateShotUtility(match, player) {
  const goalX = targetGoalX(player.teamId);
  const direction = attackDirection(player.teamId);
  const dx = Math.abs(goalX - player.x);
  const targetY = FIELD.height / 2;
  const angleOpen = clamp(1 - Math.abs(player.y - targetY) / 430, 0.18, 1);
  const range = clamp(1 - Math.max(0, dx - 95) / 650, 0.04, 0.96);
  let utility = range * (0.52 + angleOpen * 0.48);
  const goalkeeper = match.teams[1 - player.teamId].players[0];
  const keeperDistance = distance(goalX, goalkeeper.y, goalX, player.y);
  utility *= 0.82 + clamp(keeperDistance / 210, 0, 0.25);
  const fromX = player.x;
  const fromY = player.y;
  const deltaX = goalX - fromX;
  const deltaY = targetY - fromY;
  for (const opponent of match.teams[1 - player.teamId].players.slice(1)) {
    const along = clamp(((opponent.x - fromX) * deltaX + (opponent.y - fromY) * deltaY) / (deltaX * deltaX + deltaY * deltaY || 1), 0, 1);
    const nearestX = fromX + deltaX * along;
    const nearestY = fromY + deltaY * along;
    const blockerDistance = distance(nearestX, nearestY, opponent.x, opponent.y);
    if (along > 0.08 && along < 0.91 && blockerDistance < 46) utility *= 0.72;
  }
  utility += direction * 0.001 * (FIELD.width / 2 - player.x);
  return clamp(utility, 0.02, 1.2);
}

export function estimatePassUtility(match, passer, receiver) {
  const direction = attackDirection(passer.teamId);
  const forwardGain = (receiver.x - passer.x) * direction;
  const receiverOpenSpace = nearestOpponentDistance(match, receiver, passer.teamId);
  const laneSafety = passLaneSafety(match, passer, receiver);
  const progression = clamp((forwardGain + 100) / 360, 0.12, 1.1);
  const space = clamp(receiverOpenSpace / 150, 0.16, 1.1);
  const goalProximity = clamp(1 - Math.abs(targetGoalX(passer.teamId) - receiver.x) / FIELD.width, 0, 0.42);
  const angleValue = clamp(1 - Math.abs(receiver.y - FIELD.height / 2) / (FIELD.height * 0.75), 0.42, 1);
  return (0.32 + progression * 0.28 + space * 0.28 + goalProximity * 0.28) * laneSafety * angleValue;
}

function nearestOpponentDistance(match, player, ownTeamId) {
  let closest = FIELD.width;
  for (const opponent of match.teams[1 - ownTeamId].players) closest = Math.min(closest, distance(player.x, player.y, opponent.x, opponent.y));
  return closest;
}

function passLaneSafety(match, passer, receiver) {
  let safety = 1;
  const dx = receiver.x - passer.x;
  const dy = receiver.y - passer.y;
  const lengthSquared = dx * dx + dy * dy || 1;
  for (const defender of match.teams[1 - passer.teamId].players) {
    const projection = clamp(((defender.x - passer.x) * dx + (defender.y - passer.y) * dy) / lengthSquared, 0, 1);
    const px = passer.x + dx * projection;
    const py = passer.y + dy * projection;
    const gap = distance(px, py, defender.x, defender.y);
    if (projection > 0.12 && projection < 0.92 && gap < 70) safety *= 0.52 + gap / 150;
  }
  return clamp(safety, 0.2, 1);
}

function choosePass(match, player, settings) {
  let best = null;
  let bestUtility = 0;
  for (const receiver of match.teams[player.teamId].players) {
    if (receiver.id === player.id || receiver.role === 'keeper') continue;
    const utility = addNoise(match, estimatePassUtility(match, player, receiver), settings.noise * 0.42);
    if (utility > bestUtility) { best = receiver; bestUtility = utility; }
  }
  return best ? { receiver: best, utility: bestUtility } : null;
}

function chooseDribbleTarget(match, player) {
  const goalX = targetGoalX(player.teamId);
  const direction = attackDirection(player.teamId);
  const candidates = [-1, -0.55, 0, 0.55, 1].map(offset => ({ x: player.x + direction * 170, y: clamp(player.y + offset * 155, 36, FIELD.height - 36) }));
  let best = candidates[2];
  let bestValue = -Infinity;
  for (const candidate of candidates) {
    let crowdPenalty = 0;
    for (const opponent of match.teams[1 - player.teamId].players.slice(1)) {
      const d = distance(candidate.x, candidate.y, opponent.x, opponent.y);
      crowdPenalty += 125 / Math.max(25, d);
    }
    const forward = (candidate.x - player.x) * direction;
    const centerBias = Math.abs(candidate.y - FIELD.height / 2) / 900;
    const value = forward / 170 - crowdPenalty - centerBias + (match.random() - 0.5) * 0.1;
    if (value > bestValue) { best = candidate; bestValue = value; }
  }
  return { x: clamp(best.x, 40, FIELD.width - 40), y: best.y, sprint: true, goalX };
}

function decidePossession(match, player, settings) {
  const shotUtility = addNoise(match, estimateShotUtility(match, player), settings.noise * 0.35);
  const pass = choosePass(match, player, settings);
  const dribbleUtility = addNoise(match, 0.46 + (player.stamina / 100) * 0.12, settings.noise * 0.45);
  const keepUtility = 0.22 + player.stamina / 100 * 0.08;
  const bestAction = Math.max(shotUtility, pass?.utility ?? 0, dribbleUtility, keepUtility);
  if (shotUtility === bestAction && shotUtility > 0.59) {
    const goalX = targetGoalX(player.teamId);
    const goalkeeper = match.teams[1 - player.teamId].players[0];
    const aimY = clamp(FIELD.height / 2 + (FIELD.height / 2 - goalkeeper.y) * 0.6, FIELD.height / 2 - 58, FIELD.height / 2 + 58);
    releaseBall(match, player, goalX, aimY, { shot: true, charge: clamp(0.62 + (shotUtility - 0.55) * 0.55, 0.45, 1), aimError: settings.aimError, errorSign: match.random() < 0.5 ? -1 : 1 });
    match.lastAction = { type: 'shot', playerId: player.id };
    return;
  }
  if (pass && pass.utility === bestAction && pass.utility > 0.62) {
    const lead = 0.22 + pass.utility * 0.14;
    const predictedX = pass.receiver.x + pass.receiver.vx * lead;
    const predictedY = pass.receiver.y + pass.receiver.vy * lead;
    releaseBall(match, player, predictedX, predictedY, { pass: true });
    match.lastAction = { type: 'pass', playerId: player.id };
    return;
  }
  if (dribbleUtility === bestAction) {
    const target = chooseDribbleTarget(match, player);
    player.taskX = target.x;
    player.taskY = target.y;
    player.roleTask = 'dribble';
  } else {
    player.taskX = player.x + player.vx * 0.35;
    player.taskY = player.y + player.vy * 0.35;
    player.roleTask = 'hold';
  }
}

function assignOutfieldRoles(match, teamId) {
  const team = match.teams[teamId];
  const opponentId = 1 - teamId;
  const owner = getPlayer(match, match.ball.ownerId);
  const ownOwner = owner?.teamId === teamId ? owner : null;
  const enemyOwner = owner?.teamId === opponentId ? owner : null;
  const fieldPlayers = team.players.slice(1);
  if (!owner) {
    const sorted = [...fieldPlayers].sort((a, b) => distance(a.x, a.y, match.ball.x, match.ball.y) - distance(b.x, b.y, match.ball.x, match.ball.y));
    sorted.forEach((player, index) => { player.roleTask = index === 0 ? 'chase' : index === 1 ? 'cover' : index === 2 ? 'hold' : 'support'; });
    return;
  }
  if (enemyOwner) {
    const sorted = [...fieldPlayers].sort((a, b) => distance(a.x, a.y, enemyOwner.x, enemyOwner.y) - distance(b.x, b.y, enemyOwner.x, enemyOwner.y));
    sorted.forEach((player, index) => {
      player.roleTask = index === 0 ? 'press' : index === 1 ? 'cover' : index === 2 ? 'mark' : 'hold';
    });
    return;
  }
  const front = ownOwner ? fieldPlayers.filter(player => player.id !== ownOwner.id) : fieldPlayers;
  const direction = attackDirection(teamId);
  const sorted = [...front].sort((a, b) => distance(a.x, a.y, ownOwner.x, ownOwner.y) - distance(b.x, b.y, ownOwner.x, ownOwner.y));
  sorted.forEach((player, index) => {
    player.roleTask = index === 0 ? 'support' : index === 1 ? 'run' : index === 2 ? 'cover' : 'hold';
    if (ownOwner && player.id === ownOwner.id) player.roleTask = 'owner';
  });
  if (ownOwner) ownOwner.roleTask = 'owner';
  void direction;
}

function desiredRolePoint(match, player) {
  const teamId = player.teamId;
  const direction = attackDirection(teamId);
  const owner = getPlayer(match, match.ball.ownerId);
  const anchor = formationAnchor(teamId, player.index);
  const ball = match.ball;
  switch (player.roleTask) {
    case 'chase': return { x: ball.x, y: ball.y, sprint: true };
    case 'press': return { x: owner.x - direction * 24, y: owner.y, sprint: distance(player.x, player.y, owner.x, owner.y) > 90 };
    case 'cover': {
      const threat = owner ?? { x: ball.x, y: ball.y };
      const goal = ownGoalX(teamId);
      return { x: clamp(threat.x + (goal - threat.x) * 0.3, 90, FIELD.width - 90), y: clamp(threat.y + (player.index % 2 ? -110 : 110), 62, FIELD.height - 62), sprint: distance(player.x, player.y, threat.x, threat.y) > 250 };
    }
    case 'mark': {
      const dangerous = match.teams[1 - teamId].players.slice(1).sort((a, b) => (a.x * direction) - (b.x * direction)).at(-1);
      return dangerous ? { x: dangerous.x - direction * 28, y: dangerous.y, sprint: distance(player.x, player.y, dangerous.x, dangerous.y) > 200 } : anchor;
    }
    case 'support': return { x: clamp((owner?.x ?? ball.x) + direction * 118, 60, FIELD.width - 60), y: clamp((owner?.y ?? ball.y) + (player.index % 2 ? 88 : -88), 70, FIELD.height - 70), sprint: false };
    case 'run': return { x: clamp((owner?.x ?? ball.x) + direction * (175 + (player.index % 2) * 50), 65, FIELD.width - 55), y: clamp((owner?.y ?? ball.y) + (player.index % 2 ? -125 : 125), 65, FIELD.height - 65), sprint: true };
    case 'dribble': return { x: player.taskX, y: player.taskY, sprint: true };
    case 'owner': return { x: player.taskX ?? player.x, y: player.taskY ?? player.y, sprint: true };
    case 'hold':
    default: {
      const slideX = clamp((ball.x - FIELD.width / 2) * 0.22, -90, 90);
      const slideY = clamp((ball.y - FIELD.height / 2) * 0.22, -82, 82);
      return { x: clamp(anchor.x + slideX, 38, FIELD.width - 38), y: clamp(anchor.y + slideY, 55, FIELD.height - 55), sprint: false };
    }
  }
}

function updateTeamIntents(match, teamId, dt, settings, humanPlayerId) {
  const team = match.teams[teamId];
  assignOutfieldRoles(match, teamId);
  const opponentOwner = getPlayer(match, match.ball.ownerId);
  const keeperThreat = opponentOwner?.teamId !== teamId && Math.abs(match.ball.x - ownGoalX(teamId)) < 300;
  const keeper = team.players[0];
  if (match.ball.ownerId === keeper.id) {
    keeper.distributionTimer = Math.max(0, (keeper.distributionTimer ?? 0.72) - dt);
    if (keeper.distributionTimer === 0) {
      const receiver = choosePass(match, keeper, settings)?.receiver ?? team.players[3];
      releaseBall(match, keeper, receiver.x + receiver.vx * 0.24, receiver.y + receiver.vy * 0.24, { pass: true });
      match.lastAction = { type: 'pass', playerId: keeper.id };
      keeper.distributionTimer = 1.25;
    }
    setPlayerIntent(keeper, 0, 0, false);
  } else {
    keeper.reactionTimer = Math.max(0, keeper.reactionTimer - dt);
    if (keeper.reactionTimer <= 0) {
      const point = goalkeeperTarget(match, keeper, keeperThreat);
      keeper.taskX = point.x;
      keeper.taskY = point.y;
      keeper.decisionTimer = settings.decision;
      keeper.reactionTimer = settings.reaction;
    }
    moveTowardTarget(keeper, keeper.taskX ?? ownGoalX(teamId) + attackDirection(teamId) * 24, keeper.taskY ?? FIELD.height / 2, false, dt);
    if (keeperThreat && distance(keeper.x, keeper.y, match.ball.x, match.ball.y) < 37 && match.ball.z < 24 && match.ball.ownerId === null) {
      match.ball.ownerId = keeper.id;
      match.ball.lastTouchId = keeper.id;
      match.ball.lastTeamId = teamId;
      keeper.hasBall = true;
      keeper.stats.saves += 1;
      keeper.distributionTimer = 0.72;
    }
  }

  for (const player of team.players.slice(1)) {
    if (player.id === humanPlayerId) continue;
    player.decisionTimer = Math.max(0, player.decisionTimer - dt);
    player.reactionTimer = Math.max(0, player.reactionTimer - dt);
    if (player.roleTask === 'owner') {
      if (player.decisionTimer <= 0 && player.reactionTimer <= 0) {
        decidePossession(match, player, settings);
        player.decisionTimer = settings.decision;
        player.reactionTimer = settings.reaction;
      }
      if (match.ball.ownerId === player.id && player.roleTask === 'owner' && !player.taskX) {
        const point = chooseDribbleTarget(match, player);
        player.taskX = point.x;
        player.taskY = point.y;
      }
    } else if (player.decisionTimer <= 0 && player.reactionTimer <= 0) {
      const point = desiredRolePoint(match, player);
      player.taskX = point.x;
      player.taskY = point.y;
      player.sprintIntent = point.sprint;
      player.decisionTimer = settings.decision;
      player.reactionTimer = settings.reaction;
    }
    const point = desiredRolePoint(match, player);
    const sprint = player.sprintIntent ?? point.sprint ?? false;
    moveTowardTarget(player, player.taskX ?? point.x, player.taskY ?? point.y, sprint, dt);
  }
}

function moveTowardTarget(player, x, y, sprint, dt) {
  const dx = x - player.x;
  const dy = y - player.y;
  const d = Math.hypot(dx, dy);
  if (d < 7) { setPlayerIntent(player, 0, 0, false); return; }
  const direction = normalize(dx, dy);
  setPlayerIntent(player, direction.x, direction.y, sprint && d > 65 && player.stamina > 4);
  void dt;
}

export function updateAI(match, dt, humanPlayerId = null) {
  const settings = AI_LEVELS[match.difficulty] ?? AI_LEVELS.pro;
  for (const team of match.teams) assignOutfieldRoles(match, team.id);
  for (let teamId = 0; teamId < 2; teamId += 1) updateTeamIntents(match, teamId, dt, settings, humanPlayerId);
}

export function selectOffBallTask(match, player) {
  assignOutfieldRoles(match, player.teamId);
  return desiredRolePoint(match, player);
}
