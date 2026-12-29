import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useProjects } from '../../hooks/useProjects'
import { ProjectCard } from '../../components/ProjectCard'
import { Modal } from '../../components/Modal'
import { updateProject, deleteProject, type Project } from '../../lib/db'
import { useThumbnails } from '../../hooks/useThumbnails'
import { rateLimit } from '../../lib/rateLimit'
import { ASSETS_BUCKET, deleteStorageObject } from '../../lib/supabase'

export function OverviewPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { projects, loading, refresh } = useProjects(user?.id)
  const thumbs = useThumbnails(projects)
  const [renaming, setRenaming] = useState<Project | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleting, setDeleting] = useState<Project | null>(null)

  const recent = projects.slice(0, 6)
  const firstName = (user?.user_metadata?.full_name as string | undefined)?.split(' ')[0]

  const doRename = async () => {
    if (!renaming || !renameValue.trim()) return
    await updateProject(renaming.id, { name: renameValue.trim() })
    setRenaming(null)
    void refresh()
  }

  const doDelete = async () => {
    if (!deleting) return
    if (!rateLimit(`project-delete-${user?.id}`, 10)) {
      setDeleting(null)
      return
    }
    try {
      await deleteProject(deleting.id)
      if (deleting.thumbnail_url) {
        await deleteStorageObject(ASSETS_BUCKET, deleting.thumbnail_url).catch(() => {})
      }
    } finally {
      setDeleting(null)
      void refresh()
    }
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">WORKSPACE</p>
          <h1>{firstName ? `Welcome back, ${firstName}.` : 'Welcome back.'}</h1>
        </div>
        <Link className="btn-primary-link" to="/studio/projects/new">
          + NEW PROJECT
        </Link>
      </header>

      {loading ? (
        <p className="mono page-note">LOADING PROJECTS…</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>Your canvas is empty.</h2>
          <p>
            Create your first 3D product project — load a GLB model, customize
            materials and export configurations.
          </p>
          <Link className="btn-primary-link" to="/studio/projects/new">
            CREATE FIRST PROJECT
          </Link>
        </div>
      ) : (
        <>
          <section className="dash-section">
            <div className="dash-section-head">
              <h2>Recent projects</h2>
              <Link className="mono dash-link" to="/studio/projects">
                VIEW ALL →
              </Link>
            </div>
            <div className="project-grid">
              {recent.map((p) => (
                <ProjectCard
                  key={p.id}
                  project={p}
                  thumbUrl={thumbs[p.id]}
                  onOpen={(pr) => navigate(`/editor/${pr.id}`)}
                  onRename={(pr) => { setRenaming(pr); setRenameValue(pr.name) }}
                  onDelete={setDeleting}
                />
              ))}
            </div>
          </section>

          <section className="dash-section">
            <div className="dash-section-head">
              <h2>Quick templates</h2>
              <Link className="mono dash-link" to="/studio/templates">
                BROWSE →
              </Link>
            </div>
            <div className="template-strip">
              {['PRODUCT CONFIGURATOR', 'MATERIAL STUDY', 'SCENE TOUR'].map((t) => (
                <Link key={t} to="/studio/templates" className="template-chip mono">
                  {t}
                </Link>
              ))}
            </div>
          </section>
        </>
      )}

      {renaming && (
        <Modal title="Rename project" onClose={() => setRenaming(null)}>
          <input
            className="modal-input"
            value={renameValue}
            onChange={(e) => setRenameValue(e.target.value)}
            autoFocus
          />
          <div className="modal-actions">
            <button className="mini-btn" onClick={() => setRenaming(null)}>CANCEL</button>
            <button className="mini-btn primary" onClick={doRename}>SAVE</button>
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal title="Delete project" onClose={() => setDeleting(null)}>
          <p className="modal-text">
            Delete <strong>{deleting.name}</strong>? This cannot be undone.
          </p>
          <div className="modal-actions">
            <button className="mini-btn" onClick={() => setDeleting(null)}>CANCEL</button>
            <button className="mini-btn danger" onClick={doDelete}>DELETE</button>
          </div>
        </Modal>
      )}
    </div>
  )
}
