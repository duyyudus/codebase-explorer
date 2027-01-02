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

### Workflow ranking investigation after 12.6

Compared 5f6130a with the revised ranker on identical captured candidate lists, using Qwen4-35B-A3B at 127.0.0.1:8001/v1, temperature zero, one generation per ranking. Three fresh runs per configuration including a paired repeat in reverse order. Local summary cache bypassed for each fresh call. The model server itself may reuse prompt state. Times are median model ranking wall times including validation. All three runs returned the same ordered indices within each configuration.

| Project | Candidates | Static exact before → after | AI exact before → after | AI task alternatives before → after | Fresh median before → after |
| --- | --- | --- | --- | --- | --- |
| yudus-chat 9a0fe6c | 76 | 5 → 4 | 4 → 6 | 4 → 6 | 12372 → 6624 ms |
| yllama.cpp 5a76ebf81 | 95 | 5 → 2 | 3 → 5 | 5 → 6 | 13562 → 6079 ms |

All scores are out of eight. Frozen source anchors remained unchanged. Alternative paths were reviewed after the baseline, so task-level results are supplementary. The two additional native baseline matches are the quantization implementation and common sampler. The revised native list still misses quantization and tokenization. The revised chat list misses upload and stopping a reply. Cached replays took 2–4 ms.

Original input had a name, location and length. Step count did not tell the model whether it was seeing an application command, an external request or a shared operation. A trial adding evidence with numeric indices returned plausible reasons attached to sequential IDs. The final protocol uses unique exact keys. A verbose schema experiment hit the output limit. Shortened instructions and allowed 4096 tokens for curation only. One comparison cannot isolate the contribution of each change.

The recommendation score no longer gives selected action verbs, capability names or sample filenames bonuses. This removed an advantage on the two development repositories and reduced static exact matches. Kept candidate extraction fixed for comparison. Earlier extraction and grouping heuristics still limit which paths are available. Ranking uses README and within-catalog evidence, independent of the source anchors in scripts/workflow-quality.ts. Checks now count only actual picks, with no padding from the raw list. For arbitrary repositories run pnpm exec tsx scripts/discovery.ts <root> --curate to share bounded metadata with the configured endpoint. The two benchmark projects also accept --check=chat or --check=native.

Separate startup checks on installed Python 3.13 idlelib and turtledemo catalogs (120 and 20 candidates) put __main__.py first in AI before and after. Static improved from outside the first eight to first for idlelib, and remained first for turtledemo. These are narrow transfer checks. Both main benchmarks were used during development. No claim of repository-wide accuracy or universal transfer.

Verified lint, build, 136 unit tests, 35 browser tests, 22 discovery checks and two real-project Edge tests for AI ranking, toggling views and opening the expected source. Tests also exercise domain renaming, input order, same-name candidates, repeated calls, unoffered keys and bounded context.

### Static workflow ranking and independent validation

Baseline is the repository-relative static implementation following the AI comparison. Earlier verb and filename bonuses were not restored. Long samples could collect a high score from breadth and shared calls alone. Bounded those contributions, reduced incidental description overlap and incorporated package launches, documentation links, interface density, caller reach and HTTP resource structure. No benchmark vocabulary or identities are required by the scorer.

Exact top-eight hits on unchanged local catalogs were 4 → 6 of 8 for yudus-chat (76 candidates) and 2 → 4 of 8 for yllama.cpp (95 candidates). Counting verified alternatives separately gives 4 → 6 and 2 → 5. The earlier pre-regression version reached 5 exact hits on each. Native exact recovery remains incomplete.

Public goals were fixed in scripts/public-projects.json before inspecting scores. Each goal measures an entry file or an exact function line in the first eight suggestions. The six holdouts remained unexamined until scoring was frozen. The middle column of results restricts revised recommendations to entry locations present in the prior catalog.

| GitHub project | Split | Goals | Before | Existing entries | After | Catalog size |
|---|---|---:|---:|---:|---:|---:|
| jqlang/jq | exploratory | 1 | 1 | 1 | 1 | 1 |
| facebook/zstd | exploratory | 3 | 0 | 1 | 1 | 34 |
| httpie/cli | exploratory | 1 | 1 | 1 | 1 | 8 |
| prettier/prettier | exploratory | 2 | 2 | 2 | 2 | 3 |
| ninja-build/ninja | holdout | 1 | 1 | 1 | 1 | 18 |
| yt-dlp/yt-dlp | holdout | 2 | 1 | 1 | 2 | 14 → 16 |
| expressjs/express | holdout | 1 | 0 | 0 | 1 | 1 → 2 |
| fastapi/full-stack-fastapi-template | holdout | 6 | 3 | 2 | 2 | 19 |
| valkey-io/valkey | holdout | 3 | 1 | 1 | 1 | 46 |
| eslint/eslint | holdout | 2 | 1 | 2 | 2 | 16 |

Catalog recall rose from 20 to 22 of 22. Top-eight hits went from 11 to 14, including 7 to 9 of 15 held out. On old entry locations alone the public result was 12 and the holdout result was unchanged at 7. Four catalogs fit entirely within eight slots. The primary goal was first on six projects in both runs. The additional Python script and implicit Node package target explain the yt-dlp and Express gains. ESLint gained its API and zstd gained its CLI. FastAPI surfaced several account actions but lost login and item creation. These are selected navigation targets, not a comprehensive relevance judgment.

Reproduce with clean checkouts at the pinned revisions in .benchmarks/public/<repo basename> and run `pnpm exec tsx scripts/static-benchmark.ts`. Optional arguments after the checkout directory are current and previous guide JSON path prefixes. A null rank indicates absent, zero indicates outside the recommendations. Warm median rank() time on identical final guide inputs, 21 batches of 20 after five warmups, alternating implementations, was 0.836 → 0.883 ms for all ten combined, 0.462 → 0.546 ms for chat and 0.691 → 0.696 ms for native. Excludes indexing, metadata extraction, guide construction and model work.

Vitest initially collected three unrelated Prettier test files and failed on missing runFormatTest. Changed the test command to constrain discovery to src.

Validation passed lint, production build, 138 unit tests, 35 Edge tests and 22 local discovery checks.

### Action relevance and diversity

Compared the immediately preceding static ranker with the revised one. The original 12 catalogs used the existing frozen targets. Six additional checkouts and 17 targets were pinned in scripts/action-projects.json before viewing their rankings. Redis and Valkey share lineage, so the fresh set is not six independent code families. No benchmark identifiers, file paths, expected verbs or capability labels were added to scoring. The optional AI comparison was not run.

Hits count target entry files or exact definition lines present in the first eight. The middle score restricts the new catalog to original entry locations. Files and titles count distinct values in the picks. Runtime is median microseconds for rank() alone, both implementations on identical revised guides, 15 alternating batches of 15 following four warmups. It excludes route extraction, indexing and annotation.

| Repository | Targets | Before | Same locations | After | Files | Titles | µs |
|---|---:|---:|---:|---:|---|---|---|
| yudus-chat | 8 | 6 | 6 | 6 | 5→5 | 8→8 | 860→892 |
| yllama.cpp | 8 | 4 | 4 | 4 | 7→8 | 8→8 | 1136→1161 |
| jq | 1 | 1 | 1 | 1 | 1→1 | 1→1 | 11→11 |
| zstd | 3 | 1 | 1 | 1 | 8→8 | 8→8 | 545→574 |
| Ninja | 1 | 1 | 1 | 1 | 8→8 | 8→8 | 152→156 |
| yt-dlp | 2 | 2 | 2 | 2 | 8→8 | 8→8 | 59→61 |
| HTTPie | 1 | 1 | 1 | 1 | 8→8 | 6→6 | 36→39 |
| Prettier | 2 | 2 | 2 | 2 | 3→3 | 3→3 | 11→11 |
| Express | 1 | 1 | 1 | 1 | 2→2 | 2→2 | 10→10 |
| FastAPI template | 6 | 2 | 4 | 3 | 4→4 | 8→8 | 150→155 |
| Valkey | 3 | 1 | 2 | 2 | 8→8 | 8→8 | 361→377 |
| ESLint | 2 | 2 | 2 | 2 | 8→8 | 5→8 | 64→79 |
| **Fresh projects** | | | | | | | |
| FastAPI RealWorld | 8 | 2 | 2 | 2 | 2→4 | 2→8 | 149→151 |
| FastAPI CLI | 1 | 1 | 1 | 1 | 1→1 | 1→1 | 9→10 |
| Redis | 3 | 2 | 3 | 3 | 8→8 | 8→8 | 367→387 |
| Flask | 2 | 2 | 2 | 2 | 3→3 | 7→7 | 34→44 |
| HTTPX | 1 | 0 | 0 | 0 | 1→1 | 1→1 | 6→7 |
| curl | 2 | 1 | 1 | 1 | 8→8 | 8→8 | 2679→2919 |

Original 12 combined improved from 24/38 to 26/38. Their summed distinct capability count stayed at 49. yllama.cpp gained tokenization and lost context initialization. Its external entry count grew from three to six. FastAPI template surfaced login, item creation and listing in place of signup and current user. Valkey gained a benchmark entry while capability count fell from seven to five. Fresh results were 8/17 → 9/17, all net ranking improvement from Redis. Discovery went from 9/17 to 15/17. RealWorld grew from two to 19 entries, with login displaced by follow and article retrieval retained. Opposite actions still occupy multiple slots. HTTPX's implementation and curl's library entry were absent. Small catalogs and shared lineage limit what these numbers show.

Use `pnpm exec tsx scripts/static-benchmark.ts` for all 16 public projects at their pinned revisions. For this run the saved catalog prefixes were .benchmarks/action- and .benchmarks/final- in that order. Snapshot mode recomputes the current recommendations from the revised catalog and reads baseline selections verbatim. The two local projects retain scripts/workflow-quality.ts exact targets.

With benchmark checkouts present two browser runs timed out on initial navigation. Scoped Vite dependency discovery to index.html and excluded .benchmarks from file watching. The final run passed all 35 browser tests in 19.3 seconds. Lint, build, 140 unit tests and 22 local discovery checks passed. Windows filesystem tests required normal host permissions.

