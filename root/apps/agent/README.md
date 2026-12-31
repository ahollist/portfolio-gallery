# Agent-developed example apps

Small, dependency-free example apps created by the coding agent.
Each app is a drop-in folder with an `index.html` (and optional `app.json`) and opts into the site theme via `/assets/app-theme.js` + shared CSS variables (`--bg`, `--surface`, `--ink`, `--muted`, `--hairline`, `--active`, `--density`).
Drop your own apps in `root/apps/<slug>/` or add git submodules there.

- `snake/` — canvas Snake with themed start/pause/game-over screens.
- `life/` — Conway's Game of Life.
- `baby-names/` — pairwise baby name picker with year-range SSA data, Elo power rankings, stats, pool editing, and share codes (`node scripts/site_test.js`).
