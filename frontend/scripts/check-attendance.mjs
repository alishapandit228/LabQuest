import assert from 'node:assert/strict'
import React from 'react'
import { renderToString } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { createServer } from 'vite'

const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const { attendanceReducer: reduce, initialSession, validateCode, codingUnlocked, DEMO_CODE } = await vite.ssrLoadModule('/src/components/attendance/state.js')
  assert.match(validateCode('', initialSession), /Enter/)
  assert.match(validateCode(DEMO_CODE, initialSession), /No active/)
  let state = reduce({}, { type: 'start', classroomId: 'programming-basics' })
  assert.equal(state['programming-basics'].status, 'Active')
  assert.match(validateCode('wrong', state['programming-basics']), /Invalid/)
  assert.equal(validateCode(` ${DEMO_CODE.toLowerCase()} `, state['programming-basics']), '')
  assert.equal(reduce(state, { type: 'confirm', classroomId: 'programming-basics', code: 'wrong' }), state)
  state = reduce(state, { type: 'confirm', classroomId: 'programming-basics', code: DEMO_CODE })
  assert.equal(codingUnlocked(state['programming-basics']), true)
  state = reduce(state, { type: 'start', classroomId: 'data-structures' })
  assert.equal(codingUnlocked(state['data-structures']), false)
  assert.equal(codingUnlocked(state['programming-basics']), true)
  state = reduce(state, { type: 'end', classroomId: 'programming-basics' })
  assert.equal(codingUnlocked(state['programming-basics']), false)
  assert.equal(state['programming-basics'].status, 'Ended')
  assert.equal(reduce(state, { type: 'confirm', classroomId: 'programming-basics', code: DEMO_CODE }), state)
  state = reduce(state, { type: 'start', classroomId: 'programming-basics' })
  assert.equal(state['programming-basics'].confirmed, false)
  const { default: AttendancePage } = await vite.ssrLoadModule('/src/pages/AttendancePage.jsx')
  const { PreviewContext } = await vite.ssrLoadModule('/src/context/PreviewContext.js')
  const page = renderToString(React.createElement(MemoryRouter, null, React.createElement(PreviewContext.Provider, { value: { role: 'student', setRole() {} } }, React.createElement(AttendancePage))))
  assert.match(page, /Select a classroom/)
  assert.match(page, /Attendance UI preview only/)
  console.log('PASS: session start/end/restart, empty/invalid/matching codes, coding indicator, classroom state isolation, and attendance page rendering.')
} finally { await vite.close() }
