import assert from 'node:assert/strict';
import test from 'node:test';
import { cleanPath } from '../src/lib/legacyUrl.js';

const clean = (url, base = '/') =>
  cleanPath(new URL(url, 'https://clovercode.org'), base);

test('old links move to clean addresses', () => {
  assert.equal(clean('/app/#/project/123'), '/project/123');
  assert.equal(clean('/app/#/'), '/browse');
  assert.equal(clean('/app/'), '/browse');
  assert.equal(clean('/app/index.html#/docs/a/b?x=1'), '/docs/a/b?x=1');
  assert.equal(clean('/app/?code=abc'), '/browse?code=abc');
  assert.equal(clean('/app/#access_token=t'), '/browse#access_token=t');
  assert.equal(clean('/sub/app/#/login', '/sub/'), '/sub/login');
});

test('clean addresses are left alone', () => {
  assert.equal(clean('/project/123'), null);
  assert.equal(clean('/application'), null);
});
