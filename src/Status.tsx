import { useEffect, useState } from 'react'
import type { PageData } from './server/snapshot'
const messages = {
  collecting: ['Reports will appear after review.', 'Laporan akan dipaparkan selepas semakan.'],
  expired: [
    'Collection has ended. This event has expired.',
    'Pengumpulan tamat. Tempoh acara ini sudah berakhir.',
  ],
  unavailable: [
    'The map is temporarily unavailable. Please try again later.',
    'Peta tidak tersedia buat sementara waktu. Sila cuba lagi nanti.',
  ],
  retracted: [
    'The published counts have been taken down for review.',
    'Bilangan laporan telah ditarik balik untuk semakan.',
  ],
  simulated: ['Simulation only. Reporting is turned off.', 'Simulasi sahaja. Pelaporan dimatikan.'],
  published: ['Intake is closed.', 'Pelaporan telah ditutup.'],
}
export function useLanguage() {
  const [ms, set] = useState(false)
  useEffect(() => {
    document.documentElement.lang = ms ? 'ms' : 'en'
  }, [ms])
  return {
    ms,
    t: (a: string, b: string) => (ms ? b : a),
    toggle: (
      <button className="language" type="button" onClick={() => set(!ms)}>
        {ms ? 'English' : 'BM'}
      </button>
    ),
  }
}
export function Status({ page, form = false }: { page: PageData; form?: boolean }) {
  const { ms, t, toggle } = useLanguage(),
    { map, intake } = page
  const state =
    form && !intake ? 'simulated' : form && map.state === 'collecting' ? 'published' : map.state
  return (
    <main className="pilot">
      <nav>
        <a href="/" className="brand">
          FluMap
        </a>
        {toggle}
      </nav>
      <section className="paper">
        <b>
          {page.staging
            ? t('Staging · Fictional data only', 'Ujian · Data rekaan sahaja')
            : state === 'simulated'
              ? t('Simulation', 'Simulasi')
              : t('Live map', 'Peta langsung')}
        </b>
        <h1>{'event' in map ? map.event.name[ms ? 'ms' : 'en'] : 'FluMap'}</h1>
        <p role="status">{messages[state][ms ? 1 : 0]}</p>
        <div className="actions">
          {intake && map.open && (
            <a className="primary" href="/report">
              {t('Report a result', 'Hantar laporan')}
            </a>
          )}
          {intake && <a href="/receipt">{t('Manage a receipt', 'Urus resit')}</a>}
          <a href="/simulation">{t('Try the simulation', 'Cuba simulasi')}</a>
        </div>
      </section>
    </main>
  )
}
