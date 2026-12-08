import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';

const app = document.getElementById('app');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const when = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
const ROLE_LABEL = { owner: 'Owner', editor: 'Can edit', viewer: 'View only' };

let me = null, editor = null, saveTimer = null, flushSave = null, toastTimer = null;

async function api(url, { method = 'GET', body } = {}) {
  const opts = { method, headers: {} };
  if (body instanceof FormData) opts.body = body;
  else if (body !== undefined) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
  const res = await fetch(url, opts);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || 'Something went wrong. Try again.'); e.status = res.status; throw e; }
  return data;
}

function toast(msg, bad) {
  const el = document.getElementById('toast');
  el.textContent = msg; el.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.className = ''; }, 3500);
}

async function route() {
  if (flushSave) await flushSave();
  flushSave = null; clearTimeout(saveTimer);
  if (editor) { editor.destroy(); editor = null; }
  try { me = (await api('/api/me')).user; } catch { me = null; }
  if (!me) return loginView();
  const m = location.hash.match(/^#\/doc\/(\d+)$/);
  return m ? editorView(m[1]) : homeView();
}

async function loginView() {
  const { users } = await api('/api/users');
  app.innerHTML = `<main class="login"><h1>Ajaia Docs</h1><p>Choose a test account to sign in. Use two browsers to try sharing.</p>
    ${users.map((u) => `<button data-email="${esc(u.email)}">${esc(u.name)}<small>${esc(u.email)}</small></button>`).join('')}</main>`;
  app.querySelectorAll('button').forEach((b) => b.addEventListener('click', async () => {
    await api('/api/login', { method: 'POST', body: { email: b.dataset.email } });
    location.hash = ''; route();
  }));
}

function topBar() {
  return `<header class="bar"><span class="brand">Ajaia Docs</span><span class="grow"></span><span>${esc(me.name)}</span><button id="logout">Sign out</button></header>`;
}
function bindLogout() {
  document.getElementById('logout').addEventListener('click', async () => {
    if (flushSave) await flushSave();
    await api('/api/logout', { method: 'POST' }); location.hash = ''; route();
  });
}

async function homeView() {
  const { owned, shared } = await api('/api/docs');
  const rows = (docs, isOwn) => docs.length ? docs.map((d) => `<a class="row" href="#/doc/${d.id}">
      <span class="title">${esc(d.title)}</span>
      ${isOwn ? '' : `<span class="meta">Shared by ${esc(d.owner_name)}</span>`}
      <span class="meta">Edited ${esc(when(d.updated_at))}</span>
      <span class="badge ${isOwn ? 'owner' : 'shared'}">${isOwn ? 'Owned by you' : ROLE_LABEL[d.role]}</span></a>`).join('')
    : `<div class="empty">${isOwn ? 'No documents yet. Create one or import a file.' : 'Nothing has been shared with you yet.'}</div>`;
  app.innerHTML = `${topBar()}<main class="wrap">
    <div class="actions"><button class="primary" id="new">New document</button>
      <button id="import">Import file</button><input type="file" id="file" accept=".txt,.md,.docx" hidden></div>
    <p class="hint">Import supports .txt, .md and .docx files up to 2 MB. Each import becomes a new editable document.</p>
    <h2>My documents</h2><div class="list">${rows(owned, true)}</div>
    <h2>Shared with me</h2><div class="list">${rows(shared, false)}</div></main>`;
  bindLogout();
  document.getElementById('new').addEventListener('click', async () => {
    const { id } = await api('/api/docs', { method: 'POST', body: {} }); location.hash = `#/doc/${id}`;
  });
  const file = document.getElementById('file');
  document.getElementById('import').addEventListener('click', () => file.click());
  file.addEventListener('change', async () => {
    if (!file.files[0]) return;
    const fd = new FormData(); fd.append('file', file.files[0]);
    try { const { id } = await api('/api/import', { method: 'POST', body: fd }); location.hash = `#/doc/${id}`; }
    catch (e) { toast(e.message, true); file.value = ''; }
  });
}

const COMMANDS = {
  bold: [(c) => c.toggleBold(), 'bold'], italic: [(c) => c.toggleItalic(), 'italic'], underline: [(c) => c.toggleUnderline(), 'underline'],
  h1: [(c) => c.toggleHeading({ level: 1 }), 'heading', { level: 1 }], h2: [(c) => c.toggleHeading({ level: 2 }), 'heading', { level: 2 }],
  ul: [(c) => c.toggleBulletList(), 'bulletList'], ol: [(c) => c.toggleOrderedList(), 'orderedList'],
};

async function editorView(id) {
  let doc;
  try { doc = await api(`/api/docs/${id}`); }
  catch (e) {
    app.innerHTML = `${topBar()}<main class="wrap"><h2>${esc(e.message)}</h2><p><a href="#">Back to your documents</a></p></main>`;
    return bindLogout();
  }
  const canEdit = doc.role !== 'viewer';
  app.innerHTML = `<header class="doc-head"><a href="#">Documents</a>
      <input id="title" value="${esc(doc.title)}" maxlength="120" aria-label="Document title" ${canEdit ? '' : 'disabled'}>
      <span class="badge ${doc.role === 'owner' ? 'owner' : 'shared'}">${doc.role === 'owner' ? 'Owned by you' : `${ROLE_LABEL[doc.role]}, owned by ${esc(doc.owner.name)}`}</span>
      <span class="status" id="status">Saved</span></header>
    ${canEdit ? `<div class="toolbar" role="toolbar" aria-label="Formatting">
      <button data-cmd="bold" title="Bold"><b>B</b></button><button data-cmd="italic" title="Italic"><i>I</i></button><button data-cmd="underline" title="Underline"><u>U</u></button>
      <span class="sep"></span><button data-cmd="h1" title="Heading 1">H1</button><button data-cmd="h2" title="Heading 2">H2</button>
      <span class="sep"></span><button data-cmd="ul" title="Bulleted list">Bullets</button><button data-cmd="ol" title="Numbered list">Numbers</button></div>` : ''}
    <div class="sheet"><div id="editor"></div></div>
    <div class="panel" id="panel"></div>`;

  const status = (t, bad) => { const s = document.getElementById('status'); s.textContent = t; s.className = 'status' + (bad ? ' bad' : ''); };
  let pending = {};
  const save = async () => {
    clearTimeout(saveTimer);
    if (!Object.keys(pending).length) return;
    const body = pending; pending = {}; status('Saving…');
    try { await api(`/api/docs/${id}`, { method: 'PATCH', body }); status('Saved'); }
    catch (e) { pending = { ...body, ...pending }; status(`Not saved: ${e.message}`, true); }
  };
  flushSave = save;
  const schedule = () => { status('Unsaved changes'); clearTimeout(saveTimer); saveTimer = setTimeout(save, 800); };

  editor = new Editor({
    element: document.getElementById('editor'),
    extensions: [StarterKit.configure({ heading: { levels: [1, 2, 3] } }), Underline],
    content: doc.content, editable: canEdit,
    onUpdate: ({ editor: e }) => { pending.content = e.getHTML(); schedule(); },
    onTransaction: () => app.querySelectorAll('[data-cmd]').forEach((b) => {
      const [, name, attrs] = COMMANDS[b.dataset.cmd]; b.classList.toggle('on', editor.isActive(name, attrs));
    }),
  });
  app.querySelectorAll('[data-cmd]').forEach((b) => b.addEventListener('click', () => COMMANDS[b.dataset.cmd][0](editor.chain().focus()).run()));

  const title = document.getElementById('title');
  title.addEventListener('change', () => {
    if (!title.value.trim()) { title.value = doc.title; return toast('Title cannot be empty.', true); }
    doc.title = title.value.trim(); pending.title = doc.title; save();
  });

  if (doc.role === 'owner') sharePanel(id, doc);
}

function sharePanel(id, doc) {
  const panel = document.getElementById('panel');
  const draw = () => {
    panel.innerHTML = `<div class="box"><h2 style="margin-top:0">Share this document</h2>
      <form id="share"><input type="email" id="email" placeholder="Email, e.g. bob@ajaia.test" required aria-label="Email to share with">
        <select id="role" aria-label="Access level"><option value="editor">Can edit</option><option value="viewer">View only</option></select>
        <button class="primary">Share</button></form>
      ${doc.shares.length ? doc.shares.map((s) => `<div class="share-row"><span>${esc(s.name)} <span class="meta">${esc(s.email)}</span></span>
        <span class="badge shared">${ROLE_LABEL[s.role]}</span><button data-remove="${s.user_id}">Remove</button></div>`).join('') : '<p class="hint" style="margin:0">Not shared with anyone yet.</p>'}
      <p style="margin:16px 0 0"><button class="danger" id="delete">Delete document</button></p></div>`;
    document.getElementById('share').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      try {
        const s = await api(`/api/docs/${id}/share`, { method: 'POST', body: { email: document.getElementById('email').value, role: document.getElementById('role').value } });
        doc.shares = doc.shares.filter((x) => x.user_id !== s.user_id).concat(s); draw(); toast(`Shared with ${s.name}.`);
      } catch (e) { toast(e.message, true); }
    });
    panel.querySelectorAll('[data-remove]').forEach((b) => b.addEventListener('click', async () => {
      await api(`/api/docs/${id}/share/${b.dataset.remove}`, { method: 'DELETE' });
      doc.shares = doc.shares.filter((x) => String(x.user_id) !== b.dataset.remove); draw();
    }));
    document.getElementById('delete').addEventListener('click', async () => {
      if (!confirm('Delete this document for everyone?')) return;
      flushSave = null; await api(`/api/docs/${id}`, { method: 'DELETE' }); location.hash = '';
    });
  };
  draw();
}

window.addEventListener('hashchange', route);
route();