### Semantic action grouping

Compared the preceding static implementation with grouping on 23 identical catalogs. Confirmed that the baseline reproduced the preceding selection indices before and after router metadata extraction. Fresh targets in scripts/group-projects.json were pinned before reviewing recommendations. The scorer was frozen before holdout evaluation. Only benchmark scripts know these projects and expected locations. No model calls were needed.

Visible hits count exact entry targets in the first eight cards. Expanded includes their selectable related actions. Group count covers the whole catalog. Latencies are microseconds per rank call, alternating implementations on the same guide, median of 15 batches of 15 after four warmups. Excludes indexing, guide construction, model and render costs.

| Project | Candidates | Pairs | Targets | Before | Visible | Expanded | µs before → after |
|---|---:|---:|---:|---:|---:|---:|---|
| jq | 1 | 0 | 1 | 1 | 1 | 1 | 6 → 7 |
| zstd | 34 | 0 | 3 | 1 | 1 | 1 | 332 → 371 |
| ninja | 18 | 0 | 1 | 1 | 1 | 1 | 160 → 169 |
| yt-dlp | 16 | 0 | 2 | 2 | 2 | 2 | 58 → 67 |
| HTTPie | 8 | 0 | 1 | 1 | 1 | 1 | 36 → 49 |
| prettier | 3 | 0 | 2 | 2 | 2 | 2 | 6 → 8 |
| express | 2 | 0 | 1 | 1 | 1 | 1 | 6 → 7 |
| full-stack-fastapi-template | 24 | 0 | 6 | 3 | 3 | 3 | 90 → 128 |
| valkey | 46 | 0 | 3 | 2 | 2 | 2 | 258 → 278 |
| eslint | 16 | 0 | 2 | 2 | 2 | 2 | 43 → 50 |
| fastapi-realworld-example-app | 19 | 2 | 8 | 2 | 4 | 4 | 114 → 109 |
| fastapi-cli | 1 | 0 | 1 | 1 | 1 | 1 | 4 → 4 |
| redis | 44 | 0 | 3 | 3 | 3 | 3 | 247 → 332 |
| flask | 7 | 0 | 2 | 2 | 2 | 2 | 35 → 44 |
| httpx | 1 | 0 | 1 | 0 | 0 | 0 | 4 → 4 |
| curl | 238 | 0 | 2 | 1 | 1 | 1 | 2009 → 2010 |
| yudus-chat | 76 | 0 | 8 | 6 | 6 | 6 | 575 → 621 |
| yllama.cpp | 95 | 0 | 8 | 4 | 4 | 4 | 797 → 880 |
| **Fresh validation** | | | | | | | |
| fastapi-users | 26 | 1 | 6 | 3 | 3 | 4 | 95 → 114 |
| dispatch | 296 | 0 | 7 | 0 | 0 | 0 | 1951 → 2187 |
| sqlmodel | 133 | 0 | 5 | 1 | 1 | 1 | 423 → 448 |
| pip | 64 | 0 | 2 | 1 | 1 | 1 | 298 → 320 |
| libuv | 36 | 0 | 2 | 0 | 0 | 0 | 178 → 233 |

On the existing set, visible hits rose from 35 to 37 of 55. RealWorld replaced two complementary actions with login and article creation, retaining the alternatives under their peers. The five fresh projects stayed at 5/22 visible and reached 6/22 after expansion through FastAPI Users logout. Dispatch surfaced none of seven targets even with all seven indexed. SQLModel goals concern one specific tutorial. The holdouts provided only one detected pair. This is limited evidence about wider pairing accuracy. HTTPX, curl and pip each lacked one target at discovery.

Run `pnpm exec tsx scripts/static-benchmark.ts` with the pinned public checkouts. Snapshot replay needs guides with router scope for route grouping. Local exact anchors remain in scripts/workflow-quality.ts. The AI ordering path is covered with synthetic model picks. Lint, build, 143 unit tests, 36 browser tests and two additional real-project Edge navigation tests passed. Verified alternative handlers for RealWorld and FastAPI Users.

### Dispatch ranking investigation

All seven targets were in the 296-workflow catalog. The extracted purpose stopped at “Put simply, Dispatch is:” before the description in the blockquote. Relative collection roots supplied no resource token for the path-depth bonus. Cross-file calls, a first-of-kind bonus and a preference for named paths elevated auxiliary actions, including an internal welcome helper and an installation script.

The revised ranker uses bounded README evidence for router-relative collection roots. Matching requires corroboration in both the source module and handler name. No repository names, target locations or domain terms are used in production scoring. The live Dispatch scan placed incident creation second, incident listing third and task creation fourth. Incident update and join, project creation and service creation remain outside the eight. Distinct capability labels dropped from eight to seven. The welcome helper and preinstall script remain visible.

The first revision promoted incidental words and nested utilities. It lowered the first six fresh projects from 5/34 to 4/34 by displacing record submission in Argilla. Those six became regression projects after that result. A narrower rule restored 5/34. The next five were evaluated with frozen scoring. Polar was added specifically to check another mounted API. It uses short handler names that often omit the resource. A Windows checkout collision affected two Argilla frontend test files whose names differ only in case. Both runs used the same checkout and all six backend targets were indexed.

The table counts exact visible hits in the first eight, excluding expandable alternatives. Latencies are warm median microseconds per catalog on identical indexed inputs, 15 alternating batches of 15 after four warmups. The revised timing includes extracting the additional evidence from in-memory README text. Neither side includes indexing, disk reads, guide construction or AI. Small timing differences vary between runs.

| Project | Candidates | Targets | Indexed | Before | After | µs before → after |
|---|---:|---:|---:|---:|---:|---:|
| fastapi-users | 26 | 6 | 6 | 3 | 3 | 115 → 110 |
| dispatch | 296 | 7 | 7 | 0 | 3 | 2930 → 3524 |
| sqlmodel | 133 | 5 | 5 | 1 | 1 | 707 → 773 |
| pip | 64 | 2 | 1 | 1 | 1 | 386 → 413 |
| libuv | 36 | 2 | 2 | 0 | 0 | 332 → 337 |
| jq | 1 | 1 | 1 | 1 | 1 | 8 → 8 |
| zstd | 34 | 3 | 3 | 1 | 1 | 564 → 544 |
| ninja | 18 | 1 | 1 | 1 | 1 | 167 → 171 |
| yt-dlp | 16 | 2 | 2 | 2 | 2 | 110 → 106 |
| HTTPie | 8 | 1 | 1 | 1 | 1 | 61 → 62 |
| prettier | 3 | 2 | 2 | 2 | 2 | 17 → 19 |
| express | 2 | 1 | 1 | 1 | 1 | 13 → 14 |
| full-stack-fastapi-template | 24 | 6 | 6 | 3 | 3 | 201 → 248 |
| valkey | 46 | 3 | 3 | 2 | 2 | 479 → 520 |
| eslint | 16 | 2 | 2 | 2 | 2 | 92 → 98 |
| fastapi-realworld-example-app | 19 | 8 | 8 | 4 | 4 | 294 → 255 |
| fastapi-cli | 1 | 1 | 1 | 1 | 1 | 7 → 7 |
| redis | 44 | 3 | 3 | 3 | 3 | 438 → 468 |
| flask | 7 | 2 | 2 | 2 | 2 | 48 → 49 |
| httpx | 1 | 1 | 0 | 0 | 0 | 10 → 11 |
| curl | 238 | 2 | 1 | 1 | 1 | 3187 → 3191 |
| yudus-chat | 76 | 8 | 8 | 6 | 6 | 1059 → 1119 |
| yllama.cpp | 95 | 8 | 8 | 4 | 4 | 1322 → 1362 |
| **First validation set** | | | | | | |
| prefect | 230 | 7 | 7 | 2 | 2 | 2008 → 2292 |
| chroma | 18 | 5 | 0 | 0 | 0 | 102 → 107 |
| text-generation-inference | 10 | 3 | 0 | 0 | 0 | 62 → 60 |
| freqtrade | 99 | 7 | 7 | 1 | 1 | 854 → 769 |
| argilla | 114 | 6 | 6 | 2 | 2 | 559 → 529 |
| langflow | 457 | 6 | 6 | 0 | 0 | 3585 → 3540 |
| **Final holdouts** | | | | | | |
| open-webui | 819 | 7 | 7 | 0 | 0 | 4977 → 5122 |
| langserve | 36 | 3 | 0 | 0 | 0 | 105 → 103 |
| giskard | 5 | 2 | 0 | 0 | 0 | 26 → 18 |
| ludwig | 57 | 3 | 1 | 1 | 1 | 200 → 232 |
| polar | 611 | 7 | 7 | 0 | 0 | 3194 → 3277 |

Existing 23 projects rose from 42 to 45 of 77 visible, and from 43 to 46 including alternatives. Only Dispatch changed. The 11 new projects stayed at 6 of 56 visible. Of the 56 targets, 41 were present in their catalogs. No fresh catalog activated the final signal. No independent improvement is demonstrated. Tests also exercise renamed resources, compound names, paragraph repetition, router separation and heading boundaries.

Pinned checkout manifests are scripts/relevance-projects.json and scripts/relevance-holdout.json alongside the earlier sets. Ran scripts/static-benchmark.ts on all 32 public projects using saved guide inputs. Compared the preserved previous ranker to the new code for those projects and both local catalogs. Confirmed live Dispatch output. Lint, build, 145 unit tests and 36 Edge tests passed.

## Resource-first workflow ranking

The existing 34 projects went from 51 to 64 visible actions out of 133, or 52 to 65 including alternatives. Nine improved by count. Four previously visible actions were displaced across fastapi-realworld-example-app (two), Argilla and SQLModel. Both local projects retained identical target ranks. The catalog contained 115 targets. Ranking cannot recover the other 18.

