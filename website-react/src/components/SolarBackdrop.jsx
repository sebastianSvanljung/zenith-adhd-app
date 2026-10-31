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
    const starsContainer = starsRef.current
    starsContainer.innerHTML = ''
    for (let starIndex = 0; starIndex < 60; starIndex++) {
      const star = document.createElement('span')
      star.className = 'star'
      star.style.left           = ((starIndex * 37) % 100) + '%'
      star.style.top            = ((starIndex * 53) % 90)  + '%'
      star.style.width          = (1 + ((starIndex * 7) % 3)) + 'px'
      star.style.height         = star.style.width
      star.style.animationDelay = ((starIndex * 0.37) % 4) + 's'
      starsContainer.appendChild(star)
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
