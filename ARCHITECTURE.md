# Architecture note

## Shape

One Express server serves a JSON API and a static single-page client. SQLite (Node's built-in `node:sqlite`) stores users, documents and shares. The client is vanilla JS plus TipTap (ProseMirror), bundled by esbuild at install time.

```
Browser (TipTap editor, hash routing)  <-- JSON -->  Express API  -->  SQLite
                                                       |-- access.js (roles and permissions)
                                                       |-- import (mammoth, marked) and sanitize-html
```

## What I prioritized

1. **A trustworthy sharing model.** All permission logic is in `access.js`: owner, editor, viewer. Every document route goes through one `withDoc(action)` guard. Documents you cannot access return 404, not 403, so their existence is not leaked.
2. **An editor that feels usable.** TipTap gives real rich text. Auto-save is debounced (800 ms), flushes when you navigate away, shows a clear status, and keeps unsaved changes for retry if a save fails.
3. **Import that fits the workflow.** Files become new documents, which is the least ambiguous behavior and works for the three most common formats.
4. **Safe stored content.** Editor HTML and imported HTML are sanitized on the server with a small tag allowlist, so a crafted request cannot store scripts.
5. **Tests where bugs would hurt:** the permission matrix, the end-to-end sharing flow, sanitization and import validation.

## Key decisions

- **Built-in `node:sqlite`.** The first version used `better-sqlite3`, which failed to install on a newer Node on Windows because it needs a C++ toolchain. Node's own SQLite module removes that failure mode.
- **SQLite over Postgres.** No external service to set up or pay for, and reviewers can run it with one command. The cost is that hosting needs a persistent disk.
- **HTML as the storage format.** Simple to import into and export from, and enough for the required formatting. TipTap JSON would be more robust for future features like comments.
- **Mocked auth.** A cookie holds a seeded user id. This shows the sharing logic without spending time on passwords. It is not secure and must be replaced before real use.
- **Last write wins.** Two people editing the same document at once can overwrite each other.

## Deprioritized

Real-time collaboration, real authentication, version history, export, comments, and tests for the browser UI.

## Next with 2-4 more hours

1. Real-time presence and live updates (Yjs with TipTap collaboration)
2. Version history with restore
3. Export to Markdown and PDF
4. Real login (magic link or OAuth) and a browser-level end-to-end test
