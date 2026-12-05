import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Maximize2,
  Network,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EmptyState } from '@/src/components/common/EmptyState';
import type {
  GraphEdge,
  GraphEntity,
  GraphEntityType,
  GraphRelationType,
} from '@/src/types';

interface InteractiveKnowledgeGraphProps {
  entities: GraphEntity[];
  edges: GraphEdge[];
  focusedEntityId: string | null;
  onSelectEntity: (entityId: string | null) => void;
  onSelectKnowledgeUnit?: (unitId: string) => void;
}

const ENTITY_COLORS: Record<
  GraphEntityType,
  { fill: string; stroke: string; label: string }
> = {
  PERSON: { fill: '#2563EB', stroke: '#1D4ED8', label: 'Person' },
  PROJECT: { fill: '#0D9488', stroke: '#0F766E', label: 'Project' },
  MEETING: { fill: '#7C3AED', stroke: '#6D28D9', label: 'Meeting' },
  DECISION: { fill: '#D97706', stroke: '#B45309', label: 'Decision' },
  TECHNICAL_ISSUE: { fill: '#DC2626', stroke: '#B91C1C', label: 'Technical Issue' },
  POLICY: { fill: '#0284C7', stroke: '#0369A1', label: 'Policy' },
  DOCUMENT: { fill: '#475569', stroke: '#334155', label: 'Document' },
  EVENT: { fill: '#059669', stroke: '#047857', label: 'Event' },
};

const ALL_ENTITY_TYPES: GraphEntityType[] = [
  'PERSON',
  'PROJECT',
  'MEETING',
  'DECISION',
  'TECHNICAL_ISSUE',
  'POLICY',
  'DOCUMENT',
  'EVENT',
];

const ALL_RELATION_TYPES: GraphRelationType[] = [
  'MADE_DECISION',
  'BASED_ON',
  'DISCUSSED_IN',
  'RELATED_TO',
  'SUPERSEDES',
  'CONTRADICTS',
];

interface PositionedNode {
  entity: GraphEntity;
  x: number;
  y: number;
  radius: number;
}

/**
 * Deterministic radial-clustered + spring-relaxed layout so nodes never overlap
 * and cluster naturally by entity type and edge connectivity.
 */
