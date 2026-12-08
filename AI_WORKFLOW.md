# AI workflow note

> Draft prepared with Claude. **Edit this so it describes what you actually did.** Reviewers ask for honest, specific detail.

## Tools used

- Claude (chat) for planning the scope, writing the first version of the code and drafting these documents.
- _Add any other tools you used (Cursor, Claude Code, Copilot) and for what._

## Where AI sped things up

- Scoping the assignment into a 4-hour plan and choosing a stack.
- Generating the full application skeleton: API, access logic, editor client, import conversion and tests.
- Writing repetitive pieces such as validation, error messages, CSS and docs.

## What I changed or rejected

- The initial plan suggested Next.js with hosted Postgres. The build uses Express with SQLite instead, to remove external services and make local setup a single command.
- Content is sanitized server-side rather than trusting editor HTML.
- Unshared documents return 404 rather than 403 to avoid revealing they exist.
- _Add your own changes here: anything you rewrote, simplified or disagreed with after reading the code._

## How I verified it

- Automated tests (`npm test`): permission matrix, full sharing flow between two users, sanitization, and import validation. All pass.
- _Add your manual checks, for example: signed in as two users in two browsers, formatted text, refreshed to confirm persistence, imported a .docx, tried a bad file, checked the deployed URL._
