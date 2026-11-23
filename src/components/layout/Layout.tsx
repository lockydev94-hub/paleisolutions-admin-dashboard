import { ReactNode, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import Sidebar from './Sidebar'
import Topbar from './Topbar'
import { usePlatformStore } from '@/store/platformStore'
import PlatformSetupWizard from '@/components/ui/PlatformSetupWizard'
import { useAuthStore, getSessionCutoff } from '@/store/authStore'
import { useMpinStore } from '@/store/mpinStore'
import { useIdleTimeout } from '@/hooks/useIdleTimeout'
import MpinLockScreen from '@/components/ui/MpinLockScreen'

// 10 minutes of inactivity → lock when MPIN is set/enabled, otherwise logout.
const ADMIN_IDLE_TIMEOUT_MS = 10 * 60 * 1000

export default function Layout({ children }: { children: ReactNode }) {
  const { load, loaded, profileComplete } = usePlatformStore()
  const { isAuthenticated, idleLogout, freshLogin } = useAuthStore()
  const {
    enabled: mpinEnabled,
    configured: mpinConfigured,
    loaded: mpinLoaded,
    locked,
    setLocked,
    loadStatus,
  } = useMpinStore()
  const navigate = useNavigate()

  useEffect(() => { load() }, [load])

  // Load MPIN feature status once authenticated (and whenever auth changes —
  // e.g. a fresh login after a previous logout).
  useEffect(() => {
    if (isAuthenticated) loadStatus()
  }, [isAuthenticated, loadStatus])

  // ── Daily session expiry — logs out at 11:59 PM ────────────────────────────
  // The session is force-logged-out at 11:59 PM local time even if MPIN keeps
  // it unlocked. The cut-off is also persisted, so closing and reopening the
  // browser the next day cannot revive yesterday's session.
  useEffect(() => {
    if (!isAuthenticated) return
    const storedCutoff = Number(localStorage.getItem('admin_session_expires_at'))
    const cutoff = storedCutoff > 0 ? storedCutoff : getSessionCutoff()
    const ms = Math.max(0, cutoff - Date.now())

    const timer = setTimeout(() => {
      idleLogout()
      useMpinStore.getState().setLocked(false)
      navigate('/login', { replace: true })
    }, ms)
    return () => clearTimeout(timer)
  }, [isAuthenticated, idleLogout, navigate])

  // ── 10-minute idle rule ────────────────────────────────────────────────────
  // If an MPIN has been set (or auto-lock is enabled), never log the admin
  // out for idleness — show the MPIN lock screen instead. Without an MPIN,
  // 10 minutes without activity ends the session.
  const mpinProtectsSession = mpinEnabled || mpinConfigured
  const handleIdle = useCallback(() => {
    if (mpinProtectsSession) {
      setLocked(true)
      return
    }
    idleLogout()
    navigate('/login', { replace: true })
  }, [mpinProtectsSession, setLocked, idleLogout, navigate])

  useIdleTimeout({
    timeoutMs: ADMIN_IDLE_TIMEOUT_MS,
    onIdle: handleIdle,
    enabled: isAuthenticated && mpinLoaded && !locked,
  })
  // ──────────────────────────────────────────────────────────────────────────

  return (
    <div style={{ display: 'flex', height: '100vh', overflow: 'hidden', background: '#F8FAFC' }}>
      <Sidebar />
      {/* Main content area — offset by sidebar width */}
      <div style={{ marginLeft: 220, flex: 1, display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
        <Topbar />
        <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
          {children}
        </main>
      </div>

      {/* Platform setup wizard — only shown after a fresh login, never on reload */}
      {freshLogin && loaded && !profileComplete && <PlatformSetupWizard />}

      {/* MPIN lock overlay — shown after 10 idle minutes when MPIN is set */}
      {isAuthenticated && mpinProtectsSession && locked && <MpinLockScreen />}
    </div>
  )
}
