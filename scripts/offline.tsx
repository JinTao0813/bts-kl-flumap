// Independent, network-free copy of the same map. No router or API requests.
import { createRoot } from 'react-dom/client'
import { Explorer } from '../src/Explorer'
import { demo, type Snapshot } from '../src/lib/model'
import '../src/style.css'
declare const __REHEARSAL__: {
  counts: Snapshot
  event: import('../shared/contracts').EventFile
} | null
createRoot(document.getElementById('root')!).render(
  <Explorer event={__REHEARSAL__?.event} data={__REHEARSAL__?.counts ?? demo()} />,
)
