import React, { useEffect, useRef, useState } from 'react';
import { SlugType } from '../core/arenaGeometry';

export interface SlugInventoryStripProps {
  readonly standardLeadCount: number;
  readonly bumperInkCount: number;
  readonly maxMagazine: number;
  readonly activeSlugType: SlugType;
  readonly onSelectSlug: (type: SlugType) => void;
}

interface FlareSparkSpec {
  readonly id: number;
  readonly fx: number;
  readonly fy: number;
  readonly size: number;
  readonly delayMs: number;
}

const FLARE_SPARKS: readonly FlareSparkSpec[] = [
  { id: 0, fx: 0, fy: -19, size: 3.2, delayMs: 0 },
  { id: 1, fx: 14, fy: -13, size: 2.6, delayMs: 14 },
  { id: 2, fx: 19, fy: 0, size: 3.1, delayMs: 8 },
  { id: 3, fx: 13, fy: 14, size: 2.5, delayMs: 22 },
  { id: 4, fx: 0, fy: 18, size: 3.0, delayMs: 6 },
  { id: 5, fx: -14, fy: 13, size: 2.7, delayMs: 18 },
  { id: 6, fx: -19, fy: -1, size: 3.2, delayMs: 10 },
  { id: 7, fx: -13, fy: -14, size: 2.5, delayMs: 26 },
];

const FLARE_DURATION_MS = 460;

interface SlugTooltipDetails {
  readonly name: string;
  readonly keyHint: string;
  readonly ricochet: string;
  readonly wallEffect: string;
}

const SLUG_TOOLTIP_DETAILS: Record<SlugType, SlugTooltipDetails> = {
  [SlugType.StandardLead]: {
    name: 'Standard Lead',
    keyHint: '1',
    ricochet: 'High-impact bank shot; cleaves Grunts after 1+ bank.',
    wallEffect: 'Solidifies into a barricade; shoot it again for 4-DMG shrapnel.',
  },
  [SlugType.BumperInk]: {
    name: 'Bumper Ink',
    keyHint: '2',
    ricochet: 'Paints a kinetic bumper on 1st wall hit; +1 bank & +1 bounce off ink rails.',
    wallEffect: 'Solidifies into a bouncy kinetic rail that boosts chain angles.',
  },
};

interface SlugHoverTooltipProps {
  readonly id: string;
  readonly slugType: SlugType;
  readonly isActive: boolean;
  readonly remainingCount: number;
}

