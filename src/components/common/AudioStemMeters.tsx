import React, { useEffect, useRef } from 'react';
import { cinemaAudioEngine } from '../../services/audio/cinemaAudioEngine';

interface AudioStemMetersProps {
  active: boolean;
}

/**
 * Lightweight real-time acoustic routing readout rendered strictly inside the Audio Mixer drawer.
 * Updates bar widths directly via DOM refs to avoid React re-renders during playback.
 */
export const AudioStemMeters: React.FC<AudioStemMetersProps> = ({ active }) => {
  const dlgBarRef = useRef<HTMLDivElement | null>(null);
  const musBarRef = useRef<HTMLDivElement | null>(null);
  const dlgDotRef = useRef<HTMLSpanElement | null>(null);
  const musDotRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!active) return;
    let rafId = 0;
    let lastMs = 0;

    const tick = (now: number) => {
      if (now - lastMs > 48) {
        lastMs = now;
        const snap = cinemaAudioEngine.getStemTelemetry();
        const dlgPct = Math.round(Math.min(1, snap.dialogueLevel * 1.15) * 100);
        const musPct = Math.round(Math.min(1, snap.musicLevel * 1.15) * 100);
        if (dlgBarRef.current) dlgBarRef.current.style.width = `${dlgPct}%`;
        if (musBarRef.current) musBarRef.current.style.width = `${musPct}%`;
        if (dlgDotRef.current) {
          dlgDotRef.current.style.opacity = snap.vocalDetected ? '1' : '0.28';
        }
        if (musDotRef.current) {
          musDotRef.current.style.opacity = musPct > 6 ? '1' : '0.28';
        }
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [active]);

  if (!active) return null;

  return (
    <div className="space-y-2 rounded-lg border border-white/10 bg-black/35 p-2.5">
      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-300">
          <span className="flex items-center gap-1.5">
            <span
              ref={dlgDotRef}
              className="inline-block h-1.5 w-1.5 rounded-full bg-[#E5C158] transition-opacity"
            />
            Dialogue (Behind Screen)
          </span>
          <span className="text-[10px] uppercase tracking-wider text-neutral-400">L · C · R</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            ref={dlgBarRef}
            className="h-full w-0 rounded-full bg-gradient-to-r from-[#B89446] to-[#F3D57C] transition-[width] duration-75"
          />
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between text-[11px] text-neutral-300">
          <span className="flex items-center gap-1.5">
            <span
              ref={musDotRef}
              className="inline-block h-1.5 w-1.5 rounded-full bg-sky-400 transition-opacity"
            />
            Music & SFX (Other Speakers)
          </span>
          <span className="text-[10px] uppercase tracking-wider text-neutral-400">Side · Rear · Top · Sub</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            ref={musBarRef}
            className="h-full w-0 rounded-full bg-gradient-to-r from-sky-500 to-cyan-300 transition-[width] duration-75"
          />
        </div>
      </div>
    </div>
  );
};
