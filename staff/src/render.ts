import type { operator } from '../../core/src/operator.ts'
import { myTime } from '../../shared/contracts.ts'
type Ops = ReturnType<typeof operator>
type Summary = Extract<Awaited<ReturnType<Ops['summary']>>, { ok: true }>['value']
type Outcome = Awaited<ReturnType<Ops['preview' | 'audit' | 'open']>>
const h = (s: unknown) =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const form = (action: string, label: string, body = '') =>
  '<form method="post" action="/action">' +
  body +
  '<button name="action" value="' +
  action +
  '">' +
  label +
  '</button></form>'
const hidden = (name: string, value: unknown) =>
  '<input type="hidden" name="' + name + '" value="' + h(value) + '">'
const table = (titles: string[], rows: unknown[][]) =>
  '<div class="scroll"><table><thead><tr>' +
  titles.map((t) => '<th>' + t + '</th>').join('') +
  '</tr></thead><tbody>' +
  rows.map((r) => '<tr>' + r.map((v) => '<td>' + h(v) + '</td>').join('') + '</tr>').join('') +
  '</tbody></table></div>'
export function render(s: Summary, next: string, r?: Outcome) {
  const e = s.event
  let panel = ''
  if (r && !r.ok)
    panel =
      '<p role="alert">' +
      (r.code === 'stale_version'
        ? 'Revision changed. Preview again.'
        : r.code === 'empty_release'
          ? 'No cell meets the minimum.'
          : r.code === 'invalid_input'
            ? 'Check the typed event slug.'
            : 'Action unavailable. Check the current state.') +
      '</p>'
  if (r?.ok && Array.isArray(r.value))
    panel =
      '<h2>Recent actions</h2>' +
      table(
        ['Time', 'Action', 'Revision', 'Access subject'],
        r.value.map((x) => [myTime(x.at * 1000), x.action, x.revision, x.subject]),
      )
  if (r?.ok && typeof r.value === 'object' && 'cells' in r.value) {
    const d = r.value
    panel =
      '<h2>Release preview · revision ' +
      d.revision +
      '</h2>' +
      table(
        ['Night', 'Section', 'Test', 'Reports'],
        d.cells.map((c) => [c.night, c.section, c.test, c.report_count]),
      ) +
      (d.revision !== s.revision
        ? '<p role="alert">Revision changed. Preview again.</p>'
        : !d.cells.length
          ? '<p>No cell meets the minimum.</p>'
          : form(
              'publish',
              'Publish reviewed counts',
              hidden('revision', d.revision) +
                '<label>Type ' +
                h(e.slug) +
                ' to publish <input name="confirm" required autocomplete="off"></label>',
            ))
  }
  const state = s.state
  const controls =
    state === 'draft'
      ? form('open', 'Open intake')
      : state === 'open'
        ? form('freeze', 'Freeze intake')
        : state === 'retracted'
          ? form('freeze', 'Return to review')
          : state === 'published'
            ? form('retract', 'Retract release')
            : state === 'frozen'
              ? form('preview', 'Preview release')
              : ''
  const holds =
    state !== 'frozen'
      ? ''
      : '<h2>Section holds</h2>' +
        s.holds
          .map((x) =>
            form(
              'releaseHold',
              'Release ' + h(x.night) + ' · ' + h(x.section),
              hidden('night', x.night) + hidden('section', x.section),
            ),
          )
          .join('') +
        form(
          'hold',
          'Hold section',
          '<label>Night <select name="night">' +
            e.nights.map((n) => '<option>' + h(n.date) + '</option>').join('') +
            '</select></label><label>Section <input name="section" size="6" required></label>',
        )
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>FluMap · Review</title><style>
 body{margin:0;background:#f4f3fb;color:#252043;font:16px/1.55 "DM Sans",system-ui,sans-serif}main{max-width:860px;margin:auto;padding:24px}h1,h2{font-family:"Space Grotesk",system-ui,sans-serif;line-height:1.1}b{color:#643ab7}section{background:white;border-radius:20px;padding:20px;margin-block:20px}
 form,div.actions{display:flex;gap:12px;flex-wrap:wrap;align-items:center;margin:10px 0}input,select,button{font:inherit;padding:10px;border-radius:9px;border:1px solid #ccc;max-width:100%;box-sizing:border-box}button{background:#52329c;color:white;cursor:pointer;border:none}button[value=retract],[role=alert]{background:#93233c;color:white;padding:12px;border-radius:10px}table{width:100%;text-align:left;border-collapse:collapse}td,th{padding:10px;border-bottom:1px solid #ded3ff}.scroll{overflow:auto}a{color:#52329c}</style>
 <main><a href="/">FluMap · Staff</a><h1>${h(e.name.en)}</h1><b>${h(state)} · revision ${s.revision}</b><p>${h(e.venue)} · ${h(e.layout)} · ${h(e.verifiedOn ?? 'Unverified')}</p><section><h2>${s.total} responses</h2>
 ${table(
   ['Night', 'Responses', 'Withheld cells'],
   s.nights.map((n) => [n.night, n.total ?? 'Withheld', n.withheld]),
 )}
 <div class="actions">${controls}${form('audit', 'View audit log')}</div>${holds}</section>
 ${panel ? '<section>' + panel + '</section>' : ''}
 <section><h2>Retention</h2>Intake closes ${h(myTime(e.closesAt))}<br>Purge due ${h(myTime(e.purgeAt))}<br>Next sweep ${h(next)}<br>Last sweep ${s.lastPurge ? h(myTime(Number(s.lastPurge.at) * 1000)) + ' · ' + h(s.lastPurge.outcome) : 'No record'}</section></main></html>`
}
