# Codebase Explorer

The local CLI serves a React application and an index of one repository. The snapshot is the contract between the two. Only the server reads repository files.

## Refactoring checks

Compare the same checkout with unchanged configuration. Run `pnpm exec tsx scripts/snapshot.ts <root> [baseline-sha256]` to time a full index and unchanged refresh and verify the complete serialized snapshots. Run `pnpm benchmark <root> <output.json> [baseline.json]` for per-file differences.

With a running server and a warm index, use `pnpm exec tsx scripts/interaction.ts <url> include include/llama.h` for the yllama.cpp interaction sequence. Set BROWSER_CHANNEL to msedge on Windows. Compare repeated runs at the same viewport. Timing includes browser scheduling and is not a pass threshold.

## Client

- `main.tsx` shows Welcome before scanning. Choosing a project opens a workspace and mounts React Flow after indexing. Close reloads the app to discard all map and navigation state. `App.tsx` composes the workspace, shortcuts and theme.
- `api/repository.ts` reads JSON and streamed NDJSON. `state/scan.ts` installs successful snapshots. A failed refresh leaves the previous map available.
- `state/repository.ts` derives the tree, colors, search index and coverage groups once per snapshot. `state/view.ts` holds user choices. `state/history.ts` tracks navigation and camera snapshots. `state/actions.ts` implements selection, expansion and source navigation.
- Refresh retains valid selections, expanded folders, camera and history. It removes stale paths and closes source views whose analysis disappeared. Expansion sets shared across history entries keep their identity.
- `graph/` projects dependencies and builds path trees. The pure layout and routing functions in `features/map/` operate in map coordinates. For manual folds, view history retains the starting card bounds and the order of package size changes. Each layout replays only the packages whose dimensions still differ from those bounds. `features/map/fold.ts` stacks cards below the header column and computes the width change for each affected row. The left-to-right sweep in `layout.ts` applies those shifts and enforces clearance. Manual folds preserve the viewport. Presets, search reveals and repository refreshes reset this placement. React Flow renders the result. Inspector, search and source components live in neighboring feature directories.
- `style.css` determines stylesheet order. Preserve that order when moving selectors with overlapping specificity.

## Server

`server/cli.ts` owns CLI validation and the loopback listener. `routes.ts` shares pending scans and completed snapshots by canonical folder and demo mode. The CLI and Vite share the same loopback API. A workspace ID scopes source and index requests. Opening a fourth workspace evicts the least recently opened idle workspace. Reopen an evicted project from Welcome. The CLI, demo and tests call `server/indexer.ts`.

1. Discovery walks the repository in deterministic order, applies ignore rules and collects project configuration.
2. The analyzer registry selects a parser. Scheduling prioritizes large inputs on full scans. Workers run isolated parser processes with selective header recovery.
3. Analysis reads validated files, checks content hashes and reuses compatible results. Worker completion order never determines snapshot order.
4. Resolution rebuilds links against the whole inventory, including configuration and headers. A newly added target can resolve an unchanged file's import.
5. The cache publishes one complete generation. A deleted path has no entry in the next generation. Source requests independently validate the path and content hash.

## Storage boundary

`server/cache/types.ts` defines a scan-scoped reader and a bulk publish operation. The default memory implementation attaches compatibility metadata to snapshots through weak keys. Scope includes the canonical root, annotations and analyzer version. Bump the version when stored parser semantics change. Clang AST enrichment mutates definitions and bypasses caching.

The SQLite adapter stores a database per canonical root and checks the analyzer version, annotations, source hash and payload checksum. A transaction replaces changed rows and removes obsolete ones. Each scan closes its connection in a finally block. Open and publish failures fall back to memory.

## Automatic updates

