/**
 * AuthContext — access token persisted in localStorage so page refresh
 * doesn't log the user out. Token expires after 24 hours.
 */
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import axios from 'axios'

const API_URL = ''   // served via nginx proxy — all /api/... paths work on same origin

const AuthContext = createContext(null)

const ACCESS_EXPIRE_MS  = 24 * 60 * 60 * 1000   // 24 h
const REFRESH_BEFORE_MS =  5 * 60 * 1000         // refresh 5 min before expiry

const LS_TOKEN_KEY    = 'binayah_access_token'
const LS_USERNAME_KEY = 'binayah_username'
const LS_EXPIRY_KEY   = 'binayah_token_expiry'

// Bare axios — no auth header, used only for login/refresh/logout
const authAxios = axios.create({ baseURL: API_URL, withCredentials: true })

function loadStoredSession() {
  try {
    const token  = localStorage.getItem(LS_TOKEN_KEY)
    const user   = localStorage.getItem(LS_USERNAME_KEY)
    const expiry = parseInt(localStorage.getItem(LS_EXPIRY_KEY) || '0', 10)
    if (token && user && expiry > Date.now()) return { token, user, expiry }
  } catch {}
  return null
}

function saveSession(token, user) {
  try {
    localStorage.setItem(LS_TOKEN_KEY,    token)
    localStorage.setItem(LS_USERNAME_KEY, user)
    localStorage.setItem(LS_EXPIRY_KEY,   String(Date.now() + ACCESS_EXPIRE_MS))
  } catch {}
}

function clearSession() {
  try {
    localStorage.removeItem(LS_TOKEN_KEY)
    localStorage.removeItem(LS_USERNAME_KEY)
    localStorage.removeItem(LS_EXPIRY_KEY)
  } catch {}
}

export function AuthProvider({ children }) {
  const stored = loadStoredSession()

  const [accessToken, setAccessToken] = useState(stored?.token || null)
  const [username,    setUsername]     = useState(stored?.user  || null)
  const [ready, setReady]              = useState(!!stored)
  const refreshTimer                   = useRef(null)

  const clearTimer = () => {
    if (refreshTimer.current) clearTimeout(refreshTimer.current)
  }

  const scheduleRefresh = useCallback((delayMs) => {
    clearTimer()
    refreshTimer.current = setTimeout(
      () => doSilentRefresh(),
      Math.max(delayMs - REFRESH_BEFORE_MS, 10_000)
    )
  }, [])

  const applyToken = useCallback((token, user) => {
    saveSession(token, user)
    setAccessToken(token)
    setUsername(user)
    scheduleRefresh(ACCESS_EXPIRE_MS)
  }, [scheduleRefresh])

  async function doSilentRefresh() {
    try {
      const res = await authAxios.post('/api/auth/refresh')
      applyToken(res.data.access_token, res.data.username)
      return res.data.access_token
    } catch {
      clearSession()
      setAccessToken('')
      setUsername(null)
      clearTimer()
      return null
    }
  }

  const silentRefresh = useCallback(() => doSilentRefresh(), [applyToken])

  useEffect(() => {
    if (stored) {
      scheduleRefresh(stored.expiry - Date.now())
    } else {
      doSilentRefresh().finally(() => setReady(true))
    }
    return clearTimer
  }, [])

  const login = useCallback(async (user, password) => {
    try {
      const res = await authAxios.post('/api/auth/login', { username: user, password })
      applyToken(res.data.access_token, res.data.username)
    } catch (err) {
      throw new Error(err.response?.data?.detail || 'Login failed')
    }
  }, [applyToken])

  const logout = useCallback(async () => {
    clearTimer()
    clearSession()
    try { await authAxios.post('/api/auth/logout') } catch {}
    setAccessToken('')
    setUsername(null)
  }, [])

  return (
    <AuthContext.Provider value={{ accessToken, username, ready, login, logout, silentRefresh }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}