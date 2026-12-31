import { Award, CheckCircle2, Lock, X } from 'lucide-react';
import { ACHIEVEMENTS, SECRET_ROOMS, SaveData } from '../game/progression';

interface AchievementsModalProps {
  save: SaveData;
  onClose: () => void;
}

export function AchievementsModal({ save, onClose }: AchievementsModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-[#0a0d0e]/94 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#131819] border border-[#3a4240] flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a3330]">
          <div className="flex items-center gap-2.5">
            <Award className="w-5 h-5 text-[#a3b18a]" />
            <h2 className="text-2xl text-[#e6ece6] tracking-wide">
              Achievements ({save.achievements.length}/{ACHIEVEMENTS.length})
            </h2>
          </div>
          <button onClick={onClose} aria-label="Close achievements" className="p-1 text-[#8d9690] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="overflow-y-auto p-5 space-y-5">
          {/* Achievement Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ACHIEVEMENTS.map((ach) => {
              const done = save.achievements.includes(ach.id);
              return (
                <div
                  key={ach.id}
                  className={`border p-3 flex items-start gap-3 ${
                    done ? 'bg-[#1c261f] border-[#6d8a6f]' : 'bg-[#161b1c] border-[#293130]'
                  }`}
                >
                  {done ? (
                    <CheckCircle2 className="w-5 h-5 text-[#8fd496] shrink-0 mt-0.5" />
                  ) : (
                    <Lock className="w-4 h-4 text-[#616b66] shrink-0 mt-1" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className={`text-sm ${done ? 'text-[#f0f5ef]' : 'text-[#a8b0ab]'}`}>
                      {ach.title}
                    </div>
                    <div className="text-[11px] text-[#838d87] mt-0.5">{ach.desc}</div>
                    <div className="text-[10px] text-[#e6c35a] mt-1">
                      +{ach.xpReward} XP · +{ach.coinReward} D-Coins
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Secret Rooms Discovery Checklist */}
          <div className="border-t border-[#262e2d] pt-4">
            <div className="text-xs uppercase tracking-wider text-[#a3b18a] mb-2.5">
              Secret Rooms Found ({save.secretsFound.length}/{SECRET_ROOMS.length})
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {SECRET_ROOMS.map((sr) => {
                const found = save.secretsFound.includes(sr.id);
                return (
                  <div
                    key={sr.id}
                    className={`border p-3 text-xs ${
                      found ? 'bg-[#1c261f] border-[#6d8a6f]' : 'bg-[#14191a] border-[#2a3231]'
                    }`}
                  >
                    <div className={found ? 'text-[#e6f0e4]' : 'text-[#9aa49e]'}>
                      {found ? sr.title : '??? Classified Room'}
                    </div>
                    <div className="text-[10px] text-[#7c8580] mt-1">
                      {found ? `Sector: ${sr.mapId.toUpperCase()}` : sr.hint}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
