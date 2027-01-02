const pages = {
  browse: 'Browse',
  learn: 'Learn',
  docs: 'Docs',
  help: 'Help Requests',
  contests: 'Contests',
  arcade: 'Arcade',
  notifications: 'Notifications',
  subscriptions: 'Subscriptions',
  login: 'Log in',
  register: 'Sign up',
  'forgot-password': 'Forgot password',
  'reset-password': 'Reset password',
  'mod-center': 'Mod Center',
  status: 'Site status',
  maintenance: 'Maintenance',
};
const languages = {
  html: 'Web Development',
  js: 'p5.js',
  pjs: 'ProcessingJS',
  ctx2d: 'Canvas 2D',
  shader: 'GLSL / Shaders',
  wat: 'WebAssembly / WAT',
  cpp: 'C++',
  python: 'Python',
  ruby: 'Ruby',
};
const docs = {
  processingjs: 'ProcessingJS',
  p5js: 'p5.js',
  ctx2d: 'Canvas 2D',
  'web-development': 'Web Development',
  glsl: 'GLSL / Shaders',
  wat: 'WebAssembly / WAT',
  cpp: 'C++',
  python: 'Python',
  ruby: 'Ruby',
};

export function pageTitle(pathname, heading = '') {
  const parts = pathname
    .split('/')
    .filter(Boolean)
    .map((part) => {
      try {
        return decodeURIComponent(part);
      } catch {
        return part;
      }
    });
  const [page, subpage, entry] = parts;
  let title = pages[page] || 'Page not found';
  if (page === 'project') title = heading || 'Program';
  if (page === 'profile')
    title =
      subpage === 'edit'
        ? 'Edit profile'
        : heading
          ? `${heading} — Profile`
          : 'Profile';
  if (page === 'new') title = `New ${languages[subpage] || 'program'}`;
  if (page === 'docs' && subpage)
    title = `${entry ? `${entry} — ` : ''}${docs[subpage] || subpage} Docs`;
  if (page === 'contests' && subpage === 'new') title = 'Create contest';
  if (page === 'arcade' && subpage) title = `${heading || subpage} — Arcade`;
  if (!page) title = 'Browse';
  return `${title} | CloverCode`;
}
