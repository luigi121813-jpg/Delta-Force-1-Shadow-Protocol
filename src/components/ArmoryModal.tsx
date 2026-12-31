import { useState } from 'react';
import { Check, Coins, Lock, X } from 'lucide-react';
import { GUN_SKINS, PLAYER_SKINS, SaveData } from '../game/progression';

interface ArmoryModalProps {
  save: SaveData;
  onEquipSkin: (id: string) => void;
  onEquipGunSkin: (id: string) => void;
  onBuySkin: (id: string, cost: number) => void;
  onBuyGunSkin: (id: string, cost: number) => void;
  onClose: () => void;
}

export function ArmoryModal({
  save,
  onEquipSkin,
  onEquipGunSkin,
  onBuySkin,
  onBuyGunSkin,
  onClose,
}: ArmoryModalProps) {
  const [tab, setTab] = useState<'operator' | 'weapon'>('operator');

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0d0e]/94 flex items-center justify-center p-4">
      <div className="w-full max-w-3xl bg-[#131819] border border-[#3a4240] flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a3330]">
          <div className="flex items-center gap-4">
            <h2 className="text-2xl text-[#e6ece6] tracking-wide">Armory & Skins</h2>
            <div className="flex items-center gap-1.5 text-sm text-[#e6c35a] bg-[#212015] border border-[#594f2a] px-2.5 py-0.5">
              <Coins className="w-3.5 h-3.5" />
              <span>{save.dCoins} D-Coins</span>
            </div>
          </div>
          <button onClick={onClose} aria-label="Close armory" className="p-1 text-[#8d9690] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center justify-between px-5 py-2.5 border-b border-[#242c2b] bg-[#0f1314]">
          <div className="flex gap-2">
            {(['operator', 'weapon'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={`px-3.5 py-1.5 text-xs uppercase tracking-wider border cursor-pointer ${
                  tab === k
                    ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                    : 'bg-[#161b1c] border-[#2e3635] text-[#8d9690] hover:text-white'
                }`}
              >
                {k === 'operator' ? 'Operator Skins' : 'Gun Skins'}
              </button>
            ))}
          </div>
          <div className="text-xs text-[#9aa49e]">Total Kills: {save.totalKills}</div>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 overflow-y-auto">
          {tab === 'operator'
            ? PLAYER_SKINS.map((s) => {
                const unlocked = save.unlockedSkins.includes(s.id) || save.totalKills >= s.killsRequired;
                const equipped = save.equippedSkin === s.id;
                const canBuy = !unlocked && save.dCoins >= s.coinCost && s.coinCost > 0;
                return (
                  <div
                    key={s.id}
                    className={`border p-3.5 flex flex-col gap-2.5 ${
                      equipped ? 'bg-[#1d251f] border-[#a3b18a]' : 'bg-[#171c1d] border-[#2d3534]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-[#eef2ee]">{s.name}</span>
                      <span
                        className="w-5 h-5 border border-[#4a5452]"
                        style={{ backgroundColor: s.accentHex }}
                      />
                    </div>
                    <div className="text-[11px] text-[#949d97]">{s.desc}</div>
                    <div className="text-[10px] text-[#838d87] uppercase">
                      Headgear: {s.headgear} · Unlock: {s.killsRequired} Kills
                    </div>
                    <div className="mt-auto pt-1">
                      {equipped ? (
                        <div className="flex items-center justify-center gap-1 py-1.5 text-xs bg-[#2a382c] text-[#a3d49a] border border-[#527057]">
                          <Check className="w-3.5 h-3.5" /> Equipped
                        </div>
                      ) : unlocked ? (
                        <button
                          onClick={() => onEquipSkin(s.id)}
                          className="w-full py-1.5 text-xs bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] cursor-pointer"
                        >
                          Equip
                        </button>
                      ) : canBuy ? (
                        <button
                          onClick={() => onBuySkin(s.id, s.coinCost)}
                          className="w-full py-1.5 text-xs bg-[#3b341e] border border-[#a88c3a] text-[#f0d884] hover:bg-[#4d4426] cursor-pointer"
                        >
                          Unlock ({s.coinCost} D-Coins)
                        </button>
                      ) : (
                        <div className="flex items-center justify-center gap-1 py-1.5 text-[11px] bg-[#121617] border border-[#272e2d] text-[#707874]">
                          <Lock className="w-3 h-3" /> {s.killsRequired} Kills or {s.coinCost} D
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            : GUN_SKINS.map((g) => {
                const unlocked = save.unlockedGunSkins.includes(g.id) || save.totalKills >= g.killsRequired;
                const equipped = save.equippedGunSkin === g.id;
                const canBuy = !unlocked && save.dCoins >= g.coinCost && g.coinCost > 0;
                return (
                  <div
                    key={g.id}
                    className={`border p-3.5 flex flex-col gap-2.5 ${
                      equipped ? 'bg-[#1d251f] border-[#a3b18a]' : 'bg-[#171c1d] border-[#2d3534]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-[#eef2ee]">{g.name}</span>
                      <span
                        className="w-5 h-5 border border-[#4a5452]"
                        style={{ backgroundColor: g.accentHex }}
                      />
                    </div>
                    <div className="text-[11px] text-[#949d97]">{g.desc}</div>
                    <div className="text-[10px] text-[#838d87] uppercase">
                      Unlock: {g.killsRequired} Kills
                    </div>
                    <div className="mt-auto pt-1">
                      {equipped ? (
                        <div className="flex items-center justify-center gap-1 py-1.5 text-xs bg-[#2a382c] text-[#a3d49a] border border-[#527057]">
                          <Check className="w-3.5 h-3.5" /> Equipped
                        </div>
                      ) : unlocked ? (
                        <button
                          onClick={() => onEquipGunSkin(g.id)}
                          className="w-full py-1.5 text-xs bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] cursor-pointer"
                        >
                          Equip
                        </button>
                      ) : canBuy ? (
                        <button
                          onClick={() => onBuyGunSkin(g.id, g.coinCost)}
                          className="w-full py-1.5 text-xs bg-[#3b341e] border border-[#a88c3a] text-[#f0d884] hover:bg-[#4d4426] cursor-pointer"
                        >
                          Unlock ({g.coinCost} D-Coins)
                        </button>
                      ) : (
                        <div className="flex items-center justify-center gap-1 py-1.5 text-[11px] bg-[#121617] border border-[#272e2d] text-[#707874]">
                          <Lock className="w-3 h-3" /> {g.killsRequired} Kills or {g.coinCost} D
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
        </div>
      </div>
    </div>
  );
}
