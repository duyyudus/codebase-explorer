# Implementation backlog

MVP progress · 4 phases implemented · human editor comparison pending

**User test** — Give someone an unfamiliar Python repository. Can they find which parts depend on a package, verify one import in source, and return to their starting point without losing context? Compare time and accuracy with their usual editor.

## 1. Build the hybrid map against a fixture

- [x] Index the Python Storefront fixture for the demo and regression tests. Preserve 36 files and 80 import edges, including 51 across packages.
- [x] Test visible endpoints and counts independently from rendering. Cover no selection, independent expansion, grouped targets, reciprocal imports and clearing selection.
- [x] Render package cards in stable columns. Test connectors between rows of the same card and across cards after expansion and zoom.
- [x] Anchor the active package and camera. Preserve column order through expansion and collapse, including the full stack below app.
- [x] Avoid large gaps when opening cmake after src in a nine-column grid.
- [x] Shift entire rows to the right when common widens. Preserve spacing and restore the rows on collapse.
- [x] Restore every card after out-of-order collapses. Compare intermediate layouts with opening only the remaining packages.
- [x] Toggle folders independently, show lines only on selection and promote hidden selections to their collapsed ancestor.
- [x] Start at top-level directories and loose files. Label groups by their actual paths.
- [x] Aggregate imports by visible source and target. Count distinct import sites. Hide internal edges on folder selection.
- [x] Highlight direct neighbors and update the inspector without rearranging the map. Allow pan, zoom and fit.

Exit when selecting checkout/services/order.py and collapsing payments preserves the import evidence, and both directions of the inventory storage cycle are discoverable.

## 2. Build a local index

- [x] Accept a repository path from the CLI. Respect Git ignores, skip generated dependencies and keep reads inside the root. Never execute repository code.
- [x] Return a language-neutral file tree. Attach Python definitions, import statements and source ranges through an analyzer interface.
- [x] Resolve explicit relative imports and absolute imports under the root or src. Keep ambiguous and unresolved statements inspectable without drawing speculative edges.
- [x] Test duplicate names, package initializers, cycles, syntax errors and unsupported files. Verify exact source lines.

Exit when a small fixture produces the expected nodes, directed edges and diagnostics.

### Phase 2 extension — mixed repositories

- [x] Add JS/TS, JSX/TSX and C/C++ analysis with local alias and include resolution.
- [x] Show coverage by repository, folder and file. Verify grouped imports and file states in a mixed-language fixture.

## 2.5. Harden analysis

- [x] Recover includes and nested declarations from parser errors, try C on partial .h files and normalize common annotations.
- [x] Add CUDA parsing, optional Clang JSON signature enrichment, configurable file limits and compilation database include paths.
- [x] Label inferred paths, separate supported-file coverage and expose partial files with and without results.
- [x] Benchmark the fork before and after, preserve existing edges and check script-language hashes. See [benchmark](BENCHMARK.md).
- [ ] Reach 95% clean parsing on the original file set without masking errors. Validate recovered symbols against compiler data and profile cold indexing.

## 3. Follow a dependency to source

- [x] Show Imports and Imported by in the inspector. Selecting a relationship lists its source sites. Open one in a read-only drawer with line numbers and the statement highlighted.
- [x] Search paths and symbols with Ctrl/Cmd+K. Reveal a result in its containing group. List file definitions with line jumps.
- [x] Support keyboard navigation, breadcrumbs and Back/Forward. Restore scope, selection and camera. Escape closes the topmost surface.

Exit when the user test works using either keyboard or pointer.

## 4. Validate on real projects

- [x] Test dense views and add a searchable group list and a selected neighborhood with an explicit hidden count where needed.
- [x] Stream scan progress, show coverage, empty states and unreadable file diagnostics, and offer retry and manual refresh.
- [x] Check for changed source when opening a file after indexing.
- [x] Try a flat project, a nested src layout and a mixed-language repo. Record indexing time, interaction delays and misleading or missing edges in LOG.md.
- [x] Automate the Python dependency trace and record navigation issues on yllama.cpp.
- [ ] Observe a participant performing the same unfamiliar Python task in the explorer and their editor. Compare completion time and accuracy.

