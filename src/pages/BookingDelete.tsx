/**
 * BookingDelete.tsx — SUPER_ADMIN permanent booking deletion
 *
 * Look up a booking by number, inspect every related record and wallet impact,
 * then require typed confirmation before hard-deleting it and its owned history.
 */
import { useState } from 'react'
import { useAuthStore } from '@/store/authStore'
import { bookingsAPI } from '@/services/api'
import PageHeader from '@/components/layout/PageHeader'
import Modal from '@/components/ui/Modal'
import Spinner from '@/components/ui/Spinner'

const money = (n: number) => `₹${(n || 0).toLocaleString('en-IN')}`
const fmtDate = (d?: string) => d
  ? new Date(d).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric' })
  : '—'

const RELATED_LABELS: Record<string, string> = {
  quotations: 'Quotations',
  quotation_service_items: 'Quotation service items',
  quotation_part_items: 'Quotation part items',
  quotation_status_logs: 'Quotation status logs',
  quotation_appliances: 'Quotation appliances',
  invoices: 'Invoices',
  payment_transactions: 'Payment transactions',
  cash_collection_records: 'Cash collection records',
  refunds: 'Refunds',
  assignment_history: 'Assignment history',
  technician_ratings: 'Customer reviews',
  booking_status_logs: 'Booking status logs',
  tracking_locations: 'GPS tracking points',
  escalations: 'Escalations',
  sla_breaches: 'SLA breaches',
  coupon_usages: 'Coupon usages',
  warranties: 'Warranties',
  warranty_claims: 'Warranty claims',
  appliance_service_history: 'Appliance service history',
  commissions: 'Commission records',
  booking_part_usage: 'Booking part usage',
  technician_stock_logs: 'Technician stock logs',
  stock_movements: 'Stock movements',
  direct_sales: 'Direct sales',
  call_logs: 'Call logs',
  wallet_transactions: 'Booking wallet entries',
  quotation_repeat_links: 'Quotation repeat links',
  booking_repeat_links: 'Repeat-booking links',
}

const COUNT_ORDER = [
  'quotations', 'quotation_service_items', 'quotation_part_items', 'quotation_status_logs',
  'quotation_appliances', 'invoices', 'payment_transactions', 'cash_collection_records',
  'refunds', 'assignment_history', 'technician_ratings', 'booking_status_logs',
  'tracking_locations', 'escalations', 'sla_breaches', 'coupon_usages',
  'warranties', 'warranty_claims', 'appliance_service_history', 'commissions',
  'booking_part_usage', 'technician_stock_logs', 'stock_movements', 'direct_sales',
  'call_logs', 'wallet_transactions', 'quotation_repeat_links', 'booking_repeat_links',
]

function Card({ title, children, tone = 'default' }: { title?: string; children: React.ReactNode; tone?: 'default' | 'danger' | 'warning' | 'success' }) {
  const tones = {
    default: { background: '#fff', border: '#E2E8F0' },
    danger: { background: '#FEF2F2', border: '#FECACA' },
    warning: { background: '#FFFBEB', border: '#FDE68A' },
    success: { background: '#F0FDF4', border: '#86EFAC' },
  }
  return (
    <div className="card" style={{ padding: 16, border: `1px solid ${tones[tone].border}`, background: tones[tone].background }}>
      {title && <div style={{ fontSize: 13, fontWeight: 800, color: '#0F172A', marginBottom: 12 }}>{title}</div>}
      {children}
    </div>
  )
}

