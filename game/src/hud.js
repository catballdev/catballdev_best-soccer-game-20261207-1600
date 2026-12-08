import { CANVAS, MATCH, PALETTE, TEAMS, clamp } from './config.js';
import { getPlayer } from './model.js';
import { getFieldViewport } from './render.js';

const MENU_BUTTONS = Object.freeze({
  amateur: { x: 408, y: 426, width: 142, height: 46 },
  pro: { x: 569, y: 426, width: 142, height: 46 },
  legend: { x: 730, y: 426, width: 142, height: 46 },
  start: { x: 470, y: 570, width: 340, height: 64 },
  replay: { x: 470, y: 625, width: 340, height: 62 },
  pauseResume: { x: 470, y: 442, width: 340, height: 62 }
});

export function getHudButtons(match) {
  if (match.phase === 'start') return [
    { id: 'amateur', ...MENU_BUTTONS.amateur },
    { id: 'pro', ...MENU_BUTTONS.pro },
    { id: 'legend', ...MENU_BUTTONS.legend },
    { id: 'start', ...MENU_BUTTONS.start }
  ];
  if (match.phase === 'end') return [{ id: 'replay', ...MENU_BUTTONS.replay }];
  if (match.paused) return [{ id: 'pauseResume', ...MENU_BUTTONS.pauseResume }];
  return [];
}

export function drawHUD(ctx, match, ui = {}) {
  drawScoreboard(ctx, match);
  if (match.phase === 'start') drawStartScreen(ctx, match);
  if (match.phase === 'goal') drawGoalBanner(ctx, match);
  if (match.phase === 'end') drawEndScreen(ctx, match);
  if (match.paused && match.phase === 'playing') drawPauseScreen(ctx);
  if (match.outTimer > 0 && match.outMessage) drawOutMessage(ctx, match.outMessage, match.outTimer);
  if (ui.charge > 0) drawChargeMeter(ctx, match, ui.controlledPlayerId, ui.charge);
  if (match.phase === 'playing') drawClockPulse(ctx, match);
}

function drawScoreboard(ctx, match) {
  const x = 256;
  const y = 14;
  const width = 768;
  const height = 108;
  ctx.save();
  drawPanel(ctx, x, y, width, height, 18, 0.92);
  drawTeamAccent(ctx, x + 7, y + 7, 8, height - 14, TEAMS[0].color);
  drawTeamAccent(ctx, x + width - 15, y + 7, 8, height - 14, TEAMS[1].color);
  centeredText(ctx, '霓虹海豚', x + 169, y + 33, '700 18px system-ui, sans-serif', TEAMS[0].glow);
  centeredText(ctx, 'NEON DOLPHINS', x + 169, y + 58, '700 10px system-ui, sans-serif', 'rgba(220,255,255,.72)');
  centeredText(ctx, String(match.scores[0]), x + 294, y + 46, '900 43px system-ui, sans-serif', '#ffffff');
  centeredText(ctx, '—', x + 384, y + 46, '700 29px system-ui, sans-serif', 'rgba(224,247,255,.55)');
  centeredText(ctx, String(match.scores[1]), x + 474, y + 46, '900 43px system-ui, sans-serif', '#ffffff');
  centeredText(ctx, '午夜狐狸', x + 599, y + 33, '700 18px system-ui, sans-serif', TEAMS[1].glow);
  centeredText(ctx, 'MIDNIGHT FOXES', x + 599, y + 58, '700 10px system-ui, sans-serif', 'rgba(255,225,242,.78)');
  const seconds = Math.max(0, Math.ceil(match.remaining));
  const time = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
  const finalTen = match.phase === 'playing' && match.remaining <= 10;
  const pulse = finalTen ? 1 + Math.sin(match.elapsed * 9) * 0.08 : 1;
  centeredText(ctx, time, x + width / 2, y + 83, `900 ${Math.round(24 * pulse)}px system-ui, sans-serif`, finalTen ? '#ff536f' : '#ecffff');
  const phaseLabel = match.phase === 'start' ? '午夜盃 · 開賽前' : match.phase === 'end' ? '終場' : '120 秒賽制';
  centeredText(ctx, phaseLabel, x + width / 2, y + 15, '700 10px system-ui, sans-serif', 'rgba(188,225,244,.75)');
  ctx.restore();
}

