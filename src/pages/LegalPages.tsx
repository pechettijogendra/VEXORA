import { Link } from 'react-router-dom'

function LegalPage({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="public-page">
      <header className="public-nav">
        <Link to="/" className="nav-brand">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <rect width="64" height="64" rx="14" fill="#A5D66F" />
            <path d="M14 18 L32 46 L50 18" fill="none" stroke="#111311" strokeWidth="6" strokeLinecap="square" strokeLinejoin="miter" />
          </svg>
          <span>VEXORA</span>
        </Link>
        <nav className="nav-links">
          <Link to="/">Home</Link>
          <Link to="/auth" className="nav-cta" style={{ padding: '9px 18px' }}>SIGN IN</Link>
        </nav>
      </header>
      <article className="legal-body">
        <h1>{title}</h1>
        {children}
        <p className="legal-updated mono">LAST UPDATED · 2026</p>
      </article>
    </div>
  )
}

export function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy">
      <p>
        VEXORA stores only what is needed to run your workspace: your Google
        profile basics (name, email, avatar), the projects you create, and
        the configuration data inside them.
      </p>
      <h2>What we store</h2>
      <ul>
        <li>Account profile — display name, username, avatar, optional bio.</li>
        <li>Projects — names, configurations, thumbnails you capture.</li>
        <li>Session tokens managed by Supabase Auth.</li>
      </ul>
      <h2>What we never do</h2>
      <ul>
        <li>Sell or share your data with third parties.</li>
        <li>Expose one user's projects to another — enforced by database row-level security.</li>
        <li>Store your Google password — authentication is handled entirely by Google + Supabase.</li>
      </ul>
      <h2>Your controls</h2>
      <p>
        Export everything from Settings → Your data, or permanently delete
        your account and all associated files from Settings → Danger zone.
      </p>
    </LegalPage>
  )
}

export function TermsPage() {
  return (
    <LegalPage title="Terms of Service">
      <p>
        VEXORA Studio is provided as-is for creating and configuring 3D
        product visualizations. You own the projects and configurations you
        create.
      </p>
      <h2>Your content</h2>
      <p>
        You retain all rights to models and designs you upload. You are
        responsible for ensuring you have the right to use any 3D assets
        you import — VEXORA does not grant licenses to third-party models.
      </p>
      <h2>Acceptable use</h2>
      <ul>
        <li>Do not upload malicious files or attempt to access other users' data.</li>
        <li>Do not abuse the service or interfere with its operation.</li>
        <li>Uploaded content must comply with applicable law.</li>
      </ul>
      <h2>Availability</h2>
      <p>
        The service is provided without warranty. We may modify or
        discontinue features with reasonable notice.
      </p>
    </LegalPage>
  )
}