The five additional GitHub projects in scripts/resource-projects.json had all 28 targets in the catalog. The first pass slipped from 3 to 2 by promoting a documentation app in Crawl4AI. After accounting for action-oriented route families and supporting scopes the result returned to 3. Treat these as development cases. The four additional projects in scripts/resource-holdout.json were held out until the final check. They improved from 6 to 9 visible out of 18, with 17 discovered. These small HTTP samples do not establish broad transfer. No model calls or repository-specific ranking rules.

Compared the previous static ranker on prior guides with mounted route extraction and resource scoring on new guides. Replayed scripts/static-benchmark.ts against both sets for 41 pinned public repositories. Catalog sizes and discovered counts matched. Used scripts/workflow-quality.ts for local targets, including an export of yudus-chat at 9a0fe6c to preserve line anchors and yllama.cpp at 5a76ebf81. A hit counts a labeled file or file and line among eight primary recommendations. This measures target coverage, not precision over unlabeled recommendations.

Warm ranking times below include resource profiling in the new version. Median of 15 alternating batches of 15 invocations after four warmup batches, excluding indexing, README extraction and I/O. Separately, the added in-memory router pass took 12 ms on Mem0, 35 ms on yudus-chat, 56 ms on Dispatch, 85 ms on Prefect and 382 ms on Open WebUI (seven trials after one warmup). These are component timings, not full scan latency.

| Project | Found / targets | Visible before → after | Ranking µs before → after |
| --- | ---: | ---: | ---: |
| open-webui | 7/7 | 0 → 2 | 5352 → 8550 |
| langserve | 0/3 | 0 → 0 | 105 → 360 |
| giskard | 0/2 | 0 → 0 | 29 → 21 |
| ludwig | 1/3 | 1 → 1 | 276 → 649 |
| polar | 7/7 | 0 → 1 | 3455 → 5448 |
| prefect | 7/7 | 2 → 5 | 1393 → 2441 |
| chroma | 0/5 | 0 → 0 | 70 → 74 |
| text-generation-inference | 0/3 | 0 → 0 | 40 → 36 |
| freqtrade | 7/7 | 1 → 2 | 603 → 1321 |
| argilla | 6/6 | 2 → 3 | 536 → 1089 |
| langflow | 6/6 | 0 → 1 | 4326 → 6067 |
| fastapi-users | 6/6 | 3 → 3 | 155 → 572 |
| dispatch | 7/7 | 3 → 4 | 3046 → 5129 |
| sqlmodel | 5/5 | 1 → 1 | 782 → 1496 |
| pip | 1/2 | 1 → 1 | 416 → 489 |
| libuv | 2/2 | 0 → 0 | 291 → 327 |
| jq | 1/1 | 1 → 1 | 9 → 11 |
| zstd | 3/3 | 1 → 1 | 664 → 632 |
| ninja | 1/1 | 1 → 1 | 164 → 175 |
| yt-dlp | 2/2 | 2 → 2 | 65 → 92 |
| cli | 1/1 | 1 → 1 | 26 → 30 |
| prettier | 2/2 | 2 → 2 | 16 → 21 |
| express | 1/1 | 1 → 1 | 21 → 27 |
| full-stack-fastapi-template | 6/6 | 3 → 5 | 143 → 550 |
| valkey | 3/3 | 2 → 2 | 292 → 298 |
| eslint | 2/2 | 2 → 2 | 94 → 105 |
| fastapi-realworld-example-app | 8/8 | 4 → 5 | 156 → 362 |
| fastapi-cli | 1/1 | 1 → 1 | 6 → 7 |
| redis | 3/3 | 3 → 3 | 362 → 415 |
| flask | 2/2 | 2 → 2 | 32 → 126 |
| httpx | 0/1 | 0 → 0 | 7 → 10 |
| curl | 1/2 | 1 → 1 | 2214 → 2979 |
| yudus-chat | 8/8 | 6 → 6 | 804 → 1584 |
| yllama.cpp | 8/8 | 4 → 4 | 863 → 961 |
| docling-serve (development) | 6/6 | 2 → 2 | 262 → 749 |
| khoj (development) | 5/5 | 0 → 0 | 1188 → 2424 |
| crawl4ai (development) | 6/6 | 1 → 1 | 1660 → 2342 |
| fastapi_best_architecture (development) | 6/6 | 0 → 0 | 957 → 1685 |
| onyx (development) | 5/5 | 0 → 0 | 7375 → 10507 |
| mem0 (holdout) | 6/6 | 0 → 2 | 609 → 1270 |
| hayhooks (holdout) | 5/5 | 4 → 4 | 96 → 357 |
| gpt-researcher (holdout) | 5/6 | 1 → 2 | 328 → 863 |
| unstructured-api (holdout) | 1/1 | 1 → 1 | 27 → 204 |

Validation passed lint, build, 152 unit tests and 37 browser tests. The workflow navigation test now targets the selectable step because a collapsed recommendation can also show the same URL.

## HTTP request evidence and nested resources

All 28 targets in the five low-scoring projects were already discovered. The old scorer rewarded long paths through code, repeated client matches and wide resource families. A CLI, probes and support handlers could win over documented operations. Exact README routes now help Docling Serve and Crawl4AI. Sibling router roots split roles and users out of a shared namespace. For README-mentioned families with several client links and operations, the first representative can earn extra weight for root or POST actions. This surfaces the primary chat handler in Khoj and session creation in Onyx. No benchmark names, action labels or model calls enter scoring.

Before and after use the same indexed guides, README inputs and labels. The previous ranker and profiler were copied before edits. Compared primary top-eight actions by pinned file or file and line, with alternatives counted separately. Verified 48 clean public revisions with scripts/static-benchmark.ts plus the previous two local snapshots. yudus-chat and yllama.cpp target ranks stayed identical.

Existing 43 projects gained 10 actions and lost two (Docling Serve async file conversion and Dispatch project creation, displaced by a data source). Primary coverage rose from 76 to 84 of 179, or 77 to 85 with alternatives. The five development projects rose from 3 to 12 of 28. The other 38 fell from 73 to 72 of 151. Seven independent projects in scripts/usage-projects.json rose from 6 to 9 of 31, with 16 discoverable. Initial five scored 2 to 3 of 24. Added two speech APIs after seeing missing library and Django targets, with rules unchanged, scoring 4 to 6 of 7. The small sample and shared HTTP conventions limit generalization.

Times are warm profiling plus ranking in microseconds, medians of 15 alternating batches of 15 after four warmups. Excludes indexing, router extraction, README loading and model inference. Some trials overlapped separate indexing or tests, so treat small timing differences as noise. Existing suite median per project went from 536 to 575 µs. Lint, 155 unit tests, build and 37 Edge regressions passed.

| Project | Discovered / labeled | Visible before → after | µs before → after |
| --- | ---: | ---: | ---: |
| open-webui | 7/7 | 2 → 2 | 12438 → 13267 |
| langserve | 0/3 | 0 → 0 | 604 → 620 |
| giskard | 0/2 | 0 → 0 | 26 → 32 |
| ludwig | 1/3 | 1 → 1 | 938 → 1007 |
| polar | 7/7 | 1 → 1 | 8138 → 8744 |
| prefect | 7/7 | 5 → 5 | 3541 → 3489 |
| chroma | 0/5 | 0 → 0 | 88 → 99 |
| text-generation-inference | 0/3 | 0 → 0 | 42 → 54 |
| freqtrade | 7/7 | 2 → 2 | 1507 → 1592 |
| argilla | 6/6 | 3 → 3 | 1551 → 1733 |
| langflow | 6/6 | 1 → 1 | 7175 → 7997 |
| fastapi-users | 6/6 | 3 → 3 | 563 → 632 |
| dispatch | 7/7 | 4 → 3 | 5465 → 5413 |
| sqlmodel | 5/5 | 1 → 1 | 1428 → 1591 |
| pip | 1/2 | 1 → 1 | 492 → 392 |
| libuv | 2/2 | 0 → 0 | 334 → 337 |
| jq | 1/1 | 1 → 1 | 9 → 12 |
| zstd | 3/3 | 1 → 1 | 494 → 547 |
| ninja | 1/1 | 1 → 1 | 149 → 157 |
| yt-dlp | 2/2 | 2 → 2 | 108 → 156 |
| cli | 1/1 | 1 → 1 | 34 → 45 |
| prettier | 2/2 | 2 → 2 | 15 → 19 |
| express | 1/1 | 1 → 1 | 16 → 25 |
| full-stack-fastapi-template | 6/6 | 5 → 5 | 536 → 575 |
| valkey | 3/3 | 2 → 2 | 407 → 459 |
| eslint | 2/2 | 2 → 2 | 93 → 110 |
| fastapi-realworld-example-app | 8/8 | 5 → 5 | 285 → 297 |
| fastapi-cli | 1/1 | 1 → 1 | 7 → 11 |
| redis | 3/3 | 3 → 3 | 449 → 499 |
| flask | 2/2 | 2 → 2 | 135 → 147 |
| httpx | 0/1 | 0 → 0 | 10 → 15 |
| curl | 1/2 | 1 → 1 | 3148 → 3340 |
| yudus-chat | 8/8 | 6 → 6 | 1756 → 1790 |
| yllama.cpp | 8/8 | 4 → 4 | 1428 → 1356 |
| docling-serve | 6/6 | 2 → 4 | 792 → 887 |
| khoj | 5/5 | 0 → 1 | 1843 → 1923 |
| crawl4ai | 6/6 | 1 → 4 | 1449 → 1589 |
| fastapi_best_architecture | 6/6 | 0 → 2 | 1002 → 1086 |
| onyx | 5/5 | 0 → 1 | 11752 → 11758 |
| mem0 | 6/6 | 2 → 2 | 1227 → 1281 |
| hayhooks | 5/5 | 4 → 4 | 363 → 386 |
| gpt-researcher | 5/6 | 2 → 2 | 702 → 830 |
| unstructured-api | 1/1 | 1 → 1 | 346 → 410 |
| fastapi (new) | 0/5 | 0 → 0 | 3940 → 4319 |
| healthchecks (new) | 0/6 | 0 → 0 | 6 → 19 |
| llama-cpp-python (new) | 4/4 | 2 → 2 | 310 → 356 |
| marvin (new) | 0/4 | 0 → 0 | 157 → 167 |
| litellm (new) | 5/5 | 0 → 1 | 28807 → 29511 |
| Kokoro-FastAPI (new) | 6/6 | 3 → 5 | 644 → 720 |
| openedai-speech (new) | 1/1 | 1 → 1 | 398 → 393 |

