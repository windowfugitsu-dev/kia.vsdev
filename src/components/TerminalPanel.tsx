import { useEffect, useRef, useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import {
  AlertCircle,
  AlertTriangle,
  Info,
  Pencil,
  Play,
  Plus,
  Terminal as TerminalIcon,
  Trash2,
  X,
} from 'lucide-react';
import type { DiagnosticItem, TerminalSession } from '../types/ide';

interface TerminalPanelProps {
  sessions: TerminalSession[];
  activeSessionId: string;
  diagnostics: DiagnosticItem[];
  activePath: string;
  height: number;
  fullHeight?: boolean;
  onResizeHeight: (h: number) => void;
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
  onRenameSession: (id: string, name: string) => void;
  onCloseSession: (id: string) => void;
  onExecuteCommand: (sessionId: string, cmd: string) => Promise<void>;
  onClearTerminal: (sessionId: string) => void;
  onRunActiveFile: () => void;
  onJumpToLine: (line: number) => void;
  onClose: () => void;
}

export function TerminalPanel({
  sessions,
  activeSessionId,
  diagnostics,
  activePath,
  height,
  fullHeight = false,
  onResizeHeight,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onCloseSession,
  onExecuteCommand,
  onClearTerminal,
  onRunActiveFile,
  onJumpToLine,
  onClose,
}: TerminalPanelProps) {
  const shouldReduceMotion = useReducedMotion();
  const [tab, setTab] = useState<'terminal' | 'problems'>('terminal');
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState(-1);
  const [runningCmd, setRunningCmd] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activeSession =
    sessions.find((s) => s.id === activeSessionId) ?? sessions[0];

  useEffect(() => {
    if (scrollRef.current && tab === 'terminal') {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeSession?.entries, tab]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeSession) return;
    const cmd = input.trim();
    if (!cmd || runningCmd) return;

    if (cmd === 'clear') {
      onClearTerminal(activeSession.id);
      setInput('');
      return;
    }

    setHistory((prev) => [cmd, ...prev.slice(0, 49)]);
    setHistoryIdx(-1);
    setInput('');
    setRunningCmd(true);
    try {
      await onExecuteCommand(activeSession.id, cmd);
    } finally {
      setRunningCmd(false);
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (history.length === 0) return;
      const nextIdx = Math.min(historyIdx + 1, history.length - 1);
      setHistoryIdx(nextIdx);
      setInput(history[nextIdx]);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (historyIdx <= 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        const nextIdx = historyIdx - 1;
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    }
  };

  const startResize = (e: React.MouseEvent) => {
    e.preventDefault();
    const startY = e.clientY;
    const startHeight = height;
    setIsResizing(true);

    const onMove = (moveEv: MouseEvent) => {
      const delta = startY - moveEv.clientY;
      onResizeHeight(Math.max(140, Math.min(540, startHeight + delta)));
    };
    const onUp = () => {
      setIsResizing(false);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const commitRename = () => {
    if (renamingId && renameText.trim()) {
      onRenameSession(renamingId, renameText.trim());
    }
    setRenamingId(null);
  };

  const motionTransition =
    shouldReduceMotion || isResizing
      ? { duration: 0 }
      : { duration: 0.18, ease: [0.16, 1, 0.3, 1] as const };

  return (
    <motion.div
      initial={
        shouldReduceMotion
          ? false
          : fullHeight
            ? { opacity: 0, y: 24 }
            : { height: 0, opacity: 0, y: 18 }
      }
      animate={
        fullHeight
          ? { opacity: 1, y: 0 }
          : { height, opacity: 1, y: 0 }
      }
      exit={
        shouldReduceMotion
          ? undefined
          : fullHeight
            ? { opacity: 0, y: 24 }
            : { height: 0, opacity: 0, y: 18 }
      }
      transition={motionTransition}
      className={`ide-3d-terminal flex shrink-0 flex-col overflow-hidden p-2 pt-0 ${
        fullHeight ? 'absolute inset-0 z-10 flex-1' : ''
      }`}
      style={{
        backgroundColor: 'var(--ide-surface)',
        borderTop: fullHeight ? 'none' : '1px solid var(--ide-border)',
      }}
    >
      {!fullHeight && (
        <div
          onMouseDown={startResize}
          className="h-1.5 shrink-0 cursor-ns-resize transition-colors hover:bg-blue-500/35"
        />
      )}

      {/* 3D Raised Header Bar with Non-Overlapping Zones */}
      <div
        className="ide-3d-bar flex h-10 shrink-0 items-center justify-between gap-2.5 overflow-x-auto rounded-t-lg px-2.5 text-xs"
        style={{
          backgroundColor: 'var(--ide-bg)',
          border: '1px solid var(--ide-border)',
        }}
      >
        {/* Left Zone: Panel Mode Tabs */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setTab('terminal')}
            className="flex items-center gap-1.5 px-1.5 py-1.5 font-semibold font-display whitespace-nowrap shrink-0"
            style={{
              color: tab === 'terminal' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
              borderBottom:
                tab === 'terminal' ? '2px solid var(--ide-accent)' : '2px solid transparent',
            }}
          >
            <TerminalIcon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
            <span>Terminal</span>
          </button>

          <button
            type="button"
            onClick={() => setTab('problems')}
            className="flex items-center gap-1 px-1.5 py-1.5 font-medium font-display whitespace-nowrap shrink-0 tabular-nums"
            style={{
              color: tab === 'problems' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
              borderBottom:
                tab === 'problems' ? '2px solid var(--ide-accent)' : '2px solid transparent',
            }}
          >
            <span>Problems</span>
            <span style={{ color: 'var(--ide-text-muted)' }}>({diagnostics.length})</span>
          </button>
        </div>

        {/* Middle Zone: Scrollable Session Tabs (Non-overlapping) */}
        {tab === 'terminal' && (
          <div className="flex flex-1 min-w-[96px] items-center gap-1.5 overflow-x-auto py-1">
            {sessions.map((s) => {
              const isSelected = s.id === activeSession?.id;
              if (renamingId === s.id) {
                return (
                  <input
                    key={s.id}
                    autoFocus
                    value={renameText}
                    onChange={(e) => setRenameText(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    className="w-24 shrink-0 rounded px-2 py-0.5 font-mono text-[11px] outline-none"
                    style={{
                      backgroundColor: 'var(--ide-bg)',
                      border: '1px solid var(--ide-accent)',
                      color: 'var(--ide-text)',
                    }}
                  />
                );
              }
              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[11px] whitespace-nowrap shrink-0 ${
                    isSelected ? 'ide-3d-tab' : ''
                  }`}
                  style={{
                    backgroundColor: isSelected ? 'var(--ide-surface)' : 'transparent',
                    color: isSelected ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                    border: isSelected ? '1px solid var(--ide-border)' : '1px solid transparent',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => onSelectSession(s.id)}
                    onDoubleClick={() => {
                      setRenamingId(s.id);
                      setRenameText(s.name);
                    }}
                    className="px-1 py-0.5 whitespace-nowrap"
                  >
                    {s.name}
                  </button>
                  <button
                    type="button"
                    title="Rename Terminal"
                    onClick={() => {
                      setRenamingId(s.id);
                      setRenameText(s.name);
                    }}
                    className="rounded p-1 opacity-70 hover:opacity-100 shrink-0"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                  </button>
                  {sessions.length > 1 && (
                    <button
                      type="button"
                      title="Close Terminal"
                      onClick={() => onCloseSession(s.id)}
                      className="rounded p-1 opacity-70 hover:opacity-100 shrink-0"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              title="New Terminal"
              onClick={onCreateSession}
              className="ide-3d-btn flex h-6 w-6 items-center justify-center rounded shrink-0"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text-muted)',
              }}
            >
              <Plus className="h-3 w-3" />
            </button>
          </div>
        )}

        {/* Right Zone: Action Controls (Fixed Spacing, Never Overlaps) */}
        <div className="flex items-center gap-1.5 shrink-0">
          {tab === 'terminal' && activePath && (
            <button
              type="button"
              title={`Run ${activePath}`}
              onClick={onRunActiveFile}
              className="ide-3d-btn flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            >
              <Play className="h-3 w-3 shrink-0" style={{ color: 'var(--ide-success)' }} />
              <span className="hidden sm:inline">Run {activePath.split('/').pop()}</span>
            </button>
          )}
          {tab === 'terminal' && activeSession && (
            <button
              type="button"
              title="Clear Terminal"
              onClick={() => onClearTerminal(activeSession.id)}
              className="flex h-7 w-7 items-center justify-center rounded hover:opacity-80 shrink-0"
              style={{ color: 'var(--ide-text-muted)' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          )}
          <button
            type="button"
            title="Close Panel"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded hover:opacity-80 shrink-0"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* 3D Recessed Terminal Console Well */}
      {tab === 'terminal' && activeSession ? (
        <div
          ref={scrollRef}
          onClick={() => inputRef.current?.focus()}
          className="ide-3d-terminal-well flex-1 min-h-0 overflow-y-auto rounded-b-lg p-3 font-mono text-xs leading-5 space-y-2 cursor-text"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderLeft: '1px solid var(--ide-border)',
            borderRight: '1px solid var(--ide-border)',
            borderBottom: '1px solid var(--ide-border)',
          }}
        >
          {activeSession.entries.length === 0 && (
            <div style={{ color: 'var(--ide-text-muted)' }}>
              Terminal <span style={{ color: 'var(--ide-text)' }} className="font-semibold">{activeSession.name}</span> ready.
              Install packages with <span style={{ color: 'var(--ide-text)' }}>npm install &lt;pkg&gt;</span>,
              run <span style={{ color: 'var(--ide-text)' }}>python3</span> / <span style={{ color: 'var(--ide-text)' }}>node</span>,
              or type <span style={{ color: 'var(--ide-text)' }}>help</span>.
            </div>
          )}

          {activeSession.entries.map((entry) => (
            <div key={entry.id} className="space-y-1">
              {entry.command && (
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="shrink-0 font-semibold" style={{ color: 'var(--ide-accent)' }}>
                      {activeSession.name}
                    </span>
                    <span className="shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                      $
                    </span>
                    <span className="truncate font-medium">{entry.command}</span>
                  </div>
                  <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                    {entry.exitCode === 0 ? 'ok' : `exit ${entry.exitCode}`}
                    {entry.durationMs !== undefined ? ` · ${entry.durationMs} ms` : ''}
                  </span>
                </div>
              )}
              {entry.stdout && (
                <pre className="whitespace-pre-wrap break-words" style={{ color: 'var(--ide-text)' }}>
                  {entry.stdout}
                </pre>
              )}
              {entry.stderr && (
                <pre className="whitespace-pre-wrap break-words" style={{ color: 'var(--ide-error)' }}>
                  {entry.stderr}
                </pre>
              )}
            </div>
          ))}

          <form onSubmit={handleSubmit} className="flex items-center gap-1.5 pt-1">
            <span className="shrink-0 font-semibold" style={{ color: 'var(--ide-accent)' }}>
              {activeSession.name}
            </span>
            <span className="shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
              $
            </span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={runningCmd}
              placeholder={runningCmd ? 'Running...' : 'Enter command (npm install, python3, git, help)...'}
              className="flex-1 bg-transparent font-mono outline-none min-w-0"
              style={{ color: 'var(--ide-text)' }}
              spellCheck={false}
              autoComplete="off"
            />
          </form>
        </div>
      ) : (
        <div
          className="ide-3d-terminal-well flex-1 min-h-0 overflow-y-auto rounded-b-lg p-2 text-xs"
          style={{
            backgroundColor: 'var(--ide-bg)',
            borderLeft: '1px solid var(--ide-border)',
            borderRight: '1px solid var(--ide-border)',
            borderBottom: '1px solid var(--ide-border)',
          }}
        >
          {diagnostics.length === 0 ? (
            <div className="p-3" style={{ color: 'var(--ide-text-muted)' }}>
              No diagnostics detected in {activePath || 'workspace'}.
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--ide-border)' }}>
              {diagnostics.map((d, idx) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => onJumpToLine(d.line)}
                  className="flex w-full items-center justify-between gap-3 px-2.5 py-2 text-left hover:opacity-85"
                  style={{
                    borderTop: idx > 0 ? '1px solid var(--ide-border)' : undefined,
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {d.severity === 'error' ? (
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-error)' }} />
                    ) : d.severity === 'warning' ? (
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-warning)' }} />
                    ) : (
                      <Info className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                    )}
                    <span className="truncate">{d.message}</span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 font-mono text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                    <span>{d.pluginId}</span>
                    <span>·</span>
                    <span className="tabular-nums">L{d.line}</span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
