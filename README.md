# Ajaia Docs

A lightweight collaborative document editor: create and format documents, import files, and share with other users.

**Live URL:** _add your deployed URL here_

## Test accounts (seeded, no password)

| Name | Email |
|---|---|
| Alice Rao | alice@ajaia.test |
| Bob Singh | bob@ajaia.test |
| Carol Mehta | carol@ajaia.test |

Sign in by clicking a name. To test sharing, sign in as Alice in one browser and as Bob in a private window.

## Run locally

Requires Node 22.13 or newer (uses the built-in `node:sqlite`, so there is nothing native to compile).

```bash
npm install      # installs dependencies and builds the editor bundle
npm start        # http://localhost:3000
npm test         # runs the automated tests
```

Environment variables: `PORT` (default 3000), `DB_PATH` (default `./data.db`, a SQLite file created on first run).

## Features

- Create, rename, edit, auto-save and reopen documents
- Formatting: bold, italic, underline, headings (H1, H2), bulleted and numbered lists
- File import: `.txt`, `.md` and `.docx` (up to 2 MB) become new editable documents
- Sharing by email with two roles, "Can edit" and "View only"; the owner can change or remove access
- Dashboard separates "My documents" (owned) from "Shared with me" (with owner name and role badge)
- SQLite persistence (Node's built-in `node:sqlite`); content is stored as sanitized HTML

## Deploy

The app is one Node process plus a SQLite file.

- **Render (free):** New Web Service from your repo. Build command `npm install`, start command `npm start`. The free tier has an ephemeral disk, so documents reset when the service restarts. The seeded users come back automatically, so reviewers can still test every flow.
- **Persistent data:** attach a disk (Render paid, Fly.io volume or Railway volume) and set `DB_PATH` to a path on it.

## Known limitations

See `ARCHITECTURE.md` for what was cut and why.
