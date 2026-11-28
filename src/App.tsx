import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import {
  Bot,
  Columns2,
  FileCode2,
  FilePlus2,
  Files,
  GitBranch,
  Globe,
  Keyboard,
  Palette,
  PanelLeft,
  PanelRight,
  Play,
  Puzzle,
  Save,
  Search,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react';
import type {
  ActivityTab,
  AiConfig,
  CommandId,
  EditorSettings,
  GitStatusData,
  IdePlugin,
  KeybindingEntry,
  LayoutMode,
  TerminalSession,
  TextStylePreset,
  TreeNode,
  WorkspaceFile,
} from './types/ide';
import { IDE_THEMES, applyThemeToDocument } from './lib/themes';
import { DEFAULT_KEYBINDINGS, matchKeybinding } from './lib/keybindings';
import { detectLanguage, getLanguageLabel } from './lib/language';
import {
  DEFAULT_PLUGINS,
  evaluatePlugins,
  formatBufferContent,
} from './lib/plugins';
import { CodeEditorPane } from './components/CodeEditorPane';
import { PreviewPane } from './components/PreviewPane';
import { ExplorerSidebar } from './components/ExplorerSidebar';
import { SearchSidebar } from './components/SearchSidebar';
import { GitSidebar } from './components/GitSidebar';
import { PluginsSidebar } from './components/PluginsSidebar';
import { KeybindingsSidebar } from './components/KeybindingsSidebar';
import { ThemesSettingsSidebar } from './components/ThemesSettingsSidebar';
import { TerminalPanel } from './components/TerminalPanel';
import { CommandPalette } from './components/CommandPalette';

const STORAGE_KEYS = {
  theme: 'kira_theme_id',
  keybindings: 'kira_keybindings',
  plugins: 'kira_plugins_v2',
  settings: 'kira_editor_settings_v2',
  aiConfig: 'kira_ai_config',
};

const DEFAULT_SETTINGS: EditorSettings = {
  fontSize: 13,
  tabSize: 2,
  wordWrap: false,
  liveReloadMs: 150,
  lineNumbers: true,
  textStyle: 'modern-sora',
};

const DEFAULT_AI_CONFIG: AiConfig = {
  provider: 'claude',
  endpointUrl: 'https://api.anthropic.com/v1/messages',
  model: 'claude-sonnet-4-20250514',
};

function applyTextStyleToDocument(preset: TextStylePreset): void {
  const root = document.documentElement;
  if (preset === 'editorial-mono') {
    root.style.setProperty('--font-display', "'Fira Code', ui-monospace, monospace");
    root.style.setProperty('--font-ui', "'Fira Code', ui-monospace, monospace");
    root.style.setProperty('--font-mono', "'Fira Code', ui-monospace, monospace");
  } else if (preset === 'clean-sans') {
    root.style.setProperty('--font-display', "'DM Sans', -apple-system, sans-serif");
    root.style.setProperty('--font-ui', "'DM Sans', -apple-system, sans-serif");
    root.style.setProperty('--font-mono', "'Fira Code', ui-monospace, monospace");
  } else {
    root.style.setProperty('--font-display', "'Sora', 'DM Sans', sans-serif");
    root.style.setProperty('--font-ui', "'DM Sans', -apple-system, sans-serif");
    root.style.setProperty('--font-mono', "'Fira Code', ui-monospace, monospace");
  }
}

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

type MobilePane = 'sidebar' | 'editor' | 'preview' | 'terminal';

export default function App() {
  const [tree, setTree] = useState<TreeNode[]>([]);
  const [files, setFiles] = useState<Record<string, WorkspaceFile>>({});
  const [savedContents, setSavedContents] = useState<Record<string, string>>({});
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string>('');
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);

  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 768 : false
  );
  const [mobilePane, setMobilePane] = useState<MobilePane>('editor');

  const [activityTab, setActivityTab] = useState<ActivityTab>('explorer');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [sidebarWidth, setSidebarWidth] = useState(268);
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('split');
  const [splitRatio, setSplitRatio] = useState(50);

  const [terminalOpen, setTerminalOpen] = useState(false);
  const [terminalHeight, setTerminalHeight] = useState(210);
  const [terminalSessions, setTerminalSessions] = useState<TerminalSession[]>([
    { id: 'term-1', name: 'main', entries: [] },
  ]);
  const [activeTerminalId, setActiveTerminalId] = useState('term-1');

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [cursorPos, setCursorPos] = useState({ line: 1, col: 1 });
  const [jumpTarget, setJumpTarget] = useState<{ path: string; line: number; seq: number } | null>(
    null
  );

  const [quickCreateOpen, setQuickCreateOpen] = useState(false);
  const [quickCreateName, setQuickCreateName] = useState('index.html');

  const [themeId, setThemeId] = useState<string>(() =>
    localStorage.getItem(STORAGE_KEYS.theme) ?? IDE_THEMES[0].id
  );
  const [keybindings, setKeybindings] = useState<KeybindingEntry[]>(() =>
    loadJsonStorage(STORAGE_KEYS.keybindings, DEFAULT_KEYBINDINGS)
  );
  const [plugins, setPlugins] = useState<IdePlugin[]>(() =>
    loadJsonStorage(STORAGE_KEYS.plugins, DEFAULT_PLUGINS)
  );
  const [settings, setSettings] = useState<EditorSettings>(() =>
    loadJsonStorage(STORAGE_KEYS.settings, DEFAULT_SETTINGS)
  );
  const [aiConfig, setAiConfig] = useState<AiConfig>(() =>
    loadJsonStorage(STORAGE_KEYS.aiConfig, DEFAULT_AI_CONFIG)
  );
  const [aiToken, setAiToken] = useState('');

  const [git, setGit] = useState<GitStatusData>({
    branch: 'main',
    branches: ['main'],
    changes: [],
    commits: [],
    remotes: [],
  });
  const [diffPreview, setDiffPreview] = useState<{
    path: string;
    staged: boolean;
    diff: string;
  } | null>(null);

  const [runOutput, setRunOutput] = useState<{
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
    path: string;
  } | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const splitContainerRef = useRef<HTMLDivElement | null>(null);

  const hasProject = Object.keys(files).length > 0 || tree.length > 0;

  useEffect(() => {
    if (!hasProject) {
      setTerminalOpen(false);
      if (mobilePane === 'terminal') {
        setMobilePane('editor');
      }
    }
  }, [hasProject, mobilePane]);

  useEffect(() => {
    const onResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const activeTheme = useMemo(
    () => IDE_THEMES.find((t) => t.id === themeId) ?? IDE_THEMES[0],
    [themeId]
  );

  useEffect(() => {
    applyThemeToDocument(activeTheme);
    localStorage.setItem(STORAGE_KEYS.theme, activeTheme.id);
  }, [activeTheme]);

  useEffect(() => {
    applyTextStyleToDocument(settings.textStyle);
    localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.keybindings, JSON.stringify(keybindings));
  }, [keybindings]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.plugins, JSON.stringify(plugins));
  }, [plugins]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.aiConfig, JSON.stringify(aiConfig));
  }, [aiConfig]);

  const showNotice = useCallback((msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => {
      setStatusNotice((prev) => (prev === msg ? null : prev));
    }, 2400);
  }, []);

  const refreshGit = useCallback(async () => {
    try {
      const res = await fetch('/api/git/status');
      if (res.ok) {
        const data = (await res.json()) as GitStatusData;
        setGit(data);
      }
    } catch {
      // ignore transient errors
    }
  }, []);

  const syncWorkspaceState = useCallback(
    (data: { tree: TreeNode[]; files: Record<string, WorkspaceFile> }, preferPath?: string) => {
      setTree(data.tree);
      setFiles(data.files);
      const saved: Record<string, string> = {};
      const paths = Object.keys(data.files);
      for (const p of paths) {
        saved[p] = data.files[p].content;
      }
      setSavedContents(saved);

      setOpenTabs((prev) => {
        const valid = prev.filter((p) => Boolean(data.files[p]));
        if (preferPath && data.files[preferPath] && !valid.includes(preferPath)) {
          return [...valid, preferPath];
        }
        if (valid.length === 0 && paths.length > 0) {
          return [paths[0]];
        }
        return valid;
      });

      setActivePath((prev) => {
        if (preferPath && data.files[preferPath]) return preferPath;
        if (prev && data.files[prev]) return prev;
        return paths[0] ?? '';
      });
    },
    []
  );

  const loadWorkspace = useCallback(async () => {
    setLoadingWorkspace(true);
    try {
      const res = await fetch('/api/files');
      const data = (await res.json()) as {
        tree: TreeNode[];
        files: Record<string, WorkspaceFile>;
      };
      syncWorkspaceState(data);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [syncWorkspaceState]);

  useEffect(() => {
    loadWorkspace();
    refreshGit();
  }, [loadWorkspace, refreshGit]);

  const dirtyPaths = useMemo(() => {
    const dirty = new Set<string>();
    for (const [p, file] of Object.entries(files)) {
      if (savedContents[p] !== undefined && savedContents[p] !== file.content) {
        dirty.add(p);
      }
    }
    return dirty;
  }, [files, savedContents]);

  const activeFile = activePath ? files[activePath] : undefined;
  const activeContent = activeFile?.content ?? '';
  const activeLanguage = activePath ? detectLanguage(activePath) : 'text';

  const liveServerInstalled = useMemo(
    () => plugins.some((p) => p.id === 'live-server' && p.installed && p.enabled),
    [plugins]
  );

  const pluginResults = useMemo(() => {
    if (!activeFile) return [];
    return evaluatePlugins(plugins, {
      path: activePath,
      content: activeContent,
      language: activeLanguage,
    });
  }, [plugins, activeFile, activePath, activeContent, activeLanguage]);

  const activeDiagnostics = useMemo(
    () => pluginResults.flatMap((r) => r.diagnostics),
    [pluginResults]
  );

  const selectFile = useCallback(
    (path: string) => {
      setActivePath(path);
      setDiffPreview(null);
      setOpenTabs((prev) => (prev.includes(path) ? prev : [...prev, path]));
      if (isMobile) setMobilePane('editor');
    },
    [isMobile]
  );

  const closeTab = useCallback(
    (path: string) => {
      setOpenTabs((prev) => {
        const next = prev.filter((p) => p !== path);
        if (activePath === path) {
          setActivePath(next[next.length - 1] ?? '');
        }
        return next;
      });
    },
    [activePath]
  );

  const updateBuffer = useCallback(
    (newContent: string) => {
      if (!activePath) return;
      setFiles((prev) => {
        const cur = prev[activePath];
        if (!cur) return prev;
        return {
          ...prev,
          [activePath]: {
            ...cur,
            content: newContent,
            size: new Blob([newContent]).size,
            updatedAt: Date.now(),
          },
        };
      });
    },
    [activePath]
  );

  const saveFile = useCallback(
    async (targetPath = activePath) => {
      if (!targetPath) return;
      const file = files[targetPath];
      if (!file) return;
      const res = await fetch('/api/files/write', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: targetPath, content: file.content }),
      });
      if (res.ok) {
        setSavedContents((prev) => ({ ...prev, [targetPath]: file.content }));
        showNotice(`Saved ${targetPath}`);
        await refreshGit();
      }
    },
    [activePath, files, refreshGit, showNotice]
  );

  const appendTerminalEntry = useCallback(
    (sessionId: string, entry: TerminalSession['entries'][number]) => {
      setTerminalSessions((prev) =>
        prev.map((s) =>
          s.id === sessionId ? { ...s, entries: [...s.entries, entry] } : s
        )
      );
    },
    []
  );

  const runActiveFile = useCallback(async () => {
    if (!activeFile) return;
    setIsRunning(true);
    setDiffPreview(null);
    try {
      const res = await fetch('/api/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: activePath, content: activeContent }),
      });
      const data = (await res.json()) as {
        stdout: string;
        stderr: string;
        exitCode: number;
        durationMs: number;
      };
      setSavedContents((prev) => ({ ...prev, [activePath]: activeContent }));
      setRunOutput({ ...data, path: activePath });
      appendTerminalEntry(activeTerminalId, {
        id: `${Date.now()}-${Math.random()}`,
        command: `run ${activePath}`,
        stdout: data.stdout,
        stderr: data.stderr,
        exitCode: data.exitCode,
        durationMs: data.durationMs,
        timestamp: new Date().toLocaleTimeString(),
      });
      if (layoutMode === 'editor' && !isMobile) {
        setTerminalOpen(true);
      }
      if (isMobile) {
        setMobilePane('preview');
      }
      await refreshGit();
    } finally {
      setIsRunning(false);
    }
  }, [
    activeFile,
    activePath,
    activeContent,
    activeTerminalId,
    appendTerminalEntry,
    layoutMode,
    isMobile,
    refreshGit,
  ]);

  const executeTerminalCommand = useCallback(
    async (sessionId: string, cmd: string) => {
      const res = await fetch('/api/terminal/exec', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: cmd }),
      });
      const data = (await res.json()) as {
        stdout: string;
        stderr: string;
        exitCode: number;
        durationMs: number;
      };
      appendTerminalEntry(sessionId, {
        id: `${Date.now()}-${Math.random()}`,
        command: cmd,
        stdout: data.stdout,
        stderr: data.stderr,
        exitCode: data.exitCode,
        durationMs: data.durationMs,
        timestamp: new Date().toLocaleTimeString(),
      });
      if (/^(git|npm|npx|touch|mkdir|rm|mv|cp|python3|node)\b/.test(cmd.trim())) {
        await loadWorkspace();
        await refreshGit();
      }
    },
    [appendTerminalEntry, loadWorkspace, refreshGit]
  );

  const handleCreateNode = async (
    path: string,
    type: 'file' | 'folder',
    content?: string
  ) => {
    const res = await fetch('/api/files/create', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path, type, content }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
      };
      syncWorkspaceState(json.data, type === 'file' ? path : undefined);
      if (type === 'file' && isMobile) {
        setMobilePane('editor');
      }
      await refreshGit();
    }
  };

  const handleRenameNode = async (oldPath: string, newPath: string) => {
    const res = await fetch('/api/files/rename', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ oldPath, newPath }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
      };
      setOpenTabs((prev) => prev.map((t) => (t === oldPath ? newPath : t)));
      syncWorkspaceState(json.data, activePath === oldPath ? newPath : activePath);
      await refreshGit();
    }
  };

  const handleDeleteNode = async (path: string) => {
    const res = await fetch('/api/files/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path }),
    });
    if (res.ok) {
      const json = (await res.json()) as {
        data: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
      };
      syncWorkspaceState(json.data);
      await refreshGit();
    }
  };

  const handleDeleteProject = async () => {
    const res = await fetch('/api/workspace/delete-all', { method: 'POST' });
    if (res.ok) {
      const json = (await res.json()) as {
        data: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
      };
      setTree(json.data.tree);
      setFiles(json.data.files);
      setSavedContents({});
      setOpenTabs([]);
      setActivePath('');
      setDiffPreview(null);
      setRunOutput(null);
      setTerminalOpen(false);
      await refreshGit();
      showNotice('Project deleted');
    }
  };

  const formatActiveBuffer = useCallback(() => {
    if (!activePath) return;
    const res = formatBufferContent(activeContent, activeLanguage);
    if (res.error) {
      showNotice(res.error);
      return;
    }
    if (res.changed) {
      updateBuffer(res.formatted);
      showNotice('Buffer formatted');
    } else {
      showNotice('Buffer already formatted');
    }
  }, [activePath, activeContent, activeLanguage, updateBuffer, showNotice]);

  const cycleTheme = useCallback(() => {
    const idx = IDE_THEMES.findIndex((t) => t.id === themeId);
    const next = IDE_THEMES[(idx + 1) % IDE_THEMES.length];
    setThemeId(next.id);
    showNotice(`Theme: ${next.name}`);
  }, [themeId, showNotice]);

  const executeCommandById = useCallback(
    (cmdId: CommandId) => {
      switch (cmdId) {
        case 'saveFile':
          saveFile();
          break;
        case 'runFile':
          runActiveFile();
          break;
        case 'toggleTerminal':
          if (!hasProject) {
            showNotice('Add a file or clone a project to use Terminal');
            break;
          }
          if (isMobile) setMobilePane((p) => (p === 'terminal' ? 'editor' : 'terminal'));
          else setTerminalOpen((v) => !v);
          break;
        case 'togglePreview':
          if (isMobile) setMobilePane((p) => (p === 'preview' ? 'editor' : 'preview'));
          else
            setLayoutMode((m) =>
              m === 'split' ? 'editor' : m === 'editor' ? 'preview' : 'split'
            );
          break;
        case 'commandPalette':
          setPaletteOpen((v) => !v);
          break;
        case 'searchFiles':
          setActivityTab('search');
          setSidebarOpen(true);
          if (isMobile) setMobilePane('sidebar');
          break;
        case 'formatFile':
          formatActiveBuffer();
          break;
        case 'nextTheme':
          cycleTheme();
          break;
        case 'newFile':
          setActivityTab('explorer');
          setSidebarOpen(true);
          if (isMobile) setMobilePane('sidebar');
          break;
      }
    },
    [saveFile, runActiveFile, formatActiveBuffer, cycleTheme, isMobile, hasProject, showNotice]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const cmd = matchKeybinding(e, keybindings);
      if (cmd) {
        e.preventDefault();
        executeCommandById(cmd);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [keybindings, executeCommandById]);

  const startSplitResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = splitContainerRef.current;
    if (!container) return;

    const onMove = (ev: MouseEvent) => {
      const rect = container.getBoundingClientRect();
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setSplitRatio(Math.max(22, Math.min(78, pct)));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startSidebarResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (ev: MouseEvent) => {
      setSidebarWidth(Math.max(200, Math.min(460, startW + (ev.clientX - startX))));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleActivityClick = (tab: ActivityTab) => {
    if (isMobile) {
      setActivityTab(tab);
      setMobilePane('sidebar');
      return;
    }
    if (activityTab === tab) {
      setSidebarOpen((v) => !v);
    } else {
      setActivityTab(tab);
      setSidebarOpen(true);
    }
  };

  const handleJump = (path: string, line: number) => {
    selectFile(path);
    setJumpTarget({ path, line, seq: Date.now() });
  };

  const handleInstallPlugin = (id: string) => {
    setPlugins((prev) =>
      prev.map((p) =>
        p.id === id
          ? { ...p, installed: !p.installed, enabled: !p.installed }
          : p
      )
    );
  };

  const handleQuickCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickCreateName.trim();
    if (!trimmed) return;
    await handleCreateNode(trimmed, 'file', '');
    setQuickCreateOpen(false);
    setQuickCreateName('');
  };

  const isDirtyActive = activePath ? dirtyPaths.has(activePath) : false;

  const renderSidebarContent = () => (
    <>
      {activityTab === 'explorer' && (
        <ExplorerSidebar
          tree={tree}
          activePath={activePath}
          dirtyPaths={dirtyPaths}
          onSelectFile={selectFile}
          onCreateNode={handleCreateNode}
          onRenameNode={handleRenameNode}
          onDeleteNode={handleDeleteNode}
          onDeleteProject={handleDeleteProject}
        />
      )}
      {activityTab === 'search' && <SearchSidebar onJumpToMatch={handleJump} />}
      {activityTab === 'git' && (
        <GitSidebar
          git={git}
          onRefresh={refreshGit}
          onStage={async (path) => {
            await fetch('/api/git/stage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path }),
            });
            await refreshGit();
          }}
          onStageAll={async () => {
            await fetch('/api/git/stage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ all: true }),
            });
            await refreshGit();
          }}
          onUnstage={async (path) => {
            await fetch('/api/git/unstage', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path }),
            });
            await refreshGit();
          }}
          onDiscard={async (path) => {
            await fetch('/api/git/discard', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ path }),
            });
            await loadWorkspace();
            await refreshGit();
          }}
          onCommit={async (message) => {
            const res = await fetch('/api/git/commit', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ message }),
            });
            if (!res.ok) {
              const err = (await res.json()) as { error?: string };
              throw new Error(err.error ?? 'Commit failed');
            }
            await refreshGit();
            showNotice('Committed changes');
          }}
          onSwitchBranch={async (name, create) => {
            const res = await fetch('/api/git/branch', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name, create }),
            });
            if (!res.ok) {
              const err = (await res.json()) as { error?: string };
              throw new Error(err.error ?? 'Branch operation failed');
            }
            await loadWorkspace();
            await refreshGit();
          }}
          onViewDiff={async (path, staged) => {
            const res = await fetch(
              `/api/git/diff?path=${encodeURIComponent(path)}&staged=${String(staged)}`
            );
            const data = (await res.json()) as { diff?: string };
            setDiffPreview({
              path,
              staged,
              diff: data.diff ?? 'No differences.',
            });
            if (isMobile) setMobilePane('preview');
            else if (layoutMode === 'editor') setLayoutMode('split');
          }}
          onCloneRepo={async (url, token) => {
            const res = await fetch('/api/git/clone', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ url, token }),
            });
            const json = (await res.json()) as {
              error?: string;
              data?: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
            };
            if (!res.ok) throw new Error(json.error ?? 'Clone failed');
            if (json.data) syncWorkspaceState(json.data);
            await refreshGit();
            showNotice('Cloned repository');
          }}
          onSetRemote={async (name, url) => {
            const res = await fetch('/api/git/remote', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ name, url }),
            });
            const json = (await res.json()) as { error?: string };
            if (!res.ok) throw new Error(json.error ?? 'Remote update failed');
            await refreshGit();
          }}
          onPull={async (remote, branch, token) => {
            const res = await fetch('/api/git/pull', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ remote, branch, token }),
            });
            const json = (await res.json()) as {
              error?: string;
              data?: { tree: TreeNode[]; files: Record<string, WorkspaceFile> };
            };
            if (!res.ok) throw new Error(json.error ?? 'Pull failed');
            if (json.data) syncWorkspaceState(json.data);
            await refreshGit();
          }}
          onPush={async (remote, branch, token) => {
            const res = await fetch('/api/git/push', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ remote, branch, token }),
            });
            const json = (await res.json()) as { error?: string };
            if (!res.ok) throw new Error(json.error ?? 'Push failed');
            await refreshGit();
          }}
        />
      )}
      {activityTab === 'plugins' && (
        <PluginsSidebar
          plugins={plugins}
          aiConfig={aiConfig}
          aiToken={aiToken}
          activePath={activePath}
          activeContent={activeContent}
          activeLanguage={activeLanguage}
          onTogglePlugin={(id) =>
            setPlugins((prev) =>
              prev.map((p) => (p.id === id ? { ...p, enabled: !p.enabled } : p))
            )
          }
          onInstallPlugin={handleInstallPlugin}
          onAddCustomPlugin={(newPlugin) =>
            setPlugins((prev) => [
              ...prev,
              {
                id: `custom-${Date.now()}`,
                name: newPlugin.name,
                description: newPlugin.description,
                author: 'Workspace User',
                enabled: true,
                installed: true,
                builtin: false,
                category: 'custom',
                customCode: newPlugin.customCode,
              },
            ])
          }
          onDeletePlugin={(id) =>
            setPlugins((prev) => prev.filter((p) => p.id !== id))
          }
          onRunPluginAction={(id) => {
            if (id === 'buffer-formatter') formatActiveBuffer();
          }}
          onUpdateAiConfig={(next) =>
            setAiConfig((prev) => ({ ...prev, ...next }))
          }
          onUpdateAiToken={setAiToken}
          onApplyAiCode={(code) => {
            if (!activePath) {
              handleCreateNode('ai_generated.js', 'file', code);
            } else {
              updateBuffer(code);
            }
            showNotice('Applied AI code');
          }}
        />
      )}
      {activityTab === 'keybindings' && (
        <KeybindingsSidebar
          bindings={keybindings}
          onUpdateBinding={(id, shortcut) =>
            setKeybindings((prev) =>
              prev.map((b) => (b.id === id ? { ...b, shortcut } : b))
            )
          }
          onResetBindings={() => setKeybindings(DEFAULT_KEYBINDINGS)}
        />
      )}
      {activityTab === 'themes' && (
        <ThemesSettingsSidebar
          activeTheme={activeTheme}
          settings={settings}
          onSelectTheme={setThemeId}
          onUpdateSettings={(partial) =>
            setSettings((prev) => ({ ...prev, ...partial }))
          }
        />
      )}
    </>
  );

  const renderEmptyWorkspace = () => (
    <div className="flex flex-1 items-center justify-center p-6 overflow-y-auto">
      <div className="w-full max-w-2xl space-y-6">
        <div className="space-y-2">
          <h1
            className="font-display text-2xl sm:text-3xl font-bold tracking-tight"
            style={{ textWrap: 'balance' }}
          >
            Kira Editer Workspace
          </h1>
          <p className="text-sm leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
            Add a file or connect a repository to unlock the live preview and built-in terminal.
          </p>
        </div>

        {quickCreateOpen ? (
          <form
            onSubmit={handleQuickCreateSubmit}
            className="ide-3d-card rounded-xl p-4 space-y-3"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
            }}
          >
            <label className="block text-xs font-semibold font-display">New file name</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                autoFocus
                value={quickCreateName}
                onChange={(e) => setQuickCreateName(e.target.value)}
                placeholder="index.html, main.py, app.js..."
                className="flex-1 rounded-md px-3 py-2 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-accent)',
                  color: 'var(--ide-text)',
                }}
              />
              <div className="flex gap-2">
                <button
                  type="submit"
                  className="ide-3d-btn rounded-md px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--ide-accent)',
                    color: 'var(--ide-accent-fg)',
                  }}
                >
                  Create File
                </button>
                <button
                  type="button"
                  onClick={() => setQuickCreateOpen(false)}
                  className="rounded-md px-3 py-2 text-xs whitespace-nowrap shrink-0"
                  style={{ border: '1px solid var(--ide-border)' }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </form>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <button
              type="button"
              onClick={() => setQuickCreateOpen(true)}
              className="ide-3d-card flex flex-col items-start gap-3 rounded-xl p-4 text-left"
              style={{
                backgroundColor: 'var(--ide-bg)',
                border: '1px solid var(--ide-border)',
              }}
            >
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg ide-3d-tab"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                <FilePlus2 className="h-5 w-5" style={{ color: 'var(--ide-accent)' }} />
              </div>
              <div>
                <div className="text-sm font-semibold font-display">Create New File</div>
                <div className="mt-1 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
                  HTML, Python, JS, Rust, or any file
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivityTab('git');
                setSidebarOpen(true);
                if (isMobile) setMobilePane('sidebar');
              }}
              className="ide-3d-card flex flex-col items-start gap-3 rounded-xl p-4 text-left"
              style={{
                backgroundColor: 'var(--ide-bg)',
                border: '1px solid var(--ide-border)',
              }}
            >
              <div
                className="flex h-10 w-10 items-center justify-center rounded-lg ide-3d-tab"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                <GitBranch className="h-5 w-5" style={{ color: 'var(--ide-accent)' }} />
              </div>
              <div>
                <div className="text-sm font-semibold font-display">Connect GitHub / GitLab</div>
                <div className="mt-1 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
                  Clone or link any Git repository
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivityTab('plugins');
                setSidebarOpen(true);
                if (isMobile) setMobilePane('sidebar');
              }}
              className="ide-3d-card flex flex-col items-start gap-3 rounded-xl p-4 text-left"
              style={{
                backgroundColor: 'var(--ide-bg)',
                border: '1px solid var(--ide-border)',
              }}
            >
              <div
                className="h-10 w-10 overflow-hidden rounded-lg ide-3d-tab"
                style={{ border: '1px solid var(--ide-border)', backgroundColor: '#ffffff' }}
              >
                <img
                  src="/src/assets/images/ext_live_server_1795858854440.jpg"
                  alt="Live Server"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div>
                <div className="text-sm font-semibold font-display">Install Live Server & AI</div>
                <div className="mt-1 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
                  Localhost preview, Claude, OpenAI
                </div>
              </div>
            </button>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className="flex h-screen w-screen flex-col overflow-hidden select-none"
      style={{ backgroundColor: 'var(--ide-bg)', color: 'var(--ide-text)' }}
    >
      {/* 3D Elevated Top Header Bar */}
      <header
        className="ide-3d-bar relative z-20 flex h-11 shrink-0 items-center justify-between gap-3 px-3 text-xs"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderBottom: '1px solid var(--ide-border)',
        }}
      >
        <div className="flex flex-1 items-center gap-2.5 min-w-0">
          <span className="font-display text-base font-bold tracking-tight whitespace-nowrap shrink-0">
            Kira Editer
          </span>
          <span className="hidden sm:inline" style={{ color: 'var(--ide-text-muted)' }}>
            /
          </span>
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="ide-3d-tab flex items-center gap-2 rounded-md px-2.5 py-1 text-xs truncate max-w-[160px] sm:max-w-xs hover:opacity-85"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
              color: 'var(--ide-text-muted)',
            }}
          >
            <Search className="h-3 w-3 shrink-0" />
            <span className="truncate font-mono">{activePath || 'Quick Open...'}</span>
          </button>
          {statusNotice && (
            <span className="hidden lg:inline text-xs font-medium" style={{ color: 'var(--ide-accent)' }}>
              {statusNotice}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {!isMobile && (
            <div
              className="flex items-center rounded-md p-0.5"
              style={{
                backgroundColor: 'var(--ide-bg)',
                border: '1px solid var(--ide-border)',
              }}
            >
              <button
                type="button"
                title="Editor Only"
                onClick={() => setLayoutMode('editor')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  layoutMode === 'editor' ? 'ide-3d-tab' : ''
                }`}
                style={{
                  backgroundColor:
                    layoutMode === 'editor' ? 'var(--ide-surface-alt)' : 'transparent',
                  color: layoutMode === 'editor' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                }}
              >
                <PanelLeft className="h-3.5 w-3.5" />
                <span>Editor</span>
              </button>
              <button
                type="button"
                title="Side-by-Side Split"
                onClick={() => setLayoutMode('split')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  layoutMode === 'split' ? 'ide-3d-tab' : ''
                }`}
                style={{
                  backgroundColor:
                    layoutMode === 'split' ? 'var(--ide-surface-alt)' : 'transparent',
                  color: layoutMode === 'split' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                }}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Split</span>
              </button>
              <button
                type="button"
                title="Preview Only"
                onClick={() => setLayoutMode('preview')}
                className={`flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 ${
                  layoutMode === 'preview' ? 'ide-3d-tab' : ''
                }`}
                style={{
                  backgroundColor:
                    layoutMode === 'preview' ? 'var(--ide-surface-alt)' : 'transparent',
                  color: layoutMode === 'preview' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                }}
              >
                <PanelRight className="h-3.5 w-3.5" />
                <span>Preview</span>
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => saveFile()}
            disabled={!isDirtyActive}
            className="ide-3d-btn flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
            }}
          >
            <Save className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Save</span>
          </button>

          <button
            type="button"
            onClick={runActiveFile}
            disabled={isRunning || !activeFile}
            className="ide-3d-btn flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 disabled:opacity-45"
            style={{
              backgroundColor: 'var(--ide-accent)',
              color: 'var(--ide-accent-fg)',
            }}
          >
            <Play className="h-3.5 w-3.5" />
            <span>{isRunning ? 'Running...' : 'Run'}</span>
          </button>
        </div>
      </header>

      {/* Main Content Area: Responsive Laptop vs Mobile */}
      {isMobile ? (
        <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
          <div className="relative flex flex-1 flex-col min-h-0 overflow-hidden">
            {mobilePane === 'sidebar' ? (
              <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
                <div
                  className="flex items-center gap-1.5 overflow-x-auto px-2 py-1.5 shrink-0"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    borderBottom: '1px solid var(--ide-border)',
                  }}
                >
                  {(
                    [
                      { id: 'explorer', label: 'Files' },
                      { id: 'git', label: 'Git' },
                      { id: 'plugins', label: 'Extensions & AI' },
                      { id: 'search', label: 'Search' },
                      { id: 'keybindings', label: 'Keys' },
                      { id: 'themes', label: 'Style & Theme' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActivityTab(item.id)}
                      className="rounded px-2.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor:
                          activityTab === item.id ? 'var(--ide-accent)' : 'transparent',
                        color:
                          activityTab === item.id ? 'var(--ide-accent-fg)' : 'var(--ide-text-muted)',
                      }}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
                <div className="flex-1 min-h-0 overflow-hidden" style={{ backgroundColor: 'var(--ide-surface)' }}>
                  {renderSidebarContent()}
                </div>
              </div>
            ) : loadingWorkspace ? (
              <div className="flex flex-1 items-center justify-center text-xs" style={{ color: 'var(--ide-text-muted)' }}>
                Loading workspace...
              </div>
            ) : !activeFile ? (
              renderEmptyWorkspace()
            ) : mobilePane === 'preview' ? (
              <div className="flex-1 min-h-0">
                <PreviewPane
                  activePath={activePath}
                  content={activeContent}
                  language={activeLanguage}
                  files={files}
                  theme={activeTheme}
                  liveReloadMs={settings.liveReloadMs}
                  liveServerInstalled={liveServerInstalled}
                  pluginResults={pluginResults}
                  runOutput={runOutput}
                  isRunning={isRunning}
                  diffPreview={diffPreview}
                  onCloseDiff={() => setDiffPreview(null)}
                  onRunActive={runActiveFile}
                  onJumpToLine={(line) => handleJump(activePath, line)}
                  onInstallLiveServer={() => handleInstallPlugin('live-server')}
                />
              </div>
            ) : (
              <div className="flex flex-1 flex-col min-h-0 overflow-hidden">
                {openTabs.length > 0 && (
                  <div
                    className="flex h-8 shrink-0 items-center gap-1 px-1.5 overflow-x-auto"
                    style={{
                      backgroundColor: 'var(--ide-surface)',
                      borderBottom: '1px solid var(--ide-border)',
                    }}
                  >
                    {openTabs.map((tabPath) => {
                      const isTabActive = tabPath === activePath;
                      const fileName = tabPath.split('/').pop() ?? tabPath;
                      return (
                        <div
                          key={tabPath}
                          className="flex h-7 items-center gap-1 rounded px-2 text-xs whitespace-nowrap shrink-0"
                          style={{
                            backgroundColor: isTabActive ? 'var(--ide-bg)' : 'transparent',
                            color: isTabActive ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                            border: isTabActive
                              ? '1px solid var(--ide-border)'
                              : '1px solid transparent',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => selectFile(tabPath)}
                            className="font-mono py-0.5 whitespace-nowrap"
                          >
                            {fileName}
                          </button>
                          <button
                            type="button"
                            title="Close Tab"
                            onClick={() => closeTab(tabPath)}
                            className="rounded p-0.5 opacity-70 hover:opacity-100 shrink-0"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
                <div className="flex-1 min-h-0">
                  <CodeEditorPane
                    filePath={activePath}
                    content={activeContent}
                    language={activeLanguage}
                    theme={activeTheme}
                    settings={settings}
                    jumpTarget={jumpTarget}
                    onChange={updateBuffer}
                    onCursorChange={setCursorPos}
                  />
                </div>
              </div>
            )}

            <AnimatePresence initial={false}>
              {mobilePane === 'terminal' && hasProject && (
                <TerminalPanel
                  key="mobile-terminal"
                  sessions={terminalSessions}
                  activeSessionId={activeTerminalId}
                  diagnostics={activeDiagnostics}
                  activePath={activePath}
                  height={terminalHeight}
                  fullHeight
                  onResizeHeight={setTerminalHeight}
                  onSelectSession={setActiveTerminalId}
                  onCreateSession={() => {
                    const id = `term-${Date.now()}`;
                    setTerminalSessions((prev) => [
                      ...prev,
                      { id, name: `term-${prev.length + 1}`, entries: [] },
                    ]);
                    setActiveTerminalId(id);
                  }}
                  onRenameSession={(id, name) =>
                    setTerminalSessions((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, name } : s))
                    )
                  }
                  onCloseSession={(id) => {
                    setTerminalSessions((prev) => {
                      const next = prev.filter((s) => s.id !== id);
                      if (activeTerminalId === id && next[0]) setActiveTerminalId(next[0].id);
                      return next;
                    });
                  }}
                  onExecuteCommand={executeTerminalCommand}
                  onClearTerminal={(id) =>
                    setTerminalSessions((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, entries: [] } : s))
                    )
                  }
                  onRunActiveFile={runActiveFile}
                  onJumpToLine={(line) => handleJump(activePath, line)}
                  onClose={() => setMobilePane('editor')}
                />
              )}
            </AnimatePresence>
          </div>

          {/* Mobile Bottom Navigation Bar */}
          <nav
            className={`grid shrink-0 ${hasProject ? 'grid-cols-5' : 'grid-cols-4'}`}
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderTop: '1px solid var(--ide-border)',
            }}
          >
            {(
              [
                { id: 'sidebar', icon: Files, label: 'Files', action: () => { setActivityTab('explorer'); setMobilePane('sidebar'); } },
                { id: 'editor', icon: FileCode2, label: 'Editor', action: () => setMobilePane('editor') },
                { id: 'preview', icon: Globe, label: 'Preview', action: () => setMobilePane('preview') },
                ...(hasProject
                  ? [{ id: 'terminal', icon: TerminalIcon, label: 'Terminal', action: () => setMobilePane('terminal') } as const]
                  : []),
                { id: 'ai', icon: Bot, label: 'AI / Git', action: () => { setActivityTab('plugins'); setMobilePane('sidebar'); } },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const active =
                (item.id === 'ai' &&
                  mobilePane === 'sidebar' &&
                  (activityTab === 'plugins' || activityTab === 'git')) ||
                (item.id === 'sidebar' &&
                  mobilePane === 'sidebar' &&
                  activityTab !== 'plugins' &&
                  activityTab !== 'git') ||
                mobilePane === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={item.action}
                  className="flex min-h-[46px] flex-col items-center justify-center gap-0.5 text-[10px] font-medium"
                  style={{
                    color: active ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  }}
                >
                  <Icon className="h-4 w-4" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>
      ) : (
        /* Laptop / Desktop Workbench */
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <aside
            className="ide-3d-panel relative z-10 flex w-11 shrink-0 flex-col items-center justify-between py-2"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderRight: '1px solid var(--ide-border)',
            }}
          >
            <div className="flex flex-col items-center gap-1 w-full">
              {(
                [
                  { id: 'explorer', icon: Files, label: 'Explorer' },
                  { id: 'search', icon: Search, label: 'Search' },
                  { id: 'git', icon: GitBranch, label: 'Git · GitHub · GitLab' },
                  { id: 'plugins', icon: Puzzle, label: 'Extensions & AI' },
                  { id: 'keybindings', icon: Keyboard, label: 'Keybindings' },
                  { id: 'themes', icon: Palette, label: 'Themes & Text Style' },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const isActive = sidebarOpen && activityTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    title={item.label}
                    onClick={() => handleActivityClick(item.id)}
                    className={`flex h-9 w-9 flex-col items-center justify-center gap-0.5 rounded-md transition-colors ${
                      isActive ? 'ide-3d-tab' : ''
                    }`}
                    style={{
                      color: isActive ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                      backgroundColor: isActive ? 'var(--ide-bg)' : 'transparent',
                      border: isActive ? '1px solid var(--ide-border)' : '1px solid transparent',
                    }}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.id === 'git' && git.changes.length > 0 && (
                      <span
                        className="font-mono text-[9px] font-bold leading-none tabular-nums"
                        style={{ color: 'var(--ide-accent)' }}
                      >
                        {git.changes.length}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {hasProject && (
              <button
                type="button"
                title="Toggle Terminal"
                onClick={() => setTerminalOpen((v) => !v)}
                className={`flex h-9 w-9 items-center justify-center rounded-md ${
                  terminalOpen ? 'ide-3d-tab' : ''
                }`}
                style={{
                  color: terminalOpen ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  backgroundColor: terminalOpen ? 'var(--ide-bg)' : 'transparent',
                  border: terminalOpen ? '1px solid var(--ide-border)' : '1px solid transparent',
                }}
              >
                <TerminalIcon className="h-4 w-4" />
              </button>
            )}
          </aside>

          {sidebarOpen && (
            <>
              <aside
                className="ide-3d-panel shrink-0 overflow-hidden"
                style={{
                  width: `${sidebarWidth}px`,
                  backgroundColor: 'var(--ide-surface)',
                  borderRight: '1px solid var(--ide-border)',
                }}
              >
                {renderSidebarContent()}
              </aside>
              <div
                onMouseDown={startSidebarResize}
                className="w-1 shrink-0 cursor-ew-resize transition-colors hover:bg-blue-500/40"
              />
            </>
          )}

          <div className="flex flex-1 flex-col min-w-0 min-h-0 overflow-hidden">
            {openTabs.length > 0 && (
              <div
                className="flex h-9 shrink-0 items-center gap-1 px-2 overflow-x-auto"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderBottom: '1px solid var(--ide-border)',
                }}
              >
                {openTabs.map((tabPath) => {
                  const isTabActive = tabPath === activePath;
                  const tabDirty = dirtyPaths.has(tabPath);
                  const fileName = tabPath.split('/').pop() ?? tabPath;
                  return (
                    <div
                      key={tabPath}
                      className={`group flex h-7 items-center gap-1.5 rounded-md px-2 text-xs whitespace-nowrap shrink-0 ${
                        isTabActive ? 'ide-3d-tab' : ''
                      }`}
                      style={{
                        backgroundColor: isTabActive ? 'var(--ide-bg)' : 'transparent',
                        color: isTabActive ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                        border: isTabActive
                          ? '1px solid var(--ide-border)'
                          : '1px solid transparent',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => selectFile(tabPath)}
                        className="flex items-center gap-1.5 py-0.5 whitespace-nowrap"
                      >
                        <FileCode2 className="h-3.5 w-3.5 shrink-0" />
                        <span className="font-mono text-[12px]">{fileName}</span>
                        {tabDirty && (
                          <span className="font-mono text-[11px]" style={{ color: 'var(--ide-warning)' }}>
                            *
                          </span>
                        )}
                      </button>
                      <button
                        type="button"
                        title="Close Tab"
                        onClick={() => closeTab(tabPath)}
                        className="rounded p-0.5 opacity-60 hover:opacity-100 shrink-0"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div ref={splitContainerRef} className="flex flex-1 min-h-0 overflow-hidden">
              {loadingWorkspace ? (
                <div
                  className="flex flex-1 items-center justify-center text-xs"
                  style={{ color: 'var(--ide-text-muted)' }}
                >
                  Loading workspace...
                </div>
              ) : !activeFile ? (
                renderEmptyWorkspace()
              ) : (
                <>
                  {layoutMode !== 'preview' && (
                    <div
                      className="h-full min-w-0 overflow-hidden"
                      style={{
                        width: layoutMode === 'split' ? `${splitRatio}%` : '100%',
                      }}
                    >
                      <CodeEditorPane
                        filePath={activePath}
                        content={activeContent}
                        language={activeLanguage}
                        theme={activeTheme}
                        settings={settings}
                        jumpTarget={jumpTarget}
                        onChange={updateBuffer}
                        onCursorChange={setCursorPos}
                      />
                    </div>
                  )}

                  {layoutMode === 'split' && (
                    <div
                      onMouseDown={startSplitResize}
                      className="w-1 shrink-0 cursor-ew-resize transition-colors hover:bg-blue-500/40"
                      style={{ backgroundColor: 'var(--ide-border)' }}
                    />
                  )}

                  {layoutMode !== 'editor' && (
                    <div
                      className="h-full min-w-0 overflow-hidden"
                      style={{
                        width: layoutMode === 'split' ? `${100 - splitRatio}%` : '100%',
                      }}
                    >
                      <PreviewPane
                        activePath={activePath}
                        content={activeContent}
                        language={activeLanguage}
                        files={files}
                        theme={activeTheme}
                        liveReloadMs={settings.liveReloadMs}
                        liveServerInstalled={liveServerInstalled}
                        pluginResults={pluginResults}
                        runOutput={runOutput}
                        isRunning={isRunning}
                        diffPreview={diffPreview}
                        onCloseDiff={() => setDiffPreview(null)}
                        onRunActive={runActiveFile}
                        onJumpToLine={(line) => handleJump(activePath, line)}
                        onInstallLiveServer={() => handleInstallPlugin('live-server')}
                      />
                    </div>
                  )}
                </>
              )}
            </div>

            <AnimatePresence initial={false}>
              {hasProject && terminalOpen && (
                <TerminalPanel
                  key="desktop-terminal"
                  sessions={terminalSessions}
                  activeSessionId={activeTerminalId}
                  diagnostics={activeDiagnostics}
                  activePath={activePath}
                  height={terminalHeight}
                  onResizeHeight={setTerminalHeight}
                  onSelectSession={setActiveTerminalId}
                  onCreateSession={() => {
                    const id = `term-${Date.now()}`;
                    setTerminalSessions((prev) => [
                      ...prev,
                      { id, name: `term-${prev.length + 1}`, entries: [] },
                    ]);
                    setActiveTerminalId(id);
                  }}
                  onRenameSession={(id, name) =>
                    setTerminalSessions((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, name } : s))
                    )
                  }
                  onCloseSession={(id) => {
                    setTerminalSessions((prev) => {
                      const next = prev.filter((s) => s.id !== id);
                      if (activeTerminalId === id && next[0]) setActiveTerminalId(next[0].id);
                      return next;
                    });
                  }}
                  onExecuteCommand={executeTerminalCommand}
                  onClearTerminal={(id) =>
                    setTerminalSessions((prev) =>
                      prev.map((s) => (s.id === id ? { ...s, entries: [] } : s))
                    )
                  }
                  onRunActiveFile={runActiveFile}
                  onJumpToLine={(line) => handleJump(activePath, line)}
                  onClose={() => setTerminalOpen(false)}
                />
              )}
            </AnimatePresence>
          </div>
        </div>
      )}

      {/* Desktop Status Bar */}
      {!isMobile && (
        <footer
          className="flex h-6 shrink-0 items-center justify-between px-3 text-[11px]"
          style={{
            backgroundColor: 'var(--ide-surface)',
            borderTop: '1px solid var(--ide-border)',
            color: 'var(--ide-text-muted)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => {
                setActivityTab('git');
                setSidebarOpen(true);
              }}
              className="flex items-center gap-1 hover:opacity-85 whitespace-nowrap shrink-0"
            >
              <GitBranch className="h-3 w-3" style={{ color: 'var(--ide-accent)' }} />
              <span className="font-mono">{git.branch}</span>
              {git.changes.length > 0 && (
                <span className="tabular-nums">({git.changes.length})</span>
              )}
            </button>

            {hasProject && (
              <>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={() => setTerminalOpen((v) => !v)}
                  className="hover:opacity-85 whitespace-nowrap shrink-0 tabular-nums"
                >
                  Terminal · Diagnostics ({activeDiagnostics.length})
                </button>
              </>
            )}

            <span aria-hidden="true">·</span>

            <button
              type="button"
              onClick={() => {
                setActivityTab('plugins');
                setSidebarOpen(true);
              }}
              className="hover:opacity-85 whitespace-nowrap shrink-0"
            >
              Live Server: {liveServerInstalled ? 'Installed' : 'Not installed'}
            </button>
          </div>

          <div className="flex items-center gap-3 shrink-0 font-mono">
            {hasProject && (
              <>
                <span className="tabular-nums">
                  Ln {cursorPos.line}, Col {cursorPos.col}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">Spaces: {settings.tabSize}</span>
                <span aria-hidden="true">·</span>
                <span>{getLanguageLabel(activeLanguage)}</span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <button
              type="button"
              onClick={cycleTheme}
              className="hover:opacity-85 whitespace-nowrap shrink-0"
              style={{ color: 'var(--ide-text)' }}
            >
              {activeTheme.name}
            </button>
          </div>
        </footer>
      )}

      <CommandPalette
        open={paletteOpen}
        filePaths={Object.keys(files).sort()}
        themes={IDE_THEMES}
        keybindings={keybindings}
        onClose={() => setPaletteOpen(false)}
        onSelectFile={selectFile}
        onSelectTheme={setThemeId}
        onRunCommand={(id) => executeCommandById(id as CommandId)}
      />
    </div>
  );
}