Each local workspace owns one recursive filesystem watcher. Discovery provides nested ignore rules. The watcher skips excluded directories while honoring compilation inputs. The watcher batches writes with the adaptive timer described below. Each index response carries the revision captured at scan start. Later edits leave the revision ahead of the map, triggering a follow-up scan. Concurrent clients share pending scans. Live opens a workspace-scoped fetch stream at `/api/changes` using the existing request headers. The server sends the current revision on connection and pushes each subsequent revision as newline-delimited JSON. The client compares the latest notification with the revision returned by the index endpoint after each scan. Pausing aborts the stream. A dropped stream retries after one second, while an expired workspace requires reopening. After one idle minute the watcher closes, and reopening it advances the revision to catch missed changes. Session eviction and server shutdown close watchers.

### Adaptive debounce

Each batch starts with a 65 ms quiet period. Repeated notifications for one path within the first 20 ms keep that short delay. A second path or activity spanning at least 20 ms raises the delay to at least 120 ms and twice the most recent gap between events, capped at 300 ms. The delay can only grow within a batch. Unknown or structural events and batches with more than 16 distinct paths use 300 ms. Continuous changes still produce a notification after at most two seconds of scheduled waiting. Closing the watcher cancels its timer.

### Path-aware live updates

The watcher deduplicates changed paths until a scan takes the batch. Later writes accumulate separately. Only content changes to known sources can reuse an in-process inventory. The inventory stores configuration text and a monotonic timestamp in a weak map keyed by the last successful snapshot. The indexer copies the prior analysis table, replaces dirty entries, restores diagnostic order and resolves dependencies again. SQLite skips unchanged rows when the in-memory entry and stored hash agree.

Use full discovery and hash validation for startup, manual requests, interrupted watches, uncertain or structural events, changes to configuration or ignore rules, over 64 distinct paths, incomplete inventories, Clang enrichment, hard links, files of at least 2 MiB and read failures. A full check is also required on the next update once the inventory reaches five minutes of age. A completely silent missed event can remain undetected until another update or manual refresh.
### Source navigation

The drawer uses the snapshot's definitions and dependency sites to rank exact identifier matches within Python, JS/TS or native code. The shared lexical helper preserves offsets while masking ordinary comments and strings. Navigation uses the same reveal and history actions as search. This is a name lookup without compiler or runtime scope information.

The workspace references endpoint searches on demand with up to eight snapshot-verified reads in flight per query. It skips the first same-name token on indexed definition lines and returns up to 500 distinct matching lines. The client cancels obsolete queries and repeats an active lookup when a refreshed snapshot arrives.

Highlighting uses a masked copy of the current source to preserve multiline lexical context. React renders the original text with token colors only in the virtual window. Lines over 16,000 characters remain plain to bound element counts.

### Tree-sitter source colors

After a verified source read the drawer uses lexical colors until the workspace syntax endpoint returns. The endpoint validates the path and hash again, runs ast-grep's asynchronous Tree-sitter parser and walks syntax nodes in batches. It sends per-line UTF-16 spans without retaining trees or modifying the index. C/C++ headers and CUDA use the C++ grammar. JS, TS, TSX, Python and C use their respective grammars.

The browser caches token coordinates by path and content hash, evicting least recently used entries beyond eight files or 100,000 combined lines and tokens. Cached tokens never replace the source check. Failed requests, missing grammars, files above 524,288 UTF-16 units and trees above 200,000 visited nodes retain lexical colors. Individual lines above 16,000 units still render as plain text. Parser recovery, macros and embedded languages can affect token classes. Symbol lookup and reference searches still match names.

### Binding metadata

The server navigation modules extract file-local facts from Tree-sitter on demand. Occurrences carry one-based UTF-16 locations, role and a lexical scope linked to its parent. Declaration identities combine path, owner, name, role and exact location. Facts stay outside the browser snapshot and dependency index.

The drawer sends an exact name, path, content hash, line and column through the workspace API. Candidate lookup uses the snapshot to shortlist declaration files, then combines lexical bindings, indexed imports, owners, receiver types and argument counts. The reference query compares declaration identities for uses, groups by line and reports confidence. Textual candidates remain visible when parsing is unavailable. Structural resolution is heuristic and does not perform compiler type checking.

### Navigation cache and limits

