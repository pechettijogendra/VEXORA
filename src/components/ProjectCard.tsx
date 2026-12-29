import type { Project } from '../lib/db'

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime()
  const m = Math.floor(diff / 60000)
  if (m < 1) return 'just now'
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d}d ago`
  return new Date(iso).toLocaleDateString()
}

function modelName(url: string | null) {
  if (!url) return 'Empty scene'
  const clean = url.startsWith('asset:') ? url.slice(6) : url
  const base = clean.split('/').pop() ?? clean
  return base.replace(/\.(glb|gltf)$/i, '')
}

interface Props {
  project: Project
  thumbUrl?: string
  onOpen: (p: Project) => void
  onRename: (p: Project) => void
  onDelete: (p: Project) => void
  onDuplicate?: (p: Project) => void
}

export function ProjectCard({ project, thumbUrl, onOpen, onRename, onDelete, onDuplicate }: Props) {
  return (
    <article className="project-card">
      <button className="project-thumb" onClick={() => onOpen(project)}>
        {thumbUrl ? (
          <img src={thumbUrl} alt="" className="project-thumb-img" />
        ) : (
          <span className="project-thumb-mark">V</span>
        )}
        <span className="project-thumb-type mono">
          {project.model_url ? 'GLB' : 'SCENE'}
        </span>
      </button>
      <div className="project-info">
        <h3>{project.name}</h3>
        <p className="mono project-meta">
          {timeAgo(project.updated_at)} · {modelName(project.model_url)}
          {project.description ? ` · ${project.description}` : ''}
        </p>
        <div className="project-actions">
          <button className="mini-btn" onClick={() => onOpen(project)}>
            OPEN
          </button>
          <button className="mini-btn" onClick={() => onRename(project)}>
            RENAME
          </button>
          {onDuplicate && (
            <button className="mini-btn" onClick={() => onDuplicate(project)}>
              DUPLICATE
            </button>
          )}
          <button className="mini-btn danger" onClick={() => onDelete(project)}>
            DELETE
          </button>
        </div>
      </div>
    </article>
  )
}