## Framework and library entry discovery

The prior guide mostly offered executable targets, CLI manifests and HTTP decorators. Python URL tables, method registrations, subcommands and re-exported APIs were often present as definitions but absent as workflow roots. Added syntax-based registration and import evidence using the existing graph and source snapshot. Fixed an initial ranking regression where decorators such as run received launcher credit and a single class dominated multiple slots. No benchmark coordinates or project-name branches are used in production.

Across 50 existing projects, 176 → 202 of 210 labeled actions were discovered. No target left the catalog. Visible hits rose 93 → 98, with six gains and one loss. Hayhooks exchanged status_all for status. Both local target counts held steady. The catalog expanded 6,973 → 12,109 workflows. Discovery measures recall on selected actions. It cannot certify that every inferred public method is useful or intentional.

Pinned additional targets from source definitions before measuring (scripts/framework-projects.json). The first five projects scored 0 → 24 of 24 discovered, 0 → 8 visible under final scoring. Their discovery results were independent, but ranking adjustments followed the initial measurement (nine visible). Two further projects pinned after freezing those adjustments scored 1 → 7 of 11 discovered and 1 → 3 visible. Uvicorn's four missing methods depend on a second re-export hop. These are Python cases. Remaining misses in the original set include framework-internal helpers, delegated actions, non-exported methods and native entry detection.

Used the previous guide builder and the new builder on the same per-project index, with the semantic graph warmed. Replayed ranking after the final scoring changes on both catalogs. Checked 55 public revisions and labels with scripts/static-benchmark.ts plus local yudus-chat (archived 9a0fe6c) and yllama.cpp via scripts/workflow-quality.ts. A target is an entry file or exact file and line, counted once. Visible means a primary top-eight recommendation. No model calls.

Ranking times below are median microseconds from nine warm invocations following two warmups, excluding profiling and indexing. Across the 50 original projects median ranking rose 400 → 671 µs. LiteLLM rose 18.2 → 35.6 ms. Single guide builds during development, alternating version order by project name length, had medians of 183.5 → 184.5 ms. These noisy build samples overlapped other work and predate the final ranking replay. They are not end-to-end scan measurements.

| Project | Labels | Catalog size | Discovered | Visible | Ranking µs |
| --- | ---: | ---: | ---: | ---: | ---: |
| open-webui | 7 | 819 → 823 | 7 → 7 | 2 → 2 | 8481 → 8319 |
| langserve | 3 | 36 → 66 | 0 → 3 | 0 → 1 | 446 → 699 |
| giskard | 2 | 5 → 49 | 0 → 2 | 0 → 0 | 79 → 938 |
| ludwig | 3 | 57 → 73 | 1 → 1 | 1 → 1 | 778 → 644 |
| polar | 7 | 611 → 1506 | 7 → 7 | 1 → 1 | 8241 → 16166 |
| prefect | 7 | 230 → 558 | 7 → 7 | 5 → 5 | 1468 → 4233 |
| chroma | 5 | 18 → 171 | 0 → 5 | 0 → 0 | 145 → 1261 |
| text-generation-inference | 3 | 10 → 33 | 0 → 3 | 0 → 0 | 67 → 181 |
| freqtrade | 7 | 99 → 182 | 7 → 7 | 2 → 2 | 909 → 2082 |
| argilla | 6 | 114 → 114 | 6 → 6 | 3 → 3 | 768 → 617 |
| langflow | 6 | 457 → 1222 | 6 → 6 | 1 → 1 | 4399 → 12265 |
| fastapi-users | 6 | 26 → 59 | 6 → 6 | 3 → 3 | 282 → 676 |
| dispatch | 7 | 296 → 396 | 7 → 7 | 3 → 3 | 3407 → 3668 |
| sqlmodel | 5 | 133 → 165 | 5 → 5 | 1 → 1 | 1510 → 1717 |
| pip | 2 | 64 → 74 | 1 → 1 | 1 → 1 | 851 → 982 |
| libuv | 2 | 36 → 36 | 2 → 2 | 0 → 0 | 686 → 402 |
| jq | 1 | 1 → 1 | 1 → 1 | 1 → 1 | 24 → 28 |
| zstd | 3 | 34 → 34 | 3 → 3 | 1 → 1 | 675 → 639 |
| ninja | 1 | 18 → 18 | 1 → 1 | 1 → 1 | 257 → 267 |
| yt-dlp | 2 | 16 → 88 | 2 → 2 | 2 → 2 | 137 → 1578 |
| cli | 1 | 8 → 14 | 1 → 1 | 1 → 1 | 69 → 139 |
| prettier | 2 | 3 → 3 | 2 → 2 | 2 → 2 | 20 → 21 |
| express | 1 | 2 → 2 | 1 → 1 | 1 → 1 | 17 → 18 |
| full-stack-fastapi-template | 6 | 24 → 24 | 6 → 6 | 5 → 5 | 265 → 326 |
| valkey | 3 | 46 → 46 | 3 → 3 | 2 → 2 | 665 → 563 |
| eslint | 2 | 16 → 16 | 2 → 2 | 2 → 2 | 63 → 133 |
| fastapi-realworld-example-app | 8 | 19 → 19 | 8 → 8 | 5 → 5 | 140 → 285 |
| fastapi-cli | 1 | 1 → 3 | 1 → 1 | 1 → 1 | 10 → 31 |
| redis | 3 | 44 → 44 | 3 → 3 | 3 → 3 | 514 → 536 |
| flask | 2 | 7 → 81 | 2 → 2 | 2 → 2 | 49 → 540 |
| httpx | 1 | 1 → 2 | 0 → 1 | 0 → 1 | 11 → 26 |
| curl | 2 | 238 → 238 | 1 → 1 | 1 → 1 | 3204 → 2245 |
| yudus-chat | 8 | 76 → 76 | 8 → 8 | 6 → 6 | 1209 → 904 |
| yllama.cpp | 8 | 95 → 154 | 8 → 8 | 4 → 4 | 1573 → 2053 |
| docling-serve | 6 | 31 → 34 | 6 → 6 | 4 → 4 | 423 → 330 |
| khoj | 5 | 116 → 156 | 5 → 5 | 1 → 1 | 1983 → 1256 |
| crawl4ai | 6 | 211 → 461 | 6 → 6 | 4 → 5 | 1357 → 5105 |
| fastapi_best_architecture | 6 | 123 → 125 | 6 → 6 | 2 → 2 | 1040 → 1138 |
| onyx | 5 | 917 → 941 | 5 → 5 | 1 → 1 | 6535 → 7184 |
| mem0 | 6 | 84 → 201 | 6 → 6 | 2 → 2 | 361 → 1268 |
| hayhooks | 5 | 16 → 28 | 5 → 5 | 4 → 4 | 72 → 350 |
| gpt-researcher | 6 | 45 → 75 | 5 → 5 | 2 → 3 | 245 → 387 |
| unstructured-api | 1 | 5 → 5 | 1 → 1 | 1 → 1 | 22 → 23 |
| fastapi | 5 | 471 → 532 | 0 → 3 | 0 → 0 | 3100 → 3045 |
| healthchecks | 6 | 1 → 134 | 0 → 5 | 0 → 1 | 7 → 874 |
| llama-cpp-python | 4 | 26 → 36 | 4 → 4 | 2 → 2 | 282 → 316 |
| marvin | 4 | 28 → 129 | 0 → 4 | 0 → 0 | 146 → 754 |
| litellm | 5 | 1167 → 2761 | 5 → 5 | 1 → 1 | 18171 → 35647 |
| Kokoro-FastAPI | 6 | 62 → 91 | 6 → 6 | 5 → 5 | 377 → 666 |
| openedai-speech | 1 | 10 → 10 | 1 → 1 | 1 → 1 | 116 → 98 |
| starlette (fresh) | 4 | 0 → 13 | 0 → 4 | 0 → 2 | 2 → 142 |
| click (fresh) | 4 | 20 → 194 | 0 → 4 | 0 → 0 | 99 → 1838 |
| djangoproject.com (fresh) | 7 | 1 → 56 | 0 → 7 | 0 → 2 | 4 → 264 |
| itsdangerous (fresh) | 4 | 0 → 31 | 0 → 4 | 0 → 1 | 2 → 192 |
| requests (fresh) | 5 | 2 → 51 | 0 → 5 | 0 → 3 | 12 → 583 |
| jinja (final holdout) | 5 | 0 → 78 | 0 → 5 | 0 → 1 | 3 → 836 |
| uvicorn (final holdout) | 6 | 3 → 14 | 1 → 2 | 1 → 2 | 11 → 150 |

Lint, build, 160 unit tests and 37 browser tests passed. One initial browser run timed out opening the demo during parallel benchmark activity. The full rerun passed without browser test changes.

## Application purpose in workflow ranking

The previous title tokenization retained only the generic prefix of public API titles. Usage examples carried little evidence for the callable itself. Early experiments with unrestricted topic matches and call connectivity promoted secondary methods in mixed applications. The final rules distinguish real application surfaces from example trees, use simple README receiver bindings and compare named actions with repeated overview language. No repository identifiers, labels, hardcoded domain workflows or model requests enter the ranker.

Replayed the previous ranker and updated ranker on identical indexed catalogs and existing targets. Measured top-three and top-eight primary hits per target using exact paths or file and line, with local workflow-quality labels for yudus-chat and yllama.cpp. Verified the 61 public revisions and results using scripts/static-benchmark.ts. Scripts/purpose-projects.json pins the six additional repositories and 26 targets selected before scoring. On the 57 prior projects top-eight hits improved from 109 to 122 of 245 across 11 projects. Top-three hits improved from 62 to 72. SQLModel lost one top-three placement. No target left the top eight. Discovery was unchanged at 233 of 245.

