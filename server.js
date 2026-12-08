const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const multer = require('multer');
const mammoth = require('mammoth');
const { marked } = require('marked');
const sanitizeHtml = require('sanitize-html');
const { openDb } = require('./db');
const { roleFor, can } = require('./access');

const MAX_UPLOAD = 2 * 1024 * 1024;
const MAX_CONTENT = 500 * 1024;
const IMPORT_TYPES = ['.txt', '.md', '.docx'];

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

// Only the formatting the editor can produce is allowed; everything else is stripped.
const clean = (html) => sanitizeHtml(html, {
  allowedTags: ['p', 'h1', 'h2', 'h3', 'strong', 'em', 'u', 's', 'ul', 'ol', 'li', 'br', 'blockquote', 'code', 'pre', 'hr'],
  allowedAttributes: {},
});
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const now = () => new Date().toISOString();

function validTitle(t) {
  if (typeof t !== 'string' || !t.trim()) throw new HttpError(400, 'Title cannot be empty.');
  if (t.trim().length > 120) throw new HttpError(400, 'Title must be 120 characters or fewer.');
  return t.trim();
}
function validContent(c) {
  if (typeof c !== 'string') throw new HttpError(400, 'Content must be HTML text.');
  if (c.length > MAX_CONTENT) throw new HttpError(413, 'Document is too large (500 KB maximum).');
  return clean(c);
}

