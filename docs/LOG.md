# Build log

## 001 — MVP design

**Decision.** Start with the question “Why does this part of the repository depend on that one?” A folder map is a reproducible first approximation of architecture. Folder names may hide logical boundaries, so retain paths and source evidence.

**Interaction.** Selection previews details in place. Opening a group changes scope. Zoom only changes scale. This keeps a small camera adjustment from unexpectedly replacing the graph. A → B means A imports B. It says nothing about execution order.

**Example walkthrough.** In the fictional storefront, select checkout, inspect its payments dependency, then open the import in checkout/order.py. Close the source and verify the map is unchanged. Enter checkout to see which files participate.

**Proposed implementation.** Local TypeScript app with Node, React Flow and ELK. Start with an in-memory graph and a Python Tree-sitter adapter. Keep import resolution separate from syntax extraction. Test grouping and navigation on a fixture before investing in storage or additional analyzers.

**Risk to test.** A missing arrow can look like proof of independence. Show analysis coverage and unresolved imports alongside the map. Treat dynamic imports and unsupported languages as gaps.

## 002 — Layout comparison

Held six files, five import sites and the inspector constant. The node diagram labels packages on files, the spatial map uses containment and selection highlights, and the hybrid adds arrows to package regions. Selection carries across layouts.

Compare how easily readers can locate checkout files and distinguish the internal order → cart import from the external order → client import. The sample uses hand-placed nodes. Test a larger graph with crossings before choosing a default.

## 003 — Layout initialization

Moved layout flags into the shared scope of drawing and design control setup. The first smoke test omitted the optional control helper, which masked the scope error through short-circuit evaluation.

## 004 — Larger layout comparison

The synthetic storefront has 80 import edges, including 51 between packages. Compare all imports, cross-package imports and direct neighbors with the same selection. Inventory storage contains a two-way dependency between items.py and queries.py. The spatial view highlights neighbors without drawing connectors. The comparison tests readability with fixed positions, not indexing speed or automatic graph layout.

## 005 — Hybrid navigation

Separate disclosure arrows from label selection. Route direct imports to the nearest visible ancestor and count grouped edges in the detail panel. Collapsing a selected descendant promotes selection to the folder. Clearing selection hides every connector.

## 006 — Hybrid chosen for MVP

Proposed stack for the first implementation is React, TypeScript, Vite and React Flow with CSS Modules. Use a custom node per top-level group, nested rows and stable handle IDs. Check handle positions after expansion. Test same-card routing early. Start with deterministic column placement independent of selected edges.

Keep the repository snapshot, navigation state and derived visible graph separate. Use a Node CLI and local Fastify server with an in-memory snapshot and a Tree-sitter Python adapter. Resolve imports separately. Use Vitest for graph logic and Playwright for navigation. Defer ELK, persistence and AI until a measured need emerges.

## 007 — Phase 1 implementation

Rendered nested rows inside React Flow package cards. Fixed row heights let the SVG overlay use the same viewport transform and route reciprocal edges through opposite gutters. Keep row geometry in sync with the stylesheet. Some routes share segments, so the inspector lists every underlying import.

The initial browser run found that static React Flow nodes blocked pointer events. Enabling pointer events on the card restored interaction. Tested selection, grouping, the inventory cycle, zoomed arrow endpoints, Escape and the three expansion presets in headless Edge.

## 008 — Dark mode

Added theme-aware canvas, package accents and inspector colors. Verified selection survives theme changes and the light preference survives reload in Edge.

## 009 — Local Python indexing

The Fastify CLI binds to 127.0.0.1 and accepts the repository path only at startup. The browser requests a fresh snapshot on load. Tree-sitter parsing uses the prebuilt ast-grep Python grammar. No project code runs during analysis. Distinct import statements retain their line and column and can resolve to multiple destination modules.

Verified aliases, multiline ranges, duplicate module names, package initializers, cycles, nested ignore overrides, malformed syntax, junction exclusion and unsupported files. A missing closing parenthesis produced a zero-width token, so the analyzer checks those in addition to ERROR nodes.

Tested the installed AnyIO package in Edge. The map contained 44 files, 43 analyzed Python files and 290 local import links. Expanding all folders reduced the initial fit to 30% at 1280 × 720. Starting collapsed raised it to 87%. Selected __init__.py, verified grouped import evidence and refreshed the index. Five unit tests, two browser tests, lint and production build passed.

## 010 — Mixed repositories and coverage

Used the TypeScript compiler with a virtual filesystem for JS/TS resolution and Tree-sitter for C and C++. Each resolver sees only its own source types. Standard .h files use the C++ grammar. Both sides of conditional compilation can appear because the indexer does not run a preprocessor. Literal requests are resolved against indexed paths and computed requests remain notes.

The mixed fixture has eight fully analyzed files, one tree-only CSS asset and six local edges. The CSS import retains its target. A split extern "C" guard initially triggered a false syntax error. Normalizing matching guard pairs while preserving positions fixed the fixture. Verified seven unit tests, three Edge tests, lint, production build and live include navigation from native/stats.cpp.

## 011 — Phase 2.5 benchmark

Reproduced all 332 partial files. Traversing error-node children and independently scanning literal directives recovered the 289 previously missed includes. Compared fallback grammars by diagnostic count with a guard against large drops in declaration count. Preserve initial diagnostic counts on retry and label the recovery strategy. Both the original and reported runs used the same clean revision. See [benchmark](BENCHMARK.md) for the original cohort and separate CUDA results.

Validated 11 unit tests, three Edge tests, lint and production build. Opened the full fork in Edge, filtered partials, revealed a file and verified a cached reload. Optional Clang signatures were tested with a synthetic JSON translation unit, outside the benchmark. The cold scan slowdown and residual partial files remain open.


## 012 — Live scan progress

Discovery queues supported files before analysis. A shared scan streams newline-delimited progress messages to connected clients at roughly 100 ms intervals and sends the final snapshot. A cached read still returns JSON. The time counter runs independently while a large file is being parsed.

Verified the 4,998-file yllama.cpp checkout in Edge. Progress advanced through 2,846 supported files, coverage stayed at 2,642 clean and 204 partial, and a cached reload succeeded. All 12 unit tests and four browser tests passed, including retry and manual refresh.

## 013 — v0.1.0 checkpoint

Added setup instructions, extended type and lint checks to the benchmark and browser tests, and replaced fixed browser waits with an assertion on zoom changes. Raw benchmark snapshots and generated output stay local. Verified a frozen install, lint, TypeScript build, 12 unit tests and four Edge browser tests.

