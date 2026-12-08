const test = require('node:test');
const assert = require('node:assert');
const { roleFor, can } = require('../access');

const doc = { id: 1, owner_id: 10 };
const shares = [{ user_id: 20, role: 'editor' }, { user_id: 30, role: 'viewer' }];

test('roleFor resolves owner, shared roles and no access', () => {
  assert.strictEqual(roleFor(doc, 10, shares), 'owner');
  assert.strictEqual(roleFor(doc, 20, shares), 'editor');
  assert.strictEqual(roleFor(doc, 30, shares), 'viewer');
  assert.strictEqual(roleFor(doc, 99, shares), null);
  assert.strictEqual(roleFor(null, 10, shares), null);
});

test('permissions: only owners share or delete, viewers cannot edit', () => {
  assert.ok(can('owner', 'share') && can('owner', 'delete'));
  assert.ok(can('editor', 'edit') && !can('editor', 'share') && !can('editor', 'delete'));
  assert.ok(can('viewer', 'read') && !can('viewer', 'edit'));
  assert.ok(!can(null, 'read'));
});
