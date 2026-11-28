import express from 'express';
import type { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import fs from 'fs';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT) || 3000;
const WORKSPACE_ROOT = '/tmp/kira-workspace';

function resolveWorkspacePath(relPath: string): string {
  if (typeof relPath !== 'string' || relPath.includes('\0')) {
    throw new Error('Invalid file path');
  }
  const cleaned = relPath.replace(/^\/+/, '');
  const resolved = path.resolve(WORKSPACE_ROOT, cleaned);
  if (resolved !== WORKSPACE_ROOT && !resolved.startsWith(WORKSPACE_ROOT + path.sep)) {
    throw new Error('Path escapes workspace boundary');
  }
  return resolved;
}

async function runGit(
  args: string[],
  token?: string
): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  const finalArgs = [...args];
  if (token && token.trim()) {
    const basic = Buffer.from(`x-access-token:${token.trim()}`, 'utf8').toString('base64');
    finalArgs.unshift('-c', `http.extraHeader=Authorization: Basic ${basic}`);
  }
  try {
    const { stdout, stderr } = await execFileAsync('git', finalArgs, {
      cwd: WORKSPACE_ROOT,
      timeout: 30000,
      maxBuffer: 4 * 1024 * 1024,
      env: {
        ...process.env,
        GIT_TERMINAL_PROMPT: '0',
      },
    });
    return { stdout, stderr, exitCode: 0 };
  } catch (err: unknown) {
    const e = err as { stdout?: string; stderr?: string; code?: number; message?: string };
    return {
      stdout: e.stdout ?? '',
      stderr: e.stderr ?? e.message ?? 'Git command failed',
      exitCode: typeof e.code === 'number' ? e.code : 1,
    };
  }
}

async function ensureWorkspaceInitialized(wipe = false): Promise<void> {
  if (wipe && fs.existsSync(WORKSPACE_ROOT)) {
    fs.rmSync(WORKSPACE_ROOT, { recursive: true, force: true });
  }
  fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });
  if (!fs.existsSync(path.join(WORKSPACE_ROOT, '.git'))) {
    await runGit(['init', '-b', 'main']);
    await runGit(['config', 'user.name', 'Kira Developer']);
    await runGit(['config', 'user.email', 'dev@kira.local']);
  }
}

function validateGitUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('-')) {
    throw new Error('Invalid repository URL');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Repository URL must be a valid https:// or http:// URL');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new Error('Only https:// and http:// Git URLs are allowed');
  }
  const host = parsed.hostname.toLowerCase();
  if (
    host === '169.254.169.254' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private or metadata network hosts are blocked');
  }
  return parsed.toString();
}

function validateAiEndpointUrl(rawUrl: string): URL {
  const trimmed = rawUrl.trim();
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('AI endpoint must be a valid URL');
  }
  const host = parsed.hostname.toLowerCase();
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (parsed.protocol !== 'https:' && !(parsed.protocol === 'http:' && isLoopback)) {
    throw new Error('AI endpoint must use https:// (or http://localhost for local models)');
  }
  if (
    host === '169.254.169.254' ||
    host.startsWith('10.') ||
    host.startsWith('192.168.') ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  ) {
    throw new Error('Private or metadata network endpoints are blocked');
  }
  return parsed;
}

interface TreeNode {
  name: string;
  path: string;
  type: 'file' | 'folder';
  children?: TreeNode[];
}

interface WorkspaceFileRecord {
  path: string;
  content: string;
  size: number;
  updatedAt: number;
  binary: boolean;
}

function isLikelyBinary(buf: Buffer): boolean {
  const sampleLen = Math.min(buf.length, 512);
  for (let i = 0; i < sampleLen; i++) {
    if (buf[i] === 0) return true;
  }
  return false;
}

