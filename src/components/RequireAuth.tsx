import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'

/** Gates protected routes behind an authenticated Supabase session. */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { user, loading, configured } = useAuth()

  if (!configured || loading) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-mark" />
        <span className="mono">VEXORA / SECURE SESSION</span>
      </div>
    )
  }

  if (!user) return <Navigate to="/auth" replace />

  return <>{children}</>
}
