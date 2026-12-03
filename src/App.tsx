import { AthletePage } from './pages/Athlete'
import { BrowserRouter, Routes, Route, Navigate, useLocation, useNavigate, type Location } from 'react-router-dom'
import { isAcceptedAlertUrl } from './lib/alertLink'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { applyPendingUpdate } from './lib/appUpdate'
import type { ReactNode } from 'react'
import { AuthProvider, useAuth } from './auth/AuthProvider'
import { RequireAuth } from './auth/RequireAuth'
import { FriendSearchPage, MyFriendsPage } from './components/shell/social'
import { NotificationsPage } from './components/feed/NotificationsButton'
import { AppShell } from './components/layout/AppShell'
import { EdgeSwipeBack } from './components/layout/EdgeSwipeBack'
import { FixedLayer } from './components/layout/FixedLayer'
import { PageSuspense } from './components/layout/PageSuspense'
import { useAppStore } from './store/useAppStore'
import { You } from './pages/You'
import { Home } from './pages/Home'
import { Session } from './pages/Session'
import { useKeyboardInset } from './hooks/useKeyboardInset'
import { usePendingJoin } from './hooks/usePendingJoin'
import { useHomeScreenRecord } from './hooks/useHomeScreenRecord'
import { lazyPage } from './lib/lazyPage'
import { focusNewScreen } from './lib/viewTransition'
import { resetDocumentTitle } from './hooks/useDocumentTitle'
import { needsBasicsForm } from './lib/basicOnboarding'
import { needsPilotConsent } from './lib/pilotConsent'
import { isSupabaseConfigured } from './lib/supabase'

const Feed = lazyPage(() => import('./pages/Feed'), 'Feed')
const Login = lazyPage(() => import('./pages/Login'), 'Login')
const Join = lazyPage(() => import('./pages/Join'), 'Join')
const SetPassword = lazyPage(() => import('./pages/SetPassword'), 'SetPassword')
const Onboarding = lazyPage(() => import('./pages/Onboarding'), 'Onboarding')
const WeekPlanner = lazyPage(() => import('./pages/WeekPlanner'), 'WeekPlanner')
const History = lazyPage(() => import('./pages/History'), 'History')
const Progress = lazyPage(() => import('./pages/Progress'), 'Progress')
const Program = lazyPage(() => import('./pages/Program'), 'Program')
const ProgramEdit = lazyPage(() => import('./pages/ProgramEdit'), 'ProgramEdit')
const BestEfforts = lazyPage(() => import('./pages/BestEfforts'), 'BestEfforts')
const MuscleProfile = lazyPage(() => import('./pages/MuscleProfile'), 'MuscleProfile')
const Settings = lazyPage(() => import('./pages/Settings'), 'Settings')
const AnimationLab = import.meta.env.DEV || import.meta.env.VITE_ANIMATION_LAB === 'true'
  ? lazyPage(() => import('./pages/AnimationLab'), 'AnimationLab')
  : null

function App() {
  useKeyboardInset()

  return (
    <AuthProvider>
      <BrowserRouter>
        <UpdateOnNavigate />
        <ServiceWorkerLinks />
        <RouteChange />
        <div className="@container/app w-full min-h-svh relative bg-[#0a0a0a] overflow-x-clip">
          <FixedLayer>
            <div aria-hidden className="absolute top-0 inset-x-0 h-(--safe-top) bg-[#0a0a0a]/90 backdrop-blur-xl pointer-events-none" />
          </FixedLayer>
          <Routes>
            {AnimationLab && <Route path="/animation-lab" element={<PageSuspense><AnimationLab /></PageSuspense>} />}
            <Route path="/login" element={<PhoneColumn><Login /></PhoneColumn>} />
            <Route path="/signup" element={<PhoneColumn><Login key="sign-up" startMode="sign-up" /></PhoneColumn>} />
            <Route path="/join/:code" element={<PhoneColumn><Join /></PhoneColumn>} />
            <Route
              path="/*"
              element={
                <RequireAuth>
                  <PasswordGate>
                    <Routes>
                      <Route path="/onboarding" element={<PhoneColumn><Onboarding /></PhoneColumn>} />
                      <Route path="/check-in" element={<Navigate to="/workout" replace />} />
                      <Route
                        path="/*"
                        element={
                          <RequireOnboarded>
                            <MainApp />
                          </RequireOnboarded>
                        }
                      />
                    </Routes>
                  </PasswordGate>
                </RequireAuth>
              }
            />
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  )
}

