import test from 'node:test';
import assert from 'node:assert/strict';
import { applyPrompt, defaults, validateDesign } from '../app/design.js';
import { LampSimulation, runScenarios } from '../app/simulation.js';

test('changes shape, finish and timeout from a text edit', () => {
  assert.deepEqual(applyPrompt('Make the shade 18 cm wide, use graphite and set the timeout to 30 seconds', defaults), {
    ...defaults, shadeMm: 180, finish: 'graphite', timeoutSeconds: 30,
  });
  assert.throws(() => applyPrompt('Set timeout to 0 seconds', defaults), /timeoutSeconds/);
  assert.throws(() => validateDesign({ ...defaults, finish: 'unknown' }), /Choose/);
  assert.equal(applyPrompt('Add WiFi', defaults), null);
});

test('turns on in darkness and retriggers only for eligible motion', () => {
  const lamp = new LampSimulation(120);
  lamp.triggerMotion();
  lamp.advance(30);
  lamp.setDark(false);
  assert.equal(lamp.triggerMotion(), false);
  assert.equal(lamp.remaining, 90);
  lamp.setDark(true);
  lamp.triggerMotion();
  assert.equal(lamp.remaining, 120);
  lamp.advance(120);
  lamp.setTimeout(180);
  assert.equal(lamp.on, false);
});

test('the same scenarios pass for minimum, default and maximum timeout', () => {
  for (const timeout of [5, 120, 600]) assert.ok(runScenarios(timeout).every(({ pass }) => pass));
});
