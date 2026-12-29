import { useEffect, useRef, useState, type ReactNode } from 'react'

type RevealProps = {
  children: ReactNode
  className?: string
  delay?: number
}

/** Scroll-triggered reveal. Plain scroll listener + rect check — works with
 *  any smooth-scroll library and can't be skipped by fast scrolls. */
export function Reveal({ children, className, delay = 0 }: RevealProps) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    const el = ref.current
    if (!el) return

    const check = () => {
      // Reveal once the element's top reaches the lower viewport — including
      // elements already scrolled past (fast-scroll skip safety).
      if (el.getBoundingClientRect().top < window.innerHeight * 0.95) {
        setVisible(true)
        window.removeEventListener('scroll', check)
        window.removeEventListener('resize', check)
      }
    }

    check()
    window.addEventListener('scroll', check, { passive: true })
    window.addEventListener('resize', check)
    return () => {
      window.removeEventListener('scroll', check)
      window.removeEventListener('resize', check)
    }
  }, [])

  return (
    <div
      ref={ref}
      className={`${className ?? ''} reveal${visible ? ' reveal--in' : ''}`.trim()}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  )
}
