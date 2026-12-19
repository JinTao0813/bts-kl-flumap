import { useEffect, useRef, useState } from 'react'
import { Ticket } from 'lucide-react'
import { Arena } from './Arena'
import { Status, useLanguage } from './Status'
import { normalize } from './lib/layout'
import type { PageData } from './server/snapshot'
import { notice } from '../shared/notice'
import { consentVersion, type Report, type EventFile } from '../shared/contracts'

const errors: Record<string, [string, string]> = {
  closed: ['Reporting is closed.', 'Pelaporan ditutup.'],
  stale_version: [
    'Your report changed. Reload it with your receipt.',
    'Laporan berubah. Muat semula dengan resit anda.',
  ],
  retired_receipt: ['This receipt is no longer active.', 'Resit ini tidak lagi aktif.'],
  unknown_section: ['Check the section for each night.', 'Semak seksyen untuk setiap malam.'],
  invalid_input: ['Check your selections and confirmations.', 'Semak pilihan dan pengesahan anda.'],
  bad_request: ['Check your entries and try again.', 'Semak maklumat dan cuba lagi.'],
  wrong_origin: [
    'Reopen this page on the official project site.',
    'Buka semula halaman di laman projek ini.',
  ],
  rate_limited: [
    'Too many attempts. Wait 10 minutes.',
    'Terlalu banyak percubaan. Tunggu 10 minit.',
  ],
  challenge_failed: ['Verification failed. Please retry.', 'Pengesahan gagal. Sila cuba lagi.'],
  protection_unavailable: [
    'Verification is unavailable. Try again later.',
    'Pengesahan tidak tersedia. Cuba lagi nanti.',
  ],
  unavailable: [
    'Service unavailable. Check your receipt before retrying.',
    'Perkhidmatan tidak tersedia. Semak resit sebelum mencuba lagi.',
  ],
  missing: ['No report found for this receipt.', 'Tiada laporan ditemui untuk resit ini.'],
  copy: ['Select and copy the code manually.', 'Pilih dan salin kod secara manual.'],
}
type Action = 'submit' | 'replace' | 'read' | 'withdraw'
type Visit = Report['visits'][number]
type Entry = Omit<Visit, 'inWindow'> & { inWindow: boolean }
type Turnstile = {
  render: (el: HTMLElement, config: Record<string, unknown>) => string
  remove: (id: string) => void
}
declare global {
  interface Window {
    turnstile?: Turnstile
  }
}
function Challenge({
  sitekey,
  action,
  ms,
  receive,
}: {
  sitekey: string
  action: Action
  ms: boolean
  receive: (s: string) => void
}) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    let live = true,
      id: string | undefined
    const fail = () => {
      if (live) receive('error')
    }
    const render = () => {
      if (!live || !ref.current || !window.turnstile) return
      id = window.turnstile.render(ref.current, {
        sitekey,
        action,
        size: 'flexible',
        language: ms ? 'ms' : 'en',
        callback: (token: string) => {
          if (live) receive(token)
        },
        'expired-callback': fail,
        'error-callback': fail,
      })
    }
    if (window.turnstile) render()
    else {
      const script = document.createElement('script')
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
      script.onload = render
      script.onerror = fail
      document.head.appendChild(script)
    }
    return () => {
      live = false
      if (id) window.turnstile?.remove(id)
    }
  }, [sitekey, action, ms, receive])
  return <div ref={ref} />
}
export function Participant({ page, manage = false }: { page: PageData; manage?: boolean }) {
  if (
    !page.intake ||
    !('event' in page.map) ||
    page.map.state === 'expired' ||
    (!manage && !page.map.open)
  )
    return <Status page={page} form />
  return <Form page={page} event={page.map.event} manage={manage} />
}
function Form({ page, event, manage }: { page: PageData; event: EventFile; manage: boolean }) {
  const { ms, t, toggle } = useLanguage()
  const [step, setStep] = useState<
    'lookup' | 'view' | 'edit' | 'review' | 'confirm' | 'saved' | 'gone'
  >(manage ? 'lookup' : 'edit')
  const [receipt, setReceipt] = useState(''),
    [version, setVersion] = useState(0),
    [entries, setEntries] = useState<Entry[]>([])
  const [checks, setChecks] = useState([false, false, false]),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  const [challenge, setChallenge] = useState(''),
    [attempt, setAttempt] = useState(0),
    [copied, setCopied] = useState(false)
  const lang = ms ? 'ms' : 'en',
    terms = notice(event, page.contact)
  const title = useRef<HTMLHeadingElement>(null)
  const action: Action | null =
    step === 'lookup'
      ? 'read'
      : step === 'confirm'
        ? 'withdraw'
        : step === 'review'
          ? manage
            ? 'replace'
            : 'submit'
          : null
  function reset() {
    setChallenge('')
    setAttempt((a) => a + 1)
  }
  function go(to: typeof step) {
    reset()
    setError('')
    setStep(to)
    requestAnimationFrame(() => title.current?.focus())
  }
  function update(n: string, patch: Partial<Entry>) {
    setEntries((list) => list.map((v) => (v.night === n ? { ...v, ...patch } : v)))
  }
  const tests = ['influenza_a', 'covid_19'] as const
  const label = (test: string) => (test === 'influenza_a' ? 'Influenza A' : 'COVID-19')
  function review() {
    if (
      !entries.length ||
      !checks.every(Boolean) ||
      entries.some((e) => !e.inWindow || !e.positiveInWindow.length)
    )
      return setError('invalid_input')
    if (entries.some((v) => !event.nights.find((n) => n.date === v.night)?.sections[v.section]))
      return setError('unknown_section')
    go('review')
  }
  // Only the explicit receipt download persists the bearer code.
  function save() {
    const a = document.createElement('a')
    a.download = 'FluMap-receipt.txt'
    a.href = URL.createObjectURL(new Blob([receipt], { type: 'text/plain' }))
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  async function send() {
    if (!action || busy || !challenge || challenge === 'error') return
    setBusy(true)
    setError('')
    try {
      const body = {
        challenge,
        ...(manage ? { receipt: receipt.trim() } : {}),
        ...(step === 'review'
          ? {
              report: {
                expectedVersion: version,
                consentVersion,
                adult: checks[0],
                selfReport: checks[1],
                consent: checks[2],
                visits: entries,
              },
            }
          : {}),
      }
      const res = await fetch('/api/intake/' + action, {
        method: 'POST',
        cache: 'no-store',
        redirect: 'error',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      const r = (await res.json()) as {
        ok: boolean
        code: string
        value: { visits: Visit[]; version: number; receipt: string } | null
      }
      if (!r.ok) {
        setError(r.code)
        return
      }
      if (action === 'withdraw') {
        setEntries([])
        setReceipt('')
        go('gone')
        return
      }
      if (!r.value) {
        setError('missing')
        return
      }
      setVersion(r.value.version)
      if (action === 'read') {
        setEntries(r.value.visits)
        setChecks([false, false, false])
        go('view')
      } else if (action === 'submit') {
        setReceipt(r.value.receipt)
        setEntries([])
        go('saved')
      } else go('view')
    } catch {
      setError('unavailable')
    } finally {
      setBusy(false)
      reset()
    }
  }
  const titles = {
    lookup: t('Find your report', 'Cari laporan anda'),
    view: t('Your report', 'Laporan anda'),
    edit: t('Report a positive test', 'Laporkan ujian positif'),
    review: t('Review before sending', 'Semak sebelum menghantar'),
    confirm: t('Withdraw this report?', 'Tarik balik laporan ini?'),
    saved: t('Save your receipt', 'Simpan resit anda'),
    gone: t('Report withdrawn', 'Laporan ditarik balik'),
  }
  return (
    <main className="pilot">
      <nav>
        <a href="/" className="brand">
          FluMap
        </a>
        <span onClick={reset}>{toggle}</span>
      </nav>
      {page.staging && (
        <div className="notice">
          {t(
            'Test environment. Use fictional reports only.',
            'Persekitaran ujian. Gunakan laporan rekaan sahaja.',
          )}
        </div>
      )}
      <form
        autoComplete="off"
        className="paper"
        onSubmit={(e) => {
          e.preventDefault()
          if (step === 'edit') review()
          else void send()
        }}
      >
        <b>
          {event.name[lang]} · {event.venue}
        </b>
        <h1 tabIndex={-1} ref={title}>
          {titles[step]}
        </h1>
        {step === 'lookup' && (
          <>
            <p>
              {t(
                'Paste the private code you saved. It cannot be recovered.',
                'Tampal kod peribadi yang disimpan. Kod tidak boleh dipulihkan.',
              )}
            </p>
            <label>
              {t('Receipt code', 'Kod resit')}
              <input
                className="entry"
                type="password"
                pattern="[a-f0-9]{64}"
                maxLength={64}
                autoComplete="off"
                required
                value={receipt}
                onChange={(e) => setReceipt(e.target.value.trim())}
              />
            </label>
          </>
        )}
        {step === 'edit' && (
          <>
            <section className="terms">
              <h2>
                {t('Before you start', 'Sebelum bermula')} · {terms.version}
              </h2>
              {terms[lang].map((p) => (
                <p key={p}>{p}</p>
              ))}
            </section>
            <fieldset>
              <legend>{t('Your confirmations', 'Pengesahan anda')}</legend>
              {[
                t('I am 18 or older.', 'Saya berumur 18 tahun ke atas.'),
                t('I am reporting for myself.', 'Saya melaporkan untuk diri sendiri.'),
                t(
                  'I consent to the use of my report as described above.',
                  'Saya bersetuju laporan saya digunakan seperti di atas.',
                ),
              ].map((line, i) => (
                <label key={i}>
                  <input
                    type="checkbox"
                    checked={checks[i]}
                    onChange={() => setChecks((v) => v.map((b, j) => (j === i ? !b : b)))}
                  />
                  {line}
                </label>
              ))}
            </fieldset>
            <h2>{t('Choose the nights you attended', 'Pilih malam yang anda hadiri')}</h2>
            {event.nights.map((n) => {
              const v = entries.find((e) => e.night === n.date)
              return (
                <fieldset key={n.date}>
                  <legend>
                    {n.label[lang]} · {n.date}
                  </legend>
                  <label>
                    <input
                      type="checkbox"
                      checked={!!v}
                      onChange={() =>
                        setEntries((a) =>
                          v
                            ? a.filter((x) => x !== v)
                            : [
                                ...a,
                                {
                                  night: n.date,
                                  section: '',
                                  positiveInWindow: [],
                                  inWindow: false,
                                },
                              ],
                        )
                      }
                    />
                    {t('Include this night', 'Sertakan malam ini')}
                  </label>
                  {v && (
                    <>
                      <label>
                        {t('Section code', 'Kod seksyen')}
                        <input
                          className="entry"
                          list={'ids' + n.date}
                          maxLength={8}
                          value={v.section}
                          onChange={(e) => update(n.date, { section: normalize(e.target.value) })}
                        />
                      </label>
                      <datalist id={'ids' + n.date}>
                        {Object.keys(n.sections).map((id) => (
                          <option key={id}>{id}</option>
                        ))}
                      </datalist>
                      <details>
                        <summary>{t('Choose on the map', 'Pilih pada peta')}</summary>
                        <Arena
                          picker
                          layout={event.layout}
                          open={n.sections}
                          section={n.sections[v.section] ? v.section : ''}
                          ms={ms}
                          values={{}}
                          select={(section) => update(n.date, { section })}
                        />
                      </details>
                      <p>
                        {t('Positive tests during', 'Ujian positif sepanjang')} {n.start} – {n.end}{' '}
                        (MYT)
                      </p>
                      {tests.map((test) => (
                        <label key={test}>
                          <input
                            type="checkbox"
                            checked={v.positiveInWindow.includes(test)}
                            onChange={() =>
                              update(n.date, {
                                positiveInWindow: v.positiveInWindow.includes(test)
                                  ? v.positiveInWindow.filter((x) => x !== test)
                                  : [...v.positiveInWindow, test],
                              })
                            }
                          />
                          {label(test)}
                        </label>
                      ))}
                      <label>
                        <input
                          type="checkbox"
                          checked={v.inWindow}
                          onChange={() => update(n.date, { inWindow: !v.inWindow })}
                        />
                        {t(
                          'I confirm these results were within this window.',
                          'Saya mengesahkan keputusan ini dalam tempoh tersebut.',
                        )}
                      </label>
                    </>
                  )}
                </fieldset>
              )
            })}
            <button className="primary">{t('Review report', 'Semak laporan')}</button>
          </>
        )}
        {['review', 'view', 'confirm'].includes(step) &&
          entries.map((v) => (
            <section key={v.night} className="stub">
              <div className="stubHead">
                <Ticket />
                {v.night} · {t('Section', 'Seksyen')} {v.section}
              </div>
              <div className="stubBody">{v.positiveInWindow.map(label).join(' · ')}</div>
            </section>
          ))}
        {step === 'view' && (
          <div className="actions">
            {page.map.open ? (
              <button
                type="button"
                onClick={() => {
                  setChecks([false, false, false])
                  go('edit')
                }}
              >
                {t('Edit report', 'Edit laporan')}
              </button>
            ) : (
              <p>{t('Intake is closed.', 'Pelaporan ditutup.')}</p>
            )}
            <button className="danger" type="button" onClick={() => go('confirm')}>
              {t('Withdraw', 'Tarik balik')}
            </button>
          </div>
        )}
        {step === 'saved' && (
          <>
            <p>
              {t(
                'Shown once. Anyone with this code can view, change or withdraw your report. We cannot recover it.',
                'Dipaparkan sekali. Sesiapa dengan kod ini boleh melihat, mengubah atau menarik balik laporan. Kod tidak boleh dipulihkan.',
              )}
            </p>
            <code>{receipt}</code>
            <div className="actions">
              <button
                type="button"
                onClick={() =>
                  navigator.clipboard
                    .writeText(receipt)
                    .then(() => setCopied(true))
                    .catch(() => setError('copy'))
                }
              >
                {copied ? t('Copied', 'Disalin') : t('Copy', 'Salin')}
              </button>
              <button type="button" onClick={save}>
                {t('Download text file', 'Muat turun fail teks')}
              </button>
            </div>
          </>
        )}
        {action && (
          <>
            <Challenge
              key={attempt}
              action={action}
              ms={ms}
              sitekey={page.siteKey}
              receive={setChallenge}
            />
            <div className="actions">
              <button
                className={step === 'confirm' ? 'primary danger' : 'primary'}
                disabled={busy || !challenge || challenge === 'error'}
              >
                {busy
                  ? t('Please wait', 'Sila tunggu')
                  : step === 'confirm'
                    ? t('Confirm withdrawal', 'Sahkan penarikan')
                    : step === 'lookup'
                      ? t('Find report', 'Cari laporan')
                      : manage
                        ? t('Replace report', 'Ganti laporan')
                        : t('Send report', 'Hantar laporan')}
              </button>
              {step !== 'lookup' && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => go(step === 'confirm' ? 'view' : 'edit')}
                >
                  {t('Back', 'Kembali')}
                </button>
              )}
            </div>
          </>
        )}
        {(error || challenge === 'error') && (
          <div role="alert">
            {t(...(errors[error || 'challenge_failed'] ?? errors.unavailable))}{' '}
            {challenge === 'error' && (
              <button type="button" onClick={reset}>
                {t('Retry', 'Cuba lagi')}
              </button>
            )}
          </div>
        )}
        <footer>
          <a href="/receipt">{t('Manage a receipt', 'Urus resit')}</a> ·{' '}
          <a href="/simulation">{t('Simulation', 'Simulasi')}</a>
        </footer>
      </form>
    </main>
  )
}
