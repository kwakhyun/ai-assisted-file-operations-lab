# Agent Working Agreement

This repository is designed for human-led, AI-assisted engineering. Agents must preserve the
behavioral contracts below and provide evidence for every material change.

## Repository map

- `apps/queue-upload`: sequential multi-file upload queue
- `apps/virtual-file-explorer`: virtualized file browser for 10,000 visible rows
- `apps/resumable-chunk-upload`: resumable chunk upload with a mock server
- `docs/ARCHITECTURE.md`: state ownership and data-flow decisions
- `docs/AI_COLLABORATION.md`: collaboration method and review guardrails

## Engineering rules

- Keep the three applications independently runnable.
- Prefer existing state models and pure helpers over adding parallel abstractions.
- Preserve exhaustive TypeScript unions for upload and reducer states.
- Keep generated mock data deterministic.
- Do not replace MSW-backed network behavior with direct in-memory shortcuts.
- Add or update unit tests when state transitions, selectors, retries, persistence, or moves change.
- Never commit secrets, local environment files, build output, or browser storage dumps.

## Verification

Run the narrow app test first, then the repository-wide checks:

```bash
npm run test --workspace @file-operations-lab/queue-upload
npm run test --workspace @file-operations-lab/virtual-file-explorer
npm run test --workspace @file-operations-lab/resumable-chunk-upload
npm run verify
```

For UI changes, manually verify the affected workflow at desktop and mobile widths. For file
explorer performance claims, measure a production preview with 10,000 visible rows and record the
browser, viewport, and measurement method.
