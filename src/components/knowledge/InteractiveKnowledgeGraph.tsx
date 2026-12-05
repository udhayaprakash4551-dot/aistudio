import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowUpRight,
  Compass,
  ExternalLink,
  FileText,
  Focus,
  Maximize2,
  Minimize2,
  Network,
  RotateCcw,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { EmptyState } from '@/src/components/common/EmptyState';
import { useDocuments } from '@/src/hooks/useDocuments';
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
  { fill: string; lightFill: string; stroke: string; label: string }
> = {
  PERSON: {
    fill: '#2563EB',
    lightFill: '#60A5FA',
    stroke: '#1D4ED8',
    label: 'Person',
  },
  PROJECT: {
    fill: '#0D9488',
    lightFill: '#2DD4BF',
    stroke: '#0F766E',
    label: 'Project',
  },
  MEETING: {
    fill: '#7C3AED',
    lightFill: '#A78BFA',
    stroke: '#6D28D9',
    label: 'Meeting',
  },
  DECISION: {
    fill: '#D97706',
    lightFill: '#FBBF24',
    stroke: '#B45309',
    label: 'Decision',
  },
  TECHNICAL_ISSUE: {
    fill: '#DC2626',
    lightFill: '#F87171',
    stroke: '#B91C1C',
    label: 'Technical Issue',
  },
  POLICY: {
    fill: '#0284C7',
    lightFill: '#38BDF8',
    stroke: '#0369A1',
    label: 'Policy',
  },
  DOCUMENT: {
    fill: '#475569',
    lightFill: '#94A3B8',
    stroke: '#334155',
    label: 'Document',
  },
  EVENT: {
    fill: '#059669',
    lightFill: '#34D399',
    stroke: '#047857',
    label: 'Event',
  },
};