Navigation reuses the indexer's C header recovery mode and built-in normalization. It parses candidate files lazily to keep the index snapshot and startup path stable. The navigation SQLite file shares the index cache directory and repository key. Entries are checksummed, subject to a size limit and capped at 256 on disk and 24 in memory. Demo sessions use memory only. Failures fall back to computation. The source drawer always checks the current content hash before displaying a file.

Facts depend on the file hash, recovery mode and schema version. Reference results depend on the exact clicked location and a digest of indexed paths, hashes, recovery choices, definitions and dependency sites. Any such change invalidates resolved lists conservatively across the repository. Unchanged files retain their individual facts. Cancelled or incomplete searches with skipped files are excluded from result caching.

Files above 1,048,576 UTF-16 units or 300,000 visited nodes skip detailed extraction. Queries spanning over 24 candidate files can use the existing declaration index. Reference searches inspect up to 48 other matching files structurally, then use labeled textual matches. The existing limit of 500 distinct reference lines remains. Macros, re-exports, complex templates, destructuring, dynamically dispatched methods and equal-arity overloads can yield uncertain or missing targets.

### Focused native reference reads

The reference scanner keeps eight verified reads in flight and processes them in snapshot order. The SQLite revision digest streams file entries in the existing format. Native reference queries still parse complete files. For inputs under 250,000 UTF-16 units the traversal skips subtrees whose normalized text lacks the queried name. Same-name declarations and ancestor scopes remain visible. Qualified occurrences trigger a complete walk of the same tree to include receiver declarations. Larger files, Python and web languages retain the original traversal. Focused requests can reuse complete facts but never write partial facts into the complete-file cache. The final reference list remains cacheable. A different symbol in a previously visited file can therefore require a new parse.

### Architecture exploration

Inspector tools build adjacency maps on demand from the current snapshot's local dependency sites. A directed multi-source breadth-first search finds a shortest continuous file path between selected file or folder boundaries. Duplicate edges prefer explicit evidence. Each step retains its original source coordinates for the drawer. The analysis is independent of map folding and viewport culling.

Impact uses a reverse breadth-first traversal seeded by all files in the selection. It excludes that subtree, counts each reachable importer once and stores a shortest explanation per file. The inspector groups by repository root and pages the results.

Cycle detection runs on demand in the inspector. Iterative Kosaraju traversal finds strongly connected components including file self-imports. The package view collapses endpoints to top-level groups, removes internal edges and retains original source evidence. These aggregate loops may use different files within a package. Choosing a member shows one shortest closed route through it, with source links for each step. Graph operations include inferred sites and use the current snapshot independently of the camera and visible map nodes.

The column navigator derives its position from the map center and existing card bounds. It uses row geometry to pan without changing selection, history, expansion state or dependency routing. Short final columns clamp the destination to the last row. The control hides in overview mode, while viewing source, and away from multi-column packages.

### On-demand semantic graph

`scripts/semantics.ts` indexes the project before calling `src/server/semantics/index.ts`. The map, watcher and reference queries do not wait for this pass. No LLM runs during analysis. Phase 10 will use one opt-in OpenAI-compatible endpoint.

The manifest reader recognizes literal CMake declarations, Node package fields and Python project scripts without evaluating builds. The Tree-sitter extractor stores per-file symbols, calls, fields and import bindings. Source positions are one-based. In JSON, use the unit path and zero-based symbol index to dereference a target. Each edge holds the source unit path and call index. A null caller means no identified enclosing function. Crossings index the edges array. These indices belong to one graph snapshot.

A separate SQLite database in the index cache directory stores per-file results by path, extraction version, content hash and recovery configuration. Disable both caches with EXPLORER_CACHE=off. On the next invocation the analyzer reuses unchanged units, removes deleted paths, reads manifests again and rebuilds links and component groups globally. A failed cache open falls back to fresh extraction.

