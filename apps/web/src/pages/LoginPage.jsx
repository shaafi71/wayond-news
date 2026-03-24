import { useState } from 'react'
import { useAuth } from '../context/AuthContext'

export default function LoginPage() {
  const { login } = useAuth()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError]       = useState('')
  const [loading, setLoading]   = useState(false)

  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username.trim(), password)
    } catch (err) {
      setError(err.message || 'Invalid username or password')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: '#06100c',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      fontFamily: "'Inter', sans-serif",
      padding: '24px',
    }}>
      <div style={{ width: '100%', maxWidth: '400px' }}>

        {/* Logo / Brand */}
        <div style={{ textAlign: 'center', marginBottom: '40px' }}>
          <div style={{
            width: '56px', height: '56px',
            background: '#00875a',
            borderRadius: '14px',
            display: 'inline-flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: '16px',
          }}>
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
              <path d="M12 2L2 7l10 5 10-5-10-5z" fill="#d1ae4a"/>
              <path d="M2 17l10 5 10-5M2 12l10 5 10-5" stroke="#d1ae4a" strokeWidth="1.5"
                strokeLinecap="round" strokeLinejoin="round"/>
            </svg>
          </div>
          <h1 style={{ color: '#ffffff', fontSize: '22px', fontWeight: 700, margin: '0 0 6px' }}>
            FydBlock
          </h1>
          <p style={{ color: '#6b7f7c', fontSize: '14px', margin: 0 }}>
            News Automation
          </p>
        </div>

        {/* Card */}
        <div style={{
          background: '#0d1f18',
          borderRadius: '16px',
          border: '1px solid #1a3028',
          padding: '36px 32px',
        }}>
          <h2 style={{ color: '#e8f0ee', fontSize: '18px', fontWeight: 600, margin: '0 0 24px' }}>
            Sign in to your account
          </h2>

          <form onSubmit={handleSubmit}>
            {/* Username */}
            <div style={{ marginBottom: '16px' }}>
              <label style={{ display: 'block', color: '#9ab5b0', fontSize: '13px',
                fontWeight: 500, marginBottom: '8px' }}>
                Username
              </label>
              <input
                type="text"
                autoComplete="username"
                autoFocus
                value={username}
                onChange={e => setUsername(e.target.value)}
                placeholder="Enter your username"
                required
                style={{
                  width: '100%',
                  background: '#06100c',
                  border: `1px solid ${error ? '#e05252' : '#1a3028'}`,
                  borderRadius: '8px',
                  padding: '11px 14px',
                  color: '#e8f0ee',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.15s',
                }}
                onFocus={e => { if (!error) e.target.style.borderColor = '#00875a' }}
                onBlur={e  => { if (!error) e.target.style.borderColor = '#1a3028' }}
              />
            </div>

            {/* Password */}
            <div style={{ marginBottom: '24px' }}>
              <label style={{ display: 'block', color: '#9ab5b0', fontSize: '13px',
                fontWeight: 500, marginBottom: '8px' }}>
                Password
              </label>
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                placeholder="Enter your password"
                required
                style={{
                  width: '100%',
                  background: '#06100c',
                  border: `1px solid ${error ? '#e05252' : '#1a3028'}`,
                  borderRadius: '8px',
                  padding: '11px 14px',
                  color: '#e8f0ee',
                  fontSize: '14px',
                  outline: 'none',
                  boxSizing: 'border-box',
                  transition: 'border-color 0.15s',
                }}
                onFocus={e => { if (!error) e.target.style.borderColor = '#00875a' }}
                onBlur={e  => { if (!error) e.target.style.borderColor = '#1a3028' }}
              />
            </div>

            {/* Error */}
            {error && (
              <div style={{
                background: '#2d1515',
                border: '1px solid #5a2020',
                borderRadius: '8px',
                padding: '10px 14px',
                color: '#f08080',
                fontSize: '13px',
                marginBottom: '20px',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <span>⚠</span> {error}
              </div>
            )}

            {/* Submit */}
            <button
              type="submit"
              disabled={loading}
              style={{
                width: '100%',
                background: loading ? '#1a3028' : '#00875a',
                color: loading ? '#6b7f7c' : '#ffffff',
                border: 'none',
                borderRadius: '8px',
                padding: '12px',
                fontSize: '14px',
                fontWeight: 600,
                cursor: loading ? 'not-allowed' : 'pointer',
                transition: 'background 0.15s',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '8px',
              }}
            >
              {loading ? (
                <>
                  <span style={{
                    width: '14px', height: '14px',
                    border: '2px solid #6b7f7c',
                    borderTopColor: '#9ab5b0',
                    borderRadius: '50%',
                    display: 'inline-block',
                    animation: 'spin 0.7s linear infinite',
                  }} />
                  Signing in…
                </>
              ) : 'Sign in'}
            </button>
          </form>
        </div>

        <p style={{ textAlign: 'center', color: '#3d5550', fontSize: '12px', marginTop: '24px' }}>
          FydBlock · AI Trading News Platform
        </p>
      </div>

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        input::placeholder { color: #3d5550; }
      `}</style>
    </div>
  )
}
