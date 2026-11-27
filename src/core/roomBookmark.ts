import { SlugType } from './arenaGeometry';
import { EnemyArchetype, EnemyZone } from './enemyAgent';
import { ExpansionConfig, createDefaultExpansionConfig } from './expansionConfig';
import { Vec2 } from './math2d';
import { TOTAL_ROOMS } from './roomCatalog';

export const ROOM_BOOKMARK_STORAGE_KEY = 'bankshot_tactical_bookmark_v1';

export interface SavedEnemySnapshot {
  readonly id: number;
  readonly archetype: EnemyArchetype;
  readonly position: Vec2;
  readonly facing: Vec2;
  readonly hp: number;
  readonly maxHp: number;
  readonly radius: number;
  readonly zone: EnemyZone;
}

export interface SavedRoomBookmark {
  readonly version: 1;
  readonly savedAtIso: string;
  readonly roomNumber: number;
  readonly roomName: string;
  readonly chapter: number;
  readonly playerPosition: Vec2;
  readonly standardLeadCount: number;
  readonly bumperInkCount: number;
  readonly activeSlugType: SlugType;
  readonly shotsFired: number;
  readonly totalBanks: number;
  readonly maxBanksInSingleShot: number;
  readonly roomElapsedSec: number;
  readonly enemiesPaused: boolean;
  readonly activatedSwitchIndices: readonly number[];
  readonly gatesOpen: boolean;
  readonly collectedPickupIndices: readonly number[];
  readonly paintedBumpers: ReadonlyArray<{ readonly position: Vec2; readonly radius: number }>;
  readonly solidifiedSlugs: ReadonlyArray<{
    readonly a: Vec2;
    readonly b: Vec2;
    readonly type: SlugType;
  }>;
  readonly enemies: readonly SavedEnemySnapshot[];
  readonly expansionConfig: ExpansionConfig;
}

function isVec2(v: unknown): v is Vec2 {
  if (!v || typeof v !== 'object') return false;
  const obj = v as Record<string, unknown>;
  return (
    typeof obj.x === 'number' &&
    Number.isFinite(obj.x) &&
    typeof obj.y === 'number' &&
    Number.isFinite(obj.y)
  );
}

export function saveRoomBookmarkToStorage(bookmark: SavedRoomBookmark): boolean {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return false;
    window.localStorage.setItem(ROOM_BOOKMARK_STORAGE_KEY, JSON.stringify(bookmark));
    return true;
  } catch {
    return false;
  }
}

export function loadRoomBookmarkFromStorage(): SavedRoomBookmark | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const raw = window.localStorage.getItem(ROOM_BOOKMARK_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SavedRoomBookmark> | null;
    if (!parsed || typeof parsed !== 'object') return null;
    if (
      typeof parsed.roomNumber !== 'number' ||
      !Number.isInteger(parsed.roomNumber) ||
      parsed.roomNumber < 1 ||
      parsed.roomNumber > TOTAL_ROOMS
    ) {
      return null;
    }
    if (!isVec2(parsed.playerPosition)) return null;

    const mergedConfig: ExpansionConfig = {
      ...createDefaultExpansionConfig(),
      ...(parsed.expansionConfig && typeof parsed.expansionConfig === 'object'
        ? parsed.expansionConfig
        : {}),
    };

    const activeSlugType =
      parsed.activeSlugType === SlugType.BumperInk
        ? SlugType.BumperInk
        : SlugType.StandardLead;

    return {
      version: 1,
      savedAtIso:
        typeof parsed.savedAtIso === 'string' ? parsed.savedAtIso : new Date().toISOString(),
      roomNumber: parsed.roomNumber,
      roomName: typeof parsed.roomName === 'string' ? parsed.roomName : `Room ${parsed.roomNumber}`,
      chapter: typeof parsed.chapter === 'number' ? parsed.chapter : 1,
      playerPosition: { x: parsed.playerPosition.x, y: parsed.playerPosition.y },
      standardLeadCount: Math.max(0, Math.floor(Number(parsed.standardLeadCount) || 0)),
      bumperInkCount: Math.max(0, Math.floor(Number(parsed.bumperInkCount) || 0)),
      activeSlugType,
      shotsFired: Math.max(0, Math.floor(Number(parsed.shotsFired) || 0)),
      totalBanks: Math.max(0, Math.floor(Number(parsed.totalBanks) || 0)),
      maxBanksInSingleShot: Math.max(0, Math.floor(Number(parsed.maxBanksInSingleShot) || 0)),
      roomElapsedSec: Math.max(0, Number(parsed.roomElapsedSec) || 0),
      enemiesPaused: Boolean(parsed.enemiesPaused),
      activatedSwitchIndices: Array.isArray(parsed.activatedSwitchIndices)
        ? parsed.activatedSwitchIndices.filter((n): n is number => typeof n === 'number')
        : [],
      gatesOpen: Boolean(parsed.gatesOpen),
      collectedPickupIndices: Array.isArray(parsed.collectedPickupIndices)
        ? parsed.collectedPickupIndices.filter((n): n is number => typeof n === 'number')
        : [],
      paintedBumpers: Array.isArray(parsed.paintedBumpers)
        ? parsed.paintedBumpers
            .filter((b) => b && isVec2(b.position) && typeof b.radius === 'number')
            .map((b) => ({
              position: { x: b.position.x, y: b.position.y },
              radius: b.radius,
            }))
        : [],
      solidifiedSlugs: Array.isArray(parsed.solidifiedSlugs)
        ? parsed.solidifiedSlugs
            .filter((s) => s && isVec2(s.a) && isVec2(s.b))
            .map((s) => ({
              a: { x: s.a.x, y: s.a.y },
              b: { x: s.b.x, y: s.b.y },
              type:
                s.type === SlugType.BumperInk ? SlugType.BumperInk : SlugType.StandardLead,
            }))
        : [],
      enemies: Array.isArray(parsed.enemies)
        ? parsed.enemies
            .filter((e) => e && isVec2(e.position) && isVec2(e.facing))
            .map((e, idx) => ({
              id: typeof e.id === 'number' ? e.id : idx + 1,
              archetype: Object.values(EnemyArchetype).includes(e.archetype)
                ? e.archetype
                : EnemyArchetype.Grunt,
              position: { x: e.position.x, y: e.position.y },
              facing: { x: e.facing.x, y: e.facing.y },
              hp: Math.max(0, Number(e.hp) || 0),
              maxHp: Math.max(1, Number(e.maxHp) || 3),
              radius: typeof e.radius === 'number' && e.radius > 0 ? e.radius : 0.44,
              zone: e.zone === 'outer' ? 'outer' : 'inner',
            }))
        : [],
      expansionConfig: mergedConfig,
    };
  } catch {
    return null;
  }
}

export function clearRoomBookmarkFromStorage(): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.removeItem(ROOM_BOOKMARK_STORAGE_KEY);
  } catch {
    // Ignore storage access errors
  }
}
