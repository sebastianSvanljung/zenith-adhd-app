import { useEffect, useRef, useState } from 'react'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import Footer from '../components/Footer.jsx'
import { useSEO } from '../hooks/useSEO.js'
import {
  IoPlayCircleOutline, IoTrendingUpOutline, IoGiftOutline, IoTimeOutline,
  IoFlashOutline, IoMailOutline, IoPeopleOutline, IoTrophyOutline,
} from 'react-icons/io5'

const FEATURES = [
  { Icon: IoPlayCircleOutline, title: 'Session System',      desc: 'Every task is a timed session. Complete it, earn XP and real loot drops.' },
  { Icon: IoTrendingUpOutline, title: 'Skill Mastery',       desc: '12 skills that level up as you work. Prestige at the ceiling for permanent perks — open to every tier.' },
  { Icon: IoGiftOutline, title: 'Loot Drops',          desc: 'Finish a session and roll for a possible credit drop. Rare, Epic, Legendary — real randomness.' },
  { Icon: IoTimeOutline, title: 'Neural Clock',        desc: 'Time-based multipliers that reward your natural focus rhythm and punish late nights.' },
  { Icon: IoPeopleOutline, title: 'Focus Together',    desc: 'See a friend focusing right now, or schedule a session together ahead of time. Free for everyone.' },
  { Icon: IoTrophyOutline, title: 'Weekly Leaderboard', desc: 'Compete with friends or family for the most active days each week. Same odds for every tier.' },
]

const TIERS = [
  {
    id:      'free',
    name:    'FREE',
    period:  '',
    price:  '€0',
    perks: [
      'Unlimited focus sessions',
      'All 12 skills, full progression to level 99',
      'Prestige at level 99 — permanent perks, no paywall',
      'Loot drops — identical odds to every other tier',
      'Every cosmetic theme in the shop',
      'Focus Together — body doubling and scheduled sessions with friends',
      'Rate how a session felt, with a private note',
      'Streak Shield — earned at a 30-day streak, same as every tier',
      '7 days of history · 3 min pause allowance',
    ],
    cta:     'Download free',
    variant: 'free',
  },
  {
    id:      'pro',
    name:    'PRO',
    badge:   'MOST POPULAR',
    price:   '€4.99',
    period:  '/mo',
    perks: [
      'Everything in Free',
      '6 months of history · 8 min pause allowance',
      'Insights — best focus hour, top skill, and a 90-day heatmap',
      'See the patterns in how your sessions feel',
      'CSV export · 5 saved task templates',
    ],
    cta:     'Download the app',
    variant: 'pro',
  },
  {
    id:      'elite',
    name:    'ELITE',
    price:   '€9.99',
    period:  '/mo',
    perks: [
      'Everything in PRO',
      'Full history, forever · 15 min pause allowance',
      'Insights, deepened — a full year, plus a ranked skill breakdown',
      'Deeper pattern tallies, not just the headline',
      'Streak Shield replenishes instantly after use — never earn it twice',
      'Unlimited saved task templates',
    ],
    cta:     'Download the app',
    variant: 'elite',
  },
]

