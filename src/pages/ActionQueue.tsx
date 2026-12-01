/**
 * ActionQueue.tsx — one inbox for admin decisions that block the workflow.
 *
 * Sources:
 *   • SUBMITTED quotations waiting for approval
 *   • bookings parked in CANCELLATION_REQUESTED
 *   • invoices reopened to DRAFT while their quotation is corrected
 */
import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { bookingsAPI, invoicesAPI, quotationsAPI } from '@/services/api'
import PageHeader from '@/components/layout/PageHeader'
import Modal from '@/components/ui/Modal'
import Spinner from '@/components/ui/Spinner'

const money = (n: number | null | undefined) => `₹${Math.round(n || 0).toLocaleString('en-IN')}`
const fmtDT = (d: string | null | undefined) => d
  ? new Date(d).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '—'

type CancelDecision = { booking: any; mode: 'approve' | 'reject' } | null

export default function ActionQueue() {
  const navigate = useNavigate()
  const [quotes, setQuotes] = useState<any[]>([])
  const [cancellations, setCancellations] = useState<any[]>([])
  const [draftInvoices, setDraftInvoices] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [acting, setActing] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [decision, setDecision] = useState<CancelDecision>(null)
  const [decisionReason, setDecisionReason] = useState('')

  const load = useCallback(async () => {
    setLoading(true); setError('')
    const [q, c, i] = await Promise.allSettled([
      quotationsAPI.list({ status: 'SUBMITTED', per_page: 100 }),
      bookingsAPI.list({ status: 'CANCELLATION_REQUESTED', per_page: 100, sort_by: 'created_at', sort_order: 'asc' }),
      invoicesAPI.list({ status: 'DRAFT', per_page: 100 }),
    ])
    const failures: string[] = []
    if (q.status === 'fulfilled') setQuotes(q.value.data?.data?.items || [])
    else { setQuotes([]); failures.push('quotation approvals') }
    if (c.status === 'fulfilled') setCancellations(c.value.data?.data?.items || [])
    else { setCancellations([]); failures.push('cancellation requests') }
    if (i.status === 'fulfilled') setDraftInvoices(i.value.data?.data?.items || [])
    else { setDraftInvoices([]); failures.push('reopened invoices') }
    if (failures.length) setError(`Could not load: ${failures.join(', ')}. Refresh to retry.`)
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const approveQuotation = async (q: any) => {
    const ok = window.confirm(
      `Approve ${q.quotation_number} for ${q.booking_number || 'this booking'} at ${money(q.total_amount)}?\n\n` +
      'Direct approval advances the booking and is recorded in the audit trail. Approve at your own risk.'
    )
    if (!ok) return
    setActing(`q:${q.id}`); setError(''); setNotice('')
    try {
      await quotationsAPI.approve(q.id)
      setNotice(`Quotation ${q.quotation_number} approved.`)
      await load()
    } catch (ex: any) {
      setError(ex?.response?.data?.detail || 'Quotation approval failed.')
    } finally { setActing(null) }
  }

  const openDecision = (booking: any, mode: 'approve' | 'reject') => {
    setDecision({ booking, mode })
    setDecisionReason(
      mode === 'approve'
        ? (booking.cancelled_reason || 'Cancellation confirmed by admin')
        : 'Cancellation rejected by admin — booking restored'
    )
  }

  const submitDecision = async () => {
    if (!decision) return
    setActing(`c:${decision.booking.id}`); setError(''); setNotice('')
    try {
      if (decision.mode === 'approve') {
        await bookingsAPI.confirmCancellation(decision.booking.id, decisionReason.trim() || undefined)
        setNotice(`Booking ${decision.booking.booking_number} cancelled.`)
      } else {
        await bookingsAPI.rejectCancellation(decision.booking.id, decisionReason.trim() || undefined)
        setNotice(`Booking ${decision.booking.booking_number} restored.`)
      }
      setDecision(null)
      await load()
    } catch (ex: any) {
      setError(ex?.response?.data?.detail || 'Cancellation decision failed.')
    } finally { setActing(null) }
  }

  const total = quotes.length + cancellations.length + draftInvoices.length

  return (
    <div style={{ paddingBottom: 40 }}>
      <PageHeader
        title="Action Queue"
        subtitle={
          <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <HeaderCount icon="📄" label="Approvals" count={quotes.length} loading={loading} bg="#DBEAFE" color="#1D4ED8" target="queue-approvals" />
            <HeaderCount icon="⚠️" label="Cancellations" count={cancellations.length} loading={loading} bg="#FEF3C7" color="#92400E" target="queue-cancellations" />
            <HeaderCount icon="🧾" label="Invoice corrections" count={draftInvoices.length} loading={loading} bg="#EDE9FE" color="#6D28D9" target="queue-invoices" />
          </span>
        }
        actions={<button className="btn btn-secondary" onClick={load} disabled={loading}>↻ Refresh queue</button>}
      />

      <div style={{ padding: '16px 28px 0', maxWidth: 1400 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 10, marginBottom: 16 }}>
          {[
            { label: 'Quotation approvals', value: quotes.length, icon: '📄', color: '#1D4ED8', bg: '#EFF6FF', border: '#BFDBFE' },
            { label: 'Cancellation requests', value: cancellations.length, icon: '⚠️', color: '#B45309', bg: '#FFFBEB', border: '#FDE68A' },
            { label: 'Reopened invoices', value: draftInvoices.length, icon: '🧾', color: '#6D28D9', bg: '#F5F3FF', border: '#DDD6FE' },
          ].map(card => (
            <div key={card.label} style={{ background: card.bg, border: `1px solid ${card.border}`, borderRadius: 10, padding: '12px 14px' }}>
              <div style={{ fontSize: 18 }}>{card.icon}</div>
              <div style={{ fontSize: 24, fontWeight: 800, color: card.color, marginTop: 2 }}>{card.value}</div>
              <div style={{ fontSize: 11, fontWeight: 700, color: card.color }}>{card.label}</div>
            </div>
          ))}
          <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10, padding: '12px 14px' }}>
            <div style={{ fontSize: 18 }}>📥</div>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#0F172A', marginTop: 2 }}>{total}</div>
            <div style={{ fontSize: 11, fontWeight: 700, color: '#64748B' }}>Total waiting</div>
          </div>
        </div>

        {notice && (
          <div style={{ background: '#F0FDF4', border: '1px solid #86EFAC', color: '#166534', borderRadius: 8, padding: '9px 12px', marginBottom: 12, fontSize: 12 }}>
            ✅ {notice}
          </div>
        )}
        {error && (
          <div style={{ background: '#FEF2F2', border: '1px solid #FECACA', color: '#B91C1C', borderRadius: 8, padding: '9px 12px', marginBottom: 12, fontSize: 12 }}>
            ⚠ {error}
          </div>
        )}

        {loading ? (
          <div style={{ textAlign: 'center', padding: 60 }}><Spinner /><div style={{ marginTop: 10, fontSize: 12, color: '#94A3B8' }}>Loading decisions…</div></div>
        ) : (
          <div style={{ display: 'grid', gap: 16 }}>
            {/* Quotation approvals */}
            <section id="queue-approvals" style={{ ...cardStyle, scrollMarginTop: 16 }}>
              <SectionHead
                icon="📄"
                title="Quotation approvals"
                count={quotes.length}
                hint="Submitted quotations waiting for admin review. Customer approval requests land here automatically."
              />
              {quotes.length === 0 ? <Empty text="No quotations waiting for approval." /> : quotes.map((q: any) => (
                <Row key={q.id}>
                  <div style={{ flex: '1 1 260px', minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13, color: '#1D4ED8', fontFamily: 'monospace' }}>{q.quotation_number}</b>
                      <span style={pill('#DBEAFE', '#1D4ED8')}>SUBMITTED</span>
                      <span style={{ fontSize: 11, color: '#94A3B8' }}>v{q.version}</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                      {q.booking_number || '—'} · {q.customer_name || 'Customer'} · {q.customer_mobile || ''}
                    </div>
                    <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 3 }}>
                      🕐 {fmtDT(q.created_at)} · 🧾 {q.tax_mode === 'NONE' ? 'Non-tax' : `${q.tax_mode} GST`}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 100 }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#059669' }}>{money(q.total_amount)}</div>
                    <div style={{ fontSize: 10, color: '#94A3B8' }}>quotation total</div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/bookings/${q.booking_id}/quotations/${q.id}`)}>
                      Review
                    </button>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ background: '#166534' }}
                      disabled={acting === `q:${q.id}`}
                      onClick={() => approveQuotation(q)}
                    >
                      {acting === `q:${q.id}` ? <Spinner size="sm" /> : 'Approve'}
                    </button>
                  </div>
                </Row>
              ))}
            </section>

            {/* Cancellation requests */}
            <section id="queue-cancellations" style={{ ...cardStyle, scrollMarginTop: 16 }}>
              <SectionHead
                icon="⚠️"
                title="Cancellation requests"
                count={cancellations.length}
                hint="Technician or customer asked to cancel. Confirm to cancel, or reject to restore the previous stage."
              />
              {cancellations.length === 0 ? <Empty text="No pending cancellation requests." /> : cancellations.map((b: any) => (
                <Row key={b.id} style={{ borderColor: '#FDE68A', background: '#FFFDF5' }}>
                  <div style={{ flex: '1 1 300px', minWidth: 230 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13, color: '#92400E', fontFamily: 'monospace' }}>{b.booking_number}</b>
                      <span style={pill('#FEF3C7', '#92400E')}>CANCELLATION REQUESTED</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                      {b.customer_name || 'Customer'} · {b.customer_mobile || ''}
                      {b.technician_name ? ` · 👷 ${b.technician_name}` : ''}
                    </div>
                    <div style={{ fontSize: 12, color: '#991B1B', marginTop: 5 }}>
                      <b>Reason:</b> {b.cancelled_reason || 'No reason provided'}
                    </div>
                    <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 3 }}>
                      📅 {b.scheduled_date || '—'} {b.scheduled_slot ? `· ${b.scheduled_slot}` : ''} · total {money(b.total_amount)}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary btn-sm" onClick={() => navigate(`/bookings/${b.id}/manage`)}>Open manage</button>
                    <button className="btn btn-secondary btn-sm" style={{ background: '#FEF2F2', color: '#B91C1C', border: '1px solid #FECACA' }} onClick={() => openDecision(b, 'approve')}>Confirm cancel</button>
                    <button className="btn btn-secondary btn-sm" style={{ background: '#F0FDF4', color: '#166534', border: '1px solid #86EFAC' }} onClick={() => openDecision(b, 'reject')}>Keep booking</button>
                  </div>
                </Row>
              ))}
            </section>

            {/* Reopened invoices */}
            <section id="queue-invoices" style={{ ...cardStyle, scrollMarginTop: 16 }}>
              <SectionHead
                icon="🧾"
                title="Reopened invoices"
                count={draftInvoices.length}
                hint="These invoices are DRAFT while their quotation is corrected. Re-approving the quotation updates the invoice automatically."
              />
              {draftInvoices.length === 0 ? <Empty text="No invoices are waiting for quotation correction." /> : draftInvoices.map((inv: any) => (
                <Row key={inv.id} style={{ borderColor: '#DDD6FE', background: '#FCFBFF' }}>
                  <div style={{ flex: '1 1 280px', minWidth: 220 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <b style={{ fontSize: 13, color: '#6D28D9', fontFamily: 'monospace' }}>{inv.invoice_number}</b>
                      <span style={pill('#EDE9FE', '#6D28D9')}>DRAFT · REOPENED</span>
                    </div>
                    <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
                      {inv.booking_number || '—'} · {inv.customer_name || 'Customer'} · {inv.invoice_type?.replace(/_/g, ' ')}
                    </div>
                    <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 3 }}>
                      🕐 {fmtDT(inv.created_at)} · balance {money(inv.balance_amount)}
                    </div>
                  </div>
                  <div style={{ textAlign: 'right', minWidth: 100 }}>
                    <div style={{ fontSize: 17, fontWeight: 800, color: '#6D28D9' }}>{money(inv.total_amount)}</div>
                    <div style={{ fontSize: 10, color: '#94A3B8' }}>previous total</div>
                  </div>
                  <button
                    className="btn btn-secondary btn-sm"
                    style={{ background: '#F5F3FF', color: '#6D28D9', border: '1px solid #DDD6FE' }}
                    onClick={() => navigate(
                      inv.quotation_id
                        ? `/bookings/${inv.booking_id}/quotations/${inv.quotation_id}`
                        : `/bookings/${inv.booking_id}/quotations`
                    )}
                  >
                    Open correction →
                  </button>
                </Row>
              ))}
            </section>
          </div>
        )}
      </div>

      {decision && (
        <Modal
          title={decision.mode === 'approve' ? `Confirm cancellation — ${decision.booking.booking_number}` : `Keep booking — ${decision.booking.booking_number}`}
          onClose={() => setDecision(null)}
          size="sm"
        >
          <div style={{
            background: decision.mode === 'approve' ? '#FEF2F2' : '#F0FDF4',
            border: `1px solid ${decision.mode === 'approve' ? '#FECACA' : '#86EFAC'}`,
            color: decision.mode === 'approve' ? '#991B1B' : '#166534',
            borderRadius: 8, padding: '10px 12px', marginBottom: 12, fontSize: 12,
          }}>
            {decision.mode === 'approve'
              ? 'This cancels the booking immediately. Unpaid invoices are voided; captured payments block cancellation.'
              : 'This rejects the cancellation and restores the booking to its previous workflow stage.'}
          </div>
          <label style={{ display: 'block', fontSize: 12, fontWeight: 700, marginBottom: 5 }}>
            {decision.mode === 'approve' ? 'Cancellation reason' : 'Reason for keeping the booking'}
          </label>
          <textarea
            className="input"
            rows={3}
            value={decisionReason}
            onChange={e => setDecisionReason(e.target.value)}
            style={{ resize: 'vertical', marginBottom: 14 }}
          />
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              className="btn btn-secondary"
              onClick={() => setDecision(null)}
              disabled={acting === `c:${decision.booking.id}`}
            >
              Back
            </button>
            <button
              className="btn btn-primary"
              style={{ flex: 1, background: decision.mode === 'approve' ? '#DC2626' : '#166534' }}
              onClick={submitDecision}
              disabled={acting === `c:${decision.booking.id}`}
            >
              {acting === `c:${decision.booking.id}`
                ? <Spinner size="sm" />
                : decision.mode === 'approve' ? 'Confirm cancellation' : 'Restore booking'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}

const cardStyle: React.CSSProperties = {
  background: '#fff', border: '1px solid #E2E8F0', borderRadius: 12, overflow: 'hidden',
}

function SectionHead({ icon, title, count, hint }: { icon: string; title: string; count: number; hint: string }) {
  return (
    <div style={{ padding: '12px 14px', background: '#F8FAFC', borderBottom: '1px solid #E2E8F0' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span style={{ fontSize: 16 }}>{icon}</span>
        <span style={{ fontSize: 14, fontWeight: 800, color: '#0F172A' }}>{title}</span>
        <span style={{ background: count ? '#1B4FD8' : '#E2E8F0', color: count ? '#fff' : '#64748B', borderRadius: 20, padding: '1px 8px', fontSize: 10, fontWeight: 800 }}>{count}</span>
      </div>
      <div style={{ fontSize: 11, color: '#64748B', marginTop: 3 }}>{hint}</div>
    </div>
  )
}

function Row({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap',
      padding: '12px 14px', borderTop: '1px solid #F1F5F9', background: '#fff', ...style,
    }}>
      {children}
    </div>
  )
}

function Empty({ text }: { text: string }) {
  return <div style={{ padding: '20px 14px', textAlign: 'center', fontSize: 12, color: '#94A3B8' }}>{text}</div>
}

function HeaderCount({ icon, label, count, loading, bg, color, target }: {
  icon: string; label: string; count: number; loading: boolean; bg: string; color: string; target: string
}) {
  return (
    <button
      type="button"
      title={`Jump to ${label.toLowerCase()}`}
      onClick={() => document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 5, padding: '2px 8px',
        borderRadius: 20, background: bg, color, fontSize: 11, fontWeight: 700,
        border: 'none', cursor: 'pointer', fontFamily: 'inherit',
      }}
    >
      <span>{icon}</span>
      <span>{label}</span>
      <span style={{ minWidth: 16, height: 16, padding: '0 4px', borderRadius: 10, background: 'rgba(255,255,255,0.75)', textAlign: 'center', lineHeight: '16px', fontWeight: 800 }}>
        {loading ? '…' : count}
      </span>
    </button>
  )
}

function pill(bg: string, color: string): React.CSSProperties {
  return { background: bg, color, borderRadius: 20, padding: '2px 8px', fontSize: 9, fontWeight: 800, letterSpacing: 0.2 }
}