function drawTeamAccent(ctx, x, y, width, height, color) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 15;
  roundedRect(ctx, x, y, width, height, 5);
  ctx.fill();
  ctx.restore();
}

function drawStartScreen(ctx, match) {
  drawPanel(ctx, 302, 164, 676, 520, 28, 0.94);
  drawPanelTopGlow(ctx, 302, 164, 676, TEAMS[0].color);
  centeredText(ctx, 'MIDNIGHT CUP', 640, 221, '800 19px system-ui, sans-serif', '#8afff5', 3);
  centeredText(ctx, '午夜盃', 640, 276, '900 55px system-ui, sans-serif', '#ffffff', 2);
  centeredText(ctx, 'NEON FOOTBALL · 5 對 5', 640, 322, '700 14px system-ui, sans-serif', 'rgba(218,248,255,.76)', 1);
  drawVersusLine(ctx, 640, 374);
  centeredText(ctx, '選擇難度', 640, 411, '700 14px system-ui, sans-serif', '#cfe8ef');
  drawDifficultyButton(ctx, MENU_BUTTONS.amateur, '業餘', match.difficulty === 'amateur');
  drawDifficultyButton(ctx, MENU_BUTTONS.pro, '職業', match.difficulty === 'pro');
  drawDifficultyButton(ctx, MENU_BUTTONS.legend, '傳奇', match.difficulty === 'legend');
  centeredText(ctx, 'WASD / 方向鍵移動    Shift 衝刺    按住 Space 蓄力射門', 640, 503, '600 13px system-ui, sans-serif', '#d7e8f0');
  centeredText(ctx, 'X 傳球 · 點隊友傳球 · 點球場指示走位 · 無輸入 15 秒後進入演示', 640, 530, '500 12px system-ui, sans-serif', 'rgba(205,225,236,.78)');
  drawActionButton(ctx, MENU_BUTTONS.start, '開波', 'ENTER  /  開始比賽', true, TEAMS[0].color);
}

function drawVersusLine(ctx, centerX, y) {
  centeredText(ctx, '霓虹海豚', centerX - 157, y, '800 19px system-ui, sans-serif', TEAMS[0].glow);
  centeredText(ctx, 'VS', centerX, y, '900 15px system-ui, sans-serif', '#ffffff');
  centeredText(ctx, '午夜狐狸', centerX + 157, y, '800 19px system-ui, sans-serif', TEAMS[1].glow);
}

function drawDifficultyButton(ctx, box, label, selected) {
  const fill = selected ? 'rgba(39, 232, 220, .21)' : 'rgba(219, 244, 255, .055)';
  const edge = selected ? '#64fff3' : 'rgba(199,231,247,.28)';
  drawButtonBase(ctx, box, fill, edge, selected ? 1.7 : 1);
  centeredText(ctx, label, box.x + box.width / 2, box.y + box.height / 2, '800 15px system-ui, sans-serif', selected ? '#edffff' : '#c4d6e6');
}

function drawActionButton(ctx, box, title, subtitle, active, color) {
  const gradient = ctx.createLinearGradient(box.x, box.y, box.x + box.width, box.y + box.height);
  gradient.addColorStop(0, active ? 'rgba(33, 219, 208, .28)' : 'rgba(235,247,255,.1)');
  gradient.addColorStop(1, active ? 'rgba(33, 154, 193, .22)' : 'rgba(235,247,255,.06)');
  drawButtonBase(ctx, box, gradient, color, 1.8);
  centeredText(ctx, title, box.x + box.width / 2, box.y + 24, '900 24px system-ui, sans-serif', '#f2ffff');
  centeredText(ctx, subtitle, box.x + box.width / 2, box.y + 48, '600 10px system-ui, sans-serif', 'rgba(220,250,255,.76)');
}

