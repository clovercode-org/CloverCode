/**
 * The editor: file state, preview source and saving.
 * @module components/CodeEditor/main
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useNavigate } from 'react-router-dom';
import buildJs, {
  getProjectJsRenderer,
  stripRendererDirective,
} from '../../lib/JSCodeBuilder';
import useUnsavedWarning from '../../lib/useUnsavedWarning';
import useLivePreview from '../../lib/useLivePreview';
import {
  bundleProjectFiles,
  getStarterContent,
  isHtmlFile,
  keepEntryFirst,
  normalizeFileName,
  parseHtmlProjectFiles,
  sortFilesForTabs,
} from '../../lib/projectFiles';
import {
  getShaderPassStarter,
  getShaderProjectFiles,
  getShaderRuntimeUrl,
  DEFAULT_SHADER_BUFFER_OPTIONS,
  SHADER_ASSETS,
} from '../../lib/shaderProject';
import { CPP_FILE_ERROR, CPP_FILE_RE } from '../../lib/cppProject';
import {
  buildWatPreviewHtml,
  parseWatProjectFiles,
} from '../../lib/watProject';

import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { uploadDataUrl } from '../../lib/storage';
import { getCanvasDimension } from '../../lib/canvasDimensions';
import { getDocumentationSection } from '../../lib/documentationSections';

// Components
import Heading from './Heading';
import ActionBar from './ActionBar';
import Workspace from './Workspace';
import SaveSignInPrompt from './Modals/SaveSignInPrompt';

// Save
import saveProgram from './save-program';

function buildPreviewCode(input) {
  if (input.projectType === 'wat') {
    const sourceKey = getWatSourceKey(input.files);
    const compilation =
      input.watCompilation?.sourceKey === sourceKey
        ? input.watCompilation
        : null;
    return {
      format: 'single',
      source: buildWatPreviewHtml({
        source:
          input.files.find((file) => file.name.toLowerCase() === 'index.js')
            ?.content ?? '',
        modules:
          compilation?.status === 'ready' ? compilation.modules : undefined,
        error: compilation?.status === 'error' ? compilation.error : '',
        compiling: !compilation || compilation.status === 'compiling',
        width: input.canvasWidth,
        height: input.canvasHeight,
      }),
    };
  }
  return {
    format: 'single',
    source:
      input.projectType === 'js'
        ? buildJs(
            input.canvasWidth,
            input.canvasHeight,
            input.editorTitle,
            input.editedSource,
            input.livePlan,
            input.jsRenderer,
          )
        : bundleProjectFiles(
            input.isShaderMode ? input.liveShaderProjectFiles : input.files,
            input.safePreviewEntry,
          ),
  };
}

function getWatSourceKey(files) {
  return JSON.stringify(
    files
      .filter((file) => /\.wat$/i.test(file.name))
      .map(({ name, content }) => ({ name, content })),
  );
}

/**
 * Converts older html/css/js code into one HTML page.
 * @param {Object} code
 * @returns {string}
 * @function toSingleHtml
 * @memberof module:components/CodeEditor/main~
 */
function toSingleHtml(code) {
  if (code?.format === 'single') return code?.source;
  return `<!doctype html>
<html>
  <head>
    <meta charset="utf-8">
    <style>
      ${code?.css ?? ''}
    </style>
  </head>
  <body>
    ${code?.html ?? ''}
    <script>
    ${code?.js ?? ''}
    </script>
  </body>
</html>`;
}

/**
 * Recovers the sketch from any saved format, including wrapped PJS pages. Falls back to the sample.
 * @param {Object|string} code
 * @returns {string}
 * @function getJsSource
 * @memberof module:components/CodeEditor/main~
 */
