import { Suspense, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Center, ContactShadows, Float, OrbitControls, Text3D } from '@react-three/drei'
import type { Group } from 'three'
import { ErrorBoundary } from './ErrorBoundary'

const FONT = '/fonts/helvetiker_bold.typeface.json'

const DIGITS = [
  { char: '4', x: -2.4, tint: '#d7dee8' },
  { char: '0', x: 0, tint: '#A5D66F' },
  { char: '4', x: 2.4, tint: '#d7dee8' },
]

/** One glossy extruded digit with a gentle idle bob. */
function Digit({ char, x, tint }: { char: string; x: number; tint: string }) {
  const inner = useRef<Group>(null)
  useFrame((state) => {
    if (inner.current) {
      inner.current.rotation.y = Math.sin(state.clock.elapsedTime * 0.6 + x) * 0.12
    }
  })
  return (
    <Float speed={1.6} rotationIntensity={0.15} floatIntensity={0.6}>
      <group ref={inner} position={[x, 0, 0]}>
        <Center>
          <Text3D
            font={FONT}
            size={1.9}
            height={0.55}
            bevelEnabled
            bevelThickness={0.07}
            bevelSize={0.035}
            bevelSegments={8}
            curveSegments={14}
          >
            {char}
            <meshStandardMaterial
              color={tint}
              metalness={0.85}
              roughness={0.22}
              envMapIntensity={1.2}
            />
          </Text3D>
        </Center>
      </group>
    </Float>
  )
}

/** Slow-rotating wireframe halo behind the digits. */
function Halo() {
  const ref = useRef<Group>(null)
  useFrame((_, delta) => {
    if (ref.current) ref.current.rotation.z += delta * 0.15
  })
  return (
    <group ref={ref} position={[0, 0, -2.6]}>
      <mesh>
        <torusGeometry args={[3.4, 0.012, 8, 120]} />
        <meshBasicMaterial color="#A5D66F" transparent opacity={0.35} />
      </mesh>
      <mesh rotation={[Math.PI / 3, 0.4, 0]}>
        <torusGeometry args={[3.9, 0.008, 8, 120]} />
        <meshBasicMaterial color="#7FB4FF" transparent opacity={0.28} />
      </mesh>
    </group>
  )
}

/** Drifting particle dust. */
function Dust() {
  const ref = useRef<Group>(null)
  const count = 120
  const positions = useRef<Float32Array | null>(null)
  if (!positions.current) {
    positions.current = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      positions.current[i * 3] = (Math.random() - 0.5) * 12
      positions.current[i * 3 + 1] = Math.random() * 6 - 2.4
      positions.current[i * 3 + 2] = (Math.random() - 0.5) * 8
    }
  }
  useFrame((state) => {
    if (ref.current) ref.current.rotation.y = state.clock.elapsedTime * 0.02
  })
  return (
    <group ref={ref}>
      <points>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[positions.current, 3]} />
        </bufferGeometry>
        <pointsMaterial size={0.04} color="#A5D66F" transparent opacity={0.45} sizeAttenuation />
      </points>
    </group>
  )
}

/** Interactive glossy 3D "404" — drag to orbit, scroll to zoom. */
export function NotFoundScene() {
  return (
    <Canvas
      camera={{ position: [0, 0.6, 9.5], fov: 38 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: 'transparent' }}
    >
      <ErrorBoundary>
        <color attach="background" args={['#0a0c0e']} />
        <fog attach="fog" args={['#0a0c0e', 14, 26]} />
        <ambientLight intensity={0.35} />
        <directionalLight position={[4, 6, 5]} intensity={2.2} color="#ffffff" />
        <directionalLight position={[-5, 2, -2]} intensity={1.4} color="#A5D66F" />
        <directionalLight position={[0, -3, 4]} intensity={0.8} color="#7FB4FF" />
        <pointLight position={[0, 4, 2]} intensity={20} color="#F0B429" />
        <Suspense fallback={null}>
          <group position={[0, 0.15, 0]}>
            {DIGITS.map((d) => (
              <Digit key={d.char + d.x} {...d} />
            ))}
          </group>
          <Halo />
          <Dust />
          <ContactShadows
            position={[0, -2.15, 0]}
            opacity={0.65}
            scale={12}
            blur={2.8}
            far={5}
            color="#000000"
          />
        </Suspense>
        <OrbitControls
          enablePan={false}
          enableZoom
          minDistance={6}
          maxDistance={14}
          minPolarAngle={Math.PI * 0.18}
          maxPolarAngle={Math.PI * 0.72}
          autoRotate
          autoRotateSpeed={0.9}
          makeDefault
        />
      </ErrorBoundary>
    </Canvas>
  )
}
