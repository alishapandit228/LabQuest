import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Routes, Route } from 'react-router-dom'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { validateProgram, removeCase } = await vite.ssrLoadModule('/src/components/programs/validation.js')
  const valid = { classroom: 'programming-basics', week: '1', title: 'Sum', statement: 'Add', input: 'Two integers', output: 'Sum', constraints: 'Small integers', marks: '10', explanationPrompt: 'Explain your approach.' }
  const cases = [{ id: 1, visibility: 'public', input: '', output: '5', weight: '4' }, { id: 2, visibility: 'hidden', input: 'LOCAL_HIDDEN_INPUT', output: 'LOCAL_HIDDEN_OUTPUT', weight: '6' }]
  assert.deepEqual(validateProgram(valid, ['Python'], cases), {})
  for (const week of ['0', '-1', '1.5', 'Infinity']) assert.ok(validateProgram({ ...valid, week }, ['C'], cases).week)
  assert.ok(validateProgram(valid, [], cases).languages)
  assert.ok(validateProgram(valid, ['Ruby'], cases).languages)
  assert.ok(validateProgram({ ...valid, classroom: 'unknown' }, ['Java'], cases).classroom)
  assert.ok(validateProgram({ ...valid, title: ' ' }, ['C++'], cases).title)
  assert.ok(validateProgram({ ...valid, marks: '11' }, ['C'], cases).cases)
  assert.ok(validateProgram(valid, ['C'], []).cases)
  assert.ok(validateProgram(valid, ['C'], [{ ...cases[0], weight: '-1' }])['case-1-weight'])
  assert.ok(validateProgram(valid, ['C'], [{ ...cases[0], output: ' ' }])['case-1-output'])
  assert.deepEqual(removeCase(cases, 1), [cases[1]])
  assert.equal(cases.length, 2, 'Removing a row must not mutate existing state')

  const { PreviewContext } = await vite.ssrLoadModule('/src/context/PreviewContext.js')
  const { WeeklyProgramsPage, ProgramDetailPage, WeekAccordion } = await vite.ssrLoadModule('/src/pages/WeeklyProgramPages.jsx')
  const { programs } = await vite.ssrLoadModule('/src/components/programs/sampleData.js')
  const { default: ProgramForm } = await vite.ssrLoadModule('/src/components/programs/ProgramForm.jsx')
  const render = (Component, path, pattern, role = 'student') => renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(PreviewContext.Provider, { value: { role, setRole() {} } }, React.createElement(Routes, null, React.createElement(Route, { path: pattern, element: React.createElement(Component) })))))
  assert.match(render(WeeklyProgramsPage, '/weekly-programs', '/weekly-programs'), /Select a classroom/)
  assert.match(render(WeeklyProgramsPage, '/weekly-programs?classroom=data-structures', '/weekly-programs'), /No weekly programs yet/)
  const list = render(WeeklyProgramsPage, '/weekly-programs?classroom=programming-basics', '/weekly-programs')
  assert.match(list, /href="\/weekly-programs\/sum-two"/)
  assert.doesNotMatch(list, /Create Weekly Program/)
  assert.match(render(WeeklyProgramsPage, '/weekly-programs', '/weekly-programs', 'faculty'), /Create Weekly Program/)
  const accordion = renderToString(React.createElement(MemoryRouter, null, React.createElement(WeekAccordion, { week: 1, items: programs.filter((program) => program.week === 1) })))
  assert.match(accordion, /<details[^>]*><summary/)
  assert.doesNotMatch(accordion, /<details[^>]* open/)
  const detail = render(ProgramDetailPage, '/weekly-programs/sum-two', '/weekly-programs/:programId')
  assert.match(detail, /Public sample test cases/)
  assert.match(detail, /classroom=programming-basics/)
  assert.doesNotMatch(detail, /LOCAL_HIDDEN_INPUT|LOCAL_HIDDEN_OUTPUT/)
  assert.match(render(ProgramDetailPage, '/weekly-programs/missing', '/weekly-programs/:programId'), /Program not found/)
  for (const program of programs) {
    assert.equal('hiddenTests' in program, false)
    assert.ok(program.tests.every((test) => !('hidden' in test)))
  }
  const form = renderToString(React.createElement(ProgramForm, { onClose() {} }))
  assert.match(form, /Hidden · Local form only/)
  assert.match(form, /Add test case/)
  assert.match(form, /Remove test case/)
  const { LoginPage, RegisterPage, ForgotPasswordPage } = await vite.ssrLoadModule('/src/pages/AuthPages.jsx')
  for (const Component of [LoginPage, RegisterPage, ForgotPasswordPage]) assert.match(render(Component, '/test', '/test'), /Form submission is unavailable/)
  const { ClassroomsPage, ClassroomDetailPage } = await vite.ssrLoadModule('/src/pages/ClassroomPages.jsx')
  assert.match(render(ClassroomsPage, '/classrooms', '/classrooms'), /Enrolled classrooms/)
  assert.match(render(ClassroomDetailPage, '/classrooms/programming-basics', '/classrooms/:classroomId'), /weekly-programs\?classroom=programming-basics/)
  const { default: Dashboard } = await vite.ssrLoadModule('/src/components/dashboard/Dashboard.jsx')
  assert.match(render(Dashboard, '/dashboard', '/dashboard'), /Your learning, in focus/)
  console.log('PASS: program validation, weight totals, row removal, native accordion structure, list/detail/empty/not-found rendering, preview role views, public fixtures, and existing page rendering.')
} finally {
  await vite.close()
}