Primary matches use import bindings, scope, arity and native declaration evidence up to two include hops. For unresolved native calls, a second pass follows header paths with cycle detection and simple single inheritance. It requires a visible declaration or body and a unique compatible implementation. These links are probable. Ambiguous and previously linked calls bypass this pass. Dynamic dispatch, shadowing, macro expansion, templates and build configuration can change the result. Interface evidence includes naming conventions and actual cross-package references. Groups are suggestions from weighted calls and imports, with no semantic names or runtime guarantees.

Receiver facts track declarations, simple aliases, casts and construction in lexical scopes. Lookup uses visible methods, inherited fields, Python self and super, and imported classes. Cache version 9 records named C++ lambdas, callable signatures, literal arguments, macro aliases and shadowing evidence. Local lambdas are excluded from global name lookup. Callable fields require a unique visible operator body after checking argument counts, defaults and limited string literal evidence. New links are probable. Multiple inheritance, implicit conversions, runtime dispatch and complex expressions remain limitations.

Each edge has one category. Internal includes linked calls, ambiguous project matches and visible implementation candidates with matching owner. Macro evidence includes definitions, direct aliases, standard assertions and macros active at every indexed inclusion of a fragment. External evidence includes selected runtime built-ins, recognized imports and native intrinsics with relevant headers. Remaining calls are unknown. Classification is heuristic, especially for conditional macros and dynamic languages. The internal denominator depends on discovery and excludes unknowns. Use allCallLinkRate for overall progress. The CLI and JSON expose both rates as fractions in callCoverage.

## Phase 10 — Explanations

The inspector explicitly initiates discovery and sharing through POST /api/explain. Server-side configuration keeps credentials out of browser state. settings.ts resolves environment variables first, then the selected entry of the list maintained by the configure, activate, default and remove actions. The app reads the active entry and the purpose benchmark reads the default one. Responses report only whether a key exists. Connection errors that the settings can fix mention settingsName from src/intelligence.ts, and AiError.tsx then offers a button that opens the dialog. state/endpoint.ts tells open AI panels to drop the previous destination and results after a change. The server checks workspace freshness and endpoint/model selection, streams NDJSON progress and cancels on disconnect. Static exploration runs independently of the model.

The planner uses indexed imports for component sampling and verifies source hashes. Evidence is bounded to 9,000 serialized UTF-8 bytes and the user message to 12,000. Hierarchical requests use child summaries as hypotheses. The server validates citation IDs and supplies the original excerpts and locations. A repository explanation samples two branches at most.

Per-project SQLite storage keeps up to 512 validated summaries with citation indices and checksums. Keys cover endpoint, model, instructions, schema, prompt, included source hashes and child fingerprints. Changed inputs invalidate dependent ancestors while independent branches remain reusable. Regenerate bypasses reuse.

## Adaptive analysis (10.6)

Only adaptive modes request the semantic graph. The planner in src/server/intelligence/adaptive.ts uses package buckets up to two directory levels relative to the selection. Local README path mentions, entry points, build metadata, public interfaces, import degree, semantic clusters and resolved crossings contribute to ranking. Tests and vendored paths are deprioritized as anchors. Directory groups differ from Phase 9 semantic clusters. The eligible denominator counts candidate buckets after filtering. Files with evidence counts distinct source paths across prompts, including cache hits.

The path walker follows up to four in-scope resolved links, avoids cycles and uses the verified call site and terminal definition. Missing links fall back to a representative function when possible. Each package has at most four anchors. Synthesis combines at most four child summaries at a time with validated descendant citations within a bounded context. Only validated summary payloads persist. Static planning runs again on a cache hit.

The React workspace owns the active adaptive request. The inspector can remount without ending it. Control messages use the workspace and active job ID. The scheduler checks pause between steps, prioritizes matching pending subtrees and restores canonical child order for prompts and cache keys. Focus never adds files. Disconnect and snapshot changes cancel work. No autonomous model requests are scheduled after the session.

### Entry loop selection

