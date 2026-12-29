import { Component, type ReactNode } from 'react'

interface Props {
  children: ReactNode
  label?: string
}

interface State {
  failed: boolean
}

/** Catches render crashes (e.g., WebGL context loss) with a branded fallback. */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { failed: false }

  static getDerivedStateFromError(): State {
    return { failed: true }
  }

  componentDidCatch(error: unknown) {
    console.error('[VEXORA] render error:', error)
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="webgl-fallback">
          <span className="mono">VIEWPORT ERROR</span>
          <p>The 3D view crashed — try reloading or switching models.</p>
          <button className="mini-btn" onClick={() => this.setState({ failed: false })}>
            RETRY
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

/** Returns false when WebGL2 is unavailable (integrated/blocked GPUs). */
export function webgl2Available(): boolean {
  try {
    const c = document.createElement('canvas')
    return Boolean(c.getContext('webgl2'))
  } catch {
    return false
  }
}
