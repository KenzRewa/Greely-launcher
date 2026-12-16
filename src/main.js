const { app, BrowserWindow, ipcMain, dialog, shell } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const os = require('node:os');

const APP_DIR = path.join(app.getPath('userData'), 'greery');
const PROFILE_FILE = path.join(APP_DIR, 'profiles.json');

async function ensureStore() {
  await fs.mkdir(APP_DIR, { recursive: true });
  try { await fs.access(PROFILE_FILE); }
  catch { await fs.writeFile(PROFILE_FILE, JSON.stringify({ profiles: [] }, null, 2)); }
}

async function readProfiles() {
  await ensureStore();
  try {
    const data = JSON.parse(await fs.readFile(PROFILE_FILE, 'utf8'));
    return Array.isArray(data.profiles) ? data.profiles : [];
  } catch { return []; }
}

async function writeProfiles(profiles) {
  await ensureStore();
  await fs.writeFile(PROFILE_FILE, JSON.stringify({ profiles }, null, 2), 'utf8');
  return profiles;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1180, height: 760, minWidth: 900, minHeight: 620,
    backgroundColor: '#090d0b',
    title: 'GREERY Launcher',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

ipcMain.handle('app:info', () => ({ version: app.getVersion(), platform: process.platform, arch: process.arch, memoryGb: Math.round(os.totalmem() / 1024 ** 3) }));
ipcMain.handle('profiles:list', readProfiles);
ipcMain.handle('profiles:add', async (_event, name) => {
  const clean = String(name || '').trim().slice(0, 32);
  if (!clean) throw new Error('Nama profil wajib diisi.');
  const profiles = await readProfiles();
  if (profiles.some(p => p.name.toLowerCase() === clean.toLowerCase())) throw new Error('Nama profil sudah digunakan.');
  const next = [...profiles, { id: crypto.randomUUID(), name: clean, gameDir: '', edition: 'java', createdAt: new Date().toISOString() }];
  await writeProfiles(next);
  return next;
});
ipcMain.handle('profiles:remove', async (_event, id) => {
  const profiles = (await readProfiles()).filter(p => p.id !== id);
  await writeProfiles(profiles);
  return profiles;
});
ipcMain.handle('profiles:choose-folder', async (_event, id) => {
  const result = await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'], title: 'Pilih folder instance Minecraft' });
  if (result.canceled || !result.filePaths[0]) return null;
  const profiles = await readProfiles();
  const updated = profiles.map(p => p.id === id ? { ...p, gameDir: result.filePaths[0] } : p);
  await writeProfiles(updated);
  return updated;
});
ipcMain.handle('minecraft:manifest', async () => {
  const response = await fetch('https://piston-meta.mojang.com/mc/game/version_manifest_v2.json');
  if (!response.ok) throw new Error('Manifest Minecraft tidak dapat diakses.');
  const data = await response.json();
  return data.versions.map(v => ({ id: v.id, type: v.type, releaseTime: v.releaseTime, url: v.url })).slice(0, 250);
});
ipcMain.handle('modrinth:search', async (_event, query) => {
  const q = String(query || '').trim().slice(0, 100);
  const url = new URL('https://api.modrinth.com/v2/search');
  url.searchParams.set('query', q);
  url.searchParams.set('limit', '20');
  url.searchParams.set('facets', '[["project_type:mod"]]');
  const response = await fetch(url, { headers: { 'User-Agent': 'GREERY-Launcher/1.0.0 (https://github.com/KenzRewa/Greely-launcher)' } });
  if (!response.ok) throw new Error('Modrinth sedang tidak tersedia.');
  const data = await response.json();
  return data.hits.map(p => ({ id: p.project_id, slug: p.slug, title: p.title, description: p.description, downloads: p.downloads, icon: p.icon_url, clientSide: p.client_side, serverSide: p.server_side }));
});
ipcMain.handle('modrinth:versions', async (_event, projectId) => {
  const id = String(projectId || '');
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) throw new Error('ID mod tidak valid.');
  const response = await fetch('https://api.modrinth.com/v2/project/' + encodeURIComponent(id) + '/version');
  if (!response.ok) throw new Error('Versi mod tidak ditemukan.');
  const data = await response.json();
  return data.slice(0, 50).map(v => ({ id: v.id, name: v.name, versionNumber: v.version_number, gameVersions: v.game_versions, loaders: v.loaders, files: v.files.map(f => ({ url: f.url, filename: f.filename, primary: f.primary })) }));
});
ipcMain.handle('modrinth:install', async (_event, payload) => {
  const profiles = await readProfiles();
  const profile = profiles.find(p => p.id === payload?.profileId);
  if (!profile || !profile.gameDir) throw new Error('Pilih folder game pada profil terlebih dahulu.');
  const fileUrl = new URL(String(payload.url));
  if (fileUrl.protocol !== 'https:' || fileUrl.hostname !== 'cdn.modrinth.com') throw new Error('Sumber file tidak diizinkan.');
  const filename = path.basename(String(payload.filename || 'mod.jar'));
  if (!filename.toLowerCase().endsWith('.jar') || filename.includes('..')) throw new Error('File mod tidak valid.');
  const modsDir = path.join(profile.gameDir, 'mods');
  await fs.mkdir(modsDir, { recursive: true });
  const target = path.join(modsDir, filename);
  const response = await fetch(fileUrl);
  if (!response.ok) throw new Error('Download mod gagal.');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 150 * 1024 * 1024) throw new Error('Ukuran mod melebihi batas 150 MB.');
  await fs.writeFile(target, bytes, { flag: 'wx' }).catch(err => {
    if (err.code === 'EEXIST') throw new Error('Mod dengan nama file tersebut sudah ada.');
    throw err;
  });
  return { filename, path: target, bytes: bytes.length };
});
ipcMain.handle('minecraft:open-java', async () => {
  const candidates = [
    path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Minecraft Launcher', 'MinecraftLauncher.exe'),
    path.join(process.env.LOCALAPPDATA || '', 'Programs', 'Minecraft Launcher', 'MinecraftLauncher.exe')
  ];
  for (const candidate of candidates) {
    try { await fs.access(candidate); await shell.openPath(candidate); return { opened: true }; } catch {}
  }
  await shell.openExternal('https://www.minecraft.net/download');
  return { opened: false };
});
ipcMain.handle('minecraft:open-bedrock', async () => {
  try { await shell.openExternal('minecraft://'); return { opened: true }; }
  catch { await shell.openExternal('https://www.minecraft.net/download'); return { opened: false }; }
});
ipcMain.handle('links:open', async (_event, url) => {
  const parsed = new URL(String(url));
  if (!['https:', 'http:'].includes(parsed.protocol)) throw new Error('Tautan tidak diizinkan.');
  await shell.openExternal(parsed.toString());
  return true;
});

app.whenReady().then(() => {
  ensureStore();
  createWindow();
  app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