After adaptive planning, loops.ts checks indexed entry files in the selected anchors. It aligns semantic call locations with Tree-sitter nodes and ranks loops by distinct resolved or probable targets, requiring at least two. At most ten source lines from one candidate are passed up each branch, preferring the first eligible child in canonical plan order. This is a bounded sample, not a control-flow graph. Additional evidence is folded into the existing prompts and participates in their cache keys. When the same resolved caller and destination occur both before and inside a loop, prefer the in-loop call site. The semantic graph and number of generation steps remain unchanged. Unsupported parses fall back to the original plan.

## Architecture view

The workspace exposes a read-only overview lookup and a lazy guide endpoint. The guide derives a compact response from Phase 9 semantics and README text, memoized for the indexed snapshot. Components use source-based role hints with a fallback to the first two directory levels. A file belongs to one group. Interactions preserve direction and separate resolved calls, probable calls, imports and inferred dependencies. Representative examples link to source and destination. Structural observations remain separate from sampled model interpretations.

Completed repository explanations persist a compact overview in the summary cache, including model name, text and citation locations. Its key separates demo and project scopes and fingerprints file paths, indexed source hashes and dependency sites. Changing indexed code invalidates the overview. Tree-only text edits with unchanged paths do not change this key. EXPLORER_CACHE=off disables persistence. The startup lookup is read-only and never discovers or calls a model. An explicit view choice takes precedence over a late lookup.

## Flow view

The workspace GET /api/flow accepts an indexed path, symbol index and source hash. The server verifies source before parsing the chosen function with the same grammar selection and normalization as semantic extraction. Syntax supplies enclosing control scopes, source expressions and callback boundaries. The semantic graph supplies call confidence and targets matched by source position. Named nested functions are separate scopes. The frontend preserves the caller stack during view changes, truncates recursive navigation to the existing frame and resets on snapshot changes.

Architecture and Flow share concurrent semantic work per snapshot. After linking, the full graph is weakly referenced and Flow retains a location lookup for that snapshot. The POST /api/explain step option uses the existing sharing, cancellation and cache mechanisms. The server reconstructs step evidence from verified caller and target lines, including nearby guards and exits. The model cannot set navigable targets. It returns evidence IDs checked against the prepared context.

## Shared discovery

Discovery runs on the server as part of the snapshot guide. Architecture and Flow consume the same projection. Indexed Python and JS/TS sources are hash checked before inspection. Python script declarations are read from project manifests.

The discovery modules rank entry declarations, join normalized client and router paths, and follow a bounded sample of linked calls. The catalog shows up to 16 locations per workflow with separate caller and target evidence. Nested calls may belong to callbacks. These samples are neither exhaustive nor runtime traces. HTTP inference supports simple literal Python decorators, router mounts and common JS/TS request shapes. The SSE hint is based on client source.

Architecture and Flow share workflow indices only within the current snapshot. A workflow interpretation request includes an index and an indexed definition. The server checks their correspondence, reconstructs evidence under a 9,000-byte context budget and validates citation IDs. Suggested names and groupings remain interpretation text.

## Workflow prioritization

The guide preserves its original workflow indices, appends up to 64 distinct cross-file operation definitions and ranks references to those records separately. Operations retain a call site and the original resolution confidence. Static ranking uses declared launchers, client evidence, exact README mentions, description terms, file breadth and shared calls normalized within each repository. It discounts overlapping samples and repeated resources. Capability names are display labels and do not contribute to the score. Capability labels use rules and resource or directory fallback. Recommendations and operations are heuristic.

The curate action on /api/explain requires explicit consent, matching endpoint, model and catalog fingerprint. One request contains a bounded purpose excerpt and at most 128 rows, or 256 grouped rows for large catalogs, with unique workflow keys, file locations, entry kind, an optional route, README mention and structural counts. The reading plan depends on client/handler evidence or operation reuse across entry paths. The server maps exact keys back to indexed locations and discards numeric positions, duplicates and unoffered keys. Static recommendations get first access to the budget. The summary cache keys the prompt, instructions, endpoint and model. With votes set to 3 it sends the same request three times in parallel, caches each answer and merges the valid ones in votes.ts by reciprocal position. The first answer shares its cache entry with single requests. Ranking allows up to 16,384 output tokens, since reasoning models spend part of the limit before answering. Other explanations retain the default of 2,048. Labels and reasons remain model interpretations. The alternative ranking stays local to Flow.

