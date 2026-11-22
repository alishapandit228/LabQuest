import { useEffect } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ClassroomsPage, ClassroomDetailPage } from './pages/ClassroomPages'
import { WeeklyProgramsPage, ProgramDetailPage } from './pages/WeeklyProgramPages'
import { IntegrityPage, IntegrityDetailPage } from './pages/IntegrityPages'
import ProgressPage from './pages/ProgressPage'
import AttendancePage from './pages/AttendancePage'
import CodingWorkspacePage from './pages/CodingWorkspacePage'
import PreviewProvider from './context/PreviewProvider'
import { usePreviewRole } from './context/PreviewContext'
import Sidebar from './components/layout/Sidebar'
import Header from './components/layout/Header'
import Dashboard from './components/dashboard/Dashboard'
import { LoginPage, RegisterPage, ForgotPasswordPage } from './pages/AuthPages'

function RouteFocus() {
  const { pathname } = useLocation()
  useEffect(() => {
    const titles = { '/login': 'Login', '/register': 'Registration', '/forgot-password': 'Forgot password', '/dashboard': 'Dashboard preview', '/attendance': 'Attendance preview', '/progress': 'Progress preview', '/integrity': 'Smart Integrity preview' }
    document.title = `${titles[pathname] || (pathname.startsWith('/integrity/') ? 'Integrity review preview' : pathname.startsWith('/workspace/') ? 'Coding Workspace preview' : pathname.startsWith('/classrooms') ? 'Classrooms preview' : pathname.startsWith('/weekly-programs') ? 'Weekly Programs preview' : 'LabQuest')} · LabQuest`
    document.querySelector('main')?.focus()
  }, [pathname])
  return null
}

function RequireLogin({ children }) {
  const { user } = usePreviewRole()
  return user ? children : <Navigate to="/login" replace />
}

function WorkspacePreview({ children }) {
  return (
    <>
      <a href="#main-content" className="sr-only fixed top-3 left-3 z-50 rounded-lg bg-primary px-4 py-3 text-white focus:not-sr-only">Skip to main content</a>
      <Sidebar />
      <div className="min-h-screen lg:pl-64">
        <Header />
        {children}
      </div>
    </>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <PreviewProvider>
        <RouteFocus />
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/dashboard" element={<RequireLogin><WorkspacePreview><Dashboard /></WorkspacePreview></RequireLogin>} />
          <Route path="/classrooms" element={<RequireLogin><WorkspacePreview><ClassroomsPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/classrooms/:classroomId" element={<RequireLogin><WorkspacePreview><ClassroomDetailPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/weekly-programs" element={<RequireLogin><WorkspacePreview><WeeklyProgramsPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/weekly-programs/:programId" element={<RequireLogin><WorkspacePreview><ProgramDetailPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/workspace/:programId" element={<RequireLogin><WorkspacePreview><CodingWorkspacePage /></WorkspacePreview></RequireLogin>} />
          <Route path="/attendance" element={<RequireLogin><WorkspacePreview><AttendancePage /></WorkspacePreview></RequireLogin>} />
          <Route path="/progress" element={<RequireLogin><WorkspacePreview><ProgressPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/integrity" element={<RequireLogin><WorkspacePreview><IntegrityPage /></WorkspacePreview></RequireLogin>} />
          <Route path="/integrity/:reviewId" element={<RequireLogin><WorkspacePreview><IntegrityDetailPage /></WorkspacePreview></RequireLogin>} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </PreviewProvider>
    </BrowserRouter>
  )
}
