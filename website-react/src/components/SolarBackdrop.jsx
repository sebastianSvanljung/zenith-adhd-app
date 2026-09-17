import { useEffect, useRef } from 'react'
import { useSolarPhase } from '../hooks/useSolarPhase.js'

export default function SolarBackdrop() {
  const phase = useSolarPhase()
  const starsRef = useRef(null)

  useEffect(() => {
    document.body.className = `phase-${phase}`
    return () => { document.body.className = '' }
  }, [phase])

  useEffect(() => {
    if (phase !== 'night' || !starsRef.current) return
    const el = starsRef.current
    el.innerHTML = ''
    for (let i = 0; i < 60; i++) {
      const star = document.createElement('span')
      star.className = 'star'
      star.style.left           = ((i * 37) % 100) + '%'
      star.style.top            = ((i * 53) % 90)  + '%'
      star.style.width          = (1 + ((i * 7) % 3)) + 'px'
      star.style.height         = star.style.width
      star.style.animationDelay = ((i * 0.37) % 4) + 's'
      el.appendChild(star)
    }
  }, [phase])

  return (
    <div className="solar-backdrop" aria-hidden="true">
      {phase !== 'night' && (
        <div className={`sun sun-${phase}`} />
      )}
      <div className="backdrop-night" style={{ display: phase === 'night' ? 'block' : 'none' }}>
        <div className="moon" />
        <div className="stars" ref={starsRef} />
      </div>
    </div>
  )
}
