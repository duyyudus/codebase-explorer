# Codebase Explorer

Explore a local repository as a map of collapsible folders. Select a file or folder to see its incoming and outgoing dependencies. The inspector shows source locations and analysis coverage.

## Quick start

From this checkout, using Node.js and pnpm (tested with Node 24 and pnpm 11), run the following commands.

```sh
pnpm install --frozen-lockfile
pnpm explore tests/fixtures/mixed
```

Open the printed local URL ending in `/local`. Replace the fixture path with a repository directory to explore your own project. Use **Refresh index** after editing files. Stop the server with Ctrl+C.

Run `pnpm dev` for the [Storefront demo](tests/fixtures/storefront). Each page load indexes the Python files on disk. Try selecting `checkout/services/order.py` to inspect its imports and definition. Run `pnpm explore tests/fixtures/storefront` to open the same code through the local CLI.

Run `pnpm lint`, `pnpm test` and `pnpm build` for local checks. Install Chromium with `pnpm exec playwright install chromium` before running `pnpm e2e`.

## Scope

Static analysis supports Python, JavaScript, TypeScript, C, C++ and CUDA. Other files remain visible. Conditional compilation and runtime imports can affect the actual dependencies. Dashed connections indicate groups made up entirely of inferred links.

See the [feature summary and CLI options](docs/BRIEF.md), [benchmark](docs/BENCHMARK.md), [backlog](docs/BACKLOG.md) and [build log](docs/LOG.md).
