/**
 * Bookings.tsx — Admin booking action queue
 *
 * Shows only bookings that still need an admin decision or follow-up.
 * CLOSED, SETTLED and CANCELLED records are excluded server-side and live
 * on /all-bookings with the full advanced register.
 */
import { todayIST } from '../lib/tz'
import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { bookingsAPI } from '@/services/api'
import PageHeader from '@/components/layout/PageHeader'
import Pagination from '@/components/ui/Pagination'
import Spinner from '@/components/ui/Spinner'
import StatusBadge from '@/components/ui/StatusBadge'
import { useAdminWebSocket, WSStatus } from '@/hooks/useAdminWebSocket'
import BookingModal from '@/components/bookings/BookingModal'

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN')}`
const fmtDate = (d: string) => d
  ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })
  : '—'

const ageLabel = (iso?: string) => {
  if (!iso) return '—'
  const days = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000)
  if (days <= 0) return 'Today'
  if (days === 1) return '1 day'
  return `${days} days`
}

const PRIORITY_STYLE: Record<string, { bg: string; color: string }> = {
  URGENT: { bg: '#FEE2E2', color: '#DC2626' },
  HIGH:   { bg: '#FEF3C7', color: '#D97706' },
  NORMAL: { bg: '#F1F5F9', color: '#475569' },
}

const statusDot: Record<string, string> = {
  PENDING: '#F59E0B', CONFIRMED: '#3B82F6', ASSIGNED: '#8B5CF6',
  ACCEPTED: '#6366F1', TECHNICIAN_ACCEPTED: '#6366F1', EN_ROUTE: '#0EA5E9',
  ARRIVED: '#06B6D4', INSPECTING: '#F97316', IN_PROGRESS: '#10B981',
  WORK_STARTED: '#10B981', WORK_PAUSED: '#F59E0B', QUOTATION_APPROVED: '#7C3AED',
  COMPLETED: '#22C55E', CANCELLED: '#EF4444', RESCHEDULED: '#F97316',
  PAID: '#059669', CLOSED: '#374151', SETTLED: '#1E3A5F',
  INVOICE_GENERATED: '#7C3AED', PAYMENT_PENDING: '#F97316',
  CANCELLATION_REQUESTED: '#DC2626', PENDING_VERIFICATION: '#7C3AED',
  NO_SHOW: '#B91C1C', REFUND_INITIATED: '#0F766E',
}

// Every non-terminal action state. The backend independently excludes
// CLOSED / SETTLED / CANCELLED for action_required=true.
const ACTION_STATUS_GROUPS = {
  dispatch: ['PENDING', 'CONFIRMED', 'ASSIGNED', 'RESCHEDULED'],
  field: ['ACCEPTED', 'TECHNICIAN_ACCEPTED', 'EN_ROUTE', 'ARRIVED', 'INSPECTING', 'IN_PROGRESS', 'WORK_STARTED', 'WORK_PAUSED', 'QUOTATION_APPROVED'],
  attention: ['CANCELLATION_REQUESTED', 'PENDING_VERIFICATION', 'NO_SHOW'],
  billing: ['COMPLETED', 'INVOICE_GENERATED', 'PAYMENT_PENDING', 'PAID', 'REFUND_INITIATED'],
}

const PAYMENT_BUNDLE = 'INVOICE_GENERATED,PAYMENT_PENDING,PAID'

