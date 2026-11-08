import { createContext, useContext } from 'react'

export const PreviewContext = createContext(null)
export function usePreviewRole() { return useContext(PreviewContext) }
