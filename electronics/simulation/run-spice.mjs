import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Simulation } from 'eecircuit-engine';

const source = await readFile(new URL('./motion-lamp.cir', import.meta.url), 'utf8');
const defaults = {
  usb: 5, rail: 3.3, ldrOhms: 100_000, series: 10_000, lower: 22_000,
  gpio: 0, baseSeries: 330, basePull: 100_000, ballast: 220, ledDrop: 2.8,
};
const scenarios = [
  ['dark', {}],
  ['daylight', { ldrOhms: 10_000 }],
  ['sensor_open', { ldrOhms: 1e12 }],
  ['sensor_short', { ldrOhms: 0.01, rail: 3.465, series: 9500, lower: 23100 }],
  ['boot_gpio_high_impedance', { gpio: 3.3, baseSeries: 1e12 }],
  ['lamp_on', { gpio: 3.3 }],
  ['lamp_max_current', { usb: 5.25, gpio: 2.64, baseSeries: 346.5, ballast: 209, ledDrop: 1.9 }],
  ['lamp_min_current', { usb: 4.75, gpio: 2.64, ballast: 231, ledDrop: 3.2 }],
];

const simulator = new Simulation();
await simulator.start();
async function solve(values, analysis = '.op') {
  const netlist = source.replace('.op', analysis).replaceAll(/{(\w+)}/g, (_, key) => {
    assert.ok(Object.hasOwn(values, key), `Missing netlist parameter ${key}`);
    return String(values[key]);
  });
  simulator.setNetList(netlist);
  const result = await simulator.runSim();
  assert.equal(result.dataType, 'real');
  return Object.fromEntries(result.data.map(({ name, values }) => [name, values]));
}

const results = {};
for (const [name, overrides] of scenarios) {
  const values = { ...defaults, ...overrides };
  const outputs = await solve(values);
  const vectors = Object.fromEntries(Object.entries(outputs).map(([name, samples]) => [name, samples[0]]));
  const ledMa = -1000 * vectors['i(vusb)'];
  const adcMv = 1000 * vectors['v(adc)'];
  const baseV = vectors['v(base)'];
  const collectorV = vectors['v(drain)'];
  const baseMa = -1000 * vectors['i(vgpio)'] - 1000 * baseV / values.basePull;
  assert.ok([ledMa, adcMv, baseV, collectorV, baseMa].every(Number.isFinite), `Missing vectors in ${name}`);
  results[name] = { adcMv, baseV, collectorV, baseMa, ledMa };
}

assert.ok(results.dark.adcMv < 800);
assert.ok(results.daylight.adcMv > 1000);
assert.ok(results.sensor_open.adcMv < 1);
assert.ok(results.sensor_short.adcMv > 2200 && results.sensor_short.adcMv < 2500);
assert.ok(results.boot_gpio_high_impedance.baseV < 0.1);
assert.ok(Math.abs(results.boot_gpio_high_impedance.ledMa) < 0.01);
assert.ok(Math.abs(results.dark.ledMa) < 0.01);
assert.ok(results.lamp_on.ledMa > 20 && results.lamp_on.ledMa < 35);
assert.ok(results.lamp_min_current.ledMa > 10);
assert.ok(results.lamp_max_current.ledMa / 3 < 20);
assert.ok(results.lamp_max_current.ledMa / results.lamp_max_current.baseMa < 10);
assert.ok(results.lamp_max_current.collectorV < 0.3);
const startup = await solve({ ...defaults, rail: 'PWL(0 0 100u 0 101u 3.3)' }, '.tran 25u 12m');
function millivoltsAfter(seconds) {
  const index = startup.time.findIndex((time) => time >= seconds);
  assert.notEqual(index, -1, 'Transient ended before sample time');
  return 1000 * startup['v(adc)'][index];
}
results.adc_startup = {
  at0_2ms: millivoltsAfter(0.0002),
  at10ms: millivoltsAfter(0.01),
};
assert.ok(results.adc_startup.at0_2ms < 60);
assert.ok(results.adc_startup.at10ms > 540 && results.adc_startup.at10ms < 550);
console.log(JSON.stringify(results, null, 2));