function computeGraphLayout(
  entities: GraphEntity[],
  edges: GraphEdge[],
  width: number,
  height: number
): Map<string, PositionedNode> {
  const result = new Map<string, PositionedNode>();
  if (entities.length === 0) {
    return result;
  }

  const cx = width / 2;
  const cy = height / 2;

  // Group by entity type around a circle, then run lightweight deterministic spring iterations
  const byType = new Map<GraphEntityType, GraphEntity[]>();
  for (const ent of entities) {
    const list = byType.get(ent.type) ?? [];
    list.push(ent);
    byType.set(ent.type, list);
  }

  const typesPresent = Array.from(byType.keys());
  const positions = new Map<string, { x: number; y: number; r: number }>();

  typesPresent.forEach((type, tIdx) => {
    const group = byType.get(type) ?? [];
    const sectorAngle = (tIdx / Math.max(1, typesPresent.length)) * Math.PI * 2;
    const baseRadius = Math.min(width, height) * (entities.length > 20 ? 0.34 : 0.28);

    group.forEach((ent, idx) => {
      const spread = (idx - (group.length - 1) / 2) * 0.28;
      const ringOffset = (idx % 2) * 58;
      const angle = sectorAngle + spread;
      const dist = baseRadius + ringOffset;
      const radius = Math.min(24, 13 + Math.min(ent.mentionCount, 6) * 1.6);
      positions.set(ent.id, {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        r: radius,
      });
    });
  });

  // 40 deterministic relaxation steps (repulsion between nodes + gentle attraction along edges)
  const ids = entities.map((e) => e.id);
  for (let iter = 0; iter < 40; iter += 1) {
    const forces = new Map<string, { fx: number; fy: number }>();
    for (const id of ids) {
      forces.set(id, { fx: 0, fy: 0 });
    }

    // Repulsion
    for (let i = 0; i < ids.length; i += 1) {
      const pA = positions.get(ids[i])!;
      for (let j = i + 1; j < ids.length; j += 1) {
        const pB = positions.get(ids[j])!;
        const dx = pA.x - pB.x;
        const dy = pA.y - pB.y;
        const distSq = Math.max(120, dx * dx + dy * dy);
        const dist = Math.sqrt(distSq);
        const repulse = 4600 / distSq;
        const fx = (dx / dist) * repulse;
        const fy = (dy / dist) * repulse;
        forces.get(ids[i])!.fx += fx;
        forces.get(ids[i])!.fy += fy;
        forces.get(ids[j])!.fx -= fx;
        forces.get(ids[j])!.fy -= fy;
      }
    }

    // Edge springs
    for (const edge of edges) {
      const pA = positions.get(edge.sourceEntityId);
      const pB = positions.get(edge.targetEntityId);
      if (!pA || !pB) continue;
      const dx = pB.x - pA.x;
      const dy = pB.y - pA.y;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const targetLen = 145;
      const pull = (dist - targetLen) * 0.035;
      const fx = (dx / dist) * pull;
      const fy = (dy / dist) * pull;
      forces.get(edge.sourceEntityId)!.fx += fx;
      forces.get(edge.sourceEntityId)!.fy += fy;
      forces.get(edge.targetEntityId)!.fx -= fx;
      forces.get(edge.targetEntityId)!.fy -= fy;
    }

    // Center gravity + clamp
    for (const id of ids) {
      const p = positions.get(id)!;
      const f = forces.get(id)!;
      f.fx += (cx - p.x) * 0.012;
      f.fy += (cy - p.y) * 0.012;
      p.x = Math.max(70, Math.min(width - 70, p.x + Math.max(-18, Math.min(18, f.fx))));
      p.y = Math.max(60, Math.min(height - 60, p.y + Math.max(-18, Math.min(18, f.fy))));
    }
  }

  for (const ent of entities) {
    const p = positions.get(ent.id)!;
    result.set(ent.id, { entity: ent, x: p.x, y: p.y, radius: p.r });
  }
  return result;
}

