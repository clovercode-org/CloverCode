/** All collaboration URLs use the same project IDs as the project editor. */
const project = id => '/api/v2/projects/' + encodeURIComponent(id);

export function collaborationApi(request) {
  function update(id, data) {
    const { action, thread, ...payload } = data;
    const root = project(id);
    const tid = encodeURIComponent(thread);
    const post = (suffix, body = payload) => request(root + suffix, { method: 'POST', body });
    switch (action) {
      case 'enable': return post('/collaboration');
      case 'branch': return post('/branches');
      case 'restore': return post('/revisions', data);
      case 'pull': return post('/pull-requests');
      case 'issue': return post('/issues');
      case 'discussion': return post('/discussions');
      case 'comment':
      case 'close': return post('/threads/' + tid, { action, ...payload });
      case 'approve':
      case 'changes': return post('/pull-requests/' + tid + '/reviews', { action, ...payload });
      case 'merge': return post('/pull-requests/' + tid + '/merge');
      case 'resolve': return post('/pull-requests/' + tid + '/resolve');
      case 'role':
      case 'sharing':
      case 'protect': return request(root + '/collaboration', { method: 'PATCH', body: data });
      default: throw Error('Unknown collaboration action.');
    }
  }

  return {
    overview: (id, before) => request(project(id) + '/collaboration' + (before ? '?before=' + encodeURIComponent(before) : '')),
    revision: (id, rev) => request(project(id) + '/revisions/' + encodeURIComponent(rev)),
    thread: (id, thread) => request(project(id) + '/threads/' + encodeURIComponent(thread)),
    action: update,
    save: ({ projectId, branch, expectedHead, code, message }) =>
      request(project(projectId) + '/revisions', { method: 'POST', body: { branch, expectedHead, code, message } }),
  };
}
