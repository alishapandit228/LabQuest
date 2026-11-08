import { useState } from 'react'
import { PreviewContext } from './PreviewContext'

export default function PreviewProvider({ children }) {
  const [role, setRole] = useState('student')
  return <PreviewContext.Provider value={{ role, setRole }}>{children}</PreviewContext.Provider>
}