const SlugHoverTooltip: React.FC<SlugHoverTooltipProps> = ({
  id,
  slugType,
  isActive,
  remainingCount,
}) => {
  const isInk = slugType === SlugType.BumperInk;
  const info = SLUG_TOOLTIP_DETAILS[slugType];

  return (
    <div
      id={id}
      role="tooltip"
      data-testid="slug-tooltip"
      data-slug-type={isInk ? 'bumper-ink' : 'standard-lead'}
      className={`pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-2.5 z-40 w-56 rounded-lg bg-[#0b131d]/96 px-2.5 py-2 text-left shadow-[0_10px_28px_rgba(0,0,0,0.65)] backdrop-blur-sm border ${
        isInk ? 'border-teal-400/50' : 'border-amber-400/50'
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 mb-1">
        <div className="flex items-center gap-1.5 min-w-0">
          <span
            aria-hidden="true"
            className={`w-2 h-2 rounded-full shrink-0 ${
              isInk ? 'border border-teal-300 bg-teal-950' : 'bg-amber-300'
            }`}
          />
          <span
            className={`text-[11px] font-bold tracking-tight truncate ${
              isInk ? 'text-teal-200' : 'text-amber-200'
            }`}
          >
            {info.name}
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0 font-mono text-[9px] tabular-nums">
          <span className="text-slate-400">{remainingCount} left</span>
          <span className="px-1 py-px rounded bg-slate-800/90 border border-slate-700 text-slate-300">
            [{info.keyHint}]
          </span>
        </div>
      </div>

      <div className="space-y-1 text-[10px] leading-snug">
        <p className="text-slate-200/95">
          <span
            className={`font-semibold ${isInk ? 'text-teal-300' : 'text-amber-300'}`}
          >
            Ricochet:{' '}
          </span>
          {info.ricochet}
        </p>
        <p className="text-slate-300/90">
          <span
            className={`font-semibold ${isInk ? 'text-teal-300' : 'text-amber-300'}`}
          >
            Wall Effect:{' '}
          </span>
          {info.wallEffect}
        </p>
      </div>

      <div className="mt-1.5 pt-1 border-t border-slate-800/90 flex items-center justify-between text-[9px] font-mono">
        <span className={isActive ? (isInk ? 'text-teal-300' : 'text-amber-300') : 'text-slate-400'}>
          {isActive ? 'EQUIPPED' : 'CLICK TO EQUIP'}
        </span>
      </div>

      {/* Subtle downward caret */}
      <span
        aria-hidden="true"
        className={`absolute top-full left-1/2 -translate-x-1/2 -mt-px w-2 h-2 rotate-45 bg-[#0b131d]/96 border-r border-b ${
          isInk ? 'border-teal-400/50' : 'border-amber-400/50'
        }`}
      />
    </div>
  );
};

interface SlugFlareOverlayProps {
  readonly burstId: number;
  readonly slugType: SlugType;
}

const SlugSwitchFlareOverlay: React.FC<SlugFlareOverlayProps> = ({ burstId, slugType }) => {
  const isInk = slugType === SlugType.BumperInk;
  const coreClass = isInk
    ? 'bg-teal-100 shadow-[0_0_12px_3px_rgba(45,212,191,0.95)]'
    : 'bg-amber-100 shadow-[0_0_12px_3px_rgba(251,191,36,0.95)]';
  const ringClass = isInk
    ? 'border-teal-300 shadow-[0_0_10px_rgba(45,212,191,0.85)]'
    : 'border-amber-300 shadow-[0_0_10px_rgba(251,191,36,0.85)]';
  const sparkColorClass = isInk
    ? 'bg-teal-200 shadow-[0_0_6px_rgba(94,234,212,0.95)]'
    : 'bg-amber-200 shadow-[0_0_6px_rgba(253,230,138,0.95)]';

  return (
    <span
      key={burstId}
      data-testid="slug-switch-flare"
      data-slug-type={isInk ? 'bumper-ink' : 'standard-lead'}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-20 overflow-visible"
    >
      {/* Incandescent core flash */}
      <span
        className={`bankshot-slug-flare-core absolute left-1/2 top-1/2 w-3.5 h-3.5 rounded-full ${coreClass}`}
      />
      {/* Expanding shockwave ring */}
      <span
        className={`bankshot-slug-flare-ring absolute left-1/2 top-1/2 w-4 h-4 rounded-full border-[1.5px] ${ringClass}`}
      />
      {/* 8 radial high-energy sparks */}
      {FLARE_SPARKS.map((spark) => (
        <span
          key={spark.id}
          className={`bankshot-slug-flare-spark absolute left-1/2 top-1/2 rounded-full ${sparkColorClass}`}
          style={
            {
              width: `${spark.size}px`,
              height: `${spark.size}px`,
              animationDelay: `${spark.delayMs}ms`,
              '--fx': `${spark.fx}px`,
              '--fy': `${spark.fy}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </span>
  );
};

/**
 * Dedicated visual ammo tray inside the control dock.
 * Renders individual circular bullet icons for each remaining Standard Lead (amber solid core)
 * and Bumper Ink (teal hollow-ring core) slug, plus dim recessed sockets for spent rounds.
 */
export const SlugInventoryStrip: React.FC<SlugInventoryStripProps> = ({
  standardLeadCount,
  bumperInkCount,
  maxMagazine,
  activeSlugType,
  onSelectSlug,
}) => {
  const safeLead = Math.max(0, standardLeadCount);
  const safeInk = Math.max(0, bumperInkCount);
  const totalRemaining = safeLead + safeInk;
  const spentCount = Math.max(0, maxMagazine - totalRemaining);

  const leadActive = activeSlugType === SlugType.StandardLead && safeLead > 0;
  const inkActive = activeSlugType === SlugType.BumperInk && safeInk > 0;

  const prevSlugTypeRef = useRef<SlugType>(activeSlugType);
  const flareTimerRef = useRef<number | null>(null);
  const [flareBurst, setFlareBurst] = useState<{ id: number; slugType: SlugType } | null>(null);
  const [hoveredSlug, setHoveredSlug] = useState<{ type: SlugType; idx: number } | null>(null);

  useEffect(() => {
    const prevType = prevSlugTypeRef.current;
    prevSlugTypeRef.current = activeSlugType;

    if (prevType === activeSlugType) return;

    const hasActiveSlug =
      (activeSlugType === SlugType.StandardLead && safeLead > 0) ||
      (activeSlugType === SlugType.BumperInk && safeInk > 0);
    if (!hasActiveSlug) return;

    setFlareBurst((prev) => ({
      id: (prev?.id ?? 0) + 1,
      slugType: activeSlugType,
    }));

    if (flareTimerRef.current !== null) {
      window.clearTimeout(flareTimerRef.current);
    }
    flareTimerRef.current = window.setTimeout(() => {
      setFlareBurst(null);
      flareTimerRef.current = null;
    }, FLARE_DURATION_MS);
  }, [activeSlugType, safeLead, safeInk]);

  useEffect(() => {
    return () => {
      if (flareTimerRef.current !== null) {
        window.clearTimeout(flareTimerRef.current);
      }
    };
  }, []);

  return (
    <section
      aria-label="Remaining slug inventory"
      data-testid="slug-inventory-section"
      className="flex items-center gap-2.5 px-2.5 py-1.5 rounded-xl bg-slate-900/90 border border-slate-700/80 shrink-0 overflow-visible"
    >
      {/* Compact unboxed inventory title & live ratio */}
      <div className="flex flex-col leading-none shrink-0">
        <span className="text-[10px] font-semibold tracking-wider text-slate-400 whitespace-nowrap">
          Inventory
        </span>
        <span className="text-[11px] font-mono font-bold text-slate-200 tabular-nums whitespace-nowrap mt-0.5">
          <span className="text-amber-300">{safeLead}L</span>
          <span className="text-slate-600 mx-0.5">/</span>
          <span className="text-teal-300">{safeInk}I</span>
        </span>
      </div>

      {/* Circular Bullet Icons Tray */}
      <div
        className="flex flex-wrap items-center gap-1 max-w-[196px] overflow-visible"
        role="group"
        aria-label={`${safeLead} Lead slugs and ${safeInk} Bumper Ink slugs remaining out of ${maxMagazine}`}
      >
        {totalRemaining === 0 && spentCount === 0 ? (
          <span className="text-[11px] font-mono text-rose-300 whitespace-nowrap">Empty</span>
        ) : (
          <>
            {/* Standard Lead circular icons (solid amber brass core) */}
            {Array.from({ length: safeLead }, (_, idx) => {
              const isTooltipOpen =
                hoveredSlug?.type === SlugType.StandardLead && hoveredSlug.idx === idx;
              const tooltipId = `slug-tooltip-lead-${idx}`;
              return (
                <button
                  key={`lead-${idx}`}
                  type="button"
                  onClick={() => onSelectSlug(SlugType.StandardLead)}
                  onMouseEnter={() => setHoveredSlug({ type: SlugType.StandardLead, idx })}
                  onMouseLeave={() =>
                    setHoveredSlug((prev) =>
                      prev?.type === SlugType.StandardLead && prev.idx === idx ? null : prev,
                    )
                  }
                  onFocus={() => setHoveredSlug({ type: SlugType.StandardLead, idx })}
                  onBlur={() =>
                    setHoveredSlug((prev) =>
                      prev?.type === SlugType.StandardLead && prev.idx === idx ? null : prev,
                    )
                  }
                  data-testid="slug-icon-lead"
                  aria-label={`Select Standard Lead slug (${idx + 1} of ${safeLead})`}
                  aria-describedby={isTooltipOpen ? tooltipId : undefined}
                  className={`group relative overflow-visible w-4 h-4 rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-115 focus-visible:outline-2 focus-visible:outline-amber-300 cursor-pointer shrink-0 ${
                    leadActive
                      ? 'ring-1 ring-amber-300/85 shadow-[0_0_6px_rgba(251,191,36,0.55)]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    aria-hidden="true"
                    className="block"
                  >
                    <circle
                      cx="7"
                      cy="7"
                      r="6"
                      fill="#2b1c08"
                      stroke="#f59e0b"
                      strokeWidth="1.5"
                    />
                    <circle cx="7" cy="7" r="3.1" fill="#fcd34d" />
                    <circle cx="5.7" cy="5.7" r="1" fill="#fffbeb" opacity="0.85" />
                  </svg>
                  {idx === 0 &&
                    flareBurst !== null &&
                    flareBurst.slugType === SlugType.StandardLead && (
                      <SlugSwitchFlareOverlay
                        burstId={flareBurst.id}
                        slugType={SlugType.StandardLead}
                      />
                    )}
                  {isTooltipOpen && (
                    <SlugHoverTooltip
                      id={tooltipId}
                      slugType={SlugType.StandardLead}
                      isActive={leadActive}
                      remainingCount={safeLead}
                    />
                  )}
                </button>
              );
            })}

            {/* Subtle vertical divider when both slug types are present */}
            {safeLead > 0 && safeInk > 0 && (
              <span
                aria-hidden="true"
                className="w-px h-3.5 bg-slate-700/90 mx-0.5 shrink-0"
              />
            )}

            {/* Bumper Ink circular icons (hollow luminous cyan-teal ring core) */}
            {Array.from({ length: safeInk }, (_, idx) => {
              const isTooltipOpen =
                hoveredSlug?.type === SlugType.BumperInk && hoveredSlug.idx === idx;
              const tooltipId = `slug-tooltip-ink-${idx}`;
              return (
                <button
                  key={`ink-${idx}`}
                  type="button"
                  onClick={() => onSelectSlug(SlugType.BumperInk)}
                  onMouseEnter={() => setHoveredSlug({ type: SlugType.BumperInk, idx })}
                  onMouseLeave={() =>
                    setHoveredSlug((prev) =>
                      prev?.type === SlugType.BumperInk && prev.idx === idx ? null : prev,
                    )
                  }
                  onFocus={() => setHoveredSlug({ type: SlugType.BumperInk, idx })}
                  onBlur={() =>
                    setHoveredSlug((prev) =>
                      prev?.type === SlugType.BumperInk && prev.idx === idx ? null : prev,
                    )
                  }
                  data-testid="slug-icon-ink"
                  aria-label={`Select Bumper Ink slug (${idx + 1} of ${safeInk})`}
                  aria-describedby={isTooltipOpen ? tooltipId : undefined}
                  className={`group relative overflow-visible w-4 h-4 rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-115 focus-visible:outline-2 focus-visible:outline-teal-300 cursor-pointer shrink-0 ${
                    inkActive
                      ? 'ring-1 ring-teal-300/90 shadow-[0_0_7px_rgba(45,212,191,0.6)]'
                      : 'opacity-85 hover:opacity-100'
                  }`}
                >
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 14 14"
                    aria-hidden="true"
                    className="block"
                  >
                    <circle
                      cx="7"
                      cy="7"
                      r="6"
                      fill="#062026"
                      stroke="#14b8a6"
                      strokeWidth="1.5"
                    />
                    <circle
                      cx="7"
                      cy="7"
                      r="3.2"
                      fill="none"
                      stroke="#5eead4"
                      strokeWidth="1.6"
                    />
                    <circle cx="7" cy="7" r="1" fill="#ccfbf1" />
                  </svg>
                  {idx === 0 &&
                    flareBurst !== null &&
                    flareBurst.slugType === SlugType.BumperInk && (
                      <SlugSwitchFlareOverlay
                        burstId={flareBurst.id}
                        slugType={SlugType.BumperInk}
                      />
                    )}
                  {isTooltipOpen && (
                    <SlugHoverTooltip
                      id={tooltipId}
                      slugType={SlugType.BumperInk}
                      isActive={inkActive}
                      remainingCount={safeInk}
                    />
                  )}
                </button>
              );
            })}

            {/* Spent magazine sockets for instant remaining-capacity silhouette */}
            {Array.from({ length: spentCount }, (_, idx) => (
              <span
                key={`spent-${idx}`}
                data-testid="slug-icon-spent"
                title="Spent slug slot"
                aria-hidden="true"
                className="w-3.5 h-3.5 rounded-full border border-slate-700/75 bg-slate-950/75 flex items-center justify-center shrink-0"
              >
                <span className="w-1 h-1 rounded-full bg-slate-800" />
              </span>
            ))}
          </>
        )}
      </div>
    </section>
  );
};


