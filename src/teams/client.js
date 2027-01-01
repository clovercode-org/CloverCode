import { supabase } from '../lib/supabase';
import { contentRequest } from '../lib/content-api';
import { shareProjectCode } from '../lib/sharedCode';
import { collaborationApi } from './api';

async function labelAuthors(items) {
  const ids = [...new Set(items.map(item => item.author_id ?? item.author ?? item.member_id).filter(Boolean))];
  const names = new Map();
  for (let i = 0; i < ids.length; i += 80) {
    const { data } = await supabase.from('profiles').select('id,username').in('id', ids.slice(i,i+80));
    for (const profile of data ?? []) names.set(profile.id, profile.username);
  }
  for (const item of items) {
    const id = item.author_id ?? item.author ?? item.member_id;
    item.handle = names.get(id) || id?.slice(0,8) || 'unknown';
  }
}

export async function client() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session) throw Error('Sign in again to continue.');
  const api = collaborationApi((path, options) => contentRequest(path, { session, ...options }));
  return {
    projects: {
      save: api.save,
      async refreshSharedCopy(id) {
        // Only read canonical main after a successful main write. Never copy a branch or preview.
        try {
          const code = await contentRequest('/api/v2/projects/' + encodeURIComponent(id) + '/code', { session });
          await shareProjectCode(supabase,id,code);
        } catch (error) {
          // Like the regular editor, retry on the next member visit, without replaying the commit.
          console.warn('Could not refresh shared program code:', error);
        }
      },
    },
    teams: {
      action: api.action,
      revision: api.revision,
      async overview(id, before) {
        const result = await api.overview(id, before);
        if (!result.enabled) return result;
        const { data: members, error } = await supabase.from('project_contributors')
          .select('user_id').eq('project_id',id).eq('status','accepted');
        if (error && result.role === 'owner') throw error;
        const roles = new Map(result.roles.map(row => [row.member,row.role]));
        const people = [{ member_id:result.owner, role:'owner' }];
        for (const { user_id } of members ?? []) {
          if (user_id !== result.owner) people.push({ member_id:user_id, role:roles.get(user_id) || 'editor' });
        }
        await labelAuthors([...people, ...result.history, ...result.threads, ...result.activity]);
        return { ...result, people };
      },
      async thread(id, tid) {
        const detail = await api.thread(id, tid);
        await labelAuthors([detail.thread, ...detail.replies]);
        return detail;
      },
    },
  };
}

export function describe(error) {
  return error?.message || 'Could not reach CloverCode collaboration.';
}
