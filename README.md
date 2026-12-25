# TraceNest

TraceNest is a developer tool for interactive codebase intelligence and dependency visualization.

## Architecture

- `apps/web` - Next.js frontend application
- `packages/indexer` - Separate TypeScript indexing worker package
- `packages/shared` - Shared graph types and relationship contracts

The initial architecture intentionally excludes repository indexing, graph rendering, and AI functionality.

## Requirements

- Node.js 20.9 or newer
- npm 10 or newer

## Development

```bash
npm install
npm run dev
```

Useful scripts:

```bash
npm run build
npm run typecheck
npm run lint
npm run format:check
npm run format
npm run clean
```
