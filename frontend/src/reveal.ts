import { useEffect, type RefObject } from 'react'

// The mocks' entrance on scroll (PATTERN-001): each `.on-scroll` inside `root` gets `.in` when it enters the screen.
// Without IntersectionObserver (old browsers, tests) everything is shown at once. `key` re-runs it when the content changes.
export function useReveal(root: RefObject<HTMLElement | null>, key: unknown) {
  useEffect(() => {
    const items = root.current?.querySelectorAll('.on-scroll:not(.in)') ?? []
    if (typeof IntersectionObserver === 'undefined') {
      items.forEach((el) => el.classList.add('in'))
      return
    }
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in')
            io.unobserve(e.target)
          }
        }),
      { threshold: 0.1 },
    )
    items.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [root, key])
}
