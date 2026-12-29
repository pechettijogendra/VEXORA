import { useNavigate } from 'react-router-dom'
import { useProjects } from '../../hooks/useProjects'
import { useAuth } from '../../hooks/useAuth'
import { ProjectCard } from '../../components/ProjectCard'
import { Modal } from '../../components/Modal'
import { useState } from 'react'
import { deleteProject, type Project } from '../../lib/db'
import { useThumbnails } from '../../hooks/useThumbnails'
import { rateLimit } from '../../lib/rateLimit'
import { ASSETS_BUCKET, deleteStorageObject } from '../../lib/supabase'

export function RecentPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { projects, loading, refresh } = useProjects(user?.id)
  const thumbs = useThumbnails(projects)
  const [deleting, setDeleting] = useState<Project | null>(null)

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
          <p className="eyebrow mono">TIMELINE</p>
          <h1>Recent</h1>
        </div>
      </header>

      {loading ? (
        <p className="mono page-note">LOADING…</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>Nothing here yet.</h2>
          <p>Projects you open or edit will appear in this timeline.</p>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              thumbUrl={thumbs[p.id]}
              onOpen={(pr) => navigate(`/editor/${pr.id}`)}
              onRename={() => {}}
              onDelete={setDeleting}
            />
          ))}
        </div>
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
