/**
 * useActionQueueCount — live count for the admin Action Queue badge.
 *
 * Uses the existing list endpoints with per_page=1 and reads their `total`,
 * so the sidebar does not download queue rows. Refreshes:
 *   • on mount
 *   • every 45 seconds while the tab is visible
 *   • when the tab regains focus/visibility
 *   • shortly after relevant admin WebSocket events (debounced)
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { bookingsAPI, invoicesAPI, quotationsAPI } from '@/services/api'
import { useAdminWebSocket } from '@/hooks/useAdminWebSocket'

const REFRESH_MS = 45_000
const WS_DEBOUNCE_MS = 1_200

const RELEVANT_EVENTS = [
  'QUOTATION_SUBMITTED',
  'QUOTATION_UPDATED',
  'QUOTATION_APPROVED',
  'QUOTATION_REJECTED',
  'BOOKING_STATUS_CHANGED',
  'BOOKING_CANCELLATION_REQUESTED',
  'INVOICE_GENERATED',
]

export function useActionQueueCount(): number {
  const [count, setCount] = useState(0)
  const inFlight = useRef(false)
  const wsTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const { subscribe } = useAdminWebSocket()

  const load = useCallback(async () => {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const [quotes, cancellations, invoices] = await Promise.allSettled([
        quotationsAPI.list({ status: 'SUBMITTED', per_page: 1 }),
        bookingsAPI.list({ status: 'CANCELLATION_REQUESTED', per_page: 1 }),
        invoicesAPI.list({ status: 'DRAFT', per_page: 1 }),
      ])
      let next = 0
      if (quotes.status === 'fulfilled') next += Number(quotes.value.data?.data?.total || 0)
      if (cancellations.status === 'fulfilled') next += Number(cancellations.value.data?.data?.total || 0)
      if (invoices.status === 'fulfilled') next += Number(invoices.value.data?.data?.total || 0)
      setCount(next)
    } finally {
      inFlight.current = false
    }
  }, [])

  useEffect(() => {
    load()

    const interval = setInterval(() => {
      if (!document.hidden) load()
    }, REFRESH_MS)

    const onFocus = () => load()
    const onVisibility = () => { if (!document.hidden) load() }
    window.addEventListener('focus', onFocus)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      clearInterval(interval)
      window.removeEventListener('focus', onFocus)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [load])

  useEffect(() => {
    const schedule = () => {
      if (wsTimer.current) clearTimeout(wsTimer.current)
      wsTimer.current = setTimeout(load, WS_DEBOUNCE_MS)
    }
    const unsubs = RELEVANT_EVENTS.map(type => subscribe(type, schedule))
    return () => {
      unsubs.forEach(unsub => unsub())
      if (wsTimer.current) clearTimeout(wsTimer.current)
    }
  }, [subscribe, load])

  return count
}
