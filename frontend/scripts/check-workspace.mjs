import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { findProgram, supportedLanguages, createDrafts, updateDraft, starterCode } = await vite.ssrLoadModule('/src/components/workspace/drafts.js')
  assert.equal(findProgram('unknown'), undefined)
  assert.equal(findProgram('sum-two').title, 'Sum of two integers')
  assert.deepEqual(supportedLanguages(findProgram('sum-two')), ['C', 'C++', 'Java', 'Python'])
  assert.deepEqual(supportedLanguages({ supportedLanguages: ['Python', 'Ruby'] }), ['Python'])
  const original = createDrafts(['C', 'Python'])
  const edited = updateDraft(original, 'C', '// Edited C')
  const switched = updateDraft(edited, 'Python', 'print("draft")')
  assert.equal(switched.C, '// Edited C')
  assert.equal(switched.Python, 'print("draft")')
  assert.equal(original.C, starterCode.C)
  assert.equal(updateDraft(switched, 'Java', 'not allowed'), switched)
  assert.equal(updateDraft(switched, 'C', '').C, '')
  const { default: Workspace } = await vite.ssrLoadModule('/src/pages/CodingWorkspacePage.jsx')
  const render = (id) => renderToString(React.createElement(MemoryRouter, { initialEntries: [`/workspace/${id}`] }, React.createElement(Routes, null, React.createElement(Route, { path: '/workspace/:programId', element: React.createElement(Workspace) })) ))
  assert.match(render('unknown'), /Program not found/)
  const page = render('sum-two')
  assert.match(page, /Sum of two integers/)
  assert.match(page, /Console \/ Results/)
  assert.match(page, /disabled=""[^>]*>Run/)
  assert.match(page, /disappear on refresh/)
  console.log('PASS: program lookup, language filtering, independent drafts, empty drafts, immutable updates, workspace and not-found rendering, and disabled execution controls.')
} finally { await vite.close() }
