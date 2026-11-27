import React, { useEffect, useRef, useState } from 'react';
import type { CrosshairChainBurst } from '../view/arenaSceneController';

export interface CrosshairChainIndicatorProps {
  /** Current viewport coordinates (px) of the player's pointer/crosshair. */
  readonly pointerPos: { x: number; y: number } | null;
  /** Fallback projected screen position (px) of the player striker on canvas. */
  readonly fallbackPos: { x: number; y: number };
  /** Whether the player is currently dragging to aim a shot. */
  readonly isAiming: boolean;
  /** Live predicted bank count while aiming. */
  readonly previewBankCount: number | null;
  /** Live predicted damage while aiming. */
  readonly previewDamage: number | null;
  /** Current consecutive multi-bank shot streak. */
  readonly consecutiveMultiBankShots: number;
  /** Latest fired multi-bank shot burst event from the controller. */
  readonly lastChainBurst: CrosshairChainBurst | null;
}

interface TierVisual {
  readonly label: string;
  readonly accentText: string;
  readonly accentBorder: string;
  readonly accentBg: string;
  readonly pipFill: string;
  readonly ringColor: string;
  readonly glowShadow: string;
}

function resolveTierVisual(multiplier: number): TierVisual {
  if (multiplier >= 5) {
    return {
      label: 'MEGA CHAIN',
      accentText: 'text-yellow-200',
      accentBorder: 'border-yellow-300/90',
      accentBg: 'bg-[#1a1405]/92',
      pipFill: 'bg-yellow-300',
      ringColor: 'border-yellow-300',
      glowShadow: 'shadow-[0_0_22px_rgba(250,204,21,0.62)]',
    };
  }
  if (multiplier === 4) {
    return {
      label: 'QUAD BANK',
      accentText: 'text-orange-200',
      accentBorder: 'border-orange-400/90',
      accentBg: 'bg-[#1c1006]/92',
      pipFill: 'bg-orange-400',
      ringColor: 'border-orange-400',
      glowShadow: 'shadow-[0_0_20px_rgba(251,146,60,0.58)]',
    };
  }
  if (multiplier === 3) {
    return {
      label: 'TRIPLE BANK',
      accentText: 'text-amber-200',
      accentBorder: 'border-amber-400/90',
      accentBg: 'bg-[#191306]/92',
      pipFill: 'bg-amber-400',
      ringColor: 'border-amber-400',
      glowShadow: 'shadow-[0_0_18px_rgba(251,191,36,0.52)]',
    };
  }
  return {
    label: 'DOUBLE BANK',
    accentText: 'text-cyan-200',
    accentBorder: 'border-cyan-400/90',
    accentBg: 'bg-[#071822]/92',
    pipFill: 'bg-cyan-400',
    ringColor: 'border-cyan-400',
    glowShadow: 'shadow-[0_0_16px_rgba(34,211,238,0.48)]',
  };
}

/**
 * Arcade multiplier chain flash indicator anchored near the player's crosshair.
 * Flashes with kinetic rings and multiplier readouts both when escalating multi-bank
 * trajectories during aim (2+ banks) and when firing/chaining multi-bank shots.
 */
