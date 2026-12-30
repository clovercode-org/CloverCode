/** Normalize stored comment categories to the visible discussion tabs. */
export function discussionCategory(category) {
  if (category === 'questions' || category === 'question') return 'questions';
  if (category === 'help' || category === 'help_request') return 'help';
  return 'tips_thanks';
}

export function projectDiscussionLink(projectId, commentId, category) {
  const params = new URLSearchParams();
  if (commentId) params.set('comment', commentId);
  if (category) params.set('category', discussionCategory(category));
  return `/project/${encodeURIComponent(projectId)}${params.size ? `?${params}` : ''}`;
}