function getJsSource(code) {
  if (typeof code === 'string') return code;
  if (code?.format === 'pjs' && typeof code.source === 'string')
    return code.source;
  if (code?.format === 'single' && typeof code.source === 'string') {
    const scriptMatch = [
      ...code.source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi),
    ].at(-1);
    if (!scriptMatch) return code.source;

    const wrappedCode = scriptMatch[1].trim();
    const pjsMatch = wrappedCode.match(
      /^const\s+Program\s*=\s*\(\)\s*=>\s*\{([\s\S]*)\};\s*try\s*\{\s*runPJS\(Program(?:\)|,)/,
    );
    if (pjsMatch) return pjsMatch[1].trim();
    return wrappedCode;
  }
  return sampleP5;
}

/**
 * @param {Object} code
 * @returns {boolean}
 * @function isPjsCode
 * @memberof module:components/CodeEditor/main~
 */
function isPjsCode(code) {
  if (code?.format === 'multifile') return false;
  return (
    code?.format === 'pjs' ||
    (code?.format === 'single' &&
      typeof code.source === 'string' &&
      (/processing\.js/.test(code.source) ||
        /runPJS\(Program\)/.test(code.source)))
  );
}
//Someone please make an actually serious example, I won't cause I don't want to hurt any feelings. - Bearkirb
const sampleP5 = `// you can load fonts using "///font:font name" (case sensitive).
// ANY font from Google Fonts is supported.
///font:Jura

// setup runs once on program start
function setup() {
  createCanvas(400, 400);
  textAlign(LEFT, TOP);
  textFont("Jura", 20)
}

// draw runs once per frame
function draw() {
  background(0, 0, 0);
  fill(255, 0, 0);
  ellipse(200, 200, 100, 100);
  fill(255);
  text("Never dig straight down.\\n    -- Sun Tzu, probably", 10, 10);
}`;

/**
 * @param {Object} props Project, current user, dialog openers and documentation entry.
 * @function CodeEditor
 * @memberof module:components/CodeEditor/main~
 */
