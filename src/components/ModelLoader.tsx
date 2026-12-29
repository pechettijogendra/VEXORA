import { useEffect, useMemo, type Ref } from 'react'
import { useGLTF } from '@react-three/drei'
import { SkeletonUtils } from 'three-stdlib'
import * as THREE from 'three'
import type { Group, Material, Object3D } from 'three'
import type { MaterialSlot } from '../store/configStore'

export type MaterialRegistry = Map<string, Material[]>
export type NodeRegistry = Map<string, Object3D>

export interface ModelStats {
  meshes: number
  materials: number
  triangles: number
  dimensions: { x: number; y: number; z: number }
}

/** One node in the model hierarchy tree (mesh or group). */
export interface SceneNode {
  id: string
  name: string
  type: 'MESH' | 'GROUP' | 'OBJECT'
  slotId: string | null
  children: SceneNode[]
}

export interface ModelInfo {
  slots: MaterialSlot[]
  registry: MaterialRegistry
  stats: ModelStats
  nodes: SceneNode[]
  nodeMap: NodeRegistry
}

interface ModelLoaderProps {
  url: string
  onReady: (info: ModelInfo) => void
  groupRef?: Ref<Group>
  /** Horizontal offset so multiple models sit side by side. */
  xOffset?: number
  /** Prefix applied to node names (multi-model scenes). */
  namePrefix?: string
}

const prettify = (name: string) =>
  name
    .replace(/^MF[_-]?/i, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase()) || 'Material'

const nodeName = (o: Object3D, fallback: string) =>
  o.name?.trim() || fallback

/** Loads a GLB, auto-frames it, and reports slots + hierarchy + stats. */
export function ModelLoader({ url, onReady, groupRef, xOffset = 0, namePrefix = '' }: ModelLoaderProps) {
  const gltf = useGLTF(url)
  const object = useMemo(() => {
    const cloned = SkeletonUtils.clone(gltf.scene)
    // SkeletonUtils shares material instances between clones — clone them
    // per load so multi-model scenes get independent material slots.
    cloned.traverse((o) => {
      const mesh = o as THREE.Mesh
      if (!mesh.isMesh) return
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material]
      const clonedMats = mats.map((m) => m.clone())
      mesh.material = Array.isArray(mesh.material)
        ? clonedMats
        : clonedMats[0]
    })
    return cloned
  }, [gltf.scene])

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
    return { scale, offset, size }
  }, [object])

  useEffect(() => {
    const registry: MaterialRegistry = new Map()
    const slots: MaterialSlot[] = []
    const slotByMat = new Map<string, string>()
    const nodeMap: NodeRegistry = new Map()

    const slotIdFor = (mat: Material): string => {
      let slotId = slotByMat.get(mat.uuid)
      if (!slotId) {
        slotId = mat.uuid
        slotByMat.set(mat.uuid, slotId)
        const mesh = currentMesh
        const label = prettify(
          mat.name || mesh?.name || `Material ${slots.length + 1}`,
        )
        slots.push({ id: slotId, label })
        registry.set(slotId, [])
      }
      return slotId
    }

    // Build hierarchy + material registry in one traversal
    let currentMesh: THREE.Mesh | null = null
    const buildNode = (o: Object3D): SceneNode => {
      nodeMap.set(o.uuid, o)
      const mesh = o as THREE.Mesh
      const isMesh = mesh.isMesh === true
      let slotId: string | null = null
      if (isMesh) {
        currentMesh = mesh
        const mats = Array.isArray(mesh.material)
          ? mesh.material
          : [mesh.material]
        for (const mat of mats) {
          if (!('color' in mat)) continue
          if (!mat.userData.origColor && (mat as { color?: THREE.Color }).color) {
            mat.userData.origColor = (
              mat as unknown as { color: THREE.Color }
            ).color.clone()
          }
          const id = slotIdFor(mat)
          registry.get(id)!.push(mat)
          slotId = slotId ?? id
        }
        currentMesh = null
      }
      const type: SceneNode['type'] = isMesh
        ? 'MESH'
        : o.children.length > 0
          ? 'GROUP'
          : 'OBJECT'
      const base = nodeName(o, type === 'MESH' ? 'Mesh' : type === 'GROUP' ? 'Group' : 'Node')
      return {
        id: o.uuid,
        name: namePrefix ? `${namePrefix}/${base}` : base,
        type,
        slotId,
        children: o.children.map(buildNode),
      }
    }

    const nodes = object.children.map(buildNode)

    // Stats
    let meshes = 0
    let triangles = 0
    object.traverse((node) => {
      const m = node as THREE.Mesh
      if (!m.isMesh) return
      meshes++
      const geo = m.geometry
      const index = geo?.index
      const posCount = geo?.attributes?.position?.count ?? 0
      triangles += Math.floor((index ? index.count : posCount) / 3)
    })

    onReady({
      slots,
      registry,
      stats: {
        meshes,
        materials: slots.length,
        triangles,
        dimensions: {
          x: +fit.size.x.toFixed(2),
          y: +fit.size.y.toFixed(2),
          z: +fit.size.z.toFixed(2),
        },
      },
      nodes,
      nodeMap,
    })
  }, [object, onReady, fit, namePrefix])

  return (
    <group ref={groupRef} scale={fit.scale} position={[fit.offset.x + xOffset, fit.offset.y, fit.offset.z]}>
      <primitive object={object} />
    </group>
  )
}
