export const finishes = Object.freeze({ sand: 0xd3a477, graphite: 0x515762, forest: 0x66816c });

export const defaults = Object.freeze({ shadeMm: 164, heightMm: 224, timeoutSeconds: 120, finish: 'sand' });

const ranges = { shadeMm: [100, 240], heightMm: [140, 340], timeoutSeconds: [5, 600] };

export function validateDesign(design) {
  if (!design || typeof design !== 'object' || Array.isArray(design)) throw new Error('Expected a lamp design object.');
  for (const [key, [min, max]] of Object.entries(ranges)) {
    if (!Number.isInteger(design[key]) || design[key] < min || design[key] > max) {
      throw new Error(`${key} must be a whole number between ${min} and ${max}.`);
    }
  }
  if (!Object.hasOwn(finishes, design.finish)) throw new Error('Choose sand, graphite, or forest.');
  return { shadeMm: design.shadeMm, heightMm: design.heightMm, timeoutSeconds: design.timeoutSeconds, finish: design.finish };
}

export function applyPrompt(prompt, current) {
  const words = prompt.toLowerCase().trim();
  const next = { ...current };
  const seconds = words.match(/\b(\d+)\s*(seconds?|secs?|s)\b/);
  const minutes = words.match(/\b(\d+)\s*(minutes?|mins?|m)\b/);
  const dimensions = words.match(/\b(\d+)\s*(mm|cm)\b/);
  const finish = words.match(/\b(sand|graphite|forest)\b/);
  if (seconds || minutes) next.timeoutSeconds = seconds ? Number(seconds[1]) : Number(minutes[1]) * 60;
  if (dimensions && /\b(shade|diameter|wide|width|height|tall|taller)\b/.test(words)) {
    const key = /\b(height|tall|taller)\b/.test(words) ? 'heightMm' : 'shadeMm';
    next[key] = Number(dimensions[1]) * (dimensions[2] === 'cm' ? 10 : 1);
  } else if (/\b(wider|narrower)\b/.test(words)) {
    next.shadeMm += words.includes('wider') ? 16 : -16;
  } else if (/\b(taller|shorter)\b/.test(words)) {
    next.heightMm += words.includes('taller') ? 20 : -20;
  }
  if (finish) next.finish = finish[1];
  if (JSON.stringify(next) === JSON.stringify(current)) return null;
  return validateDesign(next);
}