function scanWorkspace(): { tree: TreeNode[]; files: Record<string, WorkspaceFileRecord> } {
  const files: Record<string, WorkspaceFileRecord> = {};

  function walk(dir: string, relBase: string): TreeNode[] {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    entries.sort((a, b) => {
      if (a.isDirectory() && !b.isDirectory()) return -1;
      if (!a.isDirectory() && b.isDirectory()) return 1;
      return a.name.localeCompare(b.name);
    });

    const nodes: TreeNode[] = [];
    for (const entry of entries) {
      if (entry.name === '.git' || entry.name === '__pycache__') {
        continue;
      }
      const relPath = relBase ? `${relBase}/${entry.name}` : entry.name;
      const absPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        // Keep node_modules visible as folder entry without scanning thousands of files into memory
        if (entry.name === 'node_modules') {
          nodes.push({
            name: entry.name,
            path: relPath,
            type: 'folder',
            children: [],
          });
          continue;
        }
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'folder',
          children: walk(absPath, relPath),
        });
      } else if (entry.isFile()) {
        const stat = fs.statSync(absPath);
        const rawBuf = fs.readFileSync(absPath);
        const binary = isLikelyBinary(rawBuf);
        files[relPath] = {
          path: relPath,
          content: binary ? rawBuf.toString('base64') : rawBuf.toString('utf8'),
          size: stat.size,
          updatedAt: stat.mtimeMs,
          binary,
        };
        nodes.push({
          name: entry.name,
          path: relPath,
          type: 'file',
        });
      }
    }
    return nodes;
  }

  const tree = fs.existsSync(WORKSPACE_ROOT) ? walk(WORKSPACE_ROOT, '') : [];
  return { tree, files };
}

function parseCommandArgs(input: string): string[] {
  const args: string[] = [];
  let current = '';
  let quote: '"' | "'" | null = null;
  let escape = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (escape) {
      current += ch;
      escape = false;
      continue;
    }
    if (ch === '\\' && quote !== "'") {
      escape = true;
      continue;
    }
    if (quote) {
      if (ch === quote) {
        quote = null;
      } else {
        current += ch;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        args.push(current);
        current = '';
      }
      continue;
    }
    current += ch;
  }
  if (quote) {
    throw new Error('Unterminated quote in command');
  }
  if (current.length > 0) {
    args.push(current);
  }
  return args;
}

function assertWorkspaceSafeArgs(args: string[]): void {
  for (const arg of args) {
    if (arg.startsWith('-')) continue;
    if (arg.startsWith('/') || arg.includes('..')) {
      if (arg.startsWith('/')) {
        const normalized = path.resolve(arg);
        if (normalized !== WORKSPACE_ROOT && !normalized.startsWith(WORKSPACE_ROOT + path.sep)) {
          throw new Error(`Access outside workspace is restricted: ${arg}`);
        }
      } else {
        resolveWorkspacePath(arg);
      }
    }
  }
}

