import React, { useEffect, useRef, useState } from 'react';
import { SignatureTheme } from '../core/expansionConfig';
import type { KillComboEvent } from '../view/arenaSceneController';

export interface KillComboOverlayProps {
  readonly comboEvent: KillComboEvent | null;
  readonly theme?: SignatureTheme;
}

function comboTierStyle(
  count: number,
  theme: SignatureTheme,
): {
  subtitle: string;
  titleColor: string;
  subtitleColor: string;
  ruleColor: string;
  fontClass: string;
} {
  const fontClass =
    theme === 'billiards'
      ? 'font-serif italic tracking-normal'
      : theme === 'arcade'
        ? 'font-mono tracking-widest'
        : 'font-sans tracking-wider';

  const subtitle =
    count >= 5
      ? `${count} KILLS · UNSTOPPABLE`
      : count === 4
        ? '4 KILLS · QUAD KILL'
        : count === 3
          ? '3 KILLS · TRIPLE KILL'
          : '2 KILLS · DOUBLE KILL';

  if (count >= 5) {
    return {
      subtitle,
      titleColor: 'text-yellow-200',
      subtitleColor: 'text-amber-300',
      ruleColor: 'bg-yellow-300/90',
      fontClass,
    };
  }
  if (count === 4) {
    return {
      subtitle,
      titleColor: 'text-orange-200',
      subtitleColor: 'text-amber-300',
      ruleColor: 'bg-orange-400/90',
      fontClass,
    };
  }
  if (count === 3) {
    return {
      subtitle,
      titleColor: 'text-amber-100',
      subtitleColor: 'text-cyan-300',
      ruleColor: 'bg-amber-300/85',
      fontClass,
    };
  }
  return {
    subtitle,
    titleColor: 'text-cyan-100',
    subtitleColor: 'text-teal-300',
    ruleColor: 'bg-teal-300/85',
    fontClass,
  };
}

/**
 * Dynamic 'COMBO' text overlay positioned cleanly above the tactical Header.
 * Triggers whenever consecutive enemy kills are achieved within a short time window,
 * using a kinetic announcer-style rise and fade animation.
 */
export const KillComboOverlay: React.FC<KillComboOverlayProps> = ({
  comboEvent,
  theme = 'cyberpunk',
}) => {
  const [visibleEvent, setVisibleEvent] = useState<KillComboEvent | null>(null);
  const lastIdRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (!comboEvent) {
      setVisibleEvent(null);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    if (comboEvent.id === lastIdRef.current) return;
    lastIdRef.current = comboEvent.id;
    setVisibleEvent(comboEvent);

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setVisibleEvent(null);
      timerRef.current = null;
    }, 1850);
  }, [comboEvent]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  if (!visibleEvent || visibleEvent.count < 2) {
    return null;
  }

  const style = comboTierStyle(visibleEvent.count, theme);

  return (
    <div
      className="pointer-events-none fixed top-1.5 left-1/2 -translate-x-1/2 z-[18] select-none overflow-visible"
      aria-live="polite"
      data-testid="kill-combo-overlay"
      data-combo-count={String(visibleEvent.count)}
    >
      <div
        key={visibleEvent.id}
        className="bankshot-combo-float flex flex-col items-center text-center"
      >
        <div
          className={`flex items-baseline gap-2 text-lg sm:text-xl font-black uppercase leading-none whitespace-nowrap ${style.fontClass} ${style.titleColor}`}
          style={{
            paintOrder: 'stroke fill',
            WebkitTextStroke: '3px rgba(5, 10, 16, 0.94)',
            textShadow:
              '0 2px 12px rgba(4, 10, 16, 0.96), 0 0 18px rgba(6, 16, 26, 0.88)',
          }}
        >
          <span>COMBO</span>
          <span className="font-mono tabular-nums text-amber-300">
            ×{visibleEvent.count}
          </span>
        </div>
        <div className={`my-0.5 h-[2px] w-20 rounded-full ${style.ruleColor}`} />
        <div
          className={`text-[10px] sm:text-[11px] font-mono font-bold tracking-widest uppercase tabular-nums whitespace-nowrap ${style.subtitleColor}`}
          style={{
            paintOrder: 'stroke fill',
            WebkitTextStroke: '2.2px rgba(5, 10, 16, 0.94)',
            textShadow: '0 2px 8px rgba(4, 10, 16, 0.95)',
          }}
        >
          {style.subtitle}
        </div>
      </div>
    </div>
  );
};
