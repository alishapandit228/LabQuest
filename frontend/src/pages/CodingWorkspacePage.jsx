import { Component, lazy, Suspense, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { classrooms } from '../components/classrooms/sampleData'
import { createDrafts, findProgram, languageModes, supportedLanguages, updateDraft } from '../components/workspace/drafts'
import ProblemPanel from '../components/workspace/ProblemPanel'
import WorkspaceIntegrity from '../components/integrity/WorkspaceIntegrity'
import useLocalIntegrity from '../components/integrity/useLocalIntegrity'
import ResultsPanel from '../components/workspace/ResultsPanel'

const CodeEditor = lazy(() => import('../components/workspace/CodeEditor'))

class EditorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    return this.state.failed ? <p role="alert" className="p-6 text-sm text-rose-300">The editor could not load. Check your connection and reload the page. Reloading discards unsaved drafts.</p> : this.props.children
  }
}

function ProgramWorkspace({ program }) {
  const allowed = supportedLanguages(program)
  const [language, setLanguage] = useState(allowed[0])
  const [drafts, setDrafts] = useState(() => createDrafts(allowed))
  const integrity = useLocalIntegrity(drafts)
  const [panelWidth, setPanelWidth] = useState(42)
  const exitRef = useRef(null)
  const classroom = classrooms.find((room) => room.id === program.classroomId)
  return <>
    <Link to={`/weekly-programs/${program.id}`} className="text-sm text-violet-300 underline underline-offset-4">← Back to program details</Link>
    <h1 className="mt-5 text-3xl font-bold">{program.title}</h1>
    <p className="my-5 rounded-lg border border-primary/30 bg-primary/10 p-4 text-sm leading-6 text-violet-200">Coding workspace · UI preview only. Drafts live only in memory and disappear on refresh or when leaving this workspace. No autosave, execution, or submission is available.</p>
    <label className="mb-5 hidden items-center gap-4 text-sm text-slate-300 xl:flex" htmlFor="panel-width">Problem panel width<input id="panel-width" type="range" min="30" max="60" value={panelWidth} onChange={(event) => setPanelWidth(Number(event.target.value))} className="accent-primary" /><span>{panelWidth}%</span></label>
    <div className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,var(--problem-width))_minmax(0,1fr)]" style={{ '--problem-width': `${panelWidth}%` }}>
      <ProblemPanel program={program} classroom={classroom} languages={allowed} />
      <section aria-labelledby="editor-heading" className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-card">
        <div className="space-y-4 p-5"><h2 id="editor-heading" className="text-lg font-semibold">Code editor</h2><label htmlFor="code-language" className="block text-sm font-medium">Language</label><select id="code-language" value={language} onChange={(event) => setLanguage(event.target.value)} className="ml-3 rounded-lg border border-slate-500 bg-background p-2">{allowed.map((item) => <option key={item} value={item}>{item}</option>)}</select>
          <p id="editor-help" className="text-xs leading-6 text-slate-300">Each language keeps a separate unsaved draft. Press F6 inside the editor to move to the controls below. Ctrl+M (Control+M on Mac) toggles whether Tab moves focus or indents.</p>
          <a href="#editor-exit" className="inline-block text-sm text-violet-300 underline underline-offset-4" onClick={() => exitRef.current?.focus()}>Skip code editor</a>
        </div>
        <div aria-describedby="editor-help" className="min-w-0 bg-sidebar">
          <EditorBoundary><Suspense fallback={<p role="status" className="h-[440px] p-6 text-sm">Loading code editor…</p>}><CodeEditor onPaste={integrity.recordPaste} language={languageModes[language]} value={drafts[language]} onChange={(value) => setDrafts((current) => updateDraft(current, language, value))} onExit={() => exitRef.current?.focus()} /></Suspense></EditorBoundary>
        </div>
        <div className="space-y-3 p-5"><a id="editor-exit" ref={exitRef} href="#workspace-results" className="inline-block rounded text-sm text-violet-300 underline underline-offset-4">Go to console / results</a><div className="flex gap-3">{['Run', 'Submit'].map((label) => <button key={label} type="button" disabled aria-describedby="execution-help" className="cursor-not-allowed rounded-lg border border-slate-500 bg-slate-700 px-5 py-2 text-sm text-slate-400">{label}</button>)}</div><p id="execution-help" className="text-xs leading-5 text-slate-300">Run and Submit: Available after backend integration.</p></div>
      </section>
    </div>
    <ResultsPanel program={program} />
    <WorkspaceIntegrity prompt={program.explanationPrompt} snapshots={integrity.snapshots} pasteEvents={integrity.pasteEvents} />
  </>
}

export default function CodingWorkspacePage() {
  const { programId } = useParams()
  const program = findProgram(programId)
  return <main id="main-content" tabIndex={-1} className="mx-auto min-w-0 max-w-[1600px] px-4 py-8 sm:px-8">
    {program ? <ProgramWorkspace key={program.id} program={program} /> : <><Link to="/weekly-programs" className="text-violet-300 underline underline-offset-4">← Back to Weekly Programs</Link><h1 className="mt-6 text-3xl font-bold">Program not found</h1><p className="mt-3 text-slate-300">This program is not part of the local sample data. Choose a program from Weekly Programs.</p></>}
  </main>
}
