import crypto from 'crypto';
import { knowledgeStore } from './knowledgeStore.ts';
import type { GraphEntity, GraphEntityType } from './knowledgeTypes.ts';

const HONORIFIC_REGEX = /^(?:dr|mr|mrs|ms|prof|sir|madam)\.?\s+/i;

export function normalizeEntityName(rawName: string, type: GraphEntityType): string {
  let cleaned = rawName
    .replace(/\s+/g, ' ')
    .replace(/^["'“”‘’(\[]+|["'“”‘’)\]]+$/g, '')
    .trim();

  if (type === 'PERSON') {
    cleaned = cleaned.replace(HONORIFIC_REGEX, '').trim();
  }

  return cleaned
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Splits "PostgreSQL (Postgres)" or "Project Echo / Echo" into primary name + candidate aliases.
 */
function extractInlineAliases(rawName: string): {
  primary: string;
  aliases: string[];
} {
  const trimmed = rawName.trim();
  const parenMatch = trimmed.match(/^(.+?)\s*\(([^()]{2,50})\)\s*$/);
  if (parenMatch) {
    return {
      primary: parenMatch[1].trim(),
      aliases: [parenMatch[2].trim()],
    };
  }
  return { primary: trimmed, aliases: [] };
}

function isUnambiguousPersonInitialMatch(
  normalizedA: string,
  normalizedB: string
): boolean {
  const partsA = normalizedA.split(' ').filter(Boolean);
  const partsB = normalizedB.split(' ').filter(Boolean);
  if (partsA.length < 2 || partsB.length < 2) {
    return false;
  }

  const lastA = partsA[partsA.length - 1];
  const lastB = partsB[partsB.length - 1];
  if (lastA !== lastB || lastA.length < 3) {
    return false;
  }

  const firstA = partsA[0];
  const firstB = partsB[0];
  // Match "j smith" with "jane smith" (single initial + matching surname)
  if (firstA.length === 1 && firstB.startsWith(firstA)) {
    return true;
  }
  if (firstB.length === 1 && firstA.startsWith(firstB)) {
    return true;
  }
  return false;
}

function computeTokenJaccard(a: string, b: string): number {
  const setA = new Set(a.split(' ').filter((t) => t.length >= 2));
  const setB = new Set(b.split(' ').filter((t) => t.length >= 2));
  if (setA.size === 0 || setB.size === 0) {
    return 0;
  }
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) {
      intersection += 1;
    }
  }
  const union = setA.size + setB.size - intersection;
  return union > 0 ? intersection / union : 0;
}

export interface ResolveEntityInput {
  ownerId: string;
  name: string;
  type: GraphEntityType;
  aliases?: string[];
  description?: string;
  sourceDocumentId: string;
  knowledgeUnitId?: string;
}

/**
 * Resolves an extracted entity against existing owner entities using canonicalization,
 * alias tables, unambiguous person initial matching, and safe high-overlap matching
 * without blindly merging distinct entities.
 */
export const entityResolutionService = {
  resolveOrCreateEntity(input: ResolveEntityInput, skipPersist = false): GraphEntity {
    const { primary, aliases: inlineAliases } = extractInlineAliases(input.name);
    const displayName = primary.slice(0, 140) || input.name.trim().slice(0, 140);
    const normalizedKey = normalizeEntityName(displayName, input.type);

    const candidateAliases = Array.from(
      new Set(
        [
          ...(input.aliases ?? []),
          ...inlineAliases,
          input.name.trim(),
        ]
          .map((a) => a.trim().slice(0, 140))
          .filter(Boolean)
      )
    );
    const candidateNormalizedKeys = new Set(
      [normalizedKey, ...candidateAliases.map((a) => normalizeEntityName(a, input.type))].filter(
        (k) => k.length >= 2
      )
    );

    const existingSameType = knowledgeStore.listEntities({
      ownerId: input.ownerId,
      type: input.type,
    });

    let matched: GraphEntity | undefined;

    // 1. Exact canonical key or alias match within the same entity type
    for (const entity of existingSameType) {
      const entityKeys = new Set(
        [
          entity.normalizedKey,
          ...entity.aliases.map((a) => normalizeEntityName(a, entity.type)),
        ].filter((k) => k.length >= 2)
      );

      for (const key of candidateNormalizedKeys) {
        if (entityKeys.has(key)) {
          matched = entity;
          break;
        }
      }
      if (matched) {
        break;
      }
    }

    // 2. Unambiguous PERSON initial/surname match (only when unique among owner's PERSON entities)
    if (!matched && input.type === 'PERSON' && normalizedKey.length >= 4) {
      const personMatches = existingSameType.filter((entity) =>
        isUnambiguousPersonInitialMatch(normalizedKey, entity.normalizedKey)
      );
      if (personMatches.length === 1) {
        matched = personMatches[0];
      }
    }

    // 3. High lexical token overlap for multi-word non-person entities (e.g., "Project Echo Phase 1" vs "Project Echo Phase 1 Plan")
    if (
      !matched &&
      input.type !== 'PERSON' &&
      input.type !== 'DOCUMENT' &&
      normalizedKey.split(' ').length >= 2
    ) {
      let bestScore = 0;
      let bestCandidate: GraphEntity | undefined;
      for (const entity of existingSameType) {
        if (entity.normalizedKey.split(' ').length < 2) {
          continue;
        }
        const jaccard = computeTokenJaccard(normalizedKey, entity.normalizedKey);
        if (jaccard >= 0.8 && jaccard > bestScore) {
          bestScore = jaccard;
          bestCandidate = entity;
        }
      }
      matched = bestCandidate;
    }

    const now = new Date().toISOString();

    if (matched) {
      // Prefer the more complete canonical name (e.g. "Jane Smith" over "J. Smith")
      const nextCanonical =
        displayName.length > matched.canonicalName.length &&
        !displayName.includes('(') &&
        input.type === 'PERSON'
          ? displayName
          : matched.canonicalName;

      const mergedAliasSet = new Set(matched.aliases);
      if (nextCanonical !== matched.canonicalName) {
        mergedAliasSet.add(matched.canonicalName);
      }
      for (const alias of candidateAliases) {
        if (alias.toLowerCase() !== nextCanonical.toLowerCase()) {
          mergedAliasSet.add(alias);
        }
      }

      const nextDocIds = Array.from(
        new Set([...matched.sourceDocumentIds, input.sourceDocumentId])
      );
      const nextKuIds = input.knowledgeUnitId
        ? Array.from(new Set([...matched.knowledgeUnitIds, input.knowledgeUnitId]))
        : matched.knowledgeUnitIds;

      const updated: GraphEntity = {
        ...matched,
        canonicalName: nextCanonical,
        normalizedKey: normalizeEntityName(nextCanonical, matched.type),
        aliases: Array.from(mergedAliasSet).slice(0, 15),
        description:
          input.description && input.description.length > matched.description.length
            ? input.description.slice(0, 400)
            : matched.description,
        sourceDocumentIds: nextDocIds,
        knowledgeUnitIds: nextKuIds,
        mentionCount: matched.mentionCount + 1,
        updatedAt: now,
      };

      return knowledgeStore.upsertEntity(updated, skipPersist);
    }

    const filteredAliases = candidateAliases.filter(
      (a) => a.toLowerCase() !== displayName.toLowerCase()
    );

    const created: GraphEntity = {
      id: `ent-${crypto.randomUUID().slice(0, 12)}`,
      ownerId: input.ownerId,
      type: input.type,
      canonicalName: displayName,
      normalizedKey: normalizedKey || displayName.toLowerCase(),
      aliases: filteredAliases.slice(0, 15),
      description: (input.description ?? '').trim().slice(0, 400),
      sourceDocumentIds: [input.sourceDocumentId],
      knowledgeUnitIds: input.knowledgeUnitId ? [input.knowledgeUnitId] : [],
      mentionCount: 1,
      createdAt: now,
      updatedAt: now,
    };

    return knowledgeStore.upsertEntity(created, skipPersist);
  },

  /**
   * Finds entities in the owner's graph matching mentions in a natural-language query.
   */
  findEntitiesMatchingQuery(ownerId: string, queryText: string): GraphEntity[] {
    const queryLower = queryText.toLowerCase();
    const queryTokens = new Set(
      queryLower
        .replace(/[^a-z0-9\s-]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length >= 3)
    );

    const allEntities = knowledgeStore.listEntities({ ownerId });
    const scored: Array<{ entity: GraphEntity; score: number }> = [];

    for (const entity of allEntities) {
      const names = [entity.canonicalName, ...entity.aliases];
      let best = 0;

      for (const name of names) {
        const norm = name.toLowerCase().trim();
        if (norm.length < 2) {
          continue;
        }
        if (queryLower.includes(norm)) {
          best = Math.max(best, norm.length >= 5 ? 1.0 : 0.75);
          continue;
        }
        const nameTokens = norm
          .replace(/[^a-z0-9\s-]/g, ' ')
          .split(/\s+/)
          .filter((t) => t.length >= 3);
        if (nameTokens.length === 0) {
          continue;
        }
        let overlap = 0;
        for (const t of nameTokens) {
          if (queryTokens.has(t)) {
            overlap += 1;
          }
        }
        if (overlap > 0) {
          const ratio = overlap / nameTokens.length;
          best = Math.max(best, ratio * 0.7);
        }
      }

      if (best >= 0.35) {
        scored.push({ entity, score: best });
      }
    }

    return scored
      .sort((a, b) => b.score - a.score || b.entity.mentionCount - a.entity.mentionCount)
      .slice(0, 12)
      .map((s) => s.entity);
  },
};
