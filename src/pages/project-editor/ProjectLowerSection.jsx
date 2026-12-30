/**
 * Everything under the editor on a project page.
 * @module pages/project-editor/ProjectLowerSection
 */
import Guidelines from '../../components/Guidelines';
import DocumentationSections from '../../components/DocumentationSections';
import { getDocumentationSection } from '../../lib/documentationSections';
import Discussion from './Discussion';
import SpinOffs from './SpinOffs';
import Entries from './Entries';
import { useState } from 'react';
import { useLocation } from 'react-router-dom';

const projectTabs = [
  { id: 'discussion', label: 'Discussion' },
  { id: 'documentation', label: 'Documentation' },
  { id: 'spin-offs', label: 'Spin-offs' },
  { id: 'entries', label: 'Entries' },
  { id: 'guidelines', label: 'Guidelines' },
];

/**
 * Renders the tabs and content below a project's editor.
 * @param {Object} props
 * @function ProjectLowerSection
 * @memberof module:pages/project-editor/ProjectLowerSection~
 * @returns {JSX.Element}
 */
export default function ProjectLowerSection({
  documentationSection,
  isNew,
  isPublished,
  identity: { project, session, profile },
  tabs: { projectTab, setProjectTab },
  discussion: { helpRequestCallbackRef } = {},
  entries: { contestData } = {},
}) {
  const location = useLocation();
  const [dismissedLink, setDismissedLink] = useState(null);
  const linkedDiscussion =
    new URLSearchParams(location.search).has('comment') &&
    dismissedLink !== location.key;
  const activeTab = linkedDiscussion && isPublished ? 'discussion' : projectTab;
  return (
    <section className="project-lower-section">
      <div
        className="project-main-tabs"
        role="tablist"
        aria-label="Program information"
      >
        {projectTabs.map(
          (tab) =>
            (tab.id !== 'discussion' || isPublished) &&
            (tab.id !== 'spin-offs' || !isNew) &&
            (tab.id !== 'entries' || contestData?.contest) && (
              <button
                className={`project-main-tab${activeTab === tab.id ? ' is-active' : ''}`}
                id={`project-tab-${tab.id}`}
                key={tab.id}
                onClick={() => {
                  setDismissedLink(location.key);
                  setProjectTab(tab.id);
                }}
                role="tab"
                aria-selected={activeTab === tab.id}
                aria-controls="project-tab-content"
              >
                {tab.label}
              </button>
            ),
        )}
      </div>
      <div
        id="project-tab-content"
        role="tabpanel"
        aria-labelledby={`project-tab-${activeTab}`}
      >
        {activeTab === 'discussion' && isPublished && (
          <Discussion
            session={session}
            project={project}
            profile={profile}
            helpRequestCallbackRef={helpRequestCallbackRef}
          />
        )}
        {activeTab === 'documentation' && (
          <DocumentationSections
            key={documentationSection ?? getDocumentationSection(project)}
            showNavigation={false}
            initialSection={
              documentationSection ?? getDocumentationSection(project)
            }
          />
        )}
        {activeTab === 'guidelines' && (
          <section className="project-tab-message">
            <Guidelines />
          </section>
        )}
        {activeTab === 'spin-offs' && (
          <SpinOffs session={session} project={project} />
        )}
        {activeTab === 'entries' && (
          <Entries project={project} contestData={contestData} />
        )}
      </div>
    </section>
  );
}
