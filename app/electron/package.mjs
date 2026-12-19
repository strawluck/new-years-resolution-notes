// Builds the Mac app into release/, then a .dmg the website offers as its download.
// Run with: npm run desktop:build
import { packager } from "@electron/packager";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";

const NAME = "My New Year's Resolution";
const DMG_NAME = "My-New-Years-Resolution.dmg";

const [outDir] = await packager({
  dir: ".",
  name: NAME,
  appBundleId: "local.resolution.note",
  platform: "darwin",
  arch: process.arch,
  out: "release",
  overwrite: true,
  icon: "build/icon.icns",
  prune: true,
  asar: true,
  ignore: [/^\/node_modules/, /^\/src/, /^\/public/, /^\/build/, /^\/release/, /^\/dist\/download/, /^\/\.hallmark/, /^\/index\.html$/, /^\/vite\.config/, /^\/README/, /^\/LATER/],
});
const appPath = path.join(outDir, `${NAME}.app`);

// Renaming Electron's app breaks its original signature, and macOS calls an app with a
// broken signature "damaged". So: copy it without Finder tags (they block signing), sign
// that copy ad hoc, and use it for both the .dmg and the local app. Without an Apple
// Developer ID people still see a one-time "can't verify the developer" prompt.
const stage = fs.mkdtempSync(path.join(os.tmpdir(), "resolution-dmg-")); // outside Documents, which re-adds the tags
const staged = path.join(stage, `${NAME}.app`);
fs.rmSync(stage, { recursive: true, force: true });
fs.mkdirSync(stage, { recursive: true });
execFileSync("ditto", ["--norsrc", "--noextattr", "--noqtn", appPath, staged]);
execFileSync("codesign", ["--force", "--deep", "--sign", "-", staged], { stdio: "ignore" });
execFileSync("codesign", ["--verify", "--deep", "--strict", staged]); // stop here if it didn't take
fs.rmSync(appPath, { recursive: true, force: true });
execFileSync("ditto", [staged, appPath]);

// The .dmg: the app plus a shortcut to Applications to drag it onto.
fs.symlinkSync("/Applications", path.join(stage, "Applications"));
const dmg = path.join("release", DMG_NAME);
execFileSync("hdiutil", ["create", "-volname", NAME, "-srcfolder", stage, "-ov", "-format", "UDZO", dmg], { stdio: "ignore" });
fs.rmSync(stage, { recursive: true, force: true });

// served by the website at /download/; public/ is copied into every build, dist/ is what's live now
for (const dir of ["public/download", "dist/download"]) {
  fs.mkdirSync(dir, { recursive: true });
  fs.copyFileSync(dmg, path.join(dir, DMG_NAME));
}
const mb = (fs.statSync(dmg).size / 1e6).toFixed(0);
console.log(`Built: ${appPath}\nDownload: /download/${DMG_NAME} (${mb} MB)`);
