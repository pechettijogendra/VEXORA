import { Suspense } from 'react'
import { Canvas } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import { ModelLoader } from './ModelLoader'
import { ErrorBoundary } from './ErrorBoundary'

/**
 * Small live 3D preview of a bundled GLB — used on landing/showcase/
 * explore/templates cards instead of static placeholders.
 */
export function ModelThumb({ url }: { url: string }) {
  return (
    <div style={{ position: 'absolute', inset: 0 }}>
    <Canvas
      camera={{ position: [4.2, 3.1, 5], fov: 40 }}
      dpr={[1, 1.5]}
      gl={{ antialias: true, alpha: true }}
      style={{ background: 'transparent' }}
    >
      <ErrorBoundary>
        <ambientLight intensity={0.7} />
        <directionalLight position={[4, 6, 4]} intensity={1.4} />
        <directionalLight position={[-4, 3, -2]} intensity={0.5} />
        <Suspense fallback={null}>
          <ModelLoader url={url} onReady={() => {}} />
          <ContactShadows
            position={[0, -1.42, 0]}
            opacity={0.45}
            scale={7}
            blur={2.5}
            far={3}
            color="#111311"
          />
        </Suspense>
        <OrbitControls
          enablePan={false}
          enableZoom={false}
          autoRotate
          autoRotateSpeed={1.4}
        />
      </ErrorBoundary>
    </Canvas>
    </div>
  )
}
