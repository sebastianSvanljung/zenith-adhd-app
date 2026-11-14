import { useRef } from 'react'
import { SignUp } from '@clerk/clerk-react'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import { useSEO } from '../hooks/useSEO.js'
import { useAuthErrorShake } from '../hooks/useAuthErrorShake.js'
export default function SignupPage() {
  useSEO({ title: 'Sign Up — Tamiro', path: '/signup', noindex: true })
  const authWrapRef = useRef(null)
  useAuthErrorShake(authWrapRef)

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <div className="auth-page-wrap" ref={authWrapRef}>
        <SignUp
          routing="path"
          path="/signup"
          signInUrl="/login"
          afterSignUpUrl="/account"
        />
      </div>
    </>
  )
}
