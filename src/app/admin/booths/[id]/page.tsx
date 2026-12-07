'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { ArrowLeft } from 'lucide-react'
import { dropOtherBoothSessions, endBoothSession, hasBoothSession, sendBoothCommand, type OwnerKeyRef } from '@/lib/boothSession'
import type { BoothAction } from '@/lib/boothGuardShared'

interface Device {
  id: string
  hostname: string | null
  label: string | null
  app_version: string | null
  status: 'pending' | 'approved' | 'locked' | 'revoked'
  lock_reason: string | null
  last_seen: string | null
  last_ip: string | null
  last_status: Record<string, unknown> | null
  created_at: string
}
interface Day { day: string; sessions: number; paper_first: number | null; paper_last: number | null; paper_used: number }

const STATUS_LABEL: Record<Device['status'], string> = { pending: 'Menunggu approval', approved: 'Aktif', locked: 'Terkunci', revoked: 'Dicabut' }
const STATUS_STYLE: Record<Device['status'], string> = {
  pending: 'bg-amber-100 text-amber-800',
  approved: 'bg-emerald-100 text-emerald-800',
  locked: 'bg-red-100 text-red-800',
  revoked: 'bg-[#1A1A1A]/10 text-[#1A1A1A]/60',
}
const RANGE = 30

function ago(iso: string | null): string {
  if (!iso) return 'belum pernah'
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000)
  if (s < 60) return `${s} dtk lalu`
  if (s < 3600) return `${Math.round(s / 60)} mnt lalu`
  if (s < 86400) return `${Math.round(s / 3600)} jam lalu`
  return `${Math.round(s / 86400)} hari lalu`
}

/** The last RANGE days ending today (Asia/Jakarta), empty days filled with zero. */
function lastDays(rows: Day[]): Day[] {
  const byDay = new Map(rows.map(r => [r.day, r]))
  const today = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jakarta' }) + 'T00:00:00Z')
  const out: Day[] = []
  for (let i = RANGE - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400_000).toISOString().slice(0, 10)
    out.push(byDay.get(d) || { day: d, sessions: 0, paper_first: null, paper_last: null, paper_used: 0 })
  }
  return out
}

