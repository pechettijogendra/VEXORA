import { useEffect, useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { getProfile, type Profile } from '../../lib/db'

export function ProfilePage() {
  const { user } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)

  useEffect(() => {
    if (!user) return
    void getProfile(user.id).then(setProfile)
  }, [user])

  const meta = (user?.user_metadata ?? {}) as Record<string, string | undefined>
  const avatar = profile?.avatar_url ?? meta.avatar_url ?? meta.picture
  const joined = profile?.created_at
    ? new Date(profile.created_at).toLocaleDateString(undefined, {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })
    : null

  return (
    <div className="page page-narrow">
      <header className="page-head">
        <div>
          <p className="eyebrow mono">ACCOUNT</p>
          <h1>Profile</h1>
        </div>
      </header>

      <div className="profile-card">
        <div className="profile-id">
          {avatar ? (
            <img className="profile-avatar" src={avatar} alt="" referrerPolicy="no-referrer" />
          ) : (
            <div className="profile-avatar fallback">
              {(profile?.display_name ?? user?.email ?? '?').slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <h2>{profile?.display_name ?? meta.full_name ?? meta.name ?? 'User'}</h2>
            {profile?.username && <p className="mono">@{profile.username}</p>}
            <p className="mono profile-email">{user?.email}</p>
          </div>
        </div>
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
        <p className="profile-note mono">
          NAME AND USERNAME CAN BE EDITED DURING ONBOARDING OR VIA THE DATABASE.
          AVATAR COMES FROM YOUR GOOGLE ACCOUNT.
        </p>
      </div>
    </div>
  )
}
