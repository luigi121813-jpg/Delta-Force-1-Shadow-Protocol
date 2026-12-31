import { useEffect, useState } from 'react';
import { RefreshCw, Trophy, X } from 'lucide-react';
import { fetchCloudLeaderboard } from '../firebase';
import { SaveData, getLevelFromXp } from '../game/progression';
import { LeaderboardEntry } from '../game/types';

interface LeaderboardModalProps {
  save: SaveData;
  signedInUser: { uid: string; email: string | null } | null;
  onSignIn: () => void;
  onSyncNow: () => void;
  onClose: () => void;
}

type SortKey = 'kills' | 'kd' | 'wins' | 'xp';

export function LeaderboardModal({
  save,
  signedInUser,
  onSignIn,
  onSyncNow,
  onClose,
}: LeaderboardModalProps) {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<SortKey>('kills');
  const [error, setError] = useState('');

  const loadBoard = async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchCloudLeaderboard(50);
      setEntries(list);
    } catch {
      setError('Could not load cloud leaderboard yet. Showing your local stats below.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBoard();
  }, []);

  const localKd =
    save.totalDeaths > 0 ? Number((save.totalKills / save.totalDeaths).toFixed(2)) : save.totalKills;
  const localRow: LeaderboardEntry = {
    name: save.callsign || 'OPERATIVE',
    kills: save.totalKills,
    deaths: save.totalDeaths,
    kd: localKd,
    wins: save.mpWins,
    xp: save.xp,
    level: getLevelFromXp(save.xp).level,
    missionsCleared: save.clearedMissions.length,
    secretsFound: save.secretsFound.length,
    updatedAt: save.updatedAt,
  };

  const merged = [...entries];
  if (!merged.some((e) => e.name.toUpperCase() === localRow.name.toUpperCase())) {
    merged.push(localRow);
  }
  merged.sort((a, b) => b[sortBy] - a[sortBy]);

  return (
    <div className="fixed inset-0 z-50 bg-[#0a0d0e]/94 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl bg-[#131819] border border-[#3a4240] flex flex-col max-h-[86vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#2a3330]">
          <div className="flex items-center gap-2.5">
            <Trophy className="w-5 h-5 text-[#e6c35a]" />
            <h2 className="text-2xl text-[#e6ece6] tracking-wide">Global Leaderboard</h2>
          </div>
          <button onClick={onClose} aria-label="Close leaderboard" className="p-1 text-[#8d9690] hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 bg-[#0f1314] border-b border-[#242c2b]">
          <div className="flex items-center gap-1.5">
            {(['kills', 'kd', 'wins', 'xp'] as SortKey[]).map((k) => (
              <button
                key={k}
                onClick={() => setSortBy(k)}
                className={`px-3 py-1 text-xs uppercase border cursor-pointer ${
                  sortBy === k
                    ? 'bg-[#2a332d] border-[#a3b18a] text-white'
                    : 'bg-[#161b1c] border-[#2e3635] text-[#8d9690] hover:text-white'
                }`}
              >
                {k === 'kd' ? 'K/D' : k}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {signedInUser ? (
              <button
                onClick={() => {
                  onSyncNow();
                  setTimeout(() => void loadBoard(), 600);
                }}
                className="px-3 py-1 text-xs bg-[#2a332d] border border-[#a3b18a] text-[#dce6dd] hover:bg-[#36423a] cursor-pointer"
              >
                Sync My Stats
              </button>
            ) : (
              <button
                onClick={onSignIn}
                className="px-3 py-1 text-xs bg-[#a3b18a] text-[#111512] hover:bg-[#b8c99d] cursor-pointer"
              >
                Sign In to Publish Stats
              </button>
            )}
            <button
              onClick={() => void loadBoard()}
              className="flex items-center gap-1 px-2.5 py-1 text-xs border border-[#323a39] text-[#a5ada8] hover:text-white cursor-pointer"
            >
              <RefreshCw className="w-3 h-3" /> Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mx-5 mt-3 text-xs text-[#e0b868] bg-[#241f14] border border-[#524626] px-3 py-2">
            {error}
          </div>
        )}

        <div className="overflow-y-auto p-5">
          {loading ? (
            <div className="text-xs text-[#8d9690] py-6">Loading rankings...</div>
          ) : (
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#2c3433] text-[#8d9690] uppercase">
                  <th className="py-2 pr-2">#</th>
                  <th className="py-2 px-2">Operative</th>
                  <th className="py-2 px-2 text-right">Kills</th>
                  <th className="py-2 px-2 text-right">Deaths</th>
                  <th className="py-2 px-2 text-right">K/D</th>
                  <th className="py-2 px-2 text-right">Wins</th>
                  <th className="py-2 px-2 text-right">XP (Lv)</th>
                  <th className="py-2 px-2 text-right">Missions</th>
                  <th className="py-2 pl-2 text-right">Secrets</th>
                </tr>
              </thead>
              <tbody>
                {merged.map((row, idx) => {
                  const isMe = row.name.toUpperCase() === localRow.name.toUpperCase();
                  return (
                    <tr
                      key={`${row.name}-${idx}`}
                      className={`border-b border-[#1f2625] ${
                        isMe ? 'bg-[#1f2922] text-[#e6f0e4]' : 'text-[#cfd6d0]'
                      }`}
                    >
                      <td className="py-2.5 pr-2 text-[#8d9690]">{idx + 1}</td>
                      <td className="py-2.5 px-2">
                        {row.name} {isMe ? '(You)' : ''}
                      </td>
                      <td className="py-2.5 px-2 text-right text-[#a3b18a]">{row.kills}</td>
                      <td className="py-2.5 px-2 text-right text-[#d47a6a]">{row.deaths}</td>
                      <td className="py-2.5 px-2 text-right text-[#e6ece6]">{row.kd.toFixed(2)}</td>
                      <td className="py-2.5 px-2 text-right text-[#e6c35a]">{row.wins}</td>
                      <td className="py-2.5 px-2 text-right">
                        {row.xp} (Lv.{row.level})
                      </td>
                      <td className="py-2.5 px-2 text-right">{row.missionsCleared}/40</td>
                      <td className="py-2.5 pl-2 text-right">{row.secretsFound}/3</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
