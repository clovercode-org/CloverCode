/**
 * Code editor, file tabs, preview and shader tools.
 * @module components/CodeEditor/Workspace
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import CodeMirror from './SourceEditor';
import SandboxPreview from '../SandboxPreview';
import { setDiagnostics } from '@codemirror/lint';
import { cppDiagnostics } from '../../lib/cppDiagnostics';
import CppOutput from './CppOutput';
import PythonOutput from './PythonOutput';
import { pythonDiagnostics } from '../../lib/pythonDiagnostics';
import { python } from '@codemirror/lang-python';
import RubyOutput from './RubyOutput';
import { rubyDiagnostics } from '../../lib/rubyDiagnostics';
import { ruby } from '@codemirror/legacy-modes/mode/ruby';
import { rubyFolding } from '../../lib/rubyFolding';
import MobileTabs from './MobileTabs';
import WorkspaceDivider from './WorkspaceDivider';
import ConsolePanel from './ConsolePanel';
import { cpp } from '@codemirror/lang-cpp';
import { css as cssLang } from '@codemirror/lang-css';
import { html as htmlLang } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { glsl as glslLang } from 'codemirror-lang-glsl';
import FullscreenButton from './Buttons/FullscreenButton';
import { getFileExtension } from '../../lib/projectFiles';
import useEditorTheme from '../../lib/useEditorTheme';
import usePreviewFullscreen from '../../lib/usePreviewFullscreen';
import { editorSyntaxThemes } from '../../lib/editorSyntaxTheme';
import { editorValueTools } from '../../lib/editorValueToolsExtension';
import { editorSearch } from '../../lib/editorSearch';
import { editorControlIcon } from '../../lib/editorControlIcon';
import { editorCommentFolding } from '../../lib/editorCommentFolding';
import { editorDocComments } from '../../lib/editorDocComments';
import { editorFoldMemory } from '../../lib/editorFoldMemory';
import { editorUnfoldScroll } from '../../lib/editorUnfoldScroll';
import { editorTabKey } from '../../lib/editorTabKey';
import { editorDefinitions } from '../../lib/editorDefinitions';
import { editorIndentGuides } from '../../lib/editorIndentGuides';
import { editorLineScroll } from '../../lib/editorLineScroll';
import { watLanguage } from '../../lib/watLanguage';
import {
  foldAll,
  foldGutter,
  indentUnit,
  StreamLanguage,
} from '@codemirror/language';
import { EditorState, Prec } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import {
  getSearchQuery,
  openSearchPanel,
  searchPanelOpen,
  setSearchQuery,
} from '@codemirror/search';

const editorBasicSetup = { foldGutter: false };
const INDENT_STORAGE_KEY = 'clover:indent-size';

/** @returns {number} The saved indent width, 2 unless 4 was chosen. */
function savedIndentSize() {
  try {
    return localStorage.getItem(INDENT_STORAGE_KEY) === '4' ? 4 : 2;
  } catch {
    return 2;
  }
}

const GUIDES_STORAGE_KEY = 'clover:indent-guides';
/**
 * @returns {boolean} Whether to show indent guides.  On by default
 */
