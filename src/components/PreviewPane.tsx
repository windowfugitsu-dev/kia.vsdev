import { useEffect, useMemo, useState } from 'react';
import { marked } from 'marked';
import {
  ChevronDown,
  ChevronRight,
  Globe,
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Tablet,
  Terminal as TerminalIcon,
  X,
} from 'lucide-react';
import type {
  PluginEvaluationResult,
  SymbolItem,
  ThemePalette,
  WorkspaceFile,
} from '../types/ide';
import { getLanguageLabel } from '../lib/language';

interface PreviewPaneProps {
  activePath: string;
  content: string;
  language: string;
  files: Record<string, WorkspaceFile>;
  theme: ThemePalette;
  liveReloadMs: number;
  liveServerInstalled: boolean;
  pluginResults: PluginEvaluationResult[];
  runOutput: {
    stdout: string;
    stderr: string;
    exitCode: number;
    durationMs: number;
    path: string;
  } | null;
  isRunning: boolean;
  diffPreview: { path: string; staged: boolean; diff: string } | null;
  onCloseDiff: () => void;
  onRunActive: () => void;
  onJumpToLine: (line: number) => void;
  onInstallLiveServer: () => void;
}

interface ConsoleMessage {
  level: 'log' | 'warn' | 'error';
  text: string;
  time: string;
}

function escapeHtmlScript(code: string): string {
  return code.replace(/<\/script>/gi, '<\\/script>');
}

