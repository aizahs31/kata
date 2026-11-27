"use client";

import { useMemo } from "react";
import CodeMirror from "@uiw/react-codemirror";
import { EditorState, RangeSetBuilder } from "@codemirror/state";
import { Decoration, EditorView } from "@codemirror/view";
import { python } from "@codemirror/lang-python";
import { cpp } from "@codemirror/lang-cpp";
import { java } from "@codemirror/lang-java";
import type { Lang } from "@/lib/run";

const languages = { python, cpp, java };
const lockedLine = Decoration.line({ class: "cm-locked" });

// Block code: `prefix` and `suffix` are shown but can't be edited; only the middle is the user's.
export default function CodeEditor({
  lang, prefix, suffix, value, onChange,
}: {
  lang: Lang; prefix: string; suffix: string; value: string; onChange: (middle: string) => void;
}) {
  const extensions = useMemo(() => [
    languages[lang](),
    EditorState.changeFilter.of((tr) => {
      const n = tr.startState.doc.length;
      return [0, prefix.length, n - suffix.length, n];
    }),
    EditorView.decorations.compute(["doc"], (state) => {
      const b = new RangeSetBuilder<Decoration>();
      const doc = state.doc;
      if (prefix) {
        const last = doc.lineAt(prefix.length - 1).number;
        for (let i = 1; i <= last; i++) b.add(doc.line(i).from, doc.line(i).from, lockedLine);
      }
      if (suffix) {
        const start = doc.length - suffix.length + (suffix.startsWith("\n") ? 1 : 0);
        for (let i = doc.lineAt(start).number; i <= doc.lines; i++) b.add(doc.line(i).from, doc.line(i).from, lockedLine);
      }
      return b.finish();
    }),
    EditorView.theme({
      "&": { fontSize: "15px", height: "100%" },
      ".cm-scroller": { fontFamily: "var(--font-roboto-mono), monospace", lineHeight: "1.65" },
      ".cm-gutters": { backgroundColor: "#cdc5da", color: "#333", borderRight: "3px solid #333", minWidth: "56px" },
      ".cm-lineNumbers .cm-gutterElement": { textAlign: "center", padding: "0 10px" },
      ".cm-content": { paddingLeft: "24px", paddingTop: "12px" },
      ".cm-locked": { backgroundColor: "#d0d0d0" },
    }),
  ], [lang, prefix, suffix]);

  return (
    <CodeMirror
      value={prefix + value + suffix}
      height="100%"
      className="h-full"
      basicSetup={{ foldGutter: false, highlightActiveLine: false, highlightActiveLineGutter: false }}
      extensions={extensions}
      onChange={(doc) => onChange(doc.slice(prefix.length, doc.length - suffix.length))}
    />
  );
}
