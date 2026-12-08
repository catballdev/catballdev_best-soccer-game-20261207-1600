import { CANVAS, FIELD, PALETTE, PLAYER, TEAMS, clamp } from './config.js';

const crowdColors = ['#f59b4d', '#5be5e0', '#ff59ab', '#ffe88a', '#9ea9ff', '#e7f5ff'];

export function getFieldViewport() {
  const scale = Math.min((CANVAS.width - 104) / FIELD.width, (CANVAS.height - 180) / FIELD.height);
  const width = FIELD.width * scale;
  const height = FIELD.height * scale;
  return { x: (CANVAS.width - width) / 2, y: 138, width, height, scale };
}

export function renderGame(ctx, match, ui = {}) {
  ctx.clearRect(0, 0, CANVAS.width, CANVAS.height);
  drawNightSky(ctx, match);
  const viewport = getFieldViewport();
  ctx.save();
  ctx.translate(viewport.x, viewport.y);
  ctx.scale(viewport.scale, viewport.scale);
  drawPitch(ctx, match);
  drawGoals(ctx);
  drawCelebrationParticles(ctx, match);
  drawPlayers(ctx, match, ui.controlledPlayerId);
  drawBall(ctx, match);
  ctx.restore();
  drawAmbientBottom(ctx);
}

function drawNightSky(ctx, match) {
  const sky = ctx.createLinearGradient(0, 0, 0, CANVAS.height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.62, '#0b1b37');
  sky.addColorStop(1, '#061124');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  const haze = ctx.createRadialGradient(640, 278, 40, 640, 300, 700);
  haze.addColorStop(0, `rgba(31, 101, 132, ${0.13 + match.ambience * 0.08})`);
  haze.addColorStop(1, 'rgba(8, 19, 42, 0)');
  ctx.fillStyle = haze;
  ctx.fillRect(0, 70, CANVAS.width, 650);
  drawStands(ctx, match);
  drawFloodlights(ctx);
}

