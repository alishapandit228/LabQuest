import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
 const { pasteMetadata, validateExplanation, changedSnapshots, filterReviews, updateReview } = await vite.ssrLoadModule('/src/components/integrity/logic.js')
 assert.equal(pasteMetadata('a'.repeat(199)), null)
 assert.equal(pasteMetadata('a'.repeat(200), 'time').characters, 200)
 assert.equal(pasteMetadata(Array(10).fill('x').join('\n')).lines, 10)
 assert.equal(pasteMetadata(Array(9).fill('x').join('\n')), null)
 assert.deepEqual(Object.keys(pasteMetadata('x'.repeat(200))), ['timestamp', 'characters', 'lines'])
 assert.ok(validateExplanation('  '))
 assert.equal(validateExplanation('My explanation'), '')
 assert.equal(changedSnapshots({ C: 'a' }, { C: 'a' }, [], 'time').snapshots.length, 0)
 let result = { previous: { C: '' }, snapshots: [] }
 for (let i = 0; i < 15; i++) result = changedSnapshots(result.previous, { C: String(i) }, result.snapshots, String(i))
 assert.equal(result.snapshots.length, 10)
 assert.equal(result.snapshots[0].code, '5')
 const { reviews } = await vite.ssrLoadModule('/src/components/integrity/sampleData.js')
 assert.equal(filterReviews(reviews, { status: 'Pending', classroomId: 'programming-basics' }).length, 1)
 assert.equal(filterReviews(reviews, { student: 'missing' }).length, 0)
 let state = {}
 for (const status of ['Under Review', 'Reviewed', 'Pending']) { state = updateReview(state, 'a', { status }); assert.equal(state.a.status, status) }
 assert.equal(updateReview(state, 'a', { status: 'Penalty' }), state)
 const { IntegrityPage, IntegrityDetailPage } = await vite.ssrLoadModule('/src/pages/IntegrityPages.jsx')
 const { PreviewContext } = await vite.ssrLoadModule('/src/context/PreviewContext.js')
 const render = (Component, path, pattern, role) => renderToString(React.createElement(MemoryRouter, { initialEntries: [path] }, React.createElement(PreviewContext.Provider, { value: { role, setRole() {} } }, React.createElement(Routes, null, React.createElement(Route, { path: pattern, element: React.createElement(Component) })))))
 assert.match(render(IntegrityPage, '/integrity', '/integrity', 'faculty'), /Faculty review queue/)
 const student = render(IntegrityDetailPage, '/integrity/demo-review-2', '/integrity/:reviewId', 'student')
 assert.doesNotMatch(student, /Sample note:|Sample Student B|review-notes|Sample Python draft/)
 assert.match(render(IntegrityDetailPage, '/integrity/missing', '/integrity/:reviewId', 'faculty'), /Review not found/)
 console.log('PASS: integrity route/privacy rendering, queue filters, review transitions, explanation, paste thresholds/metadata, snapshot changes/retention, unknown reviews.')
} finally { await vite.close() }