function drawGoalBanner(ctx, match) {
  const team = TEAMS[match.goalTeamId ?? 0];
  const alpha = clamp(Math.min(1, match.goalTimer * 2.2), 0, 1);
  ctx.save();
  ctx.globalAlpha = 0.92 * alpha;
  const x = 264;
  const y = 322;
  const width = 752;
  const height = 150;
  const gradient = ctx.createLinearGradient(x, y, x + width, y + height);
  gradient.addColorStop(0, 'rgba(5,13,31,.94)');
  gradient.addColorStop(0.5, 'rgba(13,28,53,.95)');
  gradient.addColorStop(1, 'rgba(5,13,31,.94)');
  drawPanel(ctx, x, y, width, height, 24, 0.9, team.color);
  ctx.fillStyle = gradient;
  roundedRect(ctx, x + 4, y + 4, width - 8, height - 8, 21);
  ctx.fill();
  centeredText(ctx, 'GOAL', 640, y + 59, '1000 67px system-ui, sans-serif', '#ffffff', 5);
  centeredText(ctx, `${team.name}  ·  ${match.scores[0]} — ${match.scores[1]}`, 640, y + 118, '800 18px system-ui, sans-serif', team.glow, 2);
  ctx.restore();
}

function drawEndScreen(ctx, match) {
  drawPanel(ctx, 322, 145, 636, 585, 28, 0.95);
  drawPanelTopGlow(ctx, 322, 145, 636, '#ffe989');
  drawTrophy(ctx, 640, 224);
  centeredText(ctx, 'FULL TIME', 640, 302, '900 18px system-ui, sans-serif', '#ffe989', 2);
  centeredText(ctx, `${match.scores[0]}  —  ${match.scores[1]}`, 640, 354, '900 50px system-ui, sans-serif', '#ffffff', 2);
  centeredText(ctx, match.scores[0] === match.scores[1] ? '和局' : match.scores[0] > match.scores[1] ? '霓虹海豚 勝出' : '午夜狐狸 勝出', 640, 395, '800 17px system-ui, sans-serif', '#d9eff4');
  centeredText(ctx, '入球者', 640, 435, '800 13px system-ui, sans-serif', '#96f7ed');
  const goalLines = match.goalLog.length ? match.goalLog.slice(-5).map(goal => {
    const player = getPlayer(match, goal.scorerId);
    const team = TEAMS[goal.teamId];
    return { text: `${goal.scorerName}  ·  ${team.name}  ·  ${formatMinute(goal.seconds)}`, color: team.glow };
  }) : [{ text: '沒有入球', color: '#c6d8e1' }];
  goalLines.forEach((line, index) => centeredText(ctx, line.text, 640, 461 + index * 23, '600 13px system-ui, sans-serif', line.color));
  const best = getPlayer(match, match.bestPlayerId);
  centeredText(ctx, best ? `最佳球員  ${best.name}  ·  ${best.stats.rating.toFixed(1)}` : '最佳球員  —', 640, 589, '800 14px system-ui, sans-serif', '#fff1b0');
  drawActionButton(ctx, MENU_BUTTONS.replay, '再玩一次', 'ENTER  /  重新開賽', true, '#ffe989');
}