The first independent run scored 10 versus 9 of 26, including two gains on Supervision and loss of HTTPcore stream. A unit test caught code blocks also counting as prose. After separating them the same six scored 11 versus 9, with stream restored. Treat the latter as a rerun. The gains came from one project. Only 16 of 26 targets were discovered. MarkupSafe and Pydantic had none. HTTPcore had two of four. This leaves limited evidence about transfer to new services.

Timing is median warm microseconds over nine runs after two warmups. The new measurement includes README purpose extraction plus ranking, the old measurement ranking alone. Excludes disk I/O and unchanged catalog construction. Median across existing projects rose from 445 to 748 µs. Lint, 164 unit tests, build and 37 browser tests passed in the final run. An earlier concurrent browser run had three failures during edits.

| Project | Found / targets | Top three | Top eight | Time µs |
| --- | ---: | ---: | ---: | ---: |
| open-webui | 7/7 | 1 → 1 | 2 → 2 | 8538 → 8099 |
| langserve | 3/3 | 0 → 1 | 1 → 1 | 808 → 1815 |
| giskard | 2/2 | 0 → 0 | 0 → 0 | 581 → 957 |
| ludwig | 1/3 | 1 → 1 | 1 → 1 | 1088 → 1260 |
| polar | 7/7 | 1 → 1 | 1 → 1 | 12576 → 14139 |
| prefect | 7/7 | 3 → 3 | 5 → 5 | 4622 → 5137 |
| chroma | 5/5 | 0 → 2 | 0 → 2 | 985 → 2542 |
| text-generation-inference | 3/3 | 0 → 0 | 0 → 0 | 150 → 728 |
| freqtrade | 7/7 | 2 → 2 | 2 → 3 | 2798 → 2159 |
| argilla | 6/6 | 2 → 2 | 3 → 3 | 702 → 2522 |
| langflow | 6/6 | 1 → 1 | 1 → 1 | 10201 → 14326 |
| fastapi-users | 6/6 | 1 → 1 | 3 → 3 | 385 → 748 |
| dispatch | 7/7 | 2 → 2 | 3 → 3 | 2637 → 5951 |
| sqlmodel | 5/5 | 1 → 0 | 1 → 1 | 704 → 1282 |
| pip | 1/2 | 1 → 1 | 1 → 1 | 436 → 433 |
| libuv | 2/2 | 0 → 0 | 0 → 0 | 217 → 460 |
| jq | 1/1 | 1 → 1 | 1 → 1 | 13 → 162 |
| zstd | 3/3 | 1 → 1 | 1 → 1 | 402 → 579 |
| ninja | 1/1 | 1 → 1 | 1 → 1 | 190 → 217 |
| yt-dlp | 2/2 | 2 → 2 | 2 → 2 | 709 → 1775 |
| cli | 1/1 | 1 → 1 | 1 → 1 | 131 → 214 |
| prettier | 2/2 | 2 → 2 | 2 → 2 | 11 → 100 |
| express | 1/1 | 1 → 1 | 1 → 1 | 8 → 160 |
| full-stack-fastapi-template | 6/6 | 2 → 2 | 5 → 5 | 294 → 375 |
| valkey | 3/3 | 1 → 1 | 2 → 2 | 616 → 614 |
| eslint | 2/2 | 1 → 1 | 2 → 2 | 77 → 404 |
| fastapi-realworld-example-app | 8/8 | 3 → 3 | 5 → 5 | 277 → 369 |
| fastapi-cli | 1/1 | 1 → 1 | 1 → 1 | 14 → 209 |
| redis | 3/3 | 1 → 1 | 3 → 3 | 275 → 738 |
| flask | 2/2 | 2 → 2 | 2 → 2 | 445 → 800 |
| httpx | 1/1 | 1 → 1 | 1 → 1 | 25 → 409 |
| curl | 1/2 | 1 → 1 | 1 → 1 | 2106 → 2274 |
| yudus-chat | 8/8 | 3 → 3 | 6 → 6 | 862 → 1283 |
| yllama.cpp | 8/8 | 3 → 3 | 4 → 4 | 1303 → 1535 |
| docling-serve | 6/6 | 1 → 1 | 4 → 4 | 308 → 668 |
| khoj | 5/5 | 1 → 2 | 1 → 2 | 2114 → 1845 |
| crawl4ai | 6/6 | 2 → 2 | 5 → 5 | 2929 → 3630 |
| fastapi_best_architecture | 6/6 | 1 → 1 | 2 → 2 | 622 → 1007 |
| onyx | 5/5 | 1 → 2 | 1 → 2 | 6347 → 8503 |
| mem0 | 6/6 | 1 → 2 | 2 → 3 | 1095 → 2862 |
| hayhooks | 5/5 | 0 → 0 | 4 → 4 | 189 → 423 |
| gpt-researcher | 5/6 | 2 → 2 | 3 → 3 | 352 → 726 |
| unstructured-api | 1/1 | 1 → 1 | 1 → 1 | 45 → 174 |
| fastapi | 3/5 | 0 → 1 | 0 → 1 | 2787 → 4314 |
| healthchecks | 5/6 | 0 → 0 | 1 → 2 | 765 → 1426 |
| llama-cpp-python | 4/4 | 1 → 1 | 2 → 2 | 181 → 610 |
| marvin | 4/4 | 0 → 2 | 0 → 2 | 726 → 1095 |
| litellm | 5/5 | 0 → 0 | 1 → 1 | 33635 → 42796 |
| Kokoro-FastAPI | 6/6 | 2 → 2 | 5 → 5 | 541 → 1242 |
| openedai-speech | 1/1 | 1 → 1 | 1 → 1 | 54 → 501 |
| starlette | 4/4 | 0 → 1 | 2 → 2 | 81 → 309 |
| click | 4/4 | 0 → 0 | 0 → 0 | 1274 → 1786 |
| djangoproject.com | 7/7 | 0 → 0 | 2 → 2 | 210 → 296 |
| itsdangerous | 4/4 | 1 → 1 | 1 → 2 | 336 → 327 |
| requests | 5/5 | 1 → 2 | 3 → 4 | 318 → 562 |
| jinja | 5/5 | 1 → 1 | 1 → 2 | 410 → 716 |
| uvicorn | 2/6 | 1 → 1 | 2 → 2 | 61 → 317 |
| markupsafe (fresh) | 0/3 | 0 → 0 | 0 → 0 | 5 → 95 |
| pydantic (fresh) | 0/5 | 0 → 0 | 0 → 0 | 30 → 157 |
| httpcore (fresh) | 2/4 | 1 → 1 | 2 → 2 | 432 → 867 |
| supervision (fresh) | 5/5 | 0 → 1 | 0 → 2 | 5456 → 5528 |
| whisper-asr-webservice (fresh) | 4/4 | 1 → 1 | 4 → 4 | 146 → 488 |
| speaches (fresh) | 5/5 | 1 → 1 | 3 → 3 | 363 → 508 |

## Static versus model-assisted purpose ranking

Ran Qwen4-35B-A3B via the OpenAI-compatible API at http://127.0.0.1:8001/v1 with temperature zero and structured JSON. Used frozen catalogs and identical target definitions. Verified the 69 GitHub checkout revisions and retained the pinned local yudus-chat and yllama.cpp snapshots. The eight fresh repositories and 34 target locations in scripts/purpose-ai-projects.json were pinned before scoring. Production code does not import project names, goals or benchmark manifests.

Each project starts with the existing static ranking. The model receives all static suggestions first and additional evidence-weighted candidates within the prompt budget. Targets are scored by exact entry file or file and line using the same local workflow-quality anchors. The same index can have multiple registered actions. Each target counts once. Only primary picks count. Excludes supporting actions and collapsed alternatives. Scores measure recall of labeled actions, not correctness of generated summaries, precision on unlabeled actions or runtime execution.

| Set | Labeled | In catalog | Offered | First static → AI | Top three | Top eight |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Existing 63 | 271 | 249 | 222 | 36 → 47 | 76 → 93 | 133 → 138 |
| Fresh 8 | 34 | 20 | 20 | 3 → 4 | 7 → 12 | 12 → 17 |
| All 71 | 305 | 269 | 242 | 39 → 51 | 83 → 105 | 145 → 155 |

The model surfaced 44 new targets and displaced 34. Twenty-two projects improved by top-eight count, 14 regressed and 35 tied. Typer, Databases and Sentence Transformers gained five fresh hits combined. MkDocs, Datasette and FastMCP lacked labeled entries in their catalogs. Both local projects lost a hit despite reasonable summaries. On yudus-chat the model put message sending first. On yllama.cpp it emphasized model loading, initialization and sampling while missing deployment tooling. Langflow offered one of six discovered targets, illustrating shortlist loss. Keep static as the initial view.

70 nonempty catalogs received one accepted uncached plan each. MarkupSafe had no candidates. Unstructured API required one retry during validation. Its five workflows split into four primary actions and one supporting health check. The original five-primary minimum rejected that answer. Validation now accepts smaller plans only when all offered entries are accounted for. The retry was scored with that fix. Accepted latency includes curation and local inference but excludes indexing, rejected attempts and browser rendering. Median 6.64 s, p95 12.18 s, maximum 16.18 s. Wall times include some overlap with other verification activity.

Replayed results with `node --import tsx scripts/purpose-benchmark.ts .benchmarks/public .benchmarks/purp1- .benchmarks/qplan-`. Snapshots are local ignored inputs. Append --live to regenerate responses against the configured model. A separate Edge test through the running UI verified model discovery, consent, a real purpose response, switching, cache reuse and opening an indexed workflow. Final regression checks passed lint, 165 unit tests, build and 37 browser tests.

