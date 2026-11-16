import { useEffect } from 'react'

export function useShuffleReveal() {
  useEffect(() => {
    const headlines = document.querySelectorAll('[data-shuffle]')
    if (headlines.length === 0 || !('IntersectionObserver' in window)) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined

    document.documentElement.classList.add('motion-armed')

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          entry.target.setAttribute('data-shuffled', 'true')
          observer.unobserve(entry.target)
        })
      },
      { threshold: 0.5, rootMargin: '0px 0px -8% 0px' },
    )
    headlines.forEach((headline) => observer.observe(headline))

    return () => {
      observer.disconnect()
      document.documentElement.classList.remove('motion-armed')
    }
  }, [])
}
