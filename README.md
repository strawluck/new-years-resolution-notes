# My New Year's Resolution

A little notebook page that floats on your desktop all year. Write your resolutions on the lines, strike them off with a pen when you're done, and get a "Done." stamp when every one is checked.

## Download

- **Mac** (Apple chips, M1 or newer): [Download for Mac](https://github.com/strawluck/new-years-resolution-notes/releases/latest/download/My-New-Years-Resolution.dmg). Open it and drag the note into Applications.
- **Windows** (10 or 11): [Download for Windows](https://github.com/strawluck/new-years-resolution-notes/releases/latest/download/My-New-Years-Resolution-Setup.exe). Run it and the note opens on your desktop.

Every version is on the [Releases](https://github.com/strawluck/new-years-resolution-notes/releases) page.

The app isn't signed yet, so the first time you open it:

- **Mac:** macOS says it can't verify the developer. Go to System Settings → Privacy & Security and click **Open Anyway**.
- **Windows:** a blue "Windows protected your PC" box appears. Click **More info**, then **Run anyway**.

## What it does

- Type a goal on the next empty line and press Enter.
- Click the circle to check it off. A hand-drawn line strikes it through.
- Erase a goal with the × and bring it back with undo.
- Click the title to rename the page.
- Right-click the note to keep it on top, open it when you log in, or save it as a picture.

Everything stays on your computer. Nothing is sent anywhere.

## Run it yourself

```bash
cd app
npm install
npm run dev                # the web page at http://localhost:5173
npm run desktop            # the floating desktop note
npm run desktop:build      # build the Mac app and .dmg into app/release
npm run desktop:build:win  # build the Windows installer (on Windows)
```

Built with React, Vite and Electron.