function buildSandboxedHtml(
  entryPath: string,
  entryHtml: string,
  files: Record<string, WorkspaceFile>,
  nonce: string
): string {
  const dir = entryPath.includes('/') ? entryPath.slice(0, entryPath.lastIndexOf('/') + 1) : '';
  const resolveSibling = (ref: string): string | null => {
    const clean = ref.replace(/^\.\//, '').split('?')[0].split('#')[0];
    if (files[clean]) return files[clean].content;
    if (dir && files[dir + clean]) return files[dir + clean].content;
    return null;
  };

  let html = entryHtml;

  html = html.replace(
    /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["']([^"']+)["'][^>]*\/?>/gi,
    (match, href: string) => {
      if (/^https?:\/\//i.test(href)) return match;
      const cssContent = resolveSibling(href);
      return cssContent !== null ? `<style>\n${cssContent}\n</style>` : match;
    }
  );

  html = html.replace(
    /<script\b[^>]*src=["']([^"']+)["'][^>]*>\s*<\/script>/gi,
    (match, src: string) => {
      if (/^https?:\/\//i.test(src)) return match;
      const jsContent = resolveSibling(src);
      return jsContent !== null
        ? `<script>\n${escapeHtmlScript(jsContent)}\n</script>`
        : match;
    }
  );

  const consoleBridge = `<script>
(function(){
  var NONCE = ${JSON.stringify(nonce)};
  function send(level, args) {
    try {
      var text = Array.prototype.slice.call(args).map(function(a){
        if (typeof a === 'object') { try { return JSON.stringify(a); } catch(e) { return String(a); } }
        return String(a);
      }).join(' ');
      window.parent.postMessage({ source: 'kira-preview', nonce: NONCE, level: level, text: text }, '*');
    } catch(e) {}
  }
  var origLog = console.log, origWarn = console.warn, origErr = console.error;
  console.log = function(){ send('log', arguments); origLog.apply(console, arguments); };
  console.warn = function(){ send('warn', arguments); origWarn.apply(console, arguments); };
  console.error = function(){ send('error', arguments); origErr.apply(console, arguments); };
  window.addEventListener('error', function(e){
    send('error', [e.message + (e.lineno ? ' (line ' + e.lineno + ')' : '')]);
  });
})();
</script>`;

  if (/<head[^>]*>/i.test(html)) {
    html = html.replace(/<head[^>]*>/i, (m) => `${m}\n${consoleBridge}`);
  } else {
    html = `${consoleBridge}\n${html}`;
  }

  return html;
}

function JsonTreeNode({
  label,
  value,
  depth = 0,
}: {
  label?: string;
  value: unknown;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(depth < 2);
  const isObj = value !== null && typeof value === 'object';
  const isArr = Array.isArray(value);

  if (!isObj) {
    let valColor = 'var(--ide-text)';
    let formatted = String(value);
    if (typeof value === 'string') {
      valColor = 'var(--ide-success)';
      formatted = JSON.stringify(value);
    } else if (typeof value === 'number') {
      valColor = 'var(--ide-accent)';
    } else if (typeof value === 'boolean') {
      valColor = 'var(--ide-warning)';
    } else if (value === null) {
      valColor = 'var(--ide-text-muted)';
      formatted = 'null';
    }
    return (
      <div className="flex items-baseline gap-2 py-0.5 font-mono text-xs leading-5">
        {label !== undefined && (
          <span style={{ color: 'var(--ide-text-muted)' }}>{label}:</span>
        )}
        <span style={{ color: valColor }}>{formatted}</span>
      </div>
    );
  }

  const entries = isArr
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div className="font-mono text-xs leading-5">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="flex items-center gap-1 py-0.5 text-left hover:opacity-80"
      >
        {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        {label !== undefined && (
          <span style={{ color: 'var(--ide-text)' }} className="font-medium">
            {label}:
          </span>
        )}
        <span style={{ color: 'var(--ide-text-muted)' }}>
          {isArr ? `Array(${entries.length})` : `Object(${entries.length})`}
        </span>
      </button>
      {expanded && (
        <div
          className="ml-3 pl-3"
          style={{ borderLeft: '1px solid var(--ide-border)' }}
        >
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} label={k} value={v} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function SafeMarkdownView({ content }: { content: string }) {
  const tokens = useMemo(() => marked.lexer(content), [content]);

  const renderInline = (text: string) => {
    const parts = text.split(/(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g);
    return parts.map((part, idx) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={idx}
            className="rounded px-1.5 py-0.5 font-mono text-[12px]"
            style={{ backgroundColor: 'var(--ide-surface-alt)', border: '1px solid var(--ide-border)' }}
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={idx}>{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('*') && part.endsWith('*')) {
        return <em key={idx}>{part.slice(1, -1)}</em>;
      }
      const linkMatch = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (linkMatch) {
        const href = linkMatch[2];
        const safeHref = /^(https?:\/\/|#)/i.test(href) ? href : '#';
        return (
          <a
            key={idx}
            href={safeHref}
            target={safeHref.startsWith('http') ? '_blank' : undefined}
            rel="noopener noreferrer"
            style={{ color: 'var(--ide-accent)' }}
            className="underline underline-offset-2"
          >
            {linkMatch[1]}
          </a>
        );
      }
      return <span key={idx}>{part}</span>;
    });
  };

  return (
    <div className="space-y-4 text-sm leading-relaxed" style={{ color: 'var(--ide-text)' }}>
      {tokens.map((tok, idx) => {
        if (tok.type === 'heading') {
          const sizes: Record<number, string> = {
            1: 'text-2xl font-bold pb-2 border-b font-display',
            2: 'text-xl font-semibold pt-2 font-display',
            3: 'text-base font-semibold pt-1 font-display',
            4: 'text-sm font-semibold',
          };
          return (
            <div
              key={idx}
              className={sizes[tok.depth] ?? 'text-sm font-semibold'}
              style={{ borderColor: 'var(--ide-border)' }}
            >
              {renderInline(tok.text)}
            </div>
          );
        }
        if (tok.type === 'paragraph') {
          return <p key={idx}>{renderInline(tok.text)}</p>;
        }
        if (tok.type === 'code') {
          return (
            <pre
              key={idx}
              className="overflow-x-auto rounded-md p-3 font-mono text-xs leading-5"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
              }}
            >
              <code>{tok.text}</code>
            </pre>
          );
        }
        if (tok.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="rounded-md px-3.5 py-2.5 text-sm"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text-muted)',
              }}
            >
              {tok.text}
            </blockquote>
          );
        }
        if (tok.type === 'list') {
          return (
            <ul key={idx} className="list-disc space-y-1 pl-5">
              {tok.items.map((item: { text: string }, i: number) => (
                <li key={i}>{renderInline(item.text)}</li>
              ))}
            </ul>
          );
        }
        if (tok.type === 'table') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-md"
              style={{ border: '1px solid var(--ide-border)' }}
            >
              <table className="w-full border-collapse text-left text-xs">
                <thead>
                  <tr style={{ backgroundColor: 'var(--ide-surface)' }}>
                    {tok.header.map((cell: { text: string }, hIdx: number) => (
                      <th
                        key={hIdx}
                        className="px-3 py-2 font-semibold"
                        style={{ borderBottom: '1px solid var(--ide-border)' }}
                      >
                        {renderInline(cell.text)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tok.rows.map((row: Array<{ text: string }>, rIdx: number) => (
                    <tr
                      key={rIdx}
                      style={{
                        borderTop: rIdx > 0 ? '1px solid var(--ide-border)' : undefined,
                      }}
                    >
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2">
                          {renderInline(cell.text)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (tok.type === 'hr') {
          return <hr key={idx} style={{ borderColor: 'var(--ide-border)' }} />;
        }
        return null;
      })}
    </div>
  );
}

export function PreviewPane({
  activePath,
  content,
  language,
  files,
  theme,
  liveReloadMs,
  liveServerInstalled,
  pluginResults,
  runOutput,
  isRunning,
  diffPreview,
  onCloseDiff,
  onRunActive,
  onJumpToLine,
  onInstallLiveServer,
}: PreviewPaneProps) {
  const [viewport, setViewport] = useState<'full' | 'desktop' | 'tablet' | 'mobile'>('full');
  const [previewMode, setPreviewMode] = useState<'sandbox' | 'localhost'>('sandbox');
  const [localhostUrl, setLocalhostUrl] = useState('http://localhost:3000/preview/');
  const [showConsole, setShowConsole] = useState(false);
  const [consoleLogs, setConsoleLogs] = useState<ConsoleMessage[]>([]);
  const [refreshTick, setRefreshTick] = useState(0);
  const [debouncedHtml, setDebouncedHtml] = useState('');
  const [svgBg, setSvgBg] = useState<'light' | 'dark' | 'grid'>('light');
  const [svgZoom, setSvgZoom] = useState(100);
  const [csvFilter, setCsvFilter] = useState('');

  const previewNonce = useMemo(() => Math.random().toString(36).slice(2), []);

  const hasSiblingHtml = Boolean(files['index.html']);
  const isWebFile =
    language === 'html' ||
    ((language === 'css' || language === 'javascript') && hasSiblingHtml);

  // Sync default localhost URL to active HTML file when Live Server is used
  useEffect(() => {
    if (language === 'html' && activePath) {
      setLocalhostUrl(`http://localhost:3000/preview/${activePath}`);
    } else if (hasSiblingHtml) {
      setLocalhostUrl('http://localhost:3000/preview/index.html');
    }
  }, [activePath, language, hasSiblingHtml]);

  useEffect(() => {
    const handler = (ev: MessageEvent) => {
      if (
        ev.data &&
        typeof ev.data === 'object' &&
        ev.data.source === 'kira-preview' &&
        ev.data.nonce === previewNonce
      ) {
        setConsoleLogs((prev) => [
          ...prev.slice(-80),
          {
            level: ev.data.level ?? 'log',
            text: String(ev.data.text ?? ''),
            time: new Date().toLocaleTimeString([], {
              hour12: false,
              hour: '2-digit',
              minute: '2-digit',
              second: '2-digit',
            }),
          },
        ]);
      }
    };
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [previewNonce]);

  useEffect(() => {
    if (!isWebFile || previewMode !== 'sandbox') return;
    const timer = window.setTimeout(() => {
      const entryPath = language === 'html' ? activePath : 'index.html';
      const entryHtml =
        language === 'html' ? content : (files['index.html']?.content ?? '');
      const virtualFiles = {
        ...files,
        [activePath]: {
          ...(files[activePath] ?? { size: content.length, updatedAt: Date.now(), binary: false }),
          path: activePath,
          content,
        },
      };
      setConsoleLogs([]);
      setDebouncedHtml(buildSandboxedHtml(entryPath, entryHtml, virtualFiles, previewNonce));
    }, liveReloadMs);
    return () => window.clearTimeout(timer);
  }, [isWebFile, previewMode, activePath, content, language, files, liveReloadMs, refreshTick, previewNonce]);

  const resolvedLocalhostSrc = useMemo(() => {
    const trimmed = localhostUrl.trim();
    if (!trimmed) return '/preview/';
    const localPreviewMatch = trimmed.match(/^https?:\/\/(?:localhost|127\.0\.0\.1):3000(\/preview\/.*)$/i);
    if (localPreviewMatch) {
      return `${localPreviewMatch[1]}?t=${refreshTick}`;
    }
    if (trimmed.startsWith('/preview')) {
      return `${trimmed}?t=${refreshTick}`;
    }
    if (/^https?:\/\/(?:localhost|127\.0\.0\.1)(:\d+)?(\/.*)?$/i.test(trimmed)) {
      return trimmed;
    }
    return '/preview/';
  }, [localhostUrl, refreshTick]);

  const svgBlobUrl = useMemo(() => {
    if (language !== 'svg') return null;
    const blob = new Blob([content], { type: 'image/svg+xml' });
    return URL.createObjectURL(blob);
  }, [language, content]);

  useEffect(() => {
    return () => {
      if (svgBlobUrl) URL.revokeObjectURL(svgBlobUrl);
    };
  }, [svgBlobUrl]);

  const allSymbols = useMemo(() => {
    const list: SymbolItem[] = [];
    for (const r of pluginResults) {
      if (r.symbols) list.push(...r.symbols);
    }
    return list;
  }, [pluginResults]);

  const inspectorSections = useMemo(() => {
    return pluginResults.filter((r) => r.inspectorItems && r.inspectorItems.length > 0);
  }, [pluginResults]);

  const parsedJson = useMemo(() => {
    if (language !== 'json') return { data: null, error: null };
    try {
      return { data: JSON.parse(content), error: null };
    } catch (err) {
      return { data: null, error: (err as Error).message };
    }
  }, [language, content]);

  const parsedCsv = useMemo(() => {
    if (language !== 'csv') return { headers: [] as string[], rows: [] as string[][] };
    const sep = activePath.endsWith('.tsv') ? '\t' : ',';
    const lines = content
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return { headers: [], rows: [] };
    const headers = lines[0].split(sep);
    const rows = lines.slice(1).map((line) => line.split(sep));
    return { headers, rows };
  }, [language, content, activePath]);

  const viewportWidth =
    viewport === 'desktop'
      ? '1280px'
      : viewport === 'tablet'
        ? '768px'
        : viewport === 'mobile'
          ? '375px'
          : '100%';

  if (diffPreview) {
    const diffLines = diffPreview.diff.split('\n');
    return (
      <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--ide-bg)' }}>
        <div
          className="flex h-9 shrink-0 items-center justify-between px-3 text-xs"
          style={{
            backgroundColor: 'var(--ide-surface)',
            borderBottom: '1px solid var(--ide-border)',
          }}
        >
          <div className="flex items-center gap-2 truncate">
            <span className="font-semibold">Git Diff</span>
            <span style={{ color: 'var(--ide-text-muted)' }}>·</span>
            <span className="truncate font-mono">{diffPreview.path}</span>
            <span style={{ color: 'var(--ide-text-muted)' }}>·</span>
            <span style={{ color: 'var(--ide-text-muted)' }}>
              {diffPreview.staged ? 'Staged' : 'Working Tree'}
            </span>
          </div>
          <button
            type="button"
            onClick={onCloseDiff}
            className="flex items-center gap-1 rounded px-2 py-1 text-xs whitespace-nowrap shrink-0 hover:opacity-80"
            style={{ backgroundColor: 'var(--ide-surface-alt)' }}
          >
            <X className="h-3.5 w-3.5" />
            <span>Close Diff</span>
          </button>
        </div>
        <div className="flex-1 overflow-auto p-3 font-mono text-xs leading-5">
          {diffLines.map((line, i) => {
            let bg = 'transparent';
            let color = 'var(--ide-text)';
            if (line.startsWith('+') && !line.startsWith('+++')) {
              bg = 'color-mix(in srgb, var(--ide-success) 16%, transparent)';
              color = 'var(--ide-success)';
            } else if (line.startsWith('-') && !line.startsWith('---')) {
              bg = 'color-mix(in srgb, var(--ide-error) 16%, transparent)';
              color = 'var(--ide-error)';
            } else if (line.startsWith('@@')) {
              color = 'var(--ide-accent)';
            }
            return (
              <div key={i} className="whitespace-pre px-2" style={{ backgroundColor: bg, color }}>
                {line || ' '}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const linesCount = content ? content.split('\n').length : 0;
  const byteCount = new Blob([content]).size;

  return (
    <div className="flex h-full flex-col" style={{ backgroundColor: 'var(--ide-bg)' }}>
      {/* Preview Toolbar */}
      <div
        className="flex h-9 shrink-0 items-center justify-between gap-2 px-3 text-xs"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderBottom: '1px solid var(--ide-border)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-semibold whitespace-nowrap shrink-0">Preview</span>
          <span style={{ color: 'var(--ide-text-muted)' }}>·</span>
          <span className="truncate font-mono" style={{ color: 'var(--ide-text-muted)' }}>
            {previewMode === 'localhost'
              ? 'Localhost'
              : isWebFile
                ? 'Live Web'
                : getLanguageLabel(language)}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            className="flex items-center rounded p-0.5"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
            }}
          >
            <button
              type="button"
              onClick={() => setPreviewMode('sandbox')}
              className="rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  previewMode === 'sandbox' ? 'var(--ide-surface-alt)' : 'transparent',
                color: previewMode === 'sandbox' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
              }}
            >
              File
            </button>
            <button
              type="button"
              onClick={() => setPreviewMode('localhost')}
              className="flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0"
              style={{
                backgroundColor:
                  previewMode === 'localhost' ? 'var(--ide-surface-alt)' : 'transparent',
                color: previewMode === 'localhost' ? 'var(--ide-text)' : 'var(--ide-text-muted)',
              }}
            >
              <Globe className="h-3 w-3" />
              <span>Localhost</span>
            </button>
          </div>

          {(isWebFile || previewMode === 'localhost') && (
            <>
              <div className="hidden sm:flex items-center gap-0.5">
                <button
                  type="button"
                  title="Responsive Width"
                  onClick={() => setViewport('full')}
                  className="rounded p-1 hover:opacity-80"
                  style={{
                    color: viewport === 'full' ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  }}
                >
                  <Monitor className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Tablet (768px)"
                  onClick={() => setViewport('tablet')}
                  className="rounded p-1 hover:opacity-80"
                  style={{
                    color: viewport === 'tablet' ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  }}
                >
                  <Tablet className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  title="Phone (375px)"
                  onClick={() => setViewport('mobile')}
                  className="rounded p-1 hover:opacity-80"
                  style={{
                    color: viewport === 'mobile' ? 'var(--ide-accent)' : 'var(--ide-text-muted)',
                  }}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                </button>
              </div>
              {previewMode === 'sandbox' && (
                <button
                  type="button"
                  onClick={() => setShowConsole((v) => !v)}
                  className="flex items-center gap-1 rounded px-2 py-1 text-[11px] whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: showConsole ? 'var(--ide-surface-alt)' : 'transparent',
                    color: showConsole ? 'var(--ide-text)' : 'var(--ide-text-muted)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  <TerminalIcon className="h-3 w-3" />
                  <span>({consoleLogs.length})</span>
                </button>
              )}
              <button
                type="button"
                title="Reload Preview"
                onClick={() => setRefreshTick((n) => n + 1)}
                className="rounded p-1 hover:opacity-80"
                style={{ color: 'var(--ide-text-muted)' }}
              >
                <RefreshCw className="h-3.5 w-3.5" />
              </button>
            </>
          )}

          {(language === 'python' || language === 'javascript' || language === 'shell') &&
            previewMode === 'sandbox' && (
              <button
                type="button"
                onClick={onRunActive}
                disabled={isRunning}
                className="flex items-center gap-1 rounded px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap shrink-0 transition-opacity disabled:opacity-60"
                style={{
                  backgroundColor: 'var(--ide-accent)',
                  color: 'var(--ide-accent-fg)',
                }}
              >
                <Play className="h-3 w-3" />
                <span>{isRunning ? 'Running...' : 'Run'}</span>
              </button>
            )}
        </div>
      </div>

      {/* Preview Body */}
      <div className="flex-1 overflow-auto min-h-0">
        {previewMode === 'localhost' ? (
          !liveServerInstalled ? (
            <div className="flex h-full items-center justify-center p-6">
              <div
                className="ide-3d-card max-w-sm rounded-xl p-6 text-center space-y-3.5"
                style={{
                  backgroundColor: 'var(--ide-bg)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                <div
                  className="mx-auto h-16 w-16 overflow-hidden rounded-xl ide-3d-tab"
                  style={{ border: '1px solid var(--ide-border)', backgroundColor: '#ffffff' }}
                >
                  <img
                    src="/src/assets/images/ext_live_server_1795858854440.jpg"
                    alt="Live Server Localhost Preview"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                </div>
                <div className="font-display text-sm font-semibold">
                  Install Live Server for Localhost Preview
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
                  Install the Live Server extension to serve workspace files on localhost HTTP and preview any local port URL.
                </p>
                <button
                  type="button"
                  onClick={onInstallLiveServer}
                  className="ide-3d-btn rounded-lg px-4 py-2 text-xs font-semibold"
                  style={{
                    backgroundColor: 'var(--ide-accent)',
                    color: 'var(--ide-accent-fg)',
                  }}
                >
                  Install Live Server
                </button>
              </div>
            </div>
          ) : (
            <div className="flex h-full flex-col">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setRefreshTick((n) => n + 1);
                }}
                className="flex items-center gap-2 px-3 py-1.5"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderBottom: '1px solid var(--ide-border)',
                }}
              >
                <input
                  type="text"
                  value={localhostUrl}
                  onChange={(e) => setLocalhostUrl(e.target.value)}
                  placeholder="http://localhost:3000/preview/index.html"
                  className="flex-1 rounded px-2.5 py-1 font-mono text-xs outline-none"
                  style={{
                    backgroundColor: 'var(--ide-bg)',
                    border: '1px solid var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
                <button
                  type="submit"
                  className="rounded px-2.5 py-1 text-xs font-medium shrink-0"
                  style={{
                    backgroundColor: 'var(--ide-accent)',
                    color: 'var(--ide-accent-fg)',
                  }}
                >
                  Go
                </button>
              </form>
              <div
                className="flex-1 overflow-auto flex justify-center"
                style={{ backgroundColor: theme.isDark ? '#0b0f14' : '#f1f5f9' }}
              >
                <iframe
                  key={`${resolvedLocalhostSrc}-${refreshTick}`}
                  title="Localhost Live Server Preview"
                  src={resolvedLocalhostSrc}
                  className="h-full bg-white transition-all duration-150"
                  style={{
                    width: viewportWidth,
                    maxWidth: '100%',
                    border: viewport === 'full' ? 'none' : '1px solid var(--ide-border)',
                  }}
                />
              </div>
            </div>
          )
        ) : isWebFile ? (
          <div className="flex h-full flex-col">
            <div
              className="flex-1 overflow-auto flex justify-center"
              style={{ backgroundColor: theme.isDark ? '#090c10' : '#f1f5f9' }}
            >
              <iframe
                key={refreshTick}
                title="Live Web Preview"
                sandbox="allow-scripts allow-modals"
                srcDoc={debouncedHtml}
                className="h-full bg-white transition-all duration-150"
                style={{
                  width: viewportWidth,
                  maxWidth: '100%',
                  border: viewport === 'full' ? 'none' : '1px solid var(--ide-border)',
                }}
              />
            </div>
            {showConsole && (
              <div
                className="h-36 shrink-0 overflow-auto p-2 font-mono text-xs"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderTop: '1px solid var(--ide-border)',
                }}
              >
                {consoleLogs.length === 0 ? (
                  <div style={{ color: 'var(--ide-text-muted)' }}>
                    No console output captured yet.
                  </div>
                ) : (
                  consoleLogs.map((entry, idx) => (
                    <div
                      key={idx}
                      className="flex gap-2 py-0.5"
                      style={{
                        color:
                          entry.level === 'error'
                            ? 'var(--ide-error)'
                            : entry.level === 'warn'
                              ? 'var(--ide-warning)'
                              : 'var(--ide-text)',
                      }}
                    >
                      <span className="tabular-nums shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                        {entry.time}
                      </span>
                      <span className="whitespace-pre-wrap break-all">{entry.text}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        ) : language === 'markdown' ? (
          <div className="mx-auto max-w-3xl p-6 space-y-6">
            <SafeMarkdownView content={content} />
            {inspectorSections.length > 0 && (
              <PluginInspectorBlock sections={inspectorSections} />
            )}
          </div>
        ) : language === 'svg' ? (
          <div className="flex h-full flex-col">
            <div
              className="flex items-center justify-between px-4 py-2 text-xs"
              style={{ borderBottom: '1px solid var(--ide-border)' }}
            >
              <div className="flex items-center gap-2">
                <span style={{ color: 'var(--ide-text-muted)' }}>Backdrop:</span>
                {(['light', 'dark', 'grid'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setSvgBg(mode)}
                    className="rounded px-2 py-0.5 capitalize"
                    style={{
                      backgroundColor:
                        svgBg === mode ? 'var(--ide-surface-alt)' : 'transparent',
                      border: '1px solid var(--ide-border)',
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>
              <div className="flex items-center gap-2 tabular-nums">
                <span style={{ color: 'var(--ide-text-muted)' }}>Zoom {svgZoom}%</span>
                <input
                  type="range"
                  min={40}
                  max={200}
                  value={svgZoom}
                  onChange={(e) => setSvgZoom(Number(e.target.value))}
                  className="w-24"
                />
              </div>
            </div>
            <div
              className="flex-1 overflow-auto flex items-center justify-center p-6"
              style={{
                backgroundColor:
                  svgBg === 'light' ? '#ffffff' : svgBg === 'dark' ? '#0f172a' : 'var(--ide-surface)',
                backgroundImage:
                  svgBg === 'grid'
                    ? 'radial-gradient(var(--ide-border) 1px, transparent 1px)'
                    : undefined,
                backgroundSize: svgBg === 'grid' ? '16px 16px' : undefined,
              }}
            >
              {svgBlobUrl && (
                <img
                  src={svgBlobUrl}
                  alt={activePath}
                  referrerPolicy="no-referrer"
                  style={{ transform: `scale(${svgZoom / 100})`, transformOrigin: 'center' }}
                  className="max-w-full"
                />
              )}
            </div>
          </div>
        ) : language === 'json' ? (
          <div className="p-4 space-y-4">
            <div className="text-xs" style={{ color: 'var(--ide-text-muted)' }}>
              {parsedJson.error ? 'Invalid JSON Syntax' : 'Valid JSON Document'} · {linesCount} lines · {byteCount} B
            </div>
            {parsedJson.error ? (
              <div
                className="rounded-md p-3 font-mono text-xs"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-error)',
                  color: 'var(--ide-error)',
                }}
              >
                {parsedJson.error}
              </div>
            ) : (
              <div
                className="rounded-md p-3"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                <JsonTreeNode value={parsedJson.data} />
              </div>
            )}
          </div>
        ) : language === 'csv' ? (
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="text-xs tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
                {parsedCsv.rows.length} rows · {parsedCsv.headers.length} columns
              </div>
              <input
                type="text"
                value={csvFilter}
                onChange={(e) => setCsvFilter(e.target.value)}
                placeholder="Filter rows..."
                className="rounded px-2.5 py-1 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>
            <div
              className="overflow-auto rounded-md"
              style={{ border: '1px solid var(--ide-border)' }}
            >
              <table className="w-full border-collapse text-left font-mono text-xs">
                <thead>
                  <tr style={{ backgroundColor: 'var(--ide-surface)' }}>
                    <th
                      className="px-2.5 py-2 text-right tabular-nums"
                      style={{
                        color: 'var(--ide-text-muted)',
                        borderBottom: '1px solid var(--ide-border)',
                      }}
                    >
                      #
                    </th>
                    {parsedCsv.headers.map((h, i) => (
                      <th
                        key={i}
                        className="px-3 py-2 font-semibold"
                        style={{ borderBottom: '1px solid var(--ide-border)' }}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {parsedCsv.rows
                    .filter((row) =>
                      csvFilter
                        ? row.some((c) => c.toLowerCase().includes(csvFilter.toLowerCase()))
                        : true
                    )
                    .map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        style={{
                          borderTop: rIdx > 0 ? '1px solid var(--ide-border)' : undefined,
                        }}
                      >
                        <td
                          className="px-2.5 py-1.5 text-right tabular-nums"
                          style={{ color: 'var(--ide-text-muted)' }}
                        >
                          {rIdx + 1}
                        </td>
                        {row.map((cell, cIdx) => (
                          <td key={cIdx} className="px-3 py-1.5 tabular-nums">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-4 space-y-5">
            {(language === 'python' || language === 'javascript' || language === 'shell') && (
              <section className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold">Execution Output</span>
                  {runOutput && runOutput.path === activePath && (
                    <span className="tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
                      Exit {runOutput.exitCode} · {runOutput.durationMs} ms
                    </span>
                  )}
                </div>

                {!runOutput || runOutput.path !== activePath ? (
                  <div
                    className="rounded-md p-4 text-xs flex items-center justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--ide-surface)',
                      border: '1px solid var(--ide-border)',
                    }}
                  >
                    <span style={{ color: 'var(--ide-text-muted)' }}>
                      Run <span className="font-mono">{activePath}</span> to inspect live stdout and stderr.
                    </span>
                    <button
                      type="button"
                      onClick={onRunActive}
                      className="rounded px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                      style={{
                        backgroundColor: 'var(--ide-accent)',
                        color: 'var(--ide-accent-fg)',
                      }}
                    >
                      Run Now
                    </button>
                  </div>
                ) : (
                  <div
                    className="rounded-md p-3 font-mono text-xs space-y-2"
                    style={{
                      backgroundColor: 'var(--ide-surface)',
                      border: '1px solid var(--ide-border)',
                    }}
                  >
                    {runOutput.stdout && (
                      <pre className="whitespace-pre-wrap break-words leading-5">
                        {runOutput.stdout}
                      </pre>
                    )}
                    {runOutput.stderr && (
                      <pre
                        className="whitespace-pre-wrap break-words leading-5"
                        style={{ color: 'var(--ide-error)' }}
                      >
                        {runOutput.stderr}
                      </pre>
                    )}
                    {!runOutput.stdout && !runOutput.stderr && (
                      <span style={{ color: 'var(--ide-text-muted)' }}>
                        Process exited with no output.
                      </span>
                    )}
                  </div>
                )}
              </section>
            )}

            <section className="space-y-2">
              <div className="text-xs font-semibold">File Overview</div>
              <div
                className="grid grid-cols-3 gap-3 rounded-md p-3 text-xs"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                <div>
                  <div style={{ color: 'var(--ide-text-muted)' }}>Language</div>
                  <div className="mt-0.5 font-mono font-medium">{getLanguageLabel(language)}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ide-text-muted)' }}>Lines</div>
                  <div className="mt-0.5 font-mono font-medium tabular-nums">{linesCount}</div>
                </div>
                <div>
                  <div style={{ color: 'var(--ide-text-muted)' }}>Size</div>
                  <div className="mt-0.5 font-mono font-medium tabular-nums">{byteCount} B</div>
                </div>
              </div>
            </section>

            {allSymbols.length > 0 && (
              <section className="space-y-2">
                <div className="text-xs font-semibold">
                  Symbol Outline ({allSymbols.length})
                </div>
                <div
                  className="divide-y rounded-md"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  {allSymbols.map((sym, idx) => (
                    <button
                      key={`${sym.name}-${sym.line}-${idx}`}
                      type="button"
                      onClick={() => onJumpToLine(sym.line)}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:opacity-80"
                      style={{
                        borderTop: idx > 0 ? '1px solid var(--ide-border)' : undefined,
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="font-mono text-[11px] shrink-0"
                          style={{ color: 'var(--ide-accent)' }}
                        >
                          {sym.kind}
                        </span>
                        <span className="truncate font-mono">{sym.name}</span>
                      </div>
                      <span
                        className="font-mono text-[11px] tabular-nums shrink-0"
                        style={{ color: 'var(--ide-text-muted)' }}
                      >
                        L{sym.line}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            )}

            {inspectorSections.length > 0 && (
              <PluginInspectorBlock sections={inspectorSections} />
            )}

            {language !== 'python' && language !== 'javascript' && language !== 'shell' && (
              <section className="space-y-2">
                <div className="text-xs font-semibold">Rendered File Snapshot</div>
                <pre
                  className="overflow-x-auto rounded-md p-3 font-mono text-xs leading-5"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  <code>{content}</code>
                </pre>
              </section>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function PluginInspectorBlock({ sections }: { sections: PluginEvaluationResult[] }) {
  return (
    <div className="space-y-4">
      {sections.map((sec, idx) => (
        <section key={idx} className="space-y-2">
          <div className="text-xs font-semibold">{sec.inspectorTitle ?? 'Plugin Inspector'}</div>
          <div
            className="grid grid-cols-2 gap-2 rounded-md p-3 text-xs"
            style={{
              backgroundColor: 'var(--ide-surface)',
              border: '1px solid var(--ide-border)',
            }}
          >
            {sec.inspectorItems?.map((item, itemIdx) => (
              <div key={itemIdx} className="flex items-center justify-between gap-2 min-w-0">
                <div className="flex items-center gap-2 min-w-0">
                  {item.swatch && (
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-sm"
                      style={{
                        backgroundColor: item.swatch,
                        border: '1px solid var(--ide-border)',
                      }}
                    />
                  )}
                  <span className="truncate" style={{ color: 'var(--ide-text-muted)' }}>
                    {item.label}
                  </span>
                </div>
                <span className="font-mono truncate">{item.value}</span>
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
