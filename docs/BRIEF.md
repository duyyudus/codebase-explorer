# Codebase Explorer

## Completed — product exploration

- Defined a map-first workflow with IDE-style navigation and optional explanations.
- Designed a sample interaction for following a package dependency to its source.
- Compared node, spatial and hybrid layouts. Chose the hybrid layout for the MVP.
- Prototyped collapsible packages and subfolders with dependency lines shown only on selection.
- Extended the comparison to 36 sample files across six packages and twelve subfolders.
- Established the [MVP backlog](BACKLOG.md) and [decision log](LOG.md).

## Completed — Phase 1

The local React Flow app renders the Storefront fixture with 36 files and 80 imports. Select a row to inspect direct dependencies, expand or collapse folders independently, and switch between Packages, Folders and All files. Escape clears the selection. Grouped relationships retain individual fixture sites.

Run `pnpm install` and `pnpm dev` from the repository root. Run `pnpm test`, `pnpm lint` and `pnpm build` for local checks. For browser tests run `pnpm exec playwright install chromium` then `pnpm e2e`. Set BROWSER_CHANNEL to msedge to use installed Edge instead.

The demo and graph regression tests use the local indexer on [the Python Storefront fixture](../tests/fixtures/storefront). File paths, definitions and line numbers come from the source. The demo indexes on selection and requires no Python interpreter.

Dark mode is the initial theme. The header toggle remembers the chosen theme in this browser.

## Completed — Phase 2

Run `pnpm explore "C:\path\to\project"` from the explorer checkout. Open the printed loopback URL ending in `/local`. Refresh index rescans the same directory while preserving the camera, valid selections and expanded folders. Stop the server with Ctrl+C. The storefront demo remains available through `pnpm dev`.

The CLI serves the built interface and a local in-memory index. The scanner respects nested .gitignore rules, skips symlinks and common generated directories, and reads UTF-8 Python files up to 8 MiB. Other files remain visible in the tree. Select a file to see definitions, import statements, source lines and direct dependencies. External or unresolved imports are listed separately from index errors.

### Multi-language extension

The same scanner and size limit now cover JavaScript, JSX, TypeScript, TSX, C, C++ and headers. Re-run `pnpm explore "C:\path\to\project"` to use the updated server. Try `pnpm explore tests/fixtures/mixed` for a nine-file example.

- JS and TS resolve local imports, re-exports, literal require and dynamic import calls, and paths from the nearest tsconfig.json or jsconfig.json. Resolution uses only indexed files.
- C and C++ check quoted includes beside the source first. Both quoted and angle includes then search optional repository-relative directories in argument order, per-file compilation database paths, include/ and the project root. Example command — `pnpm explore . -Isrc/headers -Ivendor/include`.
- The inspector shows repository and folder coverage. Analyzed files parsed without detected syntax errors. Partial files have parser diagnostics. Skipped files could not be analyzed. Tree only files have no supported analyzer. The denominator includes all visible files in scope. Coverage does not measure how many dependencies were resolved.

Python resolution uses the project root, src layout, package initializers and explicit relative imports. Dynamic imports, runtime search path changes and installed dependency resolution are outside this phase.

## Completed — Phase 2.5

The inspector now separates clean parses, recovered results and missing results. Click a coverage category to highlight matching files and their visible ancestors. Select a match to reveal it. Dependency resolution distinguishes direct matches from unique quoted-header suffix guesses. Dashed lines denote exclusively inferred groups.

The scanner reads compile_commands.json in the root or build directory as data only. CUDA uses C++ syntax with best-effort handling for qualifiers and launches. The local server caches the index until **Refresh index** or restart. See the [yllama.cpp results](BENCHMARK.md).

Optional flags after the repository path

- `--max-mib=16` overrides the default 8 MiB per-file limit.
- `--compile-db=out/compile_commands.json` selects a repository-relative database. Include search uses -I, /I, -isystem and /external:I. Conditional branches are not evaluated.
- `--annotation=MY_EXPORT` adds a declaration annotation for retry parsing. Repeat for multiple names.
- `--clang-ast=build/ast.json` reads an existing Clang JSON translation unit (up to 128 MiB). It attaches qualified signatures where names and line ranges uniquely match. Use absolute or repository-relative source paths in dumps. The explorer never launches Clang or a build script.

