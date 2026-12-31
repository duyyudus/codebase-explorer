# Phase 2.5 · yllama.cpp

Compared the original Phase 2 analyzer and Phase 2.5 on the same clean checkout of `5a76ebf81058426ebec4eb6fe8f44b718f7ed0d2`. Both saw 4,998 files. The existing build/compile_commands.json supplied 435 local translation-unit entries. Its Git blob ID was b06167ab241aee73e764e1d76d6452e80a4268cb. No build commands ran.

## Results for the original supported files

| Measure | Before | After |
|---|---:|---:|
| Supported files | 2,532 | 2,532 |
| Parsed cleanly, including recovery | 2,199 | 2,353 |
| Clean share | 86.8% | 92.9% |
| Partial with results | 319 | 179 |
| Partial without results | 13 | 0 |
| Skipped | 1 | 0 |
| Parser diagnostics | 9,173 | 5,288 |
| Import and include records | 14,784 | 15,182 |
| Declaration and definition records | 55,417 | 65,138 |
| Local links excluding suffix inference | 5,501 | 6,073 |
| Links inferred from unique path suffixes | 0 | 620 |

The 13 previously empty files yielded 289 includes and 3,245 declaration or definition records. Three parsed cleanly after recovery. The other ten retain diagnostics. All previous edge keys (source, line, column, destination) survived. No previously clean file regressed and no file lost import count. Per-file analysis hashes were unchanged for Python, JavaScript and TypeScript.

The 95% target remains unmet. Normalization produced usable syntax trees, but parser success cannot establish compiler correctness. Counts can include declarations, repeated prototypes and conditional branches. Two files had fewer definition records. Spot checks found attributes and macro invocations misidentified as declarations by the older parser. There is no compiler ground truth for all recovered symbols.

## Full Phase 2.5 scan

CUDA adds 314 supported files, 289 clean after retries and 25 partial. Across 2,846 supported files, 2,642 parsed cleanly (227 after recovery), 204 were partial with results, and none were skipped or partial without results. Another 2,152 files are tree only. Of 7,230 local links, 633 are inferred. Forty includes were ambiguous and left unlinked.

| Language | Supported | Partial |
|---|---:|---:|
| C++ | 984 | 94 |
| C/C++ headers | 376 | 56 |
| C | 110 | 29 |
| CUDA | 314 | 25 |
| Python | 275 | 0 |
| JavaScript | 25 | 0 |
| TypeScript | 762 | 0 |

Index construction took 36.9 seconds before and 78.9 seconds after. These are single local runs with different workloads, including the added CUDA files and a previously skipped 4 MiB header. Timing excludes UI rendering and report generation. A running server reuses the snapshot on reload. Use **Refresh index** after edits.

## Repeat the comparison

Run from Codebase Explorer. The optional third argument is the previous report. Save reports outside the indexed tree or in an ignored folder. Reports contain relative filenames and link locations.

```powershell
New-Item -ItemType Directory -Force .benchmarks
pnpm benchmark ../yllama.cpp .benchmarks/current.json
pnpm benchmark ../yllama.cpp .benchmarks/next.json current.json
```

The script rejects a changed file inventory. Verify the Git revision and build database separately when comparing results. The original captures are kept locally under .benchmarks/ and excluded from version control.

## Parser worker sweep

Windows, Ryzen 7 7800X3D, 8 cores, 16 logical processors, 31.4 GiB usable RAM, Node 24.19.0. The clean yllama.cpp checkout at 5a76ebf81 had 4,998 files and 7,230 resolved sites. All 12 snapshots matched the serial SHA-256 digest recorded in LOG.md.

| Workers | Run 1 s | Run 2 s | Mean s | Peak GiB | Mean CPU |
|---:|---:|---:|---:|---:|---:|
| 2 | 54.624 | 51.687 | 53.16 | 2.48 | 11.7% |
| 4 | 37.912 | 33.087 | 35.50 | 2.74 | 19.3% |
| 6 | 28.463 | 27.891 | 28.18 | 3.50 | 25.0% |
| 8 | 24.591 | 24.284 | 24.44 | 3.88 | 30.8% |
| 12 | 21.604 | 21.032 | 21.32 | 4.55 | 38.5% |
| 16 | 20.804 | 20.969 | 20.89 | 5.22 | 42.5% |