function savedIndentGuides() {
  try {
    return localStorage.getItem(GUIDES_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
}

const editorFoldKeymap = Prec.highest(
  keymap.of([{ key: 'Ctrl-Alt-0', run: foldAll, preventDefault: true }]),
);
const editorFoldGutter = foldGutter({
  markerDOM(open) {
    const marker = document.createElement('span');
    marker.title = open ? 'Fold line' : 'Unfold line';
    marker.append(editorControlIcon(open ? 'down' : 'right'));
    return marker;
  },
});

const rubyLanguage = StreamLanguage.define(ruby);

const FILE_LANGUAGE_BY_EXTENSION = {
  html: htmlLang,
  htm: htmlLang,
  svg: htmlLang,
  xml: htmlLang,
  css: cssLang,
  js: javascript,
  mjs: javascript,
  cjs: javascript,
  json: javascript,
  glsl: glslLang,
  vglsl: glslLang,
  fglsl: glslLang,
  vert: glslLang,
  frag: glslLang,
  cpp: cpp,
  cc: cpp,
  cxx: cpp,
  h: cpp,
  hpp: cpp,
  wat: () => watLanguage,
  py: python,
  rb: () => [rubyLanguage, rubyFolding],
};

// Picks the CodeMirror language support for a file. Unknown types (txt, md, csv, ...)
// fall back to plain text instead of being mis-highlighted.
/**
 * CodeMirror language support for a file. Unknown types are plain text.
 * @param {string} fileName
 * @param {boolean} isJsMode
 * @returns {Array}
 * @function getExtensionsForFile
 * @memberof module:components/CodeEditor/Workspace~
 */
function getExtensionsForFile(fileName, isJsMode) {
  if (isJsMode) return [javascript()];
  const createLanguage = FILE_LANGUAGE_BY_EXTENSION[getFileExtension(fileName)];
  return createLanguage ? [createLanguage()] : [];
}
/**
 * @param {Object} props `type` ('js', 'html', 'shader' or 'wat') and `data` from CodeEditor.
 * @function Workspace
 * @memberof module:components/CodeEditor/Workspace~
 */
export default function Workspace({ type, data, children }) {
  const {
    editorTitle,
    setEditorTitle,
    editorReady,
    editedSource,
    setEditedSource,
    setSaveProjectError,
    setSaveProjectStatus,
    previewVersion,
    previewRef,
    cppRef,
    projectId,
    viewerId,
    liveCode,
    files = [],
    entryFile = 'index.html',
    activeFileName = 'index.html',
    setActiveFileName,
    updateFileContent,
    addFile,
    renameFile,
    deleteFile,
    moveFile,
    jsRenderer = 'p5',
    changeJsRenderer,
    shaderBufferOptions = {},
    setShaderBufferOptions,
    defaultShaderBufferOptions,
    shaderPaused = false,
    setShaderPaused,
  } = data;

  const editorTheme = useEditorTheme();
  const [indentSize, setIndentSize] = useState(savedIndentSize);
  const [showGuides, setShowGuides] = useState(savedIndentGuides);
  const consoleRef = useRef(null);
  const codeRef = useRef(null);
  const [editorView, setEditorView] = useState(null);
  const [compilerOutput, setCompilerOutput] = useState('');
  const workspaceId = useId();
  const titleId = `${workspaceId}-title`;
  const workspaceActive = data.workspaceActive ?? true;
  const [mobilePanel, setMobilePanel] = useState('preview');
  const [isMobile, setIsMobile] = useState(
    () =>
      typeof window !== 'undefined' &&
      Boolean(window.matchMedia?.('(max-width: 760px)').matches),
  );
  const previewContainerRef = useRef(null);
  const previewPanelRef = useRef(null);
  // Keep HTML's previously scaled iframe out of the native fullscreen top layer:
  // some browsers retain its old compositor hit-test coordinates after promotion.
  const { fullscreen, toggleFullscreen } = usePreviewFullscreen(
    previewPanelRef,
    previewRef,
    {
      nativeFullscreen: type !== 'html',
    },
  );
  const workspaceRef = useRef(null);
  const splitRef = useRef(null);
  const {
    fullscreen: workspaceFullscreen,
    toggleFullscreen: toggleWorkspaceFullscreen,
  } = usePreviewFullscreen(workspaceRef, previewRef);
  const [editorShare, setEditorShare] = useState(50);
  const [resizing, setResizing] = useState(false);
  const [previewBounds, setPreviewBounds] = useState(null);
  const initialSplitRef = useRef(null);
  const finderRef = useRef({ open: false, query: null });
  useEffect(() => {
    try {
      // remove legacy fold settings without touching other saved data
      for (let index = localStorage.length - 1; index >= 0; index--) {
        const key = localStorage.key(index);
        if (key?.startsWith('clover:editor-folds:'))
          localStorage.removeItem(key);
      }
    } catch {
      // storage may be disabled
    }
  }, []);
  const handleConsole = useCallback(
    (entries, reset) => consoleRef.current?.push(entries, reset),
    [],
  );
  const isJsMode = type === 'js';
  const isWatMode = type === 'wat';
  const hiddenFileNames = new Set(
    (data.hiddenFileNames ?? []).map((name) => name.toLowerCase()),
  );
  const lockedFileNames = new Set(
    (data.lockedFileNames ?? []).map((name) => name.toLowerCase()),
  );
  const visibleFiles = files.filter(
    (file) => !hiddenFileNames.has(file.name.toLowerCase()),
  );

  const fileTabsRef = useRef(null);
  const [fileDrag, setFileDrag] = useState(null);
  const otherFiles = visibleFiles.filter(
    (file) => file.name !== fileDrag?.name,
  );
  const dropAfter =
    fileDrag?.index != null ? otherFiles[fileDrag.index - 1]?.name : null;

  /**
   * Works out where a dragged tab would land.
   * @param {PointerEvent} event
   * @function dragFileTab
   * @memberof module:components/CodeEditor/Workspace~
   */
  function dragFileTab(event) {
    if (!fileDrag) return;
    const { name, startX, index } = fileDrag;
    if (index === null && Math.abs(event.clientX - startX) < 5) return;
    const tabs = [...fileTabsRef.current.querySelectorAll('[data-file-tab]')];
    const passed = tabs.filter((tab) => {
      const { left, width } = tab.getBoundingClientRect();
      return tab.dataset.fileTab !== name && event.clientX > left + width / 2;
    });
    setFileDrag({ name, startX, index: Math.max(1, passed.length) });
  }

  /**
   * Drops the dragged tab in its new place.
   * @function dropFileTab
   * @memberof module:components/CodeEditor/Workspace~
   */
  function dropFileTab() {
    if (fileDrag?.index != null) moveFile(fileDrag.name, fileDrag.index);
    setFileDrag(null);
  }

  const canvasWidth = data.canvasWidth ?? 400;
  const canvasHeight = data.canvasHeight ?? 400;
  const matchPreviewHeight =
    Boolean(data.matchPreviewHeight) && !workspaceFullscreen && !fullscreen;
  // Full screen HTML programs get a real window that size (and a resize event)
  // instead of a magnified picture of the small one, which blurred canvases.
  const fillScreen = fullscreen && type === 'html';
  const previewScale = previewBounds
    ? Math.min(
        1,
        previewBounds.width / canvasWidth,
        previewBounds.height / canvasHeight,
      )
    : 1;

  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)');
    const update = () => setIsMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!container || typeof ResizeObserver === 'undefined') return;
    const split = splitRef.current;
    const heading = previewPanelRef.current?.querySelector('.panel-heading');
    const measure = () => {
      const width = container.clientWidth;
      // Use the workspace's available height, not the fitted frame's height,
      // so shrinking the panel cannot feed back into the next scale calculation.
      const height = fullscreen
        ? container.clientHeight
        : (matchPreviewHeight
            ? Math.max(300, Math.min(window.innerHeight * 0.7, 820))
            : (split?.clientHeight ?? 0)) -
          (heading?.offsetHeight ?? 42) -
          2;
      if (width > 0 && height > 0)
        setPreviewBounds((current) =>
          current?.width === width && current?.height === height
            ? current
            : { width, height },
        );
    };
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    if (split) observer.observe(split);
    if (heading) observer.observe(heading);
    window.addEventListener('resize', measure);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [fullscreen, matchPreviewHeight]);

  useEffect(() => {
    const split = splitRef.current;
    const container = previewContainerRef.current;
    if (
      !split ||
      !container ||
      isMobile ||
      fullscreen ||
      workspaceFullscreen ||
      !workspaceActive ||
      typeof ResizeObserver === 'undefined'
    )
      return;
    const key = `${projectId ?? 'new'}:${type}:${canvasWidth}:${canvasHeight}`;
    if (initialSplitRef.current === key) return;
    const observer = new ResizeObserver(() => {
      const availableWidth = split.clientWidth - 12; // Divider width.
      const heading = previewPanelRef.current?.querySelector('.panel-heading');
      const availableHeight =
        split.clientHeight - (heading?.offsetHeight ?? 42) - 2;
      if (availableWidth <= 0 || availableHeight <= 0) return;
      // Match the initial pane to the canvas's height-constrained display width.
      // Afterwards only the user's divider actions change the split.
      const fittedWidth =
        canvasWidth * Math.min(1, availableHeight / canvasHeight) + 2;
      initialSplitRef.current = key;
      setEditorShare(
        Math.max(20, Math.min(80, (1 - fittedWidth / availableWidth) * 100)),
      );
      observer.disconnect();
    });
    observer.observe(split);
    observer.observe(container);
    return () => observer.disconnect();
  }, [
    projectId,
    type,
    canvasWidth,
    canvasHeight,
    isMobile,
    fullscreen,
    workspaceFullscreen,
    workspaceActive,
  ]);

  useEffect(() => {
    if (workspaceActive && (!isMobile || mobilePanel === 'code'))
      codeRef.current?.view?.requestMeasure();
  }, [isMobile, mobilePanel, workspaceActive]);
  const [addingFile, setAddingFile] = useState(false);
  const [newFileName, setNewFileName] = useState('');
  const [fileError, setFileError] = useState('');
  const [renamingFile, setRenamingFile] = useState(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [pendingDelete, setPendingDelete] = useState(null);
  const [shaderBufferMenu, setShaderBufferMenu] = useState(null);
  const [shaderGuideOpen, setShaderGuideOpen] = useState(false);
  const [shaderPreviewOpen, setShaderPreviewOpen] = useState(false);
  const [shaderPreviewWidth, setShaderPreviewWidth] = useState(
    String(canvasWidth),
  );
  const [shaderPreviewHeight, setShaderPreviewHeight] = useState(
    String(canvasHeight),
  );
  const [shaderPreviewFrames, setShaderPreviewFrames] = useState('');
  const [shaderPreviewTime, setShaderPreviewTime] = useState('');
  const [shaderPreviewLoading, setShaderPreviewLoading] = useState(false);
  const [shaderPreviewError, setShaderPreviewError] = useState('');
  const [shaderScreenshot, setShaderScreenshot] = useState(null);
  const shaderGuideButtonRef = useRef(null);
  const shaderGuideCloseRef = useRef(null);
  const shaderPreviewButtonRef = useRef(null);
  const shaderPreviewCloseRef = useRef(null);
  const shaderBufferMenuRef = useRef(null);

  useEffect(() => {
    if (!shaderBufferMenu) return undefined;
    const closeMenu = (event) => {
      if (event.type === 'keydown' && event.key === 'Escape') {
        setShaderBufferMenu(null);
      } else if (
        event.type === 'pointerdown' &&
        !shaderBufferMenuRef.current?.contains(event.target)
      ) {
        setShaderBufferMenu(null);
      }
    };
    window.addEventListener('keydown', closeMenu);
    window.addEventListener('pointerdown', closeMenu);
    return () => {
      window.removeEventListener('keydown', closeMenu);
      window.removeEventListener('pointerdown', closeMenu);
    };
  }, [shaderBufferMenu]);

  /**
   * @param {string} fileName
   * @param {'filter'|'mipmap'|'wrap'} key
   * @param {string|boolean} value
   * @function updateShaderBufferOption
   * @memberof module:components/CodeEditor/Workspace~
   */
  function updateShaderBufferOption(fileName, key, value) {
    const defaults = defaultShaderBufferOptions ?? {
      filter: 'linear',
      mipmap: false,
      wrap: 'clamp',
    };
    setShaderBufferOptions((current) => ({
      ...current,
      [fileName]: {
        ...defaults,
        ...current[fileName],
        [key]: value,
      },
    }));
    setSaveProjectError('');
    setSaveProjectStatus('');
  }

  useEffect(() => {
    if (type !== 'shader' || !shaderGuideOpen) return undefined;
    const guideButton = shaderGuideButtonRef.current;
    shaderGuideCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setShaderGuideOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      guideButton?.focus();
    };
  }, [shaderGuideOpen, type]);

  useEffect(() => {
    if (type !== 'shader' || !shaderPreviewOpen) return undefined;
    const previewButton = shaderPreviewButtonRef.current;
    shaderPreviewCloseRef.current?.focus();
    const closeOnEscape = (event) => {
      if (event.key === 'Escape' && !shaderPreviewLoading)
        setShaderPreviewOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => {
      window.removeEventListener('keydown', closeOnEscape);
      previewButton?.focus();
    };
  }, [shaderPreviewLoading, shaderPreviewOpen, type]);

  /**
   * Validates the form and asks the preview to render a PNG.
   * @param {Event} event
   * @returns {Promise<void>}
   * @function captureShaderScreenshot
   * @memberof module:components/CodeEditor/Workspace~
   */
  async function captureShaderScreenshot(event) {
    event.preventDefault();
    const width = Number(shaderPreviewWidth);
    const height = Number(shaderPreviewHeight);
    const frames =
      shaderPreviewFrames.trim() === '' ? null : Number(shaderPreviewFrames);
    const time =
      shaderPreviewTime.trim() === '' ? null : Number(shaderPreviewTime);

    //Fixed the pixel count on this side to match the 4K
    if (
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1 ||
      width * height > 8_294_400
    ) {
      setShaderPreviewError(
        'Enter a valid image size (1–8,294,400 total pixels).',
      );
      return;
    }
    if (
      frames !== null &&
      (!Number.isInteger(frames) || frames < 1 || frames > 600)
    ) {
      setShaderPreviewError('Frame count must be between 1 and 600.');
      return;
    }
    if (time !== null && (!Number.isFinite(time) || time < 0 || time > 3600)) {
      setShaderPreviewError('Time must be between 0 and 3600 seconds.');
      return;
    }

    setShaderPreviewLoading(true);
    setShaderPreviewError('');
    setShaderScreenshot(null);
    try {
      if (typeof previewRef.current?.captureShaderPreview !== 'function') {
        throw new Error('Shader preview capture is unavailable.');
      }
      const dataUrl = await previewRef.current.captureShaderPreview({
        width,
        height,
        frames,
        time,
      });
      setShaderScreenshot({ dataUrl, width, height });
    } catch (error) {
      setShaderPreviewError(
        error instanceof Error ? error.message : String(error),
      );
    } finally {
      setShaderPreviewLoading(false);
    }
  }

  const activeFile = !isJsMode
    ? (files.find((file) => file.name === activeFileName) ??
      files[0] ?? { name: entryFile, content: '' })
    : null;

  const editorValue = isJsMode ? editedSource : (activeFile?.content ?? '');
  const editorKey = isJsMode
    ? 'js-editor'
    : `html-file:${activeFile?.name ?? entryFile}`;
  const workspaceClassName = [
    'project-workspace',
    'resizable-workspace',
    resizing ? 'is-resizing' : '',
  ]
    .filter(Boolean)
    .join(' ');
  // Memoised so CodeMirror isn't reconfigured with a fresh array on every keystroke.
  const activeName = activeFile?.name;
  useEffect(() => {
    const read = {
      cpp: cppDiagnostics,
      python: pythonDiagnostics,
      ruby: rubyDiagnostics,
    }[type];
    if (!read || !editorView) return;

    const { state } = editorView;
    editorView.dispatch(
      setDiagnostics(state, read(compilerOutput, activeName, state.doc)),
    );
  }, [type, editorView, compilerOutput, activeName]);
  const saveFromShortcut = data.saveFromShortcut;
  const saveKeymap = useMemo(
    () =>
      Prec.highest(
        keymap.of([
          {
            key: 'Ctrl-s',
            preventDefault: true,
            run: () => {
              saveFromShortcut?.();
              return true;
            },
          },
          {
            key: 'Meta-s',
            preventDefault: true,
            run: () => {
              saveFromShortcut?.();
              return true;
            },
          },
        ]),
      ),
    [saveFromShortcut],
  );
  const foldKey = projectId
    ? `${projectId}:${isJsMode ? 'js' : activeName}`
    : null;
  const foldMemory = useMemo(() => editorFoldMemory(foldKey), [foldKey]);
  const indentExtensions = useMemo(
    () => [
      indentUnit.of(' '.repeat(indentSize)),
      EditorState.tabSize.of(indentSize),
    ],
    [indentSize],
  );
  const editorExtensions = useMemo(
    () => [
      ...getExtensionsForFile(activeName, isJsMode),
      editorValueTools,
      editorSearch,
      editorFoldGutter,
      editorFoldKeymap,
      editorCommentFolding,
      foldMemory,
      editorUnfoldScroll,
      editorDocComments,
      EditorView.lineWrapping,
      saveKeymap,
      indentExtensions,
      editorTabKey,
      editorLineScroll,
      editorDefinitions,
      showGuides ? editorIndentGuides : [],
    ],
    [
      activeName,
      isJsMode,
      saveKeymap,
      foldMemory,
      indentExtensions,
      showGuides,
    ],
  );

  const hasConsole = type !== 'cpp';
  const [runtimeStatusHost, setRuntimeStatusHost] = useState(null);
  const lintSource =
    !isWatMode && (isJsMode || /\.(js|mjs|cjs)$/i.test(activeName ?? ''))
      ? (editorValue ?? '')
      : null;

  /**
   * Moves the cursor to a line and column.
   * @param {number} line
   * @param {number} column
   * @function jumpToProblem
   * @memberof module:components/CodeEditor/Workspace~
   */
  function jumpToProblem(line, column) {
    setMobilePanel('code');
    const view = codeRef.current?.view;
    if (!view) return;
    const target = view.state.doc.line(
      Math.min(Math.max(line, 1), view.state.doc.lines),
    );
    const position = Math.min(target.from + Math.max(column - 1, 0), target.to);
    view.dispatch({ selection: { anchor: position }, scrollIntoView: true });
    view.focus();
  }

  /**
   * Resets the add, rename and delete forms.
   * @function closeFileForms
   * @memberof module:components/CodeEditor/Workspace~
   */
  function closeFileForms() {
    setAddingFile(false);
    setNewFileName('');
    setRenamingFile(null);
    setRenameDraft('');
    setPendingDelete(null);
    setFileError('');
  }

  /**
   * @param {Event} event
   * @function handleAddSubmit
   * @memberof module:components/CodeEditor/Workspace~
   */
  function handleAddSubmit(event) {
    event.preventDefault();
    const result = addFile(newFileName);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not create file.');
      return;
    }
    closeFileForms();
  }

  /**
   * @param {string} fileName
   * @function startRename
   * @memberof module:components/CodeEditor/Workspace~
   */
  function startRename(fileName) {
    if (fileName.toLowerCase() === entryFile.toLowerCase()) return;
    setAddingFile(false);
    setPendingDelete(null);
    setFileError('');
    setRenamingFile(fileName);
    setRenameDraft(fileName);
  }

  /**
   * @param {Event} event
   * @function handleRenameSubmit
   * @memberof module:components/CodeEditor/Workspace~
   */
  function handleRenameSubmit(event) {
    event.preventDefault();
    if (!renamingFile) return;
    const result = renameFile(renamingFile, renameDraft);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not rename file.');
      return;
    }
    closeFileForms();
  }

  /**
   * Deletes the file awaiting confirmation.
   * @function confirmDeleteFile
   * @memberof module:components/CodeEditor/Workspace~
   */
  function confirmDeleteFile() {
    if (!pendingDelete) return;
    const result = deleteFile(pendingDelete);
    if (!result?.ok) {
      setFileError(result?.error || 'Could not delete file.');
      return;
    }
    closeFileForms();
  }

  return (
    <div
      ref={workspaceRef}
      className={`program-workspace${workspaceFullscreen ? ' is-workspace-fullscreen' : ''}`}
    >
      <MobileTabs
        workspaceId={workspaceId}
        isMobile={isMobile}
        mobilePanel={mobilePanel}
        setMobilePanel={setMobilePanel}
      />
      <section
        ref={splitRef}
        className={workspaceClassName}
        aria-label="Program"
        style={{
          height: matchPreviewHeight
            ? canvasHeight * previewScale + 44
            : undefined,
          '--editor-share': `${editorShare}fr`,
          '--canvas-share': `${100 - editorShare}fr`,
          '--preview-width': `calc(${canvasWidth}px + 2px)`,
          '--preview-height': `${canvasHeight}px`,
          '--preview-aspect-ratio': `${canvasWidth} / ${canvasHeight}`,
        }}
      >
        <section
          id={`${workspaceId}-code`}
          hidden={isMobile && mobilePanel !== 'code'}
          role={isMobile ? 'tabpanel' : undefined}
          aria-labelledby={isMobile ? `${workspaceId}-code-tab` : undefined}
          className="workspace-panel project-editor-panel"
          aria-label={
            isJsMode
              ? 'JavaScript editor'
              : isWatMode
                ? 'WebAssembly and JavaScript editor'
                : type === 'shader'
                  ? 'Shader editor'
                  : type === 'cpp'
                    ? 'C++ editor'
                    : 'HTML project editor'
          }
        >
          <div className="panel-heading">
            <div className="panel-heading-left">
              <label className="panel-title" htmlFor={titleId}>
                {data.editorLabel ??
                  (isJsMode
                    ? 'JS'
                    : isWatMode
                      ? /\.wat$/i.test(activeName ?? '')
                        ? 'WAT'
                        : 'JS'
                      : type === 'shader'
                        ? 'GLSL ES 3'
                        : type === 'python'
                          ? 'Python'
                          : 'HTML')}
              </label>
              {isJsMode && (
                <select
                  id={`${workspaceId}-renderer`}
                  className="renderer-select"
                  aria-label="JavaScript renderer"
                  value={jsRenderer}
                  disabled={!editorReady}
                  onChange={(event) => changeJsRenderer(event.target.value)}
                >
                  <option value="p5">p5.js</option>
                  <option value="pjs">Processing.js</option>
                  <option value="ctx2d">Canvas 2D</option>
                </select>
              )}
              <select
                className="renderer-select"
                aria-label="Indent width"
                title="How far Tab indents (saved in this browser)"
                value={indentSize}
                onChange={(event) => {
                  const size = Number(event.target.value);
                  setIndentSize(size);
                  try {
                    localStorage.setItem(INDENT_STORAGE_KEY, size);
                  } catch {
                    // storage may be disabled
                  }
                }}
              >
                <option value={2}>2 spaces</option>
                <option value={4}>4 spaces</option>
              </select>
              <label
                className="preview-auto-run"
                title="Show indent guides (saved in this browser)"
              >
                <input
                  type="checkbox"
                  role="switch"
                  checked={showGuides}
                  onChange={(e) => {
                    const show = e.target.checked;
                    setShowGuides(show);
                    try {
                      localStorage.setItem(
                        GUIDES_STORAGE_KEY,
                        show ? 'on' : 'off',
                      );
                    } catch {
                      // storage may be disabled
                    }
                  }}
                />{' '}
                Indent Guide
              </label>
            </div>
            <input
              id={titleId}
              className="project-editor-title"
              aria-label="Saved program title"
              value={editorTitle}
              disabled={!editorReady}
              onChange={(event) => setEditorTitle(event.target.value)}
            />
          </div>

          {!isJsMode && (
            <div className="file-tabs-wrapper">
              <div
                ref={fileTabsRef}
                className="file-tabs-bar"
                role="tablist"
                aria-label={
                  type === 'shader'
                    ? 'Shader passes'
                    : isWatMode
                      ? 'JavaScript entry and WAT modules'
                      : 'Project files'
                }
              >
                {visibleFiles.map((file, tabIndex) => {
                  const isActive = file.name === activeFile?.name;
                  const isEntry =
                    file.name.toLowerCase() === entryFile.toLowerCase();
                  const isLocked = lockedFileNames.has(file.name.toLowerCase());
                  const canMove =
                    moveFile && editorReady && !isEntry && !renamingFile;
                  const isShaderBuffer =
                    type === 'shader' &&
                    file.name.toLowerCase().endsWith('.glsl') &&
                    file.name.toLowerCase() !== 'image.glsl';

                  if (renamingFile === file.name) {
                    return (
                      <form
                        key={file.name}
                        className="file-tab-rename-form"
                        onSubmit={handleRenameSubmit}
                      >
                        <input
                          type="text"
                          className="file-tab-rename-input"
                          aria-label={`Rename ${file.name}`}
                          value={renameDraft}
                          autoFocus
                          onChange={(event) => {
                            setRenameDraft(event.target.value);
                            setFileError('');
                          }}
                          onKeyDown={(event) => {
                            if (event.key === 'Escape') {
                              setRenamingFile(null);
                              setRenameDraft('');
                              setFileError('');
                            }
                          }}
                        />
                        <button
                          type="submit"
                          className="file-tab-mini-btn"
                          title="Save name"
                        >
                          Save
                        </button>
                        <button
                          type="button"
                          className="file-tab-mini-btn"
                          onClick={() => {
                            setRenamingFile(null);
                            setRenameDraft('');
                            setFileError('');
                          }}
                        >
                          Cancel
                        </button>
                      </form>
                    );
                  }

                  return (
                    <div
                      key={file.name}
                      className={[
                        'file-tab',
                        isActive && 'is-active',
                        fileDrag?.index != null &&
                          fileDrag.name === file.name &&
                          'is-dragging',
                        dropAfter === file.name && 'is-drop-after',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      data-file-tab={file.name}
                      role="presentation"
                    >
                      <button
                        type="button"
                        className="file-tab-select"
                        role="tab"
                        aria-selected={isActive}
                        title={
                          isShaderBuffer
                            ? `${file.name} (right-click for buffer settings)`
                            : isEntry
                              ? `${file.name} (entry file)`
                              : `${file.name} (double-click to rename${canMove ? ', drag to move' : ''})`
                        }
                        onPointerDown={(event) => {
                          if (!canMove || event.button !== 0) return;
                          if (event.pointerType === 'touch') return;
                          event.currentTarget.setPointerCapture(
                            event.pointerId,
                          );
                          setFileDrag({
                            name: file.name,
                            startX: event.clientX,
                            index: null,
                          });
                        }}
                        onPointerMove={dragFileTab}
                        onPointerUp={dropFileTab}
                        onPointerCancel={() => setFileDrag(null)}
                        onKeyDown={(event) => {
                          const step = { ArrowLeft: -1, ArrowRight: 1 }[
                            event.key
                          ];
                          if (!canMove || !event.shiftKey || !step) return;
                          event.preventDefault();
                          moveFile(file.name, Math.max(1, tabIndex + step));
                        }}
                        onClick={() => {
                          setShaderBufferMenu(null);
                          setActiveFileName(file.name);
                          setPendingDelete(null);
                          setFileError('');
                        }}
                        onContextMenu={(event) => {
                          if (!isShaderBuffer) return;
                          event.preventDefault();
                          setActiveFileName(file.name);
                          setShaderBufferMenu({
                            fileName: file.name,
                            x: Math.max(
                              8,
                              Math.min(event.clientX, window.innerWidth - 292),
                            ),
                            y: Math.max(
                              8,
                              Math.min(event.clientY, window.innerHeight - 242),
                            ),
                          });
                        }}
                        onDoubleClick={() => {
                          if (!isEntry && !isLocked && editorReady)
                            startRename(file.name);
                        }}
                      >
                        <span
                          className={`file-tab-dot file-tab-dot-color-${tabIndex % 8}`}
                          aria-hidden="true"
                        />
                        <span className="file-tab-name">{file.name}</span>
                      </button>
                      {!isEntry && !isLocked && editorReady && (
                        <span className="file-tab-actions">
                          {isActive && (
                            <button
                              type="button"
                              className="file-tab-icon-btn"
                              aria-label={`Rename ${file.name}`}
                              title="Rename file"
                              onClick={() => startRename(file.name)}
                            >
                              <svg aria-hidden="true" viewBox="0 0 16 16">
                                <path d="M11.8 2.2a1.4 1.4 0 0 1 2 2L5.5 12.5 2 13.5l1-3.5 8.8-7.8Z" />
                              </svg>
                            </button>
                          )}
                          <button
                            type="button"
                            className="file-tab-icon-btn file-tab-close"
                            aria-label={`Delete ${file.name}`}
                            title="Delete file"
                            onClick={() => {
                              setAddingFile(false);
                              setRenamingFile(null);
                              setFileError('');
                              setPendingDelete(file.name);
                            }}
                          >
                            <svg aria-hidden="true" viewBox="0 0 16 16">
                              <path d="M4 4l8 8M12 4l-8 8" />
                            </svg>
                          </button>
                        </span>
                      )}
                    </div>
                  );
                })}

                {data.allowFileAdd !== false && (
                  <button
                    type="button"
                    className="file-tab-add"
                    aria-label="Add new file"
                    title={
                      data.fileAddTitle ??
                      'Add new file (.css, .js, .txt, .html, .json, etc.)'
                    }
                    disabled={!editorReady}
                    onClick={() => {
                      setRenamingFile(null);
                      setPendingDelete(null);
                      setFileError('');
                      setAddingFile((open) => !open);
                    }}
                  >
                    <svg
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                )}
                {type === 'shader' && (
                  <div className="file-tab shader-guide-tab">
                    <button
                      ref={shaderGuideButtonRef}
                      type="button"
                      className="file-tab-select"
                      aria-haspopup="dialog"
                      aria-expanded={shaderGuideOpen}
                      onClick={() => setShaderGuideOpen(true)}
                    >
                      Guide
                    </button>
                  </div>
                )}
                {type === 'shader' && (
                  <div className="file-tab shader-preview-tab">
                    <button
                      ref={shaderPreviewButtonRef}
                      type="button"
                      className="file-tab-select"
                      aria-haspopup="dialog"
                      aria-expanded={shaderPreviewOpen}
                      onClick={() => {
                        setShaderPreviewError('');
                        setShaderScreenshot(null);
                        setShaderPreviewOpen(true);
                      }}
                    >
                      Shader preview
                    </button>
                  </div>
                )}
              </div>

              {shaderBufferMenu && (
                <section
                  ref={shaderBufferMenuRef}
                  className="shader-buffer-menu"
                  role="dialog"
                  aria-label={`${shaderBufferMenu.fileName} buffer settings`}
                  style={{ left: shaderBufferMenu.x, top: shaderBufferMenu.y }}
                >
                  <header>
                    <strong>{shaderBufferMenu.fileName}</strong>
                    <button
                      type="button"
                      aria-label="Close buffer settings"
                      onClick={() => setShaderBufferMenu(null)}
                    >
                      ×
                    </button>
                  </header>
                  <label>
                    Filter
                    <select
                      value={
                        shaderBufferOptions[shaderBufferMenu.fileName]
                          ?.filter ?? 'linear'
                      }
                      onChange={(event) =>
                        updateShaderBufferOption(
                          shaderBufferMenu.fileName,
                          'filter',
                          event.target.value,
                        )
                      }
                    >
                      <option value="nearest">Nearest</option>
                      <option value="linear">Linear</option>
                    </select>
                  </label>
                  <label className="shader-buffer-mipmap">
                    <input
                      type="checkbox"
                      checked={
                        shaderBufferOptions[shaderBufferMenu.fileName]
                          ?.mipmap ?? false
                      }
                      onChange={(event) =>
                        updateShaderBufferOption(
                          shaderBufferMenu.fileName,
                          'mipmap',
                          event.target.checked,
                        )
                      }
                    />
                    Generate mipmaps
                  </label>
                  <label>
                    Wrap
                    <select
                      value={
                        shaderBufferOptions[shaderBufferMenu.fileName]?.wrap ??
                        'clamp'
                      }
                      onChange={(event) =>
                        updateShaderBufferOption(
                          shaderBufferMenu.fileName,
                          'wrap',
                          event.target.value,
                        )
                      }
                    >
                      <option value="clamp">Clamp to edge</option>
                      <option value="repeat">Repeat</option>
                      <option value="mirror">Mirrored repeat</option>
                    </select>
                  </label>
                </section>
              )}

              {shaderGuideOpen && (
                <div
                  className="shader-guide-backdrop"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (event.target === event.currentTarget)
                      setShaderGuideOpen(false);
                  }}
                >
                  <section
                    className="shader-guide-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="shader-guide-title"
                  >
                    <header className="shader-guide-heading">
                      <div>
                        <h2 id="shader-guide-title">Shader workspace guide</h2>
                        <p>
                          GLSL ES 3.00 - multipass rendering - named texture
                          channels
                        </p>
                      </div>
                      <button
                        ref={shaderGuideCloseRef}
                        type="button"
                        className="shader-guide-close"
                        aria-label="Close shader guide"
                        onClick={() => setShaderGuideOpen(false)}
                      >
                        ×
                      </button>
                    </header>
                    <div className="shader-guide-content">
                      <h3>Shader passes</h3>
                      <p>
                        <code>image.glsl</code> draws the final picture. Add a{' '}
                        <code>.glsl</code> tab to create a buffer pass, which is
                        a shader run before Image. (In the order that the tabs
                        are arranged.) Each shader writes its result to{' '}
                        <code>fragColor</code>.
                      </p>
                      <p>
                        A pass named <code>blur.glsl</code> can be sampled from
                        another pass with:
                      </p>
                      <pre>
                        <code>
                          {
                            'uniform sampler2D channel_blur;\nvec4 blurred = texture(channel_blur, uv);'
                          }
                        </code>
                      </pre>
                      <p>
                        Pass channel names use the filename without{' '}
                        <code>.glsl</code>, lowercased, with path separators and
                        punctuation converted to underscores. Buffer passes read
                        the previous frame's buffers; Image reads the latest
                        framebuffers because it is strictly run last.
                      </p>
                      <p>
                        Right click a buffer tab to change its filter, mipmap
                        generation, and wrap mode.
                      </p>
                      <h3>Provided image textures</h3>
                      <p>
                        Declare a texture uniform to use an image. Only
                        referenced images are loaded.
                      </p>
                      <pre>
                        <code>
                          {
                            'uniform sampler2D asset_blue_noise_rgba;\nvec4 noise = texture(asset_blue_noise_rgba, uv);'
                          }
                        </code>
                      </pre>
                      <ul className="shader-guide-assets">
                        {(data.shaderAssets ?? []).map((asset) => (
                          <li key={asset.channel}>
                            <code>{asset.channel}</code>
                            <span>
                              {asset.name} ({asset.filename})
                            </span>
                          </li>
                        ))}
                      </ul>
                      <p>
                        These are ordinary 2D textures (including{' '}
                        <code>cubemap.png</code>); sample them with{' '}
                        <code>sampler2D</code>.
                      </p>

                      <h3>Built-in values</h3>
                      <ul>
                        <li>
                          <code>uv</code>: normalized pixel coordinates from 0
                          to 1.
                        </li>
                        <li>
                          <code>uResolution</code>: render size in pixels.
                        </li>
                        <li>
                          <code>uTime</code>, <code>uDeltaTime</code>,{' '}
                          <code>uFrame</code>: animation clock.
                        </li>
                        <li>
                          <code>uMouse</code>: pointer position and last click
                          position in pixels.
                        </li>
                      </ul>
                      <p>
                        Shader compile errors and runtime messages appear in the
                        Console panel.
                      </p>
                    </div>
                  </section>
                </div>
              )}

              {shaderPreviewOpen && (
                <div
                  className="shader-guide-backdrop"
                  role="presentation"
                  onMouseDown={(event) => {
                    if (
                      event.target === event.currentTarget &&
                      !shaderPreviewLoading
                    ) {
                      setShaderPreviewOpen(false);
                    }
                  }}
                >
                  <section
                    className="shader-guide-dialog shader-preview-dialog"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="shader-preview-title"
                  >
                    <header className="shader-guide-heading">
                      <div>
                        <h2 id="shader-preview-title">Shader preview</h2>
                        <p>
                          Render a PNG at a chosen size and animation state.
                        </p>
                      </div>
                      <button
                        ref={shaderPreviewCloseRef}
                        type="button"
                        className="shader-guide-close"
                        aria-label="Close shader preview"
                        disabled={shaderPreviewLoading}
                        onClick={() => setShaderPreviewOpen(false)}
                      >
                        ×
                      </button>
                    </header>
                    <form
                      className="shader-preview-form"
                      onSubmit={captureShaderScreenshot}
                    >
                      <div className="shader-preview-fields">
                        <label>
                          Width
                          <input
                            type="number"
                            min="1"
                            max="4096"
                            step="1"
                            required
                            value={shaderPreviewWidth}
                            onChange={(event) =>
                              setShaderPreviewWidth(event.target.value)
                            }
                          />
                        </label>
                        <label>
                          Height
                          <input
                            type="number"
                            min="1"
                            max="4096"
                            step="1"
                            required
                            value={shaderPreviewHeight}
                            onChange={(event) =>
                              setShaderPreviewHeight(event.target.value)
                            }
                          />
                        </label>
                        <label>
                          Frames <span>(optional, 1–600)</span>
                          <input
                            type="number"
                            min="1"
                            max="600"
                            step="1"
                            value={shaderPreviewFrames}
                            onChange={(event) =>
                              setShaderPreviewFrames(event.target.value)
                            }
                            placeholder="1"
                          />
                        </label>
                        <label>
                          Time in seconds <span>(optional)</span>
                          <input
                            type="number"
                            min="0"
                            max="3600"
                            step="any"
                            value={shaderPreviewTime}
                            onChange={(event) =>
                              setShaderPreviewTime(event.target.value)
                            }
                            placeholder="0"
                          />
                        </label>
                      </div>
                      <p className="shader-preview-help">
                        Editing frames will step through actual shader loops,
                        use this only for pingponged or iterative shaders. Time
                        sets the uTime uniform; if both are set, frames advance
                        evenly from 0 to that time. Leaving both blank captures
                        the initial frame.
                      </p>
                      {shaderPreviewError && (
                        <p className="file-tab-error" role="alert">
                          {shaderPreviewError}
                        </p>
                      )}
                      <div className="shader-preview-actions">
                        <button
                          className="button-primary"
                          type="submit"
                          disabled={shaderPreviewLoading}
                        >
                          {shaderPreviewLoading
                            ? 'Rendering…'
                            : 'Render screenshot'}
                        </button>
                      </div>
                      {shaderScreenshot && (
                        <div className="shader-preview-result">
                          <img
                            src={shaderScreenshot.dataUrl}
                            alt={`Shader screenshot at ${shaderScreenshot.width} by ${shaderScreenshot.height} pixels`}
                          />
                          <a
                            className="button-secondary"
                            href={shaderScreenshot.dataUrl}
                            download={`shader-preview-${shaderScreenshot.width}x${shaderScreenshot.height}.png`}
                          >
                            Download PNG ({shaderScreenshot.width} ×{' '}
                            {shaderScreenshot.height})
                          </a>
                        </div>
                      )}
                    </form>
                  </section>
                </div>
              )}

              {addingFile && (
                <form className="file-tab-form" onSubmit={handleAddSubmit}>
                  <input
                    type="text"
                    className="file-tab-input"
                    aria-label="New file name"
                    placeholder={
                      data.fileNamePlaceholder ??
                      'style.css, utils.js, notes.txt, css/theme.css'
                    }
                    value={newFileName}
                    autoFocus
                    onChange={(event) => {
                      setNewFileName(event.target.value);
                      setFileError('');
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape') closeFileForms();
                    }}
                  />
                  <button type="submit" className="file-tab-submit">
                    Add
                  </button>
                  <button
                    type="button"
                    className="file-tab-cancel"
                    onClick={closeFileForms}
                  >
                    Cancel
                  </button>
                </form>
              )}

              {pendingDelete && (
                <div className="file-tab-confirm" role="alert">
                  <span>
                    Remove <strong>{pendingDelete}</strong>?
                  </span>
                  <div className="file-tab-confirm-actions">
                    <button
                      type="button"
                      className="file-tab-delete-btn"
                      onClick={confirmDeleteFile}
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      className="file-tab-cancel"
                      onClick={() => {
                        setPendingDelete(null);
                        setFileError('');
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {fileError && (
                <p className="file-tab-error" role="alert">
                  {fileError}
                </p>
              )}
            </div>
          )}

          <CodeMirror
            ref={codeRef}
            key={editorKey}
            value={editorValue}
            height="100%"
            extensions={editorExtensions}
            basicSetup={editorBasicSetup}
            theme={editorSyntaxThemes[editorTheme]}
            editable={editorReady}
            onCreateEditor={(view) => {
              setEditorView(view);
              const { open, query } = finderRef.current;
              if (query) view.dispatch({ effects: setSearchQuery.of(query) });
              if (open) openSearchPanel(view);
            }}
            onUpdate={(update) => {
              finderRef.current = {
                open: searchPanelOpen(update.state),
                query: getSearchQuery(update.state),
              };
            }}
            onChange={(value) => {
              if (isJsMode) {
                setEditedSource(value);
                setSaveProjectError('');
                setSaveProjectStatus('');
              } else if (activeFile) {
                updateFileContent(activeFile.name, value);
              }
            }}
          />
        </section>

        <WorkspaceDivider
          workspaceId={workspaceId}
          isMobile={isMobile}
          splitRef={splitRef}
          editorShare={editorShare}
          setEditorShare={setEditorShare}
          setResizing={setResizing}
        />
        <section
          ref={previewPanelRef}
          className={`workspace-panel preview-panel${fullscreen ? ' is-fullscreen' : ''}`}
          aria-label="Preview"
          style={
            !fullscreen
              ? { height: `calc(${canvasHeight * previewScale}px + 44px)` }
              : undefined
          }
          id={`${workspaceId}-preview`}
          hidden={isMobile && mobilePanel !== 'preview'}
          role={isMobile ? 'tabpanel' : undefined}
          aria-labelledby={isMobile ? `${workspaceId}-preview-tab` : undefined}
        >
          <div className="panel-heading">
            <div className="panel-title">
              {type === 'shader'
                ? 'Shader preview'
                : isWatMode
                  ? 'WebAssembly preview'
                  : type === 'cpp'
                    ? 'Output'
                    : 'Preview'}
            </div>
            {(type === 'cpp' || type === 'ruby' || type === 'python') && (
              <div
                className="runtime-heading-controls"
                ref={setRuntimeStatusHost}
              />
            )}
            {type === 'shader' && (
              <div className="shader-playback-controls">
                <button
                  type="button"
                  className="shader-control-button"
                  aria-label={shaderPaused ? 'Play shader' : 'Pause shader'}
                  title={shaderPaused ? 'Play shader' : 'Pause shader'}
                  onClick={() => setShaderPaused((paused) => !paused)}
                  disabled={!editorReady}
                >
                  {shaderPaused ? 'Play' : 'Pause'}
                </button>
                <button
                  type="button"
                  className="shader-control-button"
                  aria-label="Reset shader without recompiling"
                  title="Reset animation and buffers without recompiling"
                  onClick={() => {
                    try {
                      previewRef.current?.resetShader();
                    } catch (error) {
                      setSaveProjectError(
                        error instanceof Error ? error.message : String(error),
                      );
                    }
                  }}
                  disabled={!editorReady}
                >
                  Reset
                </button>
              </div>
            )}
            <div className="preview-heading-actions">
              {data.setAutoPreview && (
                <label
                  className="preview-auto-run"
                  title="Turn off to edit without restarting the preview. Use Restart to run your changes."
                >
                  <input
                    type="checkbox"
                    role="switch"
                    checked={data.autoPreview}
                    onChange={(event) =>
                      data.setAutoPreview(event.target.checked)
                    }
                  />{' '}
                  Auto-run
                </label>
              )}
              {data.allowFullscreen !== false && (
                <>
                  <FullscreenButton
                    workspace
                    onClick={toggleWorkspaceFullscreen}
                    fullscreen={workspaceFullscreen}
                    disabled={fullscreen}
                  />
                  <FullscreenButton
                    onClick={toggleFullscreen}
                    fullscreen={fullscreen}
                    disabled={!editorReady || workspaceFullscreen}
                  />
                </>
              )}
            </div>
          </div>
          {type === 'cpp' ? (
            <CppOutput
              ref={cppRef}
              files={data.files}
              controls={runtimeStatusHost}
              autoRun={data.autoPreview}
              onDiagnostics={setCompilerOutput}
            />
          ) : (
            <div
              className="preview-frame preview-frame-canvas"
              ref={previewContainerRef}
              style={
                !fullscreen
                  ? { flex: '0 0 auto', height: canvasHeight * previewScale }
                  : undefined
              }
            >
              <div
                className="workspace-preview-scaler"
                style={
                  fillScreen
                    ? { width: '100%', height: '100%' }
                    : {
                        width: canvasWidth * previewScale,
                        height: canvasHeight * previewScale,
                      }
                }
              >
                <div
                  style={
                    fillScreen
                      ? { width: '100%', height: '100%' }
                      : {
                          width: canvasWidth,
                          height: canvasHeight,
                          transform: `scale(${previewScale})`,
                          transformOrigin: 'top left',
                        }
                  }
                >
                  {type === 'python' ? (
                    <PythonOutput
                      ref={data.pythonRef}
                      controls={runtimeStatusHost}
                      files={data.files}
                      autoRun={data.autoPreview}
                      onConsole={handleConsole}
                      onDiagnostics={setCompilerOutput}
                    />
                  ) : type == 'ruby' ? (
                    <RubyOutput
                      ref={data.rubyRef}
                      controls={runtimeStatusHost}
                      files={data.files}
                      autoRun={data.autoPreview}
                      onConsole={handleConsole}
                      onDiagnostics={setCompilerOutput}
                    />
                  ) : (
                    <SandboxPreview
                      key={previewVersion}
                      ref={previewRef}
                      projectId={projectId}
                      viewerId={viewerId}
                      autoRetry={data.autoRetryPreview ?? false}
                      active={workspaceActive}
                      {...liveCode}
                      enableProgramAudio={type === 'html'}
                      captureEnabled
                      onConsole={hasConsole ? handleConsole : undefined}
                      programCode={isJsMode ? editedSource : undefined}
                      viewportWidth={canvasWidth}
                      viewportHeight={canvasHeight}
                      scaleCanvasToFit={fillScreen}
                      shaderBufferOptions={
                        type === 'shader' ? shaderBufferOptions : undefined
                      }
                      shaderPaused={type === 'shader' ? shaderPaused : false}
                    />
                  )}
                </div>
              </div>
            </div>
          )}
        </section>
      </section>
      {hasConsole && (
        <ConsolePanel
          ref={consoleRef}
          lintSource={lintSource}
          //Here we go again: Bearkirb fix later.
          showProblems={
            !isWatMode && !['python', 'ruby', 'shader'].includes(type)
          }
          showHelp={!isWatMode && !['python', 'ruby', 'shader'].includes(type)}
          defaultOpen={type === 'shader'}
          onJump={jumpToProblem}
          onCommand={
            type === 'python' || type === 'ruby'
              ? undefined
              : (code) => previewRef.current?.runCommand(code)
          }
        />
      )}
      {children}
    </div>
  );
}
