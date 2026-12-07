'use client'

// Owner "login once per booth". The first everyday command to a booth asks for the passkey once, to grant a
// fresh P-256 key made in this browser (non-extractable, kept in IndexedDB). Later everyday commands to the
// same booth are signed with that key, no passkey prompt. Opening another booth or logging out drops the key;
// it also expires after SESSION_TTL_MS. Dangerous actions (approve/lock/unlock/revoke/update) always use the passkey.
import { startAuthentication } from '@simplewebauthn/browser'
import { canonicalJSON, COMMAND_TTL_MS, SESSION_ACTIONS, SESSION_SIG_PREFIX, type BoothAction, type BoothCommand } from '@/lib/boothGuardShared'

const SESSION_TTL_MS = 12 * 60 * 60 * 1000 - 60_000 // just under SESSION_MAX_MS
const DB = 'sebooth-booth-session'
const STORE = 'keys'

interface StoredSession { deviceId: string; privateKey: CryptoKey; publicKey: string; expiresAt: number }
export interface OwnerKeyRef { credential_id: string }

const b64 = (buf: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(buf)))
const b64url = (buf: ArrayBuffer) => b64(buf).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1)
    req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'deviceId' })
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const d = await db()
  return new Promise((resolve, reject) => {
    const req = fn(d.transaction(STORE, mode).objectStore(STORE))
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(req.error)
  })
}

async function getSession(deviceId: string): Promise<StoredSession | null> {
  const s = await tx<StoredSession | undefined>('readonly', st => st.get(deviceId)).catch(() => undefined)
  return s && s.expiresAt > Date.now() + 60_000 ? s : null
}

/** Keep only this booth's session (call when a booth page opens). */
export async function dropOtherBoothSessions(deviceId: string): Promise<void> {
  const keys = await tx<IDBValidKey[]>('readonly', st => st.getAllKeys()).catch(() => [])
  for (const k of keys) if (k !== deviceId) await tx('readwrite', st => st.delete(k)).catch(() => {})
}

/** Forget every booth session in this browser (call on logout). */
export async function dropAllBoothSessions(): Promise<void> {
  await tx('readwrite', st => st.clear()).catch(() => {})
}

export async function hasBoothSession(deviceId: string): Promise<number | null> {
  return (await getSession(deviceId))?.expiresAt ?? null
}

function newCommand(deviceId: string, action: BoothAction, params: Record<string, unknown>): BoothCommand {
  const now = Date.now()
  return { v: 1, id: crypto.randomUUID(), deviceId, action, params, issuedAt: now, expiresAt: now + COMMAND_TTL_MS }
}

async function post(command: BoothCommand, assertion: unknown) {
  const res = await fetch('/api/admin/booths/command', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ command, assertion }) })
  const json = await res.json().catch(() => ({ success: false, error: `HTTP ${res.status}` }))
  if (!json.success) throw new Error(json.error || 'Gagal')
}

async function passkeyAssertion(command: BoothCommand, rpId: string, ownerKeys: OwnerKeyRef[]) {
  const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonicalJSON(command))))
  const res = await startAuthentication({
    optionsJSON: {
      challenge,
      rpId,
      allowCredentials: ownerKeys.map(k => ({ id: k.credential_id, type: 'public-key' as const })),
      userVerification: 'required',
      timeout: 60_000,
    },
  })
  return {
    type: 'passkey',
    credentialId: res.id,
    authenticatorData: res.response.authenticatorData,
    clientDataJSON: res.response.clientDataJSON,
    signature: res.response.signature,
  }
}

async function startSession(deviceId: string, rpId: string, ownerKeys: OwnerKeyRef[]): Promise<StoredSession> {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign', 'verify'])
  const publicKey = b64(await crypto.subtle.exportKey('spki', pair.publicKey))
  const grant = newCommand(deviceId, 'grant_session', { publicKey, expiresAt: Date.now() + SESSION_TTL_MS })
  await post(grant, await passkeyAssertion(grant, rpId, ownerKeys))
  const session = { deviceId, privateKey: pair.privateKey, publicKey, expiresAt: grant.params.expiresAt as number }
  await dropOtherBoothSessions(deviceId)
  await tx('readwrite', st => st.put(session))
  return session
}

/** Send an owner command: everyday actions through the booth session (one passkey prompt per booth), the rest by passkey. */
export async function sendBoothCommand(opts: {
  deviceId: string
  action: BoothAction
  params?: Record<string, unknown>
  rpId: string
  ownerKeys: OwnerKeyRef[]
}): Promise<void> {
  const { deviceId, action, rpId, ownerKeys } = opts
  if (!ownerKeys.length) throw new Error('Daftarkan passkey owner dulu.')
  const command = newCommand(deviceId, action, opts.params || {})
  if (!SESSION_ACTIONS.includes(action)) return post(command, await passkeyAssertion(command, rpId, ownerKeys))

  const session = (await getSession(deviceId)) || (await startSession(deviceId, rpId, ownerKeys))
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    session.privateKey,
    new TextEncoder().encode(`${SESSION_SIG_PREFIX}\n${canonicalJSON(command)}`),
  )
  await post(command, { type: 'session', publicKey: session.publicKey, signature: b64url(sig) })
}

/** Tell the booth to forget this browser's session key, then drop it here too. */
export async function endBoothSession(deviceId: string, rpId: string, ownerKeys: OwnerKeyRef[]): Promise<void> {
  const session = await getSession(deviceId)
  if (session) await sendBoothCommand({ deviceId, action: 'end_session', params: { publicKey: session.publicKey }, rpId, ownerKeys }).catch(() => {})
  await tx('readwrite', st => st.delete(deviceId)).catch(() => {})
}

