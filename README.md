# Codebase Explorer

Explore a local repository as a map of collapsible folders. Select a file or folder to see its incoming and outgoing dependencies. The inspector shows source locations and analysis coverage.

## Quick start

From this checkout, using Node.js and pnpm (tested with Node 24 and pnpm 11), run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm explore
```

Open the printed local URL ending in `/local`. On Welcome, browse for a project folder or paste an absolute path and choose **Open folder**. **Close** returns to Welcome and clears map history. Quick access includes the last folder in this tab. You can also run `pnpm explore tests/fixtures/mixed` to suggest a project at startup. **Live** watches for edits. Click it to pause automatic updates, then click **Paused** to catch up. **Refresh index** also works manually. It keeps your camera, expanded folders and selection when the paths still exist. Stop the server with Ctrl+C.

Both `pnpm dev` and the CLI offer the [Storefront demo](tests/fixtures/storefront) on Welcome. Scanning starts when you select a project. Try selecting `checkout/services/order.py` to inspect its imports and definition. Run `pnpm explore tests/fixtures/storefront` to open the same code through the local CLI.

Run `pnpm lint`, `pnpm test` and `pnpm build` for local checks. Install Chromium with `pnpm exec playwright install chromium` before running `pnpm e2e`.

The local picker can browse directories readable by the server account. Keep the server on loopback. Choose a project below the filesystem root. Project-specific CLI options apply to the suggested folder when one is supplied.

## Follow an import

In Storefront, select **payments**. Under **Imported by**, expand a relationship and select the import from `checkout/services/order.py`. The drawer highlights line 3. Use the chevron beside a relationship to reveal its other endpoint on the map.

Press **Ctrl+K** or **Cmd+K** to search paths and symbols. Try **submit**, then press Enter to jump to the definition. Use **Alt+Left** and **Alt+Right** for history. **Esc** dismisses search, then source, then the selection.

## Scan performance

For 200 or more supported files the CLI uses available logical processors minus four, bounded to 1–16 workers. Smaller scans default to one. On full parallel scans, files of at least 2 MiB start first. Set `--workers=2` after the project path to reduce CPU and memory use, or `--workers=1` for serial analysis. **Refresh index** rereads files, reuses unchanged analysis from the running server and resolves all dependencies again. Local projects also reuse compatible analysis across restarts. Scans using `--clang-ast` always reanalyze files.

For a full scan with multiple workers, a C/C++ header ending in `.h` and at least 2 MiB in size can share parser recovery with up to two other workers. The same behavior applies to modified headers on refresh. The original worker handles outstanding retries itself if helpers are unavailable. See [recovery benchmarks](docs/BENCHMARK.md#selective-recovery-in-the-indexer).

## Persistent indexing

On Node 24 the CLI and development server store one SQLite database per local project under `%LOCALAPPDATA%\codebase-explorer` on Windows or `$XDG_CACHE_HOME/codebase-explorer` (default `~/.cache/codebase-explorer`) elsewhere. The database contains paths, hashes, definitions, import text and diagnostics. Treat it as private project data. Stop the server before clearing this directory.

Set `EXPLORER_CACHE_DIR` to choose a trusted cache location or `EXPLORER_CACHE=off` for memory only. Storefront uses memory. The app falls back to memory if the cache is inside the project or SQLite is unavailable. Startup and **Refresh index** check every supported file. Live edits to known source files normally read and hash only the changed sources. Every scan resolves all links again.

Automatic updates use local filesystem notifications. While **Live** is enabled, the server pushes change notifications over a single open connection. The browser reconnects after an interruption and checks for missed updates. The server waits 65 ms after an isolated edit and extends the wait to 120–300 ms for bursts. It checks again if a file changes during a scan. Renames, additions, deletions, uncertain events and some editors’ atomic saves trigger full validation. So does the next detected edit after five minutes without a full check. If notifications are unavailable or missed, use **Refresh index**. Watchers stop after a minute without activity. The demo stays static.

## Large repositories

Large packages fill each column from top to bottom before continuing to the right. Expanding a package pushes overlapping neighbors down or right. Collapsing it restores their positions. Choose a preset to repack the map. In a zoomed-out overview, click a column to zoom into it at 100%.

Package colors follow repository paths. Nested folder icons gradually blend toward the text color as depth increases.

Filter top-level groups in the inspector or search for a file. Select **Focus neighbors** to see up to 16 directly connected files or folders plus their ancestors. The hidden count covers distinct connected endpoints. Expand folders first to inspect individual files. The inspector still lists relationships outside the focused map. Use **Exit focus** to restore the previous camera.

See the [Phase 4 measurements](docs/LOG.md#phase-4--dense-maps-and-navigation) for the local benchmark procedure and limitations.

## Scope

Static analysis supports Python, JavaScript, TypeScript, C, C++ and CUDA. Other files remain visible. Conditional compilation and runtime imports can affect the actual dependencies. Dashed connections indicate groups made up entirely of inferred links.

See the [feature summary and CLI options](docs/BRIEF.md), [benchmark](docs/BENCHMARK.md), [backlog](docs/BACKLOG.md) and [build log](docs/LOG.md).

See the [architecture guide](docs/ARCHITECTURE.md) for module responsibilities and regression checks.
