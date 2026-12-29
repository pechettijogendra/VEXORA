import { useEffect, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ensureProfile, updateProfile } from '../lib/db'
import { gsap } from '../lib/gsap'
import { PreviewCanvas } from './AuthPage'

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
    const ctx = gsap.context(() => {
      gsap.from('.auth-hero-inner > *', {
        opacity: 0,
        y: 28,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
      })
      gsap.from('.onboard-form', {
        opacity: 0,
        y: 24,
        duration: 0.8,
        delay: 0.3,
        ease: 'power3.out',
      })
    })
    return () => ctx.revert()
  }, [])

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
    <div className="auth-page">
      <section className="auth-hero">
        <div className="auth-hero-inner">
          <a className="auth-brand" href="/">
            <svg viewBox="0 0 64 64" aria-hidden="true">
              <rect width="64" height="64" rx="14" fill="#A5D66F" />
              <path
                d="M14 18 L32 46 L50 18"
                fill="none"
                stroke="#111311"
                strokeWidth="6"
                strokeLinecap="square"
                strokeLinejoin="miter"
              />
            </svg>
            <span>VEXORA</span>
          </a>
          <h1>
            One last step.
            <br />
            Set up your space.
          </h1>
          <p>
            This is how you will appear across VEXORA — your projects,
            shared links and community profile.
          </p>
          <div className="auth-preview">
            <PreviewCanvas />
          </div>
          <div className="auth-hero-meta mono">
            <span>PROFILE</span>
            <span>WORKSPACE</span>
            <span>OPEN SOURCE</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <form className="auth-panel-card onboard-form" onSubmit={submit}>
          {avatar && <img className="onboard-avatar" src={avatar} alt="" />}
          <p className="eyebrow mono">VEXORA STUDIO</p>
          <h2>Create your workspace</h2>
          <p className="auth-sub">{user?.email}</p>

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

          <button
            className="btn-create"
            type="submit"
            disabled={saving || !displayName.trim()}
          >
            {saving ? 'CREATING…' : 'CREATE MY WORKSPACE'}
          </button>

          <p className="onboard-note mono">
            YOU CAN CHANGE THIS ANYTIME IN SETTINGS
          </p>

          <a className="auth-back mono" href="/">
            ← BACK TO SITE
          </a>
        </form>
      </section>
    </div>
  )
}
