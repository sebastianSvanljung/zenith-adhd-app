import { Link } from 'react-router-dom'
import { useAuth, useUser } from '@clerk/clerk-react'

export default function Nav() {
  const { isSignedIn } = useAuth()
  const { user } = useUser()

  const initials = user
    ? ((user.firstName?.[0] ?? '') + (user.lastName?.[0] ?? '')).toUpperCase() || '?'
    : '?'

  return (
    <nav className="site-nav">
      <div className="nav-inner">
        <Link to="/" className="nav-logo">
          <img src="/tamiro-icon-1024.webp" alt="Tamiro" className="nav-logo-img" />
          TAMIRO
        </Link>
        <div className="nav-right">
          <a href="/#pricing" className="nav-link nav-link--always">Pricing</a>
          { isSignedIn ? (
            <>
              <Link to="/account" className="nav-link">My Account</Link>
              <Link to="/account" className="nav-avatar" aria-label="Account">
                {user?.imageUrl
                  ? <img src={user.imageUrl} alt="avatar" />
                  : <span className="nav-avatar-initials">{initials}</span>
                }
              </Link>
            </>
          ) : (
            <Link to="/signup" className="nav-cta">Get Started</Link>
          )}
        </div>
      </div>
    </nav>
  )
}
