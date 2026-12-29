import { useEffect, useState } from "react"

const JITTER = 8
const ALWAYS_VISIBLE_ABOVE = 80

/** True while the page scrolls down, false again on scroll up or near the top. */
export function useHideOnScroll() {
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    let last = window.scrollY
    function onScroll() {
      const y = window.scrollY
      if (Math.abs(y - last) < JITTER) return
      setHidden(y > last && y > ALWAYS_VISIBLE_ABOVE)
      last = y
    }
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  return hidden
}