The discovery layer checks Python script declarations against both modules and package initializers and recognizes an indexed default Node index.js when main and exports are absent. annotateInterfaces adds ranking hints from root package targets, explicit exports and native header prototypes. Prototype names can collide, so this evidence never creates call edges. The ranker considers direct API density, distinct caller reach, README evidence, resource depth, overlap and repeated families. Existing candidate collection and sampling have their own heuristics. Benchmark paths and expected lines live under scripts and are never read by the server.

Python files with route-like decorators use the existing Python grammar to find decorated functions and literal first arguments. The indexed definition must agree with the AST line. Empty paths are displayed as / relative to the router. The ranker uses distinct receiver and callee pairs in handlers without linked or client evidence, with diminishing returns, and a small preference for HTTP GET and POST. These calls never create graph edges. Selection discounts repeated normalized titles, file concentration, repeated resource and method combinations in sparse routes, and repeated internal operations. Matched clients retain their existing structural evidence. Capability labels do not feed back into scoring. The new evaluation set is kept under scripts/action-projects.json.

Action groups are derived from indexed workflows. Route comparisons require the same source file, router variable and enclosing definition. Path placeholders preserve type and position. A POST and DELETE can pair on a named child of a member, PUT and PATCH on the same route, or inverse verbs on sibling routes using the same method. Commands and internal operations require the same file, entry kind, matching subject tokens and one complementary verb. Repeated bindings are left separate. No inference changes call edges. Static ranking removes peers from the pool after choosing a representative, leaving space for other recommendations. Validated AI suggestions retain model order and can yield fewer cards. Related actions come from the local catalog and can include workflows outside the model shortlist.

markRouteTopics inspects up to 32 lines and 2,000 characters of local README prose from the description anchor, stopping at the next heading or fenced block. It compares tokens of the handler title with the complete resource name in its source filename or containing folder, using simple plural normalization. It requires independent paragraphs or both GET and POST on the same router in the same file. Counts and a paired-method flag reach ranking. No new prose is sent to the model. Client matches already have their own evidence. For unmatched relative roots, repeated mentions saturate at two and same-file diversity penalties limit repetition.

### Resource-first workflow discovery

Server discovery resolves literal Python router prefixes through imports and nested registration in mounts.ts. Ambiguous or dynamic paths can remain partial. resources.ts profiles related HTTP operations using route scopes, collection and item shapes, action families, cross-resource references and README evidence. ranking.ts chooses a representative action within each eligible group and compares groups with a penalty for repeated resources. Strong multi-client evidence and unprofiled workflows retain conventional scoring. Flow exposes the resource and route evidence. Benchmark manifests are evaluation inputs only.

Resource profiling recognizes sibling collection roots in a common router scope and records exact README endpoint evidence as a boolean. Explicit request verbs must match. Ambiguous mounts get no example credit. Ranking discounts operational endpoints and limits the extra multi-client resource weight to the first selected representative. Evaluation labels live under scripts/ and are never loaded by discovery.

### Python registration and library discovery

Server guide construction appends evidence from python-entries.ts after router mounting. Mounts and entry discovery share the local import resolver in python-imports.ts. It resolves aliases and relative imports against unambiguous indexed modules. Python source is parsed statically. No repository modules run. URL-pattern and API registrations point to handlers without inferring HTTP verbs or claiming resolved client matches. Class views point to class definitions. Decorated commands are distinct from manifest launchers. The library pass reads root package imports, literal __all__ lists and README imports. It identifies callable definitions and public methods including __call__, retaining the final definition for overloads. Candidates deduplicate by path and line against declared roots. Ranking discounts repeated methods from one class, secondary commands and example code in repositories with library evidence. Benchmark labels are separate from production discovery.

