# Miqaat – Masjid Salaah Times (web version)

A static site with no build step. Every file in this folder is served as is. The landing page is index.html; the dashboard itself is in app/.

Deploy on Vercel: import this folder (or a GitHub repository containing it) as a new project, with Framework Preset set to "Other" and no build command.

Once opened in a browser, the dashboard keeps working offline and can be installed as an app from the browser's menu. Settings are saved in that browser only.

## Windows app
The Windows app lives in `desktop/`. See `desktop/README.md` for what it does, silent install options and how releases are built.

## Licence
Miqaat is free software under the GNU General Public License v3.0. See `LICENSE` and `NOTICE.md`.

## Code signing policy
Windows releases are built by GitHub Actions from this public repository (`.github/workflows/windows.yml`) and nothing else.
Once approved, they are signed with: Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

- Committer and approver: Prince ([@Prince438](https://github.com/Prince438)). Every release is approved by hand before it is signed.
- Privacy: Miqaat runs offline and sends nothing about the masjid or its users. It only goes online to check for app updates (when switched on), to fetch Hijri dates (only if a masjid chooses an online calendar), and when someone chooses to send feedback.