Each full index used a fresh Node process without a previous snapshot. Runs were sequential in the order 8, 2, 16, 4, 12, 6 and then reversed. The OS file cache was left intact. Wall time covers indexRepository including parser startup, excluding CLI startup and snapshot hashing. CPU is the average fraction of all 16 logical processors used by the indexer and its parser children, calculated from CPU seconds divided by elapsed seconds and logical processor count. Memory is the largest simultaneous sum of working sets sampled about every 50 ms across both runs. Shared pages can count more than once and brief spikes can be missed.

For this workstation, use 12 workers for a full scan. It is the smallest tested count within 10% of the fastest mean. Relative to six, it saved 6.86 seconds with about 1.05 GiB more peak working set. Moving from 12 to 16 saved just 0.43 seconds at a cost of another 0.67 GiB. Two runs cannot establish a precise advantage at that margin. The scheduling experiments below supersede the original automatic worker cap.

Run from the project root in PowerShell 7 with Node 24 and installed dependencies.

```powershell
./scripts/workers.ps1 -Root ../yllama.cpp
pnpm explore ../yllama.cpp --workers=12
```

## Scheduling large files

The same fork and workstation were used for all runs. The former queue assigned files in discovery order as workers became free. With 16 workers the final file started at 8.84 s. All but one worker had finished at 10.25 s. The last worker, parsing vendor/miniaudio/miniaudio.h, finished at 19.62 s. That left a single active parser for 9.37 s. Reading and hashing accounted for 9.18 aggregate worker-seconds across 155.81 aggregate worker-seconds of file processing. The remainder includes parser startup, IPC and recovery.

| Workers | Queue | Index time | Average CPU | Peak working set |
|---:|---|---:|---:|---:|
| 12 | Discovery order | 21.53 s | 36.3% | 4.71 GiB |
| 12 | Largest first | 16.11 s | 52.8% | 5.72 GiB |
| 12 | At least 2 MiB first | 14.89 s | 52.5% | 5.56 GiB |
| 16 | Discovery order | 19.81 s | 43.2% | 5.19 GiB |
| 16 | Largest first | 17.85 s | 52.5% | 6.25 GiB |
| 16 | At least 2 MiB first | 15.87 s | 55.0% | 5.98 GiB |

Discovery and largest-first rows are single instrumented runs. The adopted queue uses mean time and CPU and maximum peak memory from two runs per count in opposite order. The earlier 42.5% figure came from the separate two-pass sweep above. Every snapshot matched the serial digest. These results are specific to this checkout and machine.

With 12 workers the header began at 0.19 s both times and ran alone for 3.67–3.82 s at the end. A single file still belongs to one parser. The new policy uses more memory than discovery order because the large header now overlaps other jobs. The 2 MiB threshold is a heuristic. Refresh skips size probing when reusing a compatible snapshot.

To save local per-file timings in PowerShell 7, create a trace folder and run a single pass. Each count writes one JSON file containing relative paths and timestamps in milliseconds. Reusing a count overwrites its trace.

```powershell
New-Item -ItemType Directory -Force .benchmarks/trace | Out-Null
$env:EXPLORER_TRACE_DIR = '.benchmarks/trace'
./scripts/workers.ps1 -Root ../yllama.cpp -Counts 12,16
Remove-Item Env:EXPLORER_TRACE_DIR
```

## Recovery pass costs

On yllama.cpp at 5a76ebf81, 431 of 1,784 native sources entered recovery. Only 23 ran all four parse candidates. The timing trace described above now includes a passes array from parser children. Each entry records a repository-relative path, pass name, start in epoch milliseconds, elapsed milliseconds, process CPU milliseconds and, for parser passes, diagnostics and definitions. Parse times include traversing the tree and extracting results. Normalization and literal include scanning are separate. Timings exclude reading the file, IPC and queueing.

