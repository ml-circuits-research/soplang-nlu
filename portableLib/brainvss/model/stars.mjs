// NumPy SeedSequence and PCG64 XSL-RR, as used by stars.py for named phasors.
const mask64 = (1n << 64n) - 1n;
const mask128 = (1n << 128n) - 1n;
const multiplier = 0x2360ed051fc65da44385df649fccf645n;

function seedState(lo, hi) {
  let constant = 0x43b0d7e5;
  function hash(value) {
    value ^= constant;
    constant = Math.imul(constant, 0x931e8875);
    value = Math.imul(value, constant);
    return (value ^ (value >>> 16)) >>> 0;
  }
  const pool = [lo, hi, 0, 0].map(hash);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    if (i === j) continue;
    const v = Math.imul(0xca01f9dd, pool[j]) - Math.imul(0x4973f715, hash(pool[i]));
    pool[j] = (v ^ (v >>> 16)) >>> 0;
  }
  constant = 0x8b51f9dd;
  const words = Array.from({length:8}, (_, i) => {
    const value = pool[i % 4] ^ constant;
    constant = Math.imul(constant, 0x58f38ded);
    const v = Math.imul(value, constant);
    return BigInt((v ^ (v >>> 16)) >>> 0);
  });
  const u64 = i => words[i] | words[i + 1] << 32n;
  const init = u64(0) << 64n | u64(2);
  const inc = ((u64(4) << 64n | u64(6)) * 2n + 1n) & mask128;
  let state = ((init + inc) * multiplier + inc) & mask128;
  return () => {
    state = (state * multiplier + inc) & mask128;
    const value = ((state >> 64n) ^ state) & mask64;
    const rot = state >> 122n;
    return Number((((value >> rot) | (value << (64n - rot))) & mask64) >> 11n) / 9007199254740992;
  };
}

export async function seeded(name, dimension) {
  const digest = new DataView(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(name)));
  const random = seedState(digest.getUint32(0, true), digest.getUint32(4, true));
  const out = new Float32Array(2 * dimension);
  for (let i = 0; i < out.length; i += 2) {
    const phase = random() * (2 * Math.PI) - Math.PI;
    out[i] = Math.cos(phase);
    out[i + 1] = Math.sin(phase);
  }
  return out;
}

export async function wordStar(word, d, getStar = seeded) {
  const chars = Array.from('#' + word + '#');
  const grams = Array.from({length:Math.max(1, chars.length - 2)}, (_, i) => chars.slice(i, i + 3).join(''));
  const id = await getStar('sop-stars-v1:id:' + word, d);
  const sum = new Float32Array(2 * d);
  for (const gram of grams) {
    const star = await getStar('sop-stars-v1:tri:' + gram, d);
    for (let i = 0; i < sum.length; i++) sum[i] += star[i];
  }
  for (let i = 0; i < sum.length; i += 2) {
    const re = id[i] + sum[i] / Math.sqrt(grams.length), im = id[i+1] + sum[i+1] / Math.sqrt(grams.length);
    const mag = Math.hypot(re, im);
    sum[i] = mag > 1e-9 ? re / mag : 1;
    sum[i+1] = mag > 1e-9 ? im / mag : 0;
  }
  return sum;
}
