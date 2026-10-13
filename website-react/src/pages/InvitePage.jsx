import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import { useSEO } from '../hooks/useSEO.js'

// The whole point of this page is the App Store badge below — it has to be
// visible and functional the instant the page loads, never gated behind a
// network round trip. Personalizing the headline with the inviter's name is
// a progressive enhancement: the generic version is already a complete,
// working page, and a slow or failed lookup (or a bad/expired code) just
// means it stays generic, never a dead end.
export default function InvitePage() {
  const { code } = useParams()
  useSEO({
    title:       "You're Invited — Tamiro",
    description: 'Someone thinks Tamiro could help you focus. See what it is.',
    path:        `/invite/${code}`,
    noindex:     true,
  })

  const [inviterUsername, setInviterUsername] = useState(null)

  useEffect(() => {
    let cancelled = false
    fetch(`${import.meta.env.VITE_BACKEND_URL}/api/invite/${encodeURIComponent(code)}`)
      .then(res => res.ok ? res.json() : null)
      .then(data => { if (!cancelled && data?.valid) setInviterUsername(data.inviterUsername) })
      .catch(() => {}) // a failed lookup just means the generic headline stays — never an error state
    return () => { cancelled = true }
  }, [code])

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <div className="status-page-wrap">
        <div className="status-card">
          <img src="/tamiro-icon-1024.webp" alt="Tamiro" className="invite-icon" />
          <h1 className="status-title">
            {inviterUsername ? `${inviterUsername} invited you to Tamiro` : "You're invited to Tamiro"}
          </h1>
          <p className="status-sub">
            A focus app built for ADHD brains. Every task is a timed session — finish it, earn XP and loot drops.
          </p>
          <a
            href="https://apps.apple.com/app/id6778361410"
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
          <a href="/" className="status-back">See what Tamiro is first →</a>
        </div>
      </div>
    </>
  )
}
