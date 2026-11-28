import type {
  DiagnosticItem,
  IdePlugin,
  PluginContext,
  PluginEvaluationResult,
  SymbolItem,
} from '../types/ide';

export const DEFAULT_PLUGINS: IdePlugin[] = [
  {
    id: 'live-server',
    name: 'Live Server (Localhost)',
    description:
      'Serves your workspace over localhost HTTP (/preview/) with instant auto-reload and custom local port URL support.',
    author: 'Kira Extensions',
    enabled: false,
    installed: false,
    builtin: true,
    category: 'server',
    imageUrl: '/src/assets/images/ext_live_server_1795858854440.jpg',
  },
  {
    id: 'claude-ai',
    name: 'Claude AI Code Assistant',
    description:
      'Connect Anthropic Claude or a compatible endpoint URL + API token to generate, refactor, or explain code directly in the editor.',
    author: 'Anthropic / Custom URL',
    enabled: false,
    installed: false,
    builtin: true,
    category: 'ai',
    imageUrl: '/src/assets/images/ext_claude_ai_1795858853996.jpg',
  },
  {
    id: 'openai-custom-ai',
    name: 'OpenAI / Ollama / Custom AI',
    description:
      'Connect OpenAI, OpenRouter, Ollama (localhost), or any custom chat completions URL + token for AI-assisted coding.',
    author: 'OpenAI Compatible',
    enabled: false,
    installed: false,
    builtin: true,
    category: 'ai',
    imageUrl: '/src/assets/images/ext_openai_ai_1795858854613.jpg',
  },
  {
    id: 'static-diagnostics',
    name: 'Static Linter & Guardrails',
    description:
      'Detects TODO/FIXME notes, bare Python except blocks, Rust unwrap() calls, and JSON syntax issues in real time.',
    author: 'Kira Core',
    enabled: true,
    installed: true,
    builtin: true,
    category: 'tooling',
    imageUrl: '/src/assets/images/ext_code_tools_1795858855328.jpg',
  },
  {
    id: 'symbol-outline',
    name: 'Symbol & AST Outliner',
    description:
      'Extracts functions, classes, structs, enums, traits, and headings across Rust, Python, JS/TS, and Markdown.',
    author: 'Kira Core',
    enabled: true,
    installed: true,
    builtin: true,
    category: 'tooling',
    imageUrl: '/src/assets/images/ext_code_tools_1795858855328.jpg',
  },
  {
    id: 'css-swatch-extractor',
    name: 'Color Swatch Inspector',
    description:
      'Scans CSS, HTML, and SVG files for hex color tokens and renders live swatches in Preview.',
    author: 'Kira Core',
    enabled: true,
    installed: true,
    builtin: true,
    category: 'tooling',
    imageUrl: '/src/assets/images/ext_code_tools_1795858855328.jpg',
  },
  {
    id: 'markdown-metrics',
    name: 'Prose & Readability Metrics',
    description:
      'Computes word count, reading time, and heading density for Markdown and documentation files.',
    author: 'Kira Core',
    enabled: true,
    installed: true,
    builtin: true,
    category: 'tooling',
    imageUrl: '/src/assets/images/ext_code_tools_1795858855328.jpg',
  },
  {
    id: 'buffer-formatter',
    name: 'Whitespace & JSON Formatter',
    description:
      'Provides one-click formatting for JSON buffers and trailing-whitespace cleanup across all code files.',
    author: 'Kira Core',
    enabled: true,
    installed: true,
    builtin: true,
    category: 'tooling',
    imageUrl: '/src/assets/images/ext_code_tools_1795858855328.jpg',
    actionLabel: 'Format Buffer',
  },
];

export function formatBufferContent(content: string, language: string): {
  formatted: string;
  changed: boolean;
  error?: string;
} {
  if (language === 'json') {
    try {
      const parsed = JSON.parse(content);
      const formatted = JSON.stringify(parsed, null, 2) + '\n';
      return { formatted, changed: formatted !== content };
    } catch (err) {
      return {
        formatted: content,
        changed: false,
        error: `JSON parse error: ${(err as Error).message}`,
      };
    }
  }

  const normalized =
    content
      .split('\n')
      .map((line) => line.replace(/[ \t]+$/g, ''))
      .join('\n')
      .replace(/\n*$/, '\n');

  return { formatted: normalized, changed: normalized !== content };
}