## 014 — Storefront source fixture

Replaced the synthetic graph with 36 Python modules under tests/fixtures/storefront. Vite development and preview servers index the fixture through the same indexRepository function as the CLI. The browser receives the snapshot through /api/index. The production client has no embedded fixture data.

Compared all directed source and target pairs with the previous fixture. All 80 matched, including 51 across packages and the inventory storage cycle. A separate Python smoke test placed an order, consumed the receipt event, refunded the order and checked stock restoration. The graph and browser tests now verify parsed symbols and import evidence.

## Phase 3 — Source navigation

- Added a shared source reader for the Storefront demo and local CLI. It checks snapshot membership, path containment, file size and content before returning text. An open drawer keeps its loaded copy until closed or changed.
- Windowed the source lines and limited search to the top 80 matches. Search runs locally over the loaded snapshot. History stores up to 80 map states in memory.
- Added regression checks for changed and unindexed files, incoming import evidence, symbol search, layered Escape and camera restoration. A browser test caught Enter activating the previously focused preset when the search dialog closed. Preventing its default action fixed the duplicate navigation.

## Phase 4 — Dense maps and navigation

### yllama.cpp

Fork revision `5a76ebf81`, 4,998 files and 7,230 local import sites. A fresh server's first index request took 76.46 seconds including local transfer and JSON decoding. Phase 4 changed the UI only. Both builds used the same in-memory snapshot.

Three fresh headless Edge sessions per build at 1440 × 900. Medians in milliseconds include browser automation and two animation frames after each action. Search includes opening the dialog, entering the path and waiting for results. Source includes waiting for the highlighted line. Map ready measures navigation to the first rendered row. These small samples characterize this machine only.

| Action | ba66964 | Phase 4 |
|---|---:|---:|
| Cached map ready | 324 | 313 |
| First selection of include | 122 | 220 |
| All files | 519 | 66 |
| Search include/llama.h | 482 | 67 |
| Reveal result | 352 | 50 |
| View source | 336 | 48 |
| Back | 183 | 33 |

The first selection varied from 57–351 ms before and 129–553 ms after. It runs immediately after the first row appears and can include remaining initialization. The slower median merits further profiling. All files mounted 175 rows instead of 5,516 at the measured viewport, reducing DOM elements from 48,666 to 2,307 while retaining 118 edges.

Reproduce with a production server started by `pnpm explore ../yllama.cpp`. Warm the index once and use its printed URL in place of the example port. Repeat three times per build.

```powershell
$env:BROWSER_CHANNEL = "msedge"
pnpm exec tsx scripts/interaction.ts http://127.0.0.1:43241/local include include/llama.h
```

### Navigation findings

- With all files expanded, include/llama.h had 115 distinct direct neighbors. Focus kept 16 and reported 99 hidden. Ties initially crowded out every outgoing edge. The final ranking reserves space for both directions. Large definition lists now start collapsed to keep relationships reachable.
- The initial trace looked for src/llama-adapter.cpp. It includes llama-adapter.h, which directly includes llama.h on line 3. Filtering importers found that header, opening the site verified the line and Back restored focus. Indirect dependencies require another step.
- common/parsers/parsers.h line 7 had an ambiguous common.h include and no unique edge. The ggml-opt.h link from common/common.h line 7 was inferred by path. Unresolved standard headers such as map are external to the repository.
- The automated Python task expanded src, selected billing, identified shop as an importer, verified the import on line 1 of src/shop/order.py and returned to billing with the original camera. The Storefront trace also passed. No human participant or editor timings were collected.

### Fixture checks

One run per layout. Times in milliseconds. Initial index includes the first local request. Search and source use the warmed snapshot.

| Fixture | Files | Sites | Index | Search | Reveal | Source | Back |
|---|---:|---:|---:|---:|---:|---:|---:|
| mixed/client, flat | 3 | 2 | 52 | 59 | 24 | 48 | 33 |
| nested, Python src | 3 | 2 | 18 | 33 | 33 | 48 | 33 |
| mixed, Python, JS/TS and native | 9 | 6 | 37 | 57 | 43 | 48 | 33 |

All expected sites resolved. The CSS target is visible as a dependency but remains tree-only. A collapsed client folder has no external edges because its two imports stay within client.

## Source analysis timing on yllama.cpp

Measured the same 4,998 files and 2,846 supported paths on the 16-logical-processor host. Serial indexing took 75.45 s, including 0.17 s discovery, 74.71 s analysis and 0.58 s resolution. Six parser processes reduced total indexing to 25.86 s. An unchanged refresh took 1.03 s. An independent run through the CLI streaming endpoint took 22.93 s initially and 0.95 s on refresh, including local transfer and JSON decoding. These are individual runs with no attempt to clear the OS disk cache.

All five serialized snapshots had 7,230 sites and the same SHA-256 digest, 3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8. Parser results are merged in discovery order. The server rechecks file content, path, repository root and annotation settings before reuse. Resolution still runs on every refresh so unchanged importers pick up renamed or removed dependencies. No persistent cache is written.

## Worker count comparison