## Scan progress

The toolbar shows inline progress on refresh. Initial scans show elapsed time, file discovery, source analysis, dependency resolution and map preparation. The percentage counts processed source files, including failed attempts. File discovery and finalization have no fixed percentage. Reopening a cached project skips scanning. **Retry scan** starts a fresh request after an interruption.

## Phase 3 — Follow a dependency to source

- Expand an incoming or outgoing relationship to inspect individual import sites. Open a site, file or definition in the read-only source drawer.
- Search paths and symbols with Ctrl/Cmd+K. Arrow keys and Enter reveal results inside collapsed folders. Breadcrumbs and Back/Forward restore context.
- Source loads on demand for analyzed and partially analyzed files. Each request checks the indexed content hash. Refresh the index if the file changed.

## Phase 4 — Dense maps and validation

- Large trees render rows around the viewport. The graph still uses the complete layout for search, navigation and edges.
- Filter top-level groups, imports and importers. Focus neighbors keeps up to 16 distinct endpoints ranked by import-site count, reserving representation for both directions. The map reports omitted neighbors and the inspector keeps all sites accessible.
- Validated the built app on yllama.cpp, flat TypeScript, nested Python and mixed-language fixtures. The automated Python navigation task passed. A timed comparison with a human participant's editor remains open.

## Faster source analysis

Scans with at least 200 supported files use available logical processors minus four, clamped to 1–16 workers. Full parallel scans prioritize files of at least 2 MiB. Progress identifies the last active file. The CLI accepts `--workers=1` through `--workers=16`. Small scans default to serial parsing. Refresh checks source hashes against the last in-memory snapshot and rebuilds dependency resolution. Clang AST enrichment disables reuse.

