import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, Float } from '@react-three/drei'
import type { Group, Mesh } from 'three'
import { ModelLoader } from './ModelLoader'
import { ErrorBoundary } from './ErrorBoundary'

/** Slow-spinning wireframe shapes orbiting the hero model. */
function OrbitShapes() {
  const knot = useRef<Mesh>(null)
  const ico = useRef<Mesh>(null)
  const ring = useRef<Mesh>(null)

  useFrame((state, delta) => {
    const t = state.clock.elapsedTime
    if (knot.current) {
      knot.current.rotation.x += delta * 0.4
      knot.current.rotation.y += delta * 0.6
      knot.current.position.y = Math.sin(t * 0.8) * 0.15
    }
    if (ico.current) {
      ico.current.rotation.x -= delta * 0.3
      ico.current.rotation.z += delta * 0.5
      ico.current.position.y = Math.cos(t * 0.7) * 0.2
    }
    if (ring.current) {
      ring.current.rotation.z += delta * 0.25
      ring.current.rotation.x = Math.PI / 2.4 + Math.sin(t * 0.5) * 0.2
    }
  })

  return (
    <>
      <mesh ref={knot} position={[2.6, 0.9, -1.2]}>
        <torusKnotGeometry args={[0.32, 0.1, 128, 16]} />
        <meshBasicMaterial color="#A5D66F" wireframe transparent opacity={0.55} />
      </mesh>
      <mesh ref={ico} position={[-2.7, 1.1, -0.8]}>
        <icosahedronGeometry args={[0.42, 0]} />
        <meshBasicMaterial color="#7FB4FF" wireframe transparent opacity={0.5} />
      </mesh>
      <mesh ref={ring} position={[0, 2.6, -1.6]} rotation={[Math.PI / 2.4, 0, 0]}>
        <torusGeometry args={[0.9, 0.015, 8, 80]} />
        <meshBasicMaterial color="#F0B429" transparent opacity={0.5} />
      </mesh>
    </>
  )
}

/** Drifting particle dust around the model. */
function Dust() {
  const ref = useRef<Group>(null)
  const count = 90

  const positions = useRef<Float32Array | null>(null)
  if (!positions.current) {
    positions.current = new Float32Array(count * 3)
    for (let i = 0; i < count * 3; i++) {
      positions.current[i] = (Math.random() - 0.5) * 9
    }
    // bias particles upward so the floor stays clear
    for (let i = 0; i < count; i++) {
      positions.current[i * 3 + 1] = Math.abs(positions.current[i * 3 + 1]) * 0.9 - 0.4
    }
  }

  useFrame((state) => {
    if (ref.current) {
      ref.current.rotation.y = state.clock.elapsedTime * 0.03
    }
  })

  return (
    <group ref={ref}>
      <points>
        <bufferGeometry>
          <bufferAttribute
            attach="attributes-position"
            args={[positions.current, 3]}
          />
        </bufferGeometry>
        <pointsMaterial
          size={0.035}
          color="#A5D66F"
          transparent
          opacity={0.5}
          sizeAttenuation
        />
      </points>
    </group>
  )
}

/** Full-screen animated scene for the 404 page — floating model + orbit shapes. */
export function NotFoundScene() {
  const model = useRef<Group>(null)

  return (
    <Canvas
      camera={{ position: [4.4, 2.6, 5.2], fov: 38 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: 'transparent' }}
    >
      <ErrorBoundary>
        <ambientLight intensity={0.75} />
        <directionalLight position={[4, 6, 4]} intensity={1.5} />
        <directionalLight position={[-5, 3, -3]} intensity={0.6} color="#A5D66F" />
        <pointLight position={[0, 4, 3]} intensity={12} color="#F0B429" />
        <Suspense fallback={null}>
          <Float speed={1.4} rotationIntensity={0.25} floatIntensity={0.7}>
            <group ref={model} position={[0, 0.1, 0]}>
              <ModelLoader url="/models/boom-box.glb" onReady={() => {}} />
            </group>
          </Float>
          <OrbitShapes />
          <Dust />
          <ContactShadows
            position={[0, -1.7, 0]}
            opacity={0.5}
            scale={9}
            blur={2.6}
            far={4}
            color="#111311"
          />
        </Suspense>
      </ErrorBoundary>
    </Canvas>
  )
}
