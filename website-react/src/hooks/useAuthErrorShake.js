import { useEffect } from 'react'

const ERROR_CLASS = 'tamiro-auth-error'
const SHAKE_CLASS = 'auth-shake'

function findInputsNear(errorElement) {
  let container = errorElement.parentElement
  while (container) {
    const inputs = container.querySelectorAll('input')
    if (inputs.length > 0) return inputs
    container = container.parentElement
  }
  return []
}

function shakeInput(input) {
  input.classList.remove(SHAKE_CLASS)
  void input.offsetWidth
  input.classList.add(SHAKE_CLASS)
}

function errorElementsIn(node) {
  if (node.nodeType !== Node.ELEMENT_NODE) return []
  const found = [...node.querySelectorAll(`.${ERROR_CLASS}`)]
  if (node.matches(`.${ERROR_CLASS}`)) found.push(node)
  return found
}

function errorElementContaining(node) {
  const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement
  return element ? element.closest(`.${ERROR_CLASS}`) : null
}

export function useAuthErrorShake(containerRef) {
  useEffect(() => {
    const container = containerRef.current
    if (!container) return undefined

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')

    const observer = new MutationObserver((records) => {
      if (reduceMotion.matches) return

      const changedErrors = new Set()
      records.forEach((record) => {
        record.addedNodes.forEach((node) => {
          errorElementsIn(node).forEach((errorElement) => changedErrors.add(errorElement))
        })
        const errorAroundChange = errorElementContaining(record.target)
        if (errorAroundChange) changedErrors.add(errorAroundChange)
      })

      changedErrors.forEach((errorElement) => {
        findInputsNear(errorElement).forEach(shakeInput)
      })
    })

    observer.observe(container, { childList: true, subtree: true, characterData: true })
    return () => observer.disconnect()
  }, [containerRef])
}
