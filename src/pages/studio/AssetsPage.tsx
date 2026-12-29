import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { Modal } from '../../components/Modal'
import { createProject } from '../../lib/db'
import { rateLimit } from '../../lib/rateLimit'
import {
  deleteModel,
  listModels,
  uploadModel,
  type AssetItem,
} from '../../lib/assets'

function formatSize(bytes: number): string {
  if (!bytes) return '—'
  if (bytes > 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

function formatDate(iso: string): string {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function AssetsPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const fileRef = useRef<HTMLInputElement>(null)
  const [assets, setAssets] = useState<AssetItem[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [query, setQuery] = useState('')
  const [ext, setExt] = useState<'ALL' | 'GLB' | 'GLTF'>('ALL')
  const [deleting, setDeleting] = useState<AssetItem | null>(null)

  const refresh = useCallback(async () => {
    if (!user) return
    setLoading(true)
    try {
      setAssets(await listModels(user.id))
      setError('')
    } catch {
      setError('COULD NOT LOAD ASSETS')
    } finally {
      setLoading(false)
    }
  }, [user])

  useEffect(() => {
    void refresh()
  }, [refresh])

  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !user) return
    setUploading(true)
    setError('')
    try {
      for (const f of Array.from(files)) {
        await uploadModel(user.id, f)
      }
      await refresh()
    } catch (e) {
      setError(e instanceof Error ? e.message.toUpperCase() : 'UPLOAD FAILED')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const startProject = async (a: AssetItem) => {
    if (!user || !rateLimit(`asset-project-${user.id}`, 10)) return
    // `asset:` prefix keeps the private storage path portable — the editor
    // resolves it to a short-lived signed URL on open.
    const p = await createProject(user.id, {
      name: a.name.replace(/\.(glb|gltf)$/i, ''),
      model_url: `asset:${a.path}`,
    })
    navigate(`/editor/${p.id}`)
  }

  const doDelete = async () => {
    if (!deleting) return
    try {
      await deleteModel(deleting.path)
    } finally {
      setDeleting(null)
      void refresh()
    }
  }

  const visible = useMemo(() => {
    let list = assets
    if (ext !== 'ALL') list = list.filter((a) => a.name.toLowerCase().endsWith(`.${ext.toLowerCase()}`))
    if (query.trim()) {
      const q = query.trim().toLowerCase()
      list = list.filter((a) => a.name.toLowerCase().includes(q))
    }
    return list
  }, [assets, query, ext])

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">LIBRARY</p>
          <h1>Assets</h1>
        </div>
        <button
          className="btn-primary-link"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        >
          {uploading ? 'UPLOADING…' : '+ UPLOAD MODEL'}
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".glb,.gltf"
          multiple
          hidden
          onChange={(e) => void onFiles(e.target.files)}
        />
      </header>

      <p className="mono page-note">
        GLB / GLTF · MAX 50 MB · STORED PRIVATELY PER ACCOUNT
      </p>
      {error && <p className="mono page-note asset-error">{error}</p>}

      {!loading && assets.length > 0 && (
        <div className="projects-toolbar">
          <input
            className="asset-search mono"
            placeholder="SEARCH ASSETS…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select
            className="sort-select mono"
            value={ext}
            onChange={(e) => setExt(e.target.value as typeof ext)}
            aria-label="Filter by type"
          >
            <option value="ALL">ALL TYPES</option>
            <option value="GLB">GLB</option>
            <option value="GLTF">GLTF</option>
          </select>
        </div>
      )}

      {loading ? (
        <p className="mono page-note">LOADING…</p>
      ) : assets.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>No assets yet.</h2>
          <p>Upload GLB or GLTF models to reuse them across projects.</p>
          <div className="empty-actions">
            <button
              className="btn-primary-link"
              onClick={() => fileRef.current?.click()}
            >
              UPLOAD MODEL
            </button>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <div className="empty-mark">V</div>
          <h2>No matches.</h2>
          <p>Nothing matches your filters.</p>
        </div>
      ) : (
        <div className="project-grid asset-grid">
          {visible.map((a) => (
            <div key={a.path} className="project-card asset-card">
              <div className="project-thumb asset-thumb">
                <span className="asset-thumb-type mono">
                  {a.name.split('.').pop()?.toUpperCase() ?? 'GLB'}
                </span>
              </div>
              <div className="project-info">
                <h3 title={a.name}>{a.name}</h3>
                <p className="mono project-meta">
                  {formatSize(a.size)} · {formatDate(a.createdAt)}
                </p>
                <div className="project-actions">
                  <button className="mini-btn" onClick={() => void startProject(a)}>
                    USE IN PROJECT
                  </button>
                  <button
                    className="mini-btn danger"
                    onClick={() => setDeleting(a)}
                  >
                    DELETE
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {deleting && (
        <Modal title="Delete asset" onClose={() => setDeleting(null)}>
          <p className="modal-text">
            Delete <strong>{deleting.name}</strong>? Projects already using it
            will keep their last loaded copy until reopened.
          </p>
          <div className="modal-actions">
            <button className="mini-btn" onClick={() => setDeleting(null)}>
              CANCEL
            </button>
            <button className="mini-btn danger" onClick={() => void doDelete()}>
              DELETE
            </button>
          </div>
        </Modal>
      )}
    </div>
  )
}
