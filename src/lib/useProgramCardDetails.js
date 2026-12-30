import { useEffect, useState } from 'react';
import { supabase } from './supabase';

/** Fetch card authors and contributor memberships once per visible batch, not per card. */
export default function useProgramCardDetails(projects) {
  const [details, setDetails] = useState(() => new Map());
  const ids = [...new Set(projects.map((project) => project.id))]
    .sort()
    .join(',');
  useEffect(() => {
    if (!ids) return;
    const controller = new AbortController();
    async function load() {
      const { data, error } = await supabase
        .from('projects')
        .select('id,author_id,project_contributors(user_id,created_at)')
        .in('id', ids.split(','))
        .abortSignal(controller.signal);
      if (error || controller.signal.aborted) return;
      const profileIds = [
        ...new Set(
          (data ?? [])
            .flatMap((project) => [
              project.author_id,
              ...(project.project_contributors ?? []).map((row) => row.user_id),
            ])
            .filter(Boolean),
        ),
      ];
      const { data: profiles } = profileIds.length
        ? await supabase
            .from('profiles')
            .select('id,username,project_moderators(role)')
            .in('id', profileIds)
            .abortSignal(controller.signal)
        : { data: [] };
      if (controller.signal.aborted) return;
      const byId = new Map(
        (profiles ?? []).map((profile) => [profile.id, profile]),
      );
      setDetails(
        new Map(
          (data ?? []).map((project) => [
            project.id,
            {
              ...project,
              profiles: byId.get(project.author_id),
              project_contributors: [...(project.project_contributors ?? [])]
                .sort(
                  (a, b) =>
                    (a.created_at ?? '').localeCompare(b.created_at ?? '') ||
                    a.user_id.localeCompare(b.user_id),
                )
                .map((row) => ({ ...row, profiles: byId.get(row.user_id) })),
            },
          ]),
        ),
      );
    }
    void load().catch(() => {
      /* Cards remain usable if optional bylines cannot load. */
    });
    return () => controller.abort();
  }, [ids]);
  return projects.map((project) => {
    const detail = details.get(project.id);
    return detail
      ? { ...project, ...detail, profiles: detail.profiles ?? project.profiles }
      : project;
  });
}
