import { languages, programs } from '../programs/sampleData'

export const languageModes = { C: 'c', 'C++': 'cpp', Java: 'java', Python: 'python' }
export const starterCode = {
  C: '#include <stdio.h>\n\nint main(void) {\n    // Read input and write your solution here.\n    return 0;\n}\n',
  'C++': '#include <iostream>\n\nint main() {\n    // Read input and write your solution here.\n    return 0;\n}\n',
  Java: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        // Read input and write your solution here.\n    }\n}\n',
  Python: '# Read input and write your solution here.\ndef main():\n    pass\n\nif __name__ == "__main__":\n    main()\n',
}

export function findProgram(id) { return programs.find((program) => program.id === id) }
export function supportedLanguages(program) {
  return (program.supportedLanguages ?? languages).filter((language) => languages.includes(language))
}
export function createDrafts(allowed) { return Object.fromEntries(allowed.map((language) => [language, starterCode[language]])) }
export function updateDraft(drafts, language, value) {
  return Object.hasOwn(drafts, language) ? { ...drafts, [language]: value ?? '' } : drafts
}
