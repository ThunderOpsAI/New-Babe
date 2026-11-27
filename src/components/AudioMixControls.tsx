import React from 'react';
import { Music, Volume2, VolumeX } from 'lucide-react';
import type { AudioMixSettings } from '../view/soundEngine';

export interface AudioMixControlsProps {
  readonly mix: AudioMixSettings;
  readonly onUpdateMix: (patch: Partial<AudioMixSettings>) => void;
}

/**
 * Compact individual Music and SFX mute toggles + volume sliders for the bottom control dock.
 */
export const AudioMixControls: React.FC<AudioMixControlsProps> = ({
  mix,
  onUpdateMix,
}) => {
  const musicPct = Math.round(mix.musicVolume * 100);
  const sfxPct = Math.round(mix.sfxVolume * 100);
  const musicActive = mix.musicEnabled && musicPct > 0;
  const sfxActive = mix.sfxEnabled && sfxPct > 0;

  return (
    <section
      aria-label="Audio mix controls"
      data-testid="audio-mix-controls"
      className="flex items-center gap-2 px-2.5 py-1 rounded-xl bg-slate-900/90 border border-slate-700/80 shrink-0"
    >
      {/* Music Channel */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() =>
            onUpdateMix({
              musicEnabled: !mix.musicEnabled,
              musicVolume: !mix.musicEnabled && mix.musicVolume === 0 ? 0.45 : mix.musicVolume,
            })
          }
          aria-pressed={musicActive}
          data-testid="audio-toggle-music"
          title={musicActive ? 'Mute Music' : 'Unmute Music'}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-teal-300 ${
            musicActive
              ? 'bg-teal-500/20 text-teal-200 border border-teal-400/45'
              : 'bg-slate-800/80 text-slate-400 border border-slate-700 hover:text-slate-200'
          }`}
        >
          <Music className="w-3.5 h-3.5 shrink-0" />
          <span>Music</span>
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={mix.musicEnabled ? musicPct : 0}
          onChange={(e) => {
            const pct = Number(e.target.value);
            onUpdateMix({
              musicVolume: pct / 100,
              musicEnabled: pct > 0,
            });
          }}
          aria-label="Music volume"
          data-testid="audio-slider-music"
          className="w-12 sm:w-14 h-1.5 accent-teal-400 cursor-pointer"
        />
        <span className="w-7 text-right font-mono text-[10px] text-slate-300 tabular-nums shrink-0">
          {mix.musicEnabled ? `${musicPct}%` : '0%'}
        </span>
      </div>

      <span aria-hidden="true" className="w-px h-4 bg-slate-700/80 shrink-0" />

      {/* SFX Channel */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() =>
            onUpdateMix({
              sfxEnabled: !mix.sfxEnabled,
              sfxVolume: !mix.sfxEnabled && mix.sfxVolume === 0 ? 0.8 : mix.sfxVolume,
            })
          }
          aria-pressed={sfxActive}
          data-testid="audio-toggle-sfx"
          title={sfxActive ? 'Mute SFX' : 'Unmute SFX'}
          className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-300 ${
            sfxActive
              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/45'
              : 'bg-slate-800/80 text-slate-400 border border-slate-700 hover:text-slate-200'
          }`}
        >
          {sfxActive ? (
            <Volume2 className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <VolumeX className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>SFX</span>
        </button>
        <input
          type="range"
          min={0}
          max={100}
          step={5}
          value={mix.sfxEnabled ? sfxPct : 0}
          onChange={(e) => {
            const pct = Number(e.target.value);
            onUpdateMix({
              sfxVolume: pct / 100,
              sfxEnabled: pct > 0,
            });
          }}
          aria-label="SFX volume"
          data-testid="audio-slider-sfx"
          className="w-12 sm:w-14 h-1.5 accent-amber-400 cursor-pointer"
        />
        <span className="w-7 text-right font-mono text-[10px] text-slate-300 tabular-nums shrink-0">
          {mix.sfxEnabled ? `${sfxPct}%` : '0%'}
        </span>
      </div>
    </section>
  );
};
