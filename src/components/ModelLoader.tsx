import { useEffect, useMemo, type Ref } from 'react'
import { useGLTF } from '@react-three/drei'
import { SkeletonUtils } from 'three-stdlib'
import * as THREE from 'three'
import type { Group, Material } from 'three'
import type { MaterialSlot } from '../store/configStore'

export type MaterialRegistry = Map<string, Material[]>

interface ModelLoaderProps {
  url: string
  onReady: (slots: MaterialSlot[], registry: MaterialRegistry) => void
  groupRef?: Ref<Group>
}

const prettify = (name: string) =>
  name
    .replace(/^MF[_-]?/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Material'

/** Loads a GLB, auto-frames it, and reports detected material slots. */
export function ModelLoader({ url, onReady, groupRef }: ModelLoaderProps) {
  const gltf = useGLTF(url)
  const object = useMemo(() => SkeletonUtils.clone(gltf.scene), [gltf.scene])

  const fit = useMemo(() => {
    const box = new THREE.Box3().setFromObject(object)
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const min = box.min.clone()
    const maxDim = Math.max(size.x, size.y, size.z) || 1
    const scale = 2.6 / maxDim
    // Center horizontally, rest the model's bottom on the ground plane
    const offset = new THREE.Vector3(
      -center.x * scale,
      -1.4 - min.y * scale,
      -center.z * scale,
    )
    return { scale, offset }
  }, [object])

  useEffect(() => {
    const registry: MaterialRegistry = new Map()
    const slots: MaterialSlot[] = []
    const slotByMat = new Map<string, string>()

    object.traverse((node) => {
      const mesh = node as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      for (const mat of mats) {
        // Accept any material with a color channel (PBR, basic, physical...)
        if (!('color' in mat)) continue
        let slotId = slotByMat.get(mat.uuid)
        if (!slotId) {
          slotId = mat.uuid
          slotByMat.set(mat.uuid, slotId)
          const label = prettify(mat.name || mesh.name || `Material ${slots.length + 1}`)
          slots.push({ id: slotId, label })
          registry.set(slotId, [])
        }
        registry.get(slotId)!.push(mat)
      }
    })

    onReady(slots, registry)
  }, [object, onReady])

  return (
    <group ref={groupRef} scale={fit.scale} position={fit.offset}>
      <primitive object={object} />
    </group>
  )
}
