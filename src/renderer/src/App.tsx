import LiveBackdrop from './components/nowplaying/LiveBackdrop'
import WorldsBackdrop from './components/worlds/WorldsBackdrop'
import AppShell from './components/layout/AppShell'
import TitleBar from './components/layout/TitleBar'
import ZoomToast from './components/layout/ZoomToast'
import QuickSearch from './components/layout/QuickSearch'
import { WORLDS } from './state/themeStore'

function App(): React.JSX.Element {
  return (
    <>
      <LiveBackdrop />
      <TitleBar />
      <AppShell />
      {/* After the shell, whose tiles and panes it draws behind. */}
      {WORLDS && <WorldsBackdrop />}
      <ZoomToast />
      <QuickSearch />
    </>
  )
}

export default App