Two full scans per worker count used sequential recovery within each file. The repository column sums elapsed seconds across concurrent workers, averaged across the two 12-worker scans. It exceeds wall time because files overlap.

| Pass | Calls per scan | Repository worker-seconds | miniaudio.h at 12 workers, seconds | miniaudio.h at 16 workers, seconds |
|---|---:|---:|---:|---:|
| Original C++ | 1,674 | 47.585 | 4.147 | 5.043 |
| Original C | 110 | 6.230 | — | — |
| Normalize source | 431 | 2.034 | 0.262 | 0.304 |
| Reparse after macro and attribute normalization | 230 | 25.121 | 4.543 | 4.643 |
| Reparse normalized CUDA | 98 | 3.015 | — | — |
| C grammar on original header | 56 | 5.546 | 3.295 | 2.727 |
| C grammar on normalized header | 23 | 3.858 | 2.502 | 2.413 |
| Recover literal includes | 431 | 0.437 | 0.052 | 0.045 |

### Full-repository experiment

A temporary prototype changed only vendor/miniaudio/miniaudio.h. After its initial C++ parse failed, the parent normalized the source. The original worker parsed the normalized C++ and the next two available workers took the C candidates ahead of ordinary queued files. We compared results in the existing order and merged include evidence as before. The C++ retry won with 1,051 diagnostics and 4,625 definitions. The original and normalized C candidates had 4,639 and 1,546 diagnostics respectively.

| Pool | Recovery | Runs in seconds | Mean seconds | Mean CPU | Mean CPU seconds | Peak GiB |
|---:|---|---|---:|---:|---:|---:|
| 12 | Sequential | 16.105, 16.459 | 16.28 | 50.6% | 131.71 | 5.92 |
| 12 | Split | 12.812, 12.666 | 12.74 | 66.6% | 135.57 | 5.97 |
| 16 | Sequential | 17.441, 16.542 | 16.99 | 52.1% | 141.49 | 5.93 |
| 16 | Split | 11.498, 11.489 | 11.49 | 78.6% | 144.60 | 6.33 |

The second round reversed the order. All eight full snapshots matched the serial SHA-256 digest. CPU and memory use the worker sweep methodology. The split runs include additional IPC and parent-side preparation. Only the sequential runs logged pass timings for this header. These are end-to-end indexing measurements on one fork with two samples per variant.

The measured savings justify testing a bounded scheduler for unusually expensive headers. Do not assume all retries are needed on other headers. Sequential recovery can stop early. Keep the original selection order, cap speculative work and fall back to local parsing if no worker can accept a job. The prototype required other workers to still be drawing from the queue. It was removed after measurement. The normal trace command reproduces the sequential measurements.

## Selective recovery in the indexer

Measured on yllama.cpp at 5a76ebf81 on the same Windows workstation. Both modes use the existing file pool, prioritize large files and trace native passes. Sequential mode disables only within-header parallel recovery. Two rounds used fresh Node processes and reversed both mode and worker order. CPU is mean process-tree utilization across all 16 logical processors. Memory is the highest sampled sum of working sets across the two runs. Shared pages can count more than once.

| Workers | Recovery | A seconds | B seconds | Mean seconds | Average CPU | Peak GiB |
|---:|---|---:|---:|---:|---:|---:|
| 12 | Sequential | 16.453 | 15.633 | 16.04 | 51.3% | 5.67 |
| 12 | Selective | 12.936 | 12.711 | 12.82 | 66.4% | 5.80 |
| 16 | Sequential | 16.481 | 16.991 | 16.74 | 53.4% | 6.37 |
| 16 | Selective | 11.564 | 11.804 | 11.68 | 78.2% | 6.51 |

All eight serialized snapshots matched the original serial digest, including the same 7,230 sites. All four selective traces show overlapping normalized C++, original C and normalized C passes for vendor/miniaudio/miniaudio.h. Results are evaluated in serial order. A clean result skips further scoring, though helpers already parsing may finish unused work.

