import { useState } from 'react';
import {
  Bot,
  Check,
  Download,
  Globe,
  Plus,
  Puzzle,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import type { AiConfig, AiProviderKind, IdePlugin } from '../types/ide';

interface PluginsSidebarProps {
  plugins: IdePlugin[];
  aiConfig: AiConfig;
  aiToken: string;
  activePath: string;
  activeContent: string;
  activeLanguage: string;
  onTogglePlugin: (id: string) => void;
  onInstallPlugin: (id: string) => void;
  onAddCustomPlugin: (plugin: { name: string; description: string; customCode: string }) => void;
  onDeletePlugin: (id: string) => void;
  onRunPluginAction: (id: string) => void;
  onUpdateAiConfig: (next: Partial<AiConfig>) => void;
  onUpdateAiToken: (token: string) => void;
  onApplyAiCode: (code: string) => void;
}

const PROVIDER_DEFAULTS: Record<AiProviderKind, { url: string; model: string }> = {
  claude: {
    url: 'https://api.anthropic.com/v1/messages',
    model: 'claude-sonnet-4-20250514',
  },
  openai: {
    url: 'https://api.openai.com/v1/chat/completions',
    model: 'gpt-4o-mini',
  },
  ollama: {
    url: 'http://localhost:11434/v1/chat/completions',
    model: 'qwen2.5-coder:7b',
  },
  custom: {
    url: 'https://api.example.com/v1/chat/completions',
    model: 'custom-model',
  },
};

const SAMPLE_CUSTOM_PLUGIN = `// ctx = { path, content, language }
const lines = ctx.content.split('\\n');
const diagnostics = [];
lines.forEach((line, idx) => {
  if (line.length > 100) {
    diagnostics.push({
      severity: 'info',
      line: idx + 1,
      message: 'Line exceeds 100 characters (' + line.length + ')'
    });
  }
});
return {
  diagnostics,
  inspectorTitle: 'Line Length Audit',
  inspectorItems: [
    { label: 'Max Line Length', value: Math.max(...lines.map(l => l.length)) + ' chars' },
    { label: 'Long Lines (>100)', value: String(diagnostics.length) }
  ]
};`;

function extractFirstCodeBlock(markdownText: string): string {
  const match = markdownText.match(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/);
  return match ? match[1] : markdownText;
}

function ExtensionThumbnail({ plugin }: { plugin: IdePlugin }) {
  const [imgFailed, setImgFailed] = useState(false);
  const Icon =
    plugin.category === 'server'
      ? Globe
      : plugin.category === 'ai'
        ? Bot
        : Puzzle;

  if (plugin.imageUrl && !imgFailed) {
    return (
      <div
        className="h-11 w-11 shrink-0 overflow-hidden rounded-lg ide-3d-tab"
        style={{
          backgroundColor: '#ffffff',
          border: '1px solid var(--ide-border)',
        }}
      >
        <img
          src={plugin.imageUrl}
          alt={plugin.name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg ide-3d-tab"
      style={{
        backgroundColor: 'var(--ide-surface)',
        border: '1px solid var(--ide-border)',
      }}
    >
      <Icon className="h-5 w-5" style={{ color: 'var(--ide-accent)' }} />
    </div>
  );
}

export function PluginsSidebar({
  plugins,
  aiConfig,
  aiToken,
  activePath,
  activeContent,
  activeLanguage,
  onTogglePlugin,
  onInstallPlugin,
  onAddCustomPlugin,
  onDeletePlugin,
  onRunPluginAction,
  onUpdateAiConfig,
  onUpdateAiToken,
  onApplyAiCode,
}: PluginsSidebarProps) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [customCode, setCustomCode] = useState(SAMPLE_CUSTOM_PLUGIN);

  const [aiPrompt, setAiPrompt] = useState('');
  const [aiResponse, setAiResponse] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const hasInstalledAi = plugins.some(
    (p) => (p.id === 'claude-ai' || p.id === 'openai-custom-ai') && p.installed && p.enabled
  );

  const handleInstallExtension = (plugin: IdePlugin) => {
    onInstallPlugin(plugin.id);
    if (!plugin.installed) {
      if (plugin.id === 'claude-ai') {
        onUpdateAiConfig({
          provider: 'claude',
          endpointUrl: PROVIDER_DEFAULTS.claude.url,
          model: PROVIDER_DEFAULTS.claude.model,
        });
      } else if (plugin.id === 'openai-custom-ai') {
        onUpdateAiConfig({
          provider: 'openai',
          endpointUrl: PROVIDER_DEFAULTS.openai.url,
          model: PROVIDER_DEFAULTS.openai.model,
        });
      }
    }
  };

  const handleAskAi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!aiPrompt.trim()) return;
    setAiLoading(true);
    setAiError(null);
    setAiResponse(null);
    try {
      const res = await fetch('/api/ai/assist', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: aiConfig.provider,
          endpointUrl: aiConfig.endpointUrl,
          apiKey: aiToken,
          model: aiConfig.model,
          prompt: aiPrompt.trim(),
          filePath: activePath,
          code: activeContent,
          language: activeLanguage,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setAiError(data.error ?? 'AI request failed');
        return;
      }
      setAiResponse(data.text ?? '');
    } catch (err) {
      setAiError((err as Error).message);
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !customCode.trim()) return;
    onAddCustomPlugin({
      name: name.trim(),
      description: description.trim() || 'Custom workspace plugin hook',
      customCode,
    });
    setName('');
    setDescription('');
    setCreating(false);
  };

  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold font-display"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Extensions & AI</span>
        <button
          type="button"
          onClick={() => setCreating((v) => !v)}
          className="ide-3d-btn flex items-center gap-1 rounded px-2 py-0.5 text-[11px] font-medium whitespace-nowrap shrink-0"
          style={{
            backgroundColor: creating ? 'var(--ide-surface-alt)' : 'var(--ide-accent)',
            color: creating ? 'var(--ide-text)' : 'var(--ide-accent-fg)',
          }}
        >
          <Plus className="h-3 w-3" />
          <span>{creating ? 'Close' : 'Custom Plugin'}</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
        {hasInstalledAi && (
          <section
            className="ide-3d-card rounded-lg p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-accent)',
            }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 font-semibold font-display">
                <Bot className="h-3.5 w-3.5" style={{ color: 'var(--ide-accent)' }} />
                <span>AI Code Assistant</span>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                Ready
              </span>
            </div>

            <div className="grid grid-cols-4 gap-1">
              {(['claude', 'openai', 'ollama', 'custom'] as const).map((prov) => (
                <button
                  key={prov}
                  type="button"
                  onClick={() =>
                    onUpdateAiConfig({
                      provider: prov,
                      endpointUrl: PROVIDER_DEFAULTS[prov].url,
                      model: PROVIDER_DEFAULTS[prov].model,
                    })
                  }
                  className="rounded py-1 text-[11px] font-medium capitalize"
                  style={{
                    backgroundColor:
                      aiConfig.provider === prov ? 'var(--ide-accent)' : 'var(--ide-surface)',
                    color:
                      aiConfig.provider === prov ? 'var(--ide-accent-fg)' : 'var(--ide-text-muted)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  {prov}
                </button>
              ))}
            </div>

            <input
              type="url"
              value={aiConfig.endpointUrl}
              onChange={(e) => onUpdateAiConfig({ endpointUrl: e.target.value })}
              placeholder="Endpoint URL (https://... or http://localhost:11434/...)"
              className="w-full rounded px-2 py-1.5 font-mono text-[11px] outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />

            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="text"
                value={aiConfig.model}
                onChange={(e) => onUpdateAiConfig({ model: e.target.value })}
                placeholder="Model name"
                className="w-full rounded px-2 py-1.5 font-mono text-[11px] outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <input
                type="password"
                value={aiToken}
                onChange={(e) => onUpdateAiToken(e.target.value)}
                placeholder="API Key / Token"
                className="w-full rounded px-2 py-1.5 font-mono text-[11px] outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>

            <form onSubmit={handleAskAi} className="space-y-2">
              <textarea
                rows={2}
                value={aiPrompt}
                onChange={(e) => setAiPrompt(e.target.value)}
                placeholder="Ask AI to write, complete, or refactor the active file..."
                className="w-full resize-none rounded p-2 text-xs outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  border: '1px solid var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
              <button
                type="submit"
                disabled={aiLoading || !aiPrompt.trim()}
                className="ide-3d-btn flex w-full items-center justify-center gap-1.5 rounded py-1.5 text-xs font-semibold disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--ide-accent)',
                  color: 'var(--ide-accent-fg)',
                }}
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{aiLoading ? 'Generating...' : 'Auto-Write Code'}</span>
              </button>
            </form>

            {aiError && (
              <div className="text-[11px]" style={{ color: 'var(--ide-error)' }}>
                {aiError}
              </div>
            )}

            {aiResponse && (
              <div className="space-y-2 pt-1" style={{ borderTop: '1px solid var(--ide-border)' }}>
                <pre
                  className="max-h-40 overflow-auto rounded p-2 font-mono text-[11px] whitespace-pre-wrap"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  {aiResponse}
                </pre>
                <button
                  type="button"
                  onClick={() => onApplyAiCode(extractFirstCodeBlock(aiResponse))}
                  className="ide-3d-btn flex w-full items-center justify-center gap-1 rounded py-1.5 text-[11px] font-semibold"
                  style={{
                    backgroundColor: 'var(--ide-success)',
                    color: '#ffffff',
                  }}
                >
                  <Check className="h-3 w-3" />
                  <span>Apply Code to {activePath || 'Editor'}</span>
                </button>
              </div>
            )}
          </section>
        )}

        {creating && (
          <form
            onSubmit={handleSubmitCustom}
            className="ide-3d-card rounded-lg p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-accent)',
            }}
          >
            <div className="font-semibold font-display">Create Custom Plugin</div>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Plugin name (e.g. Line Length Guard)"
              className="w-full rounded px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Short description..."
              className="w-full rounded px-2 py-1.5 text-xs outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <textarea
              rows={7}
              value={customCode}
              onChange={(e) => setCustomCode(e.target.value)}
              spellCheck={false}
              className="w-full rounded p-2 font-mono text-[11px] leading-4 outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                border: '1px solid var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="rounded px-2.5 py-1 text-xs"
                style={{ border: '1px solid var(--ide-border)' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="ide-3d-btn rounded px-3 py-1 text-xs font-semibold"
                style={{
                  backgroundColor: 'var(--ide-accent)',
                  color: 'var(--ide-accent-fg)',
                }}
              >
                Install & Enable
              </button>
            </div>
          </form>
        )}

        {plugins.map((plugin) => (
          <div
            key={plugin.id}
            className="ide-3d-card rounded-lg p-3 space-y-2.5"
            style={{
              backgroundColor: 'var(--ide-bg)',
              border: '1px solid var(--ide-border)',
            }}
          >
            <div className="flex items-start gap-2.5">
              <ExtensionThumbnail plugin={plugin} />
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate font-semibold font-display">{plugin.name}</div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                      {plugin.author} · {plugin.installed ? 'Installed' : 'Marketplace'}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
              {plugin.description}
            </p>

            <div className="flex items-center justify-between gap-2 pt-1">
              {!plugin.installed ? (
                <button
                  type="button"
                  onClick={() => handleInstallExtension(plugin)}
                  className="ide-3d-btn flex items-center gap-1.5 rounded px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: 'var(--ide-accent)',
                    color: 'var(--ide-accent-fg)',
                  }}
                >
                  <Download className="h-3 w-3" />
                  <span>Install</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onTogglePlugin(plugin.id)}
                  className="ide-3d-btn rounded px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0"
                  style={{
                    backgroundColor: plugin.enabled
                      ? 'var(--ide-accent)'
                      : 'var(--ide-surface-alt)',
                    color: plugin.enabled ? 'var(--ide-accent-fg)' : 'var(--ide-text-muted)',
                  }}
                >
                  {plugin.enabled ? 'Enabled' : 'Disabled'}
                </button>
              )}

              <div className="flex items-center gap-1.5">
                {plugin.actionLabel && plugin.installed && plugin.enabled && (
                  <button
                    type="button"
                    onClick={() => onRunPluginAction(plugin.id)}
                    className="flex items-center gap-1 rounded px-2 py-1 text-[11px] font-medium"
                    style={{
                      border: '1px solid var(--ide-border)',
                      color: 'var(--ide-text)',
                    }}
                  >
                    <Wand2 className="h-3 w-3" />
                    <span>{plugin.actionLabel}</span>
                  </button>
                )}

                {plugin.installed && (plugin.category === 'server' || plugin.category === 'ai') && (
                  <button
                    type="button"
                    onClick={() => onInstallPlugin(plugin.id)}
                    className="rounded px-2 py-1 text-[11px]"
                    style={{ color: 'var(--ide-error)' }}
                  >
                    Uninstall
                  </button>
                )}

                {!plugin.builtin && (
                  <button
                    type="button"
                    onClick={() => onDeletePlugin(plugin.id)}
                    className="flex items-center gap-1 rounded px-2 py-1 text-[11px]"
                    style={{ color: 'var(--ide-error)' }}
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
