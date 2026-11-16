export function rememberFoldProgress() {
  const running = document
    .getAnimations()
    .find((animation) => animation.effect?.target?.classList?.contains('fold-word'))

  if (!running || running.startTime === null) return

  const elapsed = document.timeline.currentTime - running.startTime
  document.documentElement.style.setProperty('--fold-elapsed', `${Math.round(elapsed)}ms`)
}