const FAQ = [
  {
    q: "I've tried every productivity app. Why would this one be different?",
    a: "Most apps assume motivation is the problem. Tamiro assumes it isn't — it assumes your brain needs an external feedback loop. Every session gives you XP, skill levels, and a loot drop to roll. The loop runs on completion, not on willpower.",
  },
  {
    q: 'Is Tamiro actually free?',
    a: 'Yes. Free users get unlimited sessions, all 12 skills, loot drops, every cosmetic theme, Focus Together with friends, a Streak Shield earned the same way as every other tier, and the full progression system, Prestige included. PRO and ELITE unlock capacity — longer history, a longer pause allowance, CSV export, and Insights into your own focus patterns — not outcomes. You can hit the ceiling on free.',
  },
  {
    q: 'What happens if I miss a day?',
    a: 'Your streak resets. Your XP, skill levels, and credits stay. Missing a day is a streak problem, not a wipeout. Streak Rescue items in the shop let you protect a streak if that matters to you.',
  },
  {
    q: 'What happens if I quit a session early?',
    a: "You lose the XP and credits for that session. No other penalty. One quit doesn't break your streak — but if quitting becomes the habit, your skill levels will show it.",
  },
  {
    q: 'Does paying give you an actual advantage?',
    a: "No. Every account earns identical XP, loot rates, and skill progression — including Prestige at level 99 and the Streak Shield, both open to every tier the same way. PRO and ELITE add more capacity (history, pause allowance, CSV export), deeper Insights into your own patterns, and ELITE's shield replenishes instantly instead of needing another 30-day streak. Paying buys room to grow and a clearer view of yourself, never an outcome you couldn't reach for free.",
  },
]


function useScrollReveal() {
  const ref = useRef(null)
  useEffect(() => {
    const els = document.querySelectorAll('[data-reveal]')
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('visible')
            observer.unobserve(e.target)
          }
        })
      },
      { threshold: 0.15 }
    )
    els.forEach((el) => observer.observe(el))
    return () => observer.disconnect()
  }, [])
  return ref
}

const SOFTWARE_APPLICATION_SCHEMA = {
  '@context':       'https://schema.org',
  '@type':          'SoftwareApplication',
  name:             'Tamiro',
  applicationCategory: 'ProductivityApplication',
  operatingSystem:  'iOS',
  description:      'Turn daily tasks into XP, loot drops, and real momentum. The gamified productivity system built for how your brain actually works.',
  url:              'https://tamiroapp.org',
  offers: [
    { '@type': 'Offer', name: 'Free',  price: '0',    priceCurrency: 'EUR' },
    { '@type': 'Offer', name: 'Pro',   price: '4.99', priceCurrency: 'EUR' },
    { '@type': 'Offer', name: 'Elite', price: '9.99', priceCurrency: 'EUR' },
  ],
}

const FAQ_SCHEMA = {
  '@context': 'https://schema.org',
  '@type':    'FAQPage',
  mainEntity: FAQ.map(item => ({
    '@type': 'Question',
    name:    item.q,
    acceptedAnswer: { '@type': 'Answer', text: item.a },
  })),
}

