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
