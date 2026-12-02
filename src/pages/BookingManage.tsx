/**
 * BookingManage.tsx — dedicated admin command centre for one booking.
 *
 * Replaces the old Work Management modal. Every lifecycle action (assign,
 * reschedule, cancel, payment, invoice, settlement, timeline) lives here.
 * Quotation work is intentionally moved to /bookings/:id/quotations.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { bookingsAPI } from '@/services/api'
import BookingWorkflow from '@/components/bookings/BookingWorkflow'
import AssignTechnicianModal from '@/components/bookings/AssignTechnicianModal'
import PageHeader from '@/components/layout/PageHeader'
import Modal from '@/components/ui/Modal'
import Spinner from '@/components/ui/Spinner'
import { useAuthStore } from '@/store/authStore'

const SLOTS = [
  { value: '08:00-10:00', label: '8:00 – 10:00 AM' },
  { value: '10:00-12:00', label: '10:00 AM – 12:00 PM' },
  { value: '12:00-14:00', label: '12:00 – 2:00 PM' },
  { value: '14:00-16:00', label: '2:00 – 4:00 PM' },
  { value: '16:00-18:00', label: '4:00 – 6:00 PM' },
  { value: '18:00-20:00', label: '6:00 – 8:00 PM' },
]
const TERMINAL = ['PAID', 'CLOSED', 'SETTLED', 'CANCELLED', 'COMPLETED', 'PENDING_VERIFICATION']

export default function BookingManage() {
  const { bookingId = '' } = useParams()
  const navigate = useNavigate()
  const user = useAuthStore(s => s.user)
  const [booking, setBooking] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [assignOpen, setAssignOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [reschOpen, setReschOpen] = useState(false)
  const [actionSaving, setActionSaving] = useState(false)
  const [actionErr, setActionErr] = useState('')
  const [editForm, setEditForm] = useState({ scheduled_date: '', scheduled_slot: '', priority: 'NORMAL', notes: '' })
  const [reschForm, setReschForm] = useState({ scheduled_date: '', scheduled_slot: '', reason: 'Rescheduled by admin' })

  const load = useCallback(async (showSpinner = false) => {
    if (!bookingId) return
    if (showSpinner) setLoading(true)
    try {
      const res = await bookingsAPI.get(bookingId)
      setBooking(res.data?.data || res.data)
      setError('')
    } catch (ex: any) {
      setError(ex?.response?.data?.detail || 'Could not load this booking.')
    } finally {
      setLoading(false)
    }
  }, [bookingId])

  useEffect(() => { load(true) }, [load])

  const openEdit = () => {
    setActionErr('')
    setEditForm({
      scheduled_date: booking?.scheduled_date ? String(booking.scheduled_date).slice(0, 10) : '',
      scheduled_slot: booking?.scheduled_slot || '',
      priority: booking?.priority || 'NORMAL',
      notes: booking?.notes || '',
    })
    setEditOpen(true)
  }

  const saveEdit = async () => {
    setActionSaving(true); setActionErr('')
    try {
      await bookingsAPI.update(booking.id, editForm)
      setEditOpen(false)
      await load(false)
    } catch (ex: any) {
      setActionErr(ex?.response?.data?.detail || 'Could not save booking changes.')
    } finally { setActionSaving(false) }
  }

  const openReschedule = () => {
    setActionErr('')
    setReschForm({
      scheduled_date: booking?.scheduled_date ? String(booking.scheduled_date).slice(0, 10) : '',
      scheduled_slot: booking?.scheduled_slot || '',
      reason: 'Rescheduled by admin',
    })
    setReschOpen(true)
  }

  const saveReschedule = async () => {
    if (!reschForm.scheduled_date || !reschForm.scheduled_slot) {
      setActionErr('Choose both a new date and time slot.')
      return
    }
    setActionSaving(true); setActionErr('')
    try {
      await bookingsAPI.reschedule(booking.id, reschForm)
      setReschOpen(false)
      await load(false)
    } catch (ex: any) {
      setActionErr(ex?.response?.data?.detail || 'Could not reschedule this booking.')
    } finally { setActionSaving(false) }
  }

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <Spinner />
        <div style={{ marginTop: 12, fontSize: 13, color: '#94A3B8' }}>Loading booking command centre…</div>
      </div>
    )
  }

  if (error || !booking) {
    return (
      <div style={{ padding: 28 }}>
        <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 10, padding: 16, marginBottom: 14, fontSize: 13 }}>
          ⚠ {error || 'Booking not found.'}
        </div>
        <Link to="/bookings" className="btn btn-secondary">← Back to bookings</Link>
      </div>
    )
  }

  const quotePath = `/bookings/${booking.id}/quotations`

  return (
    <div style={{ paddingBottom: 30 }}>
      <PageHeader
        title={`Manage ${booking.booking_number}`}
        subtitle={
          <span>
            {booking.customer_name || 'Customer'} · {booking.service_name || 'Service'}
            {booking.technician_name ? ` · 👷 ${booking.technician_name}` : ' · Unassigned'}
          </span>
        }
        actions={
          <>
            <button className="btn btn-secondary" onClick={() => navigate('/bookings')}>← Bookings</button>
            <button className="btn btn-secondary" onClick={() => load(false)}>↻ Refresh</button>
            <button
              className="btn btn-primary"
              style={{ background: '#6D28D9' }}
              onClick={() => navigate(quotePath)}
            >
              📄 Quotation Workspace
            </button>
          </>
        }
      />

      <div style={{ padding: '14px 28px 0' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 16, padding: 12, background: '#fff', border: '1px solid #E2E8F0', borderRadius: 10 }}>
          <span style={{ alignSelf: 'center', fontSize: 11, fontWeight: 800, color: '#64748B', textTransform: 'uppercase', letterSpacing: 0.4, marginRight: 4 }}>
            Quick actions
          </span>
          <button
            className="btn btn-secondary btn-sm"
            style={{ background: '#EFF6FF', color: '#1D4ED8', border: '1px solid #BFDBFE' }}
            disabled={TERMINAL.includes(booking.status)}
            onClick={() => { setActionErr(''); setAssignOpen(true) }}
          >
            {booking.technician_name ? '🔄 Reassign technician' : '👷 Assign technician'}
          </button>
          <button
            className="btn btn-secondary btn-sm"
            style={{ background: '#F0FDF4', color: '#166534', border: '1px solid #86EFAC' }}
            disabled={TERMINAL.includes(booking.status)}
            onClick={openEdit}
          >
            ✏️ Edit details
          </button>
          <button
            className="btn btn-secondary btn-sm"
            disabled={TERMINAL.includes(booking.status)}
            onClick={openReschedule}
          >
            📅 Reschedule
          </button>
          <button
            className="btn btn-secondary btn-sm"
            style={{ background: '#F5F3FF', color: '#6D28D9', border: '1px solid #DDD6FE' }}
            onClick={() => navigate(quotePath)}
          >
            📄 Quotation workspace
          </button>
          <span style={{ alignSelf: 'center', fontSize: 11, color: '#94A3B8', marginLeft: 'auto' }}>
            Every action is recorded in the status timeline.
          </span>
        </div>

        {actionErr && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 8, padding: '9px 12px', marginBottom: 14, fontSize: 12 }}>
            ⚠ {actionErr}
          </div>
        )}

        {/* Read-only context that used to live in the View modal. */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 8, marginBottom: 16 }}>
          {[
            ['Customer', `${booking.customer_name || '—'}${booking.customer_mobile ? ` · ${booking.customer_mobile}` : ''}`],
            ['Service', booking.service_name || '—'],
            ['Address', booking.address_str || booking.address_line || booking.city || '—'],
            ['Scheduled', `${booking.scheduled_date ? String(booking.scheduled_date).slice(0, 10) : '—'}${booking.scheduled_slot ? ` · ${booking.scheduled_slot}` : ''}`],
            ['Priority', booking.priority || 'NORMAL'],
            ['Technician', booking.technician_name
              ? `${booking.technician_name}${booking.technician_mobile ? ` · ${booking.technician_mobile}` : ''}`
              : 'Unassigned'],
            ['Source', booking.source || '—'],
          ].map(([label, value]) => (
            <div key={label} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 8, padding: '9px 12px' }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: 0.4, marginBottom: 3 }}>{label}</div>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#0F172A' }}>{value}</div>
            </div>
          ))}
        </div>
        {booking.notes && (
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '9px 12px', marginBottom: 16, fontSize: 12, color: '#92400E' }}>
            📝 <b>Booking notes:</b> {booking.notes}
          </div>
        )}

        <BookingWorkflow
          booking={booking}
          onClose={() => navigate('/bookings')}
          onRefresh={() => load(false)}
          userRole={user?.role || 'ADMIN'}
          embedded
          onOpenQuotation={() => navigate(quotePath)}
        />
      </div>

      {assignOpen && (
        <AssignTechnicianModal
          booking={booking}
          onClose={() => setAssignOpen(false)}
          onDone={() => { setAssignOpen(false); load(false) }}
        />
      )}

      {editOpen && (
        <Modal title={`Edit booking — ${booking.booking_number}`} onClose={() => setEditOpen(false)} size="sm">
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Scheduled date</label>
              <input className="input" type="date" value={editForm.scheduled_date}
                onChange={e => setEditForm(f => ({ ...f, scheduled_date: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Time slot</label>
              <select className="input" value={editForm.scheduled_slot}
                onChange={e => setEditForm(f => ({ ...f, scheduled_slot: e.target.value }))}>
                <option value="">Keep current slot</option>
                {SLOTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Priority</label>
              <select className="input" value={editForm.priority}
                onChange={e => setEditForm(f => ({ ...f, priority: e.target.value }))}>
                <option value="NORMAL">Normal</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Internal notes</label>
              <textarea className="input" rows={3} value={editForm.notes}
                onChange={e => setEditForm(f => ({ ...f, notes: e.target.value }))} />
            </div>
            {actionErr && <div style={{ fontSize: 12, color: '#B91C1C' }}>{actionErr}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setEditOpen(false)} disabled={actionSaving}>Cancel</button>
              <button className="btn btn-primary" onClick={saveEdit} disabled={actionSaving}>
                {actionSaving ? <Spinner size="sm" /> : 'Save changes'}
              </button>
            </div>
          </div>
        </Modal>
      )}

      {reschOpen && (
        <Modal title={`Reschedule — ${booking.booking_number}`} onClose={() => setReschOpen(false)} size="sm">
          <div style={{ background: '#FFFBEB', border: '1px solid #FDE68A', borderRadius: 8, padding: '9px 12px', marginBottom: 14, fontSize: 12, color: '#92400E' }}>
            Rescheduling preserves the current workflow stage so work can resume after the new visit.
          </div>
          <div style={{ display: 'grid', gap: 12 }}>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>New date *</label>
              <input className="input" type="date" value={reschForm.scheduled_date}
                onChange={e => setReschForm(f => ({ ...f, scheduled_date: e.target.value }))} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>New time slot *</label>
              <select className="input" value={reschForm.scheduled_slot}
                onChange={e => setReschForm(f => ({ ...f, scheduled_slot: e.target.value }))}>
                <option value="">Select a slot</option>
                {SLOTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 4 }}>Reason</label>
              <input className="input" value={reschForm.reason}
                onChange={e => setReschForm(f => ({ ...f, reason: e.target.value }))} />
            </div>
            {actionErr && <div style={{ fontSize: 12, color: '#B91C1C' }}>{actionErr}</div>}
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button className="btn btn-secondary" onClick={() => setReschOpen(false)} disabled={actionSaving}>Cancel</button>
              <button className="btn btn-primary" onClick={saveReschedule} disabled={actionSaving}>
                {actionSaving ? <Spinner size="sm" /> : 'Reschedule booking'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}
