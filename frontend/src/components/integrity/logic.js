export const reviewStatuses = ['Pending', 'Under Review', 'Reviewed']
export const SNAPSHOT_LIMIT = 10
export function validateExplanation(text) { return text.trim() ? '' : 'Explain your approach before validating the preview.' }
export function pasteMetadata(text, timestamp = new Date().toISOString()) {
  const characters = text.length
  const lines = text.split(/\r\n|\r|\n/).length
  return characters >= 200 || lines >= 10 ? { timestamp, characters, lines } : null
}
export function changedSnapshots(previous, drafts, snapshots, timestamp) {
  const added = Object.entries(drafts).filter(([language, code]) => previous[language] !== code).map(([language, code]) => ({ language, code, timestamp }))
  return { previous: { ...drafts }, snapshots: [...snapshots, ...added].slice(-SNAPSHOT_LIMIT) }
}
export function filterReviews(reviews, filters) {
  return reviews.filter((review) => Object.entries(filters).every(([key, value]) => !value || review[key] === value))
}
export function updateReview(state, id, patch) {
  if (patch.status && !reviewStatuses.includes(patch.status)) return state
  return { ...state, [id]: { ...state[id], ...patch } }
}