## Source analysis performance

- [x] Profile cold indexing on yllama.cpp, parallelize parsing and verify snapshot equivalence.
- [x] Reuse unchanged file analysis on refresh and retest after edits, additions and deletions.
- [x] Compare 2, 4, 6, 8, 12 and 16 workers on yllama.cpp and document the workstation recommendation.
- [x] Trace worker finish times, compare full-scan scheduling policies, and update the automatic worker count.
- [x] Measure each native parse and recovery stage and benchmark split recovery on yllama.cpp.
- [x] Implement and benchmark bounded large-header recovery with a fallback when no worker is available, deterministic scoring and early exit tests.

## Proposed roadmap

- [ ] Use yllama.cpp to compare exploration of unfamiliar code with the usual IDE workflow. Record navigation friction and revisit priorities.

### 4.5 Modularization

- [x] 4.5.1 Record regression baselines and architecture guidelines.
- [x] 4.5.2 Extract frontend components and organize CSS.
- [x] 4.5.3 Separate graph model, layout and routing.
- [x] 4.5.4 Separate repository updates, view state and history.
- [x] 4.5.5 Split indexing stages and isolate worker scheduling.
- [x] 4.5.6 Extract the in-memory analysis cache.
- [x] 4.5.7 Validate performance and document the architecture.

### Welcome and project switching

- [x] Choose a local folder or demo before scanning and return to Welcome from the map or scan screen.

### 5. Persistent indexing

- [x] 5.1 Store per-file analysis in SQLite with content hashes and analyzer versioning.
- [x] 5.2 Reuse valid entries on startup, handle changed and deleted files, and rebuild dependency resolution. Benchmark restarts and unchanged refreshes on yllama.cpp.
- [x] 5.3 Watch for filesystem changes and update the map automatically while preserving selection and camera position.
- [x] 5.4 Retain live edit paths, validate uncertain changes with a full scan and benchmark single-file updates on yllama.cpp.
- [x] 5.5 Push workspace changes to live clients and benchmark save-to-render latency.
- [x] 5.6 Adapt notification timing to isolated saves and bursts and measure browser latency for both.

### 6. Code navigation

- [x] 6.1 Jump from a symbol to its definition.
- [x] 6.2 Find references and open their source locations.
- [x] 6.3 Add syntax highlighting to the source drawer.
- [x] 6.4 Add on-demand Tree-sitter highlighting, bounded caching and lexical fallback. Benchmark source latency and memory on yllama.cpp.

- [x] 6.5.1 Extract symbol identities, lexical scopes and occurrences.
- [x] 6.5.2 Resolve lexical bindings and shadowing.
- [x] 6.5.3 Follow imports, aliases and qualified names.
- [x] 6.5.4 Filter receivers and overloads.
- [x] 6.5.5 Show confidence in definition and reference navigation.
- [x] 6.5.6 Cache metadata, invalidate stale results and validate against yllama.cpp.
- [x] Reduce cold reference latency and peak memory with resolution parity checks on yllama.cpp.

### 7. Architecture exploration

- [x] 7.1 Trace dependency paths between files or packages.
- [x] 7.2 Show which files and packages a change could affect.
- [x] 7.3 Detect and visualize circular dependencies.

### 8. UI and UX refinement

- [x] Widen the inspector, explain dependency tools and separate source, coverage and link details.
- [x] Combine adaptive masonry with multi-column packages, stable starting columns, and a zoomable overview.
- [x] Keep expanding packages anchored and move overlapping neighbors down or right.
- [x] Evaluate deep multi-column packages and add folder labels, adjacent-column navigation and parent jumps.
- [x] Use repository-relative package paths for stable default colors on the map and in the inspector.
- [x] Avoid package color collisions and vary inherited folder colors by depth in both themes.

## Codebase understanding · Phases 9–13

**User test** — Within ten minutes, can someone new to a repository explain its purpose, identify the components responsible for a feature, and follow one interaction to supporting code?

Prototype Architecture and Flow on yllama.cpp with manually verified explanations before building the analysis pipeline. Keep the hybrid map as the Code view. Preserve context when switching views.

