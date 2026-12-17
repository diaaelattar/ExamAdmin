const { app, BrowserWindow, Menu, ipcMain, dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');

// نسخة محمولة: البيانات بجانب البرنامج في مجلد data
const base = app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..');
const installed = (() => { try { return require('./package.json').distribution === 'installer'; } catch { return false; } })();
// نسخة التثبيت: البيانات في AppData (تبقى عند التحديث والإزالة). النسخة المحمولة: بجوار البرنامج.
let dataDir = installed ? path.join(process.env.APPDATA || app.getPath('appData'), 'ExamAdmin') : path.join(base, 'data');
try { fs.mkdirSync(path.join(dataDir, 'db'), { recursive: true }); fs.accessSync(dataDir, fs.constants.W_OK); }
catch { // مجلد البرنامج غير قابل للكتابة (مثل Program Files أو داخل ملف مضغوط): نستخدم AppData
  dataDir = path.join(process.env.APPDATA || app.getPath('appData'), 'ExamAdmin');
  fs.mkdirSync(path.join(dataDir, 'db'), { recursive: true });
}
const dbDir = path.join(dataDir, 'db');
app.setPath('userData', path.join(dataDir, 'electron'));
const logErr = (m) => { try { fs.appendFileSync(path.join(dataDir, 'error-log.txt'), `[${new Date().toISOString()}] ${m}\n`); } catch { /* ignore */ } };
process.on('uncaughtException', (e) => { logErr(String(e && e.stack || e)); try { dialog.showErrorBox('خطأ في البرنامج', `${e && e.message}\n\nسجل الأخطاء: ${path.join(dataDir, 'error-log.txt')}`); } catch { /* ignore */ } });
const fileOf = (k) => path.join(dbDir, `${encodeURIComponent(k)}.json`);

ipcMain.on('ds:get', (e, k) => { try { e.returnValue = fs.readFileSync(fileOf(k), 'utf8'); } catch { e.returnValue = null; } });
ipcMain.on('ds:set', (e, k, v) => {
  try {
    const f = fileOf(k); const tmp = `${f}.tmp`;
    fs.writeFileSync(tmp, v, 'utf8');
    if (fs.existsSync(f)) fs.copyFileSync(f, `${f}.prev`); // نسخة السلامة الأخيرة
    fs.renameSync(tmp, f);
    e.returnValue = true;
  } catch { e.returnValue = false; }
});
ipcMain.on('ds:del', (e, k) => { try { fs.unlinkSync(fileOf(k)); } catch { /* ignore */ } e.returnValue = true; });
ipcMain.on('ds:dir', (e) => { e.returnValue = dataDir; });

// نسخة احتياطية يومية تلقائية لكل البيانات (آخر 14 يومًا)
function dailyBackup() {
  try {
    const bdir = path.join(dataDir, 'backups'); fs.mkdirSync(bdir, { recursive: true });
    const day = new Date().toISOString().slice(0, 10);
    const target = path.join(bdir, day);
    if (!fs.existsSync(target)) {
      fs.mkdirSync(target);
      fs.readdirSync(dbDir).filter((f) => f.endsWith('.json')).forEach((f) => fs.copyFileSync(path.join(dbDir, f), path.join(target, f)));
    }
    fs.readdirSync(bdir).sort().slice(0, -14).forEach((d) => fs.rmSync(path.join(bdir, d), { recursive: true, force: true }));
  } catch { /* ignore */ }
}

const stateFile = path.join(dataDir, 'window.json');
const readState = () => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } };

if (!app.requestSingleInstanceLock()) app.quit();
let win;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function create() {
  dailyBackup();
  const st = readState();
  win = new BrowserWindow({
    width: st.width || 1366, height: st.height || 860, x: st.x, y: st.y, minWidth: 1000, minHeight: 640,
    title: 'إدارة الامتحانات', icon: path.join(__dirname, 'icon.png'), autoHideMenuBar: true, backgroundColor: '#eef2f7', show: false,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true }
  });
  if (st.max) win.maximize();
  win.once('ready-to-show', () => win.show());
  const save = () => { try { const b = win.getNormalBounds(); fs.writeFileSync(stateFile, JSON.stringify({ ...b, max: win.isMaximized() })); } catch { /* ignore */ } };
  win.on('close', save);
  Menu.setApplicationMenu(Menu.buildFromTemplate([
    { label: 'الملف', submenu: [
      { label: 'فتح مجلد البيانات', click: () => shell.openPath(dataDir) },
      { label: 'ملء الشاشة', accelerator: 'F11', click: () => win.setFullScreen(!win.isFullScreen()) },
      { label: 'تكبير', accelerator: 'CmdOrCtrl+=', click: () => win.webContents.setZoomLevel(win.webContents.getZoomLevel() + 0.5) },
      { label: 'تصغير', accelerator: 'CmdOrCtrl+-', click: () => win.webContents.setZoomLevel(win.webContents.getZoomLevel() - 0.5) },
      { type: 'separator' }, { role: 'quit', label: 'خروج' }] }
  ]));
  win.webContents.on('did-fail-load', (e, code, desc) => logErr(`did-fail-load ${code} ${desc}`));
  win.webContents.on('render-process-gone', (e, d) => logErr(`render-process-gone ${d.reason}`));
  win.loadFile(path.join(__dirname, 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'allow' }));
}
app.whenReady().then(create);
app.on('window-all-closed', () => app.quit());
