import { useState } from 'react'
import type { SceneNode } from './ModelLoader'

interface HierarchyProps {
  nodes: SceneNode[]
  hidden: Set<string>
  selectedId: string | null
  onSelect: (node: SceneNode) => void
  onToggleVisible: (node: SceneNode) => void
}

function NodeRow({
  node,
  depth,
  hidden,
  selectedId,
  onSelect,
  onToggleVisible,
}: {
  node: SceneNode
  depth: number
  hidden: Set<string>
  selectedId: string | null
  onSelect: (n: SceneNode) => void
  onToggleVisible: (n: SceneNode) => void
}) {
  const [open, setOpen] = useState(depth < 2)
  const hasChildren = node.children.length > 0
  const isHidden = hidden.has(node.id)
  const isSelected = selectedId === node.id

  return (
    <div>
      <div
        className={`hier-row mono ${isSelected ? 'active' : ''} ${isHidden ? 'hidden' : ''}`}
        style={{ paddingLeft: 8 + depth * 14 }}
      >
        {hasChildren ? (
          <button
            className="hier-toggle"
            onClick={() => setOpen((v) => !v)}
            aria-label={open ? 'Collapse' : 'Expand'}
          >
            {open ? '▾' : '▸'}
          </button>
        ) : (
          <span className="hier-toggle" />
        )}
        <button className="hier-name" onClick={() => onSelect(node)} title={node.name}>
          {node.type === 'MESH' ? '◈' : node.type === 'GROUP' ? '▣' : '·'} {node.name}
        </button>
        <button
          className={`hier-eye ${isHidden ? 'off' : ''}`}
          onClick={() => onToggleVisible(node)}
          title={isHidden ? 'Show' : 'Hide'}
          aria-label={isHidden ? 'Show node' : 'Hide node'}
        >
          {isHidden ? '⊘' : '◉'}
        </button>
      </div>
      {open &&
        node.children.map((c) => (
          <NodeRow
            key={c.id}
            node={c}
            depth={depth + 1}
            hidden={hidden}
            selectedId={selectedId}
            onSelect={onSelect}
            onToggleVisible={onToggleVisible}
          />
        ))}
    </div>
  )
}

/** Expandable scene hierarchy with per-node visibility toggles. */
export function Hierarchy({ nodes, hidden, selectedId, onSelect, onToggleVisible }: HierarchyProps) {
  if (!nodes.length) return null
  return (
    <div className="hierarchy">
      {nodes.map((n) => (
        <NodeRow
          key={n.id}
          node={n}
          depth={0}
          hidden={hidden}
          selectedId={selectedId}
          onSelect={onSelect}
          onToggleVisible={onToggleVisible}
        />
      ))}
    </div>
  )
}
