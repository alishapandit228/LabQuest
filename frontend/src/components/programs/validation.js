import { languages } from './sampleData'
import { classrooms } from '../classrooms/sampleData'

export function validateProgram(values, selectedLanguages, cases) {
  const errors = {}
  for (const key of ['classroom', 'week', 'title', 'statement', 'input', 'output', 'constraints', 'explanationPrompt', 'marks']) {
    if (!String(values[key] || '').trim()) errors[key] = 'This field is required.'
  }
  if (!classrooms.some((room) => room.id === values.classroom)) errors.classroom = 'Select a sample classroom.'
  if (!Number.isSafeInteger(Number(values.week)) || Number(values.week) < 1) errors.week = 'Enter a positive whole week number.'
  if (!selectedLanguages.length || selectedLanguages.some((language) => !languages.includes(language))) errors.languages = 'Select at least one supported language.'
  const marks = Number(values.marks)
  if (!Number.isFinite(marks) || marks <= 0) errors.marks = 'Enter positive total marks.'
  if (!cases.length) errors.cases = 'Add at least one test case.'
  let total = 0
  for (const row of cases) {
    const weight = Number(row.weight)
    if (!String(row.output).trim()) errors[`case-${row.id}-output`] = 'Enter expected output.'
    if (!Number.isFinite(weight) || weight <= 0) errors[`case-${row.id}-weight`] = 'Enter a positive mark weight.'
    total += weight
  }
  if (Number.isFinite(total) && Number.isFinite(marks) && Math.abs(total - marks) > 0.000001) errors.cases = 'Test-case weights must add up to total marks.'
  return errors
}

export function removeCase(rows, id) {
  return rows.filter((row) => row.id !== id)
}
