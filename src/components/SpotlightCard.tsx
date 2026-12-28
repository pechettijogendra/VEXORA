import { useRef, type ReactNode, type MouseEvent } from 'react'

type SpotlightCardProps = {
  children: ReactNode
  className?: string
}

/** Card with a cursor-tracking lime spotlight (React Bits style). */
export function SpotlightCard({ children, className = '' }: SpotlightCardProps) {
  const ref = useRef<HTMLDivElement>(null)

  const onMove = (e: MouseEvent<HTMLDivElement>) => {
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    el.style.setProperty('--mx', `${e.clientX - rect.left}px`)
    el.style.setProperty('--my', `${e.clientY - rect.top}px`)
  }

  return (
    <div
      ref={ref}
      className={`spotlight-card ${className}`}
      onMouseMove={onMove}
    >
      {children}
    </div>
  )
}