| Project | Offered / found / labeled | Reviewed | Top three static → AI | Top eight static → AI | AI seconds |
| --- | ---: | ---: | ---: | ---: | ---: |
| jq | 1/1/1 | 1 | 1 → 1 | 1 → 1 | 2.51 |
| zstd | 3/3/3 | 34 | 1 → 3 | 1 → 3 | 4.36 |
| ninja | 1/1/1 | 18 | 1 → 1 | 1 → 1 | 16.18 |
| yt-dlp | 2/2/2 | 88 | 2 → 1 | 2 → 1 | 6.11 |
| cli | 1/1/1 | 14 | 1 → 0 | 1 → 1 | 7.25 |
| prettier | 2/2/2 | 3 | 2 → 2 | 2 → 2 | 3.46 |
| express | 1/1/1 | 2 | 1 → 1 | 1 → 1 | 3.34 |
| full-stack-fastapi-template | 6/6/6 | 24 | 2 → 2 | 5 → 5 | 4.58 |
| valkey | 3/3/3 | 46 | 1 → 3 | 2 → 3 | 8.34 |
| eslint | 2/2/2 | 16 | 1 → 2 | 2 → 2 | 7.39 |
| fastapi-realworld-example-app | 8/8/8 | 19 | 3 → 3 | 5 → 5 | 5.22 |
| fastapi-cli | 1/1/1 | 3 | 1 → 1 | 1 → 1 | 4.04 |
| redis | 3/3/3 | 44 | 1 → 3 | 3 → 3 | 15.55 |
| flask | 2/2/2 | 81 | 2 → 0 | 2 → 0 | 5.06 |
| httpx | 1/1/1 | 2 | 1 → 1 | 1 → 1 | 4.70 |
| curl | 1/1/2 | 128 | 1 → 1 | 1 → 1 | 6.23 |
| fastapi-users | 6/6/6 | 59 | 1 → 2 | 3 → 3 | 5.47 |
| dispatch | 6/7/7 | 114 | 2 → 1 | 3 → 3 | 6.12 |
| sqlmodel | 3/5/5 | 128 | 0 → 0 | 1 → 0 | 6.65 |
| pip | 1/1/2 | 74 | 1 → 1 | 1 → 1 | 11.25 |
| libuv | 2/2/2 | 36 | 0 → 1 | 0 → 1 | 8.46 |
| prefect | 5/7/7 | 109 | 3 → 3 | 5 → 5 | 5.95 |
| chroma | 4/5/5 | 128 | 2 → 0 | 2 → 1 | 7.56 |
| text-generation-inference | 3/3/3 | 33 | 0 → 2 | 0 → 2 | 4.88 |
| freqtrade | 6/7/7 | 120 | 2 → 1 | 3 → 4 | 8.31 |
| argilla | 5/6/6 | 103 | 2 → 1 | 3 → 3 | 8.07 |
| langflow | 1/6/6 | 109 | 1 → 1 | 1 → 1 | 9.19 |
| open-webui | 4/7/7 | 112 | 1 → 3 | 2 → 4 | 8.90 |
| langserve | 3/3/3 | 66 | 1 → 2 | 1 → 3 | 4.84 |
| giskard | 2/2/2 | 49 | 0 → 0 | 0 → 1 | 8.80 |
| ludwig | 1/1/3 | 73 | 1 → 1 | 1 → 1 | 5.73 |
| polar | 1/7/7 | 107 | 1 → 0 | 1 → 1 | 10.11 |
| docling-serve | 6/6/6 | 34 | 1 → 3 | 4 → 6 | 4.64 |
| khoj | 3/5/5 | 121 | 2 → 2 | 2 → 2 | 6.72 |
| crawl4ai | 6/6/6 | 128 | 2 → 0 | 5 → 0 | 7.42 |
| fastapi_best_architecture | 6/6/6 | 125 | 1 → 3 | 2 → 3 | 6.00 |
| onyx | 3/5/5 | 103 | 2 → 2 | 2 → 2 | 10.47 |
| mem0 | 6/6/6 | 128 | 2 → 0 | 3 → 1 | 12.18 |
| hayhooks | 5/5/5 | 28 | 0 → 0 | 4 → 1 | 9.45 |
| gpt-researcher | 5/5/6 | 75 | 2 → 0 | 3 → 0 | 6.63 |
| unstructured-api | 1/1/1 | 5 | 1 → 1 | 1 → 1 | 5.63 |
| fastapi | 3/3/5 | 126 | 1 → 1 | 1 → 3 | 8.52 |
| healthchecks | 5/5/6 | 128 | 0 → 1 | 2 → 1 | 12.14 |
| llama-cpp-python | 4/4/4 | 36 | 1 → 3 | 2 → 3 | 8.32 |
| marvin | 4/4/4 | 128 | 2 → 2 | 2 → 2 | 8.22 |
| litellm | 4/5/5 | 102 | 0 → 2 | 1 → 3 | 7.96 |
| Kokoro-FastAPI | 6/6/6 | 91 | 2 → 1 | 5 → 2 | 5.83 |
| openedai-speech | 1/1/1 | 10 | 1 → 1 | 1 → 1 | 8.06 |
| starlette | 4/4/4 | 13 | 1 → 1 | 2 → 3 | 5.50 |
| click | 4/4/4 | 128 | 0 → 1 | 0 → 3 | 8.00 |
| djangoproject.com | 7/7/7 | 56 | 0 → 1 | 2 → 1 | 9.53 |
| itsdangerous | 4/4/4 | 31 | 1 → 3 | 2 → 4 | 5.52 |
| requests | 5/5/5 | 51 | 2 → 2 | 4 → 3 | 4.60 |
| jinja | 5/5/5 | 78 | 1 → 3 | 2 → 4 | 5.03 |
| uvicorn | 2/2/6 | 14 | 1 → 2 | 2 → 2 | 4.03 |
| markupsafe | 0/0/3 | 0 | 0 → 0 | 0 → 0 | — |
| pydantic | 0/0/5 | 4 | 0 → 0 | 0 → 0 | 4.58 |
| httpcore | 2/2/4 | 45 | 1 → 2 | 2 → 2 | 5.08 |
| supervision | 5/5/5 | 123 | 1 → 3 | 2 → 3 | 7.81 |
| whisper-asr-webservice | 4/4/4 | 11 | 1 → 3 | 4 → 4 | 6.67 |
| speaches | 5/5/5 | 27 | 1 → 3 | 3 → 5 | 4.70 |
| yudus-chat | 8/8/8 | 76 | 3 → 1 | 6 → 5 | 8.18 |
| yllama.cpp | 8/8/8 | 128 | 3 → 2 | 4 → 3 | 8.64 |
| typer (fresh) | 4/4/5 | 128 | 1 → 3 | 3 → 4 | 7.75 |
| databases (fresh) | 5/5/5 | 25 | 3 → 1 | 3 → 4 | 3.75 |
| mkdocs (fresh) | 0/0/4 | 10 | 0 → 0 | 0 → 0 | 4.10 |
| rich (fresh) | 4/4/4 | 123 | 1 → 2 | 2 → 2 | 6.61 |
| datasette (fresh) | 0/0/5 | 57 | 0 → 0 | 0 → 0 | 7.90 |
| LibreTranslate (fresh) | 3/3/3 | 14 | 1 → 3 | 3 → 3 | 3.91 |
| fastmcp (fresh) | 0/0/4 | 128 | 0 → 0 | 0 → 0 | 12.67 |
| sentence-transformers (fresh) | 4/4/4 | 82 | 1 → 3 | 1 → 4 | 6.45 |

## Combining static and AI workflow rankings

Both local catalogs offered all eight labeled targets. In yudus-chat the AI ranked attachment and reply processing highly. CLI startup and regeneration left the primary list, with regeneration classified as supporting. Uploading an attachment was the sole newly covered target. In yllama.cpp the AI focused on one inference path, including multiple initialization and sampling steps. It lost the server, conversion and tokenizer entries while gaining context initialization and sampling. These observations describe output differences. The benchmark cannot identify the model's internal reasoning.

The 71-project comparison reused the same catalogs, static recommendations and Qwen4-35B-A3B responses. Alternating the lists with AI first scored 162 top-eight hits and unweighted reciprocal rank fusion scored 167. Broad document and connectivity bonuses reduced coverage in exploratory runs. The final rule adds a single structural bonus for a relationship to an agreed entry (see ARCHITECTURE.md). No project identifiers, target names or domain-specific vocabulary enter the fusion code.

The ten new GitHub checkouts and 52 action anchors in scripts/combined-projects.json were pinned before scoring. Used the same opt-in payload against http://127.0.0.1:8001/v1. The combined rule was frozen before evaluating the new cohort. Verified all 79 public revisions plus the previous yudus-chat and yllama.cpp snapshots. MarkupSafe and Loguru had empty catalogs and received no model calls. Pillow had no matching target. The metric counts primary cards covering labeled entry locations. Unlabeled actions may still be useful.

| Set | Labeled | Found | Offered to model | Top three S / AI / C | Top eight S / AI / C |
| --- | ---: | ---: | ---: | ---: | ---: |
| Existing 71 | 305 | 269 | 242 | 83 / 105 / 104 | 145 / 155 / 169 |
| Independent 10 | 52 | 39 | 37 | 9 / 18 / 12 | 17 / 30 / 26 |
| Total 81 | 357 | 308 | 279 | 92 / 123 / 116 | 162 / 185 / 195 |

Combined beat AI by count on 13 projects, tied on 59 and lost on nine. It gained 19 and displaced nine AI hits overall. On the independent set it displaced one hit each in Ollama Python, Elasticsearch Python, Gradio and Pipelines, gaining none over AI. Combined recovered startup and regeneration while retaining attachment upload in yudus-chat. It recovered server and conversion while retaining context initialization and sampling in yllama.cpp. The tokenizer still missed the cutoff. Keep all three choices and avoid automatically replacing AI.

Replayed with `node --import tsx scripts/purpose-benchmark.ts .benchmarks/public .benchmarks/purp1- .benchmarks/qplan-`. Private snapshots remain ignored. Combined adds no model calls. Per-catalog time is the median of nine batches of 20 merges after two warmup batches, including action grouping. Median 18 µs across 81 catalogs, p95 270 µs. S means static, C means combined.

