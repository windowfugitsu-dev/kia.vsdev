import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { javascript } from '@codemirror/lang-javascript';
import { json } from '@codemirror/lang-json';
import { markdown } from '@codemirror/lang-markdown';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { xml } from '@codemirror/lang-xml';
import type { Extension } from '@codemirror/state';

export function detectLanguage(filePath: string): string {
  const lower = filePath.toLowerCase();
  const ext = lower.includes('.') ? lower.slice(lower.lastIndexOf('.') + 1) : '';
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
    case 'scss':
      return 'css';
    case 'js':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'jsx':
      return 'jsx';
    case 'ts':
      return 'typescript';
    case 'tsx':
      return 'tsx';
    case 'py':
    case 'pyw':
      return 'python';
    case 'rs':
      return 'rust';
    case 'json':
    case 'jsonc':
      return 'json';
    case 'md':
    case 'mdx':
    case 'markdown':
      return 'markdown';
    case 'svg':
      return 'svg';
    case 'xml':
      return 'xml';
    case 'csv':
    case 'tsv':
      return 'csv';
    case 'toml':
      return 'toml';
    case 'sh':
    case 'bash':
      return 'shell';
    case 'yml':
    case 'yaml':
      return 'yaml';
    default:
      return 'text';
  }
}

export function getLanguageExtension(language: string): Extension[] {
  switch (language) {
    case 'html':
      return [html()];
    case 'css':
      return [css()];
    case 'javascript':
      return [javascript()];
    case 'jsx':
      return [javascript({ jsx: true })];
    case 'typescript':
      return [javascript({ typescript: true })];
    case 'tsx':
      return [javascript({ jsx: true, typescript: true })];
    case 'python':
      return [python()];
    case 'rust':
      return [rust()];
    case 'json':
      return [json()];
    case 'markdown':
      return [markdown()];
    case 'svg':
    case 'xml':
      return [xml()];
    default:
      return [];
  }
}

export function getLanguageLabel(language: string): string {
  const labels: Record<string, string> = {
    html: 'HTML',
    css: 'CSS',
    javascript: 'JavaScript',
    jsx: 'JSX',
    typescript: 'TypeScript',
    tsx: 'TSX',
    python: 'Python',
    rust: 'Rust',
    json: 'JSON',
    markdown: 'Markdown',
    svg: 'SVG',
    xml: 'XML',
    csv: 'CSV',
    toml: 'TOML',
    shell: 'Shell',
    yaml: 'YAML',
    text: 'Plain Text',
  };
  return labels[language] ?? language.toUpperCase();
}