function drawStands(ctx, match) {
  ctx.fillStyle = '#071123';
  ctx.beginPath();
  ctx.moveTo(0, 98);
  ctx.lineTo(180, 77);
  ctx.lineTo(382, 96);
  ctx.lineTo(640, 68);
  ctx.lineTo(906, 94);
  ctx.lineTo(1110, 74);
  ctx.lineTo(1280, 96);
  ctx.lineTo(1280, 202);
  ctx.lineTo(0, 202);
  ctx.closePath();
  ctx.fill();
  for (let row = 0; row < 5; row += 1) {
    const y = 107 + row * 16;
    ctx.fillStyle = row % 2 ? '#10233d' : '#0d1c34';
    ctx.fillRect(0, y, CANVAS.width, 12);
    for (let col = 0; col < 86; col += 1) {
      const x = 10 + col * 15 + ((row * 7) % 9);
      const wave = Math.sin(col * 1.81 + row * 1.2);
      const visibility = 0.48 + (wave + 1) * 0.2 + match.ambience * 0.18;
      const color = crowdColors[(col * 5 + row * 3) % crowdColors.length];
      ctx.globalAlpha = clamp(visibility, 0.35, 0.9);
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y + 5 + Math.sin(col * 0.7 + row) * 2, 1.6 + (col % 4 === 0 ? 0.7 : 0), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
  const lowerStand = ctx.createLinearGradient(0, 178, 0, 268);
  lowerStand.addColorStop(0, '#0d1b32');
  lowerStand.addColorStop(1, '#101f34');
  ctx.fillStyle = lowerStand;
  ctx.fillRect(0, 179, CANVAS.width, 90);
  for (let i = 0; i < 32; i += 1) {
    const x = i * 41 + 13;
    const y = 209 + Math.sin(i * 2.9) * 12;
    ctx.globalAlpha = 0.24 + (i % 4) * 0.08;
    ctx.fillStyle = crowdColors[(i * 7) % crowdColors.length];
    ctx.beginPath();
    ctx.arc(x, y, 2.1 + (i % 3) * 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = 'rgba(1, 8, 21, 0.35)';
  ctx.fillRect(0, 253, CANVAS.width, 20);
}

function drawFloodlights(ctx) {
  const lamps = [
    { x: 88, y: 95, towardX: 330 }, { x: 1192, y: 95, towardX: 950 },
    { x: 330, y: 108, towardX: 470 }, { x: 950, y: 108, towardX: 810 }
  ];
  for (const lamp of lamps) {
    const beam = ctx.createLinearGradient(lamp.x, lamp.y, lamp.towardX, 748);
    beam.addColorStop(0, 'rgba(174, 255, 251, 0.12)');
    beam.addColorStop(0.55, 'rgba(108, 229, 255, 0.045)');
    beam.addColorStop(1, 'rgba(120, 235, 255, 0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(lamp.x - 14, lamp.y);
    ctx.lineTo(lamp.towardX - 230, 755);
    ctx.lineTo(lamp.towardX + 230, 755);
    ctx.lineTo(lamp.x + 14, lamp.y);
    ctx.closePath();
    ctx.fill();
    ctx.save();
    ctx.shadowColor = '#b4ffff';
    ctx.shadowBlur = 28;
    ctx.fillStyle = '#f5ffff';
    ctx.fillRect(lamp.x - 12, lamp.y - 5, 24, 6);
    ctx.restore();
    ctx.fillStyle = 'rgba(114, 251, 255, 0.32)';
    ctx.fillRect(lamp.x - 19, lamp.y - 9, 38, 2);
  }
}

function drawPitch(ctx, match) {
  const glow = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 110, FIELD.width / 2, FIELD.height / 2, 670);
  glow.addColorStop(0, '#147b5a');
  glow.addColorStop(1, '#083f3c');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  for (let stripe = 0; stripe < 15; stripe += 1) {
    ctx.fillStyle = stripe % 2 === 0 ? 'rgba(15, 116, 77, 0.47)' : 'rgba(3, 60, 56, 0.35)';
    ctx.fillRect(stripe * 70, 0, 70, FIELD.height);
  }
  drawGrassNoise(ctx);
  ctx.save();
  ctx.shadowColor = 'rgba(40, 255, 199, 0.34)';
  ctx.shadowBlur = 24;
  ctx.strokeStyle = PALETTE.grassLine;
  ctx.lineWidth = 3;
  ctx.strokeRect(2, 2, FIELD.width - 4, FIELD.height - 4);
  ctx.beginPath();
  ctx.moveTo(FIELD.width / 2, 2);
  ctx.lineTo(FIELD.width / 2, FIELD.height - 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.width / 2, FIELD.height / 2, FIELD.circleRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(FIELD.width / 2, FIELD.height / 2, 4, 0, Math.PI * 2);
  ctx.fillStyle = PALETTE.grassLine;
  ctx.fill();
  drawPenaltyArea(ctx, 0);
  drawPenaltyArea(ctx, FIELD.width);
  drawCornerArc(ctx, 0, 0, 0);
  drawCornerArc(ctx, FIELD.width, 0, Math.PI / 2);
  drawCornerArc(ctx, FIELD.width, FIELD.height, Math.PI);
  drawCornerArc(ctx, 0, FIELD.height, -Math.PI / 2);
  ctx.restore();
  drawPitchBorder(ctx);
  drawCenterGlow(ctx, match);
}

function drawGrassNoise(ctx) {
  ctx.save();
  for (let i = 0; i < 210; i += 1) {
    const x = (i * 193 + 37) % FIELD.width;
    const y = (i * 317 + 71) % FIELD.height;
    ctx.globalAlpha = 0.035 + (i % 5) * 0.009;
    ctx.fillStyle = i % 2 ? '#d7ffd6' : '#002a30';
    ctx.fillRect(x, y, 1 + i % 3, 1);
  }
  ctx.restore();
}

function drawPenaltyArea(ctx, edgeX) {
  const inward = edgeX === 0 ? 1 : -1;
  const top = FIELD.height / 2 - FIELD.boxWidth / 2;
  const boxTop = top;
  const boxBottom = top + FIELD.boxWidth;
  ctx.beginPath();
  ctx.moveTo(edgeX, boxTop);
  ctx.lineTo(edgeX + inward * FIELD.boxDepth, boxTop);
  ctx.lineTo(edgeX + inward * FIELD.boxDepth, boxBottom);
  ctx.lineTo(edgeX, boxBottom);
  ctx.stroke();
  const sixDepth = 60;
  const sixWidth = 210;
  ctx.beginPath();
  ctx.moveTo(edgeX, FIELD.height / 2 - sixWidth / 2);
  ctx.lineTo(edgeX + inward * sixDepth, FIELD.height / 2 - sixWidth / 2);
  ctx.lineTo(edgeX + inward * sixDepth, FIELD.height / 2 + sixWidth / 2);
  ctx.lineTo(edgeX, FIELD.height / 2 + sixWidth / 2);
  ctx.stroke();
  const spotX = edgeX + inward * FIELD.penaltyDistance;
  ctx.beginPath();
  ctx.arc(spotX, FIELD.height / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  const arcX = edgeX + inward * FIELD.penaltyDistance;
  if (edgeX === 0) ctx.arc(arcX, FIELD.height / 2, 80, -0.82, 0.82);
  else ctx.arc(arcX, FIELD.height / 2, 80, Math.PI - 0.82, Math.PI + 0.82);
  ctx.stroke();
}

function drawCornerArc(ctx, x, y, rotation) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);
  ctx.beginPath();
  ctx.arc(0, 0, FIELD.cornerRadius, 0, Math.PI / 2);
  ctx.stroke();
  ctx.restore();
}

function drawPitchBorder(ctx) {
  ctx.save();
  ctx.strokeStyle = 'rgba(46, 249, 222, 0.65)';
  ctx.lineWidth = 7;
  ctx.shadowColor = '#18ead2';
  ctx.shadowBlur = 20;
  ctx.strokeRect(-3, -3, FIELD.width + 6, FIELD.height + 6);
  ctx.restore();
}

function drawCenterGlow(ctx, match) {
  const pulse = 0.07 + Math.sin(match.elapsed * 3) * 0.018;
  const glow = ctx.createRadialGradient(FIELD.width / 2, FIELD.height / 2, 15, FIELD.width / 2, FIELD.height / 2, 300);
  glow.addColorStop(0, `rgba(111, 255, 230, ${pulse})`);
  glow.addColorStop(1, 'rgba(68, 255, 217, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
}

function drawGoals(ctx) {
  drawGoal(ctx, 0, -1);
  drawGoal(ctx, FIELD.width, 1);
}

function drawGoal(ctx, x, side) {
  const top = FIELD.height / 2 - FIELD.goalWidth / 2;
  const depth = FIELD.goalDepth;
  const left = side < 0 ? x - depth : x;
  const right = side < 0 ? x : x + depth;
  ctx.save();
  ctx.fillStyle = 'rgba(170, 255, 255, 0.075)';
  ctx.fillRect(left, top, depth, FIELD.goalWidth);
  ctx.strokeStyle = 'rgba(221, 255, 255, 0.35)';
  ctx.lineWidth = 1;
  for (let netX = left + 8; netX < right; netX += 9) {
    ctx.beginPath(); ctx.moveTo(netX, top); ctx.lineTo(netX, top + FIELD.goalWidth); ctx.stroke();
  }
  for (let netY = top + 9; netY < top + FIELD.goalWidth; netY += 9) {
    ctx.beginPath(); ctx.moveTo(left, netY); ctx.lineTo(right, netY); ctx.stroke();
  }
  ctx.lineWidth = 8;
  ctx.strokeStyle = '#f5fffb';
  ctx.shadowColor = '#d9ffff';
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(x, top);
  ctx.lineTo(x + side * depth, top);
  ctx.moveTo(x, top + FIELD.goalWidth);
  ctx.lineTo(x + side * depth, top + FIELD.goalWidth);
  ctx.moveTo(x, top);
  ctx.lineTo(x, top + FIELD.goalWidth);
  ctx.stroke();
  ctx.restore();
}

function drawPlayers(ctx, match, controlledPlayerId) {
  const players = match.teams.flatMap(team => team.players).sort((a, b) => a.y - b.y);
  for (const player of players) drawPlayer(ctx, player, match, player.id === controlledPlayerId);
}

function drawPlayer(ctx, player, match, controlled) {
  const team = TEAMS[player.teamId];
  const moving = Math.hypot(player.vx, player.vy) > 20;
  const bounce = moving ? Math.sin(player.runPhase * 2) * 1.6 : 0;
  const x = player.x;
  const y = player.y + bounce;
  ctx.save();
  ctx.globalAlpha = 0.31;
  ctx.fillStyle = '#020711';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 11, player.role === 'keeper' ? 17 : 15, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  if (controlled) drawSelectionRing(ctx, player, team);
  if (player.hasBall && match.phase === 'playing') drawPossessionRing(ctx, player, team);
  ctx.save();
  ctx.translate(x, y - (player.role === 'keeper' && player.diveTimer > 0 ? 3 : 0));
  const angle = Math.atan2(player.facingY, player.facingX);
  ctx.rotate(angle);
  ctx.shadowColor = team.glow;
  ctx.shadowBlur = player.role === 'keeper' ? 20 : 16;
  ctx.fillStyle = team.dark;
  roundedRect(ctx, -14, -11, 30, 22, 9);
  ctx.fill();
  const jersey = ctx.createLinearGradient(-10, -10, 12, 10);
  jersey.addColorStop(0, team.glow);
  jersey.addColorStop(0.48, team.color);
  jersey.addColorStop(1, team.dark);
  ctx.fillStyle = jersey;
  roundedRect(ctx, -13, -10, 26, 20, 8);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = 'rgba(4, 12, 28, 0.42)';
  ctx.fillRect(-1.8, -9, 3.6, 18);
  ctx.fillStyle = team.trim;
  ctx.beginPath();
  ctx.arc(7, -1, 3.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.font = '900 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.shadowColor = '#00131e';
  ctx.shadowBlur = 3;
  ctx.fillText(String(player.index === 0 ? 1 : player.index + player.teamId * 4), x, y + 0.5);
  ctx.restore();
  drawPlayerHead(ctx, x, y, angle, team);
  drawStaminaBar(ctx, player, team);
  if (controlled) drawControlArrow(ctx, player, team);
  if (player.id === match.ball.ownerId) drawBallControlSpark(ctx, player, team, match.elapsed);
}

function drawPlayerHead(ctx, x, y, angle, team) {
  const hx = x + Math.cos(angle) * 11;
  const hy = y + Math.sin(angle) * 11 - 4;
  ctx.save();
  ctx.shadowColor = team.glow;
  ctx.shadowBlur = 12;
  ctx.fillStyle = '#f7d8c5';
  ctx.beginPath();
  ctx.arc(hx, hy, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSelectionRing(ctx, player, team) {
  const pulse = 1 + Math.sin(player.runPhase * 2.1) * 0.06;
  ctx.save();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2.5;
  ctx.shadowColor = team.glow;
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 1, 23 * pulse, 19 * pulse, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPossessionRing(ctx, player, team) {
  ctx.save();
  ctx.strokeStyle = team.glow;
  ctx.globalAlpha = 0.78;
  ctx.lineWidth = 1.7;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.ellipse(player.x, player.y + 1, 21, 17, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawControlArrow(ctx, player, team) {
  const x = player.x;
  const y = player.y - 31;
  ctx.save();
  ctx.fillStyle = '#f6ffff';
  ctx.strokeStyle = team.color;
  ctx.lineWidth = 2;
  ctx.shadowColor = team.glow;
  ctx.shadowBlur = 10;
  ctx.beginPath();
  ctx.moveTo(x, y + 7);
  ctx.lineTo(x - 7, y - 4);
  ctx.lineTo(x + 7, y - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawStaminaBar(ctx, player, team) {
  if (player.stamina > 96 || player.role === 'keeper') return;
  const width = 28;
  const x = player.x - width / 2;
  const y = player.y + 24;
  ctx.fillStyle = 'rgba(2, 10, 20, 0.78)';
  roundedRect(ctx, x, y, width, 4, 2);
  ctx.fill();
  ctx.fillStyle = player.stamina < 25 ? '#ff6478' : team.color;
  roundedRect(ctx, x + 1, y + 1, (width - 2) * player.stamina / PLAYER.staminaMax, 2, 1);
  ctx.fill();
}

function drawBallControlSpark(ctx, player, team, elapsed) {
  ctx.save();
  ctx.globalAlpha = 0.42 + Math.sin(elapsed * 11) * 0.1;
  ctx.strokeStyle = team.glow;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(player.x, player.y, 24, elapsed * 1.5, elapsed * 1.5 + Math.PI * 0.7);
  ctx.stroke();
  ctx.restore();
}

function drawBall(ctx, match) {
  const ball = match.ball;
  const x = ball.x;
  const y = ball.y;
  const height = ball.z * 0.52;
  const shadowScale = clamp(1 - ball.z / 180, 0.36, 1);
  ctx.save();
  ctx.globalAlpha = 0.32 * shadowScale;
  ctx.fillStyle = '#020610';
  ctx.beginPath();
  ctx.ellipse(x + 2, y + 4, 11 * shadowScale, 6 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.translate(x, y - height);
  ctx.rotate(ball.spin);
  ctx.shadowColor = '#eaffff';
  ctx.shadowBlur = ball.z > 20 ? 17 : 8;
  const radius = ball.z > 20 ? 10.5 : 9;
  ctx.fillStyle = '#fbffff';
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#132536';
  drawPentagon(ctx, 0, 0, 3.1);
  for (let i = 0; i < 5; i += 1) {
    const angle = i * Math.PI * 0.4 - 0.25;
    const px = Math.cos(angle) * 6.2;
    const py = Math.sin(angle) * 6.2;
    drawPentagon(ctx, px, py, 1.7);
  }
  ctx.restore();
}

function drawPentagon(ctx, x, y, radius) {
  ctx.beginPath();
  for (let point = 0; point < 5; point += 1) {
    const angle = -Math.PI / 2 + point * Math.PI * 2 / 5;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (point === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function drawCelebrationParticles(ctx, match) {
  const team = TEAMS[match.goalTeamId ?? 0];
  const colors = [team.color, '#fff5a0', '#ffffff'];
  for (const particle of match.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = colors[particle.colorIndex % colors.length];
    ctx.shadowColor = colors[particle.colorIndex % colors.length];
    ctx.shadowBlur = 11;
    ctx.beginPath();
    ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
}

function drawAmbientBottom(ctx) {
  const gradient = ctx.createLinearGradient(0, 680, 0, 800);
  gradient.addColorStop(0, 'rgba(2, 10, 24, 0)');
  gradient.addColorStop(1, 'rgba(2, 8, 21, 0.55)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 680, CANVAS.width, 120);
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