python-modules.ts parses modules on demand and answers questions about names. It follows re-export chains through package initializers, including TYPE_CHECKING and try blocks, and stops at cycles, external modules and names offered by two star imports. It also resolves base classes, module-level instances and attributes that construct another repository class. python-entries.ts turns those answers into catalog entries: public methods with up to three levels of inherited methods, exported instances and attribute clients such as messages.create. Resource and view classes registered with add_resource, add_url_rule or a route decorator yield one entry per HTTP method.

roots.ts reads Flask route decorators only in files that import Flask or Quart, and accepts route handlers declared as methods. mounts.ts applies register_blueprint prefixes, which replace the blueprint's own prefix. overviewPath prefers README.md and falls back to README.rst for both descriptions and import evidence. Runtime exports, including __getattr__ delegation and generated wrappers, are out of reach of this static pass.

### Purpose evidence for static ranking

During guide construction, markDocumented calls markPurpose on the existing bounded README. It splits example code from narrative text, tracks simple constructor bindings within example blocks and compares call names with API symbols or handler verb and object pairs. Repeated early concepts can corroborate a named endpoint or exported interface. Workflow.purposeSignal holds one evidence category. The analysis adds no source snippets to model prompts. The ranker uses class and method names for libraries and discounts example trees more strongly there. Service routers and non-Python executables outside example trees suppress inferred package boosts so supporting packages do not dominate application views. This is heuristic evidence, never proof of execution.

### Static evidence for AI purpose inference

Flow's opt-in comparison uses the configured OpenAI-compatible chat completions endpoint. Shortlisting in shortlist.ts starts with the static recommendations. Remaining candidates compete on documentation, API usage, linked clients and handler evidence with diminishing priority for repeated file/resource pairs. A 13,700-byte row budget and a limit of 128 plain or 256 grouped rows bound each request. Each row contains a request-local key, indexed title, shortened source location, kind, linked-call count, documentation signals and any known HTTP route. The model also sees up to 300 characters of the README description. Neither file contents nor benchmark labels are added. Names and descriptions are still sensitive. The existing destination and model confirmation applies.

When the plain rows would overflow, shortlist.ts returns groups that name a file, or a file and class, once. curate.ts then sends groupedSystem, which differs from the normal instructions only in describing that format. Keys still map to original catalog indices, and aliased routes to one handler share a key. purpose-plan.ts keeps the instructions, response schema and validation. The instructions explain the static evidence tags, so tag names in shortlist.ts and that text must change together.

A single structured response describes the inferred application purpose, selects primary workflow keys with reasons and optionally identifies two supporting actions. Validation checks the purpose and reasons, maps only offered keys and deduplicates primary and supporting results. Names, source locations, capabilities and action groups come from the index. Purpose and reasons remain model interpretations. The catalog key includes the prompt and mapped indices so changing the catalog resets the view. The per-workspace model cache keys responses by system instructions, payload, endpoint and model. Reopening a cached answer revalidates the bindings. A failed request leaves static recommendations available.

scripts/workflow-projects.ts shares the pinned repository sets between static and purpose evaluations. scripts/purpose-benchmark.ts replays captured catalogs and model plans offline. Only its explicit --live mode sends the ordinary consented payload to the configured service. Keep generated guide and plan snapshots private, since they include repository-specific metadata.

### Combined workflow ranking

After validation, curate computes a third list from the static and model picks locally. combined.ts uses reciprocal rank fusion over the two eight-card lists. Each catalog index receives at most one vote per list, 1 / (8 + one-based position). A static vote counts only when the repository supports the action: a README example or named endpoint, a documented non-administrative resource, or, in applications only, a declared command, launcher or matched client. Static picks without that support score zero and only fill slots the model left open. hasApplicationEntry separates applications from libraries. For a candidate in just one list, add half a midpoint vote (1/24) once if it shares a caller file with a consensus entry or both are client-matched routes with the same mounted resource key. This signal reflects structural proximity and does not establish runtime order. Bonuses cannot cascade. Model order breaks score ties. Shared cards use the model rationale. Existing action-group membership removes duplicates and preserves alternatives. Flow displays both original positions where available and hides redundant supporting cards. No additional inference or automatic sharing occurs.
