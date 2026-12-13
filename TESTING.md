# Testing

Read by every session. S0 fills in the real commands where marked.

## Layers and where each runs

| Layer | Tool | Proves | Runs |
|---|---|---|---|
| Unit | Vitest | Pure logic: Fountain, layout, sync, derive, state machines | Session sandbox and CI (Linux) |
| Browser | Playwright WebKit and Chromium, against the production build with fake platform drivers | Editor keys, focus, layout at named window sizes, accessibility | Sandbox if browsers install; always CI (Linux) |
| Native | `cargo test -p fileio -p launch -p mcpbridge` | Atomic save, path refusal, watcher, forced termination | Sandbox if cargo exists; always CI (Linux, macOS, Windows) |
| In-app self-test | The built app with `--self-test` | The real webview on macOS and Windows runs the critical paths | CI only (macOS and Windows runners) |
| Manual | The owner, on real machines | Install, unblock, update, full screen, feel | `MANUAL.md`. Never counted as automated coverage |

Latest Chromium and Node being green is not evidence for the shipped webviews. A session that adds a dependency or a browser or operating system API first adds a check for it in the browser layer and the self-test, shows it red, then uses it.

## Rules
- Every automated criterion (`-ACn`) has at least one test whose name contains its ID. Manual checks (`-MCn`) have no test.
- A test asserts what the criterion says, not a nearby fact. A structural stand-in is reported as a proxy.
- Refusal tests assert the refusal and that nothing changed, using the same read before and after.
- Boundary tests call the entry point the interface calls (the command), not an internal helper.
- The arrange step must change something the assertion then observes.
- No real time, no real version number, no current year. Use the `clock` driver, fixed seeds, and fixtures.
- Golden files and hashes are committed. Changing one requires saying what changed and why in the pull request. Layout goldens: `tests/golden/layout/` (builder documents, W-B) and `tests/golden/fixtures/` (`late-shift`, `feature-120`, S3), checked in Node, in both browser engines, and in the app by the `core-integration` self-test check.
- After writing tests, run typecheck and build again, and compare the runner's file count with the files on disk.
- A test that cannot run is untested. Say so; do not call it fine.

## Commands
Real scripts (S0). Node 22.

```
npm test            # Vitest, dot reporter (unit and jsdom component tests under tests/, excluding tests/e2e)
npm run e2e         # builds, then Playwright WebKit + Chromium on the production build (vite preview, fake drivers)
npm run typecheck   # tsc --noEmit over src, tests, configs
npm run lint        # ESLint: Tauri import ban, clock ban, engine-compat rule on src
npm run build       # vite build, then npm run compat (scan of dist/ for syntax and APIs newer than Safari 15.4 / Chromium 110)
npm run compat      # the scan alone, on an existing dist/
npm run fixtures    # regenerate fixtures/feature-120.fountain and fixtures/messy-ai.fountain (seeded, deterministic)
npm run test:all    # S3: typecheck, lint, npm test, npm run e2e (build, compat, Playwright), cargo test -p fileio -p launch, serially; stops at the first failure
cargo test --manifest-path src-tauri/Cargo.toml -p fileio -p launch -p mcpbridge
python3 scripts/coverage_check.py PRD.md tests src src-tauri
```

Targeted runs: `npx vitest run tests/<folder> --reporter=dot`; `npx playwright test --project=chromium`. In a sandbox whose preinstalled Chromium does not match the Playwright version, set `PW_CHROMIUM_PATH` to that browser's executable. WebKit needs system libraries the sandbox may lack; then it runs in CI only.

## Coverage checksum
`scripts/coverage_check.py` joins criterion IDs in `PRD.md` to the tests that name them. "Uncovered" is the list of what is not built. It proves a test names a criterion; it does not prove the test asserts the right thing. The gate asks for both.

## When the sandbox cannot run something
Push the branch, let CI run, read the result with `gh run list` and `gh run view <id> --log-failed`, and cite the run URL. Report the gate item as "verified in CI" or "pending CI".

## CI rules
- Changes to planning documents only (`*.md` at the root, `design/**`, `docs/**`) run nothing.
- A newer push cancels the older run on the same branch.
- The app build and self-test jobs run on a pull request only when `src-tauri/**`, `src/core/**`, `src/selftest/**`, `src/platform/**`, or the manifests change, and always for a release.
- Toolchains and browsers are cached.
- The repository is public, so standard runners are free. Do not switch to larger runners.
