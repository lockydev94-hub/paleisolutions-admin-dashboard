import { useState, useEffect, useCallback } from 'react'
import { api } from '@/services/api'
import Toast, { useToast } from '@/components/ui/Toast'
import Modal from '@/components/ui/Modal'

// ── helpers ───────────────────────────────────────────────────────────────────
const INR = (n: number | null | undefined) =>
  `₹${(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

function statusBadge(status: string | null) {
  if (!status) return (
    <span style={{
      fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20,
      background: 'linear-gradient(135deg,#F1F5F9,#E2E8F0)', color: '#94A3B8',
      border: '1px solid #CBD5E1', letterSpacing: '0.03em', display: 'inline-flex', alignItems: 'center', gap: 4
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: '#94A3B8', display: 'inline-block' }} />
      Not Generated
    </span>
  )
  const cfg: Record<string, { bg: string; color: string; border: string; dot: string }> = {
    GENERATED:    { bg: 'linear-gradient(135deg,#DBEAFE,#EFF6FF)', color: '#1D4ED8', border: '#93C5FD', dot: '#3B82F6' },
    PAID:         { bg: 'linear-gradient(135deg,#D1FAE5,#ECFDF5)', color: '#065F46', border: '#6EE7B7', dot: '#10B981' },
    SENT_TO_BANK: { bg: 'linear-gradient(135deg,#DDD6FE,#F5F3FF)', color: '#5B21B6', border: '#A78BFA', dot: '#8B5CF6' },
  }
  const c = cfg[status] || { bg: 'linear-gradient(135deg,#F1F5F9,#E2E8F0)', color: '#475569', border: '#CBD5E1', dot: '#94A3B8' }
  return (
    <span style={{
      fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20,
      background: c.bg, color: c.color, border: `1px solid ${c.border}`,
      letterSpacing: '0.03em', display: 'inline-flex', alignItems: 'center', gap: 5
    }}>
      <span style={{ width: 5, height: 5, borderRadius: '50%', background: c.dot, display: 'inline-block' }} />
      {status.replace(/_/g, ' ')}
    </span>
  )
}

function bookingStatusColor(status: string) {
  const m: Record<string, string> = {
    COMPLETED: '#059669', CANCELLED: '#EF4444', IN_PROGRESS: '#F59E0B',
    CONFIRMED: '#1D4ED8', PENDING: '#64748B', CALLED: '#7C3AED',
  }
  return m[status] || '#64748B'
}

type TabKey = 'bookings' | 'attendance' | 'cash' | 'revenue' | 'salary'

function TabBar({ tabs, active, onSelect }: { tabs: { key: TabKey; label: string; icon: string }[]; active: TabKey; onSelect: (k: TabKey) => void }) {
  return (
    <div style={{ display: 'flex', gap: 2, background: '#F1F5F9', borderRadius: 12, padding: 4, marginBottom: 20 }}>
      {tabs.map(t => (
        <button key={t.key} onClick={() => onSelect(t.key)}
          style={{
            flex: 1, padding: '8px 6px', border: 'none', cursor: 'pointer', borderRadius: 9,
            fontSize: 12, fontWeight: active === t.key ? 700 : 500,
            background: active === t.key ? 'white' : 'transparent',
            color: active === t.key ? '#1B4FD8' : '#64748B',
            boxShadow: active === t.key ? '0 2px 8px rgba(0,0,0,0.10)' : 'none',
            transition: 'all 0.18s',
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2,
          }}>
          <span style={{ fontSize: 15 }}>{t.icon}</span>
          <span>{t.label}</span>
        </button>
      ))}
    </div>
  )
}

function StatPill({ icon, label, value, color = '#1B4FD8', bg = '#EFF6FF' }: { icon: string; label: string; value: string | number; color?: string; bg?: string }) {
  return (
    <div style={{ background: bg, borderRadius: 12, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ width: 40, height: 40, borderRadius: 10, background: color + '20',
        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 20, flexShrink: 0 }}>
        {icon}
      </div>
      <div>
        <div style={{ fontSize: 11, color: '#64748B', fontWeight: 500 }}>{label}</div>
        <div style={{ fontSize: 16, fontWeight: 800, color: '#0F172A', marginTop: 1 }}>{value}</div>
      </div>
    </div>
  )
}

// ── Premium Summary Card ──────────────────────────────────────────────────────
function SummaryCard({
  icon, label, value, sub, gradient, iconBg, textColor, accentColor,
}: {
  icon: string; label: string; value: string | number; sub?: string
  gradient: string; iconBg: string; textColor: string; accentColor: string
}) {
  return (
    <div style={{
      background: 'white',
      borderRadius: 16,
      padding: '20px 22px',
      border: '1px solid #E2E8F0',
      position: 'relative',
      overflow: 'hidden',
      boxShadow: '0 2px 12px rgba(0,0,0,0.06)',
      transition: 'transform 0.18s, box-shadow 0.18s',
    }}
      onMouseEnter={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(-2px)'
        ;(e.currentTarget as HTMLDivElement).style.boxShadow = '0 8px 28px rgba(0,0,0,0.10)'
      }}
      onMouseLeave={e => {
        (e.currentTarget as HTMLDivElement).style.transform = 'translateY(0)'
        ;(e.currentTarget as HTMLDivElement).style.boxShadow = '0 2px 12px rgba(0,0,0,0.06)'
      }}
    >
      {/* gradient accent bar top */}
      <div style={{
        position: 'absolute', top: 0, left: 0, right: 0, height: 4,
        background: gradient, borderRadius: '16px 16px 0 0',
      }} />
      {/* decorative circle */}
      <div style={{
        position: 'absolute', top: -20, right: -20,
        width: 100, height: 100, borderRadius: '50%',
        background: accentColor + '12',
      }} />
      <div style={{ position: 'relative' }}>
        <div style={{
          width: 44, height: 44, borderRadius: 12, background: iconBg,
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          fontSize: 22, marginBottom: 14, boxShadow: `0 4px 12px ${accentColor}30`,
        }}>
          {icon}
        </div>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#94A3B8', textTransform: 'uppercase', letterSpacing: '0.07em', marginBottom: 6 }}>
          {label}
        </div>
        <div style={{ fontSize: 26, fontWeight: 900, color: textColor, letterSpacing: '-0.5px', lineHeight: 1 }}>
          {value}
        </div>
        {sub && (
          <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 6, fontWeight: 500 }}>
            {sub}
          </div>
        )}
      </div>
    </div>
  )
}

export default function SalarySettlement() {
  const now = new Date()
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [year,  setYear]  = useState(now.getFullYear())
  const [list,  setList]  = useState<any[]>([])
  const [loading, setLoading] = useState(false)

  const [genModal,    setGenModal]    = useState<any | null>(null)
  const [genForm,     setGenForm]     = useState<any>({})
  const [genLoading,  setGenLoading]  = useState(false)
  const [genTab,      setGenTab]      = useState<TabKey>('bookings')
  const [preview,     setPreview]     = useState<any | null>(null)
  const [prevLoading, setPrevLoading] = useState(false)

  const [viewData,    setViewData]    = useState<any | null>(null)
  const [viewLoading, setViewLoading] = useState(false)
  const [viewTab,     setViewTab]     = useState<TabKey>('bookings')

  const [payModal,   setPayModal]   = useState<any | null>(null)
  const [payLoading, setPayLoading] = useState(false)
  const [walletInfo, setWalletInfo] = useState<any | null>(null)
  const [payForm,    setPayForm]    = useState({ payout_method: 'UPI', payment_reference: '' })

  const { toasts, removeToast, toast } = useToast()

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get(`/salary-settlements/groups/salary-technicians?month=${month}&year=${year}`)
      setList(res.data?.data?.technicians || [])
    } catch {
      toast.error('Failed to load salary technicians')
    } finally {
      setLoading(false)
    }
  }, [month, year])

  useEffect(() => { load() }, [load])

  const loadPreview = async (row: any) => {
    setPrevLoading(true)
    setPreview(null)
    try {
      const res = await api.get(`/salary-settlements/preview?technician_id=${row.technician_id}&month=${month}&year=${year}`)
      setPreview(res.data?.data || null)
    } catch {
      setPreview(null)
    } finally {
      setPrevLoading(false)
    }
  }

  const openGenerate = (row: any) => {
    setGenModal(row)
    setGenTab('bookings')
    setGenForm({
      monthly_salary:   row.monthly_salary || 0,
      petrol_amount:    0,
      mobile_recharge:  0,
      bonus_amount:     0,
      hra_amount:       0,
      other_allowances: 0,
      deductions:       0,
      deduction_notes:  '',
      admin_notes:      '',
    })
    loadPreview(row)
  }

  const openEdit = async (row: any) => {
    if (!row.settlement_id) { openGenerate(row); return }
    setViewLoading(true)
    try {
      const res = await api.get(`/salary-settlements/${row.settlement_id}`)
      const d = res.data?.data || {}
      setGenModal(row)
      setGenTab('bookings')
      setGenForm({
        monthly_salary:   d.monthly_salary   || 0,
        petrol_amount:    d.petrol_amount    || 0,
        mobile_recharge:  d.mobile_recharge  || 0,
        bonus_amount:     d.bonus_amount     || 0,
        hra_amount:       d.hra_amount       || 0,
        other_allowances: d.other_allowances || 0,
        deductions:       d.deductions       || 0,
        deduction_notes:  d.deduction_notes  || '',
        admin_notes:      d.admin_notes      || '',
        _settlement_id:   d.id,
        _status:          d.status,
      })
      setPreview({
        summary: {
          total_bookings:     d.total_bookings    || 0,
          attendance_days:    d.attendance_days   || 0,
          total_hours_worked: d.total_hours_worked || 0,
          cash_in_hand_total: d.cash_collections?.reduce((s: number, c: any) => s + (c.amount || 0), 0) || 0,
          cash_in_hand_count: d.cash_collections?.length || 0,
          revenue_cash:       d.revenue_summary?.cash_total     || 0,
          revenue_online:     d.revenue_summary?.online_total   || 0,
          revenue_pay_later:  d.revenue_summary?.pay_later_total || 0,
          revenue_total:      d.revenue_summary?.total_revenue  || 0,
        },
        bookings:             d.bookings            || [],
        attendance:           d.attendance          || [],
        cash_collections:     d.cash_collections    || [],
        revenue_transactions: d.revenue_transactions || [],
      })
    } catch {
      toast.error('Failed to load settlement')
    } finally {
      setViewLoading(false)
    }
  }

  const saveGenerate = async () => {
    if (!genModal) return
    setGenLoading(true)
    try {
      if (genForm._settlement_id && genForm._status === 'GENERATED') {
        await api.patch(`/salary-settlements/${genForm._settlement_id}`, genForm)
        toast.success('Settlement updated')
      } else {
        await api.post('/salary-settlements/generate', {
          technician_id: genModal.technician_id,
          month, year,
          ...genForm,
        })
        toast.success('Salary settlement generated')
      }
      setGenModal(null)
      load()
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to save settlement')
    } finally {
      setGenLoading(false)
    }
  }

  const openView = async (row: any) => {
    if (!row.settlement_id) return
    setViewLoading(true)
    setViewTab('bookings')
    try {
      const res = await api.get(`/salary-settlements/${row.settlement_id}`)
      setViewData(res.data?.data || null)
    } catch {
      toast.error('Failed to load details')
    } finally {
      setViewLoading(false)
    }
  }

  const openPay = async (row: any) => {
    if (!row.settlement_id) return
    setPayModal(row)
    setPayForm({ payout_method: 'UPI', payment_reference: '' })
    try {
      const res = await api.get(`/salary-settlements/technician/${row.technician_id}/wallet-info`)
      setWalletInfo(res.data?.data || null)
    } catch {
      setWalletInfo(null)
    }
  }

  const paySalary = async () => {
    if (!payModal) return
    setPayLoading(true)
    try {
      await api.post(`/salary-settlements/${payModal.settlement_id}/pay`, payForm)
      toast.success(`Salary credited to ${payModal.technician_name}'s wallet`)
      setPayModal(null)
      load()
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to pay salary')
    } finally {
      setPayLoading(false)
    }
  }

  const sendToBank = async () => {
    if (!payModal) return
    setPayLoading(true)
    try {
      await api.post(`/salary-settlements/${payModal.settlement_id}/send-to-bank`, payForm)
      toast.success(`Transfer initiated for ${payModal.technician_name}`)
      setPayModal(null)
      load()
    } catch (e: any) {
      toast.error(e?.response?.data?.detail || 'Failed to initiate transfer')
    } finally {
      setPayLoading(false)
    }
  }

  const gross = (f: any) =>
    (Number(f.monthly_salary)||0) + (Number(f.petrol_amount)||0) +
    (Number(f.mobile_recharge)||0) + (Number(f.bonus_amount)||0) +
    (Number(f.hra_amount)||0) + (Number(f.other_allowances)||0)
  const net = (f: any) => gross(f) - (Number(f.deductions)||0)

  const SummaryBar = ({ s }: { s: any }) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 10, marginBottom: 20 }}>
      <StatPill icon="📋" label="Total Bookings"  value={s.total_bookings || 0}            color="#1B4FD8" bg="#EFF6FF" />
      <StatPill icon="📅" label="Days Present"    value={`${s.attendance_days || 0} days`} color="#059669" bg="#ECFDF5" />
      <StatPill icon="💵" label="Cash in Hand"    value={INR(s.cash_in_hand_total || 0)}   color="#D97706" bg="#FFFBEB" />
      <StatPill icon="💰" label="Total Revenue"   value={INR(s.revenue_total || 0)}         color="#7C3AED" bg="#F5F3FF" />
    </div>
  )

  const renderPreviewTab = (tab: TabKey, data: any) => {
    if (!data) return <div style={{ padding: 40, textAlign: 'center', color: '#94A3B8' }}>No data available</div>

    if (tab === 'bookings') {
      const bk = data.bookings || []
      if (!bk.length) return <div style={{ padding: 30, textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>No bookings this month</div>
      const counts: Record<string, number> = {}
      bk.forEach((b: any) => { counts[b.status] = (counts[b.status] || 0) + 1 })
      return (
        <div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
            {Object.entries(counts).map(([st, cnt]) => (
              <span key={st} style={{ fontSize: 11, fontWeight: 700, padding: '4px 12px', borderRadius: 20,
                background: bookingStatusColor(st) + '18', color: bookingStatusColor(st),
                border: `1px solid ${bookingStatusColor(st)}40` }}>
                {st}: {cnt}
              </span>
            ))}
          </div>
          <div style={{ maxHeight: 260, overflowY: 'auto', borderRadius: 10, border: '1px solid #E2E8F0' }}>
            <table className="data-table">
              <thead><tr><th>#</th><th>Booking No</th><th>Service</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {bk.map((b: any, i: number) => (
                  <tr key={b.id}>
                    <td style={{ fontSize: 11, color: '#94A3B8' }}>{i+1}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 600 }}>{b.booking_number || b.id.slice(0,8)}</td>
                    <td style={{ fontSize: 12 }}>{b.service_name || '—'}</td>
                    <td style={{ fontSize: 11, color: '#64748B' }}>{b.scheduled_date || b.created_at?.slice(0,10)}</td>
                    <td style={{ fontSize: 12, fontWeight: 700, color: '#059669' }}>{b.total_amount ? INR(b.total_amount) : '—'}</td>
                    <td>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 8px', borderRadius: 20,
                        background: bookingStatusColor(b.status) + '18', color: bookingStatusColor(b.status),
                        border: `1px solid ${bookingStatusColor(b.status)}30` }}>
                        {b.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    }

    if (tab === 'attendance') {
      const att = data.attendance || []
      if (!att.length) return <div style={{ padding: 30, textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>No attendance records</div>
      const statusColor = (s: string) => s === 'PRESENT' ? '#059669' : s === 'ABSENT' ? '#EF4444' : s === 'HALF_DAY' ? '#F59E0B' : '#64748B'
      const presentDays = att.filter((a: any) => a.status === 'PRESENT').length
      const halfDays    = att.filter((a: any) => a.status === 'HALF_DAY').length
      const absentDays  = att.filter((a: any) => a.status === 'ABSENT').length
      return (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 16 }}>
            {([['Present', presentDays, '#059669', '#ECFDF5'], ['Half Day', halfDays, '#F59E0B', '#FFFBEB'], ['Absent', absentDays, '#EF4444', '#FEF2F2']] as const).map(([l, v, c, bg]) => (
              <div key={l} style={{ background: bg, borderRadius: 10, padding: '12px 16px', textAlign: 'center', border: `1px solid ${c}25` }}>
                <div style={{ fontWeight: 800, fontSize: 22, color: c }}>{v}</div>
                <div style={{ fontSize: 12, color: '#64748B', marginTop: 2 }}>{l}</div>
              </div>
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(145px,1fr))', gap: 8, maxHeight: 220, overflowY: 'auto' }}>
            {att.map((a: any) => (
              <div key={a.date} style={{ background: statusColor(a.status) + '0D',
                border: `1px solid ${statusColor(a.status)}30`, borderLeft: `3px solid ${statusColor(a.status)}`,
                borderRadius: 8, padding: '8px 10px' }}>
                <div style={{ fontWeight: 700, fontSize: 12, color: '#0F172A' }}>{a.date}</div>
                <div style={{ fontSize: 11, color: statusColor(a.status), fontWeight: 600, marginTop: 2 }}>{a.status}</div>
                <div style={{ fontSize: 11, color: '#64748B' }}>{a.hours_worked}h worked</div>
                {a.check_in  && <div style={{ fontSize: 10, color: '#94A3B8', marginTop: 2 }}>In: {String(a.check_in).slice(11,16)}</div>}
                {a.check_out && <div style={{ fontSize: 10, color: '#94A3B8' }}>Out: {String(a.check_out).slice(11,16)}</div>}
              </div>
            ))}
          </div>
        </div>
      )
    }

    if (tab === 'cash') {
      const cc = data.cash_collections || []
      if (!cc.length) return <div style={{ padding: 30, textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>No cash collection records</div>
      const total = cc.reduce((s: number, c: any) => s + (c.amount || 0), 0)
      return (
        <div>
          <div style={{ background: 'linear-gradient(135deg,#059669,#047857)', borderRadius: 12, padding: '14px 20px',
            marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', color: 'white' }}>
            <div>
              <div style={{ fontSize: 11, opacity: 0.85 }}>Total Cash Collected</div>
              <div style={{ fontSize: 22, fontWeight: 800, marginTop: 2 }}>{INR(total)}</div>
            </div>
            <div style={{ fontSize: 32, opacity: 0.7 }}>💵</div>
          </div>
          <div style={{ maxHeight: 240, overflowY: 'auto', borderRadius: 10, border: '1px solid #E2E8F0' }}>
            <table className="data-table">
              <thead><tr><th>#</th><th>Amount</th><th>Status</th><th>Collected At</th><th>Notes</th></tr></thead>
              <tbody>
                {cc.map((c: any, i: number) => (
                  <tr key={c.id}>
                    <td style={{ fontSize: 11, color: '#94A3B8' }}>{i+1}</td>
                    <td style={{ fontWeight: 700, color: '#059669', fontSize: 13 }}>{INR(c.amount)}</td>
                    <td>
                      <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 20,
                        background: c.status === 'SUBMITTED' ? '#ECFDF5' : '#FFFBEB',
                        color:      c.status === 'SUBMITTED' ? '#059669' : '#92400E' }}>
                        {c.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 11, color: '#64748B' }}>{c.collected_at ? c.collected_at.slice(0,10) : '—'}</td>
                    <td style={{ fontSize: 11, color: '#94A3B8' }}>{c.notes || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )
    }

    if (tab === 'revenue') {
      const txns = data.revenue_transactions || []
      const s    = data.summary || {}
      return (
        <div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 16 }}>
            {[
              { label: 'Cash',      val: INR(s.revenue_cash      || 0), color: '#059669', bg: '#ECFDF5', icon: '💵' },
              { label: 'Online',    val: INR(s.revenue_online    || 0), color: '#1D4ED8', bg: '#EFF6FF', icon: '💳' },
              { label: 'Pay Later', val: INR(s.revenue_pay_later || 0), color: '#D97706', bg: '#FFFBEB', icon: '🕐' },
            ].map(({ label, val, color, bg, icon }) => (
              <div key={label} style={{ background: bg, borderRadius: 10, padding: '12px 14px', textAlign: 'center' }}>
                <div style={{ fontSize: 20 }}>{icon}</div>
                <div style={{ fontSize: 11, color, fontWeight: 600, marginTop: 4 }}>{label}</div>
                <div style={{ fontWeight: 800, fontSize: 16, color, marginTop: 4 }}>{val}</div>
              </div>
            ))}
          </div>
          {txns.length ? (
            <div style={{ maxHeight: 230, overflowY: 'auto', borderRadius: 10, border: '1px solid #E2E8F0' }}>
              <table className="data-table">
                <thead><tr><th>#</th><th>Method</th><th>Amount</th><th>Txn No</th><th>Date</th></tr></thead>
                <tbody>
                  {txns.map((p: any, i: number) => (
                    <tr key={p.id}>
                      <td style={{ fontSize: 11, color: '#94A3B8' }}>{i+1}</td>
                      <td>
                        <span style={{ fontSize: 10, fontWeight: 700, padding: '3px 9px', borderRadius: 20,
                          background: p.method === 'CASH' ? '#ECFDF5' : p.method === 'PAY_LATER' ? '#FFFBEB' : '#EFF6FF',
                          color:      p.method === 'CASH' ? '#059669' : p.method === 'PAY_LATER' ? '#92400E' : '#1D4ED8' }}>
                          {p.method}
                        </span>
                      </td>
                      <td style={{ fontWeight: 700, color: '#059669', fontSize: 13 }}>{INR(p.amount)}</td>
                      <td style={{ fontSize: 11, fontFamily: 'monospace', color: '#64748B' }}>{p.transaction_number || '—'}</td>
                      <td style={{ fontSize: 11, color: '#94A3B8' }}>{p.created_at?.slice(0,10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div style={{ padding: 30, textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>No payment transactions</div>
          )}
        </div>
      )
    }

    return null
  }

  const totalPaid      = list.filter(r => r.settlement_status === 'PAID' || r.settlement_status === 'SENT_TO_BANK').length
  const totalGenerated = list.filter(r => r.settlement_status === 'GENERATED').length
  const totalPending   = list.filter(r => !r.settlement_id).length
  const totalNetSalary = list.reduce((s, r) => s + (r.net_salary || 0), 0)

  return (
    <div className="page-container">
      <style>{`
        @keyframes spin { to { transform: rotate(360deg) } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(8px) } to { opacity: 1; transform: translateY(0) } }
        .ss-row { transition: background 0.15s; }
        .ss-row:hover td { background: #F8FAFC !important; }
        .ss-action-btn { transition: all 0.15s; }
        .ss-action-btn:hover { filter: brightness(0.92); transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0,0,0,0.15); }
      `}</style>
      <Toast toasts={toasts} onRemove={removeToast} />

      {/* ── Page Header ── */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
              <div style={{
                width: 38, height: 38, borderRadius: 10,
                background: 'linear-gradient(135deg,#1B4FD8,#7C3AED)',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18,
                boxShadow: '0 4px 12px rgba(27,79,216,0.3)',
              }}>
                💰
              </div>
              <div>
                <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0F172A', letterSpacing: '-0.3px' }}>
                  Salary Settlement
                </h1>
                <p style={{ fontSize: 13, color: '#64748B', marginTop: 1 }}>
                  Manage monthly salary for salary-group technicians
                </p>
              </div>
            </div>
          </div>
          {/* Month / Year Pickers */}
          <div style={{
            display: 'flex', gap: 8, alignItems: 'center',
            background: 'white', padding: '10px 14px', borderRadius: 12,
            border: '1px solid #E2E8F0', boxShadow: '0 2px 8px rgba(0,0,0,0.05)',
          }}>
            <span style={{ fontSize: 13, color: '#94A3B8', fontWeight: 600 }}>📅</span>
            <select
              className="input"
              style={{ width: 130, border: 'none', padding: '4px 8px', boxShadow: 'none', background: 'transparent', fontWeight: 600, color: '#334155' }}
              value={month}
              onChange={e => setMonth(Number(e.target.value))}
            >
              {MONTHS.map((m, i) => <option key={i} value={i+1}>{m}</option>)}
            </select>
            <select
              className="input"
              style={{ width: 80, border: 'none', padding: '4px 8px', boxShadow: 'none', background: 'transparent', fontWeight: 600, color: '#334155' }}
              value={year}
              onChange={e => setYear(Number(e.target.value))}
            >
              {[2024, 2025, 2026, 2027].map(y => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* ── Premium Summary Cards ── */}
      {!loading && list.length > 0 && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 16, marginBottom: 28, animation: 'fadeIn 0.4s ease' }}>
          <SummaryCard
            icon="👥"
            label="Total Technicians"
            value={list.length}
            sub="Salary group members"
            gradient="linear-gradient(90deg,#1B4FD8,#3B82F6)"
            iconBg="linear-gradient(135deg,#EFF6FF,#DBEAFE)"
            textColor="#1E3A8A"
            accentColor="#1B4FD8"
          />
          <SummaryCard
            icon="⏳"
            label="Pending"
            value={totalPending}
            sub="Not yet generated"
            gradient="linear-gradient(90deg,#F59E0B,#FBBF24)"
            iconBg="linear-gradient(135deg,#FFFBEB,#FEF3C7)"
            textColor="#92400E"
            accentColor="#F59E0B"
          />
          <SummaryCard
            icon="✅"
            label="Generated / Paid"
            value={totalGenerated + totalPaid}
            sub={`${totalPaid} paid · ${totalGenerated} generated`}
            gradient="linear-gradient(90deg,#059669,#10B981)"
            iconBg="linear-gradient(135deg,#ECFDF5,#D1FAE5)"
            textColor="#064E3B"
            accentColor="#059669"
          />
          <SummaryCard
            icon="💸"
            label="Total Payable"
            value={INR(totalNetSalary)}
            sub="Net salary this month"
            gradient="linear-gradient(90deg,#7C3AED,#A78BFA)"
            iconBg="linear-gradient(135deg,#F5F3FF,#EDE9FE)"
            textColor="#4C1D95"
            accentColor="#7C3AED"
          />
        </div>
      )}

      {/* ── Table / Loading / Empty ── */}
      {loading ? (
        <div style={{ padding: 80, textAlign: 'center', background: 'white', borderRadius: 16, border: '1px solid #E2E8F0' }}>
          <div style={{ width: 44, height: 44, border: '3px solid #E2E8F0', borderTopColor: '#1B4FD8',
            borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 16px' }} />
          <div style={{ color: '#64748B', fontSize: 14, fontWeight: 500 }}>Loading salary technicians...</div>
        </div>
      ) : list.length === 0 ? (
        <div style={{ padding: 80, textAlign: 'center', background: 'white', borderRadius: 16, border: '1px solid #E2E8F0' }}>
          <div style={{ fontSize: 52, marginBottom: 16 }}>💼</div>
          <div style={{ fontSize: 18, fontWeight: 700, color: '#334155', marginBottom: 8 }}>No Salary Technicians Found</div>
          <div style={{ fontSize: 14, color: '#94A3B8', maxWidth: 340, margin: '0 auto' }}>
            Create a salary commission group and assign technicians to get started.
          </div>
        </div>
      ) : (
        <div style={{
          background: 'white', borderRadius: 16, border: '1px solid #E2E8F0',
          boxShadow: '0 2px 12px rgba(0,0,0,0.06)', overflow: 'hidden',
          animation: 'fadeIn 0.4s ease',
        }}>
          {/* table header bar */}
          <div style={{
            padding: '14px 20px',
            background: 'linear-gradient(135deg,#F8FAFC,#F1F5F9)',
            borderBottom: '1px solid #E2E8F0',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 15 }}>🧾</span>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#334155' }}>
                Technician Salary List
              </span>
              <span style={{
                fontSize: 11, fontWeight: 700, padding: '2px 10px', borderRadius: 20,
                background: '#EFF6FF', color: '#1B4FD8', border: '1px solid #BFDBFE',
              }}>
                {list.length} technician{list.length !== 1 ? 's' : ''}
              </span>
            </div>
            <div style={{ fontSize: 12, color: '#94A3B8', fontWeight: 500 }}>
              {MONTHS[month-1]} {year}
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table className="data-table" style={{ fontSize: 13 }}>
              <thead>
                <tr>
                  <th style={{ width: 40, paddingLeft: 20 }}>#</th>
                  <th>Technician</th>
                  <th>Group</th>
                  <th>Monthly Salary</th>
                  <th style={{ textAlign: 'center' }}>Bookings</th>
                  <th style={{ textAlign: 'center' }}>Attendance</th>
                  <th style={{ textAlign: 'center' }}>Hours</th>
                  <th>Net Salary</th>
                  <th>Status</th>
                  <th style={{ width: 210, paddingRight: 20 }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {list.map((row, i) => (
                  <tr key={row.technician_id} className="ss-row">
                    <td style={{ color: '#CBD5E1', fontSize: 12, fontWeight: 700, paddingLeft: 20 }}>{i+1}</td>

                    {/* Technician */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <div style={{
                          width: 34, height: 34, borderRadius: 10, flexShrink: 0,
                          background: `linear-gradient(135deg,${['#1B4FD8','#059669','#7C3AED','#D97706','#EF4444'][i % 5]},${['#3B82F6','#10B981','#A78BFA','#FBBF24','#F87171'][i % 5]})`,
                          display: 'flex', alignItems: 'center', justifyContent: 'center',
                          fontSize: 13, fontWeight: 800, color: 'white',
                          boxShadow: '0 2px 8px rgba(0,0,0,0.15)',
                        }}>
                          {(row.technician_name || '?')[0].toUpperCase()}
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: 13, color: '#0F172A' }}>{row.technician_name}</div>
                          <div style={{ fontSize: 11, color: '#94A3B8', marginTop: 1 }}>{row.technician_mobile}</div>
                        </div>
                      </div>
                    </td>

                    {/* Group */}
                    <td>
                      <span style={{
                        fontSize: 11, fontWeight: 600, color: '#475569',
                        background: 'linear-gradient(135deg,#F8FAFC,#F1F5F9)',
                        padding: '4px 10px', borderRadius: 8,
                        border: '1px solid #E2E8F0',
                      }}>
                        {row.group_name}
                      </span>
                    </td>

                    {/* Monthly Salary */}
                    <td>
                      <span style={{ fontWeight: 700, fontSize: 13, color: '#334155' }}>
                        {INR(row.monthly_salary)}
                      </span>
                    </td>

                    {/* Bookings */}
                    <td style={{ textAlign: 'center' }}>
                      <span style={{
                        fontWeight: 800, fontSize: 13, color: '#1B4FD8',
                        background: 'linear-gradient(135deg,#EFF6FF,#DBEAFE)',
                        padding: '3px 12px', borderRadius: 20, display: 'inline-block',
                        border: '1px solid #BFDBFE', minWidth: 32, textAlign: 'center',
                      }}>
                        {row.total_bookings}
                      </span>
                    </td>

                    {/* Attendance */}
                    <td style={{ textAlign: 'center' }}>
                      <span style={{
                        fontSize: 12, fontWeight: 700, color: '#059669',
                        background: '#ECFDF5', padding: '3px 10px', borderRadius: 20,
                        border: '1px solid #A7F3D0', display: 'inline-block',
                      }}>
                        {row.attendance_days}d
                      </span>
                    </td>

                    {/* Hours */}
                    <td style={{ textAlign: 'center' }}>
                      <span style={{ fontSize: 12, fontWeight: 600, color: '#64748B' }}>
                        {row.total_hours_worked}h
                      </span>
                    </td>

                    {/* Net Salary */}
                    <td>
                      {row.net_salary != null ? (
                        <div>
                          <div style={{ fontWeight: 800, fontSize: 14, color: '#059669' }}>
                            {INR(row.net_salary)}
                          </div>
                          <div style={{ fontSize: 10, color: '#94A3B8', marginTop: 1 }}>net pay</div>
                        </div>
                      ) : (
                        <span style={{ color: '#CBD5E1', fontWeight: 600 }}>—</span>
                      )}
                    </td>

                    {/* Status */}
                    <td>{statusBadge(row.settlement_status)}</td>

                    {/* Actions */}
                    <td style={{ paddingRight: 20 }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {!row.settlement_id ? (
                          <button
                            className="ss-action-btn"
                            onClick={() => openGenerate(row)}
                            style={{
                              display: 'inline-flex', alignItems: 'center', gap: 5,
                              padding: '7px 14px',
                              background: 'linear-gradient(135deg,#1B4FD8,#2563EB)',
                              color: 'white', border: 'none', borderRadius: 9,
                              fontSize: 12, fontWeight: 700, cursor: 'pointer',
                              boxShadow: '0 3px 10px rgba(27,79,216,0.35)',
                            }}
                          >
                            ⚡ Generate
                          </button>
                        ) : (
                          <>
                            <button
                              className="ss-action-btn"
                              onClick={() => openView(row)}
                              style={{
                                display: 'inline-flex', alignItems: 'center', gap: 4,
                                padding: '7px 12px',
                                background: 'white', color: '#334155',
                                border: '1px solid #E2E8F0', borderRadius: 9,
                                fontSize: 12, fontWeight: 600, cursor: 'pointer',
                                boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
                              }}
                            >
                              👁 View
                            </button>
                            {row.settlement_status === 'GENERATED' && (
                              <button
                                className="ss-action-btn"
                                onClick={() => openEdit(row)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 4,
                                  padding: '7px 12px',
                                  background: 'linear-gradient(135deg,#FFFBEB,#FEF3C7)',
                                  color: '#D97706', border: '1px solid #FCD34D', borderRadius: 9,
                                  fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                }}
                              >
                                ✏️ Edit
                              </button>
                            )}
                            {row.settlement_status === 'GENERATED' && (
                              <button
                                className="ss-action-btn"
                                onClick={() => openPay(row)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 4,
                                  padding: '7px 12px',
                                  background: 'linear-gradient(135deg,#059669,#047857)',
                                  color: 'white', border: 'none', borderRadius: 9,
                                  fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                  boxShadow: '0 3px 10px rgba(5,150,105,0.35)',
                                }}
                              >
                                💳 Pay
                              </button>
                            )}
                            {row.settlement_status === 'PAID' && (
                              <button
                                className="ss-action-btn"
                                onClick={() => openPay(row)}
                                style={{
                                  display: 'inline-flex', alignItems: 'center', gap: 4,
                                  padding: '7px 12px',
                                  background: 'linear-gradient(135deg,#7C3AED,#6D28D9)',
                                  color: 'white', border: 'none', borderRadius: 9,
                                  fontSize: 12, fontWeight: 700, cursor: 'pointer',
                                  boxShadow: '0 3px 10px rgba(124,58,237,0.35)',
                                }}
                              >
                                🏦 Bank
                              </button>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Table footer */}
          <div style={{
            padding: '12px 20px',
            background: '#F8FAFC',
            borderTop: '1px solid #F1F5F9',
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          }}>
            <span style={{ fontSize: 12, color: '#94A3B8' }}>
              Showing {list.length} technician{list.length !== 1 ? 's' : ''} for {MONTHS[month-1]} {year}
            </span>
            {totalNetSalary > 0 && (
              <span style={{ fontSize: 13, fontWeight: 700, color: '#059669' }}>
                Total Payable: {INR(totalNetSalary)}
              </span>
            )}
          </div>
        </div>
      )}

      {/* ── Generate / Edit Modal ── */}
      {genModal && (
        <Modal
          title={`${genForm._settlement_id ? 'Edit' : 'Generate'} Salary — ${genModal.technician_name}`}
          onClose={() => setGenModal(null)}
          size="xl"
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 8, marginBottom: 20 }}>
            {[
              { icon: '📅', label: 'Period',     val: `${MONTHS[month-1]} ${year}` },
              { icon: '👥', label: 'Group',      val: genModal.group_name || '—' },
              { icon: '📋', label: 'Bookings',   val: genModal.total_bookings || 0 },
              { icon: '🗓', label: 'Attendance', val: `${genModal.attendance_days || 0} days` },
            ].map(({ icon, label, val }) => (
              <div key={label} style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 10,
                padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
                <span style={{ fontSize: 18 }}>{icon}</span>
                <div>
                  <div style={{ fontSize: 10, color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#0F172A', marginTop: 1 }}>{val}</div>
                </div>
              </div>
            ))}
          </div>

          {prevLoading && (
            <div style={{ padding: '16px 0', textAlign: 'center', fontSize: 12, color: '#94A3B8' }}>
              <div style={{ width: 24, height: 24, border: '2px solid #E2E8F0', borderTopColor: '#1B4FD8',
                borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 8px' }} />
              Loading technician data...
            </div>
          )}
          {preview && !prevLoading && <SummaryBar s={preview.summary} />}

          <TabBar
            tabs={[
              { key: 'bookings',   label: 'Bookings',    icon: '📋' },
              { key: 'attendance', label: 'Attendance',  icon: '📅' },
              { key: 'cash',       label: 'Cash',        icon: '💵' },
              { key: 'revenue',    label: 'Revenue',     icon: '💰' },
              { key: 'salary',     label: 'Salary Form', icon: '🧾' },
            ]}
            active={genTab}
            onSelect={setGenTab}
          />

          {genTab !== 'salary' ? (
            prevLoading
              ? <div style={{ padding: 40, textAlign: 'center', color: '#94A3B8', fontSize: 13 }}>Loading data...</div>
              : renderPreviewTab(genTab, preview)
          ) : (
            <div>
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#059669', textTransform: 'uppercase',
                  letterSpacing: '0.06em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 24, height: 24, background: '#ECFDF5', borderRadius: 6,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>+</span>
                  Allowances & Earnings
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10 }}>
                  {[
                    { key: 'monthly_salary',   label: 'Basic Salary', required: true },
                    { key: 'petrol_amount',    label: 'Petrol Allowance' },
                    { key: 'mobile_recharge',  label: 'Mobile Recharge' },
                    { key: 'bonus_amount',     label: 'Bonus' },
                    { key: 'hra_amount',       label: 'HRA' },
                    { key: 'other_allowances', label: 'Other Allowances' },
                  ].map(({ key, label, required }) => (
                    <div key={key}>
                      <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>
                        {label} {required && <span style={{ color: '#EF4444' }}>*</span>}
                      </label>
                      <div style={{ position: 'relative' }}>
                        <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                          color: '#94A3B8', fontSize: 13, fontWeight: 600, pointerEvents: 'none' }}>₹</span>
                        <input className="input" type="number" min="0" style={{ paddingLeft: 24 }}
                          value={genForm[key] ?? ''}
                          onChange={e => setGenForm((f: any) => ({ ...f, [key]: Number(e.target.value) }))} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ height: 1, background: '#E2E8F0', margin: '4px 0 16px' }} />

              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#EF4444', textTransform: 'uppercase',
                  letterSpacing: '0.06em', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ width: 24, height: 24, background: '#FEF2F2', borderRadius: 6,
                    display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 14 }}>−</span>
                  Deductions
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>Amount (₹)</label>
                    <div style={{ position: 'relative' }}>
                      <span style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)',
                        color: '#94A3B8', fontSize: 13, fontWeight: 600, pointerEvents: 'none' }}>₹</span>
                      <input className="input" type="number" min="0" style={{ paddingLeft: 24 }}
                        value={genForm.deductions ?? ''}
                        onChange={e => setGenForm((f: any) => ({ ...f, deductions: Number(e.target.value) }))} />
                    </div>
                  </div>
                  <div>
                    <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>Deduction Reason</label>
                    <input className="input" placeholder="e.g. Late arrivals, advance recovery..."
                      value={genForm.deduction_notes || ''}
                      onChange={e => setGenForm((f: any) => ({ ...f, deduction_notes: e.target.value }))} />
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={{ fontSize: 11, fontWeight: 600, color: '#475569', display: 'block', marginBottom: 5 }}>Admin Notes (optional)</label>
                <input className="input" placeholder="Internal notes about this settlement..."
                  value={genForm.admin_notes || ''}
                  onChange={e => setGenForm((f: any) => ({ ...f, admin_notes: e.target.value }))} />
              </div>

              <div style={{ background: 'linear-gradient(135deg,#1B4FD8,#1D40AF)', borderRadius: 14, padding: '18px 20px', color: 'white' }}>
                <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.7, marginBottom: 14 }}>
                  Salary Summary
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 16 }}>
                  {[
                    ['Basic', genForm.monthly_salary || 0],
                    ['Allowances', (Number(genForm.petrol_amount)||0)+(Number(genForm.mobile_recharge)||0)+(Number(genForm.bonus_amount)||0)+(Number(genForm.hra_amount)||0)+(Number(genForm.other_allowances)||0)],
                    ['Deductions', genForm.deductions || 0],
                  ].map(([l, v]) => (
                    <div key={l as string} style={{ background: 'rgba(255,255,255,0.12)', borderRadius: 10, padding: '10px 12px', textAlign: 'center' }}>
                      <div style={{ fontSize: 11, opacity: 0.75, marginBottom: 4 }}>{l}</div>
                      <div style={{ fontWeight: 800, fontSize: 15 }}>{INR(v as number)}</div>
                    </div>
                  ))}
                </div>
                <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', paddingTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div style={{ fontSize: 11, opacity: 0.7, marginBottom: 2 }}>Gross: {INR(gross(genForm))}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>* Market reimbursement auto-calculated</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontSize: 11, opacity: 0.7 }}>Net Payable</div>
                    <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: '-0.5px' }}>{INR(net(genForm))}</div>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 20 }}>
                <button onClick={() => setGenModal(null)}
                  style={{ padding: '10px 22px', background: 'white', color: '#475569', border: '1px solid #E2E8F0',
                    borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
                  Cancel
                </button>
                <button onClick={saveGenerate} disabled={genLoading}
                  style={{ padding: '10px 24px',
                    background: genLoading ? '#93C5FD' : 'linear-gradient(135deg,#1B4FD8,#2563EB)',
                    color: 'white', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700,
                    cursor: genLoading ? 'not-allowed' : 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: 8,
                    boxShadow: genLoading ? 'none' : '0 4px 14px rgba(27,79,216,0.4)',
                  }}>
                  {genLoading ? (
                    <>
                      <div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)',
                        borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />
                      Saving...
                    </>
                  ) : (
                    <>✅ {genForm._settlement_id ? 'Update Settlement' : 'Generate Settlement'}</>
                  )}
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* ── View Details Modal ── */}
      {viewLoading && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(15,23,42,0.5)', zIndex: 50,
          display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div style={{ background: 'white', borderRadius: 16, padding: '32px 40px', textAlign: 'center', boxShadow: '0 20px 60px rgba(0,0,0,0.2)' }}>
            <div style={{ width: 40, height: 40, border: '3px solid #E2E8F0', borderTopColor: '#1B4FD8',
              borderRadius: '50%', animation: 'spin 0.8s linear infinite', margin: '0 auto 14px' }} />
            <div style={{ fontSize: 14, color: '#64748B' }}>Loading settlement details...</div>
          </div>
        </div>
      )}
      {viewData && !viewLoading && (
        <Modal
          title={`Salary Report — ${viewData.technician_name}`}
          onClose={() => setViewData(null)}
          size="xl"
        >
          <div style={{ display: 'flex', gap: 8, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', background: '#F1F5F9',
              padding: '4px 12px', borderRadius: 20 }}>
              📅 {MONTHS[(viewData.month||1)-1]} {viewData.year}
            </span>
            <span style={{ fontSize: 12, fontWeight: 600, color: '#475569', background: '#F1F5F9',
              padding: '4px 12px', borderRadius: 20 }}>
              👥 {viewData.commission_group_name || '—'}
            </span>
            {statusBadge(viewData.status)}
          </div>

          <SummaryBar s={{
            total_bookings:     viewData.total_bookings || 0,
            attendance_days:    viewData.attendance_days || 0,
            total_hours_worked: viewData.total_hours_worked || 0,
            cash_in_hand_total: viewData.cash_collections?.reduce((s: number, c: any) => s + (c.amount || 0), 0) || 0,
            revenue_total:      viewData.revenue_summary?.total_revenue || 0,
          }} />

          <div style={{ background: 'linear-gradient(135deg,#1B4FD8,#1D40AF)', borderRadius: 14, padding: '18px 20px', color: 'white', marginBottom: 20 }}>
            <div style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.08em', opacity: 0.7, marginBottom: 14 }}>
              Salary Breakdown
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 32px' }}>
              {[
                ['Basic Salary',     viewData.monthly_salary],
                ['Petrol',           viewData.petrol_amount],
                ['Mobile Recharge',  viewData.mobile_recharge],
                ['Bonus',            viewData.bonus_amount],
                ['HRA',              viewData.hra_amount],
                ['Other Allowances', viewData.other_allowances],
              ].filter(([, v]) => (v as number) > 0).map(([label, val]) => (
                <div key={label as string} style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ opacity: 0.75, fontSize: 13 }}>{label}</span>
                  <span style={{ fontWeight: 700 }}>{INR(val as number)}</span>
                </div>
              ))}
            </div>
            <div style={{ borderTop: '1px solid rgba(255,255,255,0.2)', marginTop: 12, paddingTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, opacity: 0.8, fontSize: 13 }}>
                <span>Gross Salary</span><span style={{ fontWeight: 700 }}>{INR(viewData.gross_salary)}</span>
              </div>
              {viewData.deductions > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13 }}>
                  <span style={{ opacity: 0.7 }}>Deductions {viewData.deduction_notes ? `(${viewData.deduction_notes})` : ''}</span>
                  <span style={{ color: '#FCA5A5', fontWeight: 700 }}>−{INR(viewData.deductions)}</span>
                </div>
              )}
              {viewData.market_reimbursement > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 13 }}>
                  <span style={{ opacity: 0.7 }}>Market Reimbursement</span>
                  <span style={{ color: '#86EFAC', fontWeight: 700 }}>+{INR(viewData.market_reimbursement)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid rgba(255,255,255,0.2)',
                paddingTop: 10, marginTop: 8, alignItems: 'center' }}>
                <span style={{ fontWeight: 700, fontSize: 14 }}>Net Payable</span>
                <span style={{ fontWeight: 900, fontSize: 26 }}>{INR(viewData.net_salary)}</span>
              </div>
            </div>
          </div>

          <TabBar
            tabs={[
              { key: 'bookings',   label: 'Bookings',   icon: '📋' },
              { key: 'attendance', label: 'Attendance', icon: '📅' },
              { key: 'cash',       label: 'Cash',       icon: '💵' },
              { key: 'revenue',    label: 'Revenue',    icon: '💰' },
            ]}
            active={viewTab}
            onSelect={setViewTab}
          />
          {renderPreviewTab(viewTab, {
            bookings:            viewData.bookings            || [],
            attendance:          viewData.attendance          || [],
            cash_collections:    viewData.cash_collections    || [],
            revenue_transactions: viewData.revenue_transactions || [],
            summary: {
              revenue_cash:       viewData.revenue_summary?.cash_total      || 0,
              revenue_online:     viewData.revenue_summary?.online_total    || 0,
              revenue_pay_later:  viewData.revenue_summary?.pay_later_total || 0,
              revenue_total:      viewData.revenue_summary?.total_revenue   || 0,
              cash_in_hand_total: viewData.cash_collections?.reduce((s: number, c: any) => s + (c.amount || 0), 0) || 0,
            },
          })}

          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 20 }}>
            <button onClick={() => setViewData(null)}
              style={{ padding: '10px 24px', background: '#F1F5F9', color: '#334155',
                border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              Close
            </button>
          </div>
        </Modal>
      )}

      {/* ── Pay Salary Modal ── */}
      {payModal && (
        <Modal
          title={payModal.settlement_status === 'PAID' ? '🏦 Send to Bank / UPI' : '💳 Pay Salary'}
          onClose={() => setPayModal(null)}
          size="sm"
        >
          <div style={{ background: 'linear-gradient(135deg,#059669,#047857)', borderRadius: 14,
            padding: '16px 20px', marginBottom: 20, color: 'white' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <div>
                <div style={{ fontSize: 11, opacity: 0.75, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>Technician</div>
                <div style={{ fontSize: 17, fontWeight: 800, marginTop: 4 }}>{payModal.technician_name}</div>
                <div style={{ fontSize: 12, opacity: 0.8, marginTop: 2 }}>{payModal.technician_mobile}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 11, opacity: 0.75 }}>Net Salary</div>
                <div style={{ fontSize: 24, fontWeight: 900, marginTop: 4 }}>{INR(payModal.net_salary)}</div>
              </div>
            </div>
          </div>

          {walletInfo && (
            <div style={{ background: '#F8FAFC', border: '1px solid #E2E8F0', borderRadius: 12,
              padding: '14px 16px', marginBottom: 16 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#334155', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 6 }}>
                👛 Current Wallet
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <span style={{ fontSize: 12, color: '#64748B' }}>Balance</span>
                <span style={{ fontSize: 16, fontWeight: 800, color: '#0F172A' }}>{INR(walletInfo.wallet?.balance)}</span>
              </div>
              {walletInfo.upi_id && (
                <div style={{ fontSize: 12, color: '#64748B', padding: '6px 10px', background: '#EFF6FF', borderRadius: 8, marginTop: 4 }}>
                  💳 UPI: <strong style={{ color: '#1D4ED8' }}>{walletInfo.upi_id}</strong>
                </div>
              )}
              {walletInfo.bank_account && (
                <div style={{ fontSize: 12, color: '#64748B', padding: '6px 10px', background: '#F5F3FF', borderRadius: 8, marginTop: 6 }}>
                  🏦 A/C: <strong>{walletInfo.bank_account}</strong> · IFSC: <strong>{walletInfo.bank_ifsc}</strong>
                </div>
              )}
            </div>
          )}

          {payModal.settlement_status === 'GENERATED' ? (
            <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: 12,
              padding: '14px 16px', marginBottom: 20 }}>
              <div style={{ fontSize: 13, color: '#92400E', fontWeight: 600, marginBottom: 4 }}>⚠️ Wallet Credit</div>
              <div style={{ fontSize: 12, color: '#92400E' }}>
                This will credit <strong>{INR(payModal.net_salary)}</strong> to the technician's in-app wallet as a SALARY transaction.
              </div>
            </div>
          ) : (
            <>
              <div style={{ background: '#F5F3FF', border: '1px solid #C4B5FD', borderRadius: 12,
                padding: '14px 16px', marginBottom: 16 }}>
                <div style={{ fontSize: 13, color: '#5B21B6', fontWeight: 600, marginBottom: 4 }}>🏦 Bank / UPI Transfer</div>
                <div style={{ fontSize: 12, color: '#5B21B6' }}>
                  Wallet balance of <strong>{INR(walletInfo?.wallet?.balance)}</strong> will be transferred to the technician's bank or UPI.
                </div>
              </div>
              <div style={{ marginBottom: 14 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 6 }}>Payout Method *</label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  {['UPI', 'BANK'].map(m => (
                    <button key={m} onClick={() => setPayForm(f => ({ ...f, payout_method: m }))}
                      style={{ padding: '10px 0', border: `2px solid ${payForm.payout_method === m ? '#1B4FD8' : '#E2E8F0'}`,
                        borderRadius: 10, background: payForm.payout_method === m ? '#EFF6FF' : 'white',
                        color: payForm.payout_method === m ? '#1B4FD8' : '#64748B',
                        fontWeight: 700, fontSize: 13, cursor: 'pointer', transition: 'all 0.15s' }}>
                      {m === 'UPI' ? '💳 UPI' : '🏦 Bank'}
                    </button>
                  ))}
                </div>
              </div>
              <div style={{ marginBottom: 20 }}>
                <label style={{ fontSize: 11, fontWeight: 700, color: '#475569', display: 'block', marginBottom: 6 }}>
                  {payForm.payout_method === 'UPI' ? 'UPI ID / Transaction Reference' : 'Bank A/C / UTR Reference'}
                </label>
                <input className="input" placeholder={payForm.payout_method === 'UPI' ? 'e.g. name@upi or UTR number' : 'UTR / transaction ref number'}
                  value={payForm.payment_reference}
                  onChange={e => setPayForm(f => ({ ...f, payment_reference: e.target.value }))} />
              </div>
            </>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
            <button onClick={() => setPayModal(null)}
              style={{ padding: '12px 0', background: 'white', color: '#475569', border: '1px solid #E2E8F0',
                borderRadius: 10, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}>
              Cancel
            </button>
            {payModal.settlement_status === 'GENERATED' ? (
              <button onClick={paySalary} disabled={payLoading}
                style={{ padding: '12px 0',
                  background: payLoading ? '#6EE7B7' : 'linear-gradient(135deg,#059669,#047857)',
                  color: 'white', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700,
                  cursor: payLoading ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  boxShadow: payLoading ? 'none' : '0 4px 14px rgba(5,150,105,0.4)',
                }}>
                {payLoading ? (
                  <><div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)',
                    borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />Processing...</>
                ) : (
                  <>💳 Credit {INR(payModal.net_salary)} to Wallet</>
                )}
              </button>
            ) : (
              <button onClick={sendToBank} disabled={payLoading}
                style={{ padding: '12px 0',
                  background: payLoading ? '#A78BFA' : 'linear-gradient(135deg,#7C3AED,#6D28D9)',
                  color: 'white', border: 'none', borderRadius: 10, fontSize: 14, fontWeight: 700,
                  cursor: payLoading ? 'not-allowed' : 'pointer',
                  display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
                  boxShadow: payLoading ? 'none' : '0 4px 14px rgba(124,58,237,0.4)',
                }}>
                {payLoading ? (
                  <><div style={{ width: 16, height: 16, border: '2px solid rgba(255,255,255,0.4)',
                    borderTopColor: 'white', borderRadius: '50%', animation: 'spin 0.7s linear infinite' }} />Processing...</>
                ) : (
                  <>🏦 Send to {payForm.payout_method === 'UPI' ? 'UPI' : 'Bank'}</>
                )}
              </button>
            )}
          </div>
        </Modal>
      )}
    </div>
  )
}
