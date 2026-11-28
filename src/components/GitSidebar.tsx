import { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Check,
  Download,
  FileDiff,
  GitBranch,
  GitCommitHorizontal,
  Link2,
  Minus,
  Plus,
  RefreshCw,
  Undo2,
} from 'lucide-react';
import type { GitStatusData } from '../types/ide';

interface GitSidebarProps {
  git: GitStatusData;
  onRefresh: () => Promise<void>;
  onStage: (path: string) => Promise<void>;
  onStageAll: () => Promise<void>;
  onUnstage: (path: string) => Promise<void>;
  onDiscard: (path: string) => Promise<void>;
  onCommit: (message: string) => Promise<void>;
  onSwitchBranch: (name: string, create: boolean) => Promise<void>;
  onViewDiff: (path: string, staged: boolean) => Promise<void>;
  onCloneRepo: (url: string, token: string) => Promise<void>;
  onSetRemote: (name: string, url: string) => Promise<void>;
  onPull: (remote: string, branch: string, token: string) => Promise<void>;
  onPush: (remote: string, branch: string, token: string) => Promise<void>;
}

const PROVIDER_HINTS = {
  github: 'https://github.com/username/repository.git',
  gitlab: 'https://gitlab.com/username/repository.git',
  bitbucket: 'https://bitbucket.org/username/repository.git',
  custom: 'https://git.example.com/org/repository.git',
} as const;

