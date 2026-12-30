# Codebase Explorer

The local CLI serves a React application and an index of one repository. The snapshot is the contract between the two. Only the server reads repository files.

## Refactoring checks

Compare the same checkout with unchanged configuration. Run `pnpm exec tsx scripts/snapshot.ts <root> [baseline-sha256]` to time a full index and unchanged refresh and verify the complete serialized snapshots. Run `pnpm benchmark <root> <output.json> [baseline.json]` for per-file differences.

With a running server and a warm index, use `pnpm exec tsx scripts/interaction.ts <url> include include/llama.h` for the yllama.cpp interaction sequence. Set BROWSER_CHANNEL to msedge on Windows. Compare repeated runs at the same viewport. Timing includes browser scheduling and is not a pass threshold.
