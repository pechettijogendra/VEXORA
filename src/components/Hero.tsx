import { Suspense, useCallback, useEffect, useRef } from 'react'
import { Link } from 'react-router-dom'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import type { Group } from 'three'
import { animate, stagger } from 'animejs'
import { gsap } from '../lib/gsap'
import { ModelLoader } from './ModelLoader'
import { useParallax } from '../hooks/useParallax'

const LINE_1 = 'BRING PRODUCTS'
const LINE_2 = 'TO LIFE IN 3D.'

function SplitLine({
  text,
  className,
  gradTail = 0,
}: {
  text: string
  className?: string
  gradTail?: number
}) {
  const ref = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = ref.current
    if (!el) return
    animate(el.querySelectorAll('.char'), {
      opacity: [0, 1],
      translateY: ['110%', '0%'],
      duration: 1100,
      delay: stagger(35),
      ease: 'outExpo',
    })
  }, [])

  return (
    <span ref={ref} className={`split-line ${className ?? ''}`} aria-label={text}>
      {text.split('').map((ch, i) => (
        <span
          key={i}
          className={`char${i >= text.length - gradTail ? ' grad-char' : ''}`}
          aria-hidden="true"
        >
          {ch === ' ' ? ' ' : ch}
        </span>
      ))}
    </span>
  )
}

export function Hero() {
  const viewportRef = useParallax<HTMLDivElement>(0.1)
  const sectionRef = useRef<HTMLElement>(null)
  const groupRef = useRef<Group>(null)
  const onModelReady = useCallback(() => {}, [])

  useEffect(() => {
    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.nav',
        { yPercent: -100 },
        { yPercent: 0, duration: 0.9, ease: 'power3.out' },
      )
      gsap.from('.eyebrow', {
        opacity: 0,
        y: 20,
        duration: 0.8,
        delay: 0.5,
        ease: 'power3.out',
      })
      gsap.from('.hero-sub, .hero-actions, .hero-meta', {
        opacity: 0,
        y: 24,
        duration: 0.9,
        stagger: 0.1,
        delay: 0.9,
        ease: 'power3.out',
      })
      gsap.from('.viewport', {
        opacity: 0,
        scale: 0.96,
        duration: 1.4,
        delay: 0.4,
        ease: 'power3.out',
      })
    }, sectionRef)

    const rotation = groupRef.current?.rotation
    const spin = rotation
      ? gsap.to(rotation, {
          y: Math.PI * 1.5,
          ease: 'none',
          scrollTrigger: {
            trigger: sectionRef.current,
            start: 'top bottom',
            end: 'bottom top',
            scrub: 1,
          },
        })
      : null

    return () => {
      ctx.revert()
      spin?.scrollTrigger?.kill()
      spin?.kill()
    }
  }, [])

  return (
    <section className="hero" id="top" ref={sectionRef}>
      <div className="hero-copy">
        <p className="eyebrow mono">OPEN-SOURCE · 3D PRODUCT STUDIO</p>
        <h1 className="hero-title">
          <SplitLine text={LINE_1} />
          <SplitLine text={LINE_2} className="outline" gradTail={3} />
        </h1>
        <p className="hero-sub">
          VEXORA is an open-source 3D product creation and customization
          studio for designers and developers — a Three.js-native editor with
          GLB-first workflows, cinematic lighting and embeddable product
          experiences.
        </p>
        <div className="hero-actions">
          <Link className="btn btn-primary" to="/auth">
            Launch Studio
          </Link>
          <Link className="btn btn-gloss" to="/auth">
            Sign Up Free
          </Link>
          <Link className="btn btn-ghost" to="/features">
            Explore Features
          </Link>
        </div>
        <div className="hero-meta mono">
          <span>THREE.JS</span>
          <span>REACT</span>
          <span>TYPESCRIPT</span>
          <span>MIT LICENSE</span>
        </div>
      </div>

      <div className="hero-visual" ref={viewportRef}>
        <div className="float-chip chip-a mono">PBR MATERIALS</div>
        <div className="float-chip chip-b mono">8K TILED RENDER</div>
        <div className="float-chip chip-c mono">KEYFRAME TIMELINE</div>
        <div className="viewport">
          <span className="viewport-tag tag-tl mono">VIEWPORT / 001</span>
          <span className="viewport-tag tag-tr mono">DRAG TO ORBIT</span>
          <span className="viewport-tag tag-bl mono">PBR / REALTIME</span>
          <span className="viewport-tag tag-br mono">60 FPS</span>
          <Canvas camera={{ position: [5.5, 4, 6.5], fov: 38 }}>
            <color attach="background" args={['#111311']} />
            <fog attach="fog" args={['#111311', 14, 26]} />
            <Suspense fallback={null}>
              <ModelLoader
                url="/models/boom-box.glb"
                onReady={onModelReady}
                groupRef={groupRef}
              />
              <ContactShadows
                position={[0, -1.42, 0]}
                opacity={0.5}
                scale={7}
                blur={2.5}
                far={3}
                color="#111311"
              />
            </Suspense>
            <OrbitControls
              enablePan={false}
              minDistance={4}
              maxDistance={14}
              autoRotate
              autoRotateSpeed={0.6}
            />
          </Canvas>
        </div>
        <div className="scroll-cue mono" aria-hidden="true">
          <span>SCROLL</span>
          <i />
        </div>
      </div>
    </section>
  )
}