Ran two full scans per count in reverse order on the second pass. All 12 results matched the serial snapshot. The [worker sweep](BENCHMARK.md#parser-worker-sweep) supports 12 workers for this workstation. The automatic default remains unchanged.

## Full-scan scheduling

Per-file traces showed that vendor/miniaudio/miniaudio.h started near the end of discovery order and kept one worker busy long after the others finished. Its parser recovered from 4,145 initial diagnostics and returned 4,625 definitions. We retained the recovery passes. Starting files of at least 2 MiB first reduced the 12-worker scan from 21.53 s to 14.89 s with identical output. The [scheduling comparison](BENCHMARK.md#scheduling-large-files) records the memory tradeoff and reproduction steps.

The large-scan default now uses logical processors minus four, bounded to 1–16. Results still merge in discovery order. Added tests for the worker limits, early dispatch, final-file progress and serialized snapshot equivalence.

## Recovery profiling

Traced native passes across yllama.cpp. At 12 workers the two C retries on miniaudio.h took 5.80 seconds combined. A temporary split of this header alone reduced mean full indexing from 16.28 to 12.74 seconds. At 16 workers the mean fell from 16.99 to 11.49 seconds. All eight hashes matched. Retained profiling and its regression test. The [experiment](BENCHMARK.md#recovery-pass-costs) documents the resource cost and the scheduling limitations.

## Selective header recovery

The file pool offers up to two C retries from one large .h file at a time. Helpers claim them between ordinary files. The owner withdraws unclaimed work before executing it, retries a failed helper locally and scores candidates in original order. This avoids waiting for a worker that has exited. Only the owning file counts toward progress.

The [paired benchmark](BENCHMARK.md#selective-recovery-in-the-indexer) measured a 20% reduction at 12 workers and 30% at 16. All eight hashes matched. Kept the default at 12 on this workstation for lower CPU and memory consumption.

## Phase 4 checkpoint

Grouped the dense map changes, local indexing optimizations, regression fixtures and benchmark scripts in one checkpoint. The automated Python navigation task passed. A timed comparison with a participant using their own editor remains open.

## A+B layout on yllama.cpp

The initial layout uses the workspace width and estimated card area to choose the column count. The active preset provides stable starting columns for manual edits. A package with over 36 visible child rows flows into multiple columns. The first implementation moved overlapping cards down when a package grew wider. A preset change, a workspace resize or switching to a focused neighborhood can repack the map.

Compared the full tree at a 1,152 px map width on revision 5a76ebf81. The original three-column grid measured 924 × 191,214 layout pixels. The new All files layout measured 10,688 × 9,280. Both used the same 5,516 rows. These dimensions are before zoom.

Fitting the whole map initially mounted all 5,516 rows. Added an overview that retains active relationships and uses clickable column strips for fine detail. With include selected, the final Edge check mounted 178 rows and preserved 118 edges. A single All files measurement took 83 ms versus 418 ms in the first A+B build. Verified zoom from 7% to 100%, search, source and Back.

## Package identity colors

Replaced palette positions with a path hash mapped to a hue. The themes use different lightness values for the same hue and chroma. The initial hash assigned the same hue to media and ui. Selection and dependency direction still use their existing visual cues.

### Package color separation and inheritance

Assign folders in path order before loose files. Rotate repeated hash preferences and favor perceptually separated OKLab colors. Reuse hues after 360 assignments. Nested icons blend 8% toward the foreground per level, capped at 40%.

Edge rendered 28 distinct badge colors for 28 packages in yllama.cpp in each theme. Verified sibling matches and successive depth changes under ggml/src/ggml-cpu/arch/arm. Lint, build, 28 unit tests and 12 browser tests passed.

## Anchored expansion

Separated vertical stacking from horizontal collision handling. In the eight-column yllama.cpp preview, expanding common then src kept src at (1896, 684) and shifted common right by 316 px. Collapsing src restored common. Verified 29 unit and 12 browser tests.

## 4.5.1 Record regression baselines and architecture guidelines

Baseline 30886fc on yllama.cpp 5a76ebf81. Full scans took 12,995 and 12,929 ms. Unchanged refresh took 909 ms. Both snapshot digests were 3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8. Counted 4,998 files, 2,642 clean and 204 partial analyses, 7,230 links and 67,114 definitions. Three Edge runs at 1440 × 900 gave median times of 358 ms to map ready, 229 ms for All files, 250 ms for search and 66 ms for reveal. All files showed 178 rows and 118 edges for include. 29 unit tests passed.

## 4.5.2 Extract frontend components and organize CSS

Extracted feature components, toolbar and zoom controls. Preserved stylesheet order via CSS imports. The temporary session module still initializes the first snapshot. Lint, build, 29 unit and 12 Edge tests passed.

## 4.5.3 Separate graph model, layout and routing

Moved path trees and dependency projection into graph/. Pure layout, edge routing and color assignment live beside the map. Type checking, lint and all 29 unit tests passed.

## 4.5.4 Separate repository updates, view state and history

Replaced reload-based refresh with a snapshot update and inline progress. Keep valid history and expansion, clear deleted selections and retain the last good map on failure. Lint, build, 29 unit tests and 13 Edge tests passed, including camera preservation.

## 4.5.5 Split indexing stages and isolate worker scheduling

Separated discovery, worker scheduling, analysis, resolution, validated source reads and HTTP routes. Workers import the analyzer registry directly. Type checking, lint and all 29 unit tests passed. Fork full scan 11,743 ms and refresh 782 ms matched the baseline digest.

## 4.5.6 Extract the in-memory analysis cache

Added a scan-scoped cache with per-file lookups and one publish operation per successful resolution. The memory backend keeps weak snapshot keys and checks root, analyzer version, annotations and source hashes. Clang enrichment bypasses reuse. All 31 unit tests passed, including new dependency and failed lookup cases.

## 4.5.7 Validate performance and document the architecture

Recorded final measurements in BENCHMARK.md and module boundaries in ARCHITECTURE.md. Preserved shared expansion sets during history reconciliation. Full and refreshed fork snapshots matched the original hash. Confirmed anchored expansion and in-place refresh in the production CLI. Lint, build, 31 unit tests and 13 Edge tests passed.

## Welcome and project switching

Deferred scans until a folder or demo is selected. Browse lists immediate child folders. The previous folder shortcut uses tab session storage. Returning to Welcome resets the frontend while server scans can finish in the background. Restricted folder APIs to loopback with host and origin checks. Verified yllama.cpp → Close → mixed → TypeScript source in Edge. Lint, build, 31 unit tests and 16 browser tests passed. Verified source access across separate project tabs. The interaction benchmark waits for Welcome shortcuts before choosing a project.

## 5.1 Add transactional SQLite analysis storage

Baseline on yllama.cpp 5a76ebf81 at 32a7dea took 12,703 ms for full indexing and 908 ms for memory refresh. Both matched the Phase 4.5 snapshot. Tested cache reopen, incompatible scopes, damaged rows and unavailable storage. Type check, lint and 33 unit tests passed.

## 5.2 Reuse SQLite analysis on local project startup

On yllama.cpp, replacing individual SQLite queries for memory hits with a covering index brought median unchanged refresh back to 909 ms. All three process restarts reused 2,846 analyses with identical snapshots. See BENCHMARK.md. Lint, build, 34 unit tests and 16 browser tests passed.

## 5.3 Watch local folders and refresh the map automatically

The final yllama.cpp restart and refresh reproduced the baseline digest with 2,846 hits and zero parses. Verified live add and removal on a temporary copy, plus search, source and Back on the fork. Added nested ignore filtering and idle watcher cleanup. Lint, build, 35 unit tests and 17 Edge tests passed.

## 5.4 Index changed source paths during live updates

Measured five direct edits to src/llama.cpp in a temporary copy of yllama.cpp. Median indexing fell from 1,237 ms to 197 ms, with one source read instead of 2,846. Every snapshot matched manual refresh. The initial directory event burst triggered the fallback. See BENCHMARK.md for methodology. Lint, build, 39 unit and 17 Edge tests passed.

## 5.5 Push live workspace revisions to connected browsers

On temporary copies of yllama.cpp 5a76ebf81, median save-to-visible latency fell from 1,112 ms to 656 ms across ten edits per build. Indexing time was essentially unchanged. Every API regression snapshot matched full refresh. Lint, production build, 40 unit tests and 19 Edge tests passed. See BENCHMARK.md for the browser methodology.

## 5.6 Adapt live debounce to single saves and filesystem bursts

Compared the fixed timer and adaptive policy on disposable copies of yllama.cpp in headless Edge. Median single-save latency fell from 649 to 412.5 ms. Median first-write-to-render latency for 12-file bursts fell from 1,645.5 to 1,443 ms. Each burst produced one scan. Final snapshots matched full validation. Lint, build, 45 unit tests and 19 browser tests passed. See BENCHMARK.md for raw timings.

## 6.1 Navigate from source identifiers to definitions

46 unit tests and the Storefront browser jump passed. The yllama.cpp baseline matched the saved digest at 1494 ms startup and 884 ms refresh. Name matching keeps overloads visible.

## 6.2 Find possible references and open matching lines

The Storefront jump test passed. On yllama.cpp, the header declaration was indexed as a definition, so the regression uses a real call site in examples/simple/simple.cpp at line 98. Found 26 possible reference lines in 837 ms and opened that call in 41 ms before jumping back to src/llama.cpp at line 460.

## 6.3 Highlight syntax in the virtual source drawer

Lint, build, 47 unit tests and 20 browser tests passed. The fork snapshot and viewport counts matched the baseline. Median definition list, reference lookup and open-reference times were 18, 835 and 39 ms. See BENCHMARK.md for the comparison. Lexical handling can miss interpolations and complex raw strings.

## 6.4 Highlight source on demand with Tree-sitter

The same production browser scenario ran three times per build on yllama.cpp. First Tree-sitter colors appeared in 79–206 ms across file medians. Repeat opens took 55–57 ms. Peak Node RSS growth rose by 26.2 MiB. See BENCHMARK.md. Lint, build, 50 unit tests, 21 browser tests and snapshot equivalence passed.

## 6.5.1 Extract scoped symbol identities and occurrences

Kept detailed metadata out of startup and the browser snapshot. Same-line native declaration test passed. Baseline server lookup median was 527 ms for 26 lines.

## 6.5.2 Resolve lexical bindings and shadowing

Python, TypeScript and C++ shadowing tests passed. Later local declarations in Python and JS block an unsafe outer-scope guess.

## 6.5.3 Follow import aliases and namespace qualifiers

Tests cover same-name exports, renamed imports and two C++ namespaces. Indirect exports and dynamic imports can remain uncertain.

## 6.5.4 Filter receiver and overload candidates

Three language fixtures select Model.load over Config.load. Type hints and arity give probable matches. Unknown arities stay eligible.

## 6.5.5 Navigate exact source positions with confidence labels

Storefront jump and fallback browser tests passed. First uncached syntax-based reference measurement found the same 26 fork lines, with a 1933 ms median versus 527 ms lexical. This motivates caching in 6.5.6.

## 6.5.6 Persist navigation facts and validate resolution on yllama.cpp

The fork revealed a C header recovery mismatch. Matching indexer grammar selection gave eight unique probable implementation targets and four resolved local bindings. All 26 expected reference lines matched. Cold lookup time and memory increased, with repeat browser lookup down to 92 ms. See BENCHMARK.md. Lint, build, 63 unit tests and 21 browser tests passed.

## Cold reference lookup

Profiling isolated metadata extraction as the largest cost. Focused traversal reduced a trial to 755 ms. Overlapping reads and streaming the snapshot fingerprint reduced the three-run median to 585 ms. Verified the pre-change SQLite result still loads, compared five queries to full traversal and checked the fork's known call sites. See BENCHMARK.md.

The cache regression now exercises a native file with two functions and verifies that a focused read cannot hide the other function from a later full read. Cancelled searches stop scheduling file reads.

## Package header stability

Reproduced a sideways jump in Edge by expanding a wide package below and to the left of common, then opening common. The old sweep shifted the taller card right. Camera compensation moved unrelated cards on screen, so we removed it. Manual folds now reserve the active package and every unaffected card before finding free positions to the right or below. Edge checks the header, an unrelated card and the viewport transform. Unit tests cover collision clearance, restoration and expanding a previously displaced package.

## Empty space after expanding cmake

A 51-card regression reproduced src moving to y = 2238 after opening src then cmake. Searching only along one axis left tests below the tall src card, which then had to jump past tests. Checking the first free slot in each nearby column and minimizing total travel keeps tests just below the last row and places src at y = 1130 after the three shorter displaced cards.

## Preserve column order below app

Reserving every card outside the new bounds left Makefile and vendor in place while common and example.run moved to the bottom. Manual folds now walk the original stack from top to bottom. Each card follows the preceding card with the normal gap, and wide cards respect every column they span. Only lateral collisions use the nearby opening search. Unit and browser regressions check the full column and its return on collapse.

## Preserve row order beside common

Replaced the individual free-slot search with a shared horizontal shift. Each affected row moves by the difference between the previous and current extra width. The vertical pass uses the active header column so added width cannot send right-hand neighbors down. The common regression covers a two-column shift, an existing gap and collapse. The browser test checks the entire right side during nested expansion and verifies the camera transform.

## Out-of-order package collapse

Opening src, common and app, then closing src left a card one column too far right. Later folds had changed which rows intersected, so subtracting the last displacement could miss a card. Manual folds now share the starting bounds and replay the remaining size changes in their original order. The regression compares every intermediate layout across six opening orders and six closing orders. The browser test compares all node transforms with one package left and again after the final collapse.

## 7.1 Trace directed dependency paths between files and folders

The Storefront browser test and two graph tests passed. On yllama.cpp the path from examples/simple/simple.cpp to ggml/include/ggml.h runs through include/llama.h. Median lookup was 0.079 ms after indexing the links. The standard test port was occupied so Playwright ran on 43617.

## 7.2 Explore direct and indirect change impact

On yllama.cpp, ggml/include/ggml.h reached 1,419 files including 203 direct importers. Verified every explanation ended at that header. Graph tests and the Storefront indirect dependency browser test passed.

## 7.3 Detect and visualize file and package cycles

Verified all 56 cyclic file members and four top-level members on yllama.cpp. Three production Edge runs passed. Lint, TypeScript, build, 78 unit tests and 27 browser tests passed. Playwright used port 43617 because 43127 was occupied. See BENCHMARK.md for timings and limitations.

## Inspector readability

Expanded the desktop panel from 288 px to 352–460 px, with a 310 px sidebar on smaller screens and a full-width lower panel on mobile. Ranked top-level items by outgoing links and limited the initial relationship list to six groups per direction. Checked yllama.cpp in both themes and tested layout at 1440, 1280, 820 and 390 px. Lint, build, 78 unit tests and 28 browser tests passed.

Centralized coverage placement in the inspector and reused the scoped dependency list for diagnostics. The responsive layout test also verifies that opening the notes exposes dependency resolution.

## Phase 8 · Deep packages

Removed session restoration from scope at the user’s request. With all files open on yllama.cpp 5a76ebf81, ggml spans 17 columns and ui spans 16. All 31 continuation columns across those two packages start inside nested folders. The existing header and camera controls now provide context without changing layout or dependency anchors.

In Edge, entered ggml column 17 from the overview, jumped to sum_rows.comp, moved to column 16 and back, and centered the vulkan-shaders parent in column 15 at 100% zoom. A 1,000-file browser fixture also covers preserved selection and collapsing the package. Lint, build, 79 unit tests and 30 browser tests passed.

Selected continuation headers now inherit the package text color. Verified the column number and folder path in Edge in both themes with a 54-file fixture.

### 9.1 Identify launch points and build targets

Read literal CMake targets, Node package entry fields and Python scripts without running repository code. Manifest paths are candidates. Dynamic build expressions may be omitted. Baseline on yllama.cpp 5a76ebf81 took 12,992 ms cold and 955 ms to refresh 2,846 files.

### 9.2 Extract scoped signatures and distinguish prototypes

Tree-sitter extracts bounded signatures, ownership, spans and arity separately from map indexing. Native main detection now requires a function body. Checked C++, TS and Python examples.

### 9.3 Link source calls to compatible definitions with confidence

Recorded caller and call-site coordinates. Lookups use language, owner, argument count, direct dependency and prototype evidence. Unknown receivers and ties do not get speculative edges.

### 9.4 Expose interface candidates and cross-package calls

Each interface carries its evidence, including weak conventions. Crossings reference linked calls and use the map’s top-level package boundaries.

### 9.5 Suggest components from weighted imports and calls

Group related files using degree-normalized weights, with a 32-file cap and 0.2 minimum affinity. Candidates include an anchor and internal weight. Isolated files remain unassigned.

### 9.6 Cache semantic units and expose on-demand analysis

Run pnpm semantics <root> for counts or append --json for evidence. SQLite reuses per-file extractions keyed by source, recovery and version. Relink globally after reuse to account for changed visibility and deleted candidates. No semantic scan runs on map startup. Edit and deletion regression passed.

### 9.7 Validate semantic accuracy and optimize extraction on yllama.cpp

Run `pnpm exec tsx scripts/semantic-validation.ts ../yllama.cpp` at 5a76ebf81 with an empty EXPLORER_CACHE_DIR outside the target. Repeat using the same directory and pass the first digest as the optional second argument. Both runs produced e75610c02d3b32a6cbf02c28a8639c59b85778f7c9651bbf964261981aa81cb6. The digest changed as expected when literal package scripts added six targets.

Single-run timings in milliseconds. Cold index 12,474, semantic extraction and persistence 22,410, linking and grouping 671. Warm index 1,499, extraction and cache 1,084, linking and grouping 802. Parent process peak RSS through analysis was 657 MiB cold and 420 MiB warm, excluding child process totals and JSON export. Filtering Tree-sitter nodes before crossing into JS reduced cold extraction from 50,348 ms. All 2,846 files reused warm, 204 with partial parser results. Map-only regression matched SHA-256 3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8 on cold and refresh (12,145 and 878 ms).

20 selected C++ call sites matched the exact destination and four external calls stayed unlinked. This is a focused regression set used during tuning, not an independent accuracy estimate. Initial 16/20 improved with defaults, parameter and field types and two-hop header visibility. Across the repository 73,084 of 389,181 calls linked. External calls contribute to the denominator. 12,401 crossings, 13,306 interface candidates, 418 candidate groups and 100 manifest targets. Component boundaries have no ground truth yet.

Self-scan reused 179 of 181 files after two edits and identified two literal script targets. Lint, build, 90 unit and 30 Edge tests passed.

### Phase 9 follow-up · Call coverage

On yllama.cpp 5a76ebf81 the same 389,181 call sites produced 102,870 links, up from 73,084. Comparing source file, line and column against destination file and line found zero changed or lost links. New probable links comprise 18,773 transitive header matches and 11,013 inherited methods. The remainder includes 181,982 calls without a same-name body in that language family, 85,631 qualified calls, 14,376 plain calls and 4,322 ambiguous matches. No same-name body does not establish external origin.

The revision-specific validation script checked 32 internal destinations including 12 new examples plus four external calls. This targeted sample does not establish precision across all additional links. Semantic cache version 4 tracks local declarations to guard the fallback against callback shadowing. Cold extraction in a diagnostic run took 26.03 s versus 22.41 s previously. Warm validation took 1.06 s to load units and 0.88 s for graph work, with 438 MiB peak parent RSS. Graph digest 25d67791863b8bebef79016e06290faba096fa730a21f0c17bec7f848f5d6788. Lint, build, 97 unit tests and 30 browser tests passed.

### Phase 9 follow-up · Receiver inference

Compared yllama.cpp 5a76ebf81 before and after on 389,181 calls. All 102,870 baseline links kept their target files, lines, columns and confidence. Added 7,058 probable links across native code (4,164), Python (2,529) and JS/TS (365). Cross-package calls increased from 20,562 to 20,917. The 44 selected positive cases include 12 new receiver cases. Four external negatives stayed unlinked. Also checked individual category assignments. These checks do not establish the precision of all new links.

Internal 117,203 (109,928 linked), external 42,062, macro 39,086 and unknown 190,830. Earlier versions did not report these categories. Cold semantic extraction rose from 26.03 to 30.92 s. Warm validation with 2,846 cache hits took 1.29 s loading and 1.28 s linking and grouping versus 1.06 and 0.88 s previously. Warm peak parent RSS rose from 438 to 449 MiB. Cold peak was 780 MiB. These are individual runs. Cold and warm graph digests matched 031e2064d92f4e14eb1b14bdb9d23ad5dcea978ed8e975d3f37db6fd96a10ff0 using scripts/semantic-validation.ts. Lint, build, 105 unit tests and 30 Edge tests passed.

### Phase 9 follow-up · Unknown call audit

Compared all 389,181 calls on yllama.cpp 5a76ebf81 against the receiver-inference baseline. Of 190,830 unknowns, 129,380 were native, 30,800 Python and 30,650 JS/TS. The largest repeated native patterns included callable tensor-name builders, local tensor lookup lambdas, include-time macros and CPU intrinsics. Other groups included Python built-ins and imported web test functions.

Compared rows by path, line, column and call name. The only transitions were from unknown to external (44,510), macro (5,793), linked internal (10,778) and unlinked internal (141). All 109,928 prior destinations and confidence labels stayed intact. All new links are probable. Remaining unknowns include 90,264 native, 19,263 Python and 20,081 web calls. Dynamic receiver chains, casts parsed as calls, conditional compilation and overloaded methods remain sources of uncertainty.

The expanded scripts/semantic-validation.ts suite passed 51 positive checks, four external negatives and 12 classification checks. Cold and warm graph digest e156156f391d202263a770497c68b11db2d18641a43f3fe235eca574a63f9437. Single-run timings from the previous receiver baseline versus this revision, excluding initial repository indexing, were 32.22 versus 34.24 seconds cold and 2.57 versus 2.60 seconds warm. Cold peak parent RSS 780 versus 797 MiB and warm 449 versus 453 MiB. Lint, build, 109 unit and 30 Edge tests passed. These targeted checks cannot estimate whole-repository precision.

### 10.1 Add opt-in OpenAI-compatible model client

Server-owned EXPLORER_LLM_URL, EXPLORER_LLM_MODEL and EXPLORER_LLM_KEY. Reject redirects and require the displayed endpoint and explicit consent. Local discovery returned Qwen4-35B-A3B.

### 10.2 Assemble bounded source context from indexed selections

Source reads verify snapshot hashes. Budget serialized UTF-8 bytes and retain source line anchors, symbol declarations, resolved imports and sampling status. This avoids a mandatory whole-repository semantic pass.

### 10.3 Explain selections with validated source citations in the Inspector

The model receives numbered evidence after explicit consent. Only valid IDs open local source. Label model text separately from observed evidence. A first Qwen4-35B-A3B response for main at examples/simple/simple.cpp focused too much on argument setup, so long excerpts now sample calls across the body.

### 10.4 Build bounded hierarchical summaries from functions and dependency groups

Quick mode uses one request. Optional bottom-up mode combines representative functions, files and import graph groups with at most seven requests. Show child interpretations and original citations. Folder evidence stays inside the selection. Component mode can cross folders.

### 10.5 Cache grounded summaries and stream generation progress

Verified selective reuse after editing one fixture file (2 of 5 steps reused). A live plain-text reply failed validation, so requests now specify a JSON schema by default.

yllama.cpp 5a76ebf81 on Qwen4-35B-A3B at http://127.0.0.1:8001/v1. Run `pnpm exec tsx scripts/intelligence.ts ../yllama.cpp` to preview the plan. Add `--share` to send samples and measure fresh and cached runs. Seven fresh steps took 40,077 ms, seven cache hits took 41 ms. Peak parent process memory was 261 MiB excluding model serving. Edge quick generation took 8.58 s and cached hierarchy and citation navigation passed. Single-run observations.

Phase 9 semantic digest matched. All 2,846 indexed files reused, 120,706 of 389,181 calls linked. Passed 51 internal, 4 external negative and 12 classification checks. Warm indexing took 1.700 s, cache loading 1.197 s and graph construction 1.562 s with 437 MiB parent peak. Lint, build, 115 unit tests and 31 browser tests passed.

### 10.6a Rank package candidates using semantic and project metadata

Rank eligible files by imports, resolved cross-file calls, API exposure, entry points, README mentions, build targets and dependency clusters. Group by up to two directory levels and diversify across packages. The yllama.cpp baseline ran seven requests in 41,129 ms and reused all seven in 44 ms (263 MiB parent peak).

### 10.6b Follow scoped resolved calls with source evidence

Rank callers by entry point, connectivity and cross-file reach. Follow at most four resolved links, excluding cycles, declarations and out-of-scope files. Verify source hashes for each cited hop.

### 10.6c Budget adaptive depth and synthesize package summaries

Standard, Deep and Comprehensive cap requests at 48, 192 and 480. Package synthesis uses at most four children. Early yllama.cpp inspection found too many auxiliary scripts, so the ranking now balances diversity against cross-package links, implementation files and resolved callers. Standard selects 12 anchor files across nine groups, including the example, context, model and backend.

### 10.6d Expose analysis depths and measured evidence coverage

Keep Quick as the opt-in default. Mark Standard as recommended and show maximum request counts before sharing. Separate directly summarized files from unique paths in evidence, static calls and eligible package groups.

#### Adaptive plan validation on yllama.cpp 5a76ebf81

Run `pnpm exec tsx scripts/intelligence.ts ../yllama.cpp --depth=standard --validate` to assemble every prompt locally with synthetic child responses. Replace --validate with --share to benchmark fresh generation and compare the full cached response. Add --resume to reuse previous steps on the first pass. The bare script only previews the plan.

| Depth | Steps | Package groups | File summaries | Evidence files | Static paths | Hops | Largest synthetic prompt (bytes) |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| Overview (hierarchy) | 7 | 2 dependency groups | 2 | 5 | 0 | 0 | 9637 |
| Standard | 36 | 9 / 67 | 12 | 25 | 12 | 22 | 6446 |
| Deep | 144 | 36 / 67 | 48 | 76 | 47 | 76 | 9303 |
| Comprehensive | 329 | 67 / 67 | 120 | 128 | 85 | 127 | 10016 |

The 2,846-file Phase 9 graph digest matched. Verified 51 positive links, 4 external negatives and 12 classifications. Warm index 1,385 ms, semantic load 1,110 ms and linking 1,490 ms. The scoped resolved path sample excludes probable edges. Package coverage does not measure how much code has been explained.

An initial Qwen4-35B-A3B Standard run took 228,967 ms fresh and 3,505 ms cached. Its top-level model response focused on declarations from three files. Synthesis now uses descendant package citations and resolved calls when cited, with an explicit architecture prompt. Deep and Comprehensive were validated locally without sending those workloads to the model.

### 10.6e Continue adaptive analysis across navigation with pause and resume

Workspace jobs support pause between requests, cancellation, retry, explicit continuation and priority within the approved plan. Preserve synthesis order when navigation changes execution order. The final synthesis uses package citations instead of unrelated first declarations.

Final live Standard on Qwen4-35B-A3B at http://127.0.0.1:8001/v1 took 216,315 ms fresh and 2,742 ms with all 36 steps reused. Benchmark parent peak was 627 MiB including planning and excluding model serving. Times include semantic planning with a warm index and exclude initial repository indexing and discovery. Single runs with other validation active are indicative. The summary identified graph scheduling and chat-template conditions and explicitly flagged missing decode evidence. Edge passed pause, resume, 36 cache hits, coverage and citation navigation on the fork. Lint, build, 118 unit tests and 31 browser tests passed.

### 10.6f — Keep entry loops visible in Standard

Compared a14949e and the revised sampler against yllama.cpp 5a76ebf81 with Qwen4-35B-A3B on http://127.0.0.1:8001/v1. Ran `pnpm exec tsx scripts/intelligence.ts ../yllama.cpp --depth=standard --share` on each version. Both used a warm index, 36 fresh requests and a matching all-cache repeat. Single runs with other validation active, excluding indexing and model discovery.

| Measurement | Before | After |
| --- | ---: | ---: |
| Fresh generation including planning | 212,938 ms | 258,285 ms |
| Cached replay | 2,702 ms | 2,890 ms |
| Parent peak excluding model | 610 MiB | 604 MiB |
| Evidence files, paths, resolved hops | 25, 12, 22 | 25, 12, 22 |

The first trace originally chose batch_set_tokens at line 161. The decoder and sampler were probable links. File sampling retained line 186 without the header, sampling and feedback lines. The revised sampler preserved lines 184, 186, 191, 195, 198, 199, 203, 213 and 214 together and shifted the same resolved edge to 213. The repository summary now describes decode, sample, EOG and one-token feedback. Clickable citations point to 184, 186, 198 and 213. The model mixed evidence IDs and source lines in prose and did not cover the error branch. Use the linked evidence for navigation.

Standard retained 9 groups and 12 anchor files. Deep and Comprehensive validated locally at 144 and 329 steps. The semantic digest and all 67 checks matched. Lint, production build, 122 unit tests and 31 browser tests passed.

### 11.1 Repository guide

Added a local Architecture view with README purpose, source-linked reading order and searchable executable, library and language entry locations. On yllama.cpp 5a76ebf81, README line 25 and llama-simple line 25 led the guide. Refined reading order to favor repeated calls from the entry function and the matching API declaration. Warm semantic cache, first guide 2.61 s, 189 entry files. Two focused tests and TypeScript passed.

### 11.2 Component map

Group semantic units using the first two directory levels. Distinguish resolved calls, probable calls, imports and inferred links. Present up to three examples per kind and twelve public interface candidates per group. Show package interpretations where available. The yllama.cpp guide returned 77 groups and 189 directed connections in 2.77 s with a warm semantic cache. Edge opened the guide in 2.98 s and reopened it in 75 ms. Verified the examples/simple → src link preserves probable status for llama_process and checked source navigation and narrow layout.

### 11.2 Validation follow-up

The first Qwen4-35B-A3B Standard run took 235,993 ms fresh and 2,948 ms cached on yllama.cpp. Its summary missed the failure return after the decode condition. Extended the loop evidence to keep guarded returns, including simple.cpp line 188, and moved inline ID references into structured citations. The updated pass reused 28 of 36 steps, took 92,584 ms and correctly identified failure, sampling, EOG and batch refill. No extra requests in the plan. Improved source navigation keys for symbols at identical locations.

### 11.3 Restore available repository summaries

Tested stale summary rejection after a source edit and isolated mock generation in a temporary cache after a mock Storefront summary affected browser tests. The main browser suite now starts without disk caching. Separate Edge validation used the real benchmark cache on yllama.cpp 5a76ebf81. The final replay used the known Qwen4-35B-A3B model ID because discovery was unavailable after resuming. Both passes hit all 36 entries, 2,518 ms and 2,379 ms. Edge restored the summary without a model request, completed the guide in 2.89 s and switched back in 70 ms. Verified narrow layout and source navigation. The Phase 9 semantic digest matched, including 51 positive, four negative and 12 classification checks. Lint, build, 125 unit tests and 32 browser tests passed.

### Architecture view switching

Edge reproduced 12 visible node and card elements after switching away from Code. React Flow descendants can override inherited visibility. Hide the entire mounted Code layout with display: none. The regression test checks that nodes, cards and edges disappear and the camera and selected dependencies return unchanged.

### 12.1 Static flow navigation

Added function selection, source-ordered operations, input expressions, result uses, guards and callback scopes. Linked destinations by file, declaration span and unqualified name. The yllama.cpp server decode call is inside a queued lambda. Keeping that boundary allows navigation without claiming immediate execution. Six target and confidence checks passed on 5a76ebf81, including simple.cpp:186 → llama-context.cpp:5301 → 2220. Initial direct flow 2,783 ms with a warm semantic cache. Edge navigation across two calls and back passed. First switch from a restoring Architecture view took 5.66 s. Four unit cases and the Storefront browser test passed.

### 12.2 Source evidence and step interpretation

The simple example and server both reach a probable llama_process destination. The server lambda is explicitly labeled. Verified six call destinations and confidence values, an assignment, callback containment and guarded failure/EOG exits. Run `pnpm exec tsx scripts/flow-validation.ts ../yllama.cpp` locally. Add `--share` to send three bounded examples and check cached repeats.

Qwen4-35B-A3B initially generalized the unmatched switch fallback to all non-DECODE inputs. Revised instructions distinguish ENCODE from unmatched values. Fresh step generation for simple.cpp:186, llama-context.cpp:5304 and server-context.cpp:4669 took 12,795, 6,986 and 12,016 ms. Cached repeats took 5, 4 and 5 ms after preparing the flow. Each result cited the selected line. One still used numeric references in prose. Probable targets remain static inferences regardless of model wording.

With warm semantic cache on yllama.cpp 5a76ebf81, first Flow switch during Architecture load improved from 5.66 s to 2.95 s after sharing work. Following the call took 155 ms in Edge. Direct service measured 3.03 s on first use, 11–58 ms for subsequent functions and 493 MiB parent peak before model requests. Measurements are individual runs. Edge verified filters, caller history, cached interpretation, source navigation and 390px width. The Phase 9 graph digest and 67 semantic checks matched. Lint, build, 129 unit tests and 34 browser tests passed.

### 12.5.1 Resolve Python CLI declarations and route entry points

Prefer unambiguous project scripts and directly decorated Python functions. Leave methods named main out of CLI discovery.

### 12.5.2 Group component relationships by inferred responsibility

Use interface and implementation signals for role groups with directory fallback. Count imports and linked calls across the new boundaries.

### 12.5.3 Match HTTP clients to mounted routes and flag SSE evidence

Group candidate handlers by method and normalized path. Keep ambiguity visible. SSE is a client module signal, not proof of runtime delivery.

### 12.5.4 Rank workflows and sample cross-function call evidence

Prefer declared scripts, matched streaming routes and small native executable examples. Sample direct calls and a bounded branch using action verbs, scope and target size. Public interfaces replace arbitrary function fallback.

### 12.5.5 Offer cited workflow interpretation through the configured endpoint

Rebuild bounded evidence server-side, reuse consent and caching, and keep suggested names, groups and reading guidance in prose. Initial Qwen runs took 5.1 and 5.9 seconds. Model grouping can be misleading and the native sample missed a repeated call site.

### 12.5.6 Lead Architecture with component relationships and inspectable HTTP evidence

Surface inferred roles, member files, client sites and competing route handlers before the reading list. Extract reusable guide loading.

### 12.5.7 Open Flow on a searchable workflow catalog and support step drill-down

Remove the automatic main-name fallback. Show source and call sites separately, retain distinct calls to the same destination and prioritize processing and streaming paths.

### 12.5.8 Cross-view navigation and validation

Select a workflow, open its component, return through related workflows and inspect the call or source. From the catalog, Send message takes one selection to show the inferred client, another to select the backend handler and one more to open its function steps. Function drill-down preserves the selected overview row. Snapshot changes reset the active workflow.

Ran pnpm lint, test (131), build and e2e (35). Two additional Edge runs on both local projects passed cross-view navigation, model consent, citations, source return and 390px width checks. The build still warns about bundle size.

Warm cache comparison using separate Node processes and the previous guide implementation. Times exclude indexing. Peak process RSS includes the index and excludes the model. Single paired samples are indicative.

| Repository | Guide before → after | Peak MiB | Entries | Workflows | Checks | Qwen fresh / cached |
| --- | --- | --- | --- | --- | --- | --- |
| yudus-chat 9a0fe6c | 501 → 584 ms | 267 → 271 | 5 → 76 | 74 | 14/14 | 8436 / 7 ms |
| yllama.cpp 5a76ebf81 | 2979 → 3335 ms | 442 → 453 | 189 → 196 | 73 | 8/8 | 8940 / 10 ms |

Reproduce with pnpm exec tsx scripts/discovery.ts ../yudus-chat --check=chat or ../yllama.cpp --check=native. Append --share to send one sampled workflow and verify cached replay. Qwen4-35B-A3B at http://127.0.0.1:8001/v1 identified the message handler and generation path, and differentiated encode, decode and sampling. It can overstate ordering and include inline IDs. The 42 inferred HTTP matches were only spot checked. These regression checks cover selected locations and exclusions, not repository-wide precision or usability. Native roles still rely mainly on directories. Both repositories remained clean.

### 12.6.1 Identify capabilities and promote linked internal operations

Freeze eight source anchors per repository for coverage and top-eight comparisons. Baselines are 8 found / 4 top for chat and 5 found / 2 top for native. Keep existing entry indices and attach call-site evidence to promoted functions.

### 12.6.2 Rank and diversify eight evidence-backed starting points

Score purpose (25), user entry (20), component reach (20), call significance (15), evidence (10) and novelty (10). Penalize maintenance, generic helpers, repeated groups and overlapping peers. Avoid counting project names shared by most candidates. Keep raw entry order for navigation.

### 12.6.3 Curate workflow recommendations with one consented and cached model request

Share purpose and up to 128 bounded candidate rows. Verify snapshot fingerprint, consent and destination. Discard unknown and duplicate IDs. Keep model names separate from source labels. Qwen selected useful alternate tasks but fewer exact target locations than static ranking.

### 12.6.4 Catalog, cross-view ranking and benchmark

The static list is the default. Expand all original entries separately or search capabilities including linked operations. Model curation is an optional comparison. Architecture prioritizes related workflows using the static ordering. Verified in Edge on both repositories including consent, cached suggestions, switching back, raw entry counts, function navigation, source citations and 390px layouts. Lint and build passed along with 133 unit tests and 35 browser tests.

Compared 7f28a36 with the final guide using three warm-cache samples per version per repository, fresh Node processes in alternating order. Times exclude indexing. Peak RSS includes indexing, excludes the model. Values below are medians. The target set in scripts/workflow-quality.ts counts eight exact entry locations per repository, not semantic equivalents. The ranking was tuned on these projects. Results measure regression cases, not overall precision.

| Repository | Direct targets | First eight before / static / Qwen | Guide ms | Peak MiB |
| --- | --- | --- | --- | --- |
| yudus-chat 9a0fe6c | 8 → 8 | 4 / 5 / 4 | 590 → 571 | 254 → 255 |
| yllama.cpp 5a76ebf81 | 5 → 8 | 2 / 5 / 3 | 3320 → 3419 | 452 → 453 |

Upload attachment moved from 11 to 5, Send message from 2 to 1. Native model loading, sampling and context initialization gained direct entries at ranks 2, 3 and 6. The model surfaced the main server and alternative quantization and sampling implementations. Exact-match evaluation misses these alternatives. Static ranking missed the main server in its first eight. Original navigation checks passed 14/14 and 8/8 before and after.

Qwen4-35B-A3B at 127.0.0.1:8001/v1 ranked 76 and 95 candidates in one request each, taking 14132 and 15350 ms fresh and 3 ms each cached. The previous version had no model ranking. The separate Send message and llama-simple interpretation calls took 7673 → 7197 ms and 8252 → 7934 ms respectively, single runs. Run pnpm exec tsx scripts/discovery.ts ../yudus-chat --check=chat or ../yllama.cpp --check=native. Append --curate to benchmark model ranking and --share to benchmark workflow explanation. Each option shares its corresponding data with the configured endpoint.
