# New Year's Resolution Notes

A little notebook page that sits on your desktop all year and keeps your New Year's resolutions in sight.

Write your goals on the ruled lines, cross them off with a pen stroke as you finish them, and get a **"Done."** stamp when every one is checked. It isn't a website you have to remember to visit. It's a small floating note that stays on your screen.

<p align="center">
  <img src="docs/screenshot.png" alt="The note floating on a desktop with three resolutions, one crossed off" width="340">
</p>

---

## Download

| | Download | Works on |
|---|---|---|
| **Mac** | [Download for Mac (.dmg)](https://github.com/strawluck/new-years-resolution-notes/releases/latest/download/My-New-Years-Resolution.dmg) | Macs with Apple chips (M1 or newer) |
| **Windows** | [Download for Windows (.exe)](https://github.com/strawluck/new-years-resolution-notes/releases/latest/download/My-New-Years-Resolution-Setup.exe) | Windows 10 and 11 |

These links always give you the newest version. Every version, with notes on what changed, is on the [Releases page](https://github.com/strawluck/new-years-resolution-notes/releases).

### Installing

- **Mac:** open the `.dmg` and drag the note into your Applications folder, then open it from there.
- **Windows:** run the installer. It takes a few seconds, needs no admin password, and opens the note when it's done. You'll also get a desktop shortcut and a Start menu entry.

### "Can't verify the developer" / "Windows protected your PC"

The app isn't signed with a paid developer certificate yet, so your computer warns you the first time. That happens with most small indie apps. You only have to get past it once:

- **Mac:** go to **System Settings → Privacy & Security**, scroll down, and click **Open Anyway**.
- **Windows:** in the blue box, click **More info**, then **Run anyway**.

---

## What it does

- **Write goals on the lines.** Type on the empty line and press Enter. Long goals wrap onto the next line.
- **Check them off.** Click the circle and a hand-drawn line strikes the goal through.
- **"Done." stamp.** Check off every goal and a stamp lands on the page.
- **Edit or erase.** Click any goal to change its wording, or erase it with the ×. Erased by mistake? Click **undo** on the little slip that pops up.
- **Name your page.** Click the title ("2027 New Year's Resolution") and type your own.
- **Move it anywhere.** Drag it by the top of the page: the holes, the tape or the space around the title.
- **Close it** with the small × that appears in the top-left corner when you hover over the page.

**Right-click the note** for more:

| Option | What it does |
|---|---|
| Keep on top | Keeps the note above your other windows (on by default) |
| Open when I log in | Starts the note automatically when you turn on your computer |
| Save as a picture | Saves a PNG of your page to your Downloads folder |
| Reset size and spot | Puts the note back in the top-right corner at its normal size |
| Quit | Closes the note |

---

## Your privacy

Everything stays on your own computer. There are no accounts and no tracking, and nothing is sent over the internet.

Your goals are saved automatically as you type, in the app's own folder:

- **Mac:** `~/Library/Application Support/My New Year's Resolution`
- **Windows:** `%APPDATA%\My New Year's Resolution`

## Uninstalling

- **Mac:** quit the note, then drag it from Applications to the Trash.
- **Windows:** go to **Settings → Apps → Installed apps**, find "My New Year's Resolution" and click **Uninstall**.

To erase your saved goals too, delete the folder listed under [Your privacy](#your-privacy).

---

## How it was built

| Tool | What it's used for |
|---|---|
| [React](https://react.dev) | Builds the page itself: the lines, goals, buttons and animations |
| [Vite](https://vite.dev) | Turns the code into the finished page, and runs a live preview while working on it |
| [Electron](https://www.electronjs.org) | Wraps the page into a real desktop app for Mac and Windows |
| Plain CSS | All the visuals: paper texture, shadows, tape, the pen strike, the stamp |
| [Kalam](https://fonts.google.com/specimen/Kalam) & [Instrument Sans](https://fonts.google.com/specimen/Instrument+Sans) | The handwriting font and the plain font, bundled into the app so it works offline |
| [html-to-image](https://github.com/bubkoo/html-to-image) | "Save as a picture" |
| [electron-builder](https://www.electron.build) & [Electron Packager](https://github.com/electron/packager) | Make the Windows installer and the Mac app |
| [GitHub Actions](https://docs.github.com/actions) | Builds and tests the Windows version on a real Windows computer every time the code changes |

## How it works

The whole app is really **a web page wearing a desktop-app costume.**

1. **The page** (`app/src/`) is the notebook: the lines, your goals, the animations. It's written in React, the same way you'd build a website.
2. **The desktop shell** (`app/electron/`) is a small program that opens that page in a window **with no frame and a see-through background**, so all you see on your desktop is the paper. It also handles things a web page can't do on its own: keeping the note on top, the right-click menu, starting when you log in, and remembering where you left the window.
3. **Saving** uses the browser's built-in storage (`localStorage`), which lives inside the app's folder on your computer. Every change is written to disk right away, so nothing is lost if the computer shuts down suddenly.
4. **Packaging** bundles the page and the shell together into a `.dmg` for Mac and a `.exe` installer for Windows, which go on the Releases page.

The same page also works as a regular website in a browser, with a darker "desk at midnight" background, a countdown clock and a soft light that follows your cursor. Inside the desktop app those extras are switched off, so only the paper shows.

### Where things are

```
new-years-resolution-notes/
├── app/                      the app itself
│   ├── src/
│   │   ├── App.jsx           the notebook page: goals, title, animations, saving
│   │   ├── main.jsx          starts the page
│   │   └── styles/           how everything looks (paper, ink, tape, stamp)
│   ├── electron/
│   │   ├── main.cjs          the desktop shell: the see-through window, menu, saving
│   │   ├── preload.cjs       the safe bridge between the page and the shell
│   │   └── package.mjs       builds the Mac app and .dmg
│   ├── electron-builder.yml  settings for the Windows installer
│   ├── build/                app icons
│   └── public/               icons and files for the website version
├── .github/                  the automatic Windows build and test
├── docs/                     images for this README
├── mockups/                  early design mockups
└── LATER.md                  ideas for future versions
```

---

## Run it yourself

You'll need [Node.js](https://nodejs.org) (version 20 or newer).

```bash
git clone https://github.com/strawluck/new-years-resolution-notes.git
cd new-years-resolution-notes/app
npm install
```

Then:

| Command | What it does |
|---|---|
| `npm run dev` | Opens the website version at http://localhost:5173 and updates live as you edit |
| `npm run desktop` | Opens the floating desktop note |
| `npm run desktop:build` | Builds the Mac app and `.dmg` into `app/release/` (on a Mac) |
| `npm run desktop:build:win` | Builds the Windows installer into `app/release/win/` (on Windows) |

### Automatic Windows testing

Every time code is pushed to GitHub, a [workflow](.github/workflows/windows.yml) builds the Windows installer on a real Windows computer, installs it, and uses the note with a real mouse and keyboard: it types a goal, right-clicks, clicks the ×, and reopens the note to make sure everything was saved. Screenshots of each step are attached to every run on the [Actions tab](https://github.com/strawluck/new-years-resolution-notes/actions).

---

## What's next

Ideas for future versions are in [LATER.md](LATER.md), including:

- Saving your list to your email so it syncs across devices
- A reminder email halfway through the year
- Signing the app so the first-open warnings go away
- A version for Intel Macs
- Automatic updates

---

<p align="center">
  <a href="https://github.com/strawluck/new-years-resolution-notes/releases"><img src="https://img.shields.io/github/downloads/strawluck/new-years-resolution-notes/total?label=downloads&color=d9534f" alt="Total downloads"></a>
</p>