For the 16-thread test machine, the 12-worker default saves 3.22 s over sequential recovery. Using 16 instead saves another 1.14 s at higher CPU and memory cost. These are full scans of one checkout. Small repositories and unchanged refreshes may see no gain.

Run from the project root in PowerShell 7. Each invocation writes trace files by worker count, so use separate directories for each round and mode.

```powershell
foreach ($mode in 'serialA','parallelA','parallelB','serialB') {
    $counts = if ($mode.EndsWith('A')) { @(12,16) } else { @(16,12) }
    $dir = ".benchmarks/selective-$mode"
    New-Item -ItemType Directory -Force $dir | Out-Null
    $env:EXPLORER_TRACE_DIR = $dir
    $serial = $mode.StartsWith('serial')
    ./scripts/workers.ps1 -Root ../yllama.cpp -Counts $counts -SerialRecovery:$serial |
        Tee-Object -FilePath "$dir/runs.jsonl"
}
Remove-Item Env:EXPLORER_TRACE_DIR
```

## Phase 4.5 regression check

Compared 30886fc with the refactored app on the same local yllama.cpp checkout at 5a76ebf81. Used default worker settings. Measurements are elapsed milliseconds. Full runs start a new indexer process with no previous snapshot. OS file caches were not flushed.

| Operation | Before | After |
| --- | ---: | ---: |
| Full scan, benchmark script | 12,995 | 11,533 |
| Full scan, snapshot script | 12,929 | 11,722 |
| Unchanged refresh, snapshot script | 909 | 787 |
| Warm map ready | 358 | 326 |
| Select include | 110 | 61 |
| All files | 229 | 200 |
| Search include/llama.h | 250 | 232 |
| Reveal file | 66 | 50 |
| Source | 81 | 81 |
| Back | 33 | 33 |

Browser values are medians of three Edge runs at 1440 × 900 against a warm server. Excluded the fresh server's initial scan. Selection had a 904 ms outlier before refactoring. Treat these small samples as regression checks. They cannot establish a repeatable speedup.

Full scans and unchanged refreshes produced the same serialized snapshot SHA-256, `3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8`. All 4,998 files, 67,114 definitions and 7,230 links matched, including 633 inferred links. Both maps displayed 178 rows and 118 edges after All files with include selected.

