import assert from 'node:assert/strict';
import { test } from 'node:test';
import { pageTitle } from '../src/lib/pageTitles.js';

test('navigation resets the program title to the destination page', () => {
  assert.equal(
    pageTitle('/project/one', 'My program'),
    'My program | CloverCode',
  );
  assert.equal(pageTitle('/browse', 'My program'), 'Browse | CloverCode');
  assert.equal(pageTitle('/learn'), 'Learn | CloverCode');
  assert.equal(pageTitle('/help'), 'Help Requests | CloverCode');
  assert.equal(
    pageTitle('/profile/user', 'Creator'),
    'Creator — Profile | CloverCode',
  );
  assert.equal(pageTitle('/profile/edit'), 'Edit profile | CloverCode');
  assert.equal(pageTitle('/docs/python'), 'Python Docs | CloverCode');
  assert.equal(
    pageTitle('/docs/processingjs/ellipse'),
    'ellipse — ProcessingJS Docs | CloverCode',
  );
  assert.equal(pageTitle('/new/cpp'), 'New C++ | CloverCode');
  assert.equal(pageTitle('/new/python'), 'New Python | CloverCode');
  assert.equal(pageTitle('/new/ruby'), 'New Ruby | CloverCode');
  assert.equal(pageTitle('/contests/new'), 'Create contest | CloverCode');
});

test('every main page has a distinct title without needing a loaded entity', () => {
  const routes = [
    '/browse',
    '/learn',
    '/help',
    '/docs',
    '/contests',
    '/arcade',
    '/notifications',
    '/subscriptions/me',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/mod-center',
    '/status',
    '/maintenance',
  ];
  const titles = routes.map((route) => pageTitle(route));
  assert.equal(new Set(titles).size, routes.length);
  assert.equal(pageTitle('/project/loading'), 'Program | CloverCode');
  assert.doesNotThrow(() => pageTitle('/docs/%invalid'));
});
