import { Suspense, useEffect, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { ensureProfile } from '../lib/db'
import { ModelLoader } from '../components/ModelLoader'
import { gsap } from '../lib/gsap'

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.58A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58z"
      />
    </svg>
  )
}

export function PreviewCanvas() {
  return (
    <Canvas camera={{ position: [5, 3.6, 6], fov: 38 }}>
      <color attach="background" args={['#111311']} />
      <ambientLight intensity={0.55} />
      <directionalLight position={[4, 6, 4]} intensity={1.5} />
      <directionalLight position={[-5, 3, -3]} intensity={0.5} color="#A5D66F" />
      <Suspense fallback={null}>
        <ModelLoader url="/models/boom-box.glb" onReady={() => {}} />
        <ContactShadows
          position={[0, -1.42, 0]}
          opacity={0.5}
          scale={7}
          blur={2.5}
          far={3}
          color="#111311"
        />
      </Suspense>
      <OrbitControls enablePan={false} autoRotate autoRotateSpeed={0.8} />
    </Canvas>
  )
}

export function AuthPage() {
  const { user, loading, configured, signInWithGoogle } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const [signingIn, setSigningIn] = useState(false)
  const [routing, setRouting] = useState(false)

  const oauthError = params.get('error_description') ?? params.get('error')

  // Returning user lands here after OAuth — resolve profile and route
  useEffect(() => {
    if (!user || !configured || routing) return
    setRouting(true)
    void (async () => {
      try {
        const { profile, isNew } = await ensureProfile(user)
        const needsOnboarding = isNew || !profile.onboarded_at
        navigate(needsOnboarding ? '/onboarding' : '/studio', { replace: true })
      } catch {
        setRouting(false)
      }
    })()
  }, [user, configured, routing, navigate])

  // Cinematic entrance
  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.from('.auth-hero-inner > *', {
        opacity: 0,
        y: 28,
        duration: 0.9,
        stagger: 0.1,
        ease: 'power3.out',
      })
      gsap.from('.auth-panel-card', {
        opacity: 0,
        y: 24,
        duration: 0.8,
        delay: 0.3,
        ease: 'power3.out',
      })
    })
    return () => ctx.revert()
  }, [])

  const onGoogle = () => {
    setSigningIn(true)
    signInWithGoogle()
  }

  if (routing || (user && loading)) {
    return (
      <div className="auth-loading">
        <div className="auth-loading-mark" />
        <span className="mono">VEXORA / PREPARING WORKSPACE</span>
      </div>
    )
  }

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
            Your 3D workspace
            <br />
            starts here.
          </h1>
          <p>
            Load GLB products, customize PBR materials, and ship
            production-ready configurations — all in one cinematic studio.
          </p>
          <div className="auth-preview">
            <PreviewCanvas />
          </div>
          <div className="auth-hero-meta mono">
            <span>THREE.JS</span>
            <span>REACT</span>
            <span>OPEN SOURCE</span>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-panel-card">
          <p className="eyebrow mono">VEXORA STUDIO</p>
          <h2>Welcome back</h2>
          <p className="auth-sub">
            Sign in to access your projects, saved configurations and personal
            3D workspace.
          </p>

          {oauthError && (
            <div className="auth-error mono">
              {decodeURIComponent(oauthError)}
            </div>
          )}

          <button
            className="google-btn"
            onClick={onGoogle}
            disabled={signingIn || !configured}
          >
            <GoogleMark />
            <span>{signingIn ? 'REDIRECTING…' : 'Continue with Google'}</span>
          </button>

          {!configured && (
            <p className="auth-note mono">
              SUPABASE NOT CONFIGURED — SET VITE_SUPABASE_URL AND
              VITE_SUPABASE_ANON_KEY
            </p>
          )}

          <p className="auth-legal">
            By continuing you agree to our{' '}
            <a href="/terms">Terms</a> and <a href="/privacy">Privacy Policy</a>.
            Your data is protected by row-level security — nobody else can see
            your projects.
          </p>

          <a className="auth-back mono" href="/">
            ← BACK TO SITE
          </a>
        </div>
      </section>
    </div>
  )
}
