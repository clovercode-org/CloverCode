import test from 'node:test';
import assert from 'node:assert/strict';
import { collaborationApi } from '../src/teams/api.js';

function setup() {
  return collaborationApi((path, options = {}) => {
    assert.ok(path.startsWith('/api/v2/projects/p/'));
    return [path.slice('/api/v2/projects/p/'.length), options.method ?? 'GET', options.body];
  });
}

test('collaboration uses existing project routes and explicit opt-in', () => {
  const api = setup();
  assert.deepEqual(api.overview('p'), ['collaboration','GET',undefined]);
  assert.deepEqual(api.overview('p','abc'), ['collaboration?before=abc','GET',undefined]);
  assert.deepEqual(api.action('p',{action:'enable'}), ['collaboration','POST',{}]);
  for (const action of ['protect','sharing','role']) {
    const changes = action === 'role' ? { action, member:'m', role:'reviewer' } : { action, enabled:true };
    assert.deepEqual(api.action('p',changes), ['collaboration','PATCH',changes]);
  }
  assert.throws(() => api.action('p',{action:'invite'}));
});

test('revisions send structured code and the expected branch head', () => {
  const api = setup();
  const revision = {branch:'b', expectedHead:'s', code:{format:'pjs',source:'draw()'}, message:'Change'};
  assert.deepEqual(api.save({projectId:'p',...revision}), ['revisions','POST',revision]);
  const restore = {action:'restore', branch:'b', expectedHead:'s', revision:'prior'};
  assert.deepEqual(api.action('p',restore), ['revisions','POST',restore]);
  assert.deepEqual(api.revision('p','prior'), ['revisions/prior','GET',undefined]);
});

test('reviews, resolutions and merges pin both compared revisions', () => {
  const api = setup();
  const refs = {source:'s',target:'m'};
  const send = (action,body={}) => api.action('p',{thread:'t',action,...refs,...body});
  for (const action of ['approve','changes']) {
    assert.deepEqual(send(action,{body:'Review'}), ['pull-requests/t/reviews','POST',{action,...refs,body:'Review'}]);
  }
  assert.deepEqual(send('merge'), ['pull-requests/t/merge','POST',refs]);
  const code = {format:'pjs',source:'fixed'};
  assert.deepEqual(send('resolve',{code}), ['pull-requests/t/resolve','POST',{...refs,code}]);
  assert.deepEqual(send('close'), ['threads/t','POST',{action:'close',...refs}]);
});
