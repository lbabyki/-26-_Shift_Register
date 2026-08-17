import type { ReactNode } from 'react'
import { Navigate } from 'react-router-dom'
import { useAuth } from './useAuth.ts'

export function ProtectedRoute({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth()

  if (loading) {
    return (
      <div className="app-shell">
        <div className="status-screen">
          <div className="status-card">
            <div className="loading-copy">
              <h1>Checking access</h1>
              <p>Waiting for your account session before rendering this page.</p>
              <div className="loading-bar" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (!user) {
    return <Navigate to="/login" replace />
  }

  return <>{children}</>
}
