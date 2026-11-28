import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { EditorView } from '@codemirror/view';
import type { Extension } from '@codemirror/state';
import { tags } from '@lezer/highlight';
import type { ThemePalette } from '../types/ide';

export const IDE_THEMES: ThemePalette[] = [
  {
    id: 'kira-white',
    name: 'Kira Pure White',
    isDark: false,
    bg: '#ffffff',
    surface: '#f8fafc',
    surfaceAlt: '#f1f5f9',
    border: '#e2e8f0',
    text: '#0f172a',
    textMuted: '#64748b',
    accent: '#2563eb',
    accentFg: '#ffffff',
    selection: 'rgba(37, 99, 235, 0.16)',
    gutter: '#ffffff',
    lineActive: 'rgba(241, 245, 249, 0.85)',
    success: '#16a34a',
    warning: '#d97706',
    error: '#dc2626',
    syntax: {
      keyword: '#be123c',
      string: '#0f766e',
      number: '#1d4ed8',
      comment: '#64748b',
      function: '#6d28d9',
      type: '#b45309',
      variable: '#0f172a',
      operator: '#2563eb',
      tag: '#15803d',
      attribute: '#1d4ed8',
    },
  },
  {
    id: 'solarized-paper',
    name: 'Solarized Paper',
    isDark: false,
    bg: '#fdf6e3',
    surface: '#eee8d5',
    surfaceAlt: '#e4ddc8',
    border: '#d3cbb8',
    text: '#073642',
    textMuted: '#586e75',
    accent: '#268bd2',
    accentFg: '#fdf6e3',
    selection: 'rgba(38, 139, 210, 0.18)',
    gutter: '#fdf6e3',
    lineActive: 'rgba(7, 54, 66, 0.06)',
    success: '#859900',
    warning: '#b58900',
    error: '#dc322f',
    syntax: {
      keyword: '#859900',
      string: '#2aa198',
      number: '#d33682',
      comment: '#839496',
      function: '#268bd2',
      type: '#b58900',
      variable: '#073642',
      operator: '#859900',
      tag: '#268bd2',
      attribute: '#6c71c4',
    },
  },
  {
    id: 'obsidian-dark',
    name: 'Obsidian Dark',
    isDark: true,
    bg: '#0d1117',
    surface: '#161b22',
    surfaceAlt: '#1c2128',
    border: '#30363d',
    text: '#e6edf3',
    textMuted: '#8b949e',
    accent: '#58a6ff',
    accentFg: '#0d1117',
    selection: 'rgba(88, 166, 255, 0.22)',
    gutter: '#0d1117',
    lineActive: 'rgba(110, 118, 129, 0.12)',
    success: '#3fb950',
    warning: '#d29922',
    error: '#f85149',
    syntax: {
      keyword: '#ff7b72',
      string: '#a5d6ff',
      number: '#79c0ff',
      comment: '#8b949e',
      function: '#d2a8ff',
      type: '#ffa657',
      variable: '#e6edf3',
      operator: '#79c0ff',
      tag: '#7ee787',
      attribute: '#79c0ff',
    },
  },
  {
    id: 'nordic-frost',
    name: 'Nordic Frost',
    isDark: true,
    bg: '#242933',
    surface: '#2e3440',
    surfaceAlt: '#3b4252',
    border: '#434c5e',
    text: '#eceff4',
    textMuted: '#9aa5b8',
    accent: '#88c0d0',
    accentFg: '#242933',
    selection: 'rgba(136, 192, 208, 0.22)',
    gutter: '#242933',
    lineActive: 'rgba(216, 222, 233, 0.08)',
    success: '#a3be8c',
    warning: '#ebcb8b',
    error: '#bf616a',
    syntax: {
      keyword: '#81a1c1',
      string: '#a3be8c',
      number: '#b48ead',
      comment: '#7b88a1',
      function: '#88c0d0',
      type: '#ebcb8b',
      variable: '#d8dee9',
      operator: '#81a1c1',
      tag: '#81a1c1',
      attribute: '#8fbcbb',
    },
  },
  {
    id: 'monokai-pro',
    name: 'Monokai Pro',
    isDark: true,
    bg: '#1e1f1c',
    surface: '#272822',
    surfaceAlt: '#31322b',
    border: '#414339',
    text: '#f8f8f2',
    textMuted: '#a6a28c',
    accent: '#ffd866',
    accentFg: '#1e1f1c',
    selection: 'rgba(255, 216, 102, 0.2)',
    gutter: '#1e1f1c',
    lineActive: 'rgba(255, 255, 255, 0.06)',
    success: '#a9dc76',
    warning: '#fc9867',
    error: '#ff6188',
    syntax: {
      keyword: '#ff6188',
      string: '#ffd866',
      number: '#ab9df2',
      comment: '#8b8878',
      function: '#a9dc76',
      type: '#78dce8',
      variable: '#f8f8f2',
      operator: '#ff6188',
      tag: '#ff6188',
      attribute: '#78dce8',
    },
  },
];

