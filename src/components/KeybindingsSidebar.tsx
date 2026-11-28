import { useEffect, useState } from 'react';
import { Keyboard, RotateCcw } from 'lucide-react';
import type { CommandId, KeybindingEntry } from '../types/ide';
import { formatKeyboardEvent } from '../lib/keybindings';

interface KeybindingsSidebarProps {
  bindings: KeybindingEntry[];
  onUpdateBinding: (id: CommandId, shortcut: string) => void;
  onResetBindings: () => void;
}

export function KeybindingsSidebar({
  bindings,
  onUpdateBinding,
  onResetBindings,
}: KeybindingsSidebarProps) {
  const [recordingId, setRecordingId] = useState<CommandId | null>(null);
  const [conflictMsg, setConflictMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!recordingId) return;

    const handleKey = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === 'Escape') {
        setRecordingId(null);
        setConflictMsg(null);
        return;
      }

      const formatted = formatKeyboardEvent(e);
      if (!formatted) return;

      const conflict = bindings.find(
        (b) => b.id !== recordingId && b.shortcut.toLowerCase() === formatted.toLowerCase()
      );
      if (conflict) {
        setConflictMsg(`"${formatted}" is already bound to ${conflict.label}.`);
        return;
      }

      onUpdateBinding(recordingId, formatted);
      setRecordingId(null);
      setConflictMsg(null);
    };

    window.addEventListener('keydown', handleKey, true);
    return () => window.removeEventListener('keydown', handleKey, true);
  }, [recordingId, bindings, onUpdateBinding]);

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Keybindings</span>
        <button
          type="button"
          onClick={onResetBindings}
          className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-normal whitespace-nowrap shrink-0"
          style={{ border: '1px solid var(--ide-border)', color: 'var(--ide-text-muted)' }}
        >
          <RotateCcw className="h-3 w-3" />
          <span>Reset</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
          Click any shortcut below and press your desired key combination. Press Esc to cancel.
        </p>

        {conflictMsg && (
          <div
            className="rounded px-2.5 py-1.5 text-[11px]"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-error)',
              color: 'var(--ide-error)',
            }}
          >
            {conflictMsg}
          </div>
        )}

        <div className="space-y-1.5">
          {bindings.map((binding) => {
            const isRecording = recordingId === binding.id;
            return (
              <div
                key={binding.id}
                className="flex items-center justify-between gap-2 rounded-md px-2.5 py-2"
                style={{
                  backgroundColor: 'var(--ide-bg)',
                  border: `1px solid ${isRecording ? 'var(--ide-accent)' : 'var(--ide-border)'}`,
                }}
              >
                <div className="min-w-0">
                  <div className="truncate font-medium">{binding.label}</div>
                  <div className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                    {binding.category}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setConflictMsg(null);
                    setRecordingId(isRecording ? null : binding.id);
                  }}
                  className="flex items-center gap-1 rounded px-2 py-1 font-mono text-[11px] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: isRecording ? 'var(--ide-accent)' : 'var(--ide-surface-alt)',
                    color: isRecording ? 'var(--ide-accent-fg)' : 'var(--ide-text)',
                  }}
                >
                  <Keyboard className="h-3 w-3" />
                  <span>{isRecording ? 'Press keys...' : binding.shortcut}</span>
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
