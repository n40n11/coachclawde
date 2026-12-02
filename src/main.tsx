import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { watchDynamicType } from './lib/dynamicType'
import { watchDeviceShape } from './lib/deviceShape'
import { startUpdateChecks } from './lib/appUpdate'
import { useAppStore } from './store/useAppStore'

watchDynamicType()
watchDeviceShape()
startUpdateChecks()

const render = () =>
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )

if (import.meta.env.VITE_DEMO_DATA === 'true') {
  void import('./lib/demoData')
    .then(({ buildDemoData, demoAction }) => {
      const store = useAppStore.getState()
      const action = demoAction({ demoBuild: true, onboarded: !!store.profile.onboarded, search: location.search })
      if (action) {
        store.reset()
        store.restoreFromRemote(buildDemoData(new Date()))
      }
      if (action === 'reset') history.replaceState(null, '', location.pathname)
    })
    .finally(render)
} else {
  render()
}
