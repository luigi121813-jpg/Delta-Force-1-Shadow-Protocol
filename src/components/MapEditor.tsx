import { ChangeEvent, useMemo, useRef, useState } from 'react';
import { Download, Save, Trash2, Upload, X } from 'lucide-react';
import { createEmptyCustomMap, validateMapData } from '../game/maps';
import { CustomMapData, MapTheme, TileKind } from '../game/types';

interface MapEditorProps {
  customMaps: CustomMapData[];
  onSaveMap: (map: CustomMapData) => void;
  onDeleteMap: (id: string) => void;
  onPlayMap: (map: CustomMapData) => void;
  onClose: () => void;
}

const BRUSHES: { kind: TileKind; label: string; color: string }[] = [
  { kind: 'empty', label: 'Floor', color: '#262b2c' },
  { kind: 'wall', label: 'Wall', color: '#6b726d' },
  { kind: 'building', label: 'Building', color: '#4c5358' },
  { kind: 'cover', label: 'Sandbag', color: '#9c8f73' },
  { kind: 'crate', label: 'Crate', color: '#7a6348' },
  { kind: 'pillar', label: 'Pillar/Tree', color: '#485046' },
  { kind: 'wire', label: 'Wire', color: '#585c59' },
  { kind: 'light', label: 'Lamp', color: '#d99b52' },
  { kind: 'spawn', label: 'Player Spawn', color: '#63b875' },
  { kind: 'enemy', label: 'Enemy Spawn', color: '#b84232' },
  { kind: 'objective', label: 'Objective', color: '#e6b84c' },
];

const TILE_COLOR: Record<TileKind, string> = BRUSHES.reduce(
  (acc, b) => ({ ...acc, [b.kind]: b.color }),
  {} as Record<TileKind, string>,
);