export default function CodeEditor({
  collaboration,
  project,
  setProject,
  projectTab,
  setProjectTab,
  currentUserId,
  helpRequestCallbackRef,
  setProjectActionError,
  documentation,
  onDocumentationSectionChange,
  contestRules,
}) {
  const { session } = useAuth();
  const navigate = useNavigate();
  //More bearkirb refactor magnets nooooooo
  const isShaderMode =
    project?.type === 'shader' || project?.code?.kind === 'shader';
  const isWatMode = project?.type === 'wat' || project?.code?.kind === 'wat';
  const isCppMode = project?.type === 'cpp' || project?.code?.kind === 'cpp';
  const projectType = isCppMode
    ? 'cpp'
    : isWatMode
      ? 'wat'
      : isShaderMode
        ? 'shader'
        : (project?.type ?? (isPjsCode(project?.code) ? 'js' : 'html'));
  const canReorderFiles = projectType === 'html';
  const orderFiles = canReorderFiles ? keepEntryFirst : sortFilesForTabs;
  const editorReady = Boolean(project);
  const canvasWidth = getCanvasDimension(
    project?.canvas_width ?? project?.code?.canvasWidth,
  );
  const canvasHeight = getCanvasDimension(
    project?.canvas_height ?? project?.code?.canvasHeight,
  );

  const initialHtmlState = useMemo(
    () =>
      isWatMode
        ? parseWatProjectFiles(project?.code)
        : parseHtmlProjectFiles(project?.code),
    [project?.code, isWatMode],
  );
  const [files, setFiles] = useState(initialHtmlState.files);
  const [entryFile, setEntryFile] = useState(initialHtmlState.entry);
  const [activeFileName, setActiveFileName] = useState(() =>
    isShaderMode &&
    initialHtmlState.files.some((file) => file.name === 'image.glsl')
      ? 'image.glsl'
      : isWatMode
        ? (initialHtmlState.files.find((file) => /\.wat$/i.test(file.name))
            ?.name ?? initialHtmlState.entry)
        : initialHtmlState.entry,
  );
  const [previewEntry, setPreviewEntry] = useState(initialHtmlState.entry);

  const [editedSource, setEditedSource] = useState(() =>
    projectType === 'js'
      ? stripRendererDirective(getJsSource(project?.code))
      : '',
  );
  const [jsRenderer, setJsRenderer] = useState(() =>
    getProjectJsRenderer(project),
  );

  const [savingProject, setSavingProject] = useState(false);
  const [saveSignInOpen, setSaveSignInOpen] = useState(false);
  const closeSaveSignIn = useCallback(() => setSaveSignInOpen(false), []);
  const saveInProgress = useRef(false);
  const saveShortcutRef = useRef(() => {});
  const [editorTitle, setEditorTitle] = useState(
    project?.title ?? 'New Project',
  );
  const previewRef = useRef(null);
  // Separate, because previewRef users expect the sandboxed preview's methods.
  const cppRef = useRef(null);
  const [previewVersion, setPreviewVersion] = useState(0);
  const [saveProjectError, setSaveProjectError] = useState('');
  const [saveProjectStatus, setSaveProjectStatus] = useState('');
  useEffect(() => {
    if (!saveProjectStatus || savingProject) return;
    const timer = window.setTimeout(() => setSaveProjectStatus(''), 2000);
    return () => window.clearTimeout(timer);
  }, [saveProjectStatus, savingProject]);
  const [shaderBufferOptions, setShaderBufferOptions] = useState(
    () => project?.code?.shaderBufferOptions ?? {},
  );
  const [shaderPaused, setShaderPaused] = useState(false);
  const [watCompilation, setWatCompilation] = useState(null);
  const watFilesKey = getWatSourceKey(files);

  //handle wat
  useEffect(() => {
    if (!isWatMode) return undefined;
    let active = true;
    const watFiles = JSON.parse(watFilesKey);
    import('../../lib/watCompiler.js')
      .then(({ compileWatFiles }) => compileWatFiles(watFiles))
      .then((modules) => {
        if (active)
          setWatCompilation({
            sourceKey: watFilesKey,
            status: 'ready',
            modules,
          });
      })
      .catch((error) => {
        if (active)
          setWatCompilation({
            sourceKey: watFilesKey,
            status: 'error',
            error: error instanceof Error ? error.message : String(error),
          });
      });
    return () => {
      active = false;
    };
  }, [isWatMode, watFilesKey]);

  const documentationSection = getDocumentationSection(project, {
    renderer: projectType === 'js' ? jsRenderer : undefined,
    activeFileName,
  });
  useEffect(() => {
    onDocumentationSectionChange?.(documentationSection);
  }, [documentationSection, onDocumentationSectionChange]);
  const shaderFiles = useMemo(
    () =>
      isShaderMode
        ? files
            .filter((file) => file.name.toLowerCase().endsWith('.glsl'))
            .map((file) => file.name)
        : [],
    [files, isShaderMode],
  );
  const hiddenFileNames = isShaderMode
    ? files
        .filter((file) => !file.name.toLowerCase().endsWith('.glsl'))
        .map((file) => file.name)
    : [];
  const shaderRuntimeUrl = useMemo(
    () => getShaderRuntimeUrl(window.location.origin, import.meta.env.BASE_URL),
    [],
  );
  const liveShaderProjectFiles = useMemo(
    () =>
      isShaderMode
        ? getShaderProjectFiles(files, shaderFiles, shaderRuntimeUrl)
        : files,
    [files, isShaderMode, shaderFiles, shaderRuntimeUrl],
  );
  const savedShaderProjectFiles = useMemo(
    () =>
      isShaderMode
        ? getShaderProjectFiles(
            files,
            shaderFiles,
            shaderRuntimeUrl,
            shaderBufferOptions,
          )
        : files,
    [files, isShaderMode, shaderBufferOptions, shaderFiles, shaderRuntimeUrl],
  );

  const safePreviewEntry = useMemo(() => {
    if (projectType !== 'html') return entryFile;
    if (
      files.some(
        (file) =>
          file.name.toLowerCase() === previewEntry.toLowerCase() &&
          isHtmlFile(file.name),
      )
    ) {
      return files.find(
        (file) => file.name.toLowerCase() === previewEntry.toLowerCase(),
      ).name;
    }
    return entryFile;
  }, [entryFile, files, previewEntry, projectType]);

  const projectKey = project?.id ?? (project?.newly_made ? '__new__' : '');
  const [autoPreview, setAutoPreview] = useState(() => {
    try {
      return localStorage.getItem('clover:auto-preview') !== 'false';
    } catch {
      return true;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem('clover:auto-preview', String(autoPreview));
    } catch {
      /* Storage may be unavailable. */
    }
  }, [autoPreview]);
  const previewInput = useMemo(
    () => ({
      canvasHeight,
      canvasWidth,
      editedSource,
      editorTitle,
      files,
      jsRenderer,
      autoPreview,
      isShaderMode,
      liveShaderProjectFiles,
      projectType,
      safePreviewEntry,
      projectKey,
      entryFile,
      watCompilation,
    }),
    [
      canvasHeight,
      canvasWidth,
      editedSource,
      editorTitle,
      files,
      jsRenderer,
      autoPreview,
      isShaderMode,
      liveShaderProjectFiles,
      projectType,
      safePreviewEntry,
      projectKey,
      entryFile,
      watCompilation,
    ],
  );
  const [settledPreview, flushPreview] = useLivePreview(
    previewInput,
    previewRef,
  );
  const liveCode = useMemo(
    () => buildPreviewCode(settledPreview),
    [settledPreview],
  );

  // null means "take a fresh snapshot of the saved code on the next render"
  const snapshot = [
    editedSource,
    jsRenderer,
    files,
    JSON.stringify([
      shaderBufferOptions,
      project?.newly_made
        ? [
            editorTitle,
            project.canvas_width,
            project.canvas_height,
            project.tags,
            project.is_published,
            project.is_hidden,
            project.pendingContributors,
          ]
        : null,
    ]),
  ];
  const [savedSnapshot, setSavedSnapshot] = useState(snapshot);
  if (savedSnapshot === null) setSavedSnapshot(snapshot);
  const isSaved =
    savedSnapshot !== null &&
    snapshot[0] === savedSnapshot[0] &&
    snapshot[1] === savedSnapshot[1] &&
    snapshot[3] === savedSnapshot[3] &&
    (snapshot[2] === savedSnapshot[2] ||
      (snapshot[2].length === savedSnapshot[2].length &&
        snapshot[2].every(
          (file, index) =>
            file.name === savedSnapshot[2][index].name &&
            file.content === savedSnapshot[2][index].content,
        )));
  const dirty = savedSnapshot !== null && !isSaved;
  useUnsavedWarning(dirty && (!collaboration || collaboration.canWrite));
  const [message, setMessage] = useState('');
  const onDirty = collaboration?.onDirty;
  useLayoutEffect(() => {
    onDirty?.(dirty);
    return () => onDirty?.(false);
  }, [dirty, onDirty]);

  // Keep local editor state in step with the `project` prop. This runs during render
  // (React's "adjusting state when a prop changes" pattern) instead of in an effect, so
  // the editor never paints one frame of stale files.
  const [syncedTitle, setSyncedTitle] = useState(project?.title);
  if (syncedTitle !== project?.title) {
    setSyncedTitle(project?.title);
    setEditorTitle(project?.title || 'New Project');
  }

  const [syncedProject, setSyncedProject] = useState({
    key: projectKey,
    code: project?.code,
    type: projectType,
  });
  if (
    syncedProject.key !== projectKey ||
    syncedProject.code !== project?.code ||
    syncedProject.type !== projectType
  ) {
    const switchedProject = syncedProject.key !== projectKey;
    setSyncedProject({
      key: projectKey,
      code: project?.code,
      type: projectType,
    });
    setShaderBufferOptions(project?.code?.shaderBufferOptions ?? {});
    setShaderPaused(false);
    setSavedSnapshot(null);

    if (projectType === 'js') {
      setEditedSource(stripRendererDirective(getJsSource(project?.code)));
      setJsRenderer(getProjectJsRenderer(project));
    } else {
      const parsed = isWatMode
        ? parseWatProjectFiles(project?.code)
        : parseHtmlProjectFiles(project?.code);
      const defaultActiveFile = isShaderMode
        ? (parsed.files.find((file) => file.name === 'image.glsl')?.name ??
          parsed.entry)
        : isWatMode
          ? (parsed.files.find((file) => /\.wat$/i.test(file.name))?.name ??
            parsed.entry)
          : parsed.entry;
      const keepName = (
        current,
        predicate = () => true,
        fallback = defaultActiveFile,
      ) => {
        const match = parsed.files.find(
          (file) =>
            file.name.toLowerCase() === current.toLowerCase() &&
            predicate(file),
        );
        return !switchedProject && match ? match.name : fallback;
      };
      setFiles(parsed.files);
      setEntryFile(parsed.entry);
      setActiveFileName((current) => keepName(current));
      setPreviewEntry((current) =>
        keepName(current, (file) => isHtmlFile(file.name), parsed.entry),
      );
    }
  }

  // Allow clicking local <a href="about.html"> links inside the HTML preview iframe
  useEffect(() => {
    if (projectType !== 'html') return undefined;

    /**
     * Follows links between HTML files clicked in the preview.
     * @param {MessageEvent} event
     * @function handlePreviewMessage
     * @memberof module:components/CodeEditor/main~
     */
    function handlePreviewMessage(event) {
      if (!previewRef.current?.isMessageFromPreview(event.source)) return;
      if (!event.data || event.data.type !== 'kacl:navigate-file') return;
      const targetName = event.data.file;
      if (typeof targetName !== 'string') return;
      const match = files.find(
        (file) =>
          file.name.toLowerCase() === targetName.toLowerCase() &&
          isHtmlFile(file.name),
      );
      if (match) {
        setPreviewEntry(match.name);
        setPreviewVersion((version) => version + 1);
      }
    }

    window.addEventListener('message', handlePreviewMessage);
    return () => window.removeEventListener('message', handlePreviewMessage);
  }, [files, projectType]);

  /**
   * Clears the save error and status messages.
   * @function clearSaveNotices
   * @memberof module:components/CodeEditor/main~
   */
  function clearSaveNotices() {
    setSaveProjectError('');
    setSaveProjectStatus('');
  }

  /**
   * @param {string} fileName
   * @param {string} content
   * @function updateFileContent
   * @memberof module:components/CodeEditor/main~
   */
  function updateFileContent(fileName, content) {
    setFiles((current) =>
      current.map((file) =>
        file.name === fileName ? { ...file, content } : file,
      ),
    );
    clearSaveNotices();
  }

  /**
   * Adds a file. Shader projects accept only .glsl.
   * @param {string} rawName
   * @returns {Object} `ok` with `name` or `error`.
   * @function addFile
   * @memberof module:components/CodeEditor/main~
   */
  function addFile(rawName) {
    if (isShaderMode && !/\.glsl$/i.test(rawName.trim())) {
      return {
        ok: false,
        error: 'Shader passes must use the .glsl file extension.',
      };
    }
    if (isCppMode && !CPP_FILE_RE.test(rawName.trim())) {
      return { ok: false, error: CPP_FILE_ERROR };
    }
    if (isWatMode && !/\.wat$/i.test(rawName.trim())) {
      return {
        ok: false,
        error: 'WAT projects accept additional .wat modules only.',
      };
    }

    const normalized = normalizeFileName(rawName);
    if (!normalized.ok) return normalized;

    const exists = files.some(
      (file) => file.name.toLowerCase() === normalized.name.toLowerCase(),
    );
    if (exists) {
      return {
        ok: false,
        error: `A file named "${normalized.name}" already exists.`,
      };
    }

    const newFile = {
      name: normalized.name,
      content: isShaderMode
        ? getShaderPassStarter(normalized.name)
        : getStarterContent(normalized.name),
    };
    setFiles((current) => orderFiles([...current, newFile], entryFile));
    setActiveFileName(newFile.name);
    clearSaveNotices();
    return { ok: true, name: newFile.name };
  }

  /**
   * Renames a file. The entry file cannot be renamed.
   * @param {string} oldName
   * @param {string} rawNewName
   * @returns {Object} `ok` with `name` or `error`.
   * @function renameFile
   * @memberof module:components/CodeEditor/main~
   */
  function renameFile(oldName, rawNewName) {
    //Check this before any possible ok returns.  Note to Bearkirb: If statement forest could be trimmed later. --it is later and I still haven't saddddd
    if (isShaderMode && !/\.glsl$/i.test(rawNewName.trim())) {
      return {
        ok: false,
        error: 'Shader passes must use the .glsl file extension.',
      };
    }
    //remembered this time.
    if (isCppMode && !CPP_FILE_RE.test(rawNewName.trim())) {
      return { ok: false, error: CPP_FILE_ERROR };
    }
    if (isWatMode && !/\.wat$/i.test(rawNewName.trim())) {
      return {
        ok: false,
        error: 'WAT modules must use the .wat file extension.',
      };
    }

    if (oldName.toLowerCase() === entryFile.toLowerCase()) {
      return {
        ok: false,
        error: `The entry file "${entryFile}" cannot be renamed.`,
      };
    }

    const normalized = normalizeFileName(rawNewName);
    if (!normalized.ok) return normalized;

    if (
      normalized.name.toLowerCase() === oldName.toLowerCase() &&
      normalized.name === oldName
    ) {
      return { ok: true, name: oldName };
    }

    const conflict = files.some(
      (file) =>
        file.name !== oldName &&
        file.name.toLowerCase() === normalized.name.toLowerCase(),
    );
    if (conflict) {
      return {
        ok: false,
        error: `A file named "${normalized.name}" already exists.`,
      };
    }

    setFiles((current) =>
      orderFiles(
        current.map((file) =>
          file.name === oldName ? { ...file, name: normalized.name } : file,
        ),
        entryFile,
      ),
    );
    if (activeFileName === oldName) setActiveFileName(normalized.name);
    if (previewEntry === oldName) {
      setPreviewEntry(
        isHtmlFile(normalized.name) ? normalized.name : entryFile,
      );
    }
    clearSaveNotices();
    return { ok: true, name: normalized.name };
  }

  /**
   * Moves a file's tab.  The entry file always stays first.
   * @param {string} fileName
   * @param {number} index Position among the other files
   * @function moveFile
   * @memberof module:components/CodeEditor/main~
   */
  function moveFile(fileName, index) {
    setFiles((current) => {
      const moved = current.find((file) => file.name === fileName);
      if (!moved) return current;

      const next = current.filter((file) => file !== moved);
      next.splice(index, 0, moved);

      return keepEntryFirst(next, entryFile);
    });

    clearSaveNotices();
  }

  /**
   * Deletes a file. The entry file cannot be deleted.
   * @param {string} fileName
   * @returns {Object} `ok`, and `error` on failure.
   * @function deleteFile
   * @memberof module:components/CodeEditor/main~
   */
  function deleteFile(fileName) {
    if (fileName.toLowerCase() === entryFile.toLowerCase()) {
      return {
        ok: false,
        error: `The entry file "${entryFile}" cannot be deleted.`,
      };
    }

    const index = files.findIndex((file) => file.name === fileName);
    if (index === -1) return { ok: true };
    const next = files.filter((file) => file.name !== fileName);

    setFiles(next);
    if (activeFileName === fileName) {
      const fallback = next[Math.max(0, index - 1)] ?? next[0];
      setActiveFileName(fallback ? fallback.name : entryFile);
    }
    if (previewEntry === fileName) {
      setPreviewEntry(entryFile);
    }
    clearSaveNotices();
    return { ok: true };
  }

  /**
   * @param {'p5'|'pjs'} nextRenderer
   * @function changeJsRenderer
   * @memberof module:components/CodeEditor/main~
   */
  function changeJsRenderer(nextRenderer) {
    if (projectType !== 'js') return;
    if (!['pjs', 'p5', 'ctx2d'].includes(nextRenderer)) return;
    setJsRenderer(nextRenderer);
    flushPreview({ ...previewInput, jsRenderer: nextRenderer });
    clearSaveNotices();
  }

  /**
   * Reloads the preview.
   * @function restartProgram
   * @memberof module:components/CodeEditor/main~
   */
  function restartProgram() {
    flushPreview(previewInput);
    setPreviewVersion((version) => version + 1);
  }

  /**
   * @param {boolean} [spinoff] Save as a copy.
   * @returns {Promise<void>}
   * @function save
   * @memberof module:components/CodeEditor/main~
   */
  async function save(spinoff = false) {
    if (!session?.user?.id) {
      setSaveSignInOpen(true);
      return;
    }
    setSaveSignInOpen(false);
    if (saveInProgress.current || savingProject || saveProjectStatus) return;
    saveInProgress.current = true;
    try {
      if (collaboration) {
        if (!collaboration.canWrite || collaboration.busy) return;
        const code =
          projectType === 'js'
            ? {
                format: 'pjs',
                source: editedSource,
                renderer: jsRenderer,
                canvasWidth,
                canvasHeight,
              }
            : {
                format: 'multifile',
                entry: entryFile,
                canvasWidth,
                canvasHeight,
                files: (isShaderMode ? savedShaderProjectFiles : files).map(
                  ({ name, content }) => ({ name, content }),
                ),
                ...(['shader', 'wat', 'cpp'].includes(projectType)
                  ? { kind: projectType }
                  : {}),
                ...(isShaderMode ? { shaderBufferOptions } : {}),
              };
        setSavingProject(true);
        try {
          if (
            await collaboration.save(code, message.trim() || 'Update project')
          ) {
            setSavedSnapshot(snapshot);
            setMessage('');
          }
        } finally {
          setSavingProject(false);
        }
        return;
      }
      await saveProgram({
        session,
        project,
        supabase,

        previewRef,
        cppRef,
        editorTitle,
        liveCode: buildPreviewCode(previewInput),
        editedSource,
        jsRenderer,
        shouldSaveAsSpinOff: spinoff,

        // Without these, saving an HTML project flattened every file into one bundled page.
        editedFiles:
          projectType !== 'js'
            ? isShaderMode
              ? savedShaderProjectFiles
              : files
            : undefined,
        shaderBufferOptions: isShaderMode ? shaderBufferOptions : undefined,
        entryFile,

        setSavingProject,
        setSaveProjectError,
        setSaveProjectStatus,
        setProject,
        editorReady,
        uploadThumbnail: uploadDataUrl,
        setEditorTitle,
        navigate: (path) => navigate(path, { state: { saved: true } }),
      });
    } finally {
      saveInProgress.current = false;
    }
  }

  useLayoutEffect(() => {
    saveShortcutRef.current = () => {
      if (collaboration) {
        if (editorReady && collaboration.canWrite && !collaboration.busy)
          void save();
        return;
      }
      const userId = session?.user?.id;
      const isOwner = Boolean(userId && userId === project?.author_id);
      const isContributor = Boolean(
        userId &&
        project?.project_contributors?.some(
          (contributor) => contributor.user_id === userId,
        ),
      );
      if (editorReady && (project?.newly_made || isOwner || isContributor))
        void save();
    };
  });

  const saveFromShortcut = useCallback(() => saveShortcutRef.current(), []);

  useEffect(() => {
    const onKeyDown = (event) => {
      if (
        !(event.ctrlKey || event.metaKey) ||
        event.altKey ||
        event.shiftKey ||
        !(
          event.code === 'KeyS' ||
          event.key?.toLowerCase() === 's' ||
          event.key === '\u0013'
        )
      )
        return;
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!event.repeat) saveFromShortcut();
    };
    const onPreviewSave = (event) => {
      if (
        event.data?.type !== 'clover:save-program' ||
        !previewRef.current?.isMessageFromPreview(event.source)
      )
        return;
      saveFromShortcut();
    };
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('message', onPreviewSave);
    return () => {
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('message', onPreviewSave);
    };
  }, [saveFromShortcut]);

  return (
    <div>
      {!collaboration && (
        <Heading
          project={{ ...project, title: editorTitle }}
          setProject={setProject}
          currentUserId={currentUserId}
          documentation={documentation}
          setProjectActionError={setProjectActionError}
          contestRules={contestRules}
        />
      )}
      <Workspace
        type={projectType}
        data={{
          editorTitle,
          readOnlyTitle: Boolean(collaboration),
          setEditorTitle,
          editorReady,
          saveFromShortcut,
          autoPreview,
          setAutoPreview: isCppMode ? undefined : setAutoPreview,
          allowFullscreen: !isCppMode,
          editedSource,
          setEditedSource,
          setSaveProjectError,
          setSaveProjectStatus,
          previewVersion,
          previewRef,
          cppRef,
          projectId: project?.id,
          viewerId: currentUserId,
          liveCode,
          // HTML multi-file state
          files,
          entryFile,
          activeFileName,
          hiddenFileNames, // I mean this is getting silly, but not super necessary to fix rn.  Soon, next hting I swear.
          lockedFileNames: isShaderMode
            ? ['image.glsl']
            : isWatMode || isCppMode
              ? [entryFile]
              : [],
          allowFileAdd: true,
          fileAddTitle: isShaderMode
            ? 'Add a GLSL buffer pass'
            : isWatMode
              ? 'Add a WAT module (.wat)'
              : isCppMode
                ? 'Add a C++ source or header file'
                : undefined,
          fileNamePlaceholder: isShaderMode
            ? 'buffer-name.glsl'
            : isWatMode
              ? 'module.wat'
              : isCppMode
                ? 'utils.cpp'
                : undefined,
          editorLabel: isShaderMode
            ? 'GLSL ES 3'
            : isCppMode
              ? 'C++'
              : undefined,
          shaderAssets: isShaderMode ? SHADER_ASSETS : [],
          shaderBufferOptions,
          setShaderBufferOptions,
          shaderPaused,
          setShaderPaused,
          defaultShaderBufferOptions: DEFAULT_SHADER_BUFFER_OPTIONS,
          setActiveFileName,
          updateFileContent,
          addFile,
          renameFile,
          deleteFile,
          moveFile: canReorderFiles ? moveFile : undefined,
          // JS renderer dropdown state
          jsRenderer,
          changeJsRenderer,
          canvasWidth,
          canvasHeight,
        }}
      >
        {collaboration ? (
          <div className="team-row team-actions">
            {!isCppMode && (
              <button type="button" onClick={restartProgram}>
                Restart
              </button>
            )}
            {collaboration.canWrite ? (
              <>
                {!collaboration.resolving && (
                  <input
                    aria-label="Commit message"
                    placeholder="Describe your changes"
                    maxLength={200}
                    value={message}
                    onChange={(event) => setMessage(event.target.value)}
                  />
                )}
                <button
                  type="button"
                  className="button-primary"
                  disabled={savingProject || collaboration.busy}
                  onClick={() => save()}
                >
                  {collaboration.resolving
                    ? 'Save resolution'
                    : 'Commit changes'}
                </button>
              </>
            ) : (
              <span>Preview only · Changes here won’t be saved</span>
            )}
          </div>
        ) : (
          <ActionBar
            data={{
              project,
              currentUserId,
              setProject,
              projectTab,
              setProjectTab,
              onApply: (settings) => {
                if (settings.title !== undefined)
                  setEditorTitle(settings.title);
                setProject((current) => ({ ...current, ...settings }));
              },
              helpRequestCallbackRef,
              savingProject,
              save,
              editorReady,
              documentation,
              restartProgram: isCppMode ? undefined : restartProgram,
              saveProjectError,
              saveProjectStatus,
            }}
          />
        )}
        {saveSignInOpen && !session?.user?.id && (
          <SaveSignInPrompt onClose={closeSaveSignIn} />
        )}
      </Workspace>
    </div>
  );
}
