import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth, useClerk } from '@clerk/clerk-react'
import { IoWarningOutline } from 'react-icons/io5'

const SUPPORT_EMAIL = 'contact@tamiroapp.org'

function failureKindFor(status, errorCode) {
  if (status === 401) return 'signedOut'
  if (errorCode === 'DELETE_INCOMPLETE') return 'incomplete'
  return 'failed'
}

function FailureMessage({ failure, email }) {
  const fromAddress = email ? ` from ${email}` : ''

  if (failure.kind === 'needsTick') {
    return <>Tick the box first, so you know the subscription keeps running.</>
  }
  if (failure.kind === 'network') {
    return <>We couldn’t reach the server. Check your connection and try once more.</>
  }
  if (failure.kind === 'signedOut') {
    return <>Your sign-in expired. <Link to="/login">Sign in again</Link>, then retry.</>
  }
  if (failure.kind === 'incomplete') {
    return (
      <>
        Your login is already removed, but we couldn’t finish clearing your data. Email {SUPPORT_EMAIL}
        {fromAddress} and we’ll finish it by hand.
      </>
    )
  }
  return (
    <>
      Nothing was deleted. Try once more. If it keeps failing, email {SUPPORT_EMAIL}
      {fromAddress} and we’ll do it for you.
    </>
  )
}

export default function DeleteAccountSection({ email, plan, onDeleted }) {
  const { getToken } = useAuth()
  const { signOut } = useClerk()

  const [step, setStep] = useState('resting')
  const [understood, setUnderstood] = useState(false)
  const [failure, setFailure] = useState(null)

  const triggerRef = useRef(null)
  const leadRef = useRef(null)
  const returnFocusToTrigger = useRef(false)

  const isPaid = plan === 'paid'
  const mayBePaid = plan === 'unknown'
  const mustTickFirst = isPaid && !understood
  const deleting = step === 'deleting'

  useEffect(() => {
    if (step === 'confirming') leadRef.current?.focus()
    if (step === 'resting' && returnFocusToTrigger.current) {
      triggerRef.current?.focus()
      returnFocusToTrigger.current = false
    }
  }, [step])

  function openConfirm() {
    setFailure(null)
    setStep('confirming')
  }

  function closeConfirm() {
    returnFocusToTrigger.current = true
    setUnderstood(false)
    setFailure(null)
    setStep('resting')
  }

  function handleKeyDown(event) {
    if (event.key === 'Escape' && step === 'confirming') closeConfirm()
  }

  async function handleDelete() {
    if (mustTickFirst) {
      setFailure({ kind: 'needsTick' })
      return
    }

    setFailure(null)
    setStep('deleting')

    let response
    try {
      const token = await getToken()
      response = await fetch(`${import.meta.env.VITE_BACKEND_URL}/user/account`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      })
    } catch {
      setFailure({ kind: 'network' })
      setStep('confirming')
      return
    }

    if (!response.ok) {
      const body = await response.json().catch(() => ({}))
      setFailure({ kind: failureKindFor(response.status, body.error) })
      setStep('confirming')
      return
    }

    onDeleted(isPaid || mayBePaid)
    await signOut().catch(() => {})
  }

  const leadText = email ? `Delete the account for ${email}?` : 'Delete your account?'

  return (
    <section className="acc-panel acc-panel--danger" aria-labelledby="acc-delete-title">
      <h2 id="acc-delete-title" className="acc-delete-title">Delete account</h2>

      {step === 'resting' ? (
        <>
          <p className="acc-copy">Removes your login and your Tamiro data. There’s no undo.</p>
          <button
            ref={triggerRef}
            type="button"
            className="acc-btn acc-btn--danger-outline"
            onClick={openConfirm}
          >
            Delete my account…
          </button>
        </>
      ) : (
        <div
          className="acc-confirm"
          role="group"
          aria-labelledby="acc-confirm-lead"
          aria-busy={deleting}
          onKeyDown={handleKeyDown}
        >
          <p id="acc-confirm-lead" ref={leadRef} tabIndex={-1} className="acc-confirm-lead">
            {leadText}
          </p>

          <p className="acc-confirm-body">
            This permanently deletes your login and your Tamiro data: progress, tasks, friends and
            settings. It can’t be undone.
          </p>

          <p className="acc-meta">
            Backups roll over within 30 days. More in the <Link to="/privacy">Privacy Policy</Link>.
          </p>

          {isPaid && (
            <div className="acc-callout">
              <strong>Your subscription stays active</strong>
              <p>
                Deleting your account does not cancel it. Cancel it first in iPhone Settings, then
                Subscriptions, or Apple keeps billing you.
              </p>
            </div>
          )}

          {mayBePaid && (
            <div className="acc-callout">
              <strong>Subscribed through the App Store?</strong>
              <p>
                Cancel it first in iPhone Settings, then Subscriptions. Deleting your account does
                not cancel it.
              </p>
            </div>
          )}

          {isPaid && (
            <label className="acc-check">
              <input
                type="checkbox"
                checked={understood}
                onChange={(event) => setUnderstood(event.target.checked)}
                disabled={deleting}
              />
              <span>I understand Apple keeps billing me until I cancel.</span>
            </label>
          )}

          {failure && (
            <p className="acc-failure" role="alert">
              <IoWarningOutline aria-hidden="true" />
              <span><FailureMessage failure={failure} email={email} /></span>
            </p>
          )}

          {deleting && (
            <p className="acc-status" role="status">Deleting your account. This can take a few seconds.</p>
          )}

          <div className="acc-confirm-actions">
            <button
              type="button"
              className="acc-btn acc-btn--ghost"
              onClick={closeConfirm}
              disabled={deleting}
            >
              Keep my account
            </button>
            <button
              type="button"
              className={`acc-btn acc-btn--danger-solid${mustTickFirst ? ' acc-btn--await' : ''}`}
              onClick={handleDelete}
              disabled={deleting}
              aria-disabled={mustTickFirst || undefined}
            >
              {deleting ? 'Deleting…' : 'Delete my account'}
            </button>
          </div>
        </div>
      )}
    </section>
  )
}
