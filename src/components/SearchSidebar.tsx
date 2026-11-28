import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';

interface SearchResult {
  path: string;
  line: number;
  column: number;
  text: string;
}

interface SearchSidebarProps {
  onJumpToMatch: (path: string, line: number) => void;
}

export function SearchSidebar({ onJumpToMatch }: SearchSidebarProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setResults([]);
      return;
    }

    const timer = window.setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await res.json()) as { results?: SearchResult[] };
        setResults(data.results ?? []);
      } finally {
        setLoading(false);
      }
    }, 180);

    return () => window.clearTimeout(timer);
  }, [query]);

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Search</span>
        {results.length > 0 && (
          <span className="font-mono font-normal tabular-nums" style={{ color: 'var(--ide-text-muted)' }}>
            {results.length} hits
          </span>
        )}
      </div>

      <div className="p-2.5" style={{ borderBottom: '1px solid var(--ide-border)' }}>
        <div
          className="flex items-center gap-2 rounded px-2.5 py-1.5"
          style={{
            backgroundColor: 'var(--ide-bg)',
            border: '1px solid var(--ide-border)',
          }}
        >
          <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-text-muted)' }} />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all files..."
            className="w-full bg-transparent text-xs outline-none"
            style={{ color: 'var(--ide-text)' }}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        {!query.trim() ? (
          <div className="p-4 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
            Type a symbol, string, or identifier to search across the workspace.
          </div>
        ) : loading ? (
          <div className="p-4 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
            Searching workspace...
          </div>
        ) : results.length === 0 ? (
          <div className="p-4 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
            No matches found for "{query}".
          </div>
        ) : (
          <div className="divide-y" style={{ borderColor: 'var(--ide-border)' }}>
            {results.map((item, idx) => (
              <button
                key={`${item.path}-${item.line}-${idx}`}
                type="button"
                onClick={() => onJumpToMatch(item.path, item.line)}
                className="flex w-full flex-col gap-0.5 px-3 py-2 text-left text-xs hover:opacity-85"
                style={{
                  borderTop: idx > 0 ? '1px solid var(--ide-border)' : undefined,
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-mono font-medium" style={{ color: 'var(--ide-accent)' }}>
                    {item.path}
                  </span>
                  <span className="font-mono text-[11px] tabular-nums shrink-0" style={{ color: 'var(--ide-text-muted)' }}>
                    L{item.line}:{item.column}
                  </span>
                </div>
                <div className="truncate font-mono text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                  {item.text}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
