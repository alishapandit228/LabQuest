export const DEMO_CODE = 'LQ-DEMO'
export const initialSession = { status: 'Not started', confirmed: false }

export function validateCode(code, session) {
  if (!code.trim()) return 'Enter the demo attendance code.'
  if (session.status !== 'Active') return 'No active demo session. Start a session in Faculty preview first.'
  if (code.trim().toUpperCase() !== DEMO_CODE) return 'Invalid demo code. Use the displayed DEMO code for this preview.'
  return ''
}

export function attendanceReducer(state, action) {
  const current = state[action.classroomId] || initialSession
  let next
  if (action.type === 'start' && current.status !== 'Active') next = { status: 'Active', confirmed: false }
  if (action.type === 'end' && current.status === 'Active') next = { status: 'Ended', confirmed: false }
  if (action.type === 'confirm' && !validateCode(action.code, current)) next = { ...current, confirmed: true }
  return next ? { ...state, [action.classroomId]: next } : state
}

export function codingUnlocked(session) { return session.status === 'Active' && session.confirmed }

export function sampleRoster(classroom, session) {
  return classroom.members.map((name, index) => ({ name: index === 0 ? `${name} (you in demo)` : name, status: (index === 0 ? session.confirmed : index === 1) ? 'Present' : 'Absent' }))
}

export const sampleHistory = {
  'programming-basics': [
    { id: 'sample-1', label: 'Sample session 1', status: 'Ended', present: 2, total: 3, student: 'Present' },
    { id: 'sample-2', label: 'Sample session 2', status: 'Ended', present: 1, total: 3, student: 'Absent' },
  ],
}
