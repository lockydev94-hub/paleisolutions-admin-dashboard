/**
 * BookingQuotation.tsx — dedicated, multi-step quotation workspace.
 *
 * Step 1: choose an existing quotation or create one.
 * Step 2: build the scope, services, parts, tax and pricing.
 * Step 3: submit, directly approve, or reopen an invoiced quotation safely.
 */
import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { bookingsAPI } from '@/services/api'
import { QuotationFromBookingModal } from '@/pages/Quotations'
import PageHeader from '@/components/layout/PageHeader'
import Spinner from '@/components/ui/Spinner'

const TERMINAL = ['PAID', 'CLOSED', 'SETTLED', 'CANCELLED']

export default function BookingQuotation() {
  const { bookingId = '', quotationId } = useParams()
  const navigate = useNavigate()
  const [booking, setBooking] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    if (!bookingId) return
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

  useEffect(() => { load() }, [load])

  if (loading) {
    return (
      <div style={{ padding: 60, textAlign: 'center' }}>
        <Spinner />
        <div style={{ marginTop: 12, fontSize: 13, color: '#94A3B8' }}>Loading quotation workspace…</div>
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

  const managePath = `/bookings/${booking.id}/manage`

  return (
    <div style={{ paddingBottom: 36 }}>
      <PageHeader
        title="Quotation Workspace"
        subtitle={
          <span>
            {booking.booking_number} · {booking.customer_name || 'Customer'}
            {booking.technician_name ? ` · 👷 ${booking.technician_name}` : ' · No technician assigned'}
          </span>
        }
        actions={
          <>
            <button className="btn btn-secondary" onClick={() => navigate(managePath)}>← Manage booking</button>
            <button className="btn btn-secondary" onClick={() => navigate('/quotations')}>All quotations</button>
          </>
        }
      />

      <div style={{ padding: '16px 28px 0', maxWidth: 1320 }}>
        <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 10, padding: '11px 14px', marginBottom: 16, fontSize: 12, color: '#1E40AF' }}>
          <b>Admin correction path:</b> reopen an approved/invoiced quotation → edit services, parts or tax → submit or direct-approve.
          If an invoice exists and has no captured payment, it is recalculated automatically from the re-approved quotation.
          Paid invoices stay locked until their payments are refunded or cancelled.
        </div>

        <QuotationFromBookingModal
          booking={booking}
          onClose={() => navigate(managePath)}
          onDone={() => load()}
          userRole="ADMIN"
          readOnly={TERMINAL.includes(booking.status)}
          pageMode
          initialQuotationId={quotationId}
        />
      </div>
    </div>
  )
}
