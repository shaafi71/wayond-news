import { useEffect } from 'react'
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import { configureApiAuth } from './lib/api'
import Layout from './components/Layout'
import LoginPage from './pages/LoginPage'
import Dashboard from './pages/Dashboard'
import Posts from './pages/Posts'
import NewsSearch from './pages/NewsSearch'
import NewsFilter from './pages/NewsFilter'
import AutoPosts from './pages/AutoPosts'
import PublishedPosts from './pages/PublishedPosts'

// ── Wire api.js interceptors to AuthContext ───────────────────────────────────
function ApiAuthBridge() {
  const { accessToken, silentRefresh, logout } = useAuth()

  useEffect(() => {
    configureApiAuth({
      getAccessToken:    () => accessToken,
      silentRefresh,
      onUnauthenticated: logout,
    })
  }, [accessToken, silentRefresh, logout])

  return null
}

// ── Route guard ───────────────────────────────────────────────────────────────
function PrivateRoute({ children }) {
  const { accessToken, ready } = useAuth()

  if (!ready) {
    // Still attempting silent refresh — show a minimal loading screen
    return (
      <div style={{
        minHeight: '100vh',
        background: '#0f1a18',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}>
        <div style={{
          width: '32px', height: '32px',
          border: '3px solid #2a3f3b',
          borderTopColor: '#004e41',
          borderRadius: '50%',
          animation: 'spin 0.7s linear infinite',
        }} />
        <style>{`@keyframes spin { to { transform: rotate(360deg); } }`}</style>
      </div>
    )
  }

  // accessToken='' means explicitly logged out; null means unknown (handled above)
  if (!accessToken) return <Navigate to="/login" replace />

  return children
}

// ── App shell ─────────────────────────────────────────────────────────────────
function AppShell() {
  const { accessToken } = useAuth()

  return (
    <Router>
      <ApiAuthBridge />
      <Routes>
        {/* Public */}
        <Route
          path="/login"
          element={accessToken ? <Navigate to="/" replace /> : <LoginPage />}
        />

        {/* Protected */}
        <Route path="/*" element={
          <PrivateRoute>
            <Layout>
              <Routes>
                <Route path="/"             element={<Dashboard />} />
                <Route path="/posts"        element={<Posts />} />
                <Route path="/news-search"  element={<NewsSearch />} />
                <Route path="/news-filter"  element={<NewsFilter />} />
                <Route path="/auto-posts"   element={<AutoPosts />} />
                <Route path="/published"    element={<PublishedPosts />} />
              </Routes>
            </Layout>
          </PrivateRoute>
        } />
      </Routes>
    </Router>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
  )
}