At an eight-column layout, expanding common and then src preserved the src anchor and shifted common right by 316 px. Refreshing with common expanded and include selected retained the camera transform, selection, 18 visible edges and expanded package. See [reproduction steps](ARCHITECTURE.md#refactoring-checks).

## Phase 5 persistent indexing

Used yllama.cpp 5a76ebf81, Node 24.19 and default concurrency. Ran `pnpm exec tsx scripts/snapshot.ts ../yllama.cpp` at 32a7dea, then four separate processes with the same command plus the expected hash and `--persistent`, pointing EXPLORER_CACHE_DIR to an initially empty directory. Times exclude launching Node and computing the final digest. OS caches were left intact.

| Case | Elapsed ms | Reused files |
| --- | ---: | ---: |
| Baseline full | 12,703 | 0 |
| Baseline memory refresh | 908 | 2,846 |
| Empty SQLite cache | 13,136 | 0 |
| Process restarts | 1,519 / 1,559 / 1,564 | 2,846 |
| Unchanged refreshes | 915 / 1,007 / 903 / 899 | 2,846 |

All snapshots matched `3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8`. Median restart was 1,559 ms and median refresh was 909 ms. The database occupied 15,253,504 bytes. Initial population cost 433 ms more than the single baseline run. Timing differences of that size may include run-to-run noise.

### Watched map validation

The production CLI opened the fork using a populated SQLite cache in 1,863 ms from shortcut click to the first badge. The All files view retained 178 mounted rows and 118 visible edges with include selected. On a disposable copy of all 4,998 indexed files, adding include/phase5-probe.h appeared on the map after 2,887 ms. Deleting it took 1,854 ms to appear. Both preserved the selection of include/llama.h and the exact camera transform. These are individual end-to-end measurements including debounce, polling, scanning and rendering. No files were changed in the fork.

## Phase 5.4 single-file edits

Compared the Phase 5.3 full-refresh path at ff3d8ec (with progress forwarded to the timer) and Phase 5.4 using Node 24.19 on Windows. Run `pnpm exec tsx scripts/live-edit.ts ../yllama.cpp` to exercise the local HTTP routes and real filesystem watcher. The script copies the 4,998 indexed files and rebases the build compilation database into a temporary project. The initial snapshot matched the original fork at 5a76ebf81, including its 7,230 links.

Each iteration rewrites src/llama.cpp in place with a different function appended. Every automatic result matched the serialized SHA-256 of the following full manual refresh. One warm-up and five measured edits were run per version. The warm-up included directory events from the fresh copy and used full validation on both versions (1,272 and 1,258 ms). The readings below cover the five subsequent edits.

| Metric | Before | After |
| --- | ---: | ---: |
| Indexing ms | 1,245 / 1,229 / 1,237 / 1,266 / 1,218 | 203 / 195 / 204 / 197 / 190 |
| Median indexing ms | 1,237 | 197 |
| Median save through HTTP response ms | 1,656 | 617 |
| Source files read and hashed | 2,846 | 1 |
| Sources parsed | 1 | 1 |

Indexing runs from discovery through cache publication. The HTTP measurement also includes the save, debounce, 40 ms benchmark polling, transfer and snapshot digest. The browser polls once per second and renders the graph separately. These numbers describe direct writes to this file. Rename-based saves take the full path. A diagnostic rerun on the final build also matched every snapshot and measured a median of 185 ms for indexing.

## Phase 5.5 browser latency

Compared the production build at 1a1fe5c with the push build on Windows in headless Edge at 1440 × 1000. Each run started with a fresh temporary copy of yllama.cpp 5a76ebf81 whose initial snapshot matched the fork. After one warm-up, ten direct saves prepended distinct functions to src/llama.cpp. The same sequence of delays between saves sampled different points in the old one-second polling cycle.

| Measurement in milliseconds | Polling | Push |
| --- | ---: | ---: |
| Median save to visible definition | 1,112 | 656 |
| Observed range | 681–1,550 | 624–718 |
| Median save to index request | 768 | 312 |
| Median server indexing | 183 | 182 |

The end-to-end timer starts before writing the file. It stops after the new definition is visible and hit-testable in the inspector and two animation frames have passed. This approximates a rendered update in a headless browser. All edits read and parsed one source file. The 300 ms debounce stayed unchanged. Measured changes requests across the browser run fell from 16 to one persistent stream.

Polling samples in ms were 1265, 771, 1070, 1500, 848, 1154, 1550, 961, 1344, 681. Push samples were 645, 668, 639, 668, 718, 655, 642, 699, 624, 657. These timings apply to this machine and workload.

Run `pnpm build` and `pnpm exec tsx scripts/live-edit.ts ../yllama.cpp src/llama.cpp --browser` with BROWSER_CHANNEL set to msedge. For the historical comparison, use the same browser harness with the Phase 5.4 app and server. Omitting --browser runs the API comparison against full refreshes.

## Phase 5.6 adaptive debounce

Compared the fixed 300 ms timer at 185d0e1 with the adaptive timer using the same extended browser harness, production UI and yllama.cpp 5a76ebf81. Each version ran on a fresh temporary copy of the 4,998 indexed files. Headless Edge used a 1440 × 1000 viewport. One warm-up per scenario was excluded from each set of ten measurements.

For single edits the harness prepended a distinct function to src/llama.cpp. For each burst it first modified the eleven alphabetically earliest other .cpp files in src, waiting 25 ms after each completed write, then updated src/llama.cpp. The writes spanned about 340 ms including timers and I/O. End-to-end timing starts just before the first write and ends when the new definition is visible and hit-testable in the inspector plus two animation frames. The last-write measurements start immediately before writing src/llama.cpp.

| Median in milliseconds | Fixed | Adaptive |
| --- | ---: | ---: |
| Single edit to visible definition | 649 | 412.5 |
| Single edit to index request | 310 | 78 |
| Single edit indexing | 182.5 | 174 |
| Burst from first write to visible definition | 1,645.5 | 1,443 |
| Burst from last write to visible definition | 1,306 | 1,101 |
| Burst from last write to index request | 310.5 | 125.5 |
| Burst indexing | 851 | 818.5 |

Each run used one push stream. Each scenario triggered 11 scans including its warm-up. Every measured single edit read and parsed one source and every burst read and parsed 12. Both final snapshots matched a forced full refresh and each other (SHA-256 `7b6b6b3a6124e41479c45a0a0a5fcfec9425f5f118f02fa592abf693de71e07b`). The measured indexing variation is independent of the timer. A gap longer than the current delay can split a slower burst. Rename-based saves and high-volume events retain the conservative delay.

Single-edit samples in ms were 653, 698, 642, 630, 682, 796, 645, 619, 624, 688 before and 409, 463, 416, 396, 426, 403, 525, 442, 387, 399 after. Burst samples from the first write were 1645, 1612, 1605, 1649, 1657, 2094, 1626, 1646, 1681, 1643 before and 1503, 1424, 1448, 1424, 1448, 1437, 1441, 1445, 1446, 1410 after.

Run `pnpm build` and `pnpm exec tsx scripts/live-edit.ts ../yllama.cpp src/llama.cpp --browser --bursts` with BROWSER_CHANNEL set to msedge. To reproduce the baseline, run the same harness with the Phase 5.5 server.

## Phase 6 code navigation

Windows, yllama.cpp at 5a76ebf81, Edge at 1440 × 900, production builds. One before/after observation with the same cached index and interaction scenario. Timings include normal run-to-run variation and different server warmup states.

| Operation | Before (ms) | Phase 6 (ms) |
| --- | ---: | ---: |
| Persistent startup | 1494 | 1560 |
| Unchanged refresh | 884 | 929 |
| Map ready | 2579 | 1474 |
| Select include | 57 | 84 |
| All files | 66 | 83 |
| Search | 220 | 223 |
| Reveal | 47 | 42 |
| Open include/llama.h | 81 | 98 |
| Back | 33 | 33 |

Both runs reused 2,846 entries, parsed zero files and matched snapshot 3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8 on startup and refresh. All files rendered 178 rows and 118 edges in both runs. The initial source view added 38 DOM nodes and took 17 ms longer in this sample.

With the fork suggested by the CLI, run `pnpm exec tsx scripts/navigation.ts <local-url>` with BROWSER_CHANNEL set to msedge. Three fresh browser runs with the completed UI gave these click-to-result timings for llama_model_load_from_file.

| Operation | Runs (ms) | Median (ms) |
| --- | --- | ---: |
| Show matching definitions | 21, 18, 18 | 18 |
| Find 26 possible reference lines | 840, 835, 825 | 835 |
| Open examples/simple/simple.cpp line 98 | 33, 40, 39 | 39 |

Each run navigated back to src/llama.cpp line 460 through the definition list. Timings start on an already open symbol and exclude loading the workspace. The regression checks one known call and definition, without establishing compiler-level accuracy for all matches.

## Phase 6.4 Tree-sitter highlighting

Compared 7f3bf0f with Phase 6.4 on yllama.cpp 5a76ebf81 using production bundles, Windows and headless Edge at 1440 × 900. Each build ran in three fresh processes with a warm repository cache. Each process visited the files in table order, opening each once and reopening it five times. Times are median milliseconds from View source to the relevant DOM state plus two animation frames. First open has three samples per file, repeats have fifteen. Tree completion includes initial display time.

| File | First before | First visible after | First Tree-sitter colors | Repeat before | Repeat visible after | Repeat Tree-sitter colors |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| include/llama.h | 69 | 97 | 190 | 56 | 54 | 55 |
| src/llama.cpp | 48 | 47 | 79 | 56 | 56 | 57 |
| src/llama-model.cpp | 55 | 53 | 206 | 56 | 56 | 56 |

The header always opened first. Its first visible times ranged from 60–83 ms before and 49–113 ms after, so startup variability limits conclusions about that difference.

| Median growth over pre-open baseline, MiB | Before | After |
| --- | ---: | ---: |
| Sampled peak Node RSS | 7.2 | 33.4 |
| Final Node RSS after GC | 0.7 | 13.6 |
| Final browser JS heap after GC | 6.3 | 6.9 |

Growth is relative to each run immediately before the first header open. Final measurements keep the last drawer open. Node hosts Fastify and the Playwright driver. Its RSS includes native parser allocations and allocator reserves, sampled every 10 ms during opens and closes. Brief peaks can be missed. Browser heap excludes renderer native allocations and other Edge processes.

Run with BROWSER_CHANNEL set to msedge after pnpm build. Use `node --expose-gc --import tsx scripts/source-open.ts ../yllama.cpp --tree`. For the earlier build copy the benchmark script into that checkout and omit --tree. Each timing pair reports first visible and completed highlighting. The full and refreshed index digests matched the Phase 6 baseline with 2,846 cache hits each.

## Phase 6.5 symbol resolution

Windows, yllama.cpp 5a76ebf81, baseline 644f62c. The scripts use the local fork without editing it. The cached full index and refresh matched the previous snapshot digest with 2,846 cache hits each. Single before/after observations were 1,504 / 1,580 ms for startup and 946 / 954 ms for refresh. These small differences do not establish an indexing trend.

### Accuracy checks

The resolution script checks eight calls in examples/simple/simple.cpp against hand-selected implementation files and lines for seven distinct functions. The old name lookup included the correct implementation and a header declaration in all eight cases. The resolver returned the expected implementation alone in 8/8 cases, all labeled Probable. The first run left three ambiguous. Reusing the indexer's C header grammar and normalization fixed those cases. This is a regression set used during development, not a held-out accuracy estimate.

Four local uses of model_params, model, n_prompt and ctx resolved to their declarations at lines 95, 98, 109 and 128. The previous definition list did not index these locals. For llama_model_load_from_file, the manifest checks the 26 reviewed native call lines, excluding the declaration and implementation. Both versions returned all 26 with zero extra lines. Of the new hits, 23 were Probable and three Textual. This sample does not establish better reference recall across the whole repository.

### Lookup cost

Run `node --expose-gc --import tsx scripts/resolution.ts ../yllama.cpp .benchmarks/phase65-final` with an empty navigation cache directory, then repeat with the same directory for a restart. The script also checks expected locations and requires the indicated fork revision. Timings exclude repository indexing. The original server lookup ran in 527, 523 and 544 ms. The final empty-cache lookup took 1,895 ms, followed by two in-memory hits at about 0.01 ms. A new process read the cached answer in 26 ms including snapshot fingerprinting. The navigation database occupied 5.6 MiB after the accuracy suite.

| Node process RSS in MiB | Initial | Sampled peak | After forced GC |
| --- | ---: | ---: | ---: |
| Previous lookup | 249 | 271 | 264 |
| New lookup with empty cache | 249 | 339 | 327 |
| New process with disk cache | 250 | 250 | 249 |

RSS covers the server-side benchmark process including the original candidate lookup. The 10 ms sampler can miss transient allocations. Native allocator reserves can remain after GC. Measurements cover the three searches before the additional accuracy cases.

Production Edge check using scripts/navigation.ts with three fresh pages against one running server. Definition choices took 215, 45 and 45 ms. Reference searches took 1,861, 92 and 92 ms. Opening examples/simple/simple.cpp line 98 took 32, 33 and 29 ms. Each run returned to src/llama.cpp line 460. These include browser interaction and rendering and should be compared separately from server-only times.

## Cold reference lookup optimization

Compared d9c59ea with focused extraction on yllama.cpp 5a76ebf81. Three fresh Node processes per version on Windows, each with an empty navigation cache and the same warm repository index. The benchmark times the server call for llama_model_load_from_file at src/llama.cpp line 460, column 22. It excludes indexing and browser rendering. The timing harness now measures fact reads and removes the old unused browser definition map allocation before the timed region. The same harness ran on both versions.

| Metric | Before runs | After runs | Median before → after |
| --- | --- | --- | --- |
| Cold lookup (ms) | 1813, 1763, 1752 | 585, 583, 598 | 1763 → 585 |
| Time in fact reads (ms) | 1168, 1117, 1127 | 156, 148, 149 | 1127 → 149 |
| Node RSS before lookup (MiB) | 248, 233, 233 | 247, 232, 231 | 233 → 232 |
| Sampled peak RSS (MiB) | 338, 323, 325 | 279, 267, 265 | 325 → 267 |
| Peak growth per process (MiB) | 90, 90, 92 | 32, 35, 34 | 90 → 34 |
| Growth after forced GC (MiB) | 75, 75, 77 | 28, 31, 29 | 75 → 29 |

Peak sampling every 10 ms can miss brief allocations. Fact time includes loading, parsing, extraction and caching. The result digest matched across all six runs. All 26 reviewed lines remained present with 23 Probable and three Textual hits. Eight function targets and four local bindings stayed correct. The updated reader reused an existing pre-change result with zero fact extraction.

Run `node --expose-gc --import tsx scripts/resolution.ts ../yllama.cpp .benchmarks/new-empty-directory --compare` after warming the repository index. Use a different empty directory for every cold run. The optional comparison follows timing and bypasses caches. Complete results matched the unpruned traversal for llama_model_load_from_file (26), llama_model_load_from_splits (1), llama_memory_clear (33), llama_model_get_vocab (99) and model_params (2). Equality checks cover order, locations, confidence and skipped/truncated state. These checks establish parity for the sample only.

## Phase 7 architecture exploration

Windows, yllama.cpp 5a76ebf81, 4,998 files and 7,230 dependency sites. Baseline ccd8a36. Both builds reproduced snapshot 3096773fe580996bfa2870b130184355334319e557389f51257920ab3d9abcd8 with 2,846 cache hits and zero parses for startup and refresh. Single cached startup observations were 1,534 ms before and 1,636 ms after. Refresh was 882 ms before and 903 ms after.

Run `pnpm exec tsx scripts/architecture.ts ../yllama.cpp` for the graph checks. Median of 21 measurements per operation after one warmup, excluding repository indexing.

| Operation | Median ms |
| --- | ---: |
| Forward adjacency | 0.359 |
| Shortest path | 0.099 |
| Reverse adjacency | 0.629 |
| Potential impact | 0.577 |
| File cycle groups including graph construction | 2.986 |
| Top-level cycle groups including aggregation | 3.179 |

The two-hop trace follows examples/simple/simple.cpp line 1 to include/llama.h line 4 and then ggml/include/ggml.h. The reverse path is absent. Impact reached 1,419 potential dependents of ggml.h, including 203 direct and 1,216 indirect. The script checked every explanation's length and endpoint. The file graph had eight cyclic components covering 56 files. The top-level graph had one component containing common, ggml, include and src. Every member had a closed path with original site evidence. Counts include inferred edges and describe the indexed graph only.

With BROWSER_CHANNEL set to msedge and the production CLI suggesting the fork, run `pnpm exec tsx scripts/architecture-browser.ts <local-url>`. Edge at 1440 × 900, three fresh pages, click through two animation frames. The path timing starts with the destination already filtered. Assertions check the diagram, package source opening, impact totals and a matching reverse explanation.

| Action | Samples (ms) | Median ms |
| --- | --- | ---: |
| File cycles | 22, 136, 13 | 22 |
| Package cycles | 22, 16, 21 | 21 |
| Trace path | 52, 84, 68 | 68 |
| Impact | 15, 11, 13 | 13 |

The existing interaction script with include and include/llama.h rendered 178 rows and 118 edges in All files before and after. Map ready was 2,054 ms in the baseline and 4,798, 2,024 and 1,482 ms after. All files was 79 ms before and 100, 100 and 67 ms after. Source opening was 98 ms before and 136, 132 and 98 ms after. Browser timing varied and the single baseline does not establish a stable delta.
