const { app, BrowserWindow, ipcMain, protocol, dialog, shell, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

let mainWindow;
let currentCacheDir = '';

// In-memory index: filename (no ext) → full backup file path
const backupIndex = new Map();

function detectMimeType(buf) {
  if (buf.length < 12) return null;
  const b = buf;
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image/jpeg';
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4E && b[3] === 0x47) return 'image/png';
  if (b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46) return 'image/gif';
  if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 &&
      b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) return 'image/webp';
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'video/webm';
  if (b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'video/mp4';
  return null;
}

function mimeToExt(mime) {
  const map = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif',
                'image/webp': 'webp', 'video/webm': 'webm', 'video/mp4': 'mp4' };
  return map[mime] || 'bin';
}

// ── Config ────────────────────────────────────────────────────────────────────
const CONFIG_PATH = path.join(app.getPath('userData'), 'config.json');
function loadConfig() {
  try { return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')); } catch { return {}; }
}
function saveConfig(data) {
  try { fs.writeFileSync(CONFIG_PATH, JSON.stringify(data, null, 2)); } catch {}
}

// ── Backup ────────────────────────────────────────────────────────────────────
function getBackupDir() {
  return loadConfig().backupDir || path.join(app.getPath('userData'), 'favourites-backup');
}

function buildBackupIndex() {
  backupIndex.clear();
  const dir = getBackupDir();
  if (!fs.existsSync(dir)) return;
  for (const f of fs.readdirSync(dir)) {
    const dot = f.lastIndexOf('.');
    if (dot > 0) backupIndex.set(f.slice(0, dot), path.join(dir, f));
  }
}

function ensureBackupDir() {
  const dir = getBackupDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

// ── Protocol ──────────────────────────────────────────────────────────────────
protocol.registerSchemesAsPrivileged([
  { scheme: 'cacheviewer', privileges: { standard: true, secure: true, stream: true, bypassCSP: true } }
]);

function serveFile(filePath) {
  const stat = fs.statSync(filePath);
  return { stat, data: null, filePath }; // lazy read
}

app.whenReady().then(() => {
  buildBackupIndex();

  protocol.handle('cacheviewer', (request) => {
    const url = new URL(request.url);
    const filename = decodeURIComponent(url.hostname);

    // Try live cache first, then backup
    let filePath = path.join(currentCacheDir, filename);
    if (!fs.existsSync(filePath)) {
      const backup = backupIndex.get(filename);
      if (backup && fs.existsSync(backup)) filePath = backup;
      else return new Response('Not found', { status: 404 });
    }

    try {
      const stat = fs.statSync(filePath);
      const rangeHeader = request.headers.get('range');
      const data = fs.readFileSync(filePath);
      const mime = detectMimeType(data) || 'application/octet-stream';

      if (rangeHeader) {
        const match = /bytes=(\d*)-(\d*)/.exec(rangeHeader);
        const start = match[1] ? parseInt(match[1]) : 0;
        const end   = match[2] ? parseInt(match[2]) : stat.size - 1;
        const chunk = data.slice(start, end + 1);
        return new Response(chunk, {
          status: 206,
          headers: {
            'Content-Type': mime,
            'Content-Range': `bytes ${start}-${end}/${stat.size}`,
            'Accept-Ranges': 'bytes',
            'Content-Length': String(chunk.length)
          }
        });
      }

      return new Response(data, {
        headers: { 'Content-Type': mime, 'Accept-Ranges': 'bytes', 'Content-Length': String(stat.size) }
      });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });

  mainWindow = new BrowserWindow({
    width: 1280, height: 860, minWidth: 600, minHeight: 400,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false },
    title: 'Discord Cache Viewer',
    backgroundColor: '#1e1f22',
    show: false
  });
  mainWindow.loadFile('index.html');
  mainWindow.once('ready-to-show', () => mainWindow.show());

  buildMenu();
});

function cmd(id) {
  return () => mainWindow.webContents.send('menu-cmd', id);
}

function buildMenu() {
  const template = [
    {
      label: 'File',
      submenu: [
        { label: 'Browse for Cache Folder…', accelerator: 'CmdOrCtrl+O', click: cmd('browse') },
        { label: 'Reload Folder',            accelerator: 'CmdOrCtrl+R', click: cmd('reload') },
        { type: 'separator' },
        { label: 'Save Open File…',          accelerator: 'CmdOrCtrl+S', click: cmd('save') },
        { type: 'separator' },
        { label: 'Back Up All Favourites',                               click: cmd('backup-all') },
        { label: 'Open Backup Folder',                                   click: cmd('open-backup') },
        { label: 'Change Backup Folder…',                               click: cmd('change-backup') },
        { type: 'separator' },
        { role: 'quit' }
      ]
    },
    {
      label: 'View',
      submenu: [
        { label: 'Gallery',       accelerator: 'CmdOrCtrl+1',       click: cmd('view-gallery') },
        { label: 'Favourites',    accelerator: 'CmdOrCtrl+2',       click: cmd('view-favourites') },
        { type: 'separator' },
        { label: 'All Media',     accelerator: 'CmdOrCtrl+Shift+A', click: cmd('filter-all') },
        { label: 'Images Only',   accelerator: 'CmdOrCtrl+Shift+I', click: cmd('filter-image') },
        { label: 'GIFs Only',     accelerator: 'CmdOrCtrl+Shift+G', click: cmd('filter-gif') },
        { label: 'Videos Only',   accelerator: 'CmdOrCtrl+Shift+V', click: cmd('filter-video') },
        { type: 'separator' },
        { role: 'zoomIn' },
        { role: 'zoomOut' },
        { role: 'resetZoom' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
      ]
    },
    {
      label: 'Help',
      submenu: [
        {
          label: 'About',
          click: () => dialog.showMessageBox(mainWindow, {
            type: 'info',
            title: 'Discord Cache Viewer',
            message: 'Discord Cache Viewer',
            detail: 'Browse, view and save media from your Discord desktop cache.\n\nFavourites are automatically backed up so they survive Discord clearing its cache.'
          })
        }
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

app.on('window-all-closed', () => app.quit());

// ── Scan ──────────────────────────────────────────────────────────────────────
ipcMain.on('scan-cache-start', async (event, dirPath) => {
  currentCacheDir = dirPath;
  let allNames;
  try {
    allNames = fs.readdirSync(dirPath).filter(f => f.startsWith('f_'));
  } catch {
    event.sender.send('scan-done', { error: 'Cannot read directory' });
    return;
  }

  const total = allNames.length;
  const allResults = [];
  const BATCH = 60;

  for (let i = 0; i < total; i += BATCH) {
    const batchFound = [];
    for (const filename of allNames.slice(i, i + BATCH)) {
      const filePath = path.join(dirPath, filename);
      try {
        const stat = fs.statSync(filePath);
        const fd = fs.openSync(filePath, 'r');
        const header = Buffer.alloc(12);
        fs.readSync(fd, header, 0, 12, 0);
        fs.closeSync(fd);
        const mime = detectMimeType(header);
        if (mime) {
          const entry = { filename, mime, ext: mimeToExt(mime), size: stat.size, mtime: stat.mtimeMs };
          allResults.push(entry);
          batchFound.push(entry);
        }
      } catch { /* skip */ }
    }
    event.sender.send('scan-progress', { done: Math.min(i + BATCH, total), total, batch: batchFound });
    await new Promise(resolve => setImmediate(resolve));
  }

  allResults.sort((a, b) => b.mtime - a.mtime);
  event.sender.send('scan-done', { files: allResults });
});

// ── File ops ──────────────────────────────────────────────────────────────────
ipcMain.handle('open-folder-dialog', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'], title: 'Select Discord Cache_Data Folder'
  });
  return result.filePaths[0] || null;
});

ipcMain.handle('save-file', async (_, filename, ext) => {
  // Prefer live cache, fall back to backup
  let sourcePath = path.join(currentCacheDir, filename);
  if (!fs.existsSync(sourcePath)) {
    const backup = backupIndex.get(filename);
    if (backup && fs.existsSync(backup)) sourcePath = backup;
  }
  const result = await dialog.showSaveDialog(mainWindow, {
    defaultPath: `${filename}.${ext}`, title: 'Save File',
    filters: [{ name: 'All Files', extensions: ['*'] }]
  });
  if (!result.canceled && result.filePath) {
    fs.copyFileSync(sourcePath, result.filePath);
    return true;
  }
  return false;
});

// ── Favourites ────────────────────────────────────────────────────────────────
const FAV_PATH = path.join(app.getPath('userData'), 'favourites.json');
function loadFavs() {
  try { return JSON.parse(fs.readFileSync(FAV_PATH, 'utf8')); }
  catch { return { items: {}, categories: [] }; }
}
function saveFavs(data) {
  try { fs.writeFileSync(FAV_PATH, JSON.stringify(data, null, 2)); } catch {}
}

ipcMain.handle('get-favs', () => loadFavs());

ipcMain.handle('toggle-fav', (_, fileInfo) => {
  const data = loadFavs();
  if (data.items[fileInfo.filename]) {
    // Unfavouriting — delete backup copy
    const backupPath = backupIndex.get(fileInfo.filename);
    if (backupPath && fs.existsSync(backupPath)) {
      try { fs.unlinkSync(backupPath); } catch {}
    }
    backupIndex.delete(fileInfo.filename);
    delete data.items[fileInfo.filename];
  } else {
    // Favouriting — copy file to backup folder
    const backupDir = ensureBackupDir();
    const src  = path.join(currentCacheDir, fileInfo.filename);
    const dest = path.join(backupDir, `${fileInfo.filename}.${fileInfo.ext}`);
    let backedUp = false;
    try {
      fs.copyFileSync(src, dest);
      backupIndex.set(fileInfo.filename, dest);
      backedUp = true;
    } catch (e) {
      console.error('Backup copy failed:', e.message);
    }
    data.items[fileInfo.filename] = { ...fileInfo, categories: [], addedAt: Date.now(), backedUp };
  }
  saveFavs(data);
  return data;
});

ipcMain.handle('set-item-cats', (_, filename, categories) => {
  const data = loadFavs();
  if (data.items[filename]) data.items[filename].categories = categories;
  saveFavs(data);
  return data;
});

ipcMain.handle('add-category', (_, name) => {
  const data = loadFavs();
  if (!data.categories.includes(name)) data.categories.push(name);
  saveFavs(data);
  return data;
});

ipcMain.handle('delete-category', (_, name) => {
  const data = loadFavs();
  data.categories = data.categories.filter(c => c !== name);
  for (const item of Object.values(data.items)) item.categories = item.categories.filter(c => c !== name);
  saveFavs(data);
  return data;
});

ipcMain.handle('rename-category', (_, oldName, newName) => {
  const data = loadFavs();
  data.categories = data.categories.map(c => c === oldName ? newName : c);
  for (const item of Object.values(data.items)) item.categories = item.categories.map(c => c === oldName ? newName : c);
  saveFavs(data);
  return data;
});

// ── Backup folder management ──────────────────────────────────────────────────
ipcMain.handle('get-backup-dir', () => getBackupDir());

ipcMain.handle('change-backup-dir', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    properties: ['openDirectory'], title: 'Select Backup Folder'
  });
  if (!result.filePaths[0]) return null;
  const config = loadConfig();
  config.backupDir = result.filePaths[0];
  saveConfig(config);
  buildBackupIndex();
  return result.filePaths[0];
});

ipcMain.handle('open-backup-dir', () => {
  const dir = ensureBackupDir();
  shell.openPath(dir);
});

ipcMain.handle('backup-all-favs', () => {
  const data = loadFavs();
  const backupDir = ensureBackupDir();
  let backed = 0, failed = 0, skipped = 0;

  for (const [filename, item] of Object.entries(data.items)) {
    if (item.backedUp && backupIndex.has(filename)) { skipped++; continue; }

    const src  = path.join(currentCacheDir, filename);
    const dest = path.join(backupDir, `${filename}.${item.ext}`);
    try {
      fs.copyFileSync(src, dest);
      backupIndex.set(filename, dest);
      item.backedUp = true;
      backed++;
    } catch {
      failed++;
    }
  }

  saveFavs(data);
  return { backed, failed, skipped };
});

ipcMain.handle('check-file-source', (_, filename) => {
  const inCache  = fs.existsSync(path.join(currentCacheDir, filename));
  const backupPath = backupIndex.get(filename);
  const inBackup = !!(backupPath && fs.existsSync(backupPath));
  return { inCache, inBackup };
});

ipcMain.handle('get-backup-stats', () => {
  const dir = getBackupDir();
  if (!fs.existsSync(dir)) return { count: 0, size: 0, dir };
  const files = fs.readdirSync(dir);
  let size = 0;
  for (const f of files) {
    try { size += fs.statSync(path.join(dir, f)).size; } catch {}
  }
  return { count: files.length, size, dir };
});

// ── Misc ──────────────────────────────────────────────────────────────────────
ipcMain.handle('get-default-cache-dir', () => {
  const config = loadConfig();
  if (config.lastDir && fs.existsSync(config.lastDir)) return config.lastDir;
  const preferred = path.join(app.getPath('appData'), 'discord', 'Cache', 'Cache_Data');
  if (fs.existsSync(preferred)) return preferred;
  const local = path.join(__dirname, 'Cache_Data');
  if (fs.existsSync(local)) return local;
  return preferred;
});

ipcMain.handle('save-last-dir', (_, dirPath) => {
  const config = loadConfig();
  config.lastDir = dirPath;
  saveConfig(config);
});