async function startServer() {
  await ensureWorkspaceInitialized(false);

  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Localhost Live Server preview endpoint serving workspace files over HTTP
  app.use('/preview', (req: Request, res: Response, next) => {
    res.setHeader('Cache-Control', 'no-store');
    if (req.path === '/' && !fs.existsSync(path.join(WORKSPACE_ROOT, 'index.html'))) {
      res.status(200).send(`<!doctype html>
<html>
<head><meta charset="utf-8"><title>Kira Localhost Preview</title>
<style>body{font-family:system-ui,sans-serif;margin:0;padding:40px;background:#fff;color:#0f172a;} .box{max-width:520px;border:1px solid #e2e8f0;border-radius:8px;padding:24px;background:#f8fafc;} h1{font-size:16px;margin:0 0 8px;} p{font-size:13px;color:#64748b;margin:0;line-height:1.5;}</style>
</head>
<body><div class="box"><h1>Localhost Live Server Active</h1><p>Create an <code>index.html</code> file in your workspace or select an HTML file to preview it here on localhost.</p></div></body>
</html>`);
      return;
    }
    next();
  });
  app.use(
    '/preview',
    express.static(WORKSPACE_ROOT, {
      index: ['index.html'],
      dotfiles: 'deny',
    })
  );

  app.get('/api/files', (_req: Request, res: Response) => {
    try {
      res.json(scanWorkspace());
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/files/write', (req: Request, res: Response) => {
    try {
      const { path: relPath, content } = req.body as { path?: string; content?: string };
      if (!relPath || typeof content !== 'string') {
        res.status(400).json({ error: 'path and content are required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, content, 'utf8');
      res.json({ ok: true, path: relPath, size: Buffer.byteLength(content, 'utf8') });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/files/create', (req: Request, res: Response) => {
    try {
      const { path: relPath, type, content } = req.body as {
        path?: string;
        type?: 'file' | 'folder';
        content?: string;
      };
      if (!relPath || (type !== 'file' && type !== 'folder')) {
        res.status(400).json({ error: 'path and valid type (file|folder) are required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      if (fs.existsSync(absPath)) {
        res.status(409).json({ error: 'Target already exists' });
        return;
      }
      if (type === 'folder') {
        fs.mkdirSync(absPath, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, content ?? '', 'utf8');
      }
      res.json({ ok: true, data: scanWorkspace() });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/files/rename', (req: Request, res: Response) => {
    try {
      const { oldPath, newPath } = req.body as { oldPath?: string; newPath?: string };
      if (!oldPath || !newPath) {
        res.status(400).json({ error: 'oldPath and newPath are required' });
        return;
      }
      const src = resolveWorkspacePath(oldPath);
      const dst = resolveWorkspacePath(newPath);
      if (!fs.existsSync(src)) {
        res.status(404).json({ error: 'Source not found' });
        return;
      }
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.renameSync(src, dst);
      res.json({ ok: true, data: scanWorkspace() });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/files/delete', (req: Request, res: Response) => {
    try {
      const { path: relPath } = req.body as { path?: string };
      if (!relPath) {
        res.status(400).json({ error: 'path is required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      if (absPath === WORKSPACE_ROOT) {
        res.status(403).json({ error: 'Cannot delete workspace root' });
        return;
      }
      if (fs.existsSync(absPath)) {
        fs.rmSync(absPath, { recursive: true, force: true });
      }
      res.json({ ok: true, data: scanWorkspace() });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  // Delete entire project (wipe workspace clean)
  app.post('/api/workspace/delete-all', async (_req: Request, res: Response) => {
    try {
      await ensureWorkspaceInitialized(true);
      res.json({ ok: true, data: scanWorkspace() });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/search', (req: Request, res: Response) => {
    try {
      const query = String(req.query.q ?? '').trim();
      if (!query) {
        res.json({ results: [] });
        return;
      }
      const lowerQuery = query.toLowerCase();
      const { files } = scanWorkspace();
      const results: Array<{ path: string; line: number; column: number; text: string }> = [];

      for (const file of Object.values(files)) {
        if (file.binary) continue;
        const lines = file.content.split('\n');
        for (let idx = 0; idx < lines.length; idx++) {
          const lineText = lines[idx];
          const col = lineText.toLowerCase().indexOf(lowerQuery);
          if (col !== -1) {
            results.push({
              path: file.path,
              line: idx + 1,
              column: col + 1,
              text: lineText.trim().slice(0, 140),
            });
            if (results.length >= 200) break;
          }
        }
        if (results.length >= 200) break;
      }
      res.json({ results });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/run', async (req: Request, res: Response) => {
    const start = performance.now();
    try {
      const { path: relPath, content } = req.body as { path?: string; content?: string };
      if (!relPath) {
        res.status(400).json({ error: 'path is required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      if (typeof content === 'string') {
        fs.mkdirSync(path.dirname(absPath), { recursive: true });
        fs.writeFileSync(absPath, content, 'utf8');
      }

      const ext = path.extname(relPath).toLowerCase();
      let cmd: string | null = null;
      let args: string[] = [];

      if (ext === '.py') {
        cmd = 'python3';
        args = [absPath];
      } else if (ext === '.js' || ext === '.mjs' || ext === '.cjs') {
        cmd = 'node';
        args = [absPath];
      } else if (ext === '.sh') {
        cmd = 'bash';
        args = [absPath];
      } else {
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        res.json({
          stdout: '',
          stderr: `Server execution supports .py, .js, .mjs, and .sh files. Use the live preview panel for ${ext || 'this'} file.`,
          exitCode: 0,
          durationMs,
        });
        return;
      }

      try {
        const { stdout, stderr } = await execFileAsync(cmd, args, {
          cwd: WORKSPACE_ROOT,
          timeout: 10000,
          maxBuffer: 2 * 1024 * 1024,
        });
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        res.json({ stdout, stderr, exitCode: 0, durationMs });
      } catch (execErr: unknown) {
        const e = execErr as { stdout?: string; stderr?: string; code?: number; message?: string };
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        res.json({
          stdout: e.stdout ?? '',
          stderr: e.stderr ?? e.message ?? 'Execution failed',
          exitCode: typeof e.code === 'number' ? e.code : 1,
          durationMs,
        });
      }
    } catch (err) {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      res.status(403).json({ stdout: '', stderr: (err as Error).message, exitCode: 1, durationMs });
    }
  });

  app.post('/api/terminal/exec', async (req: Request, res: Response) => {
    const start = performance.now();
    try {
      const { command } = req.body as { command?: string };
      const raw = (command ?? '').trim();
      if (!raw) {
        res.json({ stdout: '', stderr: '', exitCode: 0, durationMs: 0 });
        return;
      }

      if (/[;&|`$<>]/.test(raw)) {
        res.json({
          stdout: '',
          stderr: 'Shell operators (;, &&, |, `, $, >, <) are disabled. Run single commands directly.',
          exitCode: 2,
          durationMs: 0,
        });
        return;
      }

      const tokens = parseCommandArgs(raw);
      const bin = tokens[0];
      const args = tokens.slice(1);

      if (bin === 'pwd') {
        res.json({ stdout: `${WORKSPACE_ROOT}\n`, stderr: '', exitCode: 0, durationMs: 0.2 });
        return;
      }

      if (bin === 'help') {
        res.json({
          stdout: [
            'Kira Editer Terminal Commands:',
            '  npm install <pkg>    Install npm packages into workspace',
            '  npm init -y          Initialize package.json',
            '  npx <tool>           Run npm package binaries',
            '  python3 <file.py>    Run Python 3 script',
            '  node <file.js>       Run Node.js script',
            '  git <subcommand>     Git CLI (status, clone, remote, pull, push, commit)',
            '  ls / cat / mkdir / touch / rm / mv / cp / grep / find / wc / clear',
            '',
          ].join('\n'),
          stderr: '',
          exitCode: 0,
          durationMs: 0.2,
        });
        return;
      }

      const ALLOWED_BINS = new Set([
        'npm',
        'npx',
        'node',
        'python3',
        'python',
        'pip',
        'pip3',
        'git',
        'ls',
        'cat',
        'head',
        'tail',
        'wc',
        'grep',
        'find',
        'mkdir',
        'touch',
        'rm',
        'mv',
        'cp',
        'echo',
        'which',
        'curl',
      ]);

      if (!ALLOWED_BINS.has(bin)) {
        res.json({
          stdout: '',
          stderr: `Command "${bin}" is not enabled. Type "help" to view available commands.`,
          exitCode: 127,
          durationMs: 0.2,
        });
        return;
      }

      assertWorkspaceSafeArgs(args);
      const resolvedBin = bin === 'python' ? 'python3' : bin;
      const timeoutMs = bin === 'npm' || bin === 'npx' || bin === 'git' ? 45000 : 10000;

      try {
        const { stdout, stderr } = await execFileAsync(resolvedBin, args, {
          cwd: WORKSPACE_ROOT,
          timeout: timeoutMs,
          maxBuffer: 4 * 1024 * 1024,
        });
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        res.json({ stdout, stderr, exitCode: 0, durationMs });
      } catch (execErr: unknown) {
        const e = execErr as {
          stdout?: string;
          stderr?: string;
          code?: number | string;
          message?: string;
        };
        const durationMs = Math.round((performance.now() - start) * 100) / 100;
        const notFound = e.code === 'ENOENT';
        res.json({
          stdout: e.stdout ?? '',
          stderr: notFound
            ? `${resolvedBin}: executable not installed in this Linux container.`
            : (e.stderr ?? e.message ?? 'Command failed'),
          exitCode: typeof e.code === 'number' ? e.code : 1,
          durationMs,
        });
      }
    } catch (err) {
      const durationMs = Math.round((performance.now() - start) * 100) / 100;
      res.json({ stdout: '', stderr: (err as Error).message, exitCode: 1, durationMs });
    }
  });

  // Git endpoints (Local + GitHub / GitLab / Bitbucket / Custom remotes)
  app.get('/api/git/status', async (_req: Request, res: Response) => {
    const branchRes = await runGit(['rev-parse', '--abbrev-ref', 'HEAD']);
    const branchesRes = await runGit(['branch', '--format=%(refname:short)']);
    const statusRes = await runGit(['status', '--porcelain=v1', '-uall']);
    const logRes = await runGit(['log', '-n', '20', '--pretty=format:%H|%h|%an|%ar|%s']);
    const remoteRes = await runGit(['remote', '-v']);

    const changes = statusRes.stdout
      .split('\n')
      .filter((line) => line.length >= 4)
      .map((line) => {
        const indexStatus = line[0];
        const worktreeStatus = line[1];
        const filePath = line.slice(3).trim();
        return {
          path: filePath,
          indexStatus,
          worktreeStatus,
          staged: indexStatus !== ' ' && indexStatus !== '?',
          untracked: indexStatus === '?' && worktreeStatus === '?',
        };
      });

    const commits = logRes.exitCode === 0
      ? logRes.stdout
          .split('\n')
          .filter(Boolean)
          .map((line) => {
            const [hash, shortHash, author, date, ...msgParts] = line.split('|');
            return { hash, shortHash, author, date, message: msgParts.join('|') };
          })
      : [];

    const remoteMap = new Map<string, string>();
    for (const line of remoteRes.stdout.split('\n')) {
      const m = line.match(/^(\S+)\s+(\S+)\s+\(fetch\)/);
      if (m) remoteMap.set(m[1], m[2]);
    }
    const remotes = Array.from(remoteMap.entries()).map(([name, url]) => ({ name, url }));

    res.json({
      branch: branchRes.exitCode === 0 ? branchRes.stdout.trim() || 'main' : 'main',
      branches: branchesRes.stdout.split('\n').map((b) => b.trim()).filter(Boolean),
      changes,
      commits,
      remotes,
    });
  });

  app.post('/api/git/remote', async (req: Request, res: Response) => {
    try {
      const { name, url } = req.body as { name?: string; url?: string };
      const remoteName = (name ?? 'origin').trim();
      if (!/^[a-zA-Z0-9._-]+$/.test(remoteName)) {
        res.status(400).json({ error: 'Invalid remote name' });
        return;
      }
      const safeUrl = validateGitUrl(url ?? '');
      const existing = await runGit(['remote', 'get-url', remoteName]);
      const result =
        existing.exitCode === 0
          ? await runGit(['remote', 'set-url', remoteName, safeUrl])
          : await runGit(['remote', 'add', remoteName, safeUrl]);
      if (result.exitCode !== 0) {
        res.status(400).json({ error: result.stderr || 'Failed to configure remote' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/clone', async (req: Request, res: Response) => {
    try {
      const { url, token } = req.body as { url?: string; token?: string };
      const safeUrl = validateGitUrl(url ?? '');

      // Wipe workspace and clone fresh into WORKSPACE_ROOT
      if (fs.existsSync(WORKSPACE_ROOT)) {
        fs.rmSync(WORKSPACE_ROOT, { recursive: true, force: true });
      }
      fs.mkdirSync(WORKSPACE_ROOT, { recursive: true });

      const result = await runGit(['clone', '--depth', '20', safeUrl, '.'], token);
      if (result.exitCode !== 0) {
        await ensureWorkspaceInitialized(true);
        res.status(400).json({ error: result.stderr || 'Clone failed' });
        return;
      }

      await runGit(['config', 'user.name', 'Kira Developer']);
      await runGit(['config', 'user.email', 'dev@kira.local']);
      res.json({ ok: true, data: scanWorkspace() });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/pull', async (req: Request, res: Response) => {
    const { remote, branch, token } = req.body as {
      remote?: string;
      branch?: string;
      token?: string;
    };
    const r = (remote ?? 'origin').trim();
    const b = (branch ?? 'main').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(r) || !/^[a-zA-Z0-9._/-]+$/.test(b)) {
      res.status(400).json({ error: 'Invalid remote or branch name' });
      return;
    }
    const result = await runGit(['pull', r, b], token);
    if (result.exitCode !== 0) {
      res.status(400).json({ error: result.stderr || result.stdout || 'Pull failed' });
      return;
    }
    res.json({ ok: true, output: result.stdout, data: scanWorkspace() });
  });

  app.post('/api/git/push', async (req: Request, res: Response) => {
    const { remote, branch, token } = req.body as {
      remote?: string;
      branch?: string;
      token?: string;
    };
    const r = (remote ?? 'origin').trim();
    const b = (branch ?? 'main').trim();
    if (!/^[a-zA-Z0-9._-]+$/.test(r) || !/^[a-zA-Z0-9._/-]+$/.test(b)) {
      res.status(400).json({ error: 'Invalid remote or branch name' });
      return;
    }
    const result = await runGit(['push', '-u', r, b], token);
    if (result.exitCode !== 0) {
      res.status(400).json({ error: result.stderr || result.stdout || 'Push failed' });
      return;
    }
    res.json({ ok: true, output: result.stdout || result.stderr });
  });

  app.get('/api/git/diff', async (req: Request, res: Response) => {
    try {
      const relPath = String(req.query.path ?? '');
      const staged = req.query.staged === 'true';
      if (!relPath) {
        res.status(400).json({ error: 'path is required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      const args = staged ? ['diff', '--cached', '--', relPath] : ['diff', '--', relPath];
      const diffRes = await runGit(args);

      if (!diffRes.stdout.trim() && fs.existsSync(absPath)) {
        const statusRes = await runGit(['status', '--porcelain=v1', '--', relPath]);
        if (statusRes.stdout.startsWith('??')) {
          const content = fs.readFileSync(absPath, 'utf8');
          const lines = content.split('\n').map((l) => `+${l}`).join('\n');
          res.json({
            diff: `--- /dev/null\n+++ b/${relPath}\n@@ -0,0 +1,${content.split('\n').length} @@\n${lines}`,
          });
          return;
        }
      }
      res.json({ diff: diffRes.stdout || 'No differences detected.' });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/stage', async (req: Request, res: Response) => {
    try {
      const { path: relPath, all } = req.body as { path?: string; all?: boolean };
      if (all) {
        await runGit(['add', '-A']);
      } else if (relPath) {
        resolveWorkspacePath(relPath);
        await runGit(['add', '--', relPath]);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/unstage', async (req: Request, res: Response) => {
    try {
      const { path: relPath } = req.body as { path?: string };
      if (!relPath) {
        res.status(400).json({ error: 'path is required' });
        return;
      }
      resolveWorkspacePath(relPath);
      await runGit(['reset', 'HEAD', '--', relPath]);
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/discard', async (req: Request, res: Response) => {
    try {
      const { path: relPath } = req.body as { path?: string };
      if (!relPath) {
        res.status(400).json({ error: 'path is required' });
        return;
      }
      const absPath = resolveWorkspacePath(relPath);
      const statusRes = await runGit(['status', '--porcelain=v1', '--', relPath]);
      if (statusRes.stdout.startsWith('??')) {
        if (fs.existsSync(absPath)) fs.rmSync(absPath, { force: true });
      } else {
        await runGit(['checkout', '--', relPath]);
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(403).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/commit', async (req: Request, res: Response) => {
    try {
      const { message } = req.body as { message?: string };
      const msg = (message ?? '').trim();
      if (!msg) {
        res.status(400).json({ error: 'Commit message is required' });
        return;
      }
      const result = await runGit(['commit', '-m', msg]);
      if (result.exitCode !== 0) {
        res.status(400).json({ error: result.stderr || result.stdout || 'Commit failed' });
        return;
      }
      res.json({ ok: true, output: result.stdout });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/git/branch', async (req: Request, res: Response) => {
    try {
      const { name, create } = req.body as { name?: string; create?: boolean };
      const branchName = (name ?? '').trim();
      if (!branchName || !/^[a-zA-Z0-9._/-]+$/.test(branchName)) {
        res.status(400).json({ error: 'Invalid branch name' });
        return;
      }
      const args = create ? ['checkout', '-b', branchName] : ['checkout', branchName];
      const result = await runGit(args);
      if (result.exitCode !== 0) {
        res.status(400).json({ error: result.stderr || 'Branch switch failed' });
        return;
      }
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // Server-side proxy for user-configured AI provider (Claude, OpenAI, Ollama, Custom URL)
  app.post('/api/ai/assist', async (req: Request, res: Response) => {
    try {
      const { provider, endpointUrl, apiKey, model, prompt, filePath, code, language } =
        req.body as {
          provider?: string;
          endpointUrl?: string;
          apiKey?: string;
          model?: string;
          prompt?: string;
          filePath?: string;
          code?: string;
          language?: string;
        };

      if (!prompt || !endpointUrl) {
        res.status(400).json({ error: 'Endpoint URL and prompt are required' });
        return;
      }

      const safeUrl = validateAiEndpointUrl(endpointUrl);
      const systemPrompt = `You are a concise coding assistant inside Kira Editer. Active file: ${filePath || 'untitled'} (${language || 'text'}). Return clean, ready-to-use code wrapped in a single fenced code block when writing or modifying code.`;
      const userMessage = `${prompt}\n\nCurrent file contents:\n\`\`\`${language || ''}\n${code ?? ''}\n\`\`\``;

      if (provider === 'claude' || safeUrl.hostname.includes('anthropic.com')) {
        if (!apiKey) {
          res.status(400).json({ error: 'API token is required for Anthropic Claude' });
          return;
        }
        const upstream = await fetch(safeUrl.toString(), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-api-key': apiKey,
            'anthropic-version': '2023-06-01',
          },
          body: JSON.stringify({
            model: model || 'claude-sonnet-4-20250514',
            max_tokens: 2048,
            system: systemPrompt,
            messages: [{ role: 'user', content: userMessage }],
          }),
        });
        const data = (await upstream.json()) as {
          content?: Array<{ text?: string }>;
          error?: { message?: string };
        };
        if (!upstream.ok) {
          res.status(upstream.status).json({ error: data.error?.message || 'Claude API error' });
          return;
        }
        const text = data.content?.map((c) => c.text ?? '').join('\n') ?? '';
        res.json({ text });
        return;
      }

      // OpenAI / Ollama / Custom OpenAI-compatible chat completions
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (apiKey) {
        headers['Authorization'] = `Bearer ${apiKey}`;
      }
      const upstream = await fetch(safeUrl.toString(), {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: model || 'gpt-4o-mini',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userMessage },
          ],
        }),
      });
      const data = (await upstream.json()) as {
        choices?: Array<{ message?: { content?: string } }>;
        error?: { message?: string };
      };
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: data.error?.message || 'AI endpoint error' });
        return;
      }
      const text = data.choices?.[0]?.message?.content ?? '';
      res.json({ text });
    } catch (err) {
      res.status(400).json({ error: (err as Error).message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Kira Editer server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