export default function Bookings() {
  const navigate = useNavigate()

  const [bookings, setBookings] = useState<any[]>([])
  const [showCreate, setShowCreate] = useState(false)
  const [loading,  setLoading]  = useState(true)
  const [page,     setPage]     = useState(1)
  const [pages,    setPages]    = useState(1)
  const [total,    setTotal]    = useState(0)

  const [search,         setSearch]       = useState('')
  const [searchInput,    setSearchInput]  = useState('')
  const [statusFilter,   setStatusFilter] = useState('')
  const [priorityFilter, setPriority]     = useState('')
  const [dateFrom,       setDateFrom]     = useState('')
  const [dateTo,         setDateTo]       = useState('')
  const [unassigned,     setUnassigned]   = useState(false)
  const [sortBy,         setSortBy]       = useState('smart')
  const [sortOrder,      setSortOrder]    = useState('asc')
  const [wsStatus,       setWsStatus]     = useState<WSStatus>('disconnected')

  const fetchBookings = useCallback(async () => {
    setLoading(true)
    try {
      const params: any = {
        page,
        per_page: 20,
        action_required: true,
        sort_by: sortBy,
        sort_order: sortOrder,
      }
      if (search)         params.search    = search
      if (statusFilter)   params.status    = statusFilter
      if (priorityFilter) params.priority  = priorityFilter
      if (dateFrom)       params.date_from = dateFrom
      if (dateTo)         params.date_to   = dateTo
      if (unassigned)     params.unassigned = true

      const res = await bookingsAPI.list(params)
      const d = res.data.data
      setBookings(d.items || d.bookings || [])
      setPages(d.pages || 1)
      setTotal(d.total || 0)
    } catch {
      setBookings([])
    } finally {
      setLoading(false)
    }
  }, [page, search, statusFilter, priorityFilter, dateFrom, dateTo, unassigned, sortBy, sortOrder])

  useEffect(() => { fetchBookings() }, [fetchBookings])

  const { subscribe, status: liveStatus } = useAdminWebSocket()
  useEffect(() => {
    setWsStatus(liveStatus)
    const refreshEvents = [
      'BOOKING_CREATED', 'BOOKING_STATUS_CHANGED', 'BOOKING_CANCELLATION_REQUESTED',
      'ASSIGNMENT_CREATED', 'ASSIGNMENT_ACCEPTED', 'ASSIGNMENT_REJECTED',
      'ASSIGNMENT_AUTO_CANCELLED', 'BOOKING_NEEDS_MANUAL_ASSIGN',
      'QUOTATION_SUBMITTED', 'QUOTATION_APPROVED',
      'INVOICE_GENERATED', 'PAYMENT_RECEIVED',
    ]
    const unsubs = refreshEvents.map(event => subscribe(event, fetchBookings))
    return () => unsubs.forEach(fn => fn())
  }, [subscribe, fetchBookings, liveStatus])

  useEffect(() => {
    const t = setTimeout(() => { setSearch(searchInput); setPage(1) }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  const clearFilters = () => {
    setSearch(''); setSearchInput('')
    setStatusFilter(''); setPriority('')
    setDateFrom(''); setDateTo('')
    setUnassigned(false)
    setPage(1)
  }

  const today = todayIST()
  const quick = statusFilter === 'CANCELLATION_REQUESTED' ? 'cancel'
    : statusFilter === PAYMENT_BUNDLE ? 'billing'
    : unassigned ? 'unassigned'
    : (dateFrom === today && dateTo === today) ? 'today'
    : ''

  const applyQuick = (mode: string) => {
    setSearch(''); setSearchInput('')
    setStatusFilter(''); setPriority('')
    setDateFrom(''); setDateTo('')
    setUnassigned(false)
    setPage(1)
    if (mode === 'cancel') setStatusFilter('CANCELLATION_REQUESTED')
    if (mode === 'billing') setStatusFilter(PAYMENT_BUNDLE)
    if (mode === 'unassigned') setUnassigned(true)
    if (mode === 'today') { setDateFrom(today); setDateTo(today) }
  }

  const hasFilter = !!(
    search || statusFilter || priorityFilter || dateFrom || dateTo || unassigned
  )

  const quickChip = (mode: string, label: string, color: string, bg: string) => {
    const active = mode === 'all' ? !quick : quick === mode
    return (
      <button
        key={mode}
        onClick={() => applyQuick(active && mode !== 'all' ? 'all' : mode)}
        style={{
          padding: '6px 12px', borderRadius: 20, cursor: 'pointer',
          fontSize: 11, fontWeight: 700,
          border: `1px solid ${active ? color : '#E2E8F0'}`,
          background: active ? bg : '#fff',
          color: active ? color : '#64748B',
        }}
      >
        {label}
      </button>
    )
  }

  return (
    <div style={{ padding: '24px 28px' }}>
      <PageHeader
        title="Booking Actions"
        subtitle={
          <span style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span>
              {total} booking{total !== 1 ? 's' : ''} needing admin action
            </span>
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: 4,
              fontSize: 11, fontWeight: 600, padding: '2px 8px', borderRadius: 12,
              background: wsStatus === 'connected' ? '#DCFCE7' : wsStatus === 'connecting' ? '#FEF3C7' : '#FEE2E2',
              color: wsStatus === 'connected' ? '#166534' : wsStatus === 'connecting' ? '#92400E' : '#991B1B',
            }}>
              <span style={{
                width: 6, height: 6, borderRadius: '50%',
                background: wsStatus === 'connected' ? '#22C55E' : wsStatus === 'connecting' ? '#F59E0B' : '#EF4444',
              }} />
              {wsStatus === 'connected' ? 'Live' : wsStatus === 'connecting' ? 'Connecting…' : 'Offline'}
            </span>
            <span style={{ fontSize: 11, color: '#94A3B8' }}>
              Closed · Settled · Cancelled are hidden
            </span>
          </span>
        }
        actions={
          <>
            <button className="btn btn-secondary" onClick={() => navigate('/all-bookings')}>
              📋 All Bookings
            </button>
            <button className="btn btn-primary" onClick={() => setShowCreate(true)}>
              + New Booking
            </button>
          </>
        }
      />

      {/* Quick operational filters */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
        {quickChip('all', '⚡ All open', '#1D4ED8', '#EFF6FF')}
        {quickChip('cancel', '⚠️ Cancellation requests', '#B45309', '#FFFBEB')}
        {quickChip('unassigned', '👷 Unassigned', '#7C3AED', '#F5F3FF')}
        {quickChip('billing', '🧾 Billing follow-up', '#0F766E', '#F0FDFA')}
        {quickChip('today', '📅 Scheduled today', '#1D4ED8', '#EFF6FF')}
      </div>

      {/* Optimised action filter bar */}
      <div className="card" style={{ padding: '14px 16px', marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '2 1 240px', minWidth: 190 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94A3B8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>Search</div>
            <div style={{ position: 'relative' }}>
              <input
                className="input"
                placeholder="Booking #, customer, mobile, service, technician, city…"
                value={searchInput}
                onChange={e => setSearchInput(e.target.value)}
                style={{ paddingLeft: 32 }}
              />
              <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94A3B8', fontSize: 14 }}>🔍</span>
            </div>
          </div>

          <div style={{ flex: '1 1 170px', minWidth: 145 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94A3B8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>Status</div>
            <select className="input" value={statusFilter} onChange={e => { setStatusFilter(e.target.value); setPage(1) }}>
              <option value="">Every action status</option>
              {statusFilter === PAYMENT_BUNDLE && <option value={PAYMENT_BUNDLE}>Payment & billing</option>}
              <optgroup label="Awaiting dispatch">
                {ACTION_STATUS_GROUPS.dispatch.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
              <optgroup label="Field work">
                {ACTION_STATUS_GROUPS.field.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
              <optgroup label="Needs attention">
                {ACTION_STATUS_GROUPS.attention.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
              <optgroup label="Billing & closure">
                {ACTION_STATUS_GROUPS.billing.map(s => <option key={s} value={s}>{s}</option>)}
              </optgroup>
            </select>
          </div>

          <div style={{ flex: '1 1 120px', minWidth: 110 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94A3B8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>Priority</div>
            <select className="input" value={priorityFilter} onChange={e => { setPriority(e.target.value); setPage(1) }}>
              <option value="">All priorities</option>
              <option value="URGENT">🔴 URGENT</option>
              <option value="HIGH">🟡 HIGH</option>
              <option value="NORMAL">⚪ NORMAL</option>
            </select>
          </div>

          <div style={{ flex: '1 1 130px', minWidth: 120 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94A3B8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>Scheduled from</div>
            <input className="input" type="date" value={dateFrom} onChange={e => { setDateFrom(e.target.value); setPage(1) }} />
          </div>
          <div style={{ flex: '1 1 130px', minWidth: 120 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#94A3B8', marginBottom: 4, textTransform: 'uppercase', letterSpacing: 0.4 }}>Scheduled to</div>
            <input className="input" type="date" value={dateTo} onChange={e => { setDateTo(e.target.value); setPage(1) }} />
          </div>

          {hasFilter && (
            <div style={{ alignSelf: 'flex-end' }}>
              <button className="btn btn-secondary btn-sm" onClick={clearFilters} style={{ whiteSpace: 'nowrap' }}>
                ✕ Clear all
              </button>
            </div>
          )}
        </div>

        {hasFilter && (
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 10 }}>
            {search && <span style={{ fontSize: 11, background: '#EFF6FF', color: '#1D4ED8', padding: '2px 8px', borderRadius: 20, border: '1px solid #BFDBFE' }}>🔍 "{search}"</span>}
            {statusFilter && <span style={{ fontSize: 11, background: '#F0FDF4', color: '#166534', padding: '2px 8px', borderRadius: 20, border: '1px solid #86EFAC' }}>Status: {statusFilter === PAYMENT_BUNDLE ? 'Payment & billing' : statusFilter}</span>}
            {priorityFilter && <span style={{ fontSize: 11, background: '#FEF3C7', color: '#92400E', padding: '2px 8px', borderRadius: 20, border: '1px solid #FDE68A' }}>Priority: {priorityFilter}</span>}
            {unassigned && <span style={{ fontSize: 11, background: '#F5F3FF', color: '#6D28D9', padding: '2px 8px', borderRadius: 20, border: '1px solid #DDD6FE' }}>Unassigned only</span>}
            {(dateFrom || dateTo) && <span style={{ fontSize: 11, background: '#F5F3FF', color: '#6D28D9', padding: '2px 8px', borderRadius: 20, border: '1px solid #DDD6FE' }}>📅 {dateFrom || '…'} → {dateTo || '…'}</span>}
          </div>
        )}
      </div>

      {/* Sort */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B' }}>Sort:</span>
        {([
          { value: 'smart',          label: '⚡ Most urgent' },
          { value: 'created_at',     label: '🕐 Booking age' },
          { value: 'scheduled_date', label: '📅 Scheduled date' },
          { value: 'priority',       label: '🔴 Priority' },
          { value: 'status',         label: '📌 Status' },
        ] as const).map(opt => (
          <button
            key={opt.value}
            onClick={() => { setSortBy(opt.value); setPage(1) }}
            style={{
              padding: '4px 12px', borderRadius: 6, border: 'none', cursor: 'pointer',
              fontSize: 11, fontWeight: 700,
              background: sortBy === opt.value ? '#1B4FD8' : '#F1F5F9',
              color: sortBy === opt.value ? 'white' : '#64748B',
            }}
          >
            {opt.label}
          </button>
        ))}
        <button
          onClick={() => { setSortOrder(o => o === 'asc' ? 'desc' : 'asc'); setPage(1) }}
          style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid #E2E8F0', fontSize: 11, fontWeight: 700, background: '#F8FAFC', color: '#475569', cursor: 'pointer' }}
        >
          {sortOrder === 'asc' ? '↑ Asc' : '↓ Desc'}
        </button>
      </div>

      <div className="card" style={{ overflow: 'hidden' }}>
        {loading ? (
          <div style={{ padding: 60, textAlign: 'center' }}><Spinner /></div>
        ) : (
          <>
            <div style={{ overflowX: 'auto' }}>
              <table className="data-table" style={{ minWidth: 940 }}>
                <thead>
                  <tr>
                    <th style={{ width: 44, textAlign: 'center' }}>#</th>
                    <th>Booking #</th>
                    <th>Customer</th>
                    <th>Service</th>
                    <th>Technician</th>
                    <th>Scheduled</th>
                    <th>Age</th>
                    <th>Amount</th>
                    <th>Priority</th>
                    <th>Status</th>
                    <th style={{ minWidth: 120 }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {bookings.length === 0 ? (
                    <tr>
                      <td colSpan={11} style={{ textAlign: 'center', color: '#94A3B8', padding: 48 }}>
                        <div style={{ fontSize: 32, marginBottom: 8 }}>🎉</div>
                        <div style={{ fontSize: 14, fontWeight: 700, color: '#475569' }}>No bookings need action</div>
                        <div style={{ fontSize: 12, marginTop: 4 }}>
                          {hasFilter ? 'Try clearing your filters.' : 'Every booking is closed, settled or cancelled.'}
                        </div>
                      </td>
                    </tr>
                  ) : bookings.map((b: any, i: number) => {
                    const ps = PRIORITY_STYLE[b.priority] || PRIORITY_STYLE.NORMAL
                    return (
                      <tr
                        key={b.id}
                        style={{
                          cursor: 'pointer',
                          background: b.status === 'CANCELLATION_REQUESTED' ? '#FFFBEB' : undefined,
                        }}
                        onClick={() => navigate(`/bookings/${b.id}/manage`)}
                        onMouseEnter={e => (e.currentTarget.style.background = '#F8FAFC')}
                        onMouseLeave={e => (e.currentTarget.style.background = b.status === 'CANCELLATION_REQUESTED' ? '#FFFBEB' : '')}
                      >
                        <td style={{ textAlign: 'center', color: '#94A3B8', fontSize: 12 }}>
                          {(page - 1) * 20 + i + 1}
                        </td>
                        <td>
                          <div style={{ fontWeight: 700, color: '#1B4FD8', fontSize: 13, fontFamily: 'monospace' }}>
                            {b.booking_number}
                          </div>
                          {b.source && b.source !== '—' && (
                            <div style={{ fontSize: 10, color: '#94A3B8', marginTop: 1 }}>{b.source}</div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A' }}>{b.customer_name || '—'}</div>
                          <div style={{ fontSize: 11, color: '#64748B' }}>{b.customer_mobile || ''}</div>
                        </td>
                        <td>
                          <div style={{ fontSize: 12, color: '#0F172A', maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {b.service_name || '—'}
                          </div>
                          {b.city && <div style={{ fontSize: 11, color: '#94A3B8' }}>📍 {b.city}</div>}
                        </td>
                        <td>
                          {b.technician_name ? (
                            <>
                              <div style={{ fontSize: 13, color: (!b.technician_confirmed && b.status === 'ASSIGNED') ? '#94A3B8' : '#0F172A' }}>
                                {b.technician_name}
                              </div>
                              {!b.technician_confirmed && b.status === 'ASSIGNED' && (
                                <div style={{ fontSize: 10, color: '#C2410C', fontWeight: 700 }}>⏳ Awaiting accept</div>
                              )}
                            </>
                          ) : (
                            <span style={{ fontSize: 12, color: '#C2410C', fontWeight: 700 }}>Unassigned</span>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: 13, color: '#0F172A' }}>{fmtDate(b.scheduled_date)}</div>
                          {b.scheduled_slot && b.scheduled_slot !== '—' && (
                            <div style={{ fontSize: 11, color: '#64748B' }}>{b.scheduled_slot}</div>
                          )}
                        </td>
                        <td>
                          <div style={{ fontSize: 12, fontWeight: 600, color: '#475569' }}>{ageLabel(b.created_at)}</div>
                          <div style={{ fontSize: 10, color: '#94A3B8' }}>{fmtDate(b.created_at)}</div>
                        </td>
                        <td>
                          {b.has_quotation ? (
                            <>
                              <div style={{ fontWeight: 800, fontSize: 13, color: '#7C3AED' }}>{money(b.quotation_total)}</div>
                              <div style={{ fontSize: 9, color: '#94A3B8' }}>{b.quotation_status}</div>
                            </>
                          ) : (
                            <div style={{ fontWeight: 700, fontSize: 13, color: '#059669' }}>{money(b.total_amount)}</div>
                          )}
                        </td>
                        <td>
                          <span style={{ fontSize: 10, fontWeight: 700, padding: '2px 7px', borderRadius: 20, background: ps.bg, color: ps.color }}>
                            {b.priority}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                            <div style={{ width: 7, height: 7, borderRadius: '50%', background: statusDot[b.status] || '#94A3B8', flexShrink: 0 }} />
                            <StatusBadge status={b.status} />
                          </div>
                          {b.is_overdue && (
                            <div style={{ fontSize: 10, fontWeight: 700, color: '#B91C1C', marginTop: 3 }}>⏰ Overdue</div>
                          )}
                        </td>
                        <td onClick={e => e.stopPropagation()}>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => navigate(`/bookings/${b.id}/manage`)}
                            style={{ fontSize: 11, background: '#1B4FD8', whiteSpace: 'nowrap' }}
                          >
                            ⚙ Manage
                          </button>
                          {(b.quotation_count || 0) > 0 && (
                            <div style={{ fontSize: 10, color: '#7C3AED', fontWeight: 700, marginTop: 4, textAlign: 'center' }}>
                              {b.quotation_count} quotation{b.quotation_count === 1 ? '' : 's'}
                            </div>
                          )}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ borderTop: '1px solid #F1F5F9', padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ fontSize: 12, color: '#94A3B8' }}>
                Showing {bookings.length ? (page - 1) * 20 + 1 : 0}–{Math.min(page * 20, total)} of {total}
              </div>
              <Pagination page={page} pages={pages} onPage={p => { setPage(p); window.scrollTo(0, 0) }} />
            </div>
          </>
        )}
      </div>

      {showCreate && (
        <BookingModal
          onClose={() => setShowCreate(false)}
          onDone={() => fetchBookings()}
        />
      )}
    </div>
  )
}
