import { Check } from 'lucide-react';
import type { EditorSettings, TextStylePreset, ThemePalette } from '../types/ide';
import { IDE_THEMES } from '../lib/themes';

interface ThemesSettingsSidebarProps {
  activeTheme: ThemePalette;
  settings: EditorSettings;
  onSelectTheme: (themeId: string) => void;
  onUpdateSettings: (partial: Partial<EditorSettings>) => void;
}

const TEXT_STYLES: Array<{
  id: TextStylePreset;
  name: string;
  desc: string;
}> = [
  {
    id: 'modern-sora',
    name: 'Sora · DM Sans · Fira Code',
    desc: 'Geometric display & crisp ligatures across UI and terminal',
  },
  {
    id: 'clean-sans',
    name: 'DM Sans · Fira Code',
    desc: 'Unified humanist interface with balanced monospace code',
  },
  {
    id: 'editorial-mono',
    name: 'Full Fira Code Studio',
    desc: 'Developer-first monospace typography across UI, editor & terminal',
  },
];

export function ThemesSettingsSidebar({
  activeTheme,
  settings,
  onSelectTheme,
  onUpdateSettings,
}: ThemesSettingsSidebarProps) {
  return (
    <div className="flex h-full flex-col">
      <div
        className="flex h-9 shrink-0 items-center justify-between px-3 text-xs font-semibold font-display"
        style={{ borderBottom: '1px solid var(--ide-border)' }}
      >
        <span>Themes & Text Style</span>
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-5 text-xs">
        {/* Live Text Style Selector (Applies to UI, Editor & Terminal) */}
        <section className="space-y-2">
          <div className="font-semibold font-display">Website & Terminal Text Style</div>
          <div className="space-y-1.5">
            {TEXT_STYLES.map((ts) => {
              const selected = settings.textStyle === ts.id;
              return (
                <button
                  key={ts.id}
                  type="button"
                  onClick={() => onUpdateSettings({ textStyle: ts.id })}
                  className="ide-3d-card flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left"
                  style={{
                    backgroundColor: 'var(--ide-bg)',
                    border: `1px solid ${selected ? 'var(--ide-accent)' : 'var(--ide-border)'}`,
                  }}
                >
                  <div className="min-w-0">
                    <div className="truncate font-medium">{ts.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                      {ts.desc}
                    </div>
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Live Theme Picker */}
        <section className="space-y-2 pt-2" style={{ borderTop: '1px solid var(--ide-border)' }}>
          <div className="font-semibold font-display">Live Color Themes</div>
          <div className="space-y-1.5">
            {IDE_THEMES.map((t) => {
              const selected = t.id === activeTheme.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onSelectTheme(t.id)}
                  className="ide-3d-card flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left"
                  style={{
                    backgroundColor: 'var(--ide-bg)',
                    border: `1px solid ${selected ? 'var(--ide-accent)' : 'var(--ide-border)'}`,
                  }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      className="flex h-5 w-8 shrink-0 overflow-hidden rounded-sm"
                      style={{ border: '1px solid var(--ide-border)' }}
                    >
                      <span className="flex-1" style={{ backgroundColor: t.bg }} />
                      <span className="flex-1" style={{ backgroundColor: t.syntax.keyword }} />
                      <span className="flex-1" style={{ backgroundColor: t.accent }} />
                    </div>
                    <div className="min-w-0">
                      <div className="truncate font-medium">{t.name}</div>
                      <div className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                        {t.isDark ? 'Dark' : 'Light'}
                      </div>
                    </div>
                  </div>
                  {selected && <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--ide-accent)' }} />}
                </button>
              );
            })}
          </div>
        </section>

        {/* Density & Editor Controls */}
        <section className="space-y-3 pt-2" style={{ borderTop: '1px solid var(--ide-border)' }}>
          <div className="font-semibold font-display">Editor Density & Preview</div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--ide-text-muted)' }}>Font Size</span>
              <span className="font-mono tabular-nums">{settings.fontSize}px</span>
            </div>
            <input
              type="range"
              min={11}
              max={18}
              value={settings.fontSize}
              onChange={(e) => onUpdateSettings({ fontSize: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span style={{ color: 'var(--ide-text-muted)' }}>Live Preview Debounce</span>
              <span className="font-mono tabular-nums">{settings.liveReloadMs}ms</span>
            </div>
            <input
              type="range"
              min={50}
              max={600}
              step={50}
              value={settings.liveReloadMs}
              onChange={(e) => onUpdateSettings({ liveReloadMs: Number(e.target.value) })}
              className="w-full"
            />
          </div>

          <div className="flex items-center justify-between">
            <span style={{ color: 'var(--ide-text-muted)' }}>Tab Width</span>
            <div className="flex items-center gap-1">
              {[2, 4].map((size) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => onUpdateSettings({ tabSize: size })}
                  className="ide-3d-btn rounded px-2.5 py-1 font-mono text-xs"
                  style={{
                    backgroundColor:
                      settings.tabSize === size ? 'var(--ide-accent)' : 'var(--ide-bg)',
                    color:
                      settings.tabSize === size ? 'var(--ide-accent-fg)' : 'var(--ide-text)',
                    border: '1px solid var(--ide-border)',
                  }}
                >
                  {size}
                </button>
              ))}
            </div>
          </div>

          <label className="flex items-center justify-between cursor-pointer">
            <span style={{ color: 'var(--ide-text-muted)' }}>Word Wrap</span>
            <input
              type="checkbox"
              checked={settings.wordWrap}
              onChange={(e) => onUpdateSettings({ wordWrap: e.target.checked })}
            />
          </label>

          <label className="flex items-center justify-between cursor-pointer">
            <span style={{ color: 'var(--ide-text-muted)' }}>Line Numbers</span>
            <input
              type="checkbox"
              checked={settings.lineNumbers}
              onChange={(e) => onUpdateSettings({ lineNumbers: e.target.checked })}
            />
          </label>
        </section>
      </div>
    </div>
  );
}