export function GitSidebar({
  git,
  onRefresh,
  onStage,
  onStageAll,
  onUnstage,
  onDiscard,
  onCommit,
  onSwitchBranch,
  onViewDiff,
  onCloneRepo,
  onSetRemote,
  onPull,
  onPush,
}: GitSidebarProps) {
  const [commitMsg, setCommitMsg] = useState('');
  const [newBranch, setNewBranch] = useState('');
  const [showBranchInput, setShowBranchInput] = useState(false);

  const [provider, setProvider] = useState<'github' | 'gitlab' | 'bitbucket' | 'custom'>('github');
  const [repoUrl, setRepoUrl] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [remoteStatus, setRemoteStatus] = useState<string | null>(null);

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const stagedChanges = git.changes.filter((c) => c.staged);
  const unstagedChanges = git.changes.filter((c) => !c.staged || c.worktreeStatus !== ' ');

  const handleCommit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commitMsg.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await onCommit(commitMsg.trim());
      setCommitMsg('');
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleCreateBranch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBranch.trim()) return;
    setErrorMsg(null);
    try {
      await onSwitchBranch(newBranch.trim(), true);
      setNewBranch('');
      setShowBranchInput(false);
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const runRemoteAction = async (fn: () => Promise<void>, successText: string) => {
    setBusy(true);
    setErrorMsg(null);
    setRemoteStatus(null);
    try {
      await fn();
      setRemoteStatus(successText);
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Git · GitHub · GitLab</span>
        <button
          type="button"
          title="Refresh Git Status"
          onClick={() => onRefresh()}
          className="rounded p-1 hover:opacity-80"
          style={{ color: 'var(--ide-text-muted)' }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-4 text-xs">
        {/* Remote Providers: GitHub / GitLab / Bitbucket / Custom Git */}
        <section
          className="rounded-md p-2.5 space-y-2.5"
          style={{
            backgroundColor: 'var(--ide-bg)',
            border: '1px solid var(--ide-border)',
          }}
        >
          <div className="flex items-center justify-between">
            <span className="font-semibold">Connect Repository</span>
            <span className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
              GitHub / GitLab / Git
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {(['github', 'gitlab', 'bitbucket', 'custom'] as const).map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setProvider(p)}
                className="rounded py-1 text-[11px] font-medium capitalize"
                style={{
                  backgroundColor:
                    provider === p ? 'var(--ide-accent)' : 'var(--ide-surface)',
                  color: provider === p ? 'var(--ide-accent-fg)' : 'var(--ide-text-muted)',
                  border: '1px solid var(--ide-border)',
                }}
              >
                {p}
              </button>
            ))}
          </div>

          <input
            type="url"
            value={repoUrl}
            onChange={(e) => setRepoUrl(e.target.value)}
            placeholder={PROVIDER_HINTS[provider]}
            className="w-full rounded px-2 py-1.5 font-mono text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              border: '1px solid var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />

          <input
            type="password"
            value={accessToken}
            onChange={(e) => setAccessToken(e.target.value)}
            placeholder="Personal Access Token (optional, memory only)"
            className="w-full rounded px-2 py-1.5 font-mono text-[11px] outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              border: '1px solid var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />

          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={busy || !repoUrl.trim()}
              onClick={() =>
                runRemoteAction(
                  () => onCloneRepo(repoUrl.trim(), accessToken),
                  'Cloned repository into workspace'
                )
              }
              className="flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-semibold disabled:opacity-45"
              style={{
                backgroundColor: 'var(--ide-accent)',
                color: 'var(--ide-accent-fg)',
              }}
            >
              <Download className="h-3 w-3" />
              <span>Clone Repo</span>
            </button>
            <button
              type="button"
              disabled={busy || !repoUrl.trim()}
              onClick={() =>
                runRemoteAction(
                  () => onSetRemote('origin', repoUrl.trim()),
                  'Linked origin remote'
                )
              }
              className="flex items-center justify-center gap-1 rounded py-1.5 text-[11px] font-medium disabled:opacity-45"
              style={{ border: '1px solid var(--ide-border)' }}
            >
              <Link2 className="h-3 w-3" />
              <span>Link Origin</span>
            </button>
          </div>

          {git.remotes.length > 0 && (
            <div className="space-y-1.5 pt-1" style={{ borderTop: '1px solid var(--ide-border)' }}>
              {git.remotes.map((r) => (
                <div key={r.name} className="truncate font-mono text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                  {r.name}: {r.url}
                </div>
              ))}
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runRemoteAction(
                      () => onPull('origin', git.branch, accessToken),
                      `Pulled origin/${git.branch}`
                    )
                  }
                  className="flex items-center justify-center gap-1 rounded py-1 text-[11px]"
                  style={{ border: '1px solid var(--ide-border)' }}
                >
                  <ArrowDownToLine className="h-3 w-3" />
                  <span>Pull</span>
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    runRemoteAction(
                      () => onPush('origin', git.branch, accessToken),
                      `Pushed origin/${git.branch}`
                    )
                  }
                  className="flex items-center justify-center gap-1 rounded py-1 text-[11px]"
                  style={{ border: '1px solid var(--ide-border)' }}
                >
                  <ArrowUpFromLine className="h-3 w-3" />
                  <span>Push</span>
                </button>
              </div>
            </div>
          )}

          {remoteStatus && (
            <div className="text-[11px]" style={{ color: 'var(--ide-success)' }}>
              {remoteStatus}
            </div>
          )}
        </section>

        {/* Branch Switcher */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 font-medium">
              <GitBranch className="h-3.5 w-3.5" style={{ color: 'var(--ide-accent)' }} />
              <select
                value={git.branch}
                onChange={(e) => onSwitchBranch(e.target.value, false)}
                className="rounded bg-transparent font-mono text-xs outline-none"
                style={{ color: 'var(--ide-text)' }}
              >
                {(git.branches.length > 0 ? git.branches : [git.branch]).map((b) => (
                  <option key={b} value={b} style={{ backgroundColor: 'var(--ide-surface)' }}>
                    {b}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setShowBranchInput((v) => !v)}
              className="rounded px-2 py-0.5 text-[11px] whitespace-nowrap shrink-0"
              style={{ border: '1px solid var(--ide-border)', color: 'var(--ide-text-muted)' }}
            >
              New Branch
            </button>
          </div>

          {showBranchInput && (
            <form onSubmit={handleCreateBranch} className="flex gap-1.5">
              <input
                value={newBranch}
                onChange={(e) => setNewBranch(e.target.value)}
                placeholder="feat/new-feature"
                className="w-full rounded px-2 py-1 font-mono text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ide-bg)',
                  border: '1px solid var(--ide-accent)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="submit"
                className="rounded px-2 py-1 text-xs font-medium shrink-0"
                style={{ backgroundColor: 'var(--ide-accent)', color: 'var(--ide-accent-fg)' }}
              >
                Create
              </button>
            </form>
          )}
        </div>

        {/* Commit Box */}
        <form onSubmit={handleCommit} className="space-y-2">
          <textarea
            rows={2}
            value={commitMsg}
            onChange={(e) => setCommitMsg(e.target.value)}
            placeholder="Commit message (stage changes first)..."
            className="w-full resize-none rounded p-2 text-xs outline-none"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
          {errorMsg && (
            <div className="text-[11px]" style={{ color: 'var(--ide-error)' }}>
              {errorMsg}
            </div>
          )}
          <div className="flex gap-1.5">
            <button
              type="submit"
              disabled={busy || !commitMsg.trim() || stagedChanges.length === 0}
              className="flex flex-1 items-center justify-center gap-1.5 rounded py-1.5 text-xs font-semibold disabled:opacity-50"
              style={{
                backgroundColor: 'var(--ide-accent)',
                color: 'var(--ide-accent-fg)',
              }}
            >
              <Check className="h-3.5 w-3.5" />
              <span>Commit ({stagedChanges.length})</span>
            </button>
            {unstagedChanges.length > 0 && (
              <button
                type="button"
                onClick={onStageAll}
                className="rounded px-2.5 py-1.5 text-xs whitespace-nowrap shrink-0"
                style={{ border: '1px solid var(--ide-border)' }}
              >
                Stage All
              </button>
            )}
          </div>
        </form>

        {/* Staged Changes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-medium" style={{ color: 'var(--ide-text-muted)' }}>
            <span>Staged Changes</span>
            <span className="font-mono tabular-nums">{stagedChanges.length}</span>
          </div>
          {stagedChanges.length === 0 ? (
            <div className="py-1 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
              No staged changes.
            </div>
          ) : (
            stagedChanges.map((item) => (
              <div
                key={`staged-${item.path}`}
                className="group flex items-center justify-between gap-2 rounded px-2 py-1"
                style={{ backgroundColor: 'var(--ide-bg)' }}
              >
                <button
                  type="button"
                  onClick={() => onViewDiff(item.path, true)}
                  className="flex items-center gap-1.5 min-w-0 text-left hover:underline"
                >
                  <span className="font-mono font-semibold shrink-0" style={{ color: 'var(--ide-success)' }}>
                    {item.indexStatus === '?' ? 'A' : item.indexStatus}
                  </span>
                  <span className="truncate font-mono">{item.path}</span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="View Diff"
                    onClick={() => onViewDiff(item.path, true)}
                    className="rounded p-0.5 hover:opacity-80"
                  >
                    <FileDiff className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Unstage"
                    onClick={() => onUnstage(item.path)}
                    className="rounded p-0.5 hover:opacity-80"
                  >
                    <Minus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Working Tree Changes */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between font-medium" style={{ color: 'var(--ide-text-muted)' }}>
            <span>Changes</span>
            <span className="font-mono tabular-nums">{unstagedChanges.length}</span>
          </div>
          {unstagedChanges.length === 0 ? (
            <div className="py-1 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
              Working tree clean.
            </div>
          ) : (
            unstagedChanges.map((item) => (
              <div
                key={`unstaged-${item.path}`}
                className="group flex items-center justify-between gap-2 rounded px-2 py-1"
                style={{ backgroundColor: 'var(--ide-bg)' }}
              >
                <button
                  type="button"
                  onClick={() => onViewDiff(item.path, false)}
                  className="flex items-center gap-1.5 min-w-0 text-left hover:underline"
                >
                  <span
                    className="font-mono font-semibold shrink-0"
                    style={{
                      color: item.untracked ? 'var(--ide-success)' : 'var(--ide-warning)',
                    }}
                  >
                    {item.untracked ? 'U' : item.worktreeStatus}
                  </span>
                  <span className="truncate font-mono">{item.path}</span>
                </button>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    title="View Diff"
                    onClick={() => onViewDiff(item.path, false)}
                    className="rounded p-0.5 hover:opacity-80"
                  >
                    <FileDiff className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Discard Changes"
                    onClick={() => onDiscard(item.path)}
                    className="rounded p-0.5 hover:opacity-80"
                    style={{ color: 'var(--ide-error)' }}
                  >
                    <Undo2 className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Stage File"
                    onClick={() => onStage(item.path)}
                    className="rounded p-0.5 hover:opacity-80"
                    style={{ color: 'var(--ide-success)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Commit History */}
        {git.commits.length > 0 && (
          <div className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--ide-border)' }}>
            <div className="font-medium" style={{ color: 'var(--ide-text-muted)' }}>
              Recent Commits
            </div>
            <div className="space-y-2">
              {git.commits.map((c) => (
                <div
                  key={c.hash}
                  className="rounded p-2 space-y-0.5"
                  style={{
                    backgroundColor: 'var(--ide-bg)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  <div className="flex items-center gap-1.5 min-w-0">
                    <GitCommitHorizontal className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                    <span className="truncate font-medium">{c.message}</span>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                    <span className="font-mono">{c.shortHash}</span>
                    <span>·</span>
                    <span>{c.date}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
