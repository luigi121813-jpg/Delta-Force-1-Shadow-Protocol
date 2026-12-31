import { X } from 'lucide-react';
import {
  DIFFICULTY_SETTINGS,
  DifficultyLevel,
  LANGUAGE_LABELS,
  LanguageCode,
  TRANSLATIONS,
} from '../game/i18n';

interface CampaignSelectProps {
  volume: number;
  difficulty: DifficultyLevel;
  language: LanguageCode;
  hasProgress: boolean;
  onVolumeChange: (v: number) => void;
  onDifficultyChange: (d: DifficultyLevel) => void;
  onLanguageChange: (l: LanguageCode) => void;
  onStart: () => void;
  onClose: () => void;
}

const DIFF_ORDER: DifficultyLevel[] = ['recruit', 'operative', 'veteran', 'shadow'];
const LANG_ORDER: LanguageCode[] = ['en', 'es', 'fr', 'de', 'ja'];

export function CampaignSelect({
  volume,
  difficulty,
  language,
  hasProgress,
  onVolumeChange,
  onDifficultyChange,
  onLanguageChange,
  onStart,
  onClose,
}: CampaignSelectProps) {
  const t = TRANSLATIONS[language];

  return (
    <div className="fixed inset-0 z-40 bg-[#121618]/92 flex items-center justify-center p-5">
      <div className="w-full max-w-md bg-[#1a2022] border border-[#424d4a] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#323b39]">
          <h2 className="text-2xl text-[#ecf0ec] tracking-wide">{t.campaign}</h2>
          <button
            onClick={onClose}
            aria-label="Close Campaign Menu"
            className="p-1 text-[#9aa49e] hover:text-white cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {/* Volume Control */}
          <div>
            <div className="flex items-center justify-between text-xs text-[#b4bdb7] mb-2">
              <span>{t.volume}</span>
              <span className="text-[#a3b18a]">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={volume}
              onChange={(e) => onVolumeChange(Number(e.target.value))}
              className="w-full accent-[#a3b18a] cursor-pointer"
            />
          </div>

          {/* Difficulty Selector */}
          <div>
            <div className="text-xs text-[#b4bdb7] mb-2">{t.difficulty}</div>
            <div className="grid grid-cols-2 gap-2">
              {DIFF_ORDER.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onDifficultyChange(d)}
                  className={`py-2 px-3 text-xs border cursor-pointer transition-colors ${
                    difficulty === d
                      ? 'bg-[#a3b18a] border-[#a3b18a] text-[#111512]'
                      : 'bg-[#14191b] border-[#36403d] text-[#c5cec8] hover:border-[#a3b18a]'
                  }`}
                >
                  {t[DIFFICULTY_SETTINGS[d].labelKey]}
                </button>
              ))}
            </div>
          </div>

          {/* Language Selector */}
          <div>
            <div className="text-xs text-[#b4bdb7] mb-2">{t.language}</div>
            <div className="grid grid-cols-3 gap-2">
              {LANG_ORDER.map((l) => (
                <button
                  key={l}
                  type="button"
                  onClick={() => onLanguageChange(l)}
                  className={`py-2 px-2 text-xs border cursor-pointer transition-colors ${
                    language === l
                      ? 'bg-[#2a332d] border-[#a3b18a] text-[#f0f4f0]'
                      : 'bg-[#14191b] border-[#36403d] text-[#b4bdb7] hover:border-[#5e6c64] hover:text-white'
                  }`}
                >
                  {LANGUAGE_LABELS[l]}
                </button>
              ))}
            </div>
          </div>

          <button
            onClick={onStart}
            className="w-full py-3 bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] text-base tracking-wider uppercase cursor-pointer transition-colors"
          >
            {hasProgress ? t.resumeCampaign : t.start}
          </button>
        </div>
      </div>
    </div>
  );
}
