# AI workflow note

## Tools used

- **Claude (chat)** for scoping the assignment into a 4-hour plan, choosing the stack, generating the first full version of the app (API, access logic, editor client, import conversion, tests) and drafting the docs.


## Where AI materially sped up my work

- **Scoping.** Claude turned the open-ended brief into a prioritized plan: data model, time budget, and an explicit list of what to cut.
- **Scaffolding.** It generated the Express API, the SQLite schema, the TipTap editor with toolbar and auto-save, and the file import for .txt, .md and .docx in one pass. This would have taken me most of the 4 hours by hand.
- **Tests and docs.** It wrote the test suite and the first drafts of the README and architecture note.

## What I changed or rejected

- **Dropped the suggested stack.** The initial plan was Next.js with hosted Postgres. I moved to Express with SQLite so the project has no external service and runs with one command.
- **Replaced `better-sqlite3`.** The generated code used it, and `npm install` failed on my Windows machine with Node 26 because no prebuilt binary existed and it needed Visual Studio to compile. I switched to Node's built-in `node:sqlite`, which removed the native build entirely.
- **Upgraded multer.** npm warned that multer 1.x had known vulnerabilities, so I moved to 2.x.
- **Hardened content handling.** Editor and imported HTML is sanitized on the server with a small tag allowlist instead of being trusted. Unshared documents return 404 instead of 403 so their existence is not revealed.
- **Kept AI out of the decisions.** I chose the scope cuts myself: no real-time collaboration, mocked auth, last-write-wins saving.
- [Add anything else you changed after reading the code, e.g. UI wording, styling, a bug you found.]

## How I verified correctness, UX and reliability

- **Automated tests (`npm test`, 5 passing):** the permission matrix, a full two-user sharing flow (hidden before sharing, viewer cannot edit, editor can, editor cannot delete), input validation and sanitization, and file import including rejected types and corrupted files.
- **Manual testing on the live deployment:** [describe what you actually did, e.g. signed in as Alice and Bob in two browsers, formatted text and refreshed to confirm persistence, imported a .md and a .docx, shared with View only and Can edit, tried an .exe upload and an empty title.]
- **Deployment check:** [e.g. repeated the sharing flow on the Render URL after deploy.]
- **Reading the code.** I read the generated server and client code before submitting and can explain it in the walkthrough. [Only keep this line if it is true.]

## What I would not trust AI output on without checking

Auth and access control, file parsing, and anything that stores user HTML. These are the areas I covered with tests and review rather than accepting the output as written.