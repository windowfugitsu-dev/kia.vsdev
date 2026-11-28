import { useEffect, useMemo, useState } from 'react';
import { Command, FileCode2, Palette, Play, Search } from 'lucide-react';
import type { KeybindingEntry, ThemePalette } from '../types/ide';

export interface PaletteCommand {
  id: string;
  label: string;
  hint?: string;
  kind: 'file' | 'command' | 'theme';
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  filePaths: string[];
  themes: ThemePalette[];
  keybindings: KeybindingEntry[];
  onClose: () => void;
  onSelectFile: (path: string) => void;
  onSelectTheme: (id: string) => void;
  onRunCommand: (id: string) => void;
}

export function CommandPalette({
  open,
  filePaths,
  themes,
  keybindings,
  onClose,
  onSelectFile,
  onSelectTheme,
  onRunCommand,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIdx, setActiveIdx] = useState(0);

  const items = useMemo<PaletteCommand[]>(() => {
    const fileItems: PaletteCommand[] = filePaths.map((path) => ({
      id: `file:${path}`,
      label: path,
      hint: 'Open File',
      kind: 'file',
      action: () => onSelectFile(path),
    }));

    const cmdItems: PaletteCommand[] = keybindings.map((kb) => ({
      id: `cmd:${kb.id}`,
      label: kb.label,
      hint: kb.shortcut,
      kind: 'command',
      action: () => onRunCommand(kb.id),
    }));

    const themeItems: PaletteCommand[] = themes.map((t) => ({
      id: `theme:${t.id}`,
      label: `Theme: ${t.name}`,
      hint: t.isDark ? 'Dark' : 'Light',
      kind: 'theme',
      action: () => onSelectTheme(t.id),
    }));

    const all = [...fileItems, ...cmdItems, ...themeItems];
    const q = query.trim().toLowerCase();
    if (!q) return all.slice(0, 18);

    const isCommandMode = q.startsWith('>');
    const cleanQ = isCommandMode ? q.slice(1).trim() : q;

    return all
      .filter((item) => (isCommandMode ? item.kind !== 'file' : true))
      .filter((item) => item.label.toLowerCase().includes(cleanQ))
      .slice(0, 20);
  }, [filePaths, themes, keybindings, query, onSelectFile, onSelectTheme, onRunCommand]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIdx(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!open) return null;

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIdx((i) => Math.min(i + 1, Math.max(0, items.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter' && items[activeIdx]) {
      e.preventDefault();
      items[activeIdx].action();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-16 px-4 bg-black/50"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg shadow-2xl"
        style={{
          backgroundColor: 'var(--ide-surface)',
          border: '1px solid var(--ide-border)',
          color: 'var(--ide-text)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="flex items-center gap-2.5 px-3.5 py-2.5"
          style={{ borderBottom: '1px solid var(--ide-border)' }}
        >
          <Search className="h-4 w-4 shrink-0" style={{ color: 'var(--ide-text-muted)' }} />
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Type a file name, > command, or theme..."
            className="w-full bg-transparent text-sm outline-none"
          />
          <kbd
            className="rounded px-1.5 py-0.5 font-mono text-[11px]"
            style={{ backgroundColor: 'var(--ide-bg)', color: 'var(--ide-text-muted)' }}
          >
            Esc
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto py-1">
          {items.length === 0 ? (
            <div className="px-4 py-6 text-center text-xs" style={{ color: 'var(--ide-text-muted)' }}>
              No matching files or commands.
            </div>
          ) : (
            items.map((item, idx) => {
              const selected = idx === activeIdx;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIdx(idx)}
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2 text-left text-xs"
                  style={{
                    backgroundColor: selected ? 'var(--ide-surface-alt)' : 'transparent',
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.kind === 'file' ? (
                      <FileCode2 className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                    ) : item.kind === 'theme' ? (
                      <Palette className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-warning)' }} />
                    ) : item.id === 'cmd:runFile' ? (
                      <Play className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-success)' }} />
                    ) : (
                      <Command className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-text-muted)' }} />
                    )}
                    <span className="truncate font-mono">{item.label}</span>
                  </div>
                  {item.hint && (
                    <span
                      className="font-mono text-[11px] whitespace-nowrap shrink-0"
                      style={{ color: 'var(--ide-text-muted)' }}
                    >
                      {item.hint}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
