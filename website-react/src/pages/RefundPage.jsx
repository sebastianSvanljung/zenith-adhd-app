import { Link } from 'react-router-dom'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import Footer from '../components/Footer.jsx'
import { useSEO } from '../hooks/useSEO.js'
import { IoReceiptOutline } from 'react-icons/io5'

export default function RefundPage() {
  useSEO({
    title:       'Refund Policy — Tamiro',
    description: 'Tamiro’s refund policy for PRO and ELITE subscriptions.',
    path:        '/refund',
  })

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <main className="legal-main">
        <div className="legal-section">
          <span className="legal-eyebrow"><IoReceiptOutline aria-hidden="true" />Legal</span>
          <h1 className="legal-title">Refund Policy</h1>
          <span className="legal-updated">Effective August 2026</span>
          <div className="legal-body">

            <h2>How purchases work</h2>
            <p>PRO and ELITE subscriptions are currently sold exclusively through the Apple App Store as in-app purchases. Tamiro does not process or store your payment details, and doesn't bill you directly.</p>

            <hr className="legal-divider" />

            <h2>Paid but seeing Free?</h2>
            <p>Check your iPhone's Settings → Profile → Subscriptions. If Apple shows you as subscribed but the app still shows Free, tap Restore purchases in the app. If that doesn't help, contact us and we'll re-link it, no refund needed.</p>

            <hr className="legal-divider" />

            <h2>Requesting a refund</h2>
            <p>If you want your money back, that's handled by Apple, not Tamiro. We have no ability to issue one ourselves.</p>
            <ul>
              <li>Request one at reportaproblem.apple.com</li>
              <li>Or from your iPhone: Settings → Profile → Subscriptions</li>
            </ul>

            <hr className="legal-divider" />

            <h2>What Tamiro can help with</h2>
            <p>Credits cannot be bought with money. They are only earned in the app, for example by completing sessions, opening loot, keeping a streak, reaching skill and focus time milestones, claiming the daily challenge, and prestiging a skill. So there is nothing to refund there. If you're double-charged or hit a billing bug on our end, contact us and we'll investigate and help you get it sorted.</p>

            <hr className="legal-divider" />

            <h2>Changes to this policy</h2>
            <p>As Tamiro adds new in-app purchase options (Android, once in development), this policy will be updated to match.</p>

            <hr className="legal-divider" />

            <p>Questions about refunds? <Link to="/contact">Contact us</Link></p>

          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