function formatMinute(seconds) {
  return `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}

function drawTrophy(ctx, x, y) {
  ctx.save();
  ctx.translate(x, y);
  ctx.shadowColor = '#ffe989';
  ctx.shadowBlur = 25;
  const gold = ctx.createLinearGradient(-30, -36, 30, 39);
  gold.addColorStop(0, '#fff5b6');
  gold.addColorStop(0.45, '#f8cb5a');
  gold.addColorStop(1, '#a96a24');
  ctx.fillStyle = gold;
  ctx.strokeStyle = '#fff3ae';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-25, -34);
  ctx.lineTo(25, -34);
  ctx.lineTo(21, -8);
  ctx.quadraticCurveTo(16, 10, 0, 15);
  ctx.quadraticCurveTo(-16, 10, -21, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-28, -18, 13, -Math.PI / 2, Math.PI / 2);
  ctx.arc(28, -18, 13, Math.PI / 2, -Math.PI / 2);
  ctx.stroke();
  ctx.fillRect(-4, 14, 8, 13);
  roundedRect(ctx, -19, 27, 38, 8, 3);
  ctx.fill();
  ctx.restore();
}

function drawPauseScreen(ctx) {
  ctx.fillStyle = 'rgba(3, 9, 23, .66)';
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
  drawPanel(ctx, 420, 338, 440, 208, 24, 0.95);
  centeredText(ctx, '暫停', 640, 392, '900 38px system-ui, sans-serif', '#ffffff');
  centeredText(ctx, '按 Escape 繼續', 640, 427, '600 14px system-ui, sans-serif', '#b9d5e2');
  drawActionButton(ctx, MENU_BUTTONS.pauseResume, '繼續比賽', 'ESC  /  RESUME', true, TEAMS[0].color);
}

function drawOutMessage(ctx, message, timer) {
  const fade = clamp(timer / 0.22, 0, 1);
  ctx.save();
  ctx.globalAlpha = fade;
  drawPanel(ctx, 438, 704, 404, 46, 15, 0.88);
  centeredText(ctx, message, 640, 727, '700 14px system-ui, sans-serif', '#eaffff');
  ctx.restore();
}

function drawChargeMeter(ctx, match, playerId, charge) {
  const player = getPlayer(match, playerId);
  if (!player) return;
  const viewport = getFieldViewport();
  const x = viewport.x + player.x * viewport.scale;
  const y = viewport.y + (player.y - 54) * viewport.scale;
  const width = 56;
  const height = 7;
  ctx.save();
  ctx.fillStyle = 'rgba(1, 8, 18, .82)';
  roundedRect(ctx, x - width / 2, y - height / 2, width, height, 4);
  ctx.fill();
  const fill = ctx.createLinearGradient(x - width / 2, y, x + width / 2, y);
  fill.addColorStop(0, '#38efe7');
  fill.addColorStop(0.7, '#ffe77c');
  fill.addColorStop(1, '#ff5e76');
  ctx.fillStyle = fill;
  roundedRect(ctx, x - width / 2 + 1, y - height / 2 + 1, (width - 2) * clamp(charge, 0, 1), height - 2, 3);
  ctx.fill();
  centeredText(ctx, '蓄力', x, y - 13, '700 9px system-ui, sans-serif', '#f1ffff');
  ctx.restore();
}

function drawClockPulse(ctx, match) {
  if (match.remaining > 10) return;
  const alpha = 0.04 + (Math.sin(match.elapsed * 12) + 1) * 0.025;
  ctx.fillStyle = `rgba(255, 36, 77, ${alpha})`;
  ctx.fillRect(0, 0, CANVAS.width, CANVAS.height);
}

function drawPanel(ctx, x, y, width, height, radius, opacity = 0.9, edgeColor = PALETTE.panelEdge) {
  ctx.save();
  ctx.fillStyle = `rgba(4, 12, 30, ${opacity})`;
  ctx.strokeStyle = edgeColor;
  ctx.lineWidth = 1.4;
  ctx.shadowColor = edgeColor;
  ctx.shadowBlur = 15;
  roundedRect(ctx, x, y, width, height, radius);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();
}

function drawPanelTopGlow(ctx, x, y, width, color) {
  ctx.save();
  const gradient = ctx.createLinearGradient(x + 70, y, x + width - 70, y);
  gradient.addColorStop(0, 'rgba(0,0,0,0)');
  gradient.addColorStop(0.5, color);
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalAlpha = 0.72;
  ctx.fillStyle = gradient;
  ctx.fillRect(x + 14, y, width - 28, 2);
  ctx.restore();
}

function drawButtonBase(ctx, box, fill, edge, lineWidth) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.strokeStyle = edge;
  ctx.lineWidth = lineWidth;
  ctx.shadowColor = edge;
  ctx.shadowBlur = 12;
  roundedRect(ctx, box.x, box.y, box.width, box.height, 13);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.stroke();
  ctx.restore();
}

function centeredText(ctx, text, x, y, font, color, shadowBlur = 0) {
  ctx.save();
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = shadowBlur;
  ctx.fillText(text, x, y);
  ctx.restore();
}

function roundedRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y + height, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}
