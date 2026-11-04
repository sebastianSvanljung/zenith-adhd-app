import { useEffect, useState, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '@clerk/clerk-react'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import { useSEO } from '../hooks/useSEO.js'
import { IoKeyOutline } from 'react-icons/io5'

const TIERS = ['FREE', 'PRO', 'ELITE']

const TIER_CLS = {
  FREE:  'adm-tier--free',
  PRO:   'adm-tier--pro',
  ELITE: 'adm-tier--elite',
  ADMIN: 'adm-tier--admin',
}

export default function AdminPage() {
  useSEO({ title: 'Admin — Tamiro', path: window.location.pathname, noindex: true })

  const { getToken, isLoaded, isSignedIn } = useAuth()
  const navigate = useNavigate()

  const [users,   setUsers]   = useState([])
  const [search,  setSearch]  = useState('')
  const [loading, setLoading] = useState(true)
  const [toast,   setToast]   = useState(null)
  const [pending, setPending] = useState(null)
  const [banReason, setBanReason] = useState('')

  // Redirect signed-out users before making any requests
  useEffect(() => {
    if (isLoaded && !isSignedIn) navigate('/login')
  }, [isLoaded, isSignedIn, navigate])

  const fetchUsers = useCallback(async (query = '') => {
    setLoading(true)
    try {
      const token = await getToken()
      const url   = `${import.meta.env.VITE_BACKEND_URL}/admin/users${query ? `?search=${encodeURIComponent(query)}` : ''}`
      const res   = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      })
      if (res.status === 401) { navigate('/login'); return }
      if (res.status === 403) { navigate('/'); return }
      if (!res.ok) throw new Error()
      setUsers(await res.json())
    } catch {
      showToast('Failed to load users.', 'error')
    } finally {
      setLoading(false)
    }
  }, [getToken, navigate])

  useEffect(() => { Promise.resolve().then(() => fetchUsers()) }, [fetchUsers])

  useEffect(() => {
    const debounceTimer = setTimeout(() => fetchUsers(search), 350)
    return () => clearTimeout(debounceTimer)
  }, [search, fetchUsers])

  function showToast(msg, type = 'ok') {
    setToast({ msg, type })
    setTimeout(() => setToast(null), 3000)
  }

  async function toggleBan(externalId, username, currentlyBanned) {
    const key = `${externalId}-ban`
    setPending(key)
    try {
      const token = await getToken()
      const res   = await fetch(`${import.meta.env.VITE_BACKEND_URL}/admin/ban-user`, {
        method:  'POST',
        headers: {
          Authorization:  `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          externalId,
          ban:    !currentlyBanned,
          reason: !currentlyBanned ? (banReason.trim() || 'Banned by admin.') : null,
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setUsers(prev => prev.map(user =>
        user.external_id === externalId ? { ...user, is_banned: data.is_banned } : user
      ))
      showToast(`${username} ${data.is_banned ? 'banned' : 'unbanned'}`, data.is_banned ? 'error' : 'ok')
      setBanReason('')
    } catch (error) {
      showToast(error.message || 'Failed to update ban.', 'error')
    } finally {
      setPending(null)
    }
  }

  async function grantTier(externalId, username, tier) {
    const key = `${externalId}-${tier}`
    setPending(key)
    try {
      const token = await getToken()
      const res   = await fetch(`${import.meta.env.VITE_BACKEND_URL}/admin/grant-tier`, {
        method:  'POST',
        headers: {
          Authorization:  `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ externalId, tier }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error)
      setUsers(prev => prev.map(user =>
        user.external_id === externalId ? { ...user, role: data.role, account_tier: data.tier } : user
      ))
      showToast(`${username} → ${tier}`, 'ok')
    } catch (error) {
      showToast(error.message || 'Failed to update tier.', 'error')
    } finally {
      setPending(null)
    }
  }

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <main className="legal-main">
        <div className="adm-page">

          <div className="adm-header">
            <span className="legal-eyebrow"><IoKeyOutline aria-hidden="true" />Admin</span>
            <h1 className="legal-title">User Management</h1>
          </div>

          <div className="adm-controls">
            <input
              className="adm-search"
              type="search"
              placeholder="Search by username or email…"
              value={search}
              onChange={event => setSearch(event.target.value)}
            />
            <input
              className="adm-search"
              type="text"
              placeholder="Ban reason (optional)…"
              value={banReason}
              onChange={event => setBanReason(event.target.value)}
            />
          </div>

          {loading ? (
            <p className="adm-state">Loading users…</p>
          ) : users.length === 0 ? (
            <p className="adm-state">No users found.</p>
          ) : (
            <div className="adm-table-wrap">
              <table className="adm-table">
                <thead>
                  <tr>
                    <th>Username</th>
                    <th>Email</th>
                    <th>Tier</th>
                    <th>Level</th>
                    <th>Total XP</th>
                    <th>Grant Tier</th>
                    <th>Ban</th>
                  </tr>
                </thead>
                <tbody>
                  {users.map(user => (
                    <tr key={user.external_id}>
                      <td className="adm-username">{user.username}</td>
                      <td className="adm-email">{user.email_address}</td>
                      <td>
                        <span className={`adm-tier-chip ${TIER_CLS[user.role] ?? TIER_CLS.FREE}`}>
                          {user.role}
                        </span>
                        {user.is_admin && (
                          <span className="adm-tier-chip adm-tier--admin" style={{ marginLeft: '4px' }}>ADMIN</span>
                        )}
                      </td>
                      <td>{user.level}</td>
                      <td>{(user.total_xp ?? 0).toLocaleString()}</td>
                      <td>
                        {user.is_admin ? (
                          <span className="adm-protected">—</span>
                        ) : (
                          <div className="adm-tier-btns">
                            {TIERS.map(tier => (
                              <button
                                key={tier}
                                className={`adm-tier-btn adm-tier-btn--${tier.toLowerCase()}${user.role === tier ? ' active' : ''}`}
                                disabled={user.role === tier || pending === `${user.external_id}-${tier}`}
                                onClick={() => grantTier(user.external_id, user.username, tier)}
                              >
                                {tier}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        {user.is_admin ? (
                          <span className="adm-protected">—</span>
                        ) : (
                          <button
                            className={`adm-ban-btn${user.is_banned ? ' adm-ban-btn--unban' : ''}`}
                            disabled={pending === `${user.external_id}-ban`}
                            onClick={() => toggleBan(user.external_id, user.username, user.is_banned)}
                          >
                            {user.is_banned ? 'Unban' : 'Ban'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <p className="adm-count">{users.length} user{users.length !== 1 ? 's' : ''}</p>
        </div>
      </main>

      {toast && (
        <div className={`adm-toast adm-toast--${toast.type}`}>
          {toast.msg}
        </div>
      )}
    </>
  )
}
