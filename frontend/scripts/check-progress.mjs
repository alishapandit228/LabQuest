import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'
const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
 const { studentRows, summarize, facultyRows, average, classroomPrograms } = await vite.ssrLoadModule('/src/components/progress/data.js')
 const rows = studentRows('programming-basics', 0)
 assert.deepEqual(summarize(rows), { assigned: 3, completed: 1, completion: 33, averageMarks: 80 })
 assert.equal(summarize(studentRows('programming-basics', 1)).averageMarks, 80)
 assert.equal(summarize(studentRows('programming-basics', 2)).averageMarks, null)
 assert.equal(classroomPrograms('programming-basics', '1').length, 2)
 assert.equal(studentRows('programming-basics', 0, '2')[0].progressStatus, 'Not Started')
 assert.equal(facultyRows('programming-basics', '2')[0].assigned, 1)
 assert.equal(average([null, 80, 80]), 80)
 assert.equal(average([]), null)
 assert.deepEqual(studentRows('data-structures', 0), [])
 assert.deepEqual(facultyRows('unknown'), [])
 assert.equal(summarize([]).completion, null)
 const { default: Page } = await vite.ssrLoadModule('/src/pages/ProgressPage.jsx')
 const { PreviewContext } = await vite.ssrLoadModule('/src/context/PreviewContext.js')
 for (const role of ['student', 'faculty']) {
 const html = renderToString(React.createElement(MemoryRouter, null, React.createElement(PreviewContext.Provider, { value: { role, setRole() {} } }, React.createElement(Page))))
 assert.match(html, /Select a classroom/)
 assert.match(html, /Demonstration data only/)
 }
 console.log('PASS: completion/marks calculations, unevaluated scores, empty/unknown classrooms, week filters, and role page rendering.')
} finally { await vite.close() }
