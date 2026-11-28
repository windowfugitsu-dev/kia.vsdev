import { useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  Pencil,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TreeNode } from '../types/ide';

interface ExplorerSidebarProps {
  tree: TreeNode[];
  activePath: string;
  dirtyPaths: Set<string>;
  onSelectFile: (path: string) => void;
  onCreateNode: (path: string, type: 'file' | 'folder', content?: string) => Promise<void>;
  onRenameNode: (oldPath: string, newPath: string) => Promise<void>;
  onDeleteNode: (path: string) => Promise<void>;
  onDeleteProject: () => Promise<void>;
}

export function ExplorerSidebar({
  tree,
  activePath,
  dirtyPaths,
  onSelectFile,
  onCreateNode,
  onRenameNode,
  onDeleteNode,
  onDeleteProject,
}: ExplorerSidebarProps) {
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set(['src']));
  const [creating, setCreating] = useState<{ type: 'file' | 'folder'; parent: string } | null>(null);
  const [newName, setNewName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [confirmDeleteProject, setConfirmDeleteProject] = useState(false);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const toggleFolder = (path: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creating || !newName.trim()) return;
    const targetPath = creating.parent ? `${creating.parent}/${newName.trim()}` : newName.trim();
    await onCreateNode(targetPath, creating.type);
    if (creating.parent) {
      setExpanded((prev) => new Set(prev).add(creating.parent));
    }
    setCreating(null);
    setNewName('');
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingPath || !renameValue.trim()) {
      setRenamingPath(null);
      return;
    }
    const dir = renamingPath.includes('/')
      ? renamingPath.slice(0, renamingPath.lastIndexOf('/'))
      : '';
    const nextPath = dir ? `${dir}/${renameValue.trim()}` : renameValue.trim();
    if (nextPath !== renamingPath) {
      await onRenameNode(renamingPath, nextPath);
    }
    setRenamingPath(null);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    for (const file of Array.from(fileList)) {
      const text = await file.text();
      await onCreateNode(file.name, 'file', text);
    }
    e.target.value = '';
  };

  const renderNode = (node: TreeNode, depth: number) => {
    const isFolder = node.type === 'folder';
    const isOpen = expanded.has(node.path);
    const isActive = node.path === activePath;
    const isDirty = dirtyPaths.has(node.path);

    if (renamingPath === node.path) {
      return (
        <form
          key={node.path}
          onSubmit={handleRenameSubmit}
          className="flex items-center px-2 py-1"
          style={{ paddingLeft: `${depth * 12 + 10}px` }}
        >
          <input
            autoFocus
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            onBlur={() => setRenamingPath(null)}
            className="w-full rounded px-1.5 py-0.5 font-mono text-xs outline-none"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-accent)',
              color: 'var(--ide-text)',
            }}
          />
        </form>
      );
    }

    return (
      <div key={node.path}>
        <div
          className="group flex min-h-[30px] items-center justify-between pr-2 text-xs cursor-pointer select-none"
          style={{
            paddingLeft: `${depth * 12 + 8}px`,
            backgroundColor: isActive ? 'var(--ide-surface-alt)' : 'transparent',
            color: isActive ? 'var(--ide-text)' : 'var(--ide-text-muted)',
          }}
          onClick={() => {
            if (isFolder) toggleFolder(node.path);
            else onSelectFile(node.path);
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0">
            {isFolder ? (
              <>
                {isOpen ? (
                  <ChevronDown className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                )}
                {isOpen ? (
                  <FolderOpen className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                ) : (
                  <Folder className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />
                )}
              </>
            ) : (
              <>
                <span className="w-3.5 shrink-0" />
                <FileCode2 className="h-3.5 w-3.5 shrink-0" />
              </>
            )}
            <span
              className="truncate font-mono text-[12px]"
              style={{ color: isActive ? 'var(--ide-text)' : undefined }}
            >
              {node.name}
            </span>
            {isDirty && (
              <span className="text-[11px] font-semibold" style={{ color: 'var(--ide-warning)' }}>
                *
              </span>
            )}
          </div>

          <div
            className="flex md:hidden md:group-hover:flex items-center gap-1 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            {isFolder && (
              <button
                type="button"
                title="New File Inside"
                onClick={() => {
                  setCreating({ type: 'file', parent: node.path });
                  setNewName('');
                  setExpanded((prev) => new Set(prev).add(node.path));
                }}
                className="rounded p-1 hover:opacity-80"
              >
                <FilePlus2 className="h-3 w-3" />
              </button>
            )}
            <button
              type="button"
              title="Rename"
              onClick={() => {
                setRenamingPath(node.path);
                setRenameValue(node.name);
              }}
              className="rounded p-1 hover:opacity-80"
            >
              <Pencil className="h-3 w-3" />
            </button>
            <button
              type="button"
              title="Delete"
              onClick={() => onDeleteNode(node.path)}
              className="rounded p-1 hover:opacity-80"
              style={{ color: 'var(--ide-error)' }}
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </div>
        </div>

        {isFolder && isOpen && node.children?.map((child) => renderNode(child, depth + 1))}
      </div>
    );
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Project Files</span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="New File"
            onClick={() => {
              setCreating({ type: 'file', parent: '' });
              setNewName('');
            }}
            className="rounded p-1 hover:opacity-80"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <FilePlus2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="New Folder"
            onClick={() => {
              setCreating({ type: 'folder', parent: '' });
              setNewName('');
            }}
            className="rounded p-1 hover:opacity-80"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <FolderPlus className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            title="Upload Local File"
            onClick={() => uploadInputRef.current?.click()}
            className="rounded p-1 hover:opacity-80"
            style={{ color: 'var(--ide-text-muted)' }}
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>
      </div>

      {creating && (
        <form
          onSubmit={handleCreateSubmit}
          className="p-2.5 text-xs space-y-1.5"
          style={{ borderBottom: '1px solid var(--ide-border)' }}
        >
          <div style={{ color: 'var(--ide-text-muted)' }}>
            New {creating.type} {creating.parent ? `in ${creating.parent}/` : 'at root'}
          </div>
          <div className="flex gap-1.5">
            <input
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={creating.type === 'file' ? 'index.html' : 'src'}
              className="w-full rounded px-2 py-1 font-mono text-xs outline-none"
              style={{
                backgroundColor: 'var(--ide-bg)',
                border: '1px solid var(--ide-accent)',
                color: 'var(--ide-text)',
              }}
            />
            <button
              type="submit"
              className="rounded px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0"
              style={{
                backgroundColor: 'var(--ide-accent)',
                color: 'var(--ide-accent-fg)',
              }}
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setCreating(null)}
              className="rounded px-2 py-1 text-xs whitespace-nowrap shrink-0"
              style={{ border: '1px solid var(--ide-border)' }}
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      <div className="flex-1 overflow-y-auto py-1">
        {tree.length === 0 ? (
          <div className="p-4 space-y-3 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
            <p className="leading-relaxed">
              Empty project workspace. Create a file, upload files, or clone from GitHub / GitLab.
            </p>
            <button
              type="button"
              onClick={() => {
                setCreating({ type: 'file', parent: '' });
                setNewName('index.html');
              }}
              className="w-full rounded py-1.5 text-xs font-medium"
              style={{
                backgroundColor: 'var(--ide-accent)',
                color: 'var(--ide-accent-fg)',
              }}
            >
              Create First File
            </button>
          </div>
        ) : (
          tree.map((node) => renderNode(node, 0))
        )}
      </div>

      <div
        className="shrink-0 p-2.5 text-xs"
        style={{ borderTop: '1px solid var(--ide-border)' }}
      >
        {confirmDeleteProject ? (
          <div className="flex items-center justify-between gap-2">
            <span style={{ color: 'var(--ide-error)' }}>Delete all files?</span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={async () => {
                  await onDeleteProject();
                  setConfirmDeleteProject(false);
                }}
                className="rounded px-2 py-1 text-[11px] font-medium"
                style={{ backgroundColor: 'var(--ide-error)', color: '#ffffff' }}
              >
                Delete
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteProject(false)}
                className="rounded px-2 py-1 text-[11px]"
                style={{ border: '1px solid var(--ide-border)' }}
              >
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            disabled={tree.length === 0}
            onClick={() => setConfirmDeleteProject(true)}
            className="flex w-full items-center justify-center gap-1.5 rounded py-1.5 text-xs transition-opacity hover:opacity-85 disabled:opacity-40"
            style={{
              border: '1px solid var(--ide-border)',
              color: 'var(--ide-error)',
            }}
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Delete Project</span>
          </button>
        )}
      </div>
    </div>
  );
}