| Repository | Found / labeled | Top three S / AI / C | Top eight S / AI / C | Merge µs |
| --- | ---: | ---: | ---: | ---: |
| jq | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 2 |
| zstd | 3/3 | 1 / 3 / 1 | 1 / 3 / 3 | 15 |
| ninja | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 8 |
| yt-dlp | 2/2 | 2 / 1 / 1 | 2 / 1 / 2 | 12 |
| cli | 1/1 | 1 / 0 / 1 | 1 / 1 / 1 | 4 |
| prettier | 2/2 | 2 / 2 / 2 | 2 / 2 / 2 | 2 |
| express | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 2 |
| full-stack-fastapi-template | 6/6 | 2 / 2 / 2 | 5 / 5 / 4 | 16 |
| valkey | 3/3 | 1 / 3 / 2 | 2 / 3 / 3 | 16 |
| eslint | 2/2 | 1 / 2 / 2 | 2 / 2 / 2 | 15 |
| fastapi-realworld-example-app | 8/8 | 3 / 3 / 3 | 5 / 5 / 5 | 26 |
| fastapi-cli | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 4 |
| redis | 3/3 | 1 / 3 / 3 | 3 / 3 / 3 | 16 |
| flask | 2/2 | 2 / 0 / 0 | 2 / 0 / 2 | 23 |
| httpx | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 3 |
| curl | 1/2 | 1 / 1 / 1 | 1 / 1 / 1 | 40 |
| fastapi-users | 6/6 | 1 / 2 / 3 | 3 / 3 / 3 | 26 |
| dispatch | 7/7 | 2 / 1 / 2 | 3 / 3 / 3 | 254 |
| sqlmodel | 5/5 | 0 / 0 / 0 | 1 / 0 / 0 | 54 |
| pip | 1/2 | 1 / 1 / 1 | 1 / 1 / 1 | 18 |
| libuv | 2/2 | 0 / 1 / 1 | 0 / 1 / 1 | 18 |
| prefect | 7/7 | 3 / 3 / 3 | 5 / 5 / 5 | 124 |
| chroma | 5/5 | 2 / 0 / 1 | 2 / 1 / 2 | 32 |
| text-generation-inference | 3/3 | 0 / 2 / 1 | 0 / 2 / 2 | 13 |
| freqtrade | 7/7 | 2 / 1 / 2 | 3 / 4 / 4 | 78 |
| argilla | 6/6 | 2 / 1 / 3 | 3 / 3 / 3 | 83 |
| langflow | 6/6 | 1 / 1 / 1 | 1 / 1 / 1 | 270 |
| open-webui | 7/7 | 1 / 3 / 3 | 2 / 4 / 4 | 491 |
| langserve | 3/3 | 1 / 2 / 1 | 1 / 3 / 3 | 12 |
| giskard | 2/2 | 0 / 0 / 0 | 0 / 1 / 1 | 9 |
| ludwig | 1/3 | 1 / 1 / 1 | 1 / 1 / 1 | 18 |
| polar | 7/7 | 1 / 0 / 0 | 1 / 1 / 1 | 447 |
| docling-serve | 6/6 | 1 / 3 / 3 | 4 / 6 / 6 | 15 |
| khoj | 5/5 | 2 / 2 / 2 | 2 / 2 / 2 | 39 |
| crawl4ai | 6/6 | 2 / 0 / 1 | 5 / 0 / 3 | 64 |
| fastapi_best_architecture | 6/6 | 1 / 3 / 2 | 2 / 3 / 3 | 75 |
| onyx | 5/5 | 2 / 2 / 2 | 2 / 2 / 3 | 401 |
| mem0 | 6/6 | 2 / 0 / 1 | 3 / 1 / 2 | 28 |
| hayhooks | 5/5 | 0 / 0 / 1 | 4 / 1 / 1 | 13 |
| gpt-researcher | 5/6 | 2 / 0 / 1 | 3 / 0 / 2 | 25 |
| unstructured-api | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 5 |
| fastapi | 3/5 | 1 / 1 / 1 | 1 / 3 / 2 | 217 |
| healthchecks | 5/6 | 0 / 1 / 1 | 2 / 1 / 2 | 38 |
| llama-cpp-python | 4/4 | 1 / 3 / 2 | 2 / 3 / 3 | 20 |
| marvin | 4/4 | 2 / 2 / 2 | 2 / 2 / 2 | 26 |
| litellm | 5/5 | 0 / 2 / 1 | 1 / 3 / 2 | 1221 |
| Kokoro-FastAPI | 6/6 | 2 / 1 / 2 | 5 / 2 / 3 | 28 |
| openedai-speech | 1/1 | 1 / 1 / 1 | 1 / 1 / 1 | 4 |
| starlette | 4/4 | 1 / 1 / 1 | 2 / 3 / 3 | 4 |
| click | 4/4 | 0 / 1 / 0 | 0 / 3 / 2 | 28 |
| djangoproject.com | 7/7 | 0 / 1 / 0 | 2 / 1 / 1 | 10 |
| itsdangerous | 4/4 | 1 / 3 / 2 | 2 / 4 / 4 | 6 |
| requests | 5/5 | 2 / 2 / 2 | 4 / 3 / 4 | 18 |
| jinja | 5/5 | 1 / 3 / 2 | 2 / 4 / 4 | 22 |
| uvicorn | 2/6 | 1 / 2 / 2 | 2 / 2 / 2 | 9 |
| markupsafe | 0/3 | 0 / 0 / 0 | 0 / 0 / 0 | 1 |
| pydantic | 0/5 | 0 / 0 / 0 | 0 / 0 / 0 | 5 |
| httpcore | 2/4 | 1 / 2 / 2 | 2 / 2 / 2 | 7 |
| supervision | 5/5 | 1 / 3 / 2 | 2 / 3 / 4 | 85 |
| whisper-asr-webservice | 4/4 | 1 / 3 / 3 | 4 / 4 / 4 | 10 |
| speaches | 5/5 | 1 / 3 / 3 | 3 / 5 / 5 | 22 |
| yudus-chat | 8/8 | 3 / 1 / 2 | 6 / 5 / 7 | 69 |
| yllama.cpp | 8/8 | 3 / 2 / 2 | 4 / 3 / 5 | 48 |
| typer | 4/5 | 1 / 3 / 3 | 3 / 4 / 4 | 46 |
| databases | 5/5 | 3 / 1 / 3 | 3 / 4 / 3 | 10 |
| mkdocs | 0/4 | 0 / 0 / 0 | 0 / 0 / 0 | 4 |
| rich | 4/4 | 1 / 2 / 1 | 2 / 2 / 2 | 13 |
| datasette | 0/5 | 0 / 0 / 0 | 0 / 0 / 0 | 9 |
| LibreTranslate | 3/3 | 1 / 3 / 2 | 3 / 3 / 3 | 12 |
| fastmcp | 0/4 | 0 / 0 / 0 | 0 / 0 / 0 | 34 |
| sentence-transformers | 4/4 | 1 / 3 / 2 | 1 / 4 / 4 | 20 |
| ollama-python (fresh) | 6/6 | 1 / 2 / 1 | 1 / 5 / 4 | 6 |
| asyncer (fresh) | 5/5 | 2 / 3 / 2 | 5 / 5 / 5 | 2 |
| broadcaster (fresh) | 4/4 | 2 / 3 / 3 | 4 / 4 / 4 | 3 |
| loguru (fresh) | 0/5 | 0 / 0 / 0 | 0 / 0 / 0 | 0 |
| Pillow (fresh) | 0/5 | 0 / 0 / 0 | 0 / 0 / 0 | 11 |
| aiohttp (fresh) | 4/6 | 0 / 3 / 1 | 1 / 3 / 3 | 46 |
| elasticsearch-py (fresh) | 5/5 | 1 / 3 / 2 | 1 / 5 / 4 | 39 |
| gradio (fresh) | 3/4 | 0 / 1 / 1 | 0 / 2 / 1 | 126 |
| pipelines (fresh) | 6/6 | 3 / 3 / 2 | 4 / 6 / 5 | 23 |
| SuperAGI (fresh) | 6/6 | 0 / 0 / 0 | 1 / 0 / 0 | 60 |

Final checks passed lint, 169 unit tests, production build and 37 browser regressions. A separate Edge test exercised the local endpoint, cached results, all three modes, desktop button alignment and opening a workflow. The mocked browser test verifies that switching makes no extra inference request.

## Evidence for static votes in the combined ranking

Equal votes let weak static picks displace good AI picks, because the static ranker always fills eight slots. In the 81 projects, static-only picks of the generic "entry" kind, mostly library functions, matched a label in 6 of 134 cases, versus 37 of 214 for AI-only picks of the same kind. Static-only picks backed by a README example, route or named endpoint matched in 13 of 31.

The first revision counted a static vote only with README evidence or a declared command, launcher or matched client. It raised the 81-project top-eight total from 195 to 201 and the earlier independent ten from 26 to 31. On 18 further repositories it scored 31 versus 28 for the old rule but 37 for AI, so it failed its first validation. Static-only commands and launchers matched labels in 7 of 81 cases across both sets. Removing duplicate launchers and capping static additions did not fix it. The final rule counts declared entries only in applications, using the existing hasApplicationEntry check. Five-fold selection among the tested variants over these 99 projects averaged 229 held-out hits, versus 223 for the old rule and 222 for AI.

The labels in scripts/application-holdout.json came from documentation and source, after freezing the final rule and before viewing any catalog or model output. No rule changes followed its evaluation. The 18 repositories in fusion-holdout.json and evidence-holdout.json informed the final rule and are not independent evidence for it. All scores replay one Qwen4-35B-A3B response per repository, identical for the old and new rules.

| Set | Labeled | Found | Top three S / AI / old / new | Top eight S / AI / old / new |
| --- | ---: | ---: | ---: | ---: |
| Existing 71 | 305 | 269 | 83 / 105 / 104 / 111 | 145 / 155 / 169 / 167 |
| Earlier independent 10 | 52 | 39 | 9 / 18 / 12 / 17 | 17 / 30 / 26 / 31 |
| Total 81 | 357 | 308 | 92 / 123 / 116 / 128 | 162 / 185 / 195 / 198 |
| First validation 18 | 90 | 60 | 8 / 23 / 21 / 22 | 19 / 37 / 28 / 35 |
| Final validation 12 | 63 | 44 | 4 / 17 / 11 / 14 | 9 / 30 / 25 / 30 |

