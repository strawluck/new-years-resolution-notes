# Installs the Windows build and checks it the way a person would use it:
# scripted goals, then a real mouse and keyboard on the desktop, then a reopen to see
# that everything was saved. Screenshots and results go to windows-check/.
$ErrorActionPreference = "Stop"
$out = Join-Path $env:GITHUB_WORKSPACE "windows-check"
New-Item -ItemType Directory -Force $out | Out-Null
$data = Join-Path $env:RUNNER_TEMP "note-data" # outside the results, which are zipped while it may be in use
$failures = @()
function Note($msg) { Write-Host $msg; Add-Content (Join-Path $out "results.txt") $msg }
function Check($ok, $msg) {
  if ($ok) { Note "PASS  $msg" } else { Note "FAIL  $msg"; $script:failures += $msg }
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @"
using System; using System.Runtime.InteropServices;
public static class Input {
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, int dx, int dy, uint data, UIntPtr extra);
}
"@
[Input]::SetProcessDPIAware() | Out-Null

function Shot($name) {
  $b = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size, [System.Drawing.CopyPixelOperation]::SourceCopy)
  $bmp.Save((Join-Path $out $name))
  $g.Dispose(); $bmp.Dispose()
}
function MoveTo($x, $y) {
  [Input]::SetCursorPos($x - 6, $y - 6) | Out-Null
  Start-Sleep -Milliseconds 100
  for ($i = 0; $i -lt 6; $i++) { [Input]::mouse_event(0x0001, 1, 1, 0, [UIntPtr]::Zero); Start-Sleep -Milliseconds 30 }
}
function Click($x, $y, [switch]$Right) {
  MoveTo $x $y
  Start-Sleep -Milliseconds 400
  $down, $up = if ($Right) { 0x0008, 0x0010 } else { 0x0002, 0x0004 }
  [Input]::mouse_event($down, 0, 0, 0, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 60
  [Input]::mouse_event($up, 0, 0, 0, [UIntPtr]::Zero)
}

# runs the note with some test settings and waits for it to quit on its own
function Snap($name, $js, $check) {
  $env:RESOLUTION_USERDATA = $data
  $env:RESOLUTION_SNAP = Join-Path $out $name
  $env:RESOLUTION_SNAP_JS = $js
  $env:RESOLUTION_SNAP_CHECK = $check
  $p = Start-Process -FilePath $exe -PassThru
  $done = $p.WaitForExit(40000)
  "RESOLUTION_USERDATA", "RESOLUTION_SNAP", "RESOLUTION_SNAP_JS", "RESOLUTION_SNAP_CHECK" | ForEach-Object { Remove-Item "env:$_" -ErrorAction SilentlyContinue }
  if (-not $done) { $p.Kill(); throw "The note didn't finish $name in time" }
  $json = Join-Path $out "$name.json"
  if (Test-Path $json) { return Get-Content $json -Raw | ConvertFrom-Json }
}

$readGoals = '[...document.querySelectorAll(".goal")].map((li) => ({ text: li.querySelector(".goal-text-inner").textContent, done: li.classList.contains("is-done") }))'

# 1. Install, the way someone who downloaded it would (silently here, since no one can click)
$setup = Get-Item "release/win/My-New-Years-Resolution-Setup.exe"
Note ("Installer: {0:N0} MB" -f ($setup.Length / 1MB))
Start-Process -FilePath $setup.FullName -ArgumentList "/S" -Wait
Start-Sleep -Seconds 2
Get-Process | Where-Object { $_.Path -like "*Programs*New Year*" } | Stop-Process -Force -ErrorAction SilentlyContinue
$exe = (Get-ChildItem "$env:LOCALAPPDATA\Programs" -Recurse -Filter "*.exe" |
  Where-Object { $_.Name -like "My New Year*" } | Select-Object -First 1).FullName
Check ([bool]$exe) "installed to $exe"
$desktopLink = Test-Path (Join-Path ([Environment]::GetFolderPath("Desktop")) "My New Year's Resolution.lnk")
$startLink = [bool](Get-ChildItem "$env:APPDATA\Microsoft\Windows\Start Menu\Programs" -Recurse -Filter "My New Year*.lnk" -ErrorAction SilentlyContinue)
Check $desktopLink "desktop shortcut"
Check $startLink "Start menu shortcut"
if (-not $exe) { throw "Nothing to test" }

# 2. Add two goals and check one off, by script
$addTwo = @"
(async () => {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const setValue = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
  for (const text of ["Run a 10K", "Read 20 books"]) {
    const box = document.querySelector(".add-input");
    setValue.call(box, text);
    box.dispatchEvent(new Event("input", { bubbles: true }));
    await wait(150);
    box.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await wait(600);
  }
  document.querySelector(".goal .check").click();
  return 0;
})()
"@
$first = Snap "1-scripted.png" $addTwo $readGoals
Check ($first.Count -eq 2 -and $first[0].done) "added two goals and checked one off ($(($first | ForEach-Object text) -join ', '))"

$note = $null; $pad = $null
try {
# 3. The real desktop: a full Notepad behind the note, then a real mouse and keyboard
$text = Join-Path $out "behind.txt"
Set-Content $text ((1..40 | ForEach-Object { "This is Notepad, behind the note. Line $_ of text to show the note floats on top." }) -join "`r`n")
$pad = Start-Process notepad -ArgumentList "`"$text`"" -WindowStyle Maximized -PassThru
Start-Sleep -Seconds 2

$spots = Join-Path $out "spots.json"
$env:RESOLUTION_USERDATA = $data
$env:RESOLUTION_PRINT_CLOSE = $spots
$note = Start-Process -FilePath $exe -PassThru
Remove-Item env:RESOLUTION_USERDATA, env:RESOLUTION_PRINT_CLOSE
for ($i = 0; $i -lt 40 -and -not (Test-Path $spots); $i++) { Start-Sleep -Milliseconds 500 }
Check (Test-Path $spots) "the note opened on the desktop"
if (Test-Path $spots) {
  $at = Get-Content $spots -Raw | ConvertFrom-Json
  Start-Sleep -Seconds 2
  Shot "2-desktop.png"

  # type a goal with the real keyboard
  Click $at.add[0] $at.add[1]
  Start-Sleep -Milliseconds 500
  [System.Windows.Forms.SendKeys]::SendWait("Learn to cook{ENTER}")
  Start-Sleep -Seconds 2
  Shot "3-typed.png"

  # right-click spots you drag the note by, then the paper: each should show the note's own menu
  $menuLog = "$spots.menu.txt"
  $places = [ordered]@{ "tape" = $at.tape; "header" = $at.head; "paper" = @($at.add[0], ($at.add[1] + 90)) }
  foreach ($place in $places.Keys) {
    $before = if (Test-Path $menuLog) { @(Get-Content $menuLog).Count } else { 0 }
    Click $places[$place][0] $places[$place][1] -Right
    Start-Sleep -Milliseconds 1200
    Shot "4-right-click-$place.png"
    $after = if (Test-Path $menuLog) { @(Get-Content $menuLog).Count } else { 0 }
    Check ($after -eq $before + 1) "right-click on the $place opens the note's menu once"
    [System.Windows.Forms.SendKeys]::SendWait("{ESC}")
    Start-Sleep -Milliseconds 600
  }
  if (Test-Path $menuLog) { Copy-Item $menuLog (Join-Path $out "menu-log.txt") }

  # the × shows when the mouse is over it, and a real click quits the note
  MoveTo $at.close[0] $at.close[1]
  Start-Sleep -Milliseconds 800
  Shot "5-hover-close.png"
  Click $at.close[0] $at.close[1]
  Check ($note.WaitForExit(10000)) "a real click on the x closes the note"
}
} finally {
  if ($note -and -not $note.HasExited) { $note.Kill() }
}

# 4. Reopen: everything typed should still be there
$after = Snap "6-reopened.png" "0" $readGoals
$texts = @($after | ForEach-Object text)
Check ($texts -contains "Learn to cook") "the goal typed with the keyboard was saved ($($texts -join ', '))"
Check ($texts.Count -eq 3) "all three goals came back after reopening"

Get-Process | Where-Object { $_.Path -like "*Programs*new-years*" } | Stop-Process -Force -ErrorAction SilentlyContinue
if ($pad) { Stop-Process -Id $pad.Id -ErrorAction SilentlyContinue }
if ($failures.Count) { throw "$($failures.Count) check(s) failed: $($failures -join '; ')" }
Note "All checks passed."
