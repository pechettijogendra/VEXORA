import type { Ref } from 'react'
import type { Group, MeshStandardMaterial } from 'three'
import { RoundedBox, ContactShadows } from '@react-three/drei'

type SceneProps = {
  groupRef?: Ref<Group>
  bodyMatRef?: Ref<MeshStandardMaterial>
  bodyColor?: string
}

/** Shared product-placeholder scene used across viewer surfaces. */
export function Scene({ groupRef, bodyMatRef, bodyColor = '#F5F5F0' }: SceneProps) {
  return (
    <>
      <ambientLight intensity={0.5} />
      <directionalLight position={[4, 6, 4]} intensity={1.6} />
      <directionalLight position={[-5, 3, -3]} intensity={0.5} color="#A5D66F" />
      <group ref={groupRef} position={[0, 0.4, 0]}>
        <RoundedBox args={[2.6, 2.6, 2.6]} radius={0.08} smoothness={4}>
          <meshStandardMaterial
            ref={bodyMatRef}
            color={bodyColor}
            roughness={0.4}
            metalness={0.15}
          />
        </RoundedBox>
        <mesh position={[0, -1.6, 0]}>
          <cylinderGeometry args={[1.1, 1.3, 0.5, 32]} />
          <meshStandardMaterial color="#A5D66F" roughness={0.6} />
        </mesh>
      </group>
      <ContactShadows
        position={[0, -2.4, 0]}
        opacity={0.55}
        scale={12}
        blur={2.5}
        far={4}
        color="#111311"
      />
    </>
  )
}