Against AI on the 81 projects the new rule wins 11, ties 68 and loses two (FastAPI and LiteLLM). It tied AI on all 12 final repositories. Against the old rule on the 81 it gains on eight and loses on four. yudus-chat went from 7 to 6 and yllama.cpp stayed at 5, still above AI at 5 and 3. Combined no longer trails AI on top-eight coverage in the final set, but shows no gain over it there, and AI keeps a top-three lead. Labels were chosen by one author and exact entry lines can miss useful alternatives.

Merging adds no model calls. Median time was 22 µs across 111 catalogs, p95 364 µs. Replay with `node --import tsx scripts/purpose-benchmark.ts .benchmarks/public .benchmarks/purp1- .benchmarks/qplan- [REPO...]`. Browser regressions ran in Edge with BROWSER_CHANNEL=msedge because the bundled Chromium was not installed. Build, lint, 171 unit tests and 37 browser tests passed.

## Python discovery gaps

Several repositories had no labeled action in their catalogs, so ranking could not help them. The causes were general: exports through re-export chains, TYPE_CHECKING blocks or star imports; definitions inside a package initializer; single-module libraries; exported instances; inherited methods; attribute clients; class-based FastAPI handlers; Flask routes, blueprints and resource classes; and README.rst files. python-modules.ts resolves these from syntax. No rule names a project.

The previous discovery code was rebuilt from recorded source and matched the earlier workflow snapshots for the four repositories checked. Labels for the first fresh 12 (scripts/discovery-holdout.json) were written before scanning. With the code frozen they went from 17 to 38 of 59 found. Misses in CTFd and more-itertools then led to support for resource-class decorators and star imports, which raised the set to 45, so it is not independent evidence for the final code. A second set of eight (scripts/export-holdout.json) was labeled after freezing that code. No discovery change followed its evaluation.

| Set | Labeled | Found old / new | Offered to model old / new | Static top 8 | AI top 8 | Combined top 8 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Earlier 81 | 357 | 308 / 331 | 279 / 297 | 162 / 164 | 185 / 201 | 198 / 213 |
| Newer 30 | 153 | 104 / 142 | 92 / 124 | 28 / 38 | 67 / 90 | 65 / 83 |
| First fresh 12 | 59 | 17 / 45 | 17 / 38 | 7 / 11 | 14 / 26 | 14 / 27 |
| Untouched 8 | 44 | 15 / 39 | 15 / 39 | 6 / 11 | 10 / 27 | 11 / 28 |

Top-three hits over the 111 earlier repositories went from 104 to 113 for Static, 163 to 182 for AI and 164 to 183 for Combined. Each score uses one Qwen4-35B-A3B response per catalog, so small per-repository changes include model variation. Repositories whose model prompt did not change reuse the previous response.

The gain is not uniform. Combined improved on 19 of the 111 repositories and declined on 13, most in llama-cpp-python (3 to 0), sentence-transformers and LightRAG (4 to 2 each). Catalogs also grew, for example LiteLLM from 2,761 to 6,179 and llama-cpp-python from 36 to 364, while the shortlist stays at 128 rows. In stripe-python all five labels are found but only one is offered. Combined now trails AI on the newer 30, 83 to 90, after 65 to 67 before.

Still missing are runtime exports and wrappers (TinyDB's table delegation, Bottle's route), submodule APIs documented only outside the README (fastapi-utils), most of pyparsing's ParserElement methods, and labels in agno, Pillow, datasette and mkdocs. Labels were chosen by one author.

On LiteLLM the new Python pass took 2.0 s of an 8.6 s guide build with indexes warm. These scores predate grouped prompts, so their snapshots were not kept. Lint, build, 179 unit tests and 37 browser tests in Edge passed.

## Crowded model shortlists

The model saw at most 128 workflows, so large catalogs left labeled actions out. Reweighting candidates offline (README credit, shared method names, sync and async twins, class and file penalties) moved the offered total by only a few labels either way. Space was the limit: every row repeated its file path and class. Catalogs that overflow the plain format now use groups, written by shortlist.ts, that name each file or class once. They offer up to 256 actions within the same 13.7 kB row budget. Routes that alias one handler share a row. Smaller catalogs keep plain rows and the original instructions. Naming a file in the README no longer marks each library symbol inside it as documented.

| Set | Labels found | Offered old / new | AI top 8 | Combined top 8 | Combined top 3 |
| --- | ---: | ---: | ---: | ---: | ---: |
| Earlier 81 | 331 | 297 / 308 | 201 / 202 | 213 / 215 | 131 / 132 |
| Newer 30 | 142 | 124 / 135 | 90 / 93 | 83 / 86 | 52 / 49 |
| Discovery 20 | 84 | 77 / 80 | 53 / 52 | 55 / 56 | 34 / 36 |
| Untouched 9 | 34 | 23 / 26 | 20 / 19 | 20 / 19 | 12 / 11 |

The untouched set (scripts/shortlist-holdout.json, 50 labels) was labeled before scanning and evaluated once after freezing the code. Coverage improves in every set. Recommendation quality does not clearly improve: across the 111 repositories Combined gained on 13 and declined on 10, and the untouched set lost one hit. Each score uses one Qwen4-35B-A3B response per catalog, so differences this small are within expected variation. Median response time on the 57 changed catalogs was 14.3 s before and 13.5 s after, and the largest catalog takes 42 ms to shortlist.

In llama-cpp-python the model now picks methods such as Llama.create_chat_completion instead of low-level C bindings, although its labels do not reward that. stripe-python still offers one of five labels because about 100 service classes share the same method names. Checks passed: lint, build, 184 unit tests and 37 browser tests in Edge. Replay with `node --import tsx scripts/purpose-benchmark.ts .benchmarks/public .benchmarks/d4/ .benchmarks/d4/plan- [REPO...]`. Use h4 for the discovery sets and v1 for the untouched set. Earlier purp1- and qplan- snapshots need the shortlist from before this change for large catalogs.

## Model endpoint settings

The toolbar opens one settings dialog for all AI panels. It lists up to 50 endpoints, one of them selected. A new endpoint becomes the selected one, while editing another leaves the selection alone. The default endpoint is stored separately and used by the purpose benchmark, so switching models in the app does not change benchmark runs. The selected and default endpoints cannot be removed, so requests never move to a different destination without a choice. The server validates and stores each name, URL, optional model ID, key and JSON schema support outside the cache and the project. Writes are atomic. A damaged file is reported and left untouched. A blank key field keeps the stored key only for the same entry and origin, so changing the URL cannot forward it elsewhere. Keys over plain HTTP are limited to loopback hosts. Environment variables replace saved settings as a whole.

Connection failures used to share one generic message. They now separate an unreachable server, a timeout, a rejected key, a wrong URL or model and an empty model list, and offer a button to the settings where those can help. Response bodies are still never shown.

Open panels reload the destination and drop earlier results after a change, and every share still requires confirmation of the displayed endpoint. purpose-benchmark.ts uses the default endpoint and skips the two local projects with --live unless the endpoint is on this computer. Other live scripts can share source, so they still read only environment variables. Checks passed: lint, build, 192 unit tests and 38 browser tests in Edge.

## How the model chooses workflows

Of 533 labeled workflows offered to the local model across 138 repositories, its saved answers picked 357. The instructions never said what the evidence tags meant. They now explain that example and README mark entries the README uses or names, and that operation and topic mark names matching the project description. The payload is unchanged.

The main comparison used deepseek/deepseek-v4.1-flash-1214 through OpenRouter with three answers per prompt, averaged. Identical requests shared about two thirds of their picks, so single runs differ by several labels. The local Qwen model repeated its answers exactly. "Same task" also accepts an entry with the same action name, such as requests.get for Session.get. The margin is one standard error over repositories.

| Set | Labels | Exact top 8 before / after | Same task top 8 before / after | Difference |
| --- | ---: | ---: | ---: | ---: |
| Development 46 | 226 | 129.0 / 135.5 | 134.3 / 138.8 | +4.5 ± 4.8 |
| Other 92 | 421 | 243.7 / 247.0 | 252.7 / 253.3 | +0.7 ± 4.9 |
| Untouched 20 | 117 | 62.7 / 69.3 | 63.7 / 69.3 | +5.7 ± 2.9 |
| All 158 | 764 | 435.3 / 451.8 | 450.7 / 461.5 | +10.8 ± 7.5 |

The gain is modest and not uniform: 44 repositories improved and 29 declined. Combined moved from 435.3 to 452.0 exact hits. The untouched set (scripts/selection-holdout.json) was labeled before scanning and run after the wording was fixed. Discovery found 94 of its 117 labels, which limits every ranking.

The local Qwen4-35B-A3B model showed the same direction on 66 repositories (the development and untouched sets, 343 labels, one answer each because it repeats itself). Exact top-eight hits went from 188 to 196, top-three from 108 to 121 and Combined top-eight from 191 to 200. Same-task top-eight hits rose by 4 ± 7, so this shows no harm rather than a proven gain. 15 repositories improved and 11 declined.

Not adopted: asking for user tasks first, preferring entry points over internal stages, combining that with the tag text and sending a 3,000-character README excerpt. None beat the original prompt beyond noise on the development set in one run each, so the README stays local. Merging three answers by reciprocal rank gained more (464 exact hits with the tag text) but triples requests, so it is an option that is off by default. votes.ts reproduces those merged lists exactly. A live run with voting on the untouched set found 68 with AI and 69 with Combined, no better than the single live run below. Four of its 60 answers were unusable and the rest were merged. Expect a small average gain, not a better result every time.

Ranking now allows 16,384 output tokens. With 4,096, 35 of 368 answers from this reasoning model were cut off. With the higher limit, 8 of 948 were.

Replay with `node --import tsx scripts/purpose-benchmark.ts .benchmarks/public .benchmarks/w/ .benchmarks/w/plan- REPO...` for the untouched set. A live run through the app's own curation found 68 with AI, 67 with Combined and 30 with Static. Checks passed: lint, build, 195 unit tests and 38 browser tests in Edge.