const RELATION_LABELS: Record<GraphRelationType, string> = {
  MADE_DECISION: 'Made decision',
  BASED_ON: 'Based on',
  DISCUSSED_IN: 'Discussed in',
  RELATED_TO: 'Related to',
  SUPERSEDES: 'Supersedes',
  CONTRADICTS: 'Contradicts',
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
 * Deterministic radial-clustered + spring-relaxed layout with minimum-distance
 * separation so nodes and their labels remain well-spaced and readable.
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
    const baseRadius =
      Math.min(width, height) * (entities.length > 18 ? 0.36 : 0.3);

    group.forEach((ent, idx) => {
      const spread = (idx - (group.length - 1) / 2) * 0.32;
      const ringOffset = (idx % 2) * 68;
      const angle = sectorAngle + spread;
      const dist = baseRadius + ringOffset;
      const radius = Math.min(26, 15 + Math.min(ent.mentionCount, 6) * 1.7);
      positions.set(ent.id, {
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        r: radius,
      });
    });
  });

  // 48 deterministic relaxation iterations with stronger repulsion for clean label spacing
  const ids = entities.map((e) => e.id);
  for (let iter = 0; iter < 48; iter += 1) {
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
        const distSq = Math.max(140, dx * dx + dy * dy);
        const dist = Math.sqrt(distSq);
        const repulse = 8800 / distSq;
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
      const targetLen = 175;
      const pull = (dist - targetLen) * 0.032;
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
      f.fx += (cx - p.x) * 0.011;
      f.fy += (cy - p.y) * 0.011;
      p.x = Math.max(
        85,
        Math.min(width - 85, p.x + Math.max(-20, Math.min(20, f.fx)))
      );
      p.y = Math.max(
        70,
        Math.min(height - 75, p.y + Math.max(-20, Math.min(20, f.fy)))
      );
    }
  }

  // Final anti-overlap separation pass so labels never collide
  const minSeparation = 92;
  for (let pass = 0; pass < 6; pass += 1) {
    for (let i = 0; i < ids.length; i += 1) {
      const pA = positions.get(ids[i])!;
      for (let j = i + 1; j < ids.length; j += 1) {
        const pB = positions.get(ids[j])!;
        const dx = pB.x - pA.x;
        const dy = pB.y - pA.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < minSeparation) {
          const overlap = (minSeparation - dist) / 2;
          const ux = dist > 0.01 ? dx / dist : 1;
          const uy = dist > 0.01 ? dy / dist : 0;
          pA.x = Math.max(80, Math.min(width - 80, pA.x - ux * overlap));
          pA.y = Math.max(65, Math.min(height - 70, pA.y - uy * overlap));
          pB.x = Math.max(80, Math.min(width - 80, pB.x + ux * overlap));
          pB.y = Math.max(65, Math.min(height - 70, pB.y + uy * overlap));
        }
      }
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
  const navigate = useNavigate();
  const { documents } = useDocuments();

  const [typeFilter, setTypeFilter] = useState<GraphEntityType | 'ALL'>('ALL');
  const [relationFilter, setRelationFilter] = useState<GraphRelationType | 'ALL'>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [hopDepth, setHopDepth] = useState<number>(1);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [hoveredEntityId, setHoveredEntityId] = useState<string | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Support both canvas panning and dragging individual nodes
  const [draggingCanvas, setDraggingCanvas] = useState(false);
  const [draggingNodeId, setDraggingNodeId] = useState<string | null>(null);
  const [nodeOverrides, setNodeOverrides] = useState<
    Record<string, { x: number; y: number }>
  >({});

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragStartRef = useRef<{
    x: number;
    y: number;
    panX: number;
    panY: number;
  } | null>(null);
  const nodeDragRef = useRef<{
    id: string;
    startClientX: number;
    startClientY: number;
    origX: number;
    origY: number;
    moved: boolean;
  } | null>(null);

  const canvasWidth = 1040;
  const canvasHeight = 620;

  // Exit fullscreen on Escape key
  useEffect(() => {
    if (!isFullscreen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsFullscreen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isFullscreen]);

  // Count entities per category for the interactive legend
  const categoryCounts = useMemo(() => {
    const counts = new Map<GraphEntityType, number>();
    for (const type of ALL_ENTITY_TYPES) {
      counts.set(type, 0);
    }
    for (const ent of entities) {
      counts.set(ent.type, (counts.get(ent.type) ?? 0) + 1);
    }
    return counts;
  }, [entities]);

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

  const baseLayoutMap = useMemo(
    () =>
      computeGraphLayout(
        visibleEntities,
        visibleEdges,
        canvasWidth,
        canvasHeight
      ),
    [visibleEntities, visibleEdges]
  );

  // Merge computed layout with any user-dragged node position overrides
  const layoutMap = useMemo(() => {
    const merged = new Map<string, PositionedNode>();
    baseLayoutMap.forEach((node, id) => {
      const override = nodeOverrides[id];
      if (override) {
        merged.set(id, { ...node, x: override.x, y: override.y });
      } else {
        merged.set(id, node);
      }
    });
    return merged;
  }, [baseLayoutMap, nodeOverrides]);

  // Search matches
  const normalizedSearch = searchQuery.trim().toLowerCase();
  const searchMatchedIds = useMemo(() => {
    if (!normalizedSearch) return null;
    const matched = new Set<string>();
    for (const ent of visibleEntities) {
      const inName = ent.canonicalName.toLowerCase().includes(normalizedSearch);
      const inAlias = ent.aliases.some((a) =>
        a.toLowerCase().includes(normalizedSearch)
      );
      const inType = ENTITY_COLORS[ent.type].label
        .toLowerCase()
        .includes(normalizedSearch);
      if (inName || inAlias || inType) {
        matched.add(ent.id);
      }
    }
    return matched;
  }, [visibleEntities, normalizedSearch]);

  // Active focus entity (either selected or hovered)
  const activeHighlightId = focusedEntityId ?? hoveredEntityId;

  // Compute N-hop neighborhood highlight when an entity is selected or hovered
  const neighborhoodIds = useMemo(() => {
    if (!activeHighlightId || !visibleEntityIds.has(activeHighlightId)) {
      return null;
    }
    const effectiveHops = focusedEntityId ? hopDepth : 1;
    const visited = new Set<string>([activeHighlightId]);
    let frontier = new Set<string>([activeHighlightId]);
    for (let h = 0; h < effectiveHops; h += 1) {
      const next = new Set<string>();
      for (const edge of visibleEdges) {
        if (
          frontier.has(edge.sourceEntityId) &&
          !visited.has(edge.targetEntityId)
        ) {
          visited.add(edge.targetEntityId);
          next.add(edge.targetEntityId);
        }
        if (
          frontier.has(edge.targetEntityId) &&
          !visited.has(edge.sourceEntityId)
        ) {
          visited.add(edge.sourceEntityId);
          next.add(edge.sourceEntityId);
        }
      }
      frontier = next;
      if (frontier.size === 0) break;
    }
    return visited;
  }, [
    activeHighlightId,
    focusedEntityId,
    visibleEntityIds,
    visibleEdges,
    hopDepth,
  ]);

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

  // Connected documents for the selected entity
  const connectedDocuments = useMemo(() => {
    if (!selectedEntity) return [];
    const docMap = new Map<
      string,
      { id: string; name: string; existsInLibrary: boolean }
    >();
    const libraryDocById = new Map(documents.map((d) => [d.id, d]));

    for (const docId of selectedEntity.sourceDocumentIds) {
      const found = libraryDocById.get(docId);
      if (found) {
        docMap.set(docId, {
          id: docId,
          name: found.originalFileName || found.name,
          existsInLibrary: true,
        });
      }
    }

    for (const edge of selectedEntityEdges) {
      if (edge.sourceDocumentId && !docMap.has(edge.sourceDocumentId)) {
        const found = libraryDocById.get(edge.sourceDocumentId);
        docMap.set(edge.sourceDocumentId, {
          id: edge.sourceDocumentId,
          name:
            found?.originalFileName ||
            found?.name ||
            edge.sourceDocumentName ||
            edge.sourceDocumentId,
          existsInLibrary: Boolean(found),
        });
      }
    }

    return Array.from(docMap.values());
  }, [selectedEntity, selectedEntityEdges, documents]);

  // Fit visible nodes to screen
  const handleFitToScreen = useCallback(() => {
    const nodes = Array.from(layoutMap.values());
    if (nodes.length === 0) return;

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    for (const n of nodes) {
      minX = Math.min(minX, n.x - n.radius - 45);
      maxX = Math.max(maxX, n.x + n.radius + 45);
      minY = Math.min(minY, n.y - n.radius - 35);
      maxY = Math.max(maxY, n.y + n.radius + 45);
    }

    const boxW = Math.max(200, maxX - minX);
    const boxH = Math.max(160, maxY - minY);
    const scaleX = (canvasWidth - 90) / boxW;
    const scaleY = (canvasHeight - 90) / boxH;
    const nextZoom = Math.max(
      0.55,
      Math.min(1.65, Number(Math.min(scaleX, scaleY).toFixed(2)))
    );

    const boxCenterX = (minX + maxX) / 2;
    const boxCenterY = (minY + maxY) / 2;
    const nextPanX = (canvasWidth / 2 - boxCenterX) * nextZoom;
    const nextPanY = (canvasHeight / 2 - boxCenterY) * nextZoom;

    setZoom(nextZoom);
    setPan({ x: nextPanX, y: nextPanY });
  }, [layoutMap]);

  const handleResetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setNodeOverrides({});
    setSearchQuery('');
    setTypeFilter('ALL');
    setRelationFilter('ALL');
    onSelectEntity(null);
  }, [onSelectEntity]);

  // Pair index map so parallel edges between the same two nodes curve gently apart
  const edgeCurveOffsetMap = useMemo(() => {
    const pairCounts = new Map<string, number>();
    const edgeIndexInPair = new Map<string, number>();
    for (const edge of visibleEdges) {
      const key =
        edge.sourceEntityId < edge.targetEntityId
          ? `${edge.sourceEntityId}::${edge.targetEntityId}`
          : `${edge.targetEntityId}::${edge.sourceEntityId}`;
      const idx = pairCounts.get(key) ?? 0;
      edgeIndexInPair.set(edge.id, idx);
      pairCounts.set(key, idx + 1);
    }
    return edgeIndexInPair;
  }, [visibleEdges]);

  if (entities.length === 0) {
    return (
      <div className="rounded-2xl echo-glass-card">
        <EmptyState
          icon={<Network className="w-5 h-5" />}
          title="Knowledge graph is empty"
          description="Process documents or trigger knowledge sync to extract People, Projects, Meetings, Decisions, Technical Issues, Policies, Events, and their typed relationships."
        />
      </div>
    );
  }

  return (
    <div
      className={
        isFullscreen
          ? 'fixed inset-0 z-50 echo-soft-aurora-bg p-4 sm:p-6 overflow-y-auto flex flex-col gap-4'
          : 'relative'
      }
    >
      {/* Subtle Ambient Purple Lighting Behind the Graph */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-8 left-1/3 -translate-x-1/2 w-[75%] max-w-[920px] h-[420px] rounded-full blur-3xl opacity-80 dark:opacity-25 -z-10"
        style={{
          background:
            'radial-gradient(ellipse 75% 65% at 50% 45%, rgba(182, 158, 255, 0.25) 0%, rgba(214, 198, 255, 0.14) 50%, rgba(255, 255, 255, 0) 80%)',
        }}
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start flex-1">
        {/* Main Interactive SVG Graph Column */}
        <div className="lg:col-span-8 space-y-3.5">
          {/* Graph Controls Toolbar */}
          <div className="rounded-2xl echo-glass-card p-3 sm:p-3.5 flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              {/* Search Nodes Input */}
              <div className="relative flex-1 min-w-[210px] max-w-sm">
                <Search
                  className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (
                      e.key === 'Enter' &&
                      searchMatchedIds &&
                      searchMatchedIds.size > 0
                    ) {
                      const firstId = Array.from(searchMatchedIds)[0];
                      onSelectEntity(firstId);
                    }
                  }}
                  placeholder="Search nodes by name or category..."
                  aria-label="Search nodes"
                  className="w-full h-9 pl-8 pr-8 rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-purple-400 focus:ring-2 focus:ring-purple-300/30 transition-all"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Clear node search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Category, Relationship & Hop Filters */}
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by category"
                  value={typeFilter}
                  onChange={(e) =>
                    setTypeFilter(e.target.value as GraphEntityType | 'ALL')
                  }
                  className="h-9 px-3 rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-purple-400"
                >
                  <option value="ALL">All categories ({entities.length})</option>
                  {ALL_ENTITY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {ENTITY_COLORS[t].label} ({categoryCounts.get(t) ?? 0})
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by relationship type"
                  value={relationFilter}
                  onChange={(e) =>
                    setRelationFilter(e.target.value as GraphRelationType | 'ALL')
                  }
                  className="h-9 px-3 rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-purple-400"
                >
                  <option value="ALL">All connections ({edges.length})</option>
                  {ALL_RELATION_TYPES.map((r) => (
                    <option key={r} value={r}>
                      {RELATION_LABELS[r]}
                    </option>
                  ))}
                </select>

                {focusedEntityId && (
                  <select
                    aria-label="Connection depth"
                    value={hopDepth}
                    onChange={(e) => setHopDepth(Number(e.target.value))}
                    className="h-9 px-3 rounded-xl border border-purple-300 dark:border-purple-700 bg-purple-50/80 dark:bg-purple-950/40 text-xs font-medium text-purple-800 dark:text-purple-200"
                  >
                    <option value={1}>Direct connections (1 hop)</option>
                    <option value={2}>Extended network (2 hops)</option>
                    <option value={3}>Broad network (3 hops)</option>
                  </select>
                )}
              </div>

              {/* View & Zoom Controls: Zoom In, Zoom Out, Fit to Screen, Reset, Fullscreen */}
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.max(0.45, Number((z - 0.18).toFixed(2))))
                  }
                  title="Zoom out"
                  aria-label="Zoom out"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>

                <span className="px-2 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300 select-none">
                  {Math.round(zoom * 100)}%
                </span>

                <button
                  type="button"
                  onClick={() =>
                    setZoom((z) => Math.min(2.4, Number((z + 0.18).toFixed(2))))
                  }
                  title="Zoom in"
                  aria-label="Zoom in"
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>

                <button
                  type="button"
                  onClick={handleFitToScreen}
                  title="Fit graph to screen"
                  aria-label="Fit graph to screen"
                  className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <Focus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Fit</span>
                </button>

                <button
                  type="button"
                  onClick={handleResetView}
                  title="Reset view"
                  aria-label="Reset view"
                  className="h-9 px-2.5 inline-flex items-center gap-1.5 rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Reset</span>
                </button>

                <button
                  type="button"
                  onClick={() => setIsFullscreen((prev) => !prev)}
                  title={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
                  className="h-9 w-9 inline-flex items-center justify-center rounded-xl border border-purple-200/80 dark:border-slate-700 bg-white/90 dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 transition-all cursor-pointer"
                >
                  {isFullscreen ? (
                    <Minimize2 className="w-3.5 h-3.5" />
                  ) : (
                    <Maximize2 className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            </div>

            {searchMatchedIds && (
              <div className="flex items-center justify-between px-1 text-xs text-slate-600 dark:text-slate-300">
                <span>
                  Found{' '}
                  <strong className="font-mono text-purple-700 dark:text-purple-300">
                    {searchMatchedIds.size}
                  </strong>{' '}
                  matching node{searchMatchedIds.size === 1 ? '' : 's'} for &ldquo;
                  {searchQuery.trim()}&rdquo;
                </span>
                {searchMatchedIds.size > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const firstId = Array.from(searchMatchedIds)[0];
                      onSelectEntity(firstId);
                    }}
                    className="text-xs font-medium text-purple-700 dark:text-purple-300 hover:underline cursor-pointer"
                  >
                    Focus first match
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Soft Aurora Interactive Graph Canvas */}
          <div
            className={`relative rounded-2xl overflow-hidden border border-purple-200/75 dark:border-slate-800 shadow-[0_14px_38px_-14px_rgba(124,92,224,0.13),0_2px_10px_-2px_rgba(15,23,42,0.04)] select-none ${
              draggingCanvas || draggingNodeId
                ? 'cursor-grabbing'
                : 'cursor-grab'
            }`}
            style={{
              background:
                'radial-gradient(ellipse 80% 60% at 22% 24%, rgba(206, 190, 255, 0.34) 0%, rgba(230, 220, 255, 0.16) 45%, rgba(255, 255, 255, 0) 78%), radial-gradient(ellipse 75% 60% at 82% 76%, rgba(196, 178, 255, 0.28) 0%, rgba(235, 228, 255, 0.14) 48%, rgba(255, 255, 255, 0) 80%), linear-gradient(180deg, #F8F5FF 0%, #FDFCFF 52%, #F6F2FF 100%)',
            }}
            onWheel={(e) => {
              e.preventDefault();
              const delta = e.deltaY < 0 ? 0.12 : -0.12;
              setZoom((z) =>
                Math.max(0.45, Math.min(2.4, Number((z + delta).toFixed(2))))
              );
            }}
            onMouseDown={(e) => {
              if ((e.target as HTMLElement).closest('[data-node-id]')) {
                return;
              }
              setDraggingCanvas(true);
              dragStartRef.current = {
                x: e.clientX,
                y: e.clientY,
                panX: pan.x,
                panY: pan.y,
              };
            }}
            onMouseMove={(e) => {
              if (draggingNodeId && nodeDragRef.current && svgRef.current) {
                const rect = svgRef.current.getBoundingClientRect();
                const scaleX = canvasWidth / Math.max(1, rect.width);
                const scaleY = canvasHeight / Math.max(1, rect.height);
                const dx =
                  ((e.clientX - nodeDragRef.current.startClientX) * scaleX) /
                  zoom;
                const dy =
                  ((e.clientY - nodeDragRef.current.startClientY) * scaleY) /
                  zoom;
                if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
                  nodeDragRef.current.moved = true;
                }
                const nextX = Math.max(
                  50,
                  Math.min(canvasWidth - 50, nodeDragRef.current.origX + dx)
                );
                const nextY = Math.max(
                  50,
                  Math.min(canvasHeight - 55, nodeDragRef.current.origY + dy)
                );
                setNodeOverrides((prev) => ({
                  ...prev,
                  [draggingNodeId]: { x: nextX, y: nextY },
                }));
                return;
              }

              if (!draggingCanvas || !dragStartRef.current) return;
              const dx = e.clientX - dragStartRef.current.x;
              const dy = e.clientY - dragStartRef.current.y;
              setPan({
                x: dragStartRef.current.panX + dx,
                y: dragStartRef.current.panY + dy,
              });
            }}
            onMouseUp={() => {
              setDraggingCanvas(false);
              setDraggingNodeId(null);
              dragStartRef.current = null;
            }}
            onMouseLeave={() => {
              setDraggingCanvas(false);
              setDraggingNodeId(null);
              dragStartRef.current = null;
            }}
            onClick={(e) => {
              if (
                !(e.target as HTMLElement).closest('[data-node-id]') &&
                focusedEntityId
              ) {
                onSelectEntity(null);
              }
            }}
          >
            {/* Floating Helper Pill at Top-Left of Canvas */}
            <div className="pointer-events-none absolute top-3.5 left-4 z-10 inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/80 dark:bg-slate-900/80 backdrop-blur-md border border-purple-200/70 dark:border-slate-700 text-[11px] text-slate-600 dark:text-slate-300 shadow-2xs">
              <Sparkles className="w-3 h-3 text-purple-600 dark:text-purple-400" />
              <span>
                Click a node to inspect · Drag nodes or canvas to explore · Scroll
                to zoom
              </span>
            </div>

            <svg
              ref={svgRef}
              viewBox={`0 0 ${canvasWidth} ${canvasHeight}`}
              className={`w-full ${
                isFullscreen ? 'h-[calc(100vh-210px)]' : 'h-[560px]'
              } block`}
              role="img"
              aria-label="Interactive Knowledge Graph"
            >
              <defs>
                {/* Subtle Soft Aurora Mesh Pattern */}
                <pattern
                  id="kg-aurora-mesh"
                  width="32"
                  height="32"
                  patternUnits="userSpaceOnUse"
                >
                  <circle
                    cx="16"
                    cy="16"
                    r="1"
                    fill="rgba(139, 92, 246, 0.16)"
                  />
                </pattern>

                {/* Soft Node Shadow Filter */}
                <filter
                  id="kg-node-shadow"
                  x="-35%"
                  y="-35%"
                  width="170%"
                  height="170%"
                >
                  <feDropShadow
                    dx="0"
                    dy="4"
                    stdDeviation="5"
                    floodColor="#4C1D95"
                    floodOpacity="0.16"
                  />
                </filter>

                {/* Active/Hover Node Glow Filter */}
                <filter
                  id="kg-node-glow"
                  x="-50%"
                  y="-50%"
                  width="200%"
                  height="200%"
                >
                  <feDropShadow
                    dx="0"
                    dy="0"
                    stdDeviation="7"
                    floodColor="#7C3AED"
                    floodOpacity="0.38"
                  />
                </filter>

                {/* Category-Specific Radial Gradients for 3D Spherical Nodes */}
                {ALL_ENTITY_TYPES.map((type) => (
                  <radialGradient
                    key={type}
                    id={`kg-node-grad-${type}`}
                    cx="34%"
                    cy="30%"
                    r="70%"
                  >
                    <stop offset="0%" stopColor={ENTITY_COLORS[type].lightFill} />
                    <stop offset="65%" stopColor={ENTITY_COLORS[type].fill} />
                    <stop offset="100%" stopColor={ENTITY_COLORS[type].stroke} />
                  </radialGradient>
                ))}

                {/* Directional Arrowhead Markers */}
                <marker
                  id="kg-arrow"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#94A3B8" />
                </marker>
                <marker
                  id="kg-arrow-active"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#7C3AED" />
                </marker>
                <marker
                  id="kg-arrow-conflict"
                  viewBox="0 0 10 10"
                  refX="8.5"
                  refY="5"
                  markerWidth="6.5"
                  markerHeight="6.5"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1.5 L 10 5 L 0 8.5 z" fill="#DC2626" />
                </marker>
              </defs>

              {/* Background Aurora Dot Mesh */}
              <rect
                width={canvasWidth}
                height={canvasHeight}
                fill="url(#kg-aurora-mesh)"
              />

              <g
                transform={`translate(${
                  pan.x + (canvasWidth * (1 - zoom)) / 2
                }, ${pan.y + (canvasHeight * (1 - zoom)) / 2}) scale(${zoom})`}
              >
                {/* Smooth Curved Connecting Lines */}
                {visibleEdges.map((edge) => {
                  const src = layoutMap.get(edge.sourceEntityId);
                  const tgt = layoutMap.get(edge.targetEntityId);
                  if (!src || !tgt) return null;

                  const dx = tgt.x - src.x;
                  const dy = tgt.y - src.y;
                  const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));

                  // Perpendicular normal vector for smooth quadratic Bézier curvature
                  const nx = -dy / dist;
                  const ny = dx / dist;
                  const pairIdx = edgeCurveOffsetMap.get(edge.id) ?? 0;
                  const curveDirection = pairIdx % 2 === 0 ? 1 : -1;
                  const curveMagnitude =
                    (22 + Math.floor(pairIdx / 2) * 18) * curveDirection;

                  const midX = (src.x + tgt.x) / 2 + nx * curveMagnitude;
                  const midY = (src.y + tgt.y) / 2 + ny * curveMagnitude;

                  // Start point on source node circumference towards control point
                  const startDx = midX - src.x;
                  const startDy = midY - src.y;
                  const startDist = Math.max(
                    1,
                    Math.sqrt(startDx * startDx + startDy * startDy)
                  );
                  const x1 = src.x + (startDx / startDist) * (src.radius + 3);
                  const y1 = src.y + (startDy / startDist) * (src.radius + 3);

                  // End point on target node circumference from control point
                  const endDx = tgt.x - midX;
                  const endDy = tgt.y - midY;
                  const endDist = Math.max(
                    1,
                    Math.sqrt(endDx * endDx + endDy * endDy)
                  );
                  const x2 = tgt.x - (endDx / endDist) * (tgt.radius + 7);
                  const y2 = tgt.y - (endDy / endDist) * (tgt.radius + 7);

                  // Midpoint on quadratic Bézier curve (t = 0.5)
                  const labelX = 0.25 * x1 + 0.5 * midX + 0.25 * x2;
                  const labelY = 0.25 * y1 + 0.5 * midY + 0.25 * y2;

                  const inFocus =
                    !neighborhoodIds ||
                    (neighborhoodIds.has(edge.sourceEntityId) &&
                      neighborhoodIds.has(edge.targetEntityId));
                  const isDirect =
                    activeHighlightId === edge.sourceEntityId ||
                    activeHighlightId === edge.targetEntityId;
                  const isConflict = edge.type === 'CONTRADICTS';
                  const isSupersedes = edge.type === 'SUPERSEDES';

                  const stroke = isConflict
                    ? '#DC2626'
                    : isSupersedes
                      ? '#D97706'
                      : isDirect
                        ? '#7C3AED'
                        : '#94A3B8';

                  const readableRelation = RELATION_LABELS[edge.type];
                  const showEdgeLabel =
                    isDirect ||
                    isConflict ||
                    isSupersedes ||
                    visibleEdges.length <= 18;

                  return (
                    <g
                      key={edge.id}
                      opacity={inFocus ? 1 : 0.14}
                      className="transition-opacity duration-200"
                    >
                      <path
                        d={`M ${x1} ${y1} Q ${midX} ${midY} ${x2} ${y2}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={
                          isDirect || isConflict || isSupersedes ? 2.3 : 1.4
                        }
                        strokeDasharray={isConflict ? '5 3' : undefined}
                        markerEnd={
                          isConflict
                            ? 'url(#kg-arrow-conflict)'
                            : isDirect
                              ? 'url(#kg-arrow-active)'
                              : 'url(#kg-arrow)'
                        }
                      />
                      {showEdgeLabel && (
                        <g
                          transform={`translate(${labelX}, ${labelY})`}
                          className="pointer-events-none"
                        >
                          <rect
                            x={-(readableRelation.length * 3.1 + 8)}
                            y={-9}
                            width={readableRelation.length * 6.2 + 16}
                            height={16}
                            rx={8}
                            fill="rgba(255, 255, 255, 0.9)"
                            stroke={
                              isDirect
                                ? 'rgba(124, 58, 237, 0.4)'
                                : 'rgba(203, 213, 225, 0.7)'
                            }
                            strokeWidth="1"
                          />
                          <text
                            y={2.5}
                            textAnchor="middle"
                            className={`text-[9.5px] font-medium ${
                              isDirect
                                ? 'fill-purple-700 font-semibold'
                                : 'fill-slate-600'
                            }`}
                          >
                            {readableRelation}
                          </text>
                        </g>
                      )}
                    </g>
                  );
                })}

                {/* Circular Gradient Nodes with Complete Names on Hover/Selection */}
                {Array.from(layoutMap.values()).map(
                  ({ entity, x, y, radius }) => {
                    const palette = ENTITY_COLORS[entity.type];
                    const isSelected = entity.id === focusedEntityId;
                    const isHovered = entity.id === hoveredEntityId;
                    const isSearchMatch =
                      searchMatchedIds?.has(entity.id) ?? false;
                    const inNeighborhood =
                      !neighborhoodIds || neighborhoodIds.has(entity.id);
                    const inSearch =
                      !searchMatchedIds || searchMatchedIds.has(entity.id);
                    const isProminent = inNeighborhood && inSearch;

                    const showFullName =
                      isSelected || isHovered || isSearchMatch;
                    const displayName = showFullName
                      ? entity.canonicalName
                      : entity.canonicalName.length > 24
                        ? `${entity.canonicalName.slice(0, 22)}…`
                        : entity.canonicalName;

                    const approxPillWidth = Math.max(
                      52,
                      displayName.length * 6.4 + 18
                    );

                    return (
                      <g
                        key={entity.id}
                        data-node-id={entity.id}
                        transform={`translate(${x}, ${y})`}
                        opacity={isProminent ? 1 : 0.18}
                        onMouseEnter={() => setHoveredEntityId(entity.id)}
                        onMouseLeave={() =>
                          setHoveredEntityId((prev) =>
                            prev === entity.id ? null : prev
                          )
                        }
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          setDraggingNodeId(entity.id);
                          nodeDragRef.current = {
                            id: entity.id,
                            startClientX: e.clientX,
                            startClientY: e.clientY,
                            origX: x,
                            origY: y,
                            moved: false,
                          };
                        }}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (nodeDragRef.current?.moved) {
                            return;
                          }
                          onSelectEntity(isSelected ? null : entity.id);
                        }}
                        className="cursor-pointer transition-opacity duration-200"
                      >
                        <title>
                          {`${entity.canonicalName} (${palette.label} · ${entity.mentionCount} mentions)`}
                        </title>

                        {/* Soft Outer Halo on Selection, Hover, or Search Match */}
                        {(isSelected || isHovered || isSearchMatch) && (
                          <circle
                            r={radius + 8}
                            fill={palette.fill}
                            fillOpacity={isSelected ? 0.22 : 0.14}
                            stroke={isSelected ? '#7C3AED' : palette.fill}
                            strokeWidth={isSelected ? 2 : 1.5}
                            strokeDasharray={isSelected ? undefined : '4 2'}
                          />
                        )}

                        {/* Main Circular Node with 3D Radial Gradient & Soft Shadow */}
                        <circle
                          r={isSelected || isHovered ? radius + 1.5 : radius}
                          fill={`url(#kg-node-grad-${entity.type})`}
                          stroke="#FFFFFF"
                          strokeWidth={2.2}
                          filter={
                            isSelected || isHovered
                              ? 'url(#kg-node-glow)'
                              : 'url(#kg-node-shadow)'
                          }
                        />

                        {/* Subtle Inner Specular Highlight */}
                        <circle
                          cx={-radius * 0.26}
                          cy={-radius * 0.28}
                          r={Math.max(2.2, radius * 0.22)}
                          fill="#FFFFFF"
                          fillOpacity="0.45"
                          className="pointer-events-none"
                        />

                        {/* Node Name Frosted Label Backdrop & Typography */}
                        <g
                          transform={`translate(0, ${radius + 15})`}
                          className="pointer-events-none"
                        >
                          <rect
                            x={-approxPillWidth / 2}
                            y={-11}
                            width={approxPillWidth}
                            height={20}
                            rx={10}
                            fill={
                              isSelected || isHovered
                                ? 'rgba(255, 255, 255, 0.97)'
                                : 'rgba(255, 255, 255, 0.85)'
                            }
                            stroke={
                              isSelected
                                ? '#7C3AED'
                                : isHovered
                                  ? palette.fill
                                  : 'rgba(214, 203, 245, 0.75)'
                            }
                            strokeWidth={isSelected || isHovered ? 1.4 : 1}
                          />
                          <text
                            y={2.5}
                            textAnchor="middle"
                            className={`text-[11px] ${
                              isSelected || isHovered
                                ? 'fill-slate-950 font-semibold'
                                : 'fill-slate-800 font-medium'
                            }`}
                          >
                            {displayName}
                          </text>
                        </g>
                      </g>
                    );
                  }
                )}
              </g>
            </svg>
          </div>

          {/* Compact Colour-Coded Interactive Category Legend */}
          <div className="rounded-2xl echo-glass-card px-4 py-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setTypeFilter('ALL')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                  typeFilter === 'ALL'
                    ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900 shadow-2xs'
                    : 'bg-white/70 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 hover:bg-purple-50/70'
                }`}
              >
                <span>All</span>
                <span className="font-mono text-[11px] opacity-80">
                  {entities.length}
                </span>
              </button>

              {ALL_ENTITY_TYPES.map((type) => {
                const count = categoryCounts.get(type) ?? 0;
                const isActive = typeFilter === type;
                return (
                  <button
                    key={type}
                    type="button"
                    onClick={() =>
                      setTypeFilter((prev) => (prev === type ? 'ALL' : type))
                    }
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all cursor-pointer ${
                      isActive
                        ? 'bg-purple-100/90 dark:bg-purple-950/60 border-purple-400 text-slate-950 dark:text-white shadow-2xs'
                        : 'bg-white/75 dark:bg-slate-900/70 border-purple-200/60 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:bg-white'
                    }`}
                  >
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0 shadow-2xs"
                      style={{ backgroundColor: ENTITY_COLORS[type].fill }}
                      aria-hidden="true"
                    />
                    <span>{ENTITY_COLORS[type].label}</span>
                    <span className="font-mono text-[11px] text-slate-400 dark:text-slate-500">
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Column: Translucent Node Details Panel */}
        <div className="lg:col-span-4">
          <div className="rounded-2xl echo-glass-card p-5 sticky top-6">
            {!selectedEntity ? (
              <div className="py-12 px-3 text-center space-y-3">
                <div className="w-11 h-11 rounded-2xl bg-purple-100/70 dark:bg-slate-800 border border-purple-200/80 dark:border-slate-700 flex items-center justify-center mx-auto text-purple-700 dark:text-purple-300">
                  <Compass className="w-5 h-5" strokeWidth={1.75} />
                </div>
                <div className="space-y-1">
                  <p className="font-display text-sm font-semibold text-slate-900 dark:text-slate-100">
                    Select any node to inspect details
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                    Click a node in the Knowledge Graph to view its full name,
                    category, connected source documents, and relationship
                    network.
                  </p>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Node Header: Category, Mentions & Full Name */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-purple-50/80 dark:bg-slate-800 border border-purple-200/70 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{
                          backgroundColor:
                            ENTITY_COLORS[selectedEntity.type].fill,
                        }}
                      />
                      {ENTITY_COLORS[selectedEntity.type].label}
                    </span>

                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {selectedEntity.mentionCount} mention
                        {selectedEntity.mentionCount === 1 ? '' : 's'}
                      </span>
                      <button
                        type="button"
                        onClick={() => onSelectEntity(null)}
                        aria-label="Close node details"
                        className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-purple-50/60 dark:hover:text-slate-200 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  <h3 className="font-display text-lg font-semibold tracking-tight text-slate-950 dark:text-slate-100 break-words">
                    {selectedEntity.canonicalName}
                  </h3>

                  {selectedEntity.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                      {selectedEntity.description}
                    </p>
                  )}
                </div>

                {/* Resolved Aliases */}
                {selectedEntity.aliases.length > 0 && (
                  <div className="pt-3 border-t border-purple-100/80 dark:border-slate-800">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                      Also known as
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {selectedEntity.aliases.map((alias) => (
                        <span
                          key={alias}
                          className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-slate-800 border border-purple-200/60 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300"
                        >
                          {alias}
                        </span>
                      ))}
                    </div>
                  </div>
                )}

                {/* Connected Documents */}
                <div className="pt-3 border-t border-purple-100/80 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Connected Documents ({connectedDocuments.length})
                  </p>
                  {connectedDocuments.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No linked document records found.
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {connectedDocuments.map((doc) => (
                        <li key={doc.id}>
                          <button
                            type="button"
                            disabled={!doc.existsInLibrary}
                            onClick={() => navigate(`/documents/${doc.id}`)}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/80 dark:bg-slate-800/80 border border-purple-200/60 dark:border-slate-700 text-left text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-purple-50/70 dark:hover:bg-slate-800 disabled:opacity-60 transition-all cursor-pointer"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <FileText className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400 shrink-0" />
                              <span className="truncate">{doc.name}</span>
                            </span>
                            {doc.existsInLibrary && (
                              <ExternalLink className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {/* Existing Relationships */}
                <div className="pt-3 border-t border-purple-100/80 dark:border-slate-800 space-y-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    Relationships ({selectedEntityEdges.length})
                  </p>
                  {selectedEntityEdges.length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      No direct connections recorded for this node.
                    </p>
                  ) : (
                    <ul className="space-y-2 max-h-[260px] overflow-y-auto pr-0.5">
                      {selectedEntityEdges.map((edge) => {
                        const isOutgoing =
                          edge.sourceEntityId === selectedEntity.id;
                        const otherId = isOutgoing
                          ? edge.targetEntityId
                          : edge.sourceEntityId;
                        const other = entityNameById.get(otherId);
                        const otherColor = other
                          ? ENTITY_COLORS[other.type].fill
                          : '#64748B';

                        return (
                          <li
                            key={edge.id}
                            className="rounded-xl bg-white/85 dark:bg-slate-800/75 border border-purple-200/65 dark:border-slate-700 p-3 text-xs space-y-1.5 shadow-2xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="inline-flex items-center gap-1 font-medium text-purple-700 dark:text-purple-300">
                                <span>{isOutgoing ? '→' : '←'}</span>
                                <span>{RELATION_LABELS[edge.type]}</span>
                              </span>
                              <button
                                type="button"
                                onClick={() => onSelectEntity(otherId)}
                                className="inline-flex items-center gap-1.5 font-semibold text-slate-900 dark:text-slate-100 hover:text-purple-700 dark:hover:text-purple-300 hover:underline cursor-pointer"
                              >
                                <span
                                  className="w-2 h-2 rounded-full shrink-0"
                                  style={{ backgroundColor: otherColor }}
                                />
                                <span>{other?.canonicalName ?? otherId}</span>
                                <ArrowUpRight className="w-3 h-3 opacity-70" />
                              </button>
                            </div>

                            {edge.evidence && (
                              <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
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

                {/* Linked Knowledge Units */}
                {selectedEntity.knowledgeUnitIds.length > 0 &&
                  onSelectKnowledgeUnit && (
                    <div className="pt-3 border-t border-purple-100/80 dark:border-slate-800">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
                        Linked Knowledge Units (
                        {selectedEntity.knowledgeUnitIds.length})
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedEntity.knowledgeUnitIds
                          .slice(0, 6)
                          .map((kuId) => (
                            <button
                              key={kuId}
                              type="button"
                              onClick={() => onSelectKnowledgeUnit(kuId)}
                              className="px-2.5 py-1 rounded-lg border border-purple-200/80 dark:border-slate-700 bg-white/80 dark:bg-slate-800 font-mono text-[11px] text-purple-700 dark:text-purple-300 hover:bg-purple-50 dark:hover:bg-slate-700 transition-colors cursor-pointer"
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
    </div>
  );
}
