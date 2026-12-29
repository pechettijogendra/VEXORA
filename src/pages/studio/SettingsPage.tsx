import { useAuth } from '../../hooks/useAuth'

export function SettingsPage() {
  const { user, signOut } = useAuth()

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">PREFERENCES</p>
          <h1>Settings</h1>
        </div>
      </header>

      <div className="settings-card">
        <div className="settings-row">
          <div>
            <h3>Session</h3>
            <p className="mono">{user?.email}</p>
          </div>
          <button className="mini-btn danger" onClick={signOut}>
            SIGN OUT
          </button>
        </div>

        <div className="settings-row">
          <div>
            <h3>Theme</h3>
            <p>VEXORA dark-light system is fixed in this release.</p>
          </div>
          <span className="mono settings-badge">DEFAULT</span>
        </div>

        <div className="settings-row">
          <div>
            <h3>Rendering quality</h3>
            <p>Adaptive quality for integrated GPUs — coming soon.</p>
          </div>
          <span className="mono settings-badge">AUTO</span>
        </div>

        <div className="settings-row">
          <div>
            <h3>Data</h3>
            <p>Your projects are stored privately in Supabase with row-level security.</p>
          </div>
          <span className="mono settings-badge">RLS</span>
        </div>
      </div>
    </div>
  )
}
