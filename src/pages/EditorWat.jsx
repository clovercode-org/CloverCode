import { useMemo, useState } from 'react';
import CodeEditor from '../components/CodeEditor/main';
import { useAuth } from '../lib/AuthContext';
import { DEFAULT_WAT_FILES } from '../lib/watProject';
import { useProfileStatus } from '../App';
import ProjectLowerSection from './project-editor/ProjectLowerSection';

//Handle the new editor and it's contents
export default function EditorWat() {
  const { session } = useAuth();
  const profileStatus = useProfileStatus(session?.user.id);
  const [projectTab, setProjectTab] = useState('documentation');
  const [documentationSection, setDocumentationSection] = useState();
  const [draft, setProject] = useState(() => ({
    title: 'New WebAssembly Project',
    code: {
      format: 'multifile',
      kind: 'wat',
      entry: 'index.js',
      files: DEFAULT_WAT_FILES.map((file) => ({ ...file })),
    },
    is_published: false,
    newly_made: true,
    type: 'wat',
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
        onDocumentationSectionChange={setDocumentationSection}
        project={project}
        setProject={setProject}
        currentUserId={userId}
        openHelpRequests={false}
      />
      <ProjectLowerSection
        documentationSection={documentationSection}
        isNew={true}
        isPublished={false}
        identity={{
          project,
          currentUserId: userId,
          session,
          profile: profileStatus,
        }}
        tabs={{
          projectTab,
          setProjectTab,
        }}
      />
    </main>
  );
}
