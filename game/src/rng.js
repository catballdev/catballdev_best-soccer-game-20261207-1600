export function createRandom(seed = 1) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function randomFloat(random, min = 0, max = 1) {
  return min + random() * (max - min);
}

export function randomInt(random, min, max) {
  return Math.floor(randomFloat(random, min, max + 1));
}

export function randomRange(random, min, max) {
  return randomFloat(random, min, max);
}
