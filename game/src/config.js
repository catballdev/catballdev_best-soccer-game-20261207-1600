export const CANVAS = Object.freeze({ width: 1280, height: 800 });
export const FIELD = Object.freeze({ width: 1050, height: 680, goalWidth: 150, goalDepth: 36, boxDepth: 150, boxWidth: 380, circleRadius: 80, penaltyDistance: 100, cornerRadius: 24 });
export const MATCH = Object.freeze({ duration: 120, fixedStep: 1 / 60, kickoffPause: 1.0, goalPause: 2.2, outPause: 0.75, demoAfter: 15 });
export const PLAYER = Object.freeze({ radius: 14, maxSpeed: 235, sprintSpeed: 320, keeperSpeed: 265, acceleration: 860, braking: 900, staminaMax: 100, staminaDrain: 31, staminaRecover: 13, dribbleFactor: 0.92, tackleReach: 26, stealCooldown: 0.85 });
export const BALL = Object.freeze({ radius: 9, frictionPerSecond: 0.42, passSpeed: 520, shotMinSpeed: 620, shotMaxSpeed: 980, gravity: 520, crossbarHeight: 26, postBounce: 0.72, wallBounce: 0.54, controlReach: 24, maxHeight: 140 });
export const AI_LEVELS = Object.freeze({
  amateur: Object.freeze({ label: '業餘', reaction: 0.30, decision: 0.48, noise: 0.21, aimError: 0.13 }),
  pro: Object.freeze({ label: '職業', reaction: 0.18, decision: 0.32, noise: 0.11, aimError: 0.075 }),
  legend: Object.freeze({ label: '傳奇', reaction: 0.11, decision: 0.22, noise: 0.045, aimError: 0.035 })
});
export const TEAMS = Object.freeze([
  Object.freeze({ id: 0, name: '霓虹海豚', english: 'NEON DOLPHINS', short: 'DOLPHINS', color: '#35f3ee', dark: '#087e8a', glow: '#8fffff', trim: '#eaffff' }),
  Object.freeze({ id: 1, name: '午夜狐狸', english: 'MIDNIGHT FOXES', short: 'FOXES', color: '#ff4aa6', dark: '#9f195e', glow: '#ff9bd0', trim: '#fff0f8' })
]);
export const PALETTE = Object.freeze({
  skyTop: '#061126', skyBottom: '#0b1a33', stand: '#081226', standLight: '#102442', grassA: '#0d684d', grassB: '#0a5a44', grassLine: '#e9fff5', grassGlow: '#35f3ba', crowdA: '#172c48', crowdB: '#244360', gold: '#ffe988', white: '#f5fffd', ink: '#061021', panel: 'rgba(5, 12, 31, 0.88)', panelEdge: '#47e9dc', warning: '#ff4968'
});
export const FORMATIONS = Object.freeze([
  Object.freeze({ role: 'keeper', x: 42, y: 340 }),
  Object.freeze({ role: 'defender', x: 230, y: 205 }),
  Object.freeze({ role: 'defender', x: 230, y: 475 }),
  Object.freeze({ role: 'midfielder', x: 390, y: 285 }),
  Object.freeze({ role: 'midfielder', x: 390, y: 395 })
]);
export const TAU = Math.PI * 2;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const lerp = (a, b, t) => a + (b - a) * t;
export const distance = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
export const normalize = (x, y) => { const length = Math.hypot(x, y) || 1; return { x: x / length, y: y / length }; };