export function MapEditor({
  customMaps,
  onSaveMap,
  onDeleteMap,
  onPlayMap,
  onClose,
}: MapEditorProps) {
  const [map, setMap] = useState<CustomMapData>(() => createEmptyCustomMap('Custom Sector', 'town'));
  const [brush, setBrush] = useState<TileKind>('wall');
  const [isPainting, setIsPainting] = useState(false);
  const [status, setStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const counts = useMemo(() => {
    let spawns = 0;
    let enemies = 0;
    let objs = 0;
    for (const t of map.grid) {
      if (t === 'spawn') spawns++;
      else if (t === 'enemy') enemies++;
      else if (t === 'objective') objs++;
    }
    return { spawns, enemies, objs };
  }, [map.grid]);

  const paintCell = (idx: number) => {
    setMap((prev) => {
      if (prev.grid[idx] === brush) return prev;
      const nextGrid = [...prev.grid];
      nextGrid[idx] = brush;
      return { ...prev, grid: nextGrid };
    });
  };

  const handleSave = () => {
    const clean: CustomMapData = {
      ...map,
      name: map.name.trim() || 'Untitled Sector',
      updatedAt: Date.now(),
    };
    onSaveMap(clean);
    setStatus('Saved locally and synced for multiplayer.');
    window.setTimeout(() => setStatus(''), 2500);
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(map, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${map.name.toLowerCase().replace(/[^a-z0-9]+/g, '_') || 'custom_map'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (validateMapData(parsed)) {
          setMap({ ...parsed, builtIn: false });
          setStatus(`Imported "${parsed.name}".`);
        } else {
          setStatus('Invalid map JSON structure.');
        }
      } catch {
        setStatus('Could not parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-40 bg-[#0b0e0f]/95 flex flex-col p-5 overflow-hidden"
      onMouseUp={() => setIsPainting(false)}
      onMouseLeave={() => setIsPainting(false)}
    >
      {/* Top Bar */}
      <div className="flex items-center justify-between border-b border-[#2e3534] pb-3 mb-4 gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <h2 className="font-display text-2xl font-semibold tracking-wide text-[#e0e6e0] whitespace-nowrap">
            Custom Map Editor
          </h2>
          {status && <span className="text-xs font-mono-tech text-[#a3b18a] truncate">{status}</span>}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImport}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#3a4240] text-[#cfd6d0] hover:bg-[#1e2424] cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" /> Import JSON
          </button>
          <button
            onClick={handleExport}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#3a4240] text-[#cfd6d0] hover:bg-[#1e2424] cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" /> Export JSON
          </button>
          <button
            onClick={handleSave}
            className="flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-[#a3b18a] text-[#111512] hover:bg-[#b5c49b] cursor-pointer whitespace-nowrap"
          >
            <Save className="w-3.5 h-3.5" /> Save Map
          </button>
          <button
            onClick={() => onPlayMap(map)}
            className="px-3.5 py-1.5 text-xs font-semibold bg-[#c99352] text-[#121210] hover:bg-[#d8a364] cursor-pointer whitespace-nowrap"
          >
            Test Solo
          </button>
          <button
            onClick={onClose}
            aria-label="Close Map Editor"
            className="p-1.5 text-[#9ba39e] hover:text-white border border-transparent hover:border-[#3a4240] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[260px_1fr_240px] gap-5 overflow-hidden">
        {/* Left: Metadata & Brushes */}
        <div className="flex flex-col gap-4 overflow-y-auto pr-1">
          <div className="space-y-3">
            <div>
              <label className="block text-xs text-[#8d9690] mb-1">Map Name</label>
              <input
                type="text"
                value={map.name}
                onChange={(e) => setMap({ ...map, name: e.target.value })}
                className="w-full bg-[#151a1b] border border-[#323a39] px-2.5 py-1.5 text-sm text-[#e0e6e0] focus:outline-none focus:border-[#a3b18a]"
              />
            </div>

            <div>
              <label className="block text-xs text-[#8d9690] mb-1">Environment Theme</label>
              <div className="grid grid-cols-3 gap-1">
                {(['trench', 'town', 'bunker'] as MapTheme[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => setMap({ ...map, theme: t })}
                    className={`py-1.5 text-xs capitalize border cursor-pointer ${
                      map.theme === t
                        ? 'bg-[#2a332d] border-[#a3b18a] text-[#e6ece6]'
                        : 'bg-[#151a1b] border-[#2e3534] text-[#949d97] hover:text-white'
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs text-[#8d9690] mb-1">
                <span>Fog Density</span>
                <span className="font-mono-tech">{map.fogDensity.toFixed(3)}</span>
              </div>
              <input
                type="range"
                min={0.015}
                max={0.075}
                step={0.002}
                value={map.fogDensity}
                onChange={(e) => setMap({ ...map, fogDensity: Number(e.target.value) })}
                className="w-full accent-[#a3b18a]"
              />
            </div>
          </div>

          <div>
            <div className="text-xs text-[#8d9690] mb-2">Tile Brush (Click or Drag)</div>
            <div className="grid grid-cols-2 gap-1.5">
              {BRUSHES.map((b) => (
                <button
                  key={b.kind}
                  onClick={() => setBrush(b.kind)}
                  className={`flex items-center gap-2 px-2 py-1.5 text-xs border text-left cursor-pointer ${
                    brush === b.kind
                      ? 'border-[#a3b18a] bg-[#212824] text-white'
                      : 'border-[#2c3332] bg-[#141819] text-[#a5ada8] hover:border-[#4b5652]'
                  }`}
                >
                  <span
                    className="w-3 h-3 shrink-0 border border-black/50"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="truncate">{b.label}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="text-xs font-mono-tech text-[#8a938d] border-t border-[#262d2c] pt-3 space-y-1">
            <div>Spawns: {counts.spawns} · Enemies: {counts.enemies}</div>
            <div>Objectives: {counts.objs} · Grid: {map.size}×{map.size}</div>
          </div>
        </div>

        {/* Center: Interactive 24x24 Grid */}
        <div className="flex items-center justify-center bg-[#101415] border border-[#28302f] p-3 overflow-auto">
          <div
            className="grid gap-px bg-[#1b2021] border border-[#3a4240] select-none"
            style={{
              gridTemplateColumns: `repeat(${map.size}, minmax(0, 1fr))`,
              width: 'min(100%, 560px)',
              aspectRatio: '1 / 1',
            }}
          >
            {map.grid.map((cell, idx) => (
              <div
                key={idx}
                onMouseDown={() => {
                  setIsPainting(true);
                  paintCell(idx);
                }}
                onMouseEnter={() => {
                  if (isPainting) paintCell(idx);
                }}
                style={{ backgroundColor: TILE_COLOR[cell] }}
                className="w-full h-full hover:opacity-80 cursor-crosshair"
              />
            ))}
          </div>
        </div>

        {/* Right: Saved Custom Maps */}
        <div className="flex flex-col gap-3 overflow-y-auto pl-1">
          <div className="flex items-center justify-between">
            <span className="text-xs text-[#8d9690]">Saved Custom Maps</span>
            <button
              onClick={() => setMap(createEmptyCustomMap(`Sector ${customMaps.length + 1}`, 'trench'))}
              className="text-xs text-[#a3b18a] hover:underline cursor-pointer"
            >
              New Blank
            </button>
          </div>

          {customMaps.length === 0 ? (
            <p className="text-xs text-[#6f7872] leading-relaxed">
              No saved custom maps yet. Paint a layout and click Save Map to use it in Solo, Split-Screen, or Online Multiplayer.
            </p>
          ) : (
            <div className="space-y-2">
              {customMaps.map((cm) => (
                <div
                  key={cm.id}
                  className="bg-[#151a1b] border border-[#2e3534] p-2.5 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium text-[#dde3dd] truncate">{cm.name}</span>
                    <button
                      onClick={() => onDeleteMap(cm.id)}
                      aria-label={`Delete ${cm.name}`}
                      className="text-[#7c8580] hover:text-[#c84b31] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-xs text-[#7d8680] capitalize">
                    {cm.theme} · {cm.size}×{cm.size}
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => setMap(cm)}
                      className="flex-1 py-1 text-xs border border-[#3a4240] text-[#cfd6d0] hover:bg-[#222929] cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      onClick={() => onPlayMap(cm)}
                      className="flex-1 py-1 text-xs bg-[#2c362f] text-[#dbe5dc] hover:bg-[#38463c] cursor-pointer"
                    >
                      Play
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
