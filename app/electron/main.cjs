// The desktop version: the same page, in a borderless, see-through window
// so only the notebook paper shows on your desktop.
const { app, BrowserWindow, Menu, ipcMain, protocol, net, shell, screen } = require("electron");
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");

const DIST = path.join(__dirname, "..", "dist");
const STATE_FILE = () => path.join(app.getPath("userData"), "window.json");
const DEFAULT_SIZE = { width: 330, height: 460 };
const IS_MAC = process.platform === "darwin";
const IS_WINDOWS = process.platform === "win32";

// Windows groups taskbar buttons and "open when I log in" by this id; it matches the installer's
if (IS_WINDOWS) app.setAppUserModelId("local.resolution.note");

// serve the built site from app://page/ so its "/assets/..." paths work and the list
// is saved under one steady address
protocol.registerSchemesAsPrivileged([
  { scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE(), "utf8"));
  } catch {
    return {};
  }
}

// for checking the layout: RESOLUTION_SNAP=out.png saves a picture of the window, then quits
const SNAP = process.env.RESOLUTION_SNAP;
if (SNAP) app.setPath("userData", path.join(app.getPath("temp"), "resolution-snap"));
// for testing with a throwaway list: RESOLUTION_USERDATA=/some/folder
if (process.env.RESOLUTION_USERDATA) app.setPath("userData", process.env.RESOLUTION_USERDATA);

let state = {};
let saveTimer = null;
function saveState(patch) {
  state = { ...state, ...patch };
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    try {
      fs.writeFileSync(STATE_FILE(), JSON.stringify(state));
    } catch {
      /* best effort */
    }
  }, 300);
}

// put the window back where it was, as long as that spot is still on a screen
function startBounds() {
  const b = state.frame;
  if (b) {
    const onScreen = screen.getAllDisplays().some(({ workArea: a }) =>
      b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 20 && b.y < a.y + a.height - 80
    );
    if (onScreen) return b;
  }
  const { workArea: a } = screen.getPrimaryDisplay();
  return {
    ...DEFAULT_SIZE,
    x: Math.round(a.x + a.width - DEFAULT_SIZE.width - 40),
    y: Math.round(a.y + 40),
  };
}

let win = null;

function setPinned(pinned) {
  saveState({ pinned });
  if (!win) return;
  win.setAlwaysOnTop(pinned, "floating");
  // Mac only: Windows has no per-desktop setting to change here
  if (IS_MAC) win.setVisibleOnAllWorkspaces(pinned, { visibleOnFullScreen: false });
  win.webContents.send("pinned", pinned);
}

function createWindow() {
  win = new BrowserWindow({
    ...startBounds(),
    minWidth: 240,
    minHeight: 300,
    frame: false,
    transparent: true,
    hasShadow: false, // the paper draws its own shadow
    backgroundColor: "#00000000",
    show: false,
    fullscreenable: false,
    // the note usually sits behind the app you're working in; without this, the first
    // click on it only brings it forward and never reaches the button you clicked
    acceptFirstMouse: true,
    title: "My New Year’s Resolution",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      sandbox: true,
      spellcheck: true,
    },
  });

  win.loadURL("app://page/index.html");
  win.once("ready-to-show", () => {
    setPinned(state.pinned ?? true);
    win.show();
    if (process.env.RESOLUTION_PRINT_CLOSE) {
      setTimeout(async () => {
        win.webContents.on("console-message", (e) => console.log("PAGE", e.message));
        await win.webContents.executeJavaScript(
          'document.addEventListener("pointerdown", (e) => console.log("down", e.target.closest("button")?.className || e.target.className), true); 0'
        );
        // screen spots of the ×, the tape (a drag handle) and the add line, for tests that use a real mouse
        const rects = JSON.parse(
          await win.webContents.executeJavaScript(
            'JSON.stringify([".desk-close", ".tape-left", ".add-input", ".sheet-head"].map((s) => document.querySelector(s).getBoundingClientRect()))'
          )
        );
        const w = win.getBounds();
        const mid = (b) => [Math.round(w.x + b.x + b.width / 2), Math.round(w.y + b.y + b.height / 2)];
        const [close, tape, add] = rects.map(mid);
        const head = [Math.round(w.x + rects[3].x + rects[3].width - 14), Math.round(w.y + rects[3].y + rects[3].height - 8)]; // header corner, a drag area
        console.log(`CLOSE_AT ${close[0]} ${close[1]}`);
        // a file path instead of "1" writes them there (Windows apps have no console to print to)
        if (process.env.RESOLUTION_PRINT_CLOSE !== "1")
          fs.writeFileSync(process.env.RESOLUTION_PRINT_CLOSE, JSON.stringify({ close, tape, add, head }));
      }, 1500);
    }
    if (SNAP) {
      setTimeout(async () => {
        await win.webContents.executeJavaScript(process.env.RESOLUTION_SNAP_JS || "0");
        setTimeout(async () => {
          if (process.env.RESOLUTION_SNAP_CHECK) {
            const out = await win.webContents.executeJavaScript(process.env.RESOLUTION_SNAP_CHECK);
            fs.writeFileSync(SNAP + ".json", JSON.stringify(out, null, 2));
          }
          fs.writeFileSync(SNAP, (await win.webContents.capturePage()).toPNG());
          app.quit();
        }, 1500);
      }, 1500);
    }
  });

  const remember = () => saveState({ frame: win.getBounds() });
  win.on("moved", remember);
  win.on("resized", remember);
  win.on("close", () => win.webContents.session.flushStorageData());
  win.on("closed", () => (win = null));

  // links open in the browser, never inside the note
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });

  // right-click menu
  win.webContents.on("context-menu", (_e, params) => showMenu(params, "page"));
  // On Windows, right-clicking the parts you drag the note by (the title strip, the holes,
  // the tape) would also open the system's Move/Size/Close menu. The page already shows
  // ours there, so just keep the system one away.
  win.on("system-context-menu", (e) => e.preventDefault());

  // pictures go straight to Downloads and show up in Finder or File Explorer
  win.webContents.session.on("will-download", (_e, item) => {
    const target = path.join(app.getPath("downloads"), item.getFilename());
    item.setSavePath(target);
    item.once("done", (_ev, result) => {
      if (result === "completed") shell.showItemInFolder(target);
    });
  });
}