export function InteractiveKnowledgeGraph({
  entities,
  edges,
  focusedEntityId,
  onSelectEntity,
  onSelectKnowledgeUnit,
}: InteractiveKnowledgeGraphProps) {
  const [typeFilter, setTypeFilter] = useState<GraphEntityType | 'ALL'>('ALL');
  const [relationFilter, setRelationFilter] = useState<GraphRelationType | 'ALL'>('ALL');
  const [hopDepth, setHopDepth] = useState<number>(2);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(
    null
  );

  const canvasWidth = 860;
  const canvasHeight = 520;

  const visibleEntities = useMemo(() => {
    if (typeFilter === 'ALL') return entities;
    return entities.filter((e) => e.type === typeFilter);
  }, [entities, typeFilter]);

  const visibleEntityIds = useMemo(
    () => new Set(visibleEntities.map((e) => e.id)),
    [visibleEntities]
  );

  const visibleEdges = useMemo(() => {
    return edges.filter(
      (e) =>
        visibleEntityIds.has(e.sourceEntityId) &&
        visibleEntityIds.has(e.targetEntityId) &&
        (relationFilter === 'ALL' || e.type === relationFilter)
    );
  }, [edges, visibleEntityIds, relationFilter]);

  const layoutMap = useMemo(
    () => computeGraphLayout(visibleEntities, visibleEdges, canvasWidth, canvasHeight),
    [visibleEntities, visibleEdges]
  );

  // Compute N-hop neighborhood highlight when an entity is selected
  const neighborhoodIds = useMemo(() => {
    if (!focusedEntityId || !visibleEntityIds.has(focusedEntityId)) {
      return null;
    }
    const visited = new Set<string>([focusedEntityId]);
    let frontier = new Set<string>([focusedEntityId]);
    for (let h = 0; h < hopDepth; h += 1) {
      const next = new Set<string>();
      for (const edge of visibleEdges) {
        if (frontier.has(edge.sourceEntityId) && !visited.has(edge.targetEntityId)) {
          visited.add(edge.targetEntityId);
          next.add(edge.targetEntityId);
        }
        if (frontier.has(edge.targetEntityId) && !visited.has(edge.sourceEntityId)) {
          visited.add(edge.sourceEntityId);
          next.add(edge.sourceEntityId);
        }
      }
      frontier = next;
      if (frontier.size === 0) break;
    }
    return visited;
  }, [focusedEntityId, visibleEntityIds, visibleEdges, hopDepth]);

  useEffect(() => {
    if (focusedEntityId && !entities.some((e) => e.id === focusedEntityId)) {
      onSelectEntity(null);
    }
  }, [entities, focusedEntityId, onSelectEntity]);

  const selectedEntity = focusedEntityId
    ? entities.find((e) => e.id === focusedEntityId) ?? null
    : null;

  const selectedEntityEdges = useMemo(() => {
    if (!selectedEntity) return [];
    return edges.filter(
      (e) =>
        e.sourceEntityId === selectedEntity.id ||
        e.targetEntityId === selectedEntity.id
    );
  }, [edges, selectedEntity]);

  const entityNameById = useMemo(
    () => new Map(entities.map((e) => [e.id, e])),
    [entities]
  );

  if (entities.length === 0) {
    return (
      <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        <EmptyState
          icon={<Network className="w-5 h-5" />}
          title="Knowledge graph is empty"
          description="Process documents or trigger knowledge sync to extract People, Projects, Meetings, Decisions, Technical Issues, Policies, Events, and their typed relationships."
        />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Main Interactive SVG Graph */}
      <div className="lg:col-span-8 space-y-3">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by entity type"
              value={typeFilter}
              onChange={(e) =>
                setTypeFilter(e.target.value as GraphEntityType | 'ALL')
              }
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All entity types ({entities.length})</option>
              {ALL_ENTITY_TYPES.map((t) => (
                <option key={t} value={t}>
                  {ENTITY_COLORS[t].label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by relationship type"
              value={relationFilter}
              onChange={(e) =>
                setRelationFilter(e.target.value as GraphRelationType | 'ALL')
              }
              className="h-8 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs text-slate-700 dark:text-slate-200"
            >
              <option value="ALL">All relationships ({edges.length})</option>
              {ALL_RELATION_TYPES.map((r) => (
                <option key={r} value={r}>
                  {r.replace(/_/g, ' ')}
                </option>
              ))}
            </select>

            {focusedEntityId && (
              <select
                aria-label="Neighborhood hop highlight"
                value={hopDepth}
                onChange={(e) => setHopDepth(Number(e.target.value))}
                className="h-8 px-2.5 rounded-lg border border-blue-300 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-950/30 text-xs text-blue-700 dark:text-blue-300"
              >
                <option value={1}>Highlight 1 hop</option>
                <option value={2}>Highlight 2 hops</option>
                <option value={3}>Highlight 3 hops</option>
              </select>
            )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setZoom((z) => Math.min(2.2, Number((z + 0.2).toFixed(2))))}
              title="Zoom in"
              aria-label="Zoom in"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomIn className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setZoom((z) => Math.max(0.55, Number((z - 0.2).toFixed(2))))}
              title="Zoom out"
              aria-label="Zoom out"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ZoomOut className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setZoom(1);
                setPan({ x: 0, y: 0 });
                onSelectEntity(null);
              }}
              title="Reset view"
              aria-label="Reset view"
              className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Graph Canvas */}
        <div
          className={`rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 overflow-hidden select-none ${
            dragging ? 'cursor-grabbing' : 'cursor-grab'
          }`}
          onMouseDown={(e) => {
            if ((e.target as HTMLElement).closest('[data-node-id]')) {
              return;
            }
            setDragging(true);
            dragStartRef.current = {
              x: e.clientX,
              y: e.clientY,
              panX: pan.x,
              panY: pan.y,
            };
          }}
          onMouseMove={(e) => {
            if (!dragging || !dragStartRef.current) return;
            const dx = e.clientX - dragStartRef.current.x;
            const dy = e.clientY - dragStartRef.current.y;
            setPan({
              x: dragStartRef.current.panX + dx,
              y: dragStartRef.current.panY + dy,
            });
          }}
          onMouseUp={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
          onMouseLeave={() => {
            setDragging(false);
            dragStartRef.current = null;
          }}
        >
          <svg
            viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
            className="w-full h-[520px] block"
            role="img"
            aria-label="Interactive Knowledge Graph"
          >
            <defs>
              <marker
                id="kg-arrow"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#94A3B8" />
              </marker>
              <marker
                id="kg-arrow-active"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#2563EB" />
              </marker>
              <marker
                id="kg-arrow-conflict"
                viewBox="0 0 10 10"
                refX="9"
                refY="5"
                markerWidth="6"
                markerHeight="6"
                orient="auto-start-reverse"
              >
                <path d="M 0 1 L 10 5 L 0 9 z" fill="#DC2626" />
              </marker>
            </defs>

            <g
              transform={`translate(${pan.x + (canvasWidth * (1 - zoom)) / 2}, ${
                pan.y + (canvasHeight * (1 - zoom)) / 2
              }) scale(${zoom})`}
            >
              {/* Edges */}
              {visibleEdges.map((edge) => {
                const src = layoutMap.get(edge.sourceEntityId);
                const tgt = layoutMap.get(edge.targetEntityId);
                if (!src || !tgt) return null;

                const dx = tgt.x - src.x;
                const dy = tgt.y - src.y;
                const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
                const x1 = src.x + (dx / dist) * (src.radius + 3);
                const y1 = src.y + (dy / dist) * (src.radius + 3);
                const x2 = tgt.x - (dx / dist) * (tgt.radius + 7);
                const y2 = tgt.y - (dy / dist) * (tgt.radius + 7);

                const inFocus =
                  !neighborhoodIds ||
                  (neighborhoodIds.has(edge.sourceEntityId) &&
                    neighborhoodIds.has(edge.targetEntityId));
                const isDirect =
                  focusedEntityId === edge.sourceEntityId ||
                  focusedEntityId === edge.targetEntityId;
                const isConflict = edge.type === 'CONTRADICTS';
                const isSupersedes = edge.type === 'SUPERSEDES';

                const stroke = isConflict
                  ? '#DC2626'
                  : isSupersedes
                    ? '#D97706'
                    : isDirect
                      ? '#2563EB'
                      : '#94A3B8';

                const midX = (x1 + x2) / 2;
                const midY = (y1 + y2) / 2;

                return (
                  <g key={edge.id} opacity={inFocus ? 1 : 0.16}>
                    <line
                      x1={x1}
                      y1={y1}
                      x2={x2}
                      y2={y2}
                      stroke={stroke}
                      strokeWidth={isDirect || isConflict || isSupersedes ? 2 : 1.25}
                      strokeDasharray={isConflict ? '5 3' : undefined}
                      markerEnd={
                        isConflict
                          ? 'url(#kg-arrow-conflict)'
                          : isDirect
                            ? 'url(#kg-arrow-active)'
                            : 'url(#kg-arrow)'
                      }
                    />
                    {(isDirect || visibleEdges.length <= 24 || isConflict || isSupersedes) && (
                      <text
                        x={midX}
                        y={midY - 4}
                        textAnchor="middle"
                        className="fill-slate-500 dark:fill-slate-400 text-[9px] font-mono pointer-events-none"
                      >
                        {edge.type.replace(/_/g, ' ')}
                      </text>
                    )}
                  </g>
                );
              })}

              {/* Nodes */}
              {Array.from(layoutMap.values()).map(({ entity, x, y, radius }) => {
                const palette = ENTITY_COLORS[entity.type];
                const isSelected = entity.id === focusedEntityId;
                const inFocus = !neighborhoodIds || neighborhoodIds.has(entity.id);
                const shortName =
                  entity.canonicalName.length > 22
                    ? `${entity.canonicalName.slice(0, 20)}…`
                    : entity.canonicalName;

                return (
                  <g
                    key={entity.id}
                    data-node-id={entity.id}
                    transform={`translate(${x}, ${y})`}
                    opacity={inFocus ? 1 : 0.2}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectEntity(isSelected ? null : entity.id);
                    }}
                    className="cursor-pointer"
                  >
                    {isSelected && (
                      <circle
                        r={radius + 6}
                        fill="none"
                        stroke="#2563EB"
                        strokeWidth={2}
                        strokeDasharray="3 2"
                      />
                    )}
                    <circle
                      r={radius}
                      fill={palette.fill}
                      stroke={palette.stroke}
                      strokeWidth={1.75}
                    />
                    <text
                      y={radius + 14}
                      textAnchor="middle"
                      className="fill-slate-800 dark:fill-slate-200 text-[11px] font-medium pointer-events-none"
                    >
                      {shortName}
                    </text>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>

        {/* Explicit Color + Text Legend */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-1 text-xs text-slate-600 dark:text-slate-400">
          {ALL_ENTITY_TYPES.map((type) => (
            <span key={type} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: ENTITY_COLORS[type].fill }}
                aria-hidden="true"
              />
              <span>{ENTITY_COLORS[type].label}</span>
            </span>
          ))}
        </div>
      </div>

      {/* Right Column: Entity Inspector */}
      <div className="lg:col-span-4">
        <div className="rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sticky top-6">
          {!selectedEntity ? (
            <div className="py-10 text-center space-y-2">
              <Maximize2 className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
                Inspect a graph node
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Click any entity in the Knowledge Graph to highlight its 1–3 hop
                neighborhood, inspect resolved aliases, and trace connected
                decisions, meetings, and documents.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span
                      className="w-2.5 h-2.5 rounded-full"
                      style={{
                        backgroundColor: ENTITY_COLORS[selectedEntity.type].fill,
                      }}
                    />
                    {ENTITY_COLORS[selectedEntity.type].label}
                  </span>
                  <span className="text-[11px] font-mono tabular-nums text-slate-400">
                    {selectedEntity.mentionCount} mention(s)
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-semibold text-slate-900 dark:text-slate-100">
                  {selectedEntity.canonicalName}
                </h3>
                {selectedEntity.description && (
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {selectedEntity.description}
                  </p>
                )}
              </div>

              {selectedEntity.aliases.length > 0 && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Resolved Aliases
                  </p>
                  <p className="text-xs text-slate-700 dark:text-slate-300">
                    {selectedEntity.aliases.join(', ')}
                  </p>
                </div>
              )}

              <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  Connected Relationships ({selectedEntityEdges.length})
                </p>
                {selectedEntityEdges.length === 0 ? (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    No direct edges connected to this entity.
                  </p>
                ) : (
                  <ul className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
                    {selectedEntityEdges.map((edge) => {
                      const isOutgoing = edge.sourceEntityId === selectedEntity.id;
                      const otherId = isOutgoing
                        ? edge.targetEntityId
                        : edge.sourceEntityId;
                      const other = entityNameById.get(otherId);
                      return (
                        <li
                          key={edge.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 p-2.5 text-xs space-y-1"
                        >
                          <div className="flex flex-wrap items-center gap-1">
                            <span className="font-mono text-[11px] text-blue-600 dark:text-blue-400">
                              {isOutgoing ? '→' : '←'} {edge.type.replace(/_/g, ' ')}
                            </span>
                            <button
                              type="button"
                              onClick={() => onSelectEntity(otherId)}
                              className="font-medium text-slate-900 dark:text-slate-100 hover:underline"
                            >
                              {other?.canonicalName ?? otherId}
                            </button>
                          </div>
                          {edge.evidence && (
                            <p className="text-slate-600 dark:text-slate-400 leading-relaxed">
                              {edge.evidence}
                            </p>
                          )}
                          <p className="text-[11px] text-slate-400 dark:text-slate-500">
                            {edge.sourceDocumentName} · {edge.sourceReference}
                          </p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {selectedEntity.knowledgeUnitIds.length > 0 && onSelectKnowledgeUnit && (
                <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                    Linked Knowledge Units ({selectedEntity.knowledgeUnitIds.length})
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedEntity.knowledgeUnitIds.slice(0, 6).map((kuId) => (
                      <button
                        key={kuId}
                        type="button"
                        onClick={() => onSelectKnowledgeUnit(kuId)}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 font-mono text-[11px] text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                      >
                        {kuId}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