export default function HomePage() {
  useScrollReveal()
  useSEO({
    title:       'Tamiro — Your Brain Has a Skill Tree',
    description: 'A focus app for ADHD brains. Time the task, finish it, and watch your skills level up.',
    path:        '/',
  })

  const [email, setEmail]             = useState('')
  const [subscribeStatus, setStatus]  = useState('idle') // idle | loading | success | error

  async function handleSubscribe(e) {
    e.preventDefault()
    setStatus('loading')
    try {
      const res = await fetch(`${import.meta.env.VITE_BACKEND_URL}/email-subscribe`, {
        method:  'POST',
        headers: { 'Content-Type': 'application/json' },
        body:    JSON.stringify({ email }),
      })
      if (!res.ok) throw new Error('Failed')
      setStatus('success')
      setEmail('')
    } catch {
      setStatus('error')
    }
  }

  return (
    <>
      <script type="application/ld+json">{JSON.stringify(SOFTWARE_APPLICATION_SCHEMA)}</script>
      <script type="application/ld+json">{JSON.stringify(FAQ_SCHEMA)}</script>
      <SolarBackdrop />
      <Nav />

      {/* Hero */}
      <section className="section hero-section">
        <div className="section-inner hero-inner">
          <div className="hero-content">
            <span className="eyebrow hero-anim hero-anim--1"><IoFlashOutline aria-hidden="true" />GAMIFIED PRODUCTIVITY</span>
            <h1 className="hero-headline hero-anim hero-anim--2">Your Brain Has<br />a Skill Tree.</h1>
            <p className="hero-sub hero-anim hero-anim--3">Built for Anti-Productivity & ADHD brains, not willpower. Every task is a timed session — finish it, earn XP and loot drops.</p>
            <div className="hero-cta-row hero-anim hero-anim--4">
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
              <a className="btn btn--ghost" href="#features">See how it works</a>
            </div>
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="section features-section" id="features">
        <div className="section-inner">
          <h2 className="section-headline" data-reveal data-delay="1">Six Mechanics.<br />One System.</h2>
          <div className="features-grid">
            {FEATURES.map((f, i) => (
              <div className="feature-card" key={f.title} data-reveal data-delay={i + 1}>
                <span className="feature-icon"><f.Icon aria-hidden="true" /></span>
                <h3 className="feature-title">{f.title}</h3>
                <p className="feature-desc">{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Pricing ── */}
      <section className="section pricing-section" id="pricing">
        <div className="section-inner">
          <h2 className="section-headline" data-reveal data-delay="1">Free works. Paying buys room to grow.</h2>
          <p className="section-sub" data-reveal data-delay="2">
            Every tier earns the same XP and rolls loot at the same odds. Paying buys capacity and depth — not an outcome you couldn't reach for free.
          </p>
          <div className="pricing-grid">
            {TIERS.map((tier, i) => (
              <div
                key={tier.id}
                className={
                  'pricing-card'
                  + (tier.variant === 'pro'   ? ' pricing-card--pro'   : '')
                  + (tier.variant === 'elite' ? ' pricing-card--elite' : '')
                }
                data-reveal
                data-delay={i + 1}
              >
                {tier.badge && <span className="pricing-badge">{tier.badge}</span>}
                <span className="pricing-tier">{tier.name}</span>
                <div className="pricing-price">
                  {tier.price}
                  {tier.period && <span className="pricing-period">{tier.period}</span>}
                </div>
                <ul className="pricing-perks">
                  {tier.perks.map(perk => <li key={perk}>{perk}</li>)}
                </ul>
                <a
                  href="https://apps.apple.com/app/id6778361410"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`pricing-btn pricing-btn--${tier.variant}`}
                >
                  {tier.cta}
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FAQ ── */}
      <section className="section faq-section" id="faq">
        <div className="section-inner">
          <h2 className="section-headline" data-reveal data-delay="1">Common questions</h2>
          <div className="faq-list">
            {FAQ.map((item, i) => (
              <details key={i} className="faq-item">
                <summary className="faq-q">{item.q}</summary>
                <p className="faq-a">{item.a}</p>
              </details>
            ))}
          </div>
        </div>
      </section>

      {/* ── Subscribe ── */}
      <section className="section subscribe-section">
        <div className="section-inner">
          <span className="eyebrow eyebrow--plain" data-reveal><IoMailOutline aria-hidden="true" />Stay in the loop</span>
          <h2 className="section-headline" data-reveal data-delay="1">Subscribe to our email</h2>
          <p className="section-sub" data-reveal data-delay="2">
            Occasional updates on new features and releases. Unsubscribe anytime.
          </p>
          <form className="subscribe-form" data-reveal data-delay="3" onSubmit={handleSubscribe}>
            {subscribeStatus === 'success' ? (
              <span className="subscribe-success">You're on the list.</span>
            ) : (
              <>
                <input
                  type="email"
                  required
                  placeholder="you@example.com"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  className="subscribe-input"
                  aria-label="Email address"
                />
                <button type="submit" className="btn btn--primary subscribe-btn" disabled={subscribeStatus === 'loading'}>
                  {subscribeStatus === 'loading' ? 'Sending…' : 'Subscribe!'}
                </button>
              </>
            )}
            {subscribeStatus === 'error' && <span className="subscribe-error">Something went wrong. Try again.</span>}
          </form>
        </div>
      </section>

      <Footer />
    </>
  )
}
