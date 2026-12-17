# Phase 0 Baseline & Exit-Gate Report

- **Date:** 2026-12-17
- **Platform:** Windows desktop, Google Chrome (via Chrome DevTools)
- **URL:** `http://localhost:5173/` (`vite --port 5173 --strictPort`)
- **Quality Preset:** `MEDIUM`

## Observed Browser Telemetry (3s after Start Test Drive)

| Metric | Observed Value |
| --- | ---: |
| FPS | 60 |
| Frame (ms) | 16.60 |
| p95 Frame (ms) | 16.80 |
| Physics (ms) | 0.000 |
| Draw Calls | 17 |
| Triangles | 574 |
| Active Chunks | 1 |
| Loaded Asset Bytes | 1588 |

## Automated Verification Summary

- `npm run format:check` — passed
- `npm run typecheck` — passed (`tsc -b --pretty`)
- `npm run lint` — passed (`eslint .`, 0 errors, 0 warnings)
- `npm test` — passed (5 test files, 16 tests)
- `npm run build` — passed (`dist/assets/index-CT1zXcJJ.js` 1,065.53 kB / 296.69 kB gzip)

## Browser Smoke Test Notes

- Main Menu, Start Test Drive, Developer Telemetry overlay, `nerul_bollard01.glb` load (`1588` bytes), and UI Pause/Resume all functioned with **0 application console errors**.
- Synthetic DevTools `press_key` events (`W`, `C`, `Escape`) did not trigger `InputSystem` (`event.code` listener on `window`) during the automated browser run; manual physical keyboard verification and Rapier 3D vehicle integration are queued for Phase 1.
