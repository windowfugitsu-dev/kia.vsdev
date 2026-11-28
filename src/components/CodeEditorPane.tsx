import { useEffect, useRef } from 'react';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  completionKeymap,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput,
  indentUnit,
} from '@codemirror/language';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Compartment, EditorState } from '@codemirror/state';
import {
  drawSelection,
  EditorView,
  highlightActiveLine,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
  rectangularSelection,
} from '@codemirror/view';
import type { EditorSettings, ThemePalette } from '../types/ide';
import { getLanguageExtension } from '../lib/language';
import { buildCodeMirrorTheme } from '../lib/themes';

interface CodeEditorPaneProps {
  filePath: string;
  content: string;
  language: string;
  theme: ThemePalette;
  settings: EditorSettings;
  jumpTarget: { path: string; line: number; seq: number } | null;
  onChange: (value: string) => void;
  onCursorChange: (pos: { line: number; col: number }) => void;
}

export function CodeEditorPane({
  filePath,
  content,
  language,
  theme,
  settings,
  jumpTarget,
  onChange,
  onCursorChange,
}: CodeEditorPaneProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onChangeRef = useRef(onChange);
  const onCursorRef = useRef(onCursorChange);
  const currentPathRef = useRef(filePath);

  onChangeRef.current = onChange;
  onCursorRef.current = onCursorChange;

  const langCompartment = useRef(new Compartment()).current;
  const themeCompartment = useRef(new Compartment()).current;
  const fontCompartment = useRef(new Compartment()).current;
  const wrapCompartment = useRef(new Compartment()).current;
  const gutterCompartment = useRef(new Compartment()).current;
  const tabCompartment = useRef(new Compartment()).current;

  useEffect(() => {
    if (!containerRef.current) return;

    const fontExt = EditorView.theme({
      '&': { fontSize: `${settings.fontSize}px`, fontFamily: 'var(--font-mono)' },
      '.cm-scroller': { lineHeight: '1.55', fontFamily: 'var(--font-mono)' },
      '.cm-content': { fontFamily: 'var(--font-mono)' },
    });

    const state = EditorState.create({
      doc: content,
      extensions: [
        history(),
        drawSelection(),
        rectangularSelection(),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        autocompletion(),
        highlightActiveLine(),
        highlightActiveLineGutter(),
        highlightSelectionMatches(),
        foldGutter(),
        search({ top: true }),
        keymap.of([
          ...closeBracketsKeymap,
          ...defaultKeymap,
          ...searchKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          indentWithTab,
        ]),
        langCompartment.of(getLanguageExtension(language)),
        themeCompartment.of(buildCodeMirrorTheme(theme)),
        fontCompartment.of(fontExt),
        wrapCompartment.of(settings.wordWrap ? EditorView.lineWrapping : []),
        gutterCompartment.of(settings.lineNumbers ? lineNumbers() : []),
        tabCompartment.of([
          EditorState.tabSize.of(settings.tabSize),
          indentUnit.of(' '.repeat(settings.tabSize)),
        ]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) {
            onChangeRef.current(update.state.doc.toString());
          }
          if (update.selectionSet || update.docChanged) {
            const head = update.state.selection.main.head;
            const lineObj = update.state.doc.lineAt(head);
            onCursorRef.current({
              line: lineObj.number,
              col: head - lineObj.from + 1,
            });
          }
        }),
      ],
    });

    const view = new EditorView({
      state,
      parent: containerRef.current,
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sync content when switching files or external updates (format, discard, reset)
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const docText = view.state.doc.toString();
    const pathChanged = currentPathRef.current !== filePath;
    currentPathRef.current = filePath;

    if (pathChanged || docText !== content) {
      view.dispatch({
        changes: { from: 0, to: docText.length, insert: content },
        selection: pathChanged ? { anchor: 0 } : undefined,
      });
    }
  }, [filePath, content]);

  // Reconfigure language
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: langCompartment.reconfigure(getLanguageExtension(language)),
    });
  }, [language, langCompartment]);

  // Reconfigure live theme
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: themeCompartment.reconfigure(buildCodeMirrorTheme(theme)),
    });
  }, [theme, themeCompartment]);

  // Reconfigure font size, wrap, line numbers, tab size
  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    view.dispatch({
      effects: [
        fontCompartment.reconfigure(
          EditorView.theme({
            '&': { fontSize: `${settings.fontSize}px`, fontFamily: 'var(--font-mono)' },
            '.cm-scroller': { lineHeight: '1.55', fontFamily: 'var(--font-mono)' },
            '.cm-content': { fontFamily: 'var(--font-mono)' },
          })
        ),
        wrapCompartment.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
        gutterCompartment.reconfigure(settings.lineNumbers ? lineNumbers() : []),
        tabCompartment.reconfigure([
          EditorState.tabSize.of(settings.tabSize),
          indentUnit.of(' '.repeat(settings.tabSize)),
        ]),
      ],
    });
  }, [settings, fontCompartment, wrapCompartment, gutterCompartment, tabCompartment]);

  // Jump to line when requested from Search, Diagnostics, or Symbol Outline
  useEffect(() => {
    const view = viewRef.current;
    if (!view || !jumpTarget || jumpTarget.path !== filePath) return;
    const totalLines = view.state.doc.lines;
    const targetLine = Math.max(1, Math.min(jumpTarget.line, totalLines));
    const lineInfo = view.state.doc.line(targetLine);
    view.dispatch({
      selection: { anchor: lineInfo.from },
      effects: EditorView.scrollIntoView(lineInfo.from, { y: 'center' }),
    });
    view.focus();
  }, [jumpTarget, filePath]);

  return (
    <div
      ref={containerRef}
      className="h-full w-full overflow-hidden"
      style={{ backgroundColor: theme.bg }}
    />
  );
}