### 9. Semantic analysis foundation

- [x] 9.1 Identify entry points, executable targets and libraries.
- [x] 9.2 Extend symbol extraction with function, method and class signatures.
- [x] 9.3 Resolve calls between functions with confidence and source locations.
- [x] 9.4 Identify public interfaces and cross-package calls.
- [x] 9.5 Suggest logical components from dependency relationships across folder boundaries.
- [x] 9.6 Persist semantic results and refresh affected entries incrementally.
- [x] 9.7 Validate accuracy, latency and memory on real repositories including yllama.cpp.
- [x] Follow transitive native headers and simple inherited methods. Report unresolved call categories.
- [x] Infer receiver types, classify calls and compare destinations on yllama.cpp.
- [x] Profile unknown calls and check new callable, library and macro matches against yllama.cpp.
- [ ] Evaluate remaining chained receivers, library wrappers and dynamic dispatch on a separate repository with independent labels.

### 10. Intelligence infrastructure

- [x] 10.1 Use one configurable OpenAI-compatible endpoint with explicit opt-in data sharing. No provider-specific wrappers.
- [x] 10.2 Assemble relevant source, symbols and relationships within context limits.
- [x] 10.3 Explain selections with structured citations and distinguish observations from inference.
- [x] 10.4 Summarize functions, files, components and repositories hierarchically.
- [x] 10.5 Cache summaries, invalidate affected results selectively and show generation progress.
- [x] 10.6a Rank architecture and package candidates.
- [x] 10.6b Trace resolved call paths and cite call sites.
- [x] 10.6c Budget adaptive analysis depths and synthesis.
- [x] 10.6d Show analysis coverage and depth controls.
- [x] 10.6e Continue background analysis with pause, resume and priority.
- [x] 10.6f Sample entry-point loops within the existing adaptive request budget.

### 11. Architecture view

- [x] 11.1 Explain repository purpose, entry points and a suggested reading order.
- [x] 11.2 Map logical responsibilities, public interfaces and why components interact. Link evidence to Code.
- [x] 11.3 Open Architecture by default when a summary is available.

### 12. Flow view

- [x] 12.1 Follow a feature across components with inputs, outputs, branches and loops.
- [x] 12.2 Link each step to its owner, calls and source. Distinguish inferred paths from runtime observations.

### 12.5. Shared discovery for Architecture and Flow

Both views were prototyped together on yudus-chat. Keep the discovery results usable without a model and distinguish observed declarations, inferred connections and AI interpretations.

- [x] **12.5.1** Share a discovery model with source evidence and ranking reasons. Recognize manifest targets, framework registrations and executable roots. Avoid selecting helpers by name alone.
- [x] **12.5.2** Identify logical components from interfaces, dependencies and responsibilities beyond directory boundaries.
- [x] **12.5.3** Match HTTP clients to routes across process boundaries, including prefixes, parameters and SSE responses. Surface ambiguous matches.
- [x] **12.5.4** Discover and rank workflows by user action and entry evidence. Retain manual function search.
- [x] **12.5.5** Offer optional AI grouping, naming, explanations and reading recommendations grounded in source citations.
- [x] **12.5.6** Redesign Architecture around purpose, component relationships and progressive drill-down.
- [x] **12.5.7** Open Flow on a workflow catalog with cross-function overviews and detailed step navigation.
- [x] **12.5.8** Preserve context across Architecture, Flow and Code. Validate on yudus-chat and yllama.cpp with and without AI.

Measure source accuracy, missing or misleading links, navigation steps, latency and memory. On yudus-chat check whether users can explain purpose, startup, frontend/backend communication, sending a message, history storage and attachment processing. Use yllama.cpp to test scale and native entry points.

### 12.6. Semantic workflow discovery and prioritization

