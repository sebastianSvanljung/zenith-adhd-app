import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { ClerkProvider } from '@clerk/clerk-react'
import App from './App.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { reportClientError } from './services/reportClientError.js'
import { rememberFoldProgress } from './utils/rememberFoldProgress.js'
import './styles/global.css'

const PUBLISHABLE_KEY = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY

if (!PUBLISHABLE_KEY) {
  throw new Error('Missing VITE_CLERK_PUBLISHABLE_KEY in .env')
}

// Catches errors escaping everywhere a React error boundary can't see —
// event handlers, async callbacks, promise rejections.
window.addEventListener('error', (event) => {
  reportClientError({
    message: event.message,
    stack:   event.error?.stack,
    screen:  'window_error',
  })
})
window.addEventListener('unhandledrejection', (event) => {
  reportClientError({
    message: event.reason?.message ?? String(event.reason),
    stack:   event.reason?.stack,
    screen:  'unhandled_rejection',
  })
})

rememberFoldProgress()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary>
      <ClerkProvider
        publishableKey={PUBLISHABLE_KEY}
        appearance={{
          variables: {
            colorPrimary:                '#22d3ee',
            colorTextOnPrimaryBackground: '#030712',
            colorBackground:             '#1a1245',
            colorInputBackground:        'rgba(255, 255, 255, 0.06)',
            colorInputText:              '#ffffff',
            colorText:                   '#ffffff',
            colorTextSecondary:          'rgba(255, 255, 255, 0.78)',
            colorNeutral:                '#ffffff',
            colorDanger:                 '#fca5a5',
            borderRadius:                '10px',
            fontFamily:                  '"Inter", sans-serif',
          },
          elements: {
            card: {
              background: 'linear-gradient(165deg, rgba(12, 13, 47, 0.92) 0%, rgba(44, 25, 97, 0.9) 100%)',
              border:     '1px solid rgba(93, 107, 179, 0.4)',
              boxShadow:  '0 24px 70px rgba(12, 13, 47, 0.55), 0 0 60px rgba(82, 170, 154, 0.12)',
            },
            formFieldInput:        'tamiro-auth-input',
            otpCodeFieldInput:     'tamiro-auth-input',
            formFieldErrorText:    'tamiro-auth-error',
            otpCodeFieldErrorText: 'tamiro-auth-error',
          },
        }}
        localization={{
          unstable__errors: {
            form_code_incorrect:       'Try again',
            form_identifier_not_found: 'Try again',
            form_param_format_invalid: 'Try again',
          },
        }}
      >
        <BrowserRouter>
          <App />
        </BrowserRouter>
      </ClerkProvider>
    </ErrorBoundary>
  </StrictMode>,
)
