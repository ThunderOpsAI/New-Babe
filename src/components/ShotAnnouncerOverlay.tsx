import React from 'react';
import { SignatureTheme } from '../core/expansionConfig';
import { AnnouncerTier } from '../core/tacticalFeatures';

export interface ActiveShotCallout {
  readonly id: number;
  readonly title: string;
  readonly subtitle: string;
  readonly tier: AnnouncerTier | 'special' | 'warning';
  readonly totalDamage: number;
  readonly screenXPercent: number;
  readonly screenYPercent: number;
  readonly isBanner?: boolean;
  readonly tiltDeg?: number;
}

interface ShotAnnouncerOverlayProps {
  readonly callouts: readonly ActiveShotCallout[];
  readonly theme?: SignatureTheme;
}

function tierClasses(
  tier: ActiveShotCallout['tier'],
  theme: SignatureTheme,
): {
  title: string;
  subtitle: string;
  rule: string;
  fontClass: string;
} {
  const fontClass =
    theme === 'billiards'
      ? 'font-serif italic tracking-normal'
      : theme === 'arcade'
        ? 'font-mono tracking-widest'
        : 'font-sans tracking-wider';

  if (tier === 'warning') {
    return {
      title: 'text-rose-200',
      subtitle: 'text-rose-300',
      rule: 'bg-rose-400/85',
      fontClass,
    };
  }

  if (theme === 'billiards') {
    return {
      title: tier === 'mega' ? 'text-amber-200' : 'text-emerald-100',
      subtitle: 'text-amber-300',
      rule: 'bg-amber-300/80',
      fontClass,
    };
  }

  if (theme === 'arcade') {
    return {
      title:
        tier === 'mega'
          ? 'text-yellow-200'
          : tier === 'triple' || tier === 'quad'
            ? 'text-fuchsia-200'
            : 'text-cyan-200',
      subtitle: 'text-amber-300',
      rule: 'bg-fuchsia-400/85',
      fontClass,
    };
  }

  switch (tier) {
    case 'mega':
      return {
        title: 'text-yellow-200',
        subtitle: 'text-amber-300',
        rule: 'bg-yellow-300/80',
        fontClass,
      };
    case 'quad':
      return {
        title: 'text-amber-200',
        subtitle: 'text-orange-300',
        rule: 'bg-amber-400/80',
        fontClass,
      };
    case 'triple':
      return {
        title: 'text-amber-100',
        subtitle: 'text-cyan-300',
        rule: 'bg-cyan-300/80',
        fontClass,
      };
    case 'special':
      return {
        title: 'text-emerald-100',
        subtitle: 'text-teal-300',
        rule: 'bg-emerald-400/80',
        fontClass,
      };
    case 'double':
    default:
      return {
        title: 'text-cyan-100',
        subtitle: 'text-teal-300',
        rule: 'bg-teal-300/75',
        fontClass,
      };
  }
}

/**
 * Pooled, non-intrusive world-projected floating announcer & screen banner overlay
 * supporting Signature Shot themes (Cyberpunk Tactical, Classic Billiards, Arcade Synth).
 */
export const ShotAnnouncerOverlay: React.FC<ShotAnnouncerOverlayProps> = ({
  callouts,
  theme = 'cyberpunk',
}) => {
  if (callouts.length === 0) return null;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[15] overflow-hidden select-none"
      aria-live="polite"
      data-testid="shot-announcer-layer"
    >
      {callouts.map((c, idx) => {
        const styles = tierClasses(c.tier, theme);
        // Offset stacked callouts vertically so simultaneous badges never collide
        const stackOffsetPx = c.isBanner ? 0 : idx * 58;

        if (c.isBanner) {
          return (
            <div
              key={c.id}
              data-testid="shot-announcer-callout"
              data-tier={c.tier}
              className="bankshot-announcer-float absolute left-1/2 top-[26%] -translate-x-1/2 -translate-y-1/2 flex flex-col items-center text-center"
            >
              <div
                className={`text-2xl sm:text-3xl font-black uppercase leading-none whitespace-nowrap ${styles.fontClass} ${styles.title}`}
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '3.5px rgba(5, 10, 16, 0.94)',
                  textShadow: '0 4px 16px rgba(4, 10, 16, 0.96)',
                }}
              >
                {c.title}
              </div>
              <div className={`my-1.5 h-[2px] w-28 rounded-full ${styles.rule}`} />
              <div
                className={`text-xs sm:text-sm font-mono font-bold tracking-widest uppercase tabular-nums whitespace-nowrap ${styles.subtitle}`}
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '2.5px rgba(5, 10, 16, 0.94)',
                }}
              >
                {c.subtitle}
              </div>
            </div>
          );
        }

        return (
          <div
            key={c.id}
            data-testid="shot-announcer-callout"
            data-tier={c.tier}
            className="bankshot-announcer-float absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center text-center"
            style={{
              left: `${c.screenXPercent}%`,
              top: `calc(${c.screenYPercent}% - ${stackOffsetPx}px)`,
            }}
          >
            <div
              style={c.tiltDeg ? { transform: `rotate(${c.tiltDeg}deg)` } : undefined}
              className="flex flex-col items-center"
            >
              <div
                className={`text-lg sm:text-xl font-extrabold uppercase leading-none whitespace-nowrap ${styles.fontClass} ${styles.title}`}
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '3px rgba(5, 10, 16, 0.92)',
                  textShadow:
                    '0 2px 10px rgba(4, 10, 16, 0.95), 0 0 16px rgba(6, 16, 26, 0.85)',
                }}
              >
                {c.title}
              </div>
              <div className={`my-1 h-[2px] w-16 rounded-full shadow-sm ${styles.rule}`} />
              <div
                className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-mono font-bold tracking-widest uppercase tabular-nums whitespace-nowrap ${styles.subtitle}`}
                style={{
                  paintOrder: 'stroke fill',
                  WebkitTextStroke: '2.4px rgba(5, 10, 16, 0.94)',
                  textShadow: '0 2px 8px rgba(4, 10, 16, 0.95)',
                }}
              >
                <span>{c.subtitle}</span>
                {c.totalDamage > 0 && (
                  <>
                    <span aria-hidden="true" className="opacity-70">
                      ·
                    </span>
                    <span className="text-white">{c.totalDamage} DMG</span>
                  </>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
