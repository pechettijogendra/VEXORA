import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ensureProfile, updateProfile } from '../lib/db'

export function OnboardingPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>

  const [displayName, setDisplayName] = useState(
    meta.full_name ?? meta.name ?? '',
  )
  const [username, setUsername] = useState('')
  const [jobTitle, setJobTitle] = useState('')
  const [company, setCompany] = useState('')
  const [bio, setBio] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    gsapIntro()
  }, [])

  function gsapIntro() {
    // simple fade-up without importing gsap context here
    const els = document.querySelectorAll('.onboard-card > *')
    els.forEach((el, i) => {
      ;(el as HTMLElement).style.opacity = '0'
      ;(el as HTMLElement).style.transform = 'translateY(16px)'
      setTimeout(() => {
        ;(el as HTMLElement).style.transition =
          'opacity .6s ease, transform .6s cubic-bezier(.22,1,.36,1)'
        ;(el as HTMLElement).style.opacity = '1'
        ;(el as HTMLElement).style.transform = 'translateY(0)'
      }, 60 * i)
    })
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!user || !displayName.trim()) return
    setSaving(true)
    setError('')
    try {
      const cleanUsername = username.trim().toLowerCase() || undefined
      await ensureProfile(user)
      await updateProfile(user.id, {
        display_name: displayName.trim(),
        username: cleanUsername,
        job_title: jobTitle.trim() || null,
        company: company.trim() || null,
        bio: bio.trim() || null,
        onboarded_at: new Date().toISOString(),
      })
      navigate('/studio', { replace: true })
    } catch (err) {
      setError(
        err instanceof Error && err.message.includes('duplicate')
          ? 'That username is already taken'
          : 'Could not save profile — try again',
      )
      setSaving(false)
    }
  }

  const avatar =
    (meta.avatar_url as string | undefined) ??
    (meta.picture as string | undefined)

  return (
    <div className="onboard-page">
      <form className="onboard-card" onSubmit={submit}>
        {avatar && <img className="onboard-avatar" src={avatar} alt="" />}
        <p className="eyebrow mono">VEXORA STUDIO</p>
        <h1>Welcome to your creative workspace.</h1>
        <p className="onboard-sub">
          {user?.email}
        </p>

        <label className="field">
          <span className="mono">DISPLAY NAME</span>
          <input
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            placeholder="Your name"
            required
            autoFocus
          />
        </label>

        <label className="field">
          <span className="mono">USERNAME · OPTIONAL</span>
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="handle"
            pattern="[a-zA-Z0-9_]{3,20}"
          />
        </label>

        <label className="field">
          <span className="mono">JOB TITLE / ROLE · OPTIONAL</span>
          <input
            value={jobTitle}
            onChange={(e) => setJobTitle(e.target.value)}
            placeholder="Product designer, 3D artist, engineer…"
          />
        </label>

        <label className="field">
          <span className="mono">COMPANY / STUDIO · OPTIONAL</span>
          <input
            value={company}
            onChange={(e) => setCompany(e.target.value)}
            placeholder="Where you work"
          />
        </label>

        <label className="field">
          <span className="mono">SHORT BIO · OPTIONAL</span>
          <input
            value={bio}
            onChange={(e) => setBio(e.target.value)}
            placeholder="What do you create?"
            maxLength={160}
          />
        </label>

        {error && <p className="auth-error mono">{error}</p>}

        <button className="btn-create" type="submit" disabled={saving || !displayName.trim()}>
          {saving ? 'CREATING…' : 'CREATE MY WORKSPACE'}
        </button>

        <p className="onboard-note mono">
          YOU CAN CHANGE THIS ANYTIME IN SETTINGS
        </p>
      </form>
    </div>
  )
}
