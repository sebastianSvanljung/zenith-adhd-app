import { useRef } from 'react'
import { SignIn } from '@clerk/clerk-react'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import { useSEO } from '../hooks/useSEO.js'
import { useAuthErrorShake } from '../hooks/useAuthErrorShake.js'
export default function LoginPage() {
  useSEO({ title: 'Log In — Tamiro', path: '/login', noindex: true })
  const authWrapRef = useRef(null)
  useAuthErrorShake(authWrapRef)

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <div className="auth-page-wrap" ref={authWrapRef}>
        <SignIn
          routing="path"
          path="/login"
          signUpUrl="/signup"
          afterSignInUrl="/account"
        />
      </div>
    </>
  )
}
