import { useEffect, useRef } from 'react'
import { pasteMetadata } from '../integrity/logic'
import Editor, { loader } from '@monaco-editor/react'
import * as monaco from 'monaco-editor/editor/editor.api'
import 'monaco-editor/languages/definitions/cpp/register'
import 'monaco-editor/languages/definitions/java/register'
import 'monaco-editor/languages/definitions/python/register'
import 'monaco-editor/editor/contrib/toggleTabFocusMode/browser/toggleTabFocusMode'
import EditorWorker from 'monaco-editor/editor/editor.worker?worker'

// Bundle Monaco and its worker locally; do not load scripts from a CDN.
self.MonacoEnvironment = { getWorker: () => new EditorWorker() }
loader.config({ monaco })

export default function CodeEditor({ language, value, onChange, onExit, onPaste }) {
  const pasteCallback = useRef(onPaste)
  const subscription = useRef(null)
  useEffect(() => { pasteCallback.current = onPaste }, [onPaste])
  useEffect(() => () => subscription.current?.dispose(), [])
  return <Editor
    height="440px"
    language={language}
    value={value}
    onChange={onChange}
    theme="labquest"
    beforeMount={() => monaco.editor.defineTheme('labquest', {
      base: 'vs-dark', inherit: true, rules: [],
      colors: { 'editor.background': '#090E1B', 'editor.lineHighlightBackground': '#111827', 'editorCursor.foreground': '#8B5CF6', 'editor.selectionBackground': '#8B5CF650' },
    })}
    loading={<p role="status" className="p-6 text-sm text-slate-300">Loading code editor…</p>}
    onMount={(editor) => {
      subscription.current?.dispose()
      subscription.current = editor.onDidPaste((event) => {
        const text = editor.getModel()?.getValueInRange(event.range) || ''
        const metadata = pasteMetadata(text)
        if (metadata) pasteCallback.current?.(metadata)
      })
      editor.addAction({ id: 'labquest-exit-editor', label: 'LabQuest: Leave code editor', keybindings: [monaco.KeyCode.F6], run: onExit })
    }}
    options={{
      ariaLabel: 'Code editor. Press F6 to leave the editor. Control M toggles Tab moving focus.',
      accessibilitySupport: 'on',
      automaticLayout: true,
      minimap: { enabled: false },
      fontSize: 14,
      lineNumbers: 'on',
      scrollBeyondLastLine: false,
      wordWrap: 'on',
      padding: { top: 16 },
      tabSize: 4,
    }}
  />
}