- [x] **12.6.1** Group candidates by capability and surface linked operations inside larger workflows.
- [x] **12.6.2** Score, diversify and explain recommendations while preserving all original entry points.
- [x] **12.6.3** Add opt-in, bounded repository-level AI curation with validated evidence references and caching.
- [x] **12.6.4** Connect the catalog and Architecture, verify navigation and compare discovery quality and performance.
- [x] **12.6.5** Discover more Python entry points, infer application purpose and combine static and model rankings.
- [x] **12.6.6** Benchmark discovery and ranking on pinned repositories, including untouched validation sets.
- [x] **12.6.7** Document discovery and ranking results and the remaining gaps.
- [x] **12.6.8** Manage AI model endpoints in the web UI and use the default one for benchmarks.
- [x] **12.6.9** Explain evidence tags to the model, allow longer answers and add optional voting over three answers.

### 13. Interactive Q&A

Resume after validating shared discovery.

- [ ] Answer questions in the current view's context with navigable evidence and explicit uncertainty.

## Later

- [x] Compare exact locations and verified task alternatives separately, and test package startup on independent Python catalogs.
- [ ] Evaluate whole-task usefulness on previously unseen projects across languages. Predefine questions and accepted anchors independently of the scoring code. Include mixed application/library projects and assess the static fallback separately.
- [ ] Expand upstream workflow discovery beyond lexical hints for internal operations and function sampling. Measure missed candidates separately from recommendation quality.

- [ ] Expand discovery beyond literal routes and simple client wrappers. Distinguish per-request SSE evidence from module-level hints and test dynamic prefixes and multiple routers.
- [ ] Evaluate multiple roles per file and dependency-based clustering in native libraries. Compare against manually labeled workflows beyond the regression examples.
- [ ] Evaluate workflow ranking with users and measure time to answer the six discovery questions. Track model misclassification and inline evidence numbering.

### Execution path sampling follow-ups (10.6f)

- [ ] Keep evidence IDs out of model prose. Render source references from validated citations and test that each linked line supports the associated claim.
- [ ] Compare competing loops across entry points, callbacks and worker functions. Check whether the first sampled branch crowds out more relevant paths during repository synthesis.
- [ ] Preserve early returns, error branches, nested loop boundaries and feedback updates when a loop exceeds nine sampled lines. Test against hand-labelled examples across supported languages.
- [ ] For Flow, allow drilling into a sampled call. Use the path from decode through microbatch processing, graph construction and backend dispatch in yllama.cpp as a test case. Mark uncertain links and gaps.
- [ ] Benchmark repeated runs at fixed request and token budgets. Record prompt and output tokens when available, planning time, generation latency and whether key steps survive in the final summary.

### Optional package color modes

- [ ] Language — show the dominant programming language in each package.
- [ ] Dependency heatmap — show incoming or outgoing dependency counts.
- [ ] Coupling — highlight the strength of cross-package connections.
- [ ] Analysis coverage — show the percentage of successfully analyzed files.
- [ ] Git activity — show how frequently files changed recently.
- [ ] Neutral — use a uniform package color while preserving selection and dependency highlights.

### Other ideas

- [ ] Evaluate bundler-specific aliases, TypeScript project references and additional preprocessor flags.
- [ ] Evaluate runtime traces and Git overlays based on observed needs.

### Static discovery validation

- [x] Separate catalog recall from recommendation quality on pinned GitHub checkouts.
- [x] Evaluate HTTP action diversity and distinguish handler activity from resolved calls across 18 projects.
- [ ] Investigate linked handlers that crowd out other resources with inverse operations. Validate on new route-heavy projects, including router mounts and re-exported CLI targets. Track lost actions as well as hit counts.
- [ ] Validate native interface hints against ambiguous header names and measure cross-directory call coverage. Recheck alternate programs and examples on new CLI projects.

### Semantic action grouping

- [x] Group complementary actions with expandable source navigation and measure visible and expanded coverage separately.
- [ ] Collect more independently labeled inverse action pairs, especially commands and non-HTTP code. Check false positives from overloaded router mounts and overloaded symbols before widening grouping.
- [x] Investigate Dispatch and restore resource context for documented collection roots.
- [x] Resolve literal Python router mounts and rank resources before representative actions. Compare visible targets and discovery on independent HTTP projects.
- [ ] Extend dynamic and indirect registration and generic handler discovery. Measure library API discovery separately. Investigate missing primary actions on large HTTP catalogs and displaced targets on Argilla, SQLModel and RealWorld. Reduce repeated router parsing on large projects.
- [ ] Examine why the entry-kind bonus can surface installation scripts ahead of application actions without suppressing legitimate standalone tools.

