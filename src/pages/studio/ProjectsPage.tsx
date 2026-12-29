import { useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useProjects } from '../../hooks/useProjects'
import { ProjectCard } from '../../components/ProjectCard'
import { Modal } from '../../components/Modal'
import {
  updateProject,
  deleteProject,
  duplicateProject,
  type Project,
} from '../../lib/db'
import { useThumbnails } from '../../hooks/useThumbnails'
import { rateLimit } from '../../lib/rateLimit'
import { ASSETS_BUCKET, deleteStorageObject } from '../../lib/supabase'

type SortKey = 'updated' | 'name' | 'created'

export function ProjectsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const query = (searchParams.get('q') ?? '').trim().toLowerCase()
  const { projects, loading, refresh } = useProjects(user?.id)
  const thumbs = useThumbnails(projects)
  const [renaming, setRenaming] = useState<Project | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deleting, setDeleting] = useState<Project | null>(null)
  const [sort, setSort] = useState<SortKey>('updated')

  const visible = useMemo(() => {
    let list = projects
    if (query) {
      list = list.filter((p) => p.name.toLowerCase().includes(query))
    }
    return [...list].sort((a, b) => {
      if (sort === 'name') return a.name.localeCompare(b.name)
      const key = sort === 'created' ? 'created_at' : 'updated_at'
      return new Date(b[key]).getTime() - new Date(a[key]).getTime()
    })
  }, [projects, query, sort])

  const doRename = async () => {
    if (!renaming || !renameValue.trim()) return
    await updateProject(renaming.id, { name: renameValue.trim() })
    setRenaming(null)
    void refresh()
  }

  const doDuplicate = async (p: Project) => {
    if (!user || !rateLimit(`project-create-${user.id}`, 10)) return
    await duplicateProject(user.id, p)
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
      // Controlled asset cleanup: remove the project's stored thumbnail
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

      {!loading && projects.length > 0 && (
        <div className="projects-toolbar">
          <span className="mono page-note">
            {visible.length} OF {projects.length}
          </span>
          <select
            className="sort-select mono"
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            aria-label="Sort projects"
          >
            <option value="updated">LAST MODIFIED</option>
            <option value="created">DATE CREATED</option>
            <option value="name">NAME A–Z</option>
          </select>
        </div>
      )}

      {loading ? (
        <p className="mono page-note">LOADING…</p>
      ) : projects.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>Your creative workspace is ready.</h2>
          <p>Your saved 3D configurations will live here.</p>
          <div className="empty-actions">
            <button
              className="btn-primary-link"
              onClick={() => navigate('/studio/projects/new')}
            >
              IMPORT 3D MODEL
            </button>
            <button
              className="mini-btn"
              onClick={() => navigate('/studio/templates')}
            >
              EXPLORE TEMPLATES
            </button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>No matches.</h2>
          <p>Nothing matches “{query}”. Try a different search.</p>
        </div>
      ) : (
        <div className="project-grid">
          {visible.map((p) => (
            <ProjectCard
              key={p.id}
              project={p}
              thumbUrl={thumbs[p.id]}
              onOpen={(pr) => navigate(`/editor/${pr.id}`)}
              onRename={(pr) => { setRenaming(pr); setRenameValue(pr.name) }}
              onDuplicate={doDuplicate}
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
