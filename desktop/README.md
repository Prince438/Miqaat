# Miqaat for Windows

The desktop app wraps the same dashboard as the website (`../app`) so it runs fully offline on a masjid PC or TV.

## What it adds
- Opens full screen on the screen you choose, keeps the display awake and the PC from sleeping.
- Starts with Windows, runs only one copy, and reloads itself if the page crashes or freezes.
- Optional update check: Settings shows a notice when a new version is out. Nothing downloads or installs until someone clicks.
- Optional phone remote: a phone on the same Wi-Fi opens `http://<pc-address>:8787/` and changes settings after entering the 6-digit PIN shown on the PC.

## Silent install (for IT or many PCs)
- Current user: `Miqaat-Beta-Setup-1.0.0.exe /S`
- All users (needs admin): `Miqaat-Beta-Setup-1.0.0.exe /S /allusers`
- Choose the folder: add `/D=C:\Miqaat` as the last option.
- Uninstall silently: `"%LOCALAPPDATA%\Programs\Miqaat\Uninstall Miqaat.exe" /S`

Settings are kept per Windows user in `%APPDATA%\Miqaat`, so they survive updates and reinstalls.

## Building
- `npm install`, then `npm start` to run it, `npm run dist` to build an installer (on Windows).
- Releases are built by GitHub Actions (`.github/workflows/windows.yml`): push a tag such as `v1.0.1` and the installer is published as a GitHub release, which the app's update check reads.
