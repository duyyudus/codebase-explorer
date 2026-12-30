# Working on Codebase Explorer

- Update docs/BRIEF.md for completed work, docs/BACKLOG.md for progress and docs/LOG.md for implementation notes. Keep docs/ARCHITECTURE.md current when boundaries change.
- Prefer focused modules. Aim for 100–250 lines when useful and review files over 350 lines for unrelated responsibilities. Avoid circular dependencies.
- Keep graph calculations independent of React, UI independent of filesystem APIs and analyzers independent of storage.
- Keep unit tests next to their implementation and browser tests under tests/. Run pnpm lint, pnpm test, pnpm build and pnpm e2e for cross-cutting changes.
