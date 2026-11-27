import React, { useEffect, useRef, useState } from 'react';

export interface PingCooldownCursorProps {
  readonly pointerPos: { x: number; y: number } | null;
  readonly fallbackPos: { x: number; y: number };
  readonly remainingSec: number;
  readonly durationSec: number;
  readonly triggerId: number;
}

const RING_RADIUS = 16;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

/**
 * Radial 'Ping Cooldown' ring anchored smoothly around the cursor whenever a tactical ping
 * is placed. Sweeps clockwise while cooling down, then emits a brief ready flash once a new
 * tactical ping can be placed.
 */
export const PingCooldownCursor: React.FC<PingCooldownCursorProps> = ({
  pointerPos,
  fallbackPos,
  remainingSec,
  durationSec,
  triggerId,
}) => {
  const [readyFlashId, setReadyFlashId] = useState(0);
  const wasCoolingRef = useRef(false);
  const flashTimerRef = useRef<number | null>(null);

  const isCooling = triggerId > 0 && remainingSec > 0.01;

  useEffect(() => {
    if (isCooling) {
      wasCoolingRef.current = true;
      return;
    }
    if (wasCoolingRef.current && triggerId > 0) {
      wasCoolingRef.current = false;
      setReadyFlashId((id) => id + 1);
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
      flashTimerRef.current = window.setTimeout(() => {
        setReadyFlashId(0);
        flashTimerRef.current = null;
      }, 320);
    }
  }, [isCooling, triggerId]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  if (!isCooling && readyFlashId === 0) {
    return null;
  }

  const pos = pointerPos ?? fallbackPos;
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const cx = Math.max(24, Math.min(vw - 24, pos.x));
  const cy = Math.max(24, Math.min(vh - 24, pos.y));

  return (
    <div
      className="pointer-events-none fixed inset-0 z-[15] overflow-hidden select-none"
      data-testid="ping-cooldown-cursor"
      data-cooling={isCooling ? 'true' : 'false'}
      aria-hidden="true"
    >
      <div
        className="fixed -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
        style={{ left: `${cx}px`, top: `${cy}px` }}
      >
        {isCooling ? (
          <>
            <svg
              key={`cooldown-${triggerId}`}
              width="44"
              height="44"
              viewBox="0 0 44 44"
              className="-rotate-90 drop-shadow-[0_0_6px_rgba(56,189,248,0.45)]"
            >
              <circle
                cx="22"
                cy="22"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(56, 189, 248, 0.22)"
                strokeWidth="2.5"
              />
              <circle
                cx="22"
                cy="22"
                r={RING_RADIUS}
                fill="none"
                stroke="#38bdf8"
                strokeWidth="2.75"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                className="bankshot-ping-cooldown-arc"
                style={
                  {
                    '--ping-circ': `${RING_CIRCUMFERENCE}`,
                    animationDuration: `${Math.max(0.2, durationSec)}s`,
                  } as React.CSSProperties
                }
              />
            </svg>
            <span className="-mt-0.5 px-1.5 py-0.25 rounded bg-[#07131e]/90 border border-sky-400/40 font-mono text-[9px] font-bold text-sky-300 tabular-nums leading-tight">
              PING {remainingSec.toFixed(1)}s
            </span>
          </>
        ) : (
          <div
            key={`ready-${readyFlashId}`}
            className="bankshot-ping-ready-ring w-9 h-9 rounded-full border-2 border-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.65)]"
          />
        )}
      </div>
    </div>
  );
};