export function applyThemeToDocument(theme: ThemePalette): void {
  const root = document.documentElement;
  if (theme.isDark) {
    root.classList.add('dark');
  } else {
    root.classList.remove('dark');
  }
  root.style.setProperty('--ide-bg', theme.bg);
  root.style.setProperty('--ide-surface', theme.surface);
  root.style.setProperty('--ide-surface-alt', theme.surfaceAlt);
  root.style.setProperty('--ide-border', theme.border);
  root.style.setProperty('--ide-text', theme.text);
  root.style.setProperty('--ide-text-muted', theme.textMuted);
  root.style.setProperty('--ide-accent', theme.accent);
  root.style.setProperty('--ide-accent-fg', theme.accentFg);
  root.style.setProperty('--ide-selection', theme.selection);
  root.style.setProperty('--ide-gutter', theme.gutter);
  root.style.setProperty('--ide-line-active', theme.lineActive);
  root.style.setProperty('--ide-success', theme.success);
  root.style.setProperty('--ide-warning', theme.warning);
  root.style.setProperty('--ide-error', theme.error);
}

export function buildCodeMirrorTheme(theme: ThemePalette): Extension {
  const uiTheme = EditorView.theme(
    {
      '&': {
        backgroundColor: theme.bg,
        color: theme.text,
      },
      '.cm-content': {
        caretColor: theme.accent,
      },
      '.cm-cursor, .cm-dropCursor': {
        borderLeftColor: theme.accent,
      },
      '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, .cm-content ::selection':
        {
          backgroundColor: theme.selection,
        },
      '.cm-gutters': {
        backgroundColor: theme.gutter,
        color: theme.textMuted,
        borderRight: `1px solid ${theme.border}`,
      },
      '.cm-activeLine': {
        backgroundColor: theme.lineActive,
      },
      '.cm-activeLineGutter': {
        backgroundColor: theme.lineActive,
        color: theme.text,
      },
    },
    { dark: theme.isDark }
  );

  const highlight = HighlightStyle.define([
    { tag: [tags.keyword, tags.controlKeyword, tags.moduleKeyword, tags.definitionKeyword], color: theme.syntax.keyword, fontWeight: '500' },
    { tag: [tags.string, tags.special(tags.string)], color: theme.syntax.string },
    { tag: [tags.number, tags.bool, tags.null, tags.atom], color: theme.syntax.number },
    { tag: [tags.comment, tags.lineComment, tags.blockComment], color: theme.syntax.comment, fontStyle: 'italic' },
    { tag: [tags.function(tags.variableName), tags.function(tags.propertyName)], color: theme.syntax.function },
    { tag: [tags.typeName, tags.className, tags.namespace], color: theme.syntax.type },
    { tag: [tags.variableName, tags.propertyName], color: theme.syntax.variable },
    { tag: [tags.operator, tags.punctuation, tags.bracket], color: theme.syntax.operator },
    { tag: [tags.tagName], color: theme.syntax.tag },
    { tag: [tags.attributeName], color: theme.syntax.attribute },
    { tag: [tags.heading], color: theme.accent, fontWeight: '700' },
  ]);

  return [uiTheme, syntaxHighlighting(highlight)];
}
