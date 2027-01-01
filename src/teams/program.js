export function program(revision) {
  let code;
  try { code = JSON.parse(revision.code); } catch { /* raw source from v2 */ }
  const validFiles = code?.format === 'multifile' && Array.isArray(code.files) && code.files.length > 0
    && code.files.every(file => typeof file?.name === 'string' && typeof file.content === 'string');
  const validSource = ['pjs','single'].includes(code?.format) && typeof code.source === 'string';
  if (!validSource && !validFiles) {
    code = { format: 'pjs', source: revision.code, renderer: 'pjs' };
  }
  return { id: revision.id, title: revision.title, code };
}
