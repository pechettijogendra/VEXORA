import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { getProfile, listProjects, deleteOwnAccount } from '../../lib/db'
import { clearPersistedConfig } from '../../store/configStore'
import { rateLimit } from '../../lib/rateLimit'
import { Modal } from '../../components/Modal'

export function SettingsPage() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [confirmText, setConfirmText] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState('')

  const handleSignOut = () => {
    clearPersistedConfig()
    signOut()
    navigate('/')
  }

  const exportData = async () => {
    if (!user) return
    setExporting(true)
    try {
      const [profile, projects] = await Promise.all([
        getProfile(user.id),
        listProjects(user.id),
      ])
      const localRaw = localStorage.getItem('vexora-config')
      const payload = {
        exportedAt: new Date().toISOString(),
        account: { id: user.id, email: user.email },
        profile,
        projects,
        localConfig: localRaw ? JSON.parse(localRaw) : null,
      }
      const blob = new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `vexora-export-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
    } catch {
      setError('Export failed — try again')
    } finally {
      setExporting(false)
    }
  }

  const deleteAccount = async () => {
    if (!user) return
    if (confirmText !== 'DELETE') return
    if (!rateLimit(`account-delete-${user.id}`, 3, 60_000)) {
      setError('Too many attempts — please wait')
      return
    }
    setDeleting(true)
    setError('')
    try {
      await deleteOwnAccount()
      clearPersistedConfig()
      await signOut()
      navigate('/', { replace: true })
    } catch {
      setError('Could not delete account — try again or contact support')
      setDeleting(false)
      setConfirmDelete(false)
    }
  }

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
          <button className="mini-btn danger" onClick={handleSignOut}>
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
            <h3>Your data</h3>
            <p>
              Download a JSON export of your profile, projects and local
              configuration. Stored privately with row-level security.
            </p>
          </div>
          <button
            className="mini-btn"
            onClick={exportData}
            disabled={exporting}
          >
            {exporting ? 'EXPORTING…' : 'EXPORT'}
          </button>
        </div>

        <div className="settings-row">
          <div>
            <h3>Danger zone</h3>
            <p>
              Permanently delete your account, all projects and all stored
              files. This cannot be undone.
            </p>
          </div>
          <button
            className="mini-btn danger"
            onClick={() => setConfirmDelete(true)}
          >
            DELETE ACCOUNT
          </button>
        </div>
      </div>

      {error && <p className="auth-error mono" style={{ marginTop: 16 }}>{error}</p>}

      {confirmDelete && (
        <Modal title="Delete account" onClose={() => setConfirmDelete(false)}>
          <p className="modal-text">
            This permanently deletes your account, every project, every saved
            configuration and every uploaded file. Type{' '}
            <strong>DELETE</strong> to confirm.
          </p>
          <input
            className="modal-input"
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            placeholder="DELETE"
            autoFocus
          />
          <div className="modal-actions">
            <button
              className="mini-btn"
              onClick={() => {
                setConfirmDelete(false)
                setConfirmText('')
              }}
            >
              CANCEL
            </button>
            <button
              className="mini-btn danger"
              onClick={deleteAccount}
              disabled={confirmText !== 'DELETE' || deleting}
            >
              {deleting ? 'DELETING…' : 'DELETE EVERYTHING'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
