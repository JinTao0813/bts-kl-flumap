// Independent, network-free copy of the same map. No router or API requests.
import { createRoot } from 'react-dom/client'
import { Explorer } from '../src/Explorer'
import { demo, type Snapshot } from '../src/lib/model'
import '../src/style.css'
declare const __REHEARSAL__: Snapshot | null
createRoot(document.getElementById('root')!).render(<Explorer data={__REHEARSAL__ ?? demo()} />)
