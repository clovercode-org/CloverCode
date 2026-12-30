/**
 * New C++ program.
 * @module pages/EditorCpp
 */
import { useMemo, useState } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_CPP_FILES } from '../lib/cppProject';
import { useProfileStatus } from '../App';
import ProjectLowerSection from '../components/LazyProjectLowerSection';

/**
 * Editor page with an unsaved C++ draft.
 * @function EditorCpp
 * @memberof module:pages/EditorCpp~
 */
export default function EditorCpp() {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [projectTab, setProjectTab] = useState('documentation');
  const [draft, setProject] = useState(() => ({
    title: 'New C++ Project',
    code: {
      format: 'multifile',
      kind: 'cpp',
      entry: 'main.cpp',
      files: DEFAULT_CPP_FILES.map((file) => ({ ...file })),
    },
    is_published: false,
    newly_made: true,
    type: 'cpp',
  }));

  const userId = session?.user.id;
  const username = profileStatus?.username || 'Not signed in';
  const avatarUrl = profileStatus?.avatar_url;
  const project = useMemo(
    () => ({
      ...draft,
      author_id: userId,
      profiles: {
        id: userId,
        username,
        avatar_url: avatarUrl,
        project_moderators: [],
      },
    }),
    [draft, userId, username, avatarUrl],
  );

  return (
    <main className="project-page">
      <CodeEditor
        project={project}
        setProject={setProject}
        currentUserId={userId}
        openHelpRequests={false}
      />
      <ProjectLowerSection
        documentationSection="cpp"
        isNew={true}
        isPublished={false}
        identity={{
          project,
          currentUserId: userId,
          session,
          profile: profileStatus,
        }}
        tabs={{ projectTab, setProjectTab }}
      />
    </main>
  );
}
