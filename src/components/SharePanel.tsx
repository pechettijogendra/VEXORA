import { useCallback, useEffect, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import {
  addMember,
  findUserIdByUsername,
  getProfile,
  listMembers,
  removeMember,
  updateMemberRole,
  updateProject,
  type MemberRole,
  type Project,
  type ProjectMember,
} from '../lib/db'
import { rateLimit } from '../lib/rateLimit'

interface MemberView extends ProjectMember {
  label: string
}

/** Share controls: public link toggle + collaborator roles. */
export function SharePanel({
  project,
  onUpdated,
}: {
  project: Project
  onUpdated: (p: Project) => void
}) {
  const { user } = useAuth()
  const isOwner = project.user_id === user?.id
  const [members, setMembers] = useState<MemberView[]>([])
  const [username, setUsername] = useState('')
  const [role, setRole] = useState<MemberRole>('viewer')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  const shareUrl = `${window.location.origin}/share/${project.id}`

  const refreshMembers = useCallback(async () => {
    try {
      const rows = await listMembers(project.id)
      const views = await Promise.all(
        rows.map(async (m) => {
          const prof = await getProfile(m.user_id).catch(() => null)
          return {
            ...m,
            label:
              prof?.display_name ??
              prof?.username ??
              `${m.user_id.slice(0, 8)}…`,
          }
        }),
      )
      setMembers(views)
    } catch {
      setMembers([])
    }
  }, [project.id])

  useEffect(() => {
    if (isOwner) void refreshMembers()
  }, [isOwner, refreshMembers])

  const togglePublic = async () => {
    setBusy(true)
    setMsg('')
    try {
      const p = await updateProject(project.id, { is_public: !project.is_public })
      onUpdated(p)
      setMsg(p.is_public ? 'LINK IS LIVE' : 'LINK DISABLED')
    } catch {
      setMsg('UPDATE FAILED')
    } finally {
      setBusy(false)
    }
  }

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl)
      setMsg('LINK COPIED')
    } catch {
      setMsg(shareUrl)
    }
  }

  const invite = async () => {
    if (!username.trim() || !rateLimit(`share-invite-${user?.id}`, 10)) return
    setBusy(true)
    setMsg('')
    try {
      const uid = await findUserIdByUsername(username)
      if (!uid) {
        setMsg('USER NOT FOUND')
        return
      }
      if (uid === project.user_id) {
        setMsg('THAT IS THE OWNER')
        return
      }
      await addMember(project.id, uid, role)
      setUsername('')
      setMsg('ADDED')
      await refreshMembers()
    } catch {
      setMsg('INVITE FAILED')
    } finally {
      setBusy(false)
    }
  }

  const changeRole = async (m: MemberView, r: MemberRole) => {
    await updateMemberRole(project.id, m.user_id, r).catch(() => setMsg('FAILED'))
    await refreshMembers()
  }

  const remove = async (m: MemberView) => {
    await removeMember(project.id, m.user_id).catch(() => setMsg('FAILED'))
    await refreshMembers()
  }

  return (
    <div className="share-panel">
      <div className="share-row">
        <div>
          <strong>Public link</strong>
          <p className="mono share-note">
            Anyone with the link can view this project in 3D.
          </p>
        </div>
        <button
          className={`mini-btn ${project.is_public ? 'primary' : ''}`}
          disabled={busy}
          onClick={() => void togglePublic()}
        >
          {project.is_public ? 'LIVE' : 'OFF'}
        </button>
      </div>

      {project.is_public && (
        <div className="share-link">
          <input readOnly value={shareUrl} onFocus={(e) => e.target.select()} />
          <button className="mini-btn" onClick={() => void copyLink()}>
            COPY
          </button>
        </div>
      )}

      {isOwner && (
        <>
          <p className="panel-label mono">COLLABORATORS</p>
          <div className="share-invite">
            <input
              className="modal-input"
              placeholder="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
            <select
              className="sort-select mono"
              value={role}
              onChange={(e) => setRole(e.target.value as MemberRole)}
            >
              <option value="viewer">VIEWER</option>
              <option value="editor">EDITOR</option>
            </select>
            <button className="mini-btn" disabled={busy} onClick={() => void invite()}>
              ADD
            </button>
          </div>
          {members.length > 0 && (
            <div className="share-members">
              {members.map((m) => (
                <div key={m.user_id} className="share-member">
                  <span>{m.label}</span>
                  <select
                    className="sort-select mono"
                    value={m.role}
                    onChange={(e) => void changeRole(m, e.target.value as MemberRole)}
                  >
                    <option value="viewer">VIEWER</option>
                    <option value="editor">EDITOR</option>
                  </select>
                  <button className="mini-btn danger" onClick={() => void remove(m)}>
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {msg && <p className="mono share-msg">{msg}</p>}
    </div>
  )
}
