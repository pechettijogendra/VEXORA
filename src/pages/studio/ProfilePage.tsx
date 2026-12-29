import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { getProfile, updateProfile, type Profile } from '../../lib/db'

const AVATAR_MAX_BYTES = 5 * 1024 * 1024 // 5 MB source image cap
const AVATAR_SIZE = 256 // stored avatar is resized to 256px JPEG

/** Resize an image file to a small JPEG data URL for avatar_url storage. */
function fileToAvatarDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith('image/')) {
      reject(new Error('Please choose an image file'))
      return
    }
    if (file.size > AVATAR_MAX_BYTES) {
      reject(new Error('Image must be under 5MB'))
      return
    }
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      URL.revokeObjectURL(url)
      const canvas = document.createElement('canvas')
      const scale = Math.min(1, AVATAR_SIZE / Math.max(img.width, img.height))
      canvas.width = Math.round(img.width * scale)
      canvas.height = Math.round(img.height * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('Canvas unavailable'))
        return
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Could not read image'))
    }
    img.src = url
  })
}

export function ProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [displayName, setDisplayName] = useState('')
  const [username, setUsername] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [bio, setBio] = useState('')
  const [avatarUrl, setAvatarUrl] = useState('')
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (!user) return
    void getProfile(user.id).then((p) => {
      setProfile(p)
      if (p) {
        setDisplayName(p.display_name ?? '')
        setUsername(p.username ?? '')
        setJobTitle(p.job_title ?? '')
        setCompany(p.company ?? '')
        setBio(p.bio ?? '')
        setAvatarUrl(p.avatar_url ?? '')
      }
    })
  }, [user])

  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>
  const avatar = avatarUrl || meta.avatar_url || meta.picture
  const joined = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null

  const onAvatarPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setError('')
    try {
      setAvatarUrl(await fileToAvatarDataUrl(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not process image')
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !displayName.trim()) return
    setSaving(true)
    setError('')
    setSaved(false)
    try {
      const updated = await updateProfile(user.id, {
        display_name: displayName.trim(),
        username: username.trim().toLowerCase() || null,
        avatar_url: avatarUrl || null,
        job_title: jobTitle.trim() || null,
        company: company.trim() || null,
        bio: bio.trim() || null,
      })
      setProfile(updated)
      setSaved(true)
      setTimeout(() => setSaved(false), 2500)
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('duplicate')
          ? 'That username is already taken'
          : 'Could not save profile — try again',
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">ACCOUNT</p>
          <h1>Profile</h1>
        </div>
      </header>

      <form className="form-card" onSubmit={submit}>
        <div className="profile-id">
          <button
            type="button"
            className="avatar-picker"
            onClick={() => fileRef.current?.click()}
            title="Change avatar"
          >
            {avatar ? (
              <img className="profile-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
            ) : (
              <div className="profile-avatar fallback">
                {(displayName || user?.email || '?').slice(0, 1).toUpperCase()}
              </div>
            )}
            <span className="avatar-edit mono">EDIT</span>
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={onAvatarPick}
          />
          <div>
            <h2>{displayName || 'Your name'}</h2>
            <p className="mono profile-email">{user?.email}</p>
          </div>
        </div>

        <label className="field">
          <span className="mono">DISPLAY NAME</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            required
          />
        </label>

        <label className="field">
          <span className="mono">USERNAME</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="handle"
            pattern="[a-zA-Z0-9_]{3,20}"
          />
        </label>

        <label className="field">
          <span className="mono">JOB TITLE / ROLE</span>
          <input
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="Product designer, 3D artist, engineer…"
          />
        </label>

        <label className="field">
          <span className="mono">COMPANY / STUDIO</span>
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Where you work"
          />
        </label>

        <label className="field">
          <span className="mono">BIO</span>
          <input
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="What do you create?"
            maxLength={160}
          />
        </label>

        <dl className="profile-meta">
          <div>
            <dt className="mono">MEMBER SINCE</dt>
            <dd>{joined ?? '—'}</dd>
          </div>
          <div>
            <dt className="mono">USER ID</dt>
            <dd className="mono profile-uid">{user?.id}</dd>
          </div>
        </dl>

        {error && <p className="auth-error mono">{error}</p>}

        <div className="form-actions">
          <span className="page-note mono">
            {saved ? 'SAVED ✓' : ''}
          </span>
          <button type="submit" className="btn-primary-link" disabled={saving || !displayName.trim()}>
            {saving ? 'SAVING…' : 'SAVE PROFILE'}
          </button>
        </div>
      </form>
    </div>
  )
}
