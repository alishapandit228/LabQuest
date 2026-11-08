import { classrooms } from '../classrooms/sampleData'
import { programs } from '../programs/sampleData'

// Fictional review fixtures only, unrelated to local workspace activity.
export const reviews = [
  { id: 'demo-review-1', classroomId: classrooms[0].id, student: classrooms[0].members[0], programId: programs[0].id, status: 'Pending', explanation: 'I read the two integers, added them, and printed the result.', alerts: [{ timestamp: 'Sample time 10:02', characters: 220, lines: 11 }], notes: '', snapshots: [{ timestamp: 'Sample time 10:01', code: '# Sample Python draft\na, b = map(int, input().split())' }, { timestamp: 'Sample time 10:02', code: '# Sample Python draft\na, b = map(int, input().split())\nprint(a + b)' }] },
  { id: 'demo-review-2', classroomId: classrooms[0].id, student: classrooms[0].members[1], programId: programs[2].id, status: 'Reviewed', explanation: '', alerts: [], notes: 'Sample note: ask the student to explain their approach.', snapshots: [{ timestamp: 'Sample time 11:00', code: '# Sample draft\nvalues = []' }, { timestamp: 'Sample time 11:01', code: '# Sample draft\nvalues = list(map(int, input().split()))' }] },
]