export default function BookingDelete() {
  const { user } = useAuthStore()
  const isSuperAdmin = user?.role === 'SUPER_ADMIN'

  const [bookingNumber, setBookingNumber] = useState('')
  const [preview, setPreview] = useState<any>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [ack, setAck] = useState(false)
  const [confirmation, setConfirmation] = useState('')
  const [reason, setReason] = useState('')
  const [showConfirm, setShowConfirm] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [result, setResult] = useState<any>(null)

  const lookup = async (e?: React.FormEvent) => {
    e?.preventDefault()
    const value = bookingNumber.trim()
    if (!value) return
    setLoading(true); setError(''); setPreview(null); setResult(null)
    setAck(false); setConfirmation(''); setReason('')
    try {
      const res = await bookingsAPI.deletePreview(value)
      setPreview(res.data.data)
      setBookingNumber(res.data.data.booking.booking_number)
    } catch (ex: any) {
      setError(ex.response?.data?.detail || 'Could not find that booking.')
    } finally {
      setLoading(false)
    }
  }

  const permanentlyDelete = async () => {
    if (!preview) return
    setDeleting(true); setError('')
    try {
      const res = await bookingsAPI.permanentDelete({
        booking_number: preview.booking.booking_number,
        confirmation,
        acknowledge: ack,
        reason: reason.trim() || undefined,
      })
      setResult(res.data.data)
      setPreview(null)
      setShowConfirm(false)
      setAck(false); setConfirmation(''); setReason('')
    } catch (ex: any) {
      setError(ex.response?.data?.detail || 'Deletion failed. The booking was not deleted.')
      setShowConfirm(false)
    } finally {
      setDeleting(false)
    }
  }

  if (!isSuperAdmin) {
    return (
      <div style={{ padding: '24px 28px' }}>
        <PageHeader title="Delete Booking" subtitle="Permanent booking deletion is restricted." />
        <Card tone="danger">
          <div style={{ fontSize: 14, fontWeight: 700, color: '#991B1B' }}>Super admin access required</div>
          <div style={{ fontSize: 13, color: '#B91C1C', marginTop: 6 }}>
            Your account is signed in as {user?.role || 'an unknown role'}. This page can only be used by a SUPER_ADMIN.
          </div>
        </Card>
      </div>
    )
  }

  const counts = preview?.related_counts || {}
  const orderedKeys = [
    ...COUNT_ORDER.filter(k => k in counts),
    ...Object.keys(counts).filter(k => !COUNT_ORDER.includes(k)).sort(),
  ]
  const totalRelated = orderedKeys.reduce((sum, k) => sum + (counts[k] || 0), 0)
  const canConfirm = !!preview && ack && confirmation.trim().toLowerCase() === preview.booking.booking_number.toLowerCase()

  return (
    <div style={{ padding: '24px 28px' }}>
      <PageHeader
        title="Delete Booking"
        subtitle="Permanently remove a booking and its owned records. Super admin only — there is no undo."
      />

      <Card tone="danger">
        <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
          <div style={{ fontSize: 24 }}>⚠️</div>
          <div>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#991B1B' }}>Irreversible database deletion</div>
            <div style={{ fontSize: 13, color: '#B91C1C', marginTop: 5, lineHeight: 1.55 }}>
              This removes the booking, quotations, invoices, payments, refunds, assignments, reviews,
              commissions and other owned records. Booking-linked technician wallet credits and debits
              are reversed. Inventory stock history is preserved and unlinked.
            </div>
          </div>
        </div>
      </Card>

      <Card>
        <form onSubmit={lookup} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div style={{ flex: '1 1 260px' }}>
            <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#475569', marginBottom: 5 }}>
              Booking number
            </label>
            <input
              className="input"
              placeholder="e.g. BK12345678"
              value={bookingNumber}
              onChange={e => setBookingNumber(e.target.value)}
              autoFocus
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={loading || !bookingNumber.trim()}>
            {loading ? 'Looking up…' : '🔎 Look up booking'}
          </button>
        </form>
        {error && (
          <div style={{ marginTop: 12, background: '#FEE2E2', color: '#B91C1C', borderRadius: 8, padding: '10px 12px', fontSize: 13 }}>
            {error}
          </div>
        )}
      </Card>

      {loading && <div style={{ textAlign: 'center', padding: 48 }}><Spinner /></div>}

      {result && (
        <Card tone="success">
          <div style={{ fontSize: 15, fontWeight: 800, color: '#166534' }}>✅ Booking deleted permanently</div>
          <div style={{ fontSize: 13, color: '#15803D', marginTop: 6 }}>
            {result.booking_number} and its owned records were removed. {result.related_counts
              ? `${Object.values(result.related_counts).reduce((a: number, b: any) => a + Number(b || 0), 0)} related rows were processed.`
              : ''}
          </div>
          {(result.wallet_adjustments || []).length > 0 && (
            <div style={{ marginTop: 10, fontSize: 12, color: '#166534' }}>
              {result.wallet_adjustments.map((a: any) => (
                <div key={a.wallet_id}>
                  {a.technician_name || 'Technician'} wallet: {money(a.current_balance)} → {money(a.new_balance)}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {preview && (
        <>
          <Card title="Booking details">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
              {[
                ['Booking', preview.booking.booking_number],
                ['Status', preview.booking.status],
                ['Customer', `${preview.booking.customer_name || '—'}${preview.booking.customer_mobile ? ` · ${preview.booking.customer_mobile}` : ''}`],
                ['Service', preview.booking.service_name || '—'],
                ['Technician', preview.booking.technician_name || 'Unassigned'],
                ['Scheduled', `${fmtDate(preview.booking.scheduled_date)}${preview.booking.scheduled_slot ? ` · ${preview.booking.scheduled_slot}` : ''}`],
                ['Created', fmtDate(preview.booking.created_at)],
                ['Booking amount', money(preview.booking.total_amount)],
              ].map(([label, value]) => (
                <div key={label} style={{ background: '#F8FAFC', borderRadius: 8, padding: '9px 11px' }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: 0.4 }}>{label}</div>
                  <div style={{ fontSize: 13, fontWeight: 600, color: '#0F172A', marginTop: 3 }}>{value}</div>
                </div>
              ))}
            </div>
          </Card>

          <Card title={`Related records (${totalRelated} rows)`}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: 8 }}>
              {orderedKeys.map(key => (
                <div key={key} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderRadius: 7, background: counts[key] ? '#F8FAFC' : '#FCFCFD', border: '1px solid #F1F5F9' }}>
                  <span style={{ fontSize: 11, color: '#64748B' }}>{RELATED_LABELS[key] || key.replace(/_/g, ' ')}</span>
                  <span style={{ fontSize: 12, fontWeight: 800, color: counts[key] ? '#0F172A' : '#CBD5E1' }}>{counts[key] || 0}</span>
                </div>
              ))}
            </div>
          </Card>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
            <Card title="Financial impact">
              <div style={{ fontSize: 12, lineHeight: 1.9, color: '#475569' }}>
                <div>Invoice total: <b>{money(preview.financials.invoice_total)}</b></div>
                <div>Successful payments: <b>{money(preview.financials.successful_payment_total)}</b></div>
                <div>Refunds: <b>{money(preview.financials.refund_total)}</b></div>
                <div>Commission records: <b>{money(preview.financials.commission_total)}</b></div>
                <div>Paid commission: <b>{money(preview.financials.paid_commission_total)}</b></div>
                <div>Wallet credits reversed: <b>{money(preview.financials.wallet_credit_total)}</b></div>
                <div>Wallet debits reversed: <b>{money(preview.financials.wallet_debit_total)}</b></div>
              </div>
            </Card>
            <Card title="Warnings" tone="warning">
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12, color: '#92400E', lineHeight: 1.7 }}>
                {(preview.warnings || []).map((w: string, i: number) => <li key={i}>{w}</li>)}
              </ul>
            </Card>
          </div>

          {(preview.wallet_adjustments || []).length > 0 && (
            <Card title="Technician wallet adjustment">
              <div style={{ overflowX: 'auto' }}>
                <table className="data-table" style={{ minWidth: 620 }}>
                  <thead><tr><th>Technician</th><th>Credits reversed</th><th>Debits reversed</th><th>Current</th><th>After deletion</th></tr></thead>
                  <tbody>
                    {preview.wallet_adjustments.map((a: any) => (
                      <tr key={a.wallet_id}>
                        <td style={{ fontWeight: 700 }}>{a.technician_name || 'Technician'}</td>
                        <td>{money(a.credit_total)}</td>
                        <td>{money(a.debit_total)}</td>
                        <td>{money(a.current_balance)}</td>
                        <td style={{ fontWeight: 800, color: a.new_balance < 0 ? '#B91C1C' : '#166534' }}>{money(a.new_balance)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          {(preview.quotations || []).length > 0 && (
            <Card title="Quotations">
              <table className="data-table">
                <thead><tr><th>Number</th><th>Status</th><th>Total</th><th>Created</th></tr></thead>
                <tbody>{preview.quotations.map((q: any) => (
                  <tr key={q.id}><td style={{ fontWeight: 700 }}>{q.quotation_number}</td><td>{q.status}</td><td>{money(q.total_amount)}</td><td>{fmtDate(q.created_at)}</td></tr>
                ))}</tbody>
              </table>
            </Card>
          )}

          {(preview.invoices || []).length > 0 && (
            <Card title="Invoices & payments">
              <table className="data-table">
                <thead><tr><th>Invoice</th><th>Status</th><th>Total</th><th>Balance</th></tr></thead>
                <tbody>{preview.invoices.map((i: any) => (
                  <tr key={i.id}><td style={{ fontWeight: 700 }}>{i.invoice_number}</td><td>{i.status}</td><td>{money(i.total_amount)}</td><td>{money(i.balance_amount)}</td></tr>
                ))}</tbody>
              </table>
              {(preview.payments || []).length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, fontWeight: 800, color: '#475569', marginBottom: 6 }}>Payments</div>
                  <table className="data-table">
                    <thead><tr><th>Transaction</th><th>Method</th><th>Status</th><th>Amount</th></tr></thead>
                    <tbody>{preview.payments.map((p: any) => (
                      <tr key={p.id}><td style={{ fontFamily: 'monospace', fontSize: 11 }}>{p.transaction_number}</td><td>{p.method}</td><td>{p.status}</td><td style={{ fontWeight: 700 }}>{money(p.amount)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {(preview.assignments || []).length > 0 || (preview.reviews || []).length > 0 || (preview.commissions || []).length > 0 ? (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 14 }}>
              {(preview.assignments || []).length > 0 && (
                <Card title="Assignments">
                  <table className="data-table">
                    <thead><tr><th>Technician</th><th>Type</th><th>Status</th></tr></thead>
                    <tbody>{preview.assignments.map((a: any) => (
                      <tr key={a.id}><td>{a.technician_name || '—'}</td><td>{a.assignment_type}</td><td>{a.status}</td></tr>
                    ))}</tbody>
                  </table>
                </Card>
              )}
              {(preview.reviews || []).length > 0 && (
                <Card title="Reviews">
                  {preview.reviews.map((r: any) => (
                    <div key={r.id} style={{ borderBottom: '1px solid #F1F5F9', padding: '7px 0', fontSize: 12 }}>
                      <b>{r.technician_name || 'Technician'}</b> · {r.rating}/5
                      {r.review && <div style={{ color: '#64748B', marginTop: 2 }}>{r.review}</div>}
                    </div>
                  ))}
                </Card>
              )}
              {(preview.commissions || []).length > 0 && (
                <Card title="Commissions">
                  <table className="data-table">
                    <thead><tr><th>Technician</th><th>Item</th><th>Status</th><th>Amount</th></tr></thead>
                    <tbody>{preview.commissions.map((c: any) => (
                      <tr key={c.id}><td>{c.technician_name || '—'}</td><td>{c.item_name || c.item_type}</td><td>{c.status}</td><td>{money(c.commission_amount)}</td></tr>
                    ))}</tbody>
                  </table>
                </Card>
              )}
            </div>
          ) : null}

          <Card title="Verify and delete" tone="danger">
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: 9, fontSize: 13, color: '#7F1D1D', marginBottom: 14 }}>
              <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} style={{ marginTop: 2 }} />
              <span>I understand this permanently deletes the booking and its owned records, and reverses booking-linked technician wallet entries.</span>
            </label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#7F1D1D', marginBottom: 5 }}>
                  Type <code>{preview.booking.booking_number}</code> to confirm
                </label>
                <input
                  className="input"
                  value={confirmation}
                  onChange={e => setConfirmation(e.target.value)}
                  placeholder={preview.booking.booking_number}
                  autoComplete="off"
                />
              </div>
              <div>
                <label style={{ display: 'block', fontSize: 12, fontWeight: 700, color: '#7F1D1D', marginBottom: 5 }}>Reason (optional)</label>
                <input className="input" value={reason} onChange={e => setReason(e.target.value)} placeholder="Why is this booking being deleted?" />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 16, flexWrap: 'wrap' }}>
              <button
                className="btn btn-primary"
                disabled={!canConfirm}
                onClick={() => setShowConfirm(true)}
                style={{ background: canConfirm ? '#DC2626' : '#FCA5A5', borderColor: canConfirm ? '#DC2626' : '#FCA5A5' }}
              >
                🗑️ Permanently delete booking
              </button>
              {!canConfirm && (
                <span style={{ fontSize: 11, color: '#94A3B8' }}>
                  Tick the acknowledgement and type the booking number exactly.
                </span>
              )}
            </div>
          </Card>

          {(preview.preserved_links || []).length > 0 && (
            <div style={{ fontSize: 11, color: '#94A3B8', padding: '0 4px 20px', lineHeight: 1.6 }}>
              {preview.preserved_links.map((p: string, i: number) => <div key={i}>ℹ️ {p}</div>)}
            </div>
          )}
        </>
      )}

      {showConfirm && preview && (
        <Modal title="Final deletion confirmation" onClose={() => setShowConfirm(false)} size="sm">
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', borderRadius: 10, padding: 14, marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 800, color: '#991B1B' }}>Delete {preview.booking.booking_number} forever?</div>
            <div style={{ fontSize: 12, color: '#B91C1C', marginTop: 6, lineHeight: 1.6 }}>
              {totalRelated} related rows will be processed. This cannot be undone.
              {preview.financials.successful_payment_total > 0 && (
                <> Successful payments of {money(preview.financials.successful_payment_total)} are recorded on this booking.</>
              )}
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button className="btn btn-secondary" onClick={() => setShowConfirm(false)} disabled={deleting}>Cancel</button>
            <button
              className="btn btn-primary"
              onClick={permanentlyDelete}
              disabled={deleting}
              style={{ background: '#DC2626', borderColor: '#DC2626' }}
            >
              {deleting ? 'Deleting…' : 'Yes, delete permanently'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