function showMenu(params = { isEditable: false, dictionarySuggestions: [] }, from = "") {
  if (!win) return;
  const log = process.env.RESOLUTION_PRINT_CLOSE;
  if (log && log !== "1") fs.appendFileSync(`${log}.menu.txt`, `menu opened from the ${from}\n`);
  const editing = params.isEditable
    ? [
        ...params.dictionarySuggestions.slice(0, 3).map((word) => ({
          label: word,
          click: () => win.webContents.replaceMisspelling(word),
        })),
        ...(params.dictionarySuggestions.length ? [{ type: "separator" }] : []),
        { role: "cut" },
        { role: "copy" },
        { role: "paste" },
        { type: "separator" },
      ]
    : [];
  Menu.buildFromTemplate([
    ...editing,
    { label: "Keep on top", type: "checkbox", checked: Boolean(state.pinned), click: (i) => setPinned(i.checked) },
    {
      label: "Open when I log in",
      type: "checkbox",
      checked: app.getLoginItemSettings().openAtLogin,
      enabled: app.isPackaged,
      click: (i) => app.setLoginItemSettings({ openAtLogin: i.checked }),
    },
    { label: "Save as a picture", click: () => win.webContents.send("save-picture") },
    { type: "separator" },
    { label: "Reset size and spot", click: () => win.setBounds({ ...startBoundsDefault() }) },
    { type: "separator" },
    { role: "quit", label: "Quit" },
  ]).popup({ window: win });
}

function startBoundsDefault() {
  const { workArea: a } = screen.getPrimaryDisplay();
  return { ...DEFAULT_SIZE, x: Math.round(a.x + a.width - DEFAULT_SIZE.width - 40), y: Math.round(a.y + 40) };
}

// Chromium writes the list to disk lazily; push it out whenever the page saves,
// and before any quit, so nothing typed is lost if the app is stopped suddenly
let flushTimer = null;
ipcMain.on("saved", () => {
  clearTimeout(flushTimer);
  flushTimer = setTimeout(() => win?.webContents.session.flushStorageData(), 250);
});
app.on("before-quit", () => win?.webContents.session.flushStorageData());
for (const sig of ["SIGTERM", "SIGINT", "SIGHUP"]) {
  process.on(sig, () => {
    try {
      win?.webContents.session.flushStorageData();
    } finally {
      app.quit();
    }
  });
}

ipcMain.handle("get-pinned", () => Boolean(state.pinned ?? true));
ipcMain.on("set-pinned", (_e, pinned) => setPinned(Boolean(pinned)));
ipcMain.on("close", () => win?.close());

// one note at a time: opening it again brings the existing one forward
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      win.show();
      win.focus();
    }
  });

  app.whenReady().then(() => {
    state = readState();
    protocol.handle("app", (request) => {
      const { pathname } = new URL(request.url);
      const file = path.normalize(path.join(DIST, decodeURIComponent(pathname)));
      if (!file.startsWith(DIST)) return new Response("Not found", { status: 404 });
      const target = fs.existsSync(file) && fs.statSync(file).isFile() ? file : path.join(DIST, "index.html");
      return net.fetch(pathToFileURL(target).toString());
    });
    createWindow();
    app.on("activate", () => {
      if (!win) createWindow();
      else win.show();
    });
  });

  app.on("window-all-closed", () => app.quit());
}
