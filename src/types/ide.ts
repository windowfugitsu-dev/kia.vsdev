export interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

export interface WorkspaceFile {
  path: string;
  content: string;
  size: number;
  updatedAt: number;
  binary: boolean;
}

export type ActivityTab =
  | 'explorer'
  | 'search'
  | 'git'
  | 'plugins'
  | 'keybindings'
  | 'themes';

export type LayoutMode = 'split' | 'editor' | 'preview';

export interface ThemePalette {
  id: string;
  name: string;
  isDark: boolean;
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  text: string;
  textMuted: string;
  accent: string;
  accentFg: string;
  selection: string;
  gutter: string;
  lineActive: string;
  success: string;
  warning: string;
  error: string;
  syntax: {
    keyword: string;
    string: string;
    number: string;
    comment: string;
    function: string;
    type: string;
    variable: string;
    operator: string;
    tag: string;
    attribute: string;
  };
}

export type CommandId =
  | 'saveFile'
  | 'runFile'
  | 'toggleTerminal'
  | 'togglePreview'
  | 'commandPalette'
  | 'searchFiles'
  | 'nextTheme'
  | 'formatFile'
  | 'newFile';

export interface KeybindingEntry {
  id: CommandId;
  label: string;
  category: string;
  shortcut: string;
  defaultShortcut: string;
}

export interface GitChange {
  path: string;
  indexStatus: string;
  worktreeStatus: string;
  staged: boolean;
  untracked: boolean;
}

export interface GitCommit {
  hash: string;
  shortHash: string;
  author: string;
  date: string;
  message: string;
}

export interface GitRemote {
  name: string;
  url: string;
}

export interface GitStatusData {
  branch: string;
  branches: string[];
  changes: GitChange[];
  commits: GitCommit[];
  remotes: GitRemote[];
}

export interface DiagnosticItem {
  id: string;
  pluginId: string;
  severity: 'info' | 'warning' | 'error';
  line: number;
  message: string;
}

export interface SymbolItem {
  name: string;
  kind: string;
  line: number;
}

export interface PluginContext {
  path: string;
  content: string;
  language: string;
}

export interface PluginEvaluationResult {
  diagnostics: DiagnosticItem[];
  symbols?: SymbolItem[];
  inspectorTitle?: string;
  inspectorItems?: Array<{ label: string; value: string; swatch?: string }>;
}

export interface IdePlugin {
  id: string;
  name: string;
  description: string;
  author: string;
  enabled: boolean;
  installed: boolean;
  builtin: boolean;
  category: 'server' | 'ai' | 'tooling' | 'custom';
  imageUrl?: string;
  customCode?: string;
  actionLabel?: string;
}

export type AiProviderKind = 'claude' | 'openai' | 'ollama' | 'custom';

export interface AiConfig {
  provider: AiProviderKind;
  endpointUrl: string;
  model: string;
}

export interface TerminalEntry {
  id: string;
  command?: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs?: number;
  timestamp: string;
}

export interface TerminalSession {
  id: string;
  name: string;
  entries: TerminalEntry[];
}

export type TextStylePreset = 'modern-sora' | 'clean-sans' | 'editorial-mono';

export interface EditorSettings {
  fontSize: number;
  tabSize: number;
  wordWrap: boolean;
  liveReloadMs: number;
  lineNumbers: boolean;
  textStyle: TextStylePreset;
}
