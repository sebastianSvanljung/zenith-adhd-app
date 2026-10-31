import { useEffect } from 'react'
import SolarBackdrop from '../components/SolarBackdrop.jsx'
import Nav from '../components/Nav.jsx'
import Footer from '../components/Footer.jsx'
import { CHANGELOG } from '../data/changelog.js'
import { useSEO } from '../hooks/useSEO.js'
import { IoTerminalOutline } from 'react-icons/io5'

const TYPE_META = {
  new:     { label: 'NEW',     cls: 'rn-chip--new'     },
  fix:     { label: 'FIX',     cls: 'rn-chip--fix'     },
  change:  { label: 'CHANGE',  cls: 'rn-chip--change'  },
  removed: { label: 'REMOVED', cls: 'rn-chip--removed' },
}

export default function ReleaseNotesPage() {
  useSEO({
    title:       'Release Notes — Tamiro',
    description: 'What changed in the latest Tamiro updates — new features, fixes, and improvements.',
    path:        '/release-notes',
  })

  useEffect(() => {
    localStorage.setItem('zenith_rn_seen', CHANGELOG[0].version)
  }, [])

  return (
    <>
      <SolarBackdrop />
      <Nav />
      <main className="legal-main">
        <div className="legal-section">
          <span className="legal-eyebrow"><IoTerminalOutline aria-hidden="true" />System Log</span>
          <h1 className="legal-title">Release Notes</h1>
          <span className="legal-updated">Current version: {CHANGELOG[0].version}</span>

          <div className="rn-feed">
            {CHANGELOG.map((release, releaseIndex) => (
              <div key={release.version} className="rn-block">
                <div className="rn-block-header">
                  <div className="rn-version-row">
                    <span className="rn-version">v{release.version}</span>
                    {releaseIndex === 0 && <span className="rn-latest-badge">LATEST</span>}
                  </div>
                  <span className="rn-date">{release.date}</span>
                  <span className="rn-release-title">{release.title}</span>
                  {release.description && (
                    <p className="rn-description">{release.description}</p>
                  )}
                </div>
                <ul className="rn-entry-list">
                  {release.entries.map((entry, entryIndex) => {
                    const meta = TYPE_META[entry.type] ?? TYPE_META.change
                    return (
                      <li key={entryIndex} className="rn-entry">
                        <span className={`rn-chip ${meta.cls}`}>{meta.label}</span>
                        <span className="rn-entry-text">{entry.text}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </main>
      <Footer />
    </>
  )
}
