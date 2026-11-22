import AcceptInvitation from "./pages/AcceptInvitation";
import { useEffect } from "react";
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import PreviewProvider from "./context/PreviewProvider";
import { usePreviewRole } from "./context/PreviewContext";
import Sidebar from "./components/layout/Sidebar";
import Header from "./components/layout/Header";
import { LoginPage, RegisterPage, ForgotPasswordPage } from "./pages/AuthPages";
import ResetPassword from "./pages/ResetPassword";
import { LiveClassrooms, LiveClassroomDetail } from "./pages/LiveClassrooms";
import {
  LiveWeeklyPrograms,
  LiveAssignmentDetail,
} from "./pages/LiveAssignments";
import LiveWorkspace from "./pages/LiveWorkspace";
import {
  LiveDashboard,
  LiveAttendance,
  LiveProgress,
  LiveIntegrity,
  LiveAdmin,
} from "./pages/LivePortal";

function RouteFocus() {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title =
      "LabQuest · " + (pathname.split("/")[1] || "Learning workspace");
    document.querySelector("main")?.focus();
  }, [pathname]);
  return null;
}
function Protected({ children, admin = false }) {
  const { user, loading } = usePreviewRole();
  const location = useLocation();
  if (loading)
    return (
      <p role="status" className="p-8">
        Restoring your session…
      </p>
    );
  if (!user)
    return (
      <Navigate
        to="/login"
        state={{ from: location.pathname + location.search }}
        replace
      />
    );
  if (admin && user.role !== "admin")
    return <Navigate to="/dashboard" replace />;
  return children;
}
function Layout({ children }) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only fixed top-3 left-3 z-50 rounded-lg bg-primary px-4 py-3 focus:not-sr-only"
      >
        Skip to main content
      </a>
      <Sidebar />
      <div className="min-h-screen min-w-0 lg:pl-64">
        <Header />
        {children}
      </div>
    </>
  );
}
function Home() {
  const { user, loading } = usePreviewRole();
  if (loading) return <p role="status">Loading…</p>;
  return <Navigate to={user ? "/dashboard" : "/login"} replace />;
}
export default function App() {
  return (
    <BrowserRouter>
      <PreviewProvider>
        <RouteFocus />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          {[
            ["/invitations/accept", AcceptInvitation],
            ["/dashboard", LiveDashboard],
            ["/classrooms", LiveClassrooms],
            ["/classrooms/:classroomId", LiveClassroomDetail],
            ["/weekly-programs", LiveWeeklyPrograms],
            ["/weekly-programs/:programId", LiveAssignmentDetail],
            ["/assignments/:assignmentId", LiveAssignmentDetail],
            ["/workspace/:programId", LiveWorkspace],
            ["/attendance", LiveAttendance],
            ["/progress", LiveProgress],
            ["/integrity", LiveIntegrity],
            ["/integrity/:reviewId", LiveIntegrity],
          ].map(([path, Component]) => (
            <Route
              key={path}
              path={path}
              element={
                <Protected>
                  <Layout>
                    <Component />
                  </Layout>
                </Protected>
              }
            />
          ))}
          <Route
            path="/admin"
            element={
              <Protected admin>
                <Layout>
                  <LiveAdmin />
                </Layout>
              </Protected>
            }
          />
          <Route
            path="*"
            element={
              <Layout>
                <main id="main-content" tabIndex={-1} className="p-8">
                  <h1 className="text-3xl">Page not found</h1>
                  <a
                    href="/dashboard"
                    className="mt-4 inline-block text-violet-300 underline"
                  >
                    Return to dashboard
                  </a>
                </main>
              </Layout>
            }
          />
        </Routes>
      </PreviewProvider>
    </BrowserRouter>
  );
}
