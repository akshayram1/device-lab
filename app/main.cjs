const { app, BrowserWindow, ipcMain, shell } = require('electron');
const { execFile } = require('node:child_process');
const { watch } = require('node:fs');
const fs = require('node:fs/promises');
const path = require('node:path');

if (process.env.DEVICE_LAB_DATA) app.setPath('userData', process.env.DEVICE_LAB_DATA);

const appRoot = path.resolve(__dirname, '..');
let window;
let watcher;
let readTimer;
let geometryQueue = Promise.resolve();

async function openLab() {
  const { defaults, validateDesign } = await import('./design.js');
  const projectFolder = path.join(app.getPath('userData'), 'motion-lamp');
  const projectFile = path.join(projectFolder, 'lamp.project.json');
  await fs.mkdir(projectFolder, { recursive: true });
  await fs.writeFile(projectFile, JSON.stringify(defaults, null, 2) + '\n', { flag: 'wx' }).catch((error) => {
    if (error.code !== 'EEXIST') throw error;
  });
  const readDesign = async () => validateDesign(JSON.parse(await fs.readFile(projectFile, 'utf8')));
  const notifyDesign = async () => {
    try {
      const design = await readDesign();
      window?.webContents.send('design:changed', { design });
    } catch (error) {
      window?.webContents.send('design:changed', { error: error.message });
    }
  };

  ipcMain.handle('design:read', readDesign);
  ipcMain.handle('design:save', async (_, input) => {
    const design = validateDesign(input);
    const pending = projectFile + '.tmp';
    await fs.writeFile(pending, JSON.stringify(design, null, 2) + '\n');
    await fs.rename(pending, projectFile);
    return design;
  });
  ipcMain.handle('design:reveal', () => shell.openPath(projectFolder));
  ipcMain.handle('model:generate', (_, input) => {
    const design = validateDesign(input);
    const result = geometryQueue.then(() => generateModel(design, projectFolder));
    geometryQueue = result.catch(() => {});
    return result;
  });

  function createWindow() {
    window = new BrowserWindow({
      width: 1380, height: 920, minWidth: 850, minHeight: 630,
      backgroundColor: '#101418', title: 'Device Lab',
      webPreferences: { preload: path.join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true },
    });
    window.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    window.webContents.on('will-navigate', (event) => event.preventDefault());
    window.on('closed', () => { window = null; });
    window.loadFile(path.join(__dirname, 'index.html'));
  }

  watcher = watch(projectFolder, (_, file) => {
    if (file && file !== path.basename(projectFile)) return;
    clearTimeout(readTimer);
    readTimer = setTimeout(notifyDesign, 120);
  });
  createWindow();
  app.on('activate', () => { if (!window) createWindow(); });
}

async function generateModel(design, projectFolder) {
  const scratch = await fs.mkdtemp(path.join(projectFolder, 'model-'));
  const output = path.join(scratch, 'lamp.glb');
  const python = path.join(appRoot, '.venv', 'bin', 'python');
  try {
    await new Promise((resolve, reject) => {
      const child = execFile(python, [path.join(appRoot, 'geometry', 'lamp.py'), output], { timeout: 45000 }, (error, _, stderr) => {
        if (error) reject(new Error(error.code === 'ENOENT' ? 'Install the geometry worker with uv sync --python 3.13.' : (stderr.trim().split('\n').at(-1) || error.message)));
        else resolve();
      });
      child.stdin.on('error', () => {});
      child.stdin.end(JSON.stringify(design));
    });
    return await fs.readFile(output);
  } finally {
    await fs.rm(scratch, { recursive: true, force: true });
  }
}

app.whenReady().then(openLab).catch((error) => { console.error(error); app.quit(); });
app.on('window-all-closed', () => app.quit());
app.on('before-quit', () => { watcher?.close(); clearTimeout(readTimer); });