function Bars({ days, value, color, unit }: { days: Day[]; value: (d: Day) => number; color: string; unit: string }) {
  const max = Math.max(1, ...days.map(value))
  return (
    <div>
      <div className="flex items-end gap-[3px] h-32">
        {days.map(d => (
          <div key={d.day} className="flex-1 h-full flex items-end" title={`${d.day}: ${value(d)} ${unit}`}>
            <div className={`w-full rounded-t ${color}`} style={{ height: `${(value(d) / max) * 100}%`, minHeight: value(d) ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="flex justify-between text-[10px] text-[#1A1A1A]/50 mt-1 font-mono">
        <span>{days[0]?.day.slice(5)}</span><span>maks {max} {unit}</span><span>{days[days.length - 1]?.day.slice(5)}</span>
      </div>
    </div>
  )
}

function Stat({ label, value, sub, alert }: { label: string; value: string; sub?: string; alert?: boolean }) {
  return (
    <div className="bg-white p-4 rounded-2xl border border-[#1A1A1A]/10">
      <p className="text-[12px] text-[#1A1A1A]/60">{label}</p>
      <p className={`text-2xl font-extrabold mt-1 ${alert ? 'text-red-600' : 'text-[#1A1A1A]'}`}>{value}</p>
      {sub && <p className="text-[11px] text-[#1A1A1A]/50 mt-0.5">{sub}</p>}
    </div>
  )
}

/** /admin/booths/:id — live state and daily history of one booth (data from the Booth Guard heartbeat). */
export default function BoothDetailPage() {
  const { id } = useParams<{ id: string }>()
  const [device, setDevice] = useState<Device | null>(null)
  const [daily, setDaily] = useState<Day[]>([])
  const [error, setError] = useState('')
  const [signedOut, setSignedOut] = useState(false)
  const [now, setNow] = useState(0)
  const [owner, setOwner] = useState<{ rpId: string; keys: OwnerKeyRef[] } | null>(null)
  const [sessionUntil, setSessionUntil] = useState<number | null>(null)
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/booths/${id}`, { cache: 'no-store' })
    if (res.status === 401) { setSignedOut(true); return }
    const json = await res.json().catch(() => null)
    if (!json?.success) { setError(json?.error || 'Gagal memuat booth'); return }
    setError(''); setDevice(json.device); setDaily(json.daily); setNow(Date.now()); setOwner({ rpId: json.rpId, keys: json.ownerKeys })
  }, [id])

  useEffect(() => {
    const first = setTimeout(load, 0)
    const t = setInterval(load, 15_000)
    return () => { clearTimeout(first); clearInterval(t) }
  }, [load])

  const days = useMemo(() => lastDays(daily), [daily])

  // One booth session at a time: opening this booth forgets the others
  useEffect(() => {
    dropOtherBoothSessions(id).then(() => hasBoothSession(id)).then(setSessionUntil)
  }, [id])

  /** Everyday commands go through the booth session (passkey only the first time), the rest by passkey. */
  const run = async (action: BoothAction, params: Record<string, unknown> = {}, done = 'Terkirim. Booth menerapkannya di heartbeat berikutnya (≤30 dtk).') => {
    if (!owner) return
    setBusy(action); setMsg('')
    try {
      await sendBoothCommand({ deviceId: id, action, params, rpId: owner.rpId, ownerKeys: owner.keys })
      setMsg(done)
    } catch (e) {
      setMsg(`Gagal: ${(e as Error).message}`)
    } finally {
      setSessionUntil(await hasBoothSession(id))
      setBusy('')
    }
  }
  const logoutBooth = async () => {
    if (!owner) return
    setBusy('end_session')
    await endBoothSession(id, owner.rpId, owner.keys)
    setSessionUntil(null); setBusy(''); setMsg('Logout booth terkirim.')
  }

  if (signedOut) {
    return (
      <main className="min-h-svh bg-[#f8f9fa] px-5 py-16 max-w-xl mx-auto space-y-4">
        <p>Masuk dengan akun admin untuk melihat booth.</p>
        <Link href={`/login?redirect=/admin/booths/${id}`} className="inline-flex h-11 px-5 items-center rounded-full bg-primary text-white font-bold">Masuk</Link>
      </main>
    )
  }

  const st = device?.last_status || {}
  const online = !!device?.last_seen && now - new Date(device.last_seen).getTime() < 90_000
  const paper = st.paper as { remaining?: number; at?: number } | null | undefined
  const camera = (st.cameraSettings || null) as Record<string, string> | null
  const total = days.reduce((a, d) => ({ sessions: a.sessions + d.sessions, paper: a.paper + d.paper_used }), { sessions: 0, paper: 0 })

  return (
    <main className="min-h-svh bg-[#f8f9fa] text-[#1A1A1A]">
      <div className="max-w-5xl mx-auto px-5 py-8 space-y-6">
        <Link href="/admin?tab=booths" className="inline-flex items-center gap-2 text-sm font-bold text-[#1A1A1A]/70 hover:text-[#1A1A1A]">
          <ArrowLeft className="w-4 h-4" /> Semua booth
        </Link>

        {error && <p className="text-sm text-red-600">{error}</p>}
        {!device && !error && <p className="text-sm text-[#1A1A1A]/60">Memuat…</p>}

        {device && (
          <>
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`w-3 h-3 rounded-full ${online ? 'bg-emerald-500' : 'bg-[#1A1A1A]/20'}`} />
              <h1 className="text-2xl font-extrabold">{device.label || device.hostname || 'Tanpa nama'}</h1>
              <span className={`px-2 py-0.5 rounded-full text-[12px] font-bold ${STATUS_STYLE[device.status]}`}>{STATUS_LABEL[device.status]}</span>
              <span className="text-[12px] text-[#1A1A1A]/50 font-mono">
                {device.id.slice(0, 8).toUpperCase()} · v{device.app_version || '?'} · {device.last_ip || '-'} · terakhir {ago(device.last_seen)}
              </span>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Stat
                label="Sisa kertas"
                value={typeof paper?.remaining === 'number' ? `${paper.remaining} lembar` : '-'}
                sub={typeof paper?.remaining === 'number' ? `±${paper.remaining * 2} strip · dibaca ${ago(paper.at ? new Date(paper.at).toISOString() : null)}` : 'tidak terbaca'}
                alert={typeof paper?.remaining === 'number' && paper.remaining < 50}
              />
              <Stat label="Sesi hari ini" value={String(st.sessionsToday ?? 0)} sub={`${total.sessions} sesi dalam ${RANGE} hari`} />
              <Stat label="Kamera" value={st.cameraReady ? 'Siap' : 'Tidak siap'} sub={String(st.cameraMode ?? '-')} alert={!st.cameraReady} />
              <Stat label="Printer" value={st.printerReady ? 'Siap' : 'Tidak siap'} sub={String(st.printerName ?? '-')} alert={!st.printerReady} />
              <Stat label="Nyala sejak" value={`${String(st.uptimeMin ?? 0)} mnt`} sub={`layar ${String(st.guardState ?? '?')}`} />
              <Stat label="Kertas terpakai" value={`${total.paper} lembar`} sub={`dalam ${RANGE} hari`} />
              {camera && (
                <Stat
                  label="Setting kamera"
                  value={`ISO ${camera.iso || '-'}`}
                  sub={[camera.aperture && `f/${camera.aperture}`, camera.shutterSpeed, camera.whiteBalance].filter(Boolean).join(' · ') || undefined}
                />
              )}
            </div>

            <div className="bg-white p-5 rounded-2xl border border-[#1A1A1A]/10 space-y-3">
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <h2 className="font-bold">Kontrol booth</h2>
                <span className="text-[12px] text-[#1A1A1A]/60">
                  {sessionUntil
                    ? `Login booth aktif sampai ${new Date(sessionUntil).toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`
                    : 'Belum login: perintah pertama meminta passkey sekali'}
                </span>
              </div>
              <div className="flex gap-2 flex-wrap">
                <button disabled={!!busy || device.status !== 'approved'} onClick={() => run('restart')} className="h-10 px-4 rounded-xl text-sm font-bold bg-[#1A1A1A] text-white disabled:opacity-40">
                  {busy === 'restart' ? 'Mengirim…' : 'Restart app'}
                </button>
                {sessionUntil && (
                  <button disabled={!!busy} onClick={logoutBooth} className="h-10 px-4 rounded-xl text-sm font-bold border border-[#1A1A1A]/20 disabled:opacity-40">
                    Logout booth
                  </button>
                )}
              </div>
              {msg && <p className={`text-[12px] ${msg.startsWith('Gagal') ? 'text-red-600' : 'text-[#1A1A1A]/70'}`}>{msg}</p>}
            </div>

            <div className="grid md:grid-cols-2 gap-4">
              <div className="bg-white p-5 rounded-2xl border border-[#1A1A1A]/10">
                <h2 className="font-bold mb-3">Sesi per hari</h2>
                <Bars days={days} value={d => d.sessions} color="bg-primary" unit="sesi" />
              </div>
              <div className="bg-white p-5 rounded-2xl border border-[#1A1A1A]/10">
                <h2 className="font-bold mb-3">Kertas terpakai per hari</h2>
                <Bars days={days} value={d => d.paper_used} color="bg-[#ff4500]" unit="lembar" />
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#1A1A1A]/10 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[12px] text-[#1A1A1A]/60 border-b border-[#1A1A1A]/10">
                    <th className="px-4 py-2">Tanggal</th><th className="px-4 py-2">Sesi</th><th className="px-4 py-2">Kertas terpakai</th><th className="px-4 py-2">Sisa akhir hari</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days].reverse().filter(d => d.sessions || d.paper_last !== null).map(d => (
                    <tr key={d.day} className="border-b border-[#1A1A1A]/5 last:border-0">
                      <td className="px-4 py-2 font-mono">{d.day}</td>
                      <td className="px-4 py-2">{d.sessions}</td>
                      <td className="px-4 py-2">{d.paper_used}</td>
                      <td className="px-4 py-2">{d.paper_last ?? '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {days.every(d => !d.sessions && d.paper_last === null) && (
                <p className="px-4 py-6 text-sm text-[#1A1A1A]/50">Belum ada riwayat. Data mulai tercatat dari heartbeat booth setelah update ini.</p>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}
