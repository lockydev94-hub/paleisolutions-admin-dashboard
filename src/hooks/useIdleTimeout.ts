// src/hooks/useIdleTimeout.ts
// Tracks user activity (mouse, keyboard, touch, scroll). The last activity
// timestamp is persisted so a page reload or a second tab cannot reset the
// idle clock. If no activity occurs for `timeoutMs`, calls onIdle().

import { useEffect, useRef, useCallback } from 'react'

const ACTIVITY_EVENTS = [
  'mousemove',
  'mousedown',
  'keydown',
  'touchstart',
  'scroll',
  'wheel',
  'click',
] as const

const WRITE_THROTTLE_MS = 5_000
const RECHECK_INTERVAL_MS = 15_000

interface UseIdleTimeoutOptions {
  /** Idle threshold in milliseconds. Default: 10 minutes */
  timeoutMs?: number
  /** Called once when the user has been idle for timeoutMs */
  onIdle: () => void
  /** Set to false to disable the timer entirely (e.g. on login page) */
  enabled?: boolean
  /** localStorage key holding the last activity timestamp */
  storageKey?: string
}

export function useIdleTimeout({
  timeoutMs = 10 * 60 * 1000, // 10 minutes
  onIdle,
  enabled = true,
  storageKey = 'admin_last_active',
}: UseIdleTimeoutOptions) {
  const timerRef       = useRef<ReturnType<typeof setTimeout> | null>(null)
  const onIdleRef      = useRef(onIdle)
  const lastWriteRef   = useRef(0)
  const lastActivityRef = useRef(Date.now())
  const firedRef       = useRef(false)

  // Keep onIdle ref current without re-registering listeners on every render
  useEffect(() => { onIdleRef.current = onIdle }, [onIdle])

  const readStoredActivity = useCallback(() => {
    const stored = Number(localStorage.getItem(storageKey))
    return Number.isFinite(stored) && stored > 0 ? stored : 0
  }, [storageKey])

  const fireIdle = useCallback(() => {
    if (firedRef.current) return
    firedRef.current = true
    onIdleRef.current()
  }, [])

  const scheduleFrom = useCallback((lastActivity: number) => {
    if (timerRef.current) clearTimeout(timerRef.current)
    firedRef.current = false
    const elapsed   = Math.max(0, Date.now() - lastActivity)
    const remaining = Math.max(0, timeoutMs - elapsed)
    timerRef.current = setTimeout(fireIdle, remaining)
  }, [timeoutMs, fireIdle])

  useEffect(() => {
    if (!enabled) {
      if (timerRef.current) clearTimeout(timerRef.current)
      return
    }

    const stored = readStoredActivity()
    const now = Date.now()
    lastActivityRef.current = stored || now
    if (!stored) {
      localStorage.setItem(storageKey, now.toString())
      lastWriteRef.current = now
    }

    // Resume from the persisted timestamp rather than granting a fresh
    // timeout on every reload.
    scheduleFrom(lastActivityRef.current)

    const handler = () => {
      const at = Date.now()
      lastActivityRef.current = at
      if (at - lastWriteRef.current >= WRITE_THROTTLE_MS) {
        localStorage.setItem(storageKey, at.toString())
        lastWriteRef.current = at
      }
      scheduleFrom(at)
    }
    ACTIVITY_EVENTS.forEach((evt) =>
      window.addEventListener(evt, handler, { passive: true })
    )

    // Activity in another tab keeps this tab alive too.
    const onStorage = (e: StorageEvent) => {
      if (e.key !== storageKey || !e.newValue) return
      const at = Number(e.newValue)
      if (Number.isFinite(at) && at > 0) {
        lastActivityRef.current = at
        scheduleFrom(at)
      }
    }
    window.addEventListener('storage', onStorage)

    // setTimeout can be delayed by a sleeping machine or a throttled tab.
    // This check catches that case without waiting for user input.
    const interval = setInterval(() => {
      if (firedRef.current) return
      const last = Math.max(readStoredActivity(), lastActivityRef.current)
      if (Date.now() - last >= timeoutMs) fireIdle()
    }, RECHECK_INTERVAL_MS)

    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
      clearInterval(interval)
      ACTIVITY_EVENTS.forEach((evt) =>
        window.removeEventListener(evt, handler)
      )
      window.removeEventListener('storage', onStorage)
    }
  }, [enabled, storageKey, timeoutMs, readStoredActivity, scheduleFrom, fireIdle])
}
