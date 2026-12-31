import { DialogueLine, SpeakerId } from '../game/types';
import vancePortrait from '../assets/images/portrait_vance_1798748785657.jpg';
import kowalskiPortrait from '../assets/images/portrait_kowalski_1798748785783.jpg';
import sablePortrait from '../assets/images/portrait_sable_1798748785915.jpg';
import murdocPortrait from '../assets/images/portrait_murdoc_1798750979342.jpg';
import enemyPortrait from '../assets/images/portrait_enemy_1798748794576.jpg';

interface CodecDialogueProps {
  line: DialogueLine;
  mouthOpen: number; // 0..1 synced to PS1 soundfont syllables
}

const SPEAKER_META: Record<SpeakerId, { portrait: string; accent: string; bg: string }> = {
  vance: {
    portrait: vancePortrait,
    accent: '#a3b18a',
    bg: '#1b211e',
  },
  kowalski: {
    portrait: kowalskiPortrait,
    accent: '#8fa8b5',
    bg: '#1c2024',
  },
  sable: {
    portrait: sablePortrait,
    accent: '#c9a66b',
    bg: '#181e20',
  },
  murdoc: {
    portrait: murdocPortrait,
    accent: '#58d4e8',
    bg: '#162024',
  },
  enemy: {
    portrait: enemyPortrait,
    accent: '#d46b48',
    bg: '#221716',
  },
};

export function CodecDialogue({ line, mouthOpen }: CodecDialogueProps) {
  const meta = SPEAKER_META[line.speaker];
  const talking = mouthOpen > 0.12;

  return (
    <div
      className="pointer-events-none flex items-center gap-3.5 bg-[#0e1211]/94 border px-3.5 py-2.5 max-w-xl w-full shadow-lg"
      style={{ borderColor: talking ? meta.accent : '#3e4642' }}
    >
      {/* Authentic SNES 16-bit Pixel Portrait Frame */}
      <div
        className="relative w-20 h-20 shrink-0 border-2 overflow-hidden"
        style={{
          borderColor: talking ? meta.accent : '#56615a',
          backgroundColor: meta.bg,
        }}
      >
        <img
          src={meta.portrait}
          alt={line.speakerName}
          className="w-full h-full object-cover ps1-canvas"
          style={{
            transform: talking ? `scale(${1.02 + mouthOpen * 0.03})` : 'scale(1)',
            transition: 'transform 60ms linear',
          }}
        />
        {/* Subtle CRT phosphor scanlines over portrait */}
        <div
          className="absolute inset-0 pointer-events-none opacity-35"
          style={{
            backgroundImage:
              'repeating-linear-gradient(0deg, rgba(0,0,0,0.45) 0px, rgba(0,0,0,0.45) 1px, transparent 1px, transparent 3px)',
          }}
        />
        {/* Live voice waveform bars */}
        <div className="absolute bottom-1 left-1 right-1 flex items-end gap-[2px] h-3 pointer-events-none">
          {[0.5, 0.9, 1.0, 0.75, 0.45].map((w, i) => (
            <div
              key={i}
              className="flex-1 transition-all duration-75"
              style={{
                backgroundColor: meta.accent,
                opacity: talking ? 0.85 : 0.2,
                height: talking ? `${Math.max(20, Math.round((mouthOpen * w) * 100))}%` : '15%',
              }}
            />
          ))}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 text-xs mb-1">
          <span style={{ color: meta.accent }} className="tracking-wider">
            {line.speakerName}
          </span>
          <span className="text-[#6f7872]">·</span>
          <span className="text-[#8a938d]">{line.role}</span>
        </div>
        <p className="text-sm text-[#dce2dc] leading-snug">
          “{line.text}”
        </p>
      </div>
    </div>
  );
}
