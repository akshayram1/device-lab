import { applyPrompt, defaults } from './design.js';
import { LampSimulation, runScenarios } from './simulation.js';
import { createViewer } from './viewer.js';

const select = (selector) => document.querySelector(selector);
const sim = new LampSimulation(defaults.timeoutSeconds);
const viewer = createViewer(select('#viewport'));
let design = defaults;
let geometryKey;
let modelRevision = 0;
let saving = false;

function message(text, by = 'lab') {
  const article = document.createElement('article');
  article.className = `message ${by}`;
  const label = document.createElement('span');
  label.className = 'speaker';
  label.textContent = by === 'user' ? 'YOU' : 'DEVICE LAB';
  const paragraph = document.createElement('p');
  paragraph.textContent = text;
  article.append(label, paragraph);
  const messages = select('#messages');
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
}

function showState() {
  viewer.setLight(sim.on);
  select('.viewer').classList.toggle('is-on', sim.on);
  select('#lamp-state').lastChild.textContent = sim.on ? 'On · warm white' : 'Off';
  select('#clock').textContent = sim.on ? `t +${sim.now} s · ${sim.remaining} s left` : `t +${sim.now} s · waiting for motion`;
  select('#daylight').setAttribute('aria-pressed', String(!sim.dark));
  select('#dark').setAttribute('aria-pressed', String(sim.dark));
}

async function refreshGeometry() {
  const current = design;
  const key = `${current.shadeMm}/${current.heightMm}/${current.finish}`;
  if (key === geometryKey) return;
  geometryKey = key;
  const revision = ++modelRevision;
  const status = select('#engine');
  const error = select('#geometry-error');
  viewer.preview(current);
  status.textContent = 'Generating with sand3d';
  error.hidden = true;
  try {
    const bytes = await window.deviceLab.generateModel(current);
    if (revision !== modelRevision) return;
    const { scene } = await viewer.parse(bytes);
    if (revision !== modelRevision) return;
    viewer.replace(scene, current);
    status.textContent = 'sand3d model';
  } catch (err) {
    if (revision !== modelRevision) return;
    status.textContent = 'Local preview';
    error.textContent = err.message.replace(/^.*?Error: /, '');
    error.hidden = false;
  }
}

function applyDesign(next) {
  design = next;
  if (sim.timeoutSeconds !== next.timeoutSeconds) {
    sim.setTimeout(next.timeoutSeconds);
    select('#results').replaceChildren();
  }
  select('#dimensions').textContent = `${design.shadeMm} mm shade · ${design.heightMm} mm high · ${design.finish}`;
  refreshGeometry();
  showState();
}

async function submit(text) {
  if (!text || saving) return;
  saving = true;
  message(text, 'user');
  try {
    const next = applyPrompt(text, design);
    if (!next) {
      message('You can edit the width, height, finish, and timeout here. Try “make the shade 180 mm wide” or edit lamp.project.json from Codex.');
      return;
    }
    const changes = [];
    if (next.shadeMm !== design.shadeMm) changes.push(`shade ${next.shadeMm} mm`);
    if (next.heightMm !== design.heightMm) changes.push(`height ${next.heightMm} mm`);
    if (next.timeoutSeconds !== design.timeoutSeconds) changes.push(`timeout ${next.timeoutSeconds} seconds`);
    if (next.finish !== design.finish) changes.push(`${next.finish} finish`);
    applyDesign(await window.deviceLab.saveDesign(next));
    message(`Applied ${changes.join(', ')}.`);
  } catch (error) {
    message(error.message.replace(/^.*?Error: /, ''));
  } finally {
    saving = false;
  }
}

select('#prompt-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const input = select('#prompt');
  if (!saving) { void submit(input.value.trim()); input.value = ''; }
});
for (const button of document.querySelectorAll('[data-prompt]')) {
  button.addEventListener('click', () => { void submit(button.dataset.prompt); });
}
select('#daylight').addEventListener('click', () => { sim.setDark(false); showState(); });
select('#dark').addEventListener('click', () => { sim.setDark(true); showState(); });
select('#motion').addEventListener('click', () => { sim.triggerMotion(); showState(); });
select('#advance').addEventListener('click', () => { sim.advance(15); showState(); });
select('#reset').addEventListener('click', () => { sim.reset(); showState(); });
select('#reset-view').addEventListener('click', viewer.resetView);
select('#open-design').addEventListener('click', async () => {
  const error = await window.deviceLab.revealDesign();
  if (error) message(error);
});
select('#run-tests').addEventListener('click', () => {
  const rows = runScenarios(design.timeoutSeconds).map(({ label, pass }) => {
    const row = document.createElement('li');
    const text = document.createElement('span');
    const result = document.createElement('span');
    text.textContent = label;
    result.textContent = pass ? 'Pass' : 'Fail';
    result.className = pass ? 'status' : 'status failure';
    row.append(text, result);
    return row;
  });
  select('#results').replaceChildren(...rows);
});
window.deviceLab.onDesignChanged(({ design: next, error }) => {
  if (error) { message(`Project edit could not be applied. ${error}`); return; }
  if (JSON.stringify(next) !== JSON.stringify(design)) {
    applyDesign(next);
    message('Loaded the updated project file.');
  }
});
window.deviceLab.readDesign().then(applyDesign).catch((error) => { applyDesign(defaults); message(error.message); });
