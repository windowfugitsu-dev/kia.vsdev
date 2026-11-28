import type { CommandId, KeybindingEntry } from '../types/ide';

export const DEFAULT_KEYBINDINGS: KeybindingEntry[] = [
  {
    id: 'saveFile',
    label: 'Save Active File',
    category: 'File',
    shortcut: 'Ctrl+S',
    defaultShortcut: 'Ctrl+S',
  },
  {
    id: 'newFile',
    label: 'Create New File',
    category: 'File',
    shortcut: 'Alt+N',
    defaultShortcut: 'Alt+N',
  },
  {
    id: 'runFile',
    label: 'Run Active Script',
    category: 'Execution',
    shortcut: 'Ctrl+Enter',
    defaultShortcut: 'Ctrl+Enter',
  },
  {
    id: 'toggleTerminal',
    label: 'Toggle Terminal Panel',
    category: 'View',
    shortcut: 'Ctrl+`',
    defaultShortcut: 'Ctrl+`',
  },
  {
    id: 'togglePreview',
    label: 'Cycle Split / Preview Mode',
    category: 'View',
    shortcut: 'Ctrl+\\',
    defaultShortcut: 'Ctrl+\\',
  },
  {
    id: 'commandPalette',
    label: 'Open Command Palette',
    category: 'Navigation',
    shortcut: 'Ctrl+P',
    defaultShortcut: 'Ctrl+P',
  },
  {
    id: 'searchFiles',
    label: 'Search Across Workspace',
    category: 'Navigation',
    shortcut: 'Ctrl+Shift+F',
    defaultShortcut: 'Ctrl+Shift+F',
  },
  {
    id: 'formatFile',
    label: 'Format Active Buffer',
    category: 'Editor',
    shortcut: 'Alt+Shift+F',
    defaultShortcut: 'Alt+Shift+F',
  },
  {
    id: 'nextTheme',
    label: 'Switch Next Color Theme',
    category: 'Appearance',
    shortcut: 'Alt+T',
    defaultShortcut: 'Alt+T',
  },
];

export function formatKeyboardEvent(e: KeyboardEvent): string | null {
  const ignoredKeys = new Set(['Control', 'Shift', 'Alt', 'Meta']);
  if (ignoredKeys.has(e.key)) return null;

  const parts: string[] = [];
  if (e.ctrlKey || e.metaKey) parts.push('Ctrl');
  if (e.altKey) parts.push('Alt');
  if (e.shiftKey) parts.push('Shift');

  let keyName = e.key;
  if (keyName === ' ') keyName = 'Space';
  else if (keyName.length === 1) keyName = keyName.toUpperCase();

  parts.push(keyName);
  return parts.join('+');
}

export function matchKeybinding(
  e: KeyboardEvent,
  bindings: KeybindingEntry[]
): CommandId | null {
  const pressed = formatKeyboardEvent(e);
  if (!pressed) return null;
  const found = bindings.find(
    (b) => b.shortcut.toLowerCase() === pressed.toLowerCase()
  );
  return found ? found.id : null;
}