async function fileToHtml(file) {
  const ext = path.extname(file.originalname).toLowerCase();
  if (!IMPORT_TYPES.includes(ext)) throw new HttpError(400, `Unsupported file type. Upload ${IMPORT_TYPES.join(', ')}.`);
  try {
    if (ext === '.docx') return (await mammoth.convertToHtml({ buffer: file.buffer })).value;
    const text = file.buffer.toString('utf8');
    if (ext === '.md') return marked.parse(text);
    return text.split(/\n{2,}/).filter((p) => p.trim()).map((p) => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
  } catch {
    throw new HttpError(400, 'Could not read that file. Check that it is not corrupted.');
  }
}

function createApp(db) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());
  app.use(express.static(path.join(__dirname, 'public')));
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD } });
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

  // Mocked auth: the cookie holds a seeded user's id. Fine for a demo, not for production.
  app.use('/api', (req, res, next) => {
    const id = Number(req.cookies.uid);
    req.user = id ? db.prepare('SELECT id, name, email FROM users WHERE id = ?').get(id) : null;
    next();
  });
  const authed = (req, res, next) => (req.user ? next() : next(new HttpError(401, 'Log in to continue.')));

  // Loads the document and enforces the permission; unknown and inaccessible docs both return 404.
  const withDoc = (action) => (req, res, next) => {
    const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(Number(req.params.id));
    const shares = doc ? db.prepare('SELECT user_id, role FROM shares WHERE document_id = ?').all(doc.id) : [];
    const role = roleFor(doc, req.user.id, shares);
    if (!role) return next(new HttpError(404, 'Document not found.'));
    if (!can(role, action)) return next(new HttpError(403, 'You do not have permission to do that.'));
    req.doc = doc; req.role = role;
    next();
  };

  app.get('/api/users', (req, res) => res.json({ users: db.prepare('SELECT id, name, email FROM users').all() }));
  app.post('/api/login', (req, res, next) => {
    const user = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(String(req.body.email || '').toLowerCase());
    if (!user) return next(new HttpError(401, 'Unknown user.'));
    res.cookie('uid', String(user.id), { httpOnly: true, sameSite: 'lax' });
    res.json({ user });
  });
  app.post('/api/logout', (req, res) => { res.clearCookie('uid'); res.json({ ok: true }); });
  app.get('/api/me', authed, (req, res) => res.json({ user: req.user }));

  app.get('/api/docs', authed, (req, res) => {
    const owned = db.prepare('SELECT id, title, updated_at FROM documents WHERE owner_id = ? ORDER BY updated_at DESC').all(req.user.id);
    const shared = db.prepare(`SELECT d.id, d.title, d.updated_at, s.role, u.name AS owner_name
      FROM shares s JOIN documents d ON d.id = s.document_id JOIN users u ON u.id = d.owner_id
      WHERE s.user_id = ? ORDER BY d.updated_at DESC`).all(req.user.id);
    res.json({ owned, shared });
  });

  app.post('/api/docs', authed, (req, res) => {
    const title = req.body.title === undefined ? 'Untitled document' : validTitle(req.body.title);
    const t = now();
    const info = db.prepare('INSERT INTO documents (owner_id, title, content, created_at, updated_at) VALUES (?,?,?,?,?)').run(req.user.id, title, '', t, t);
    res.status(201).json({ id: info.lastInsertRowid });
  });

  app.get('/api/docs/:id', authed, withDoc('read'), (req, res) => {
    const d = req.doc;
    const owner = db.prepare('SELECT name, email FROM users WHERE id = ?').get(d.owner_id);
    const shares = req.role === 'owner'
      ? db.prepare('SELECT u.id AS user_id, u.name, u.email, s.role FROM shares s JOIN users u ON u.id = s.user_id WHERE s.document_id = ?').all(d.id)
      : [];
    res.json({ id: d.id, title: d.title, content: d.content, updated_at: d.updated_at, role: req.role, owner, shares });
  });

  app.patch('/api/docs/:id', authed, withDoc('edit'), (req, res) => {
    const title = req.body.title !== undefined ? validTitle(req.body.title) : req.doc.title;
    const content = req.body.content !== undefined ? validContent(req.body.content) : req.doc.content;
    const t = now();
    db.prepare('UPDATE documents SET title = ?, content = ?, updated_at = ? WHERE id = ?').run(title, content, t, req.doc.id);
    res.json({ title, updated_at: t });
  });

  app.delete('/api/docs/:id', authed, withDoc('delete'), (req, res) => {
    db.prepare('DELETE FROM documents WHERE id = ?').run(req.doc.id);
    res.json({ ok: true });
  });

  app.post('/api/docs/:id/share', authed, withDoc('share'), (req, res) => {
    const role = req.body.role || 'editor';
    if (!['editor', 'viewer'].includes(role)) throw new HttpError(400, 'Role must be editor or viewer.');
    const target = db.prepare('SELECT id, name, email FROM users WHERE email = ?').get(String(req.body.email || '').trim().toLowerCase());
    if (!target) throw new HttpError(404, 'No user with that email. Try alice@, bob@ or carol@ followed by ajaia.test.');
    if (target.id === req.doc.owner_id) throw new HttpError(400, 'You already own this document.');
    db.prepare('INSERT INTO shares (document_id, user_id, role) VALUES (?,?,?) ON CONFLICT(document_id, user_id) DO UPDATE SET role = excluded.role').run(req.doc.id, target.id, role);
    res.json({ user_id: target.id, name: target.name, email: target.email, role });
  });

  app.delete('/api/docs/:id/share/:userId', authed, withDoc('share'), (req, res) => {
    db.prepare('DELETE FROM shares WHERE document_id = ? AND user_id = ?').run(req.doc.id, Number(req.params.userId));
    res.json({ ok: true });
  });

  // Upload a .txt, .md or .docx and turn it into a new editable document.
  app.post('/api/import', authed, upload.single('file'), wrap(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a file to upload.');
    const html = validContent(await fileToHtml(req.file));
    const title = validTitle(path.basename(req.file.originalname, path.extname(req.file.originalname)).slice(0, 120) || 'Imported document');
    const t = now();
    const info = db.prepare('INSERT INTO documents (owner_id, title, content, created_at, updated_at) VALUES (?,?,?,?,?)').run(req.user.id, title, html, t, t);
    res.status(201).json({ id: info.lastInsertRowid });
  }));

  // eslint-disable-next-line no-unused-vars
  app.use((err, req, res, next) => {
    if (err.code === 'LIMIT_FILE_SIZE') return res.status(413).json({ error: 'File is too large (2 MB maximum).' });
    if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid request body.' });
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Unexpected server error.' });
  });
  return app;
}

module.exports = { createApp };

if (require.main === module) {
  const db = openDb(process.env.DB_PATH || path.join(__dirname, 'data.db'));
  const port = process.env.PORT || 3000;
  createApp(db).listen(port, () => console.log(`Ajaia Docs running at http://localhost:${port}`));
}