export const CrosshairChainIndicator: React.FC<CrosshairChainIndicatorProps> = ({
  pointerPos,
  fallbackPos,
  isAiming,
  previewBankCount,
  previewDamage,
  consecutiveMultiBankShots,
  lastChainBurst,
}) => {
  const [burstVisible, setBurstVisible] = useState(false);
  const [burstAnchor, setBurstAnchor] = useState<{ x: number; y: number } | null>(null);
  const [aimFlashSeq, setAimFlashSeq] = useState(0);

  const prevAimBanksRef = useRef<number>(0);
  const lastBurstIdRef = useRef<number>(0);
  const burstTimerRef = useRef<number | null>(null);
  const latestPosRef = useRef<{ x: number; y: number }>(pointerPos ?? fallbackPos);
  latestPosRef.current = pointerPos ?? fallbackPos;

  // Trigger snappy arcade flash whenever live aim escalates to a higher multi-bank tier
  useEffect(() => {
    const banks = isAiming && previewBankCount !== null ? previewBankCount : 0;
    if (banks >= 2 && banks > prevAimBanksRef.current) {
      setAimFlashSeq((seq) => seq + 1);
    }
    prevAimBanksRef.current = banks;
  }, [isAiming, previewBankCount]);

  // Trigger post-shot arcade chain flash burst near the crosshair on 2+ bank shots
  useEffect(() => {
    if (!lastChainBurst || lastChainBurst.id === lastBurstIdRef.current) return;
    lastBurstIdRef.current = lastChainBurst.id;

    setBurstAnchor({ ...latestPosRef.current });
    setBurstVisible(true);

    if (burstTimerRef.current !== null) {
      window.clearTimeout(burstTimerRef.current);
    }
    burstTimerRef.current = window.setTimeout(() => {
      setBurstVisible(false);
      burstTimerRef.current = null;
    }, 950);
  }, [lastChainBurst]);

  useEffect(() => {
    return () => {
      if (burstTimerRef.current !== null) {
        window.clearTimeout(burstTimerRef.current);
      }
    };
  }, []);

  const aimChainActive = isAiming && previewBankCount !== null && previewBankCount >= 2;
  const showBurst = !aimChainActive && burstVisible && lastChainBurst !== null;

  if (!aimChainActive && !showBurst) {
    return null;
  }

  const mode = aimChainActive ? 'aim' : 'burst';
  const bankCount = aimChainActive
    ? (previewBankCount ?? 2)
    : (lastChainBurst?.bankCount ?? 2);
  const multiplier = aimChainActive
    ? (previewBankCount ?? 2)
    : (lastChainBurst?.effectiveMultiplier ?? bankCount);
  const damageVal = aimChainActive
    ? (previewDamage ?? 0)
    : (lastChainBurst?.totalDamage ?? 0);
  const streakCount = aimChainActive
    ? consecutiveMultiBankShots
    : (lastChainBurst?.consecutiveChain ?? 0);
  const isNewBest = !aimChainActive && Boolean(lastChainBurst?.isNewBest);

  const rawPos = aimChainActive
    ? (pointerPos ?? fallbackPos)
    : (burstAnchor ?? pointerPos ?? fallbackPos);

  // Clamp near-crosshair position cleanly within viewport bounds
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const clampedX = Math.max(24, Math.min(vw - 170, rawPos.x + 22));
  const clampedY = Math.max(68, Math.min(vh - 96, rawPos.y - 26));
  const reticleX = Math.max(18, Math.min(vw - 18, rawPos.x));
  const reticleY = Math.max(18, Math.min(vh - 18, rawPos.y));

  const tier = resolveTierVisual(multiplier);
  const pipCount = Math.min(5, Math.max(2, bankCount));
  const animKey =
    mode === 'aim'
      ? `aim-${aimFlashSeq}-${bankCount}`
      : `burst-${lastChainBurst?.id ?? 0}`;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[14] overflow-hidden select-none"
      aria-live="polite"
      data-testid="crosshair-chain-indicator"
      data-mode={mode}
      data-multiplier={String(multiplier)}
    >
      {/* Kinetic expanding flash ring right around the crosshair center */}
      <div
        key={`ring-${animKey}`}
        className={`bankshot-crosshair-ring fixed -translate-x-1/2 -translate-y-1/2 w-11 h-11 rounded-full border-2 ${tier.ringColor}`}
        style={{
          left: `${reticleX}px`,
          top: `${reticleY}px`,
        }}
      />

      {/* Arcade Multiplier Flash Readout tucked adjacent to the crosshair */}
      <div
        key={`badge-${animKey}`}
        className={`bankshot-crosshair-flash fixed flex items-center gap-2 px-2.5 py-1 rounded-lg border ${tier.accentBg} ${tier.accentBorder} ${tier.glowShadow}`}
        style={{
          left: `${clampedX}px`,
          top: `${clampedY}px`,
        }}
      >
        {/* Bold arcade multiplier numeral */}
        <span
          className={`font-mono text-base font-black leading-none tracking-tight tabular-nums ${tier.accentText}`}
        >
          ×{multiplier}
        </span>

        {/* Segmented bank-chain pips + concise tier label */}
        <div className="flex flex-col leading-none gap-0.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[10px] font-extrabold tracking-wider uppercase text-slate-100 whitespace-nowrap">
              {tier.label}
            </span>
            {damageVal > 0 && (
              <span className="text-[10px] font-mono font-bold text-amber-300 tabular-nums whitespace-nowrap">
                {damageVal} DMG
              </span>
            )}
          </div>

          <div className="flex items-center gap-1">
            {/* Arcade chain pips */}
            <div className="flex items-center gap-0.5" aria-hidden="true">
              {Array.from({ length: 5 }, (_, idx) => (
                <span
                  key={idx}
                  className={`h-1.5 w-2.5 rounded-[2px] ${
                    idx < pipCount ? tier.pipFill : 'bg-slate-700/80'
                  }`}
                />
              ))}
            </div>

            {streakCount >= 2 && (
              <span className="ml-1 text-[9px] font-mono font-bold text-cyan-300 tabular-nums whitespace-nowrap">
                STREAK {streakCount}
              </span>
            )}
            {isNewBest && (
              <span className="ml-1 text-[9px] font-mono font-black text-yellow-300 whitespace-nowrap">
                BEST!
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