### HTTP workflow relevance follow-up

- [x] Evaluate README request examples and nested router resources on 43 existing and seven independent projects.
- [ ] Distinguish sibling namespaces from subordinate resources. Track displaced primary actions when promoting nested collections and documented variants.
- [ ] Investigate missing Django URL registrations, framework entry methods and exported library functions separately from ranking.

### Framework and library workflow discovery

- [x] Discover Python package APIs, Django views, explicit router registrations and decorated commands. Compare catalog coverage, top-eight hits and performance across 50 existing projects and seven additional GitHub checkouts.
- [ ] Resolve chained re-exports safely with cycle and ambiguity handling. Track view delegates separately from registered handlers. Evaluate additional framework conventions and non-Python libraries independently.
- [ ] Audit candidate precision on sampled public APIs, implicit imports and registration aliases. Group related methods for browsing, measure catalog transfer size and reduce large-project ranking cost. Test recommendation relevance with independent labels.

### Purpose and recommendation quality

- [x] Compare README example and narrative evidence against the 57-project baseline plus six fresh projects. Track displaced actions and top-three visibility.
- [ ] Address discovery gaps for runtime exports and generated wrappers. Resolve names imported twice from the same module, which now count as ambiguous. Evaluate more mixed service/library repositories and projects with sparse documentation. Check ambiguous receiver names, rank demotions and results against independent human judgments.

### Application purpose with static evidence

- [x] Infer application purpose and distinguish primary workflows from supporting actions in Flow using one opt-in, OpenAI-compatible request. Preserve the static view and provide indexed source links.
- [ ] Evaluate the purpose statements themselves against independent human summaries. Check for unsupported claims in sparse catalogs separately from workflow recall.
- [x] Measure how often relevant actions miss the shortlist, then compare coverage-aware sampling and blending of static and model results on untouched projects.

### Combined ranking follow-up

- [x] Investigate local ranking losses, add optional rank fusion and compare 71 existing catalogs plus ten pinned independent repositories.
- [x] Count static votes only with repository evidence. Compare before and after on 81 projects and validate on 30 additional pinned repositories, 12 of them labeled after freezing the final rule.
- [ ] Close the remaining top-three gap to AI on independent repositories (14 versus 17 on the final 12). Preserving the first five to seven AI picks did not improve the 99 development projects.
- [x] Add discovery for class-based routers, Flask blueprints and single-module libraries. Found labels rose from 412 to 473 across 111 repositories and from 15 to 39 of 44 on eight untouched ones. See LOG.md.
- [x] Keep large export surfaces from crowding the model shortlist. Grouped prompts offer up to 256 actions in the same budget. Offered labels rose from 421 to 443 across 111 repositories and from 23 to 26 of 34 on nine untouched ones. Top-eight picks did not clearly improve.
- [ ] Choose representatives among sibling classes with identical methods, as in stripe-python, where one of five labels is offered.
- [x] Add, edit, remove and switch between saved model endpoints in the web UI so selection benchmarks can use a faster hosted model.
- [x] Improve how the model chooses among offered workflows. Repeated runs measure response variation and a second score accepts the same task through another entry. Explaining the evidence tags raised top-eight hits from 435 to 452 of 764 labels across 158 repositories and from 63 to 69 of 117 on 20 untouched ones. See LOG.md.
- [x] Add optional voting over three model answers, off by default. Merging saved answers raised top-eight hits from 452 to 464 of 764, but one live run on the 20 untouched repositories matched single answers at 68.
- [ ] Measure voting over repeated live runs. Test reordered candidates for servers that answer identically at temperature zero.
- [x] Check the evidence tag explanation on the local Qwen model. Top-eight hits went from 188 to 196 and top-three from 108 to 121 of 343 labels across 66 repositories, with no failed answers.
- [ ] Judge task relevance independently from exact entry-file labels.
- [ ] Recheck Combined against AI on large catalogs. With grouped prompts it trails 86 to 93 on the newer 30 repositories but leads 215 to 202 on the earlier 81.
