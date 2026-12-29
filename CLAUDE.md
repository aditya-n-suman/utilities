# utilities

Multiple independent utilities: web apps under `apps/`, browser extensions under `extensions/`.

- `apps/spotify-to-youtube/`: **read `apps/spotify-to-youtube/STATUS.md` first.** It covers current state, how to run and test, a code map, non-obvious findings and the next steps.
- `apps/nginx-config-explorer/`: client-only React + Vite app for browsing `nginx -T` output. Read its `README.md` (code map, parser behaviour, limits). `npm test` runs the parser tests; `design/` holds the approved Claude Design canvas.
- `apps/grocery-cart/`: **read `apps/grocery-cart/STATUS.md` first.** Grocery list → JioMart cart via the user's own Chrome (CDP); Local app (React UI from `design/Grocery Cart.dc.html`, server, engine) works end to end on stand-in shops; real-site runs pending. Engine code in `src/engine/` must stay browser-free (the extension will reuse it). Raw captures hold cookies: never commit `captures/`.
- `extensions/playlist-bridge/`: **read `extensions/playlist-bridge/STATUS.md` first.** It's a separate browser-extension version of the converter; don't change `apps/` when working on it.
- `extensions/ultrawide-fullscreen/`: **read `extensions/ultrawide-fullscreen/STATUS.md` first.** Fills ultrawide screens in YouTube fullscreen. `src/engine/` is pure and unit-tested; keep DOM code out of it.
- Releasing any extension: `extensions/RELEASING.md` (shared workflows, `.github/workflows/extension-*.yml`). **Commit messages trigger releases:** on `master`, `feat(<extension>): ...` and `fix(<extension>): ...` publish a new version. Use them only for changes users should get; otherwise `refactor`, `docs`, `test` or `chore`.