export function extractSymbols(content: string, language: string): SymbolItem[] {
  const lines = content.split('\n');
  const symbols: SymbolItem[] = [];

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineNum = i + 1;

    if (language === 'rust') {
      const fnMatch = line.match(/^\s*(?:pub\s+)?(?:async\s+)?fn\s+([a-zA-Z0-9_]+)/);
      if (fnMatch) symbols.push({ name: fnMatch[1], kind: 'fn', line: lineNum });
      const structMatch = line.match(/^\s*(?:pub\s+)?struct\s+([a-zA-Z0-9_]+)/);
      if (structMatch) symbols.push({ name: structMatch[1], kind: 'struct', line: lineNum });
      const enumMatch = line.match(/^\s*(?:pub\s+)?enum\s+([a-zA-Z0-9_]+)/);
      if (enumMatch) symbols.push({ name: enumMatch[1], kind: 'enum', line: lineNum });
      const implMatch = line.match(/^\s*impl(?:<[^>]+>)?\s+([a-zA-Z0-9_:]+)/);
      if (implMatch) symbols.push({ name: implMatch[1], kind: 'impl', line: lineNum });
      const traitMatch = line.match(/^\s*(?:pub\s+)?trait\s+([a-zA-Z0-9_]+)/);
      if (traitMatch) symbols.push({ name: traitMatch[1], kind: 'trait', line: lineNum });
    } else if (language === 'python') {
      const defMatch = line.match(/^\s*(?:async\s+)?def\s+([a-zA-Z0-9_]+)/);
      if (defMatch) symbols.push({ name: defMatch[1], kind: 'def', line: lineNum });
      const classMatch = line.match(/^\s*class\s+([a-zA-Z0-9_]+)/);
      if (classMatch) symbols.push({ name: classMatch[1], kind: 'class', line: lineNum });
    } else if (
      language === 'javascript' ||
      language === 'typescript' ||
      language === 'jsx' ||
      language === 'tsx'
    ) {
      const fnMatch = line.match(/^\s*(?:export\s+)?(?:async\s+)?function\s+([a-zA-Z0-9_]+)/);
      if (fnMatch) symbols.push({ name: fnMatch[1], kind: 'function', line: lineNum });
      const constFnMatch = line.match(
        /^\s*(?:export\s+)?const\s+([a-zA-Z0-9_]+)\s*=\s*(?:async\s+)?\(/
      );
      if (constFnMatch) symbols.push({ name: constFnMatch[1], kind: 'const fn', line: lineNum });
      const classMatch = line.match(/^\s*(?:export\s+)?class\s+([a-zA-Z0-9_]+)/);
      if (classMatch) symbols.push({ name: classMatch[1], kind: 'class', line: lineNum });
    } else if (language === 'markdown') {
      const hMatch = line.match(/^(#{1,4})\s+(.+)/);
      if (hMatch) symbols.push({ name: hMatch[2].trim(), kind: `h${hMatch[1].length}`, line: lineNum });
    } else if (language === 'css') {
      const selMatch = line.match(/^([.#a-zA-Z:_-][^{},]{1,40})\s*\{/);
      if (selMatch) symbols.push({ name: selMatch[1].trim(), kind: 'rule', line: lineNum });
    }
  }

  return symbols;
}

export function evaluatePlugins(
  plugins: IdePlugin[],
  ctx: PluginContext
): PluginEvaluationResult[] {
  const results: PluginEvaluationResult[] = [];
  const lines = ctx.content.split('\n');

  for (const plugin of plugins) {
    if (!plugin.installed || !plugin.enabled) continue;

    if (plugin.id === 'static-diagnostics') {
      const diagnostics: DiagnosticItem[] = [];
      lines.forEach((lineText, idx) => {
        const line = idx + 1;
        if (/\b(TODO|FIXME)\b/.test(lineText)) {
          diagnostics.push({
            id: `${plugin.id}-todo-${line}`,
            pluginId: plugin.name,
            severity: 'info',
            line,
            message: 'Pending TODO/FIXME annotation found in buffer',
          });
        }
        if (ctx.language === 'python' && /^\s*except\s*:/.test(lineText)) {
          diagnostics.push({
            id: `${plugin.id}-bare-except-${line}`,
            pluginId: plugin.name,
            severity: 'warning',
            line,
            message: 'Bare except clause catches SystemExit/KeyboardInterrupt; catch Exception instead',
          });
        }
        if (ctx.language === 'rust' && /\.unwrap\(\)/.test(lineText)) {
          diagnostics.push({
            id: `${plugin.id}-unwrap-${line}`,
            pluginId: plugin.name,
            severity: 'warning',
            line,
            message: 'Direct .unwrap() may panic at runtime; consider ? or .expect()',
          });
        }
      });

      if (ctx.language === 'json' && ctx.content.trim()) {
        try {
          JSON.parse(ctx.content);
        } catch (err) {
          diagnostics.push({
            id: `${plugin.id}-json`,
            pluginId: plugin.name,
            severity: 'error',
            line: 1,
            message: (err as Error).message,
          });
        }
      }

      results.push({ diagnostics });
    } else if (plugin.id === 'symbol-outline') {
      const symbols = extractSymbols(ctx.content, ctx.language);
      if (symbols.length > 0) {
        results.push({ diagnostics: [], symbols });
      }
    } else if (plugin.id === 'css-swatch-extractor') {
      if (ctx.language === 'css' || ctx.language === 'html' || ctx.language === 'svg') {
        const matches = ctx.content.match(/#[0-9a-fA-F]{3,8}\b/g) ?? [];
        const unique = Array.from(new Set(matches.map((m) => m.toLowerCase()))).slice(0, 14);
        if (unique.length > 0) {
          results.push({
            diagnostics: [],
            inspectorTitle: 'Extracted Color Tokens',
            inspectorItems: unique.map((hex) => ({
              label: hex,
              value: hex,
              swatch: hex,
            })),
          });
        }
      }
    } else if (plugin.id === 'markdown-metrics') {
      if (ctx.language === 'markdown' || ctx.language === 'text') {
        const words = ctx.content.trim() ? ctx.content.trim().split(/\s+/).length : 0;
        const readMins = Math.max(1, Math.ceil(words / 200));
        const headings = (ctx.content.match(/^#{1,6}\s+/gm) ?? []).length;
        results.push({
          diagnostics: [],
          inspectorTitle: 'Document Metrics',
          inspectorItems: [
            { label: 'Word Count', value: `${words} words` },
            { label: 'Reading Time', value: `~${readMins} min` },
            { label: 'Headings', value: `${headings}` },
          ],
        });
      }
    } else if (!plugin.builtin && plugin.customCode) {
      try {
        const fn = new Function('ctx', plugin.customCode) as (
          c: PluginContext
        ) => Partial<PluginEvaluationResult> | undefined;
        const out = fn(ctx);
        if (out && typeof out === 'object') {
          const diags: DiagnosticItem[] = Array.isArray(out.diagnostics)
            ? out.diagnostics.map((d, i) => ({
                id: `${plugin.id}-d-${i}`,
                pluginId: plugin.name,
                severity: d.severity ?? 'info',
                line: Number(d.line) || 1,
                message: String(d.message ?? ''),
              }))
            : [];
          results.push({
            diagnostics: diags,
            inspectorTitle: out.inspectorTitle ?? plugin.name,
            inspectorItems: Array.isArray(out.inspectorItems) ? out.inspectorItems : undefined,
          });
        }
      } catch (err) {
        results.push({
          diagnostics: [
            {
              id: `${plugin.id}-runtime-err`,
              pluginId: plugin.name,
              severity: 'error',
              line: 1,
              message: `Custom plugin error: ${(err as Error).message}`,
            },
          ],
        });
      }
    }
  }

  return results;
}
