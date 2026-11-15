import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth, useUser, useClerk } from '@clerk/clerk-react'
import { IoWarningOutline } from 'react-icons/io5'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import Footer from '../components/Footer.jsx'
import DeleteAccountSection from '../components/DeleteAccountSection.jsx'
import { useSEO } from '../hooks/useSEO.js'

const APP_STORE_URL = 'https://apps.apple.com/app/id6778361410'
const PLAN_NAMES = ['FREE', 'PRO', 'ELITE']
const PLAN_CLASSES = ['', ' acc-badge--pro', ' acc-badge--elite']

async function requestProfile(getToken, userId) {
  const token = await getToken()
  const response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/user/${userId}`, {
    headers: { Authorization: `Bearer ${token}` },
  })

  if (response.ok) return { status: 'ready', profile: await response.json() }

  const body = await response.json().catch(() => ({}))
  if (response.status === 404 && body.error === 'USER_NOT_FOUND') return { status: 'new', profile: null }
  if (response.status === 403 && body.error === 'USER_BANNED') return { status: 'suspended', profile: null }
  return { status: 'error', profile: null }
}

function AppStoreBadge() {
  return (
    <a
      className="acc-appstore"
      href={APP_STORE_URL}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Download on the App Store"
    >
      <img
        src="/Download_on_the_App_Store_Badge_US-UK_RGB_blk_092917.svg"
        alt="Download on the App Store"
        className="hero-appstore-badge"
      />
    </a>
  )
}

function PlanBadge({ planIndex }) {
  return (
    <span className={`acc-badge${PLAN_CLASSES[planIndex]}`}>
      <span className="acc-badge-dot" aria-hidden="true" />
      <span className="acc-sr-only">Plan </span>
      {PLAN_NAMES[planIndex]}
    </span>
  )
}

function initialsFor(name) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase() || '?'
}

export default function AccountPage() {
  useSEO({ title: 'Account — Tamiro', path: '/account', noindex: true })

  const { isSignedIn, getToken } = useAuth()
  const { user } = useUser()
  const { signOut } = useClerk()
  const navigate = useNavigate()

  const [status, setStatus] = useState('loading')
  const [profile, setProfile] = useState(null)
  const [deletedWasPaid, setDeletedWasPaid] = useState(null)

  const deletedRef = useRef(false)
  const getTokenRef = useRef(getToken)
  const deletedHeadingRef = useRef(null)

  const userId = user?.id

  useEffect(() => {
    getTokenRef.current = getToken
  })

  useEffect(() => {
    if (isSignedIn === false && !deletedRef.current) navigate('/login')
  }, [isSignedIn, navigate])

  const loadProfile = useCallback(async () => {
    if (!userId) return
    try {
      const result = await requestProfile(getTokenRef.current, userId)
      setProfile(result.profile)
      setStatus(result.status)
    } catch {
      setStatus('error')
    }
  }, [userId])

  useEffect(() => {
    loadProfile()
  }, [loadProfile])

  useEffect(() => {
    if (status !== 'new' && status !== 'error') return undefined
    const refetchWhenVisible = () => {
      if (document.visibilityState === 'visible') loadProfile()
    }
    document.addEventListener('visibilitychange', refetchWhenVisible)
    return () => document.removeEventListener('visibilitychange', refetchWhenVisible)
  }, [status, loadProfile])

  useEffect(() => {
    if (deletedWasPaid !== null) deletedHeadingRef.current?.focus()
  }, [deletedWasPaid])

  function handleDeleted(wasPaid) {
    deletedRef.current = true
    setDeletedWasPaid(wasPaid)
  }

  const email = user?.primaryEmailAddress?.emailAddress ?? ''
  const displayName = user?.fullName || profile?.username || email.split('@')[0] || 'Your account'
  const planIndex = profile ? Math.min(Math.max(Number(profile.account_tier) || 0, 0), 2) : 0
  const showsPlan = status === 'ready' || status === 'new'
  const isPaid = status === 'ready' && planIndex >= 1

  let planForDelete = 'unknown'
  if (status === 'new') planForDelete = 'none'
  if (status === 'ready') planForDelete = isPaid ? 'paid' : 'free'

  if (deletedWasPaid !== null) {
    return (
      <>
        <SolarBackdrop />
        <Nav />
        <main className="legal-main">
          <div className="acc-page">
            <section className="acc-panel acc-panel--stack" role="status" aria-labelledby="acc-deleted-title">
              <h1 id="acc-deleted-title" ref={deletedHeadingRef} tabIndex={-1} className="acc-name">
                Your account is deleted
              </h1>
              <p className="acc-copy">You’re signed out, and your login is gone.</p>
              {deletedWasPaid && (
                <div className="acc-callout">
                  <strong>Your subscription is still running</strong>
                  <p>If you had one, cancel it in iPhone Settings, then Subscriptions.</p>
                </div>
              )}
              <p className="acc-copy"><Link to="/">Back to Tamiro</Link></p>
            </section>
          </div>
        </main>
        <Footer />
      </>
    )
  }

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <main className="legal-main">
        <div className="acc-page">

          <section className="acc-panel" aria-labelledby="acc-name">
            <div className="acc-identity">
              <div className="acc-avatar">
                {user?.imageUrl
                  ? <img src={user.imageUrl} alt="" />
                  : <span className="acc-avatar-initials">{initialsFor(displayName)}</span>}
              </div>
              <div className="acc-who">
                <h1 id="acc-name" className="acc-name">{displayName}</h1>
                {email && <p className="acc-email">{email}</p>}
                <div className="acc-meta-row">
                  {profile?.username && <span className="acc-username">{profile.username}</span>}
                  {showsPlan && <PlanBadge planIndex={planIndex} />}
                </div>
              </div>
            </div>

            {status === 'loading' && (
              <div className="acc-block acc-loading">
                <p role="status">Checking your account…</p>
              </div>
            )}

            {status === 'new' && (
              <div className="acc-block">
                <h2 className="acc-welcome-title">You’re in. Get the app to start.</h2>
                <p className="acc-copy">
                  Download Tamiro on your iPhone and sign in with this account. Once you have, your
                  level and progress show up here too.
                </p>
                <AppStoreBadge />
                <p className="acc-meta">Tamiro is on iPhone only.</p>
              </div>
            )}

            {status === 'ready' && (
              <>
                <div className="acc-block">
                  <dl className="acc-stats">
                    <div className="acc-stat">
                      <dt>Level</dt>
                      <dd>{profile.level ?? '—'}</dd>
                    </div>
                    <div className="acc-stat">
                      <dt>Total XP</dt>
                      <dd>{profile.total_xp != null ? profile.total_xp.toLocaleString() : '—'}</dd>
                    </div>
                  </dl>
                  {isPaid && (
                    <p className="acc-copy">
                      Billed through the App Store. Manage it in iPhone Settings, then Subscriptions.
                    </p>
                  )}
                </div>
                <div className="acc-block">
                  <p className="acc-copy">Your sessions, skills and loot drops live in the app, not here.</p>
                  <AppStoreBadge />
                </div>
              </>
            )}

            {status === 'error' && (
              <div className="acc-block">
                <div className="acc-inset" role="status">
                  <IoWarningOutline aria-hidden="true" />
                  <div>
                    <p>We couldn’t load your plan and progress.</p>
                    <button type="button" className="acc-btn acc-btn--ghost" onClick={loadProfile}>
                      Try again
                    </button>
                  </div>
                </div>
                <p className="acc-copy">Your sessions, skills and loot drops live in the app, not here.</p>
                <AppStoreBadge />
              </div>
            )}

            {status === 'suspended' && (
              <div className="acc-block">
                <div className="acc-inset" role="status">
                  <IoWarningOutline aria-hidden="true" />
                  <p>
                    This account is suspended. If that looks like a mistake, email contact@tamiroapp.org.
                  </p>
                </div>
              </div>
            )}

            <div className="acc-block">
              <button
                type="button"
                className="acc-btn acc-btn--ghost"
                onClick={() => signOut(() => navigate('/'))}
              >
                Sign out
              </button>
            </div>
          </section>

          <DeleteAccountSection email={email} plan={planForDelete} onDeleted={handleDeleted} />

        </div>
      </main>
      <Footer />
    </>
  )
}
