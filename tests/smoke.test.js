const test = require('node:test');
const assert = require('node:assert/strict');

test('package metadata identifies GREERY Launcher 1.0.0', () => {
  const pkg = require('../package.json');
  assert.equal(pkg.name, 'greery-launcher');
  assert.equal(pkg.version, '1.0.0');
  assert.equal(pkg.main, 'src/main.js');
});

test('renderer and preload entry points exist', async () => {
  const fs = require('node:fs/promises');
  await fs.access(require('node:path').join(__dirname, '../src/main.js'));
  await fs.access(require('node:path').join(__dirname, '../src/preload.js'));
  await fs.access(require('node:path').join(__dirname, '../src/renderer.js'));
  await fs.access(require('node:path').join(__dirname, '../src/index.html'));
});
