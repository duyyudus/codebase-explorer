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
