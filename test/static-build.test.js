// dist/project-tracker.html is committed, but nothing rebuilds it when the app changes.
// This builds a fresh copy into a temp folder and checks it matches the committed one,
// so a change to public/ that forgets `npm run build:static` fails the tests.

import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');

test('dist/project-tracker.html matches a fresh build', () => {
  const dir = mkdtempSync(join(tmpdir(), 'tracker-static-'));
  try {
    const out = join(dir, 'project-tracker.html');
    execFileSync(process.execPath, [join(root, 'scripts', 'build-static.js'), out], { stdio: 'pipe' });
    // With core.autocrlf the checkout has CRLF line endings and a build may not, so
    // compare without carriage returns.
    const fresh = readFileSync(out, 'utf8').replace(/\r/g, '');
    const committed = readFileSync(join(root, 'dist', 'project-tracker.html'), 'utf8').replace(/\r/g, '');
    assert.ok(fresh === committed, 'dist is out of date: run `npm run build:static`');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
