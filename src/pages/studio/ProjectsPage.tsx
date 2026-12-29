import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useProjects } from '../../hooks/useProjects'
import { ProjectCard } from '../../components/ProjectCard'
import { Modal } from '../../components/Modal'
import { updateProject, deleteProject, type Project } from '../../lib/db'

export function ProjectsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { projects, loading, refresh } = useProjects(user?.id)
  const [renaming, setRenaming] = useState<Project | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleting, setDeleting] = useState<Project | null>(null)

  const doRename = async () => {
    if (!renaming || !renameValue.trim()) return
    await updateProject(renaming.id, { name: renameValue.trim() })
    setRenaming(null)
    void refresh()
  }

  const doDelete = async () => {
    if (!deleting) return
    await deleteProject(deleting.id)
    setDeleting(null)
    void refresh()
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">LIBRARY</p>
          <h1>My Projects</h1>
        </div>
        <button
          className="btn-primary-link"
          onClick={() => navigate('/studio/projects/new')}
        >
          + NEW PROJECT
        </button>
      </header>

      {loading ? (
        <p className="mono page-note">LOADING…</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>No projects yet.</h2>
          <p>Your saved 3D configurations will live here.</p>
          <button
            className="btn-primary-link"
            onClick={() => navigate('/studio/projects/new')}
          >
            CREATE PROJECT
          </button>
        </div>
      ) : (
        <div className="project-grid">
          {projects.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              onOpen={(pr) => navigate(`/editor/${pr.id}`)}
              onRename={(pr) => { setRenaming(pr); setRenameValue(pr.name) }}
              onDelete={setDeleting}
            />
          ))}
        </div>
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
