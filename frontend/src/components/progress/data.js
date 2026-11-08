import { classrooms } from '../classrooms/sampleData'
import { programs } from '../programs/sampleData'

// Demonstration fixtures only. Scores and attendance are not evaluated results.
const demoStudents = [
  { attendance: 90, label: 'On track', states: ['Completed', 'Not Started', 'In Progress'], scores: [8, null, null] },
  { attendance: 75, label: 'Building momentum', states: ['Completed', 'In Progress', 'Completed'], scores: [7, null, 9] },
  { attendance: 50, label: 'Needs attention (sample)', states: ['Not Started', 'Not Started', 'In Progress'], scores: [null, null, null] },
]

export function classroomPrograms(classroomId, week = 'all') {
  return programs.filter((program) => program.classroomId === classroomId && (week === 'all' || program.week === Number(week)))
}
export function studentRows(classroomId, studentIndex, week = 'all') {
  const fixture = classroomId === 'programming-basics' ? demoStudents[studentIndex] : undefined
  if (!fixture) return []
  const all = classroomPrograms(classroomId)
  return classroomPrograms(classroomId, week).map((program) => {
    const index = all.findIndex((item) => item.id === program.id)
    return { ...program, progressStatus: fixture.states[index], earned: fixture.scores[index] }
  })
}
export function summarize(rows) {
  const completed = rows.filter((row) => row.progressStatus === 'Completed')
  const graded = rows.filter((row) => row.earned !== null)
  const possible = graded.reduce((sum, row) => sum + row.marks, 0)
  return {
    assigned: rows.length, completed: completed.length,
    completion: rows.length ? Math.round(completed.length / rows.length * 100) : null,
    averageMarks: possible ? Math.round(graded.reduce((sum, row) => sum + row.earned, 0) / possible * 100) : null,
  }
}
export function facultyRows(classroomId, week = 'all') {
  const classroom = classrooms.find((room) => room.id === classroomId)
  if (!classroom || !classroomPrograms(classroomId, week).length) return []
  return classroom.members.map((name, index) => ({ id: `${classroomId}-${index}`, name, index, attendance: demoStudents[index].attendance, label: demoStudents[index].label, ...summarize(studentRows(classroomId, index, week)) }))
}
export function average(values) {
  const available = values.filter((value) => value !== null)
  return available.length ? Math.round(available.reduce((sum, value) => sum + value, 0) / available.length) : null
}
