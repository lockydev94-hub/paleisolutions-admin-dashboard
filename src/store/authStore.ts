import { create } from 'zustand'

interface AuthState {
  token: string | null
  user: any | null
  isAuthenticated: boolean
  freshLogin: boolean          // true only after a real login(), cleared on reload
  login: (token: string, user: any) => void
  logout: () => void
  idleLogout: () => void
}

function decodeTokenPayload(token: string | null): any | null {
  if (!token) return null
  try {
    const payload = token.split('.')[1]
    const base64  = payload.replace(/-/g, '+').replace(/_/g, '/')
    const json    = decodeURIComponent(
      atob(base64).split('').map(c => '%' + c.charCodeAt(0).toString(16).padStart(2, '0')).join('')
    )
    return JSON.parse(json)
  } catch {
    return null
  }
}

function decodeUserFromToken(token: string | null): any | null {
  const decoded = decodeTokenPayload(token)
  if (!decoded) return null
  // Merge JWT claims with any persisted user profile (e.g. name) stored on login
  const persisted = (() => { try { return JSON.parse(localStorage.getItem('admin_user') || '{}') } catch { return {} } })()
  return { user_id: decoded.sub, role: decoded.role, exp: decoded.exp, ...persisted }
}

function tokenIsValid(token: string | null): boolean {
  const decoded = decodeTokenPayload(token)
  return !!decoded?.exp && decoded.exp * 1000 > Date.now()
}

function clearStoredSession() {
  localStorage.removeItem('access_token')
  localStorage.removeItem('refresh_token')
  localStorage.removeItem('admin_last_active')
  localStorage.removeItem('admin_session_expires_at')
  localStorage.removeItem('admin_user')
  localStorage.removeItem('admin_dashboard_locked')
}

// The working session ends at 11:59 PM local time. If someone signs in after
// that, give them the next day's cut-off rather than an already-expired one.
export function getSessionCutoff(): number {
  const cutoff = new Date()
  cutoff.setHours(23, 59, 0, 0)
  if (cutoff.getTime() <= Date.now()) cutoff.setDate(cutoff.getDate() + 1)
  return cutoff.getTime()
}

// On page load: keep the session if it is still before the 11:59 PM cut-off
// and either the access token or refresh token is valid. An expired access
// token is fine — the API interceptor refreshes it on the first 401.
function getInitialAuth(): { token: string | null; authenticated: boolean } {
  const access  = localStorage.getItem('access_token')
  const refresh = localStorage.getItem('refresh_token')

  if (!access && !refresh) return { token: null, authenticated: false }

  const storedCutoff = Number(localStorage.getItem('admin_session_expires_at'))
  const cutoff = storedCutoff > 0 ? storedCutoff : getSessionCutoff()
  if (Date.now() >= cutoff) {
    clearStoredSession()
    localStorage.setItem('admin_session_expired', '1')
    return { token: null, authenticated: false }
  }
  localStorage.setItem('admin_session_expires_at', cutoff.toString())

  if (tokenIsValid(access)) return { token: access, authenticated: true }
  if (tokenIsValid(refresh)) return { token: access, authenticated: true }

  clearStoredSession()
  localStorage.setItem('admin_session_expired', '1')
  return { token: null, authenticated: false }
}

const initialAuth = getInitialAuth()
const initialUser = decodeUserFromToken(initialAuth.token)

export const useAuthStore = create<AuthState>((set) => ({
  token:           initialAuth.token,
  user:            initialUser,
  isAuthenticated: initialAuth.authenticated,
  freshLogin:      false,   // never true on reload — only set by login()

  login: (token, user) => {
    localStorage.setItem('access_token', token)
    localStorage.setItem('admin_last_active', Date.now().toString())
    localStorage.setItem('admin_session_expires_at', getSessionCutoff().toString())
    // Keep the rolling refresh token so a 15-minute access token does not
    // silently end a working session before the 11:59 PM cut-off.
    if (user?.refresh_token) localStorage.setItem('refresh_token', user.refresh_token)
    else localStorage.removeItem('refresh_token')
    localStorage.removeItem('admin_session_expired')
    // Persist non-sensitive profile fields so they survive reload
    const profile = { name: user?.name, email: user?.email }
    localStorage.setItem('admin_user', JSON.stringify(profile))
    set({ token, user: { ...decodeUserFromToken(token), ...profile }, isAuthenticated: true, freshLogin: true })
  },

  logout: () => {
    clearStoredSession()
    set({ token: null, user: null, isAuthenticated: false, freshLogin: false })
  },

  idleLogout: () => {
    clearStoredSession()
    localStorage.setItem('admin_last_active', '0')
    localStorage.setItem('admin_session_expired', '1')
    set({ token: null, user: null, isAuthenticated: false, freshLogin: false })
  },
}))
