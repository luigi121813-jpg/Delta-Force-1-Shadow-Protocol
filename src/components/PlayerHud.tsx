import { PlayerHudState, RadarBlip, SecretPromptState, WEAPONS } from '../game/types';

interface PlayerHudProps {
  label?: string;
  player: PlayerHudState;
  blips: RadarBlip[];
  compact?: boolean;
  secretPrompt?: SecretPromptState | null;
}

export function PlayerHud({ label, player, blips, compact = false, secretPrompt }: PlayerHudProps) {
  const weapon = WEAPONS[player.weapon];
  const lowHp = player.hp < 35;

  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden select-none">
      {/* Damage red vignette */}
      {(player.damageFlash > 0.02 || lowHp) && (
        <div
          className="absolute inset-0 transition-opacity duration-75"
          style={{
            opacity: Math.max(player.damageFlash * 0.52, lowHp ? (35 - player.hp) / 70 : 0),
            background:
              'radial-gradient(ellipse at center, rgba(160,24,20,0) 46%, rgba(145,22,18,0.78) 100%)',
          }}
        />
      )}

      {/* Split-screen player tag */}
      {label && (
        <div className="absolute top-2.5 left-3 text-xs text-[#dce2dc] bg-[#0e1211]/80 px-2 py-0.5 border border-[#3a4240]">
          {label} · {player.kills} K
        </div>
      )}

      {/* Open Holographic / Red Dot Sight Reticle when ADS with M4-SD */}
      {player.alive && player.ads && player.weapon === 'm4' && (
        <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
          <svg
            width={compact ? 110 : 168}
            height={compact ? 110 : 168}
            viewBox="0 0 120 120"
            className="drop-shadow-[0_0_6px_rgba(255,48,48,0.85)]"
          >
            {/* Outer subtle holographic ring with tactical tick notches */}
            <circle
              cx="60"
              cy="60"
              r="22"
              fill="none"
              stroke="rgba(255,58,48,0.72)"
              strokeWidth="1.6"
              strokeDasharray="16 6"
            />
            <line x1="60" y1="30" x2="60" y2="41" stroke="rgba(255,58,48,0.85)" strokeWidth="1.6" />
            <line x1="60" y1="79" x2="60" y2="90" stroke="rgba(255,58,48,0.85)" strokeWidth="1.6" />
            <line x1="30" y1="60" x2="41" y2="60" stroke="rgba(255,58,48,0.85)" strokeWidth="1.6" />
            <line x1="79" y1="60" x2="90" y2="60" stroke="rgba(255,58,48,0.85)" strokeWidth="1.6" />
            {/* Crisp illuminated center red dot */}
            <circle cx="60" cy="60" r="3.4" fill="rgba(255,36,28,0.35)" />
            <circle cx="60" cy="60" r="1.9" fill="#ff3028" />
          </svg>
        </div>
      )}

      {/* Crosshair + CoD Hitmarker */}
      {player.alive && (
        <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          {!player.ads && (
            <div className="relative w-6 h-6">
              <div className="absolute left-1/2 top-0 w-px h-2 -translate-x-1/2 bg-[#dce2dc]/85" />
              <div className="absolute left-1/2 bottom-0 w-px h-2 -translate-x-1/2 bg-[#dce2dc]/85" />
              <div className="absolute top-1/2 left-0 h-px w-2 -translate-y-1/2 bg-[#dce2dc]/85" />
              <div className="absolute top-1/2 right-0 h-px w-2 -translate-y-1/2 bg-[#dce2dc]/85" />
            </div>
          )}
          {player.hitMarker > 0.05 && (
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ opacity: player.hitMarker }}
            >
              <svg width="26" height="26" viewBox="0 0 26 26">
                <path
                  d="M5 5 L10 10 M21 5 L16 10 M5 21 L10 16 M21 21 L16 16"
                  stroke={player.hitHeadshot ? '#e0533c' : '#f2f5f0'}
                  strokeWidth="2.2"
                />
              </svg>
            </div>
          )}
        </div>
      )}

      {/* Respawn overlay */}
      {!player.alive && (
        <div className="absolute inset-0 flex items-center justify-center bg-black/55">
          <div className="text-center">
            <div className="text-lg text-[#d4604d] tracking-wider">DOWN</div>
            {player.respawnIn > 0 && (
              <div className="text-xs text-[#cfd6d0] mt-1">
                Redeploying in {player.respawnIn.toFixed(1)}s
              </div>
            )}
          </div>
        </div>
      )}

      {/* Secret Door / Keypad Interactive Prompt */}
      {secretPrompt && player.alive && !player.nearObjective && (
        <div className="absolute left-1/2 bottom-28 -translate-x-1/2 bg-[#0e1211]/92 border border-[#a3b18a] px-4 py-2 text-center shadow-lg">
          <div className="text-xs text-[#e6b84c] tracking-wider uppercase">
            {secretPrompt.label}
          </div>
          <div className="text-[11px] text-[#dce2dc] mt-0.5">
            {secretPrompt.unlocked
              ? 'Door Unlocked — Enter Room'
              : secretPrompt.requiresCode
                ? 'Press [F] to Enter Keypad Code'
                : 'Press [F] to Open Hidden Door'}
          </div>
        </div>
      )}

      {/* Objective capture progress */}
      {player.nearObjective && (
        <div className="absolute left-1/2 bottom-24 -translate-x-1/2 w-56 bg-[#0e1211]/88 border border-[#56615a] p-2">
          <div className="text-[11px] text-[#e6b84c] text-center mb-1">
            {player.objectiveActionLabel || 'Securing Objective'}… {Math.round(player.objectiveProgress * 100)}%
          </div>
          <div className="h-1.5 bg-[#222826]">
            <div
              className="h-full bg-[#e6b84c]"
              style={{ width: `${Math.round(player.objectiveProgress * 100)}%` }}
            />
          </div>
        </div>
      )}

      {/* Mini Radar (Top-left on single player, top-right on compact) */}
      {!compact && (
        <div className="absolute top-4 left-4 w-24 h-24 rounded-full bg-[#0c100f]/82 border border-[#444e49] overflow-hidden">
          <div className="absolute inset-0 border border-[#2a332f] rounded-full m-4" />
          <div className="absolute left-1/2 top-0 bottom-0 w-px bg-[#262f2b]" />
          <div className="absolute top-1/2 left-0 right-0 h-px bg-[#262f2b]" />
          {/* Blips rotated relative to player yaw */}
          {blips.map((b, i) => {
            const dx = b.x - player.x;
            const dz = b.z - player.z;
            const cos = Math.cos(player.yaw);
            const sin = Math.sin(player.yaw);
            const rx = dx * cos - dz * sin;
            const rz = dx * sin + dz * cos;
            const scale = 2.0; // pixels per meter
            const px = Math.max(-42, Math.min(42, rx * scale));
            const py = Math.max(-42, Math.min(42, rz * scale));
            const color =
              b.kind === 'objective' ? '#e6b84c' : b.kind === 'player' ? '#70b8e6' : '#d64c3b';
            return (
              <div
                key={i}
                className="absolute w-2 h-2 -ml-1 -mt-1"
                style={{
                  left: `calc(50% + ${px}px)`,
                  top: `calc(50% + ${py}px)`,
                  backgroundColor: color,
                  borderRadius: b.kind === 'objective' ? '0px' : '9999px',
                }}
              />
            );
          })}
          {/* Player center arrow */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-0 h-0 border-l-[4px] border-r-[4px] border-b-[7px] border-l-transparent border-r-transparent border-b-[#d8e3d6]" />
        </div>
      )}

      {/* Bottom-left Health */}
      <div className={`absolute ${compact ? 'bottom-2 left-2' : 'bottom-5 left-5'} bg-[#0e1211]/82 border border-[#3a4240] px-3 py-1.5 min-w-[130px]`}>
        <div className="flex items-baseline justify-between font-mono-tech">
          <span className="text-[11px] text-[#8a938d]">HP</span>
          <span className={`${compact ? 'text-lg' : 'text-2xl'} font-semibold ${lowHp ? 'text-[#e05b47]' : 'text-[#dce2dc]'}`}>
            {player.hp}
          </span>
        </div>
        <div className="h-1 bg-[#222826] mt-1">
          <div
            className="h-full transition-all duration-100"
            style={{
              width: `${Math.max(0, Math.min(100, (player.hp / player.maxHp) * 100))}%`,
              backgroundColor: lowHp ? '#d44b38' : '#a3b18a',
            }}
          />
        </div>
      </div>

      {/* Bottom-right Weapon & Ammo */}
      <div className={`absolute ${compact ? 'bottom-2 right-2' : 'bottom-5 right-5'} bg-[#0e1211]/82 border border-[#3a4240] px-3 py-1.5 text-right min-w-[140px]`}>
        <div className="text-[11px] font-mono-tech text-[#9aa49e] tracking-wide">
          {weapon.shortName}
        </div>
        <div className="flex items-baseline justify-end gap-1.5 font-mono-tech">
          <span className={`${compact ? 'text-xl' : 'text-3xl'} font-semibold text-[#e6ece6]`}>
            {player.ammo}
          </span>
          <span className="text-xs text-[#7d8680]">/ {player.reserve}</span>
        </div>
        {player.reloading && (
          <div className="h-1 bg-[#222826] mt-1">
            <div
              className="h-full bg-[#e6b84c]"
              style={{ width: `${Math.round(player.reloadProgress * 100)}%` }}
            />
          </div>
        )}
      </div>
    </div>
  );
}
