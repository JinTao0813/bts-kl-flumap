import { useState, useRef, useEffect } from 'react'
import {
  CalendarDays,
  ChartNoAxesColumn,
  MapPin,
  Search,
  Info,
  Map as MapIcon,
  List,
  ChevronDown,
  ChevronRight,
  Ticket,
  ShieldCheck,
  X,
  Languages,
  Download,
  FlaskConical,
  ArrowUpDown,
} from 'lucide-react'
import { Arena } from './Arena'
import { blocks, byId, normalize } from './lib/layout'
import { days, paired, fills, type Snapshot, type Night, type Test } from './lib/model'

const ids = blocks.map((b) => b.id).sort((a, b) => a.localeCompare(b, 'en', { numeric: true }))
export function Explorer({
  data,
  activeNight,
  onNight,
}: {
  data: Snapshot
  activeNight?: Night
  onNight?: (day: Night) => void
}) {
  const [offlineNight, setOfflineNight] = useState<Night>(12),
    night = activeNight ?? offlineNight,
    setNight = onNight ?? setOfflineNight,
    [test, setTest] = useState<Test>('flu')
  const [section, setSection] = useState('115'),
    [query, setQuery] = useState('')
  const [ms, setMs] = useState(false),
    [list, setList] = useState(false),
    [sort, setSort] = useState(false)
  const [error, setError] = useState(false)
  const comparison = useRef<HTMLDialogElement>(null)
  const matchesByNight = paired(data, test)
  const maxCount = Math.max(1, ...matchesByNight.flatMap(({ first, second }) => [first, second]))
  const dialog = useRef<HTMLDialogElement>(null)
  const t = (en: string, my: string) => (ms ? my : en)
  useEffect(() => {
    document.documentElement.lang = ms ? 'ms' : 'en'
  }, [ms])
  const values = data[`${night}${test}`],
    selected = byId.get(section)!
  const other = night === 12 ? 13 : 12
  const count = values[section],
    alt = data[`${other}${test}`][section]
  const withheld = t('Withheld', 'Dirahsiakan')
  const tier = (n: number) => (n ? t('Level ', 'Aras ') + n : t('Floor', 'Padang'))
  const rows = ids.slice().sort((a, b) => (sort ? (values[b] || 0) - (values[a] || 0) : 0))
  const matches = query.trim()
    ? ids.filter((id) => id.startsWith(normalize(query))).slice(0, 6)
    : []
  const category = test === 'flu' ? 'Influenza A' : 'COVID-19'
  const pick = (id: string) => {
    setQuery('')
    setError(false)
    setSection(id)
    setList(false)
  }
  function exportCsv() {
    // Only the released cells are exported. There is no raw-data endpoint.
    const body = [
      'dataset,night,test,section,simulated_reports',
      ...ids
        .filter((id) => values[id])
        .map((id) => ['SIMULATED', '2026-12-' + night, category, id, values[id]].join(',')),
    ].join('\n')
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([body], { type: 'text/csv' }))
    a.download = 'bts-kl-SIMULATED-' + night + '-' + test + '.csv'
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }
  return (
    <>
      <header>
        <nav>
          <div className="brand">
            <svg viewBox="0 0 42 42" width="38" height="38" aria-hidden="true">
              {[0, 90, 180, 270].map((a, i) => (
                <rect
                  key={a}
                  width="13"
                  height="19"
                  x="6"
                  y="1"
                  rx="6.5"
                  fill={i === 1 ? '#ff895b' : '#7043cb'}
                  transform={'rotate(' + a + ' 21 21)'}
                />
              ))}
            </svg>
            FluMap
          </div>
          <button className="how" onClick={() => dialog.current?.showModal()}>
            <Info />
            {t('How it works', 'Cara guna')}
          </button>
          <button className="language" onClick={() => setMs(!ms)}>
            <Languages />
            {ms ? 'English' : 'BM'}
          </button>
        </nav>
      </header>
      <main>
        <div className="hero">
          <div>
            <h1>{t('BTS in Kuala Lumpur', 'BTS di Kuala Lumpur')}</h1>
            <div className="meta">
              <span>
                <MapPin />
                TM Stadium Nasional, Bukit Jalil
              </span>
              <span>
                <CalendarDays />
                12–13 {t('Dec', 'Dis')} 2026
              </span>
            </div>
          </div>
          <div className="nights" role="group" aria-label={t('Concert night', 'Malam konsert')}>
            {days.map((d, i) => (
              <button key={d} aria-pressed={night === d} onClick={() => setNight(d)}>
                {t('Night', 'Malam')} {i + 1}
                <small>
                  {d} {t('Dec', 'Dis')}
                </small>
              </button>
            ))}
          </div>
        </div>
        <div className="notice">
          <FlaskConical />
          <span>
            <b>{t('Simulated data.', 'Data simulasi.')}</b>{' '}
            {t(
              'All counts are fictional. The map cannot estimate your exposure risk.',
              'Semua angka rekaan. Peta ini tidak dapat menganggarkan risiko pendedahan anda.',
            )}
          </span>
        </div>
        <div className="workspace">
          <section className="panel">
            <div className="toolbar">
              <div className="tabs">
                {[false, true].map((v, i) => (
                  <button key={i} aria-pressed={list === v} onClick={() => setList(v)}>
                    {v ? <List /> : <MapIcon />}
                    {v ? t('List', 'Senarai') : t('Map', 'Peta')}
                  </button>
                ))}
              </div>
              <label className="select">
                <select
                  aria-label={t('Test type', 'Jenis ujian')}
                  value={test}
                  onChange={(e) => setTest(e.target.value as Test)}
                >
                  <option value="flu">Influenza A</option>
                  <option value="covid">COVID-19</option>
                </select>
                <ChevronDown />
              </label>
            </div>
            {list ? (
              <div className="scroll">
                <table>
                  <thead>
                    <tr>
                      <th>{t('Section', 'Seksyen')}</th>
                      <th>{t('Tier', 'Aras')}</th>
                      <th>
                        <button onClick={() => setSort(!sort)} aria-pressed={sort}>
                          {t('Reports', 'Laporan')} <ArrowUpDown />
                        </button>
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((id) => (
                      <tr key={id}>
                        <td>
                          <button className="sectionLink" onClick={() => pick(id)}>
                            {id}
                            <ChevronRight />
                          </button>
                        </td>
                        <td>{tier(byId.get(id)!.tier)}</td>
                        <td>{values[id] ?? withheld}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <Arena key={section} section={section} select={pick} values={values} ms={ms} />
            )}
            <div className="legend">
              <strong>{t('Reports', 'Laporan')}</strong>
              {[withheld, '5–9', '10–14', '15–19', '20+'].map((l, i) => (
                <span key={i}>
                  <i style={{ background: fills[i] }} />
                  {l}
                </span>
              ))}
            </div>
          </section>
          <aside>
            <form
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setError(false)
                  setQuery('')
                }
              }}
              className="lookup"
              onSubmit={(e) => {
                e.preventDefault()
                const id = normalize(query)
                if (byId.has(id)) pick(id)
                else setError(true)
              }}
            >
              <label htmlFor="section">{t('Find your section', 'Cari seksyen anda')}</label>
              <div className="field">
                <Search />
                <input
                  id="section"
                  autoComplete="off"
                  maxLength={16}
                  placeholder={t('Try 115, A4 or 201B', 'Contoh 115, A4 atau 201B')}
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setError(false)
                  }}
                />
                {query && (
                  <button
                    type="button"
                    aria-label={t('Clear', 'Padam')}
                    onClick={() => {
                      setQuery('')
                      setError(false)
                    }}
                  >
                    <X />
                  </button>
                )}
              </div>
              {query && (
                <div className="results">
                  {error || !matches.length ? (
                    <p role="alert">
                      {t('Enter a full section code.', 'Masukkan kod seksyen penuh.')}
                    </p>
                  ) : null}
                  {matches.map((id) => (
                    <button type="button" key={id} onClick={() => pick(id)}>
                      {t('Section', 'Seksyen')} {id}
                      <small>{tier(byId.get(id)!.tier)}</small>
                    </button>
                  ))}
                </div>
              )}
            </form>
            <section className="stub" aria-live="polite">
              <div className="stubHead">
                <div>
                  <div className="eyeline">
                    <Ticket />
                    {tier(selected.tier)}
                  </div>
                  <h2>
                    {t('Section', 'Seksyen')} {section}
                  </h2>
                </div>
                <svg viewBox="0 0 116 82" width="96" aria-hidden="true">
                  <g transform="translate(58 41) scale(.12)">
                    <rect x="-460" y="-310" width="920" height="620" rx="310" fill="#ffffff20" />
                    {[205, 250, 294].map((r) => (
                      <rect
                        key={r}
                        x={-150 - r}
                        y={-r}
                        width={300 + 2 * r}
                        height={2 * r}
                        rx={r}
                        fill="none"
                        stroke="#ffffff66"
                        strokeWidth="12"
                      />
                    ))}
                    <path
                      d="M-145 -140 L145 140 M145 -140 L-145 140"
                      stroke="#fff9"
                      strokeWidth="26"
                    />
                    <circle
                      cx={selected.x}
                      cy={selected.y}
                      r="50"
                      fill="#ff9969"
                      stroke="#fff"
                      strokeWidth="15"
                    />
                  </g>
                </svg>
              </div>
              <div className="stubBody">
                <div className="count">{count ?? withheld}</div>
                <p>
                  {ms ? 'Laporan ' + category : category + ' reports'} · {night} {t('Dec', 'Dis')}
                </p>
                <div className="compare">
                  {days.map((d) => {
                    const n = d === night ? count : alt
                    return (
                      <div key={d} className={night === d ? 'current' : ''}>
                        <span>
                          {d} {t('Dec', 'Dis')}
                        </span>
                        <div className="track">
                          <i style={{ width: Math.min(100, (n ?? 0) * 4) + '%' }} />
                        </div>
                        <b>{n ?? '—'}</b>
                      </div>
                    )
                  })}
                </div>
                <p className="privacy">
                  <ShieldCheck />
                  {t(
                    'Counts below five are hidden, including zero. A dash means the count is withheld.',
                    'Bilangan di bawah lima termasuk sifar dirahsiakan dan ditanda dengan sengkang.',
                  )}
                </p>
              </div>
            </section>
            <section className="coverage">
              <h3>{t('Section coverage', 'Liputan seksyen')}</h3>
              <p>
                <b>
                  {Object.keys(values).length} {t('of', 'daripada')} {blocks.length}
                </b>{' '}
                {t('sections have a visible count.', 'seksyen memaparkan bilangan laporan.')}
              </p>
              <button onClick={() => comparison.current?.showModal()}>
                <ChartNoAxesColumn />
                {t('Compare both nights', 'Bandingkan kedua-dua malam')}
              </button>
              <button onClick={exportCsv}>
                <Download />
                {t('Download demo CSV', 'Muat turun CSV demo')}
              </button>
            </section>
          </aside>
        </div>
        <footer>
          {t(
            'Unofficial seating diagram. Section positions are approximate.',
            'Pelan tempat duduk tidak rasmi. Kedudukan seksyen ialah anggaran.',
          )}
        </footer>
      </main>
      <dialog className="paired" ref={comparison} aria-labelledby="compare-title">
        <button
          className="close"
          aria-label={t('Close', 'Tutup')}
          onClick={() => comparison.current?.close()}
        >
          <X />
        </button>
        <h2 id="compare-title">{t('Both nights', 'Kedua-dua malam')}</h2>
        <p>
          <strong>
            {category} · {t('Simulated data', 'Data simulasi')}
          </strong>
          <br />
          {matchesByNight.length} {t('of', 'daripada')} {blocks.length}{' '}
          {t(
            'sections have visible counts on both nights. Select one to find it on the map.',
            'seksyen memaparkan bilangan laporan untuk kedua-dua malam. Pilih seksyen untuk melihatnya pada peta.',
          )}
        </p>
        {matchesByNight.length > 0 && (
          <div className="pairs">
            <div className="pair labels">
              <span>12 {t('Dec', 'Dis')}</span>
              <span>{t('Section', 'Seksyen')}</span>
              <span>13 {t('Dec', 'Dis')}</span>
            </div>
            {matchesByNight.map(({ id, first, second }) => (
              <button
                key={id}
                className="pair"
                onClick={() => {
                  pick(id)
                  comparison.current?.close()
                  document.querySelector('.panel')?.scrollIntoView({ block: 'nearest' })
                }}
                aria-label={
                  t('Section', 'Seksyen') +
                  ' ' +
                  id +
                  ', 12 ' +
                  t('Dec', 'Dis') +
                  ' ' +
                  first +
                  ', 13 ' +
                  t('Dec', 'Dis') +
                  ' ' +
                  second
                }
              >
                <span>
                  {first}
                  <i style={{ width: 'calc((100% - 28px) * ' + first / maxCount + ')' }} />
                </span>
                <b>{id}</b>
                <span>
                  <i style={{ width: 'calc((100% - 28px) * ' + second / maxCount + ')' }} />
                  {second}
                </span>
              </button>
            ))}
          </div>
        )}
        <p>
          {t(
            'Counts reflect participation and testing. The same person may appear on both nights.',
            'Bilangan laporan bergantung pada penyertaan dan ujian. Orang yang sama mungkin dikira pada kedua-dua malam.',
          )}
        </p>
      </dialog>
      <dialog ref={dialog} aria-labelledby="help-title">
        <button
          className="close"
          aria-label={t('Close', 'Tutup')}
          onClick={() => dialog.current?.close()}
        >
          <X />
        </button>
        <h2 id="help-title">{t('How it works', 'Cara guna')}</h2>
        <p>
          {t(
            'Choose a concert night and a test type. Select a block or enter a section code to compare both nights. Zoom in to read smaller labels, then drag to move the map.',
            'Pilih malam konsert dan jenis ujian. Pilih blok atau masukkan kod seksyen untuk membandingkan kedua-dua malam. Zum masuk dan seret peta.',
          )}
        </p>
        <h3>{t('What the colours mean', 'Maksud warna')}</h3>
        <p>
          {t(
            'Purple shows simulated report counts. Orange marks your selection. Grey includes zero to four reports. A grey block says nothing about safety.',
            'Ungu menunjukkan bilangan laporan simulasi. Jingga menandakan pilihan anda. Kelabu merangkumi sifar hingga empat laporan dan tidak menandakan keselamatan.',
          )}
        </p>
        <p>
          {t(
            'Someone who attended both nights could appear twice. Counts cannot tell us where anyone caught an infection. This demo accepts no health information and uses no social media posts.',
            'Seseorang yang hadir dua malam boleh dikira dua kali. Bilangan laporan tidak menunjukkan tempat jangkitan. Demo ini tidak mengumpul maklumat kesihatan atau hantaran media sosial.',
          )}
        </p>
        <a href="https://www.livenation.my/bts2026-kl-eventguide" target="_blank" rel="noreferrer">
          {t('Official event guide', 'Panduan acara rasmi')}
        </a>
      </dialog>
    </>
  )
}