function PasswordGate({ children }: { children: ReactNode }) {
  const { user, settingPassword } = useAuth()
  if (user && settingPassword) return <PhoneColumn><SetPassword /></PhoneColumn>
  return <>{children}</>
}

function RequireOnboarded({ children }: { children: ReactNode }) {
  const needsForm = useAppStore((s) => needsBasicsForm(s.profile) || needsPilotConsent(s.profile, isSupabaseConfigured))
  if (needsForm) return <Navigate to="/onboarding" replace />
  return <>{children}</>
}

function UpdateOnNavigate() {
  const { pathname } = useLocation()
  useEffect(() => {
    applyPendingUpdate()
  }, [pathname])
  return null
}

function RouteChange() {
  const { pathname } = useLocation()
  const first = useRef(true)
  useLayoutEffect(() => {
    resetDocumentTitle()
  }, [pathname])
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    let tries = 0
    let timer = 0
    const frame = requestAnimationFrame(function attempt() {
      if (!focusNewScreen() && ++tries < 10) timer = window.setTimeout(attempt, 50)
    })
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
  }, [pathname])
  return null
}

function ServiceWorkerLinks() {
  const navigate = useNavigate()
  useEffect(() => {
    const sw = typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined
    if (!sw) return
    const onMessage = (e: MessageEvent) => {
      const d = e.data as { type?: unknown; url?: unknown } | null
      if (d?.type === 'open-url' && typeof d.url === 'string' && isAcceptedAlertUrl(d.url)) navigate(d.url)
    }
    sw.addEventListener('message', onMessage)
    sw.startMessages()
    return () => sw.removeEventListener('message', onMessage)
  }, [navigate])
  return null
}

function PhoneColumn({ children }: { children: ReactNode }) {
  return (
    <main className="block w-full max-w-md mx-auto min-h-svh relative">
      <PageSuspense>{children}</PageSuspense>
    </main>
  )
}

const WORKOUT_UNDER: Location = { pathname: '/workout', search: '', hash: '', state: null, key: 'workout-under' }

const isWorkout = (pathname: string) => pathname.startsWith('/session/')

function MainApp() {
  const page = useRef<HTMLDivElement>(null)
  const location = useLocation()
  const workout = isWorkout(location.pathname)
  const [under, setUnder] = useState<Location | null>(workout ? null : location)
  if (!workout && under !== location) setUnder(location)
  const background = workout ? under ?? WORKOUT_UNDER : location
  usePendingJoin()
  useHomeScreenRecord()
  return (
    <>
      <AppShell pageRef={page}>
        <PageSuspense>
          <Routes location={background}>
            <Route path="/notifications" element={<NotificationsPage />} />
            <Route path="/athletes/:id" element={<AthletePage />} />
            <Route path="/you/friends" element={<MyFriendsPage />} />
            <Route path="/friends/search" element={<FriendSearchPage />} />
            <Route path="/" element={<Feed />} />
            <Route path="/workout" element={<Home />} />
            <Route path="/plan" element={<WeekPlanner />} />
            <Route path="/you" element={<You />}>
              <Route index element={<Navigate to="progress" replace />} />
              <Route path="progress" element={<Progress />} />
              <Route path="recovery" element={<MuscleProfile />} />
              <Route path="past-activities" element={<History />} />
            </Route>
            <Route path="/you/progress/best-efforts" element={<BestEfforts />} />
            <Route path="/history" element={<Navigate to="/you/past-activities" replace />} />
            <Route path="/progress" element={<Navigate to="/you/progress" replace />} />
            <Route path="/progress/best-efforts" element={<Navigate to="/you/progress/best-efforts" replace />} />
            <Route path="/program" element={<Program />} />
            <Route path="/program/edit" element={<ProgramEdit />} />
            <Route path="/settings" element={<Settings />} />
          </Routes>
        </PageSuspense>
      </AppShell>
      {workout && (
        <Routes>
          <Route path="/session/:id" element={<Session />} />
          <Route path="/session/:id/next/:exerciseId" element={<Session />} />
        </Routes>
      )}
      <EdgeSwipeBack target={page} />
    </>
  )
}

export default App
