# Zymuno Dashboard

## Shared release checklist for Codex and Antigravity

- Before publishing a user-facing change, prepend one release to `frontend/changelog.json`. Keep older records intact. Group related commits in one release. Do not edit a published version to announce a new feature.
- Use an increasing numeric major.minor.patch version without the v prefix, a YYYY-MM-DD date in WIB, a short Indonesian title and notify set to true. Set notify to false for internal-only maintenance. The first notified release is the one shown automatically. Legacy dated groups need no invented version.
- Each item is an array containing category, title, user impact and optional menu ID from `frontend/app-shell.js`. Write in Indonesian. Categories are Fitur baru, Peningkatan, Perbaikan, AI, Penting and Sistem. Use Penting for KPI changes and explain how the calculations affect comparisons.
- Avoid credentials, internal identifiers and private business data in this public file. Check the feed against the actual changes.
- Refresh the service worker cache name in `frontend/sw.js` and register any new offline assets. Run `node --test tests/changelog.cjs` and relevant regression tests. Record the release in `AI_HANDOVER.md`. The changelog API derives the account exclusively from the verified session.
