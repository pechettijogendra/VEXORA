const items = [
  'THREE.JS',
  'REACT',
  'TYPESCRIPT',
  'GLB / GLTF',
  'PBR MATERIALS',
  'WEBGL',
  'OPEN SOURCE',
  'ZERO CONFIG',
]

export function Marquee() {
  const row = [...items, ...items]
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {row.map((item, i) => (
          <span key={i} className="marquee-item">
            {item}
            <span className="marquee-dot">◆</span>
          </span>
        ))}
      </div>
    </div>
  )
}
