// All access decisions live here so they can be tested in isolation.
const PERMISSIONS = {
  owner: ['read', 'edit', 'share', 'delete'],
  editor: ['read', 'edit'],
  viewer: ['read'],
};

// Returns 'owner' | 'editor' | 'viewer' | null for a user on a document.
function roleFor(doc, userId, shares) {
  if (!doc || !userId) return null;
  if (doc.owner_id === userId) return 'owner';
  const share = (shares || []).find((s) => s.user_id === userId);
  return share ? share.role : null;
}

function can(role, action) {
  return !!role && PERMISSIONS[role].includes(action);
}

module.exports = { roleFor, can };
