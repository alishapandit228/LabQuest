import Sidebar from './components/layout/Sidebar'
import Header from './components/layout/Header'
import Dashboard from './components/dashboard/Dashboard'

export default function App() {
  return (
    <>
      <a href="#main-content" className="sr-only fixed top-3 left-3 z-50 rounded-lg bg-primary px-4 py-3 text-white focus:not-sr-only">Skip to main content</a>
      <Sidebar />
      <div className="min-h-screen lg:pl-64">
        <Header />
        <Dashboard />
      </div>
    </>
  )
}
