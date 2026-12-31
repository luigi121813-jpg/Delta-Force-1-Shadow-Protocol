import { useRef, useState } from 'react';
import { Cloud, Download, Upload, X } from 'lucide-react';
import { SaveData, getLevelFromXp, validateSaveData } from '../game/progression';

interface SaveFileModalProps {
  save: SaveData;
  signedInUser: { uid: string; email: string | null } | null;
  onUpdateCallsign: (name: string) => void;
  onImportSave: (data: SaveData) => void;
  onSignIn: () => void;
  onSignOut: () => void;
  onSyncCloud: () => void;
  onClose: () => void;
}

export function SaveFileModal({
  save,
  signedInUser,
  onUpdateCallsign,
  onImportSave,
  onSignIn,
  onSignOut,
  onSyncCloud,
  onClose,
}: SaveFileModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [status, setStatus] = useState('');
  const lvl = getLevelFromXp(save.xp);
  const kd = save.totalDeaths > 0 ? (save.totalKills / save.totalDeaths).toFixed(2) : String(save.totalKills);

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(save, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `delta-force-save-${save.callsign.toLowerCase().replace(/[^a-z0-9_-]/g, '') || 'operative'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatus('Save file exported.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      const valid = validateSaveData(parsed);
      if (!valid) {
        setStatus('Invalid save file format.');
        return;
      }
      onImportSave(valid);
      setStatus('Save file loaded.');
    } catch {
      setStatus('Could not read save file.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0d0e]/94 flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-[#131819] border border-[#3a4240] p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-[#2a3330] pb-3">
          <h2 className="text-2xl text-[#e6ece6] tracking-wide">Save File & Cloud Sync</h2>
          <button onClick={onClose} aria-label="Close save menu" className="p-1 text-[#8d9690] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label className="block text-xs text-[#8d9690] mb-1">Operative Callsign</label>
          <input
            type="text"
            maxLength={16}
            value={save.callsign}
            onChange={(e) => onUpdateCallsign(e.target.value.slice(0, 16))}
            className="w-full bg-[#181d1e] border border-[#323a39] px-3 py-1.5 text-sm text-white focus:outline-none focus:border-[#a3b18a]"
          />
        </div>

        <div className="grid grid-cols-3 gap-2 text-xs bg-[#0f1314] border border-[#262e2d] p-3">
          <div>
            <div className="text-[#838d87]">Rank</div>
            <div className="text-[#e6ece6]">Lv.{lvl.level} {lvl.rank}</div>
          </div>
          <div>
            <div className="text-[#838d87]">D-Coins</div>
            <div className="text-[#e6c35a]">{save.dCoins}</div>
          </div>
          <div>
            <div className="text-[#838d87]">XP</div>
            <div className="text-[#a3b18a]">{save.xp}</div>
          </div>
          <div>
            <div className="text-[#838d87]">Kills / Deaths</div>
            <div className="text-[#dce2dc]">{save.totalKills} / {save.totalDeaths}</div>
          </div>
          <div>
            <div className="text-[#838d87]">K/D Ratio</div>
            <div className="text-[#dce2dc]">{kd}</div>
          </div>
          <div>
            <div className="text-[#838d87]">MP Wins</div>
            <div className="text-[#dce2dc]">{save.mpWins}</div>
          </div>
          <div>
            <div className="text-[#838d87]">Campaign</div>
            <div className="text-[#dce2dc]">{save.clearedMissions.length} / 40</div>
          </div>
          <div>
            <div className="text-[#838d87]">Secrets</div>
            <div className="text-[#dce2dc]">{save.secretsFound.length} / 3</div>
          </div>
          <div>
            <div className="text-[#838d87]">Achievements</div>
            <div className="text-[#dce2dc]">{save.achievements.length} / 14</div>
          </div>
        </div>

        {/* Cloud Save */}
        <div className="border border-[#2b3432] bg-[#161c1d] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#cfd6d0]">
            <Cloud className="w-4 h-4 text-[#a3b18a]" />
            <span>{signedInUser ? `Signed in: ${signedInUser.email ?? 'Google Account'}` : 'Local save active — sign in for cloud sync'}</span>
          </div>
          <div className="flex gap-2">
            {signedInUser ? (
              <>
                <button
                  onClick={() => {
                    onSyncCloud();
                    setStatus('Cloud save synced.');
                  }}
                  className="px-3 py-1 bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] cursor-pointer"
                >
                  Sync Cloud
                </button>
                <button
                  onClick={onSignOut}
                  className="px-3 py-1 border border-[#3e4845] text-[#cfd6d0] hover:bg-[#222929] cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <button
                onClick={onSignIn}
                className="px-3 py-1 bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] cursor-pointer"
              >
                Sign In with Google
              </button>
            )}
          </div>
        </div>

        {/* Local Save File Export / Import */}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={handleExport}
            className="flex items-center justify-center gap-2 py-2.5 bg-[#262f2b] border border-[#4e5e56] text-[#eef2ee] text-xs hover:bg-[#313d38] cursor-pointer"
          >
            <Download className="w-4 h-4" /> Export Save (.json)
          </button>
          <button
            onClick={() => fileRef.current?.click()}
            className="flex items-center justify-center gap-2 py-2.5 bg-[#1b2021] border border-[#3e4845] text-[#dce2dc] text-xs hover:bg-[#252c2d] cursor-pointer"
          >
            <Upload className="w-4 h-4" /> Import Save (.json)
          </button>
          <input ref={fileRef} type="file" accept=".json,application/json" onChange={handleImportFile} className="hidden" />
        </div>

        {status && <div className="text-xs text-[#a3d49a] text-center">{status}</div>}
      </div>
    </div>
  );
}