The [worker benchmark](BENCHMARK.md#parser-worker-sweep) compares time, CPU and peak working set. For the tested Ryzen 7 7800X3D and yllama.cpp fork, the automatic setting selects 12 workers.

The opt-in worker trace records native parsing and recovery timings. A [single-header experiment](BENCHMARK.md#recovery-pass-costs) reduced indexing time on yllama.cpp. The indexer now uses [selective parallel recovery](BENCHMARK.md#selective-recovery-in-the-indexer) for .h files of at least 2 MiB with multiple workers. One header at a time can borrow up to two workers. A worker can always finish alone if no helper is available.

## Adaptive package layout

Packages use masonry placement. Large packages read down each column and then across. Manual toggles use the original columns as anchors. Extra height pushes cards below, and extra width shifts overlapping neighbors to the right. Collapsing restores the previous layout. Presets and workspace resizes recalculate placement. Search, focus, history and dependency endpoints use the same row positions.

On large maps, zoom levels below 22% show a compact overview. Click a column to zoom to 100% at that position.

Package colors now follow the repository-relative path across layout changes, focus, filtering and refreshes. The overview and inspector use the same hues as the map.

Top-level packages use distinct hues for up to 360 folders. Nested folder icons share the package hue and blend toward the text color in small steps through depth five. Changing the top-level folder set can reassign colors.

## Phase 4.5 modularization

See the [architecture guide](ARCHITECTURE.md) and [regression results](BENCHMARK.md#phase-45-regression-check).

- 4.5.1 Record regression baselines and architecture guidelines.
- 4.5.2 Extract frontend components and organize CSS.
- 4.5.3 Separate graph model, layout and routing.
- 4.5.4 Separate repository updates, view state and history.
- 4.5.5 Split indexing stages and isolate worker scheduling.
- 4.5.6 Extract the in-memory analysis cache.
- 4.5.7 Validate performance and document the architecture.

## Welcome and project switching

Run `pnpm explore` without a path, `pnpm dev` or the Windows launcher. Welcome supports browsing, absolute paths, a CLI suggestion, the last folder in this tab and Storefront. Close returns to Welcome with a fresh navigation history. Theme preferences survive.

### 5.1 Add transactional SQLite analysis storage

The SQLite adapter stores per-file analysis and validates content and parser compatibility. It can be selected through the existing cache interface.

### 5.2 Reuse SQLite analysis on local project startup

Local projects reuse compatible entries by default. Each scan checks the current file inventory and recomputes relationships. The demo stays in memory.

### 5.3 Watch local folders and refresh the map automatically

Live updates preserve valid selection, expansion and camera position. Users can pause and resume automatic scans or manually refresh when filesystem notifications are unavailable.

### 5.4 Index changed source paths during live updates

Direct edits reuse unaffected analyses and rebuild dependency links. Startup, manual refresh and ambiguous watcher events use full validation.

### 5.5 Push live workspace revisions to connected browsers

Live clients receive change notifications over one streaming request per tab. Resume and reconnect compare the current revision against the displayed snapshot. Edits during a scan are coalesced into a follow-up.

### 5.6 Adapt live debounce to single saves and filesystem bursts

Isolated saves wait 65 ms. Additional writes extend the quiet period according to event spacing. Structural changes and batches above 16 paths retain the 300 ms delay. Continuous changes still have a two-second notification deadline.

### 6.1 Navigate from source identifiers to definitions

Select a recognized name and choose a definition to reveal it in the map and drawer. Back restores the previous source.

### 6.2 Find possible references and open matching lines

Find references searches indexed files in the same language family for matching names. Results report skipped files and cap at 500 lines.

### 6.3 Highlight syntax in the virtual source drawer

Keywords, numbers, comments, strings and navigable identifiers have theme-aware colors. Very long lines remain plain.

### 6.4 Highlight source on demand with Tree-sitter

The source drawer progressively upgrades lexical colors to Tree-sitter spans. A bounded browser cache reuses verified highlights on repeat opens.

### 6.5.1 Extract scoped symbol identities and occurrences

Tree-sitter extracts declarations, prototypes, calls, uses and parent scopes on demand.

### 6.5.2 Resolve lexical bindings and shadowing

Parameter and block declarations take precedence over names in outer scopes.

### 6.5.3 Follow import aliases and namespace qualifiers

The resolver follows indexed dependency sites for Python and JS/TS named imports and compares qualified C++ owners.

### 6.5.4 Filter receiver and overload candidates

Declared types, constructor assignments and argument counts refine method candidates.

### 6.5.5 Navigate exact source positions with confidence labels

Click an identifier to inspect binding evidence. Find references compares identities and sorts matching lines by confidence.

### 6.5.6 Persist navigation facts and validate resolution on yllama.cpp

File metadata survives restarts and unchanged-file refreshes. Reference results are cached by source position and repository state.

### Cold reference lookup

Native reference searches skip unrelated syntax branches and preserve full receiver lookup. On yllama.cpp the measured cold search median fell from 1,763 to 585 ms and peak RSS growth from 90 to 34 MiB.

## Package expansion

Manual expansion keeps the package and camera fixed. The stack beneath it moves down in order and moves back up on collapse. When a package grows wider, cards to its right across the affected rows shift together by the added width, preserving their order and spacing. They shift back when it narrows. Packages can close in any order. Returning all packages to their starting sizes restores every original position.

### 7.1 Trace directed dependency paths between files and folders

Trace path shows the shortest import chain in either direction and opens the source for each hop.

### 7.2 Explore direct and indirect change impact

Impact lists potential dependents by distance and top-level group. Each result expands into a shortest dependency path with source evidence.

### 7.3 Detect and visualize file and package cycles

Cycles shows mutually reachable groups repository-wide or for a selection. Choose any member to inspect a shortest loop and open its import sites.

### Inspector readability

The responsive inspector identifies the selection type, explains each exploration tool, and separates source statements from incoming and outgoing links. Parser details and index notes are collapsed by default.

### Phase 8 · Deep package navigation

Continuation headers show the column number and the first row’s parent folder. Above the zoom controls, the navigator follows the map center. Use the arrows to move across columns, the column number to jump to its first row, or the folder name to center the parent. These actions preserve zoom and selection.

### Phase 9 · Semantic analysis foundation

Run `pnpm semantics <root>` for an on-demand summary or `pnpm --silent semantics <root> --json` for the full graph. The CLI identifies launch points, build targets, scoped signatures, possible calls, interface evidence, package crossings and candidate components. It reuses unchanged file analysis on later runs. The map is unchanged. Architecture and Flow remain future views.

On yllama.cpp 5a76ebf81, 51 selected calls reached the expected definitions and four external calls stayed unlinked. Local lambdas, callable fields and nested receiver inference raised overall linking from 28.25% to 31.02%. Unknowns fell from 190,830 to 129,608. Both the CLI and JSON report internal, external, macro and unknown calls. The 94.21% internal link rate excludes unknowns and cannot estimate repository-wide accuracy.

## Phase 10 — Optional AI explanations

Open **Explain with AI** in the inspector, select **Connect to model**, choose scope and depth, then **Share and explain**. Quick mode makes one request on a cache miss. Hierarchical mode builds up to seven sampled summaries with progress, cancellation and regeneration. Check interpretations against clickable source evidence. Valid citation IDs cannot guarantee factual accuracy.

Use the **AI model settings** button in the toolbar to add, edit, remove and switch between OpenAI-compatible endpoints. Each has an optional name, model ID and API key, and the selected one applies to every AI panel. Mark one as the default for `scripts/purpose-benchmark.ts`, which ignores the selection. The server saves them as plain text in `~/.codebase-explorer/model.json`, or the file named by `EXPLORER_LLM_SETTINGS`. Any of the environment variables below replaces the saved settings as a whole and locks the list. If the model is unreachable or rejects the request, AI panels explain the likely fix and can open these settings. Static results do not need a model. Keys are never returned to the browser, need HTTPS unless the server is on this computer and are not carried over to a different server.

The server defaults to `http://127.0.0.1:8001/v1`. Set `EXPLORER_LLM_URL` to change it, `EXPLORER_LLM_MODEL` to skip model discovery and `EXPLORER_LLM_KEY` for optional bearer authentication. For servers without JSON schema support set `EXPLORER_LLM_FORMAT=prompt`. Output validation still applies. Sharing sends selected excerpts, paths, relationships and intermediate summaries to the configured endpoint. Set `EXPLORER_CACHE=off` to disable disk caching.

## Phase 10.6 — Adaptive explanations

Choose **Explain with AI** in the repository or folder inspector. Quick uses one request, Overview keeps the earlier two-branch approach, and Standard is recommended for exploring architecture. Standard, Deep and Comprehensive use up to 48, 192 and 480 requests. The actual count depends on the selection. Even Comprehensive samples code.

With explicit sharing, adaptive runs continue while you browse the open workspace. Selecting a node prioritizes matching pending siblings within the approved plan. Pause takes effect between requests. Resume, cancel, retry or explicitly continue to the next depth. Closing the workspace or refreshing the snapshot stops the run. Starting the same depth again reuses completed matching steps when disk caching is enabled.

The inspector reports sampled groups, unique files supplying evidence, direct file summaries, sampled functions and static call paths. A path follows resolved calls and does not prove runtime ordering or exhaustiveness. Review model interpretations against the source citations.

### 10.6f — Sampling entry-point loops

Adaptive analysis can include an entry loop's header, linked calls, exit checks and input updates in existing summaries. The inspector labels the additional excerpts **loop source**. An inferred target may help locate code to read. Only resolved links count toward the static call path. Standard keeps the same request cap.

## Phase 11 — Architecture view

Use Architecture beside Code for a local README excerpt, suggested reading order, entry points and a directional component map. Inspect public interface candidates, call confidence and source links. Code retains its viewport and the guide retains its filters when switching views. Repository explanations add model interpretations and sampled package responsibilities.

A matching saved repository overview opens Architecture by default. Without one, Code opens first. Older per-step cache entries can be reused by running Explain with AI at repository scope to create an overview. Opening a saved guide sends no requests to the model.

## Phase 12 — Flow view

Open Flow alongside Code and Architecture. Choose a function by name or path, or start from the current source selection. Filter by step kind, including linked calls, branches and loops. Inspect argument expressions, assignments, guards, callbacks, exits and call confidence. Follow a target to another function and use Caller to return to your selection and filters. Owner, step, guard, destination and citation links open Code.

Flow shows static source order. It cannot establish runtime order, concrete values, callback timing or which branches ran. Steps are limited to 1,500 per function. Explain step with AI is optional and sends bounded source context to the confirmed endpoint. Model interpretations can be wrong. Use the linked evidence to verify them.

### Phase 12.5 – Shared discovery

Architecture shows inferred responsibilities and HTTP evidence. Flow starts with searchable workflows, sampled calls and source links. Function search and detailed static steps remain available. Optional AI interpretations use the configured compatible endpoint and require sharing consent.

### Phase 12.6 – Workflow recommendations

Flow opens with up to eight recommended actions. Expand capability groups or search all entry points and linked operations. Architecture uses the same static priorities. Compare with AI requests an optional alternative list and retains each indexed name next to the suggested one. Static ranking works offline.

Workflow ranking now uses repository-relative evidence. Compare with AI includes README mentions, route and call relationships, and exact workflow keys to preserve navigation. The benchmark reports exact anchors and verified task alternatives separately.

Static recommendations give more weight to declared package launches, documented commands and reusable interfaces. The public benchmark checks 22 targets across ten pinned repositories. See LOG.md for separate discovery and ranking results.

Static recommendations now spread suggestions across entry files and reduce repeated names and internal helpers. For routes without linked calls, distinct calls in the handler provide additional context. Python route discovery supports multiline decorators and empty literal router paths. Validation now spans 18 local and GitHub checkouts.

Flow now shows one recommended workflow per detected action pair. Expand Related actions to open the other handler. Individual source locations remain available in search and capability lists. Grouping runs locally for static and AI suggestions.

Flow can recover the subject of router-relative GET / and POST / handlers when the README, handler name and source module agree. Recommendations show the supporting README and method evidence. This adds no model requests.

Flow groups HTTP operations by resource and shows mounted paths where available. Resource-first recommendations covered 64/133 labeled actions across 34 existing projects, 3/28 on five additional development projects and 9/18 on four independent holdouts. See LOG.md for displaced actions and costs.

Workflow ranking now uses exact README request examples, nested collection routers and first-action evidence from multiple clients. Top-eight coverage improved from 76 to 84 of 179 existing targets and from 6 to 9 of 31 fresh targets. See LOG.md for two displaced actions and discovery gaps.

Python workflow discovery now follows Django URL tables, explicit API registrations, command decorators, package imports and README imports. It surfaces public methods of exposed classes. The 50-project benchmark discovered 202/210 targets, up from 176, with 98/210 visible in eight recommendations. Seven additional projects reached 31/35 discovered and 11/35 visible. See LOG.md for independent validation stages, costs and caveats.

Static ranking uses README examples, repeated overview concepts and application entry points to distinguish primary workflows from supporting APIs. The recommendation explanation names matching evidence. Top-eight hits increased from 109 to 122 of 245 across 57 existing repositories and from 9 to 11 of 26 across six fresh projects. No discovery or model changes.

Flow → Compare with AI now infers application purpose, ranks primary workflows and separates supporting actions in one opt-in request. The UI uses indexed names, shows source locations and compares AI selections with static ranks. Static remains the default. With Qwen4-35B-A3B on 63 existing and eight fresh repositories, top-three hits rose from 83 to 105 and top-eight hits from 145 to 155. Both local projects lost one top-eight target. See LOG.md for caveats. The instructions explain what each README evidence tag means, which modestly improved picks across 158 repositories without sharing more data. **Ask three times and merge the answers** is an optional mode for models whose answers vary. It uses three requests.

Flow now offers Static, AI and Combined rankings after an opt-in model comparison. Combined reuses the same response. Static picks now count only when the README or, for applications, a declared entry supports them. Across 81 projects Combined covers 198 labeled actions in the top eight, up from 195, versus 185 for AI. It matched AI at 30 on 12 repositories labeled after the rule was frozen, where the earlier rule scored 25. AI still leads the top three there, 17 to 14.

Python discovery now covers class-based FastAPI controllers, Flask routes, blueprints and resource classes, single-module libraries, re-exported, inherited and instance methods, and README.rst files. On eight untouched repositories it found 39 of 44 labeled actions, up from 15. Combined top-eight hits across 111 repositories rose from 263 to 296. Large catalogs are now grouped by file and class, so the model can compare up to 256 actions instead of 128 in the same prompt budget. This widens coverage but has not clearly improved the final picks. See LOG.md.
