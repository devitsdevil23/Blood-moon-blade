// Pixel-art Armory / Loadout overlay backed by localStorage Demon Souls.

import {
  ELEMENT_INFO,
  UPGRADE_DEFS,
  getUpgradeCost,
  purchaseUpgrade,
  type ArenaId,
  type ElementType,
  type SaveData,
  type UpgradeId,
} from '../game/rules';

const ARENAS: { id: ArenaId; name: string; color: string }[] = [
  { id: 'torii', name: 'Moonlit Torii', color: '#e62e49' },
  { id: 'castle', name: 'Burning Castle', color: '#ff7a2f' },
  { id: 'shrine', name: 'Floating Shrine', color: '#5ef2a8' },
];

const ELEMENTS: ElementType[] = ['fire', 'lightning', 'wind', 'steel'];

export function ArmoryModal({
  save,
  onSaveChange,
  onClose,
}: {
  save: SaveData;
  onSaveChange: (next: SaveData) => void;
  onClose: () => void;
}) {
  const buy = (id: UpgradeId) => {
    const res = purchaseUpgrade(save, id);
    if (res.ok) onSaveChange(res.save);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-3 bg-black/75"
      role="dialog"
      aria-label="Shinobi Armory"
    >
      <div className="px-panel pixel-grid-bg w-full max-w-2xl max-h-[92dvh] overflow-y-auto p-4 text-[#f6efe9]">
        <div className="flex items-center justify-between border-b-2 border-[#4b3148] pb-2 mb-3">
          <div>
            <h2 className="text-lg font-black tracking-wider text-[#f7c948]">ARMORY</h2>
            <p className="text-[11px] text-[#b69eb2] tabular">
              BEST WAVE {save.bestWave} · BEST SCORE {save.bestScore}
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-black text-[#ff8f6b] tabular">
              {save.souls} SOULS
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-btn bg-[#352036] text-[#f6efe9] px-3 py-1 text-xs"
            >
              Done
            </button>
          </div>
        </div>

        {/* Upgrades */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mb-3">
          {UPGRADE_DEFS.map((u) => {
            const lvl = save.upgrades[u.id];
            const maxed = lvl >= u.maxLevel;
            const cost = getUpgradeCost(u.id, lvl);
            const canBuy = !maxed && save.souls >= cost;
            return (
              <div
                key={u.id}
                className="flex items-center justify-between gap-2 bg-[#1c1129] border-2 border-[#3b2540] px-3 py-2"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-black tracking-wide truncate">{u.name}</span>
                    <span className="text-[10px] text-[#f7c948] tabular">LV {lvl}/{u.maxLevel}</span>
                  </div>
                  <div className="text-[11px] text-[#b69eb2]">{u.desc}</div>
                  <div className="flex gap-1 mt-1">
                    {Array.from({ length: u.maxLevel }).map((_, i) => (
                      <span
                        key={i}
                        className="h-1.5 w-3"
                        style={{ background: i < lvl ? '#e62e49' : '#322038' }}
                      />
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={!canBuy}
                  onClick={() => buy(u.id)}
                  className={`px-btn px-2.5 py-1.5 text-[11px] tabular shrink-0 ${
                    maxed
                      ? 'bg-[#2a1d31] text-[#8d7690] cursor-default'
                      : canBuy
                        ? 'bg-[#e62e49] text-white'
                        : 'bg-[#2a1d31] text-[#7c657e] cursor-not-allowed'
                  }`}
                >
                  {maxed ? 'MAX' : `${cost}`}
                </button>
              </div>
            );
          })}
        </div>

        {/* Weapon Element + Arena Selector */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t-2 border-[#3b2540]">
          <div>
            <div className="text-[11px] font-bold text-[#b69eb2] mb-1.5">BLADE ELEMENT</div>
            <div className="grid grid-cols-2 gap-1.5">
              {ELEMENTS.map((el) => {
                const info = ELEMENT_INFO[el];
                const active = save.selectedElement === el;
                return (
                  <button
                    key={el}
                    type="button"
                    onClick={() => onSaveChange({ ...save, selectedElement: el })}
                    className={`px-btn px-2 py-1.5 text-[10px] flex flex-col items-start ${
                      active ? 'bg-[#361c36] border-[#f7c948]' : 'bg-[#1a1026] text-[#c7b3c4]'
                    }`}
                  >
                    <span style={{ color: info.color }}>{info.label}</span>
                    <span className="text-[9px] font-normal text-[#b69eb2] normal-case tracking-normal">
                      {info.bonusDesc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-bold text-[#b69eb2] mb-1.5">ARENA</div>
            <div className="flex flex-col gap-1.5">
              {ARENAS.map((a) => {
                const active = save.selectedArena === a.id;
                return (
                  <button
                    key={a.id}
                    type="button"
                    onClick={() => onSaveChange({ ...save, selectedArena: a.id })}
                    className={`px-btn px-2.5 py-1.5 text-[10px] flex items-center justify-between ${
                      active ? 'bg-[#361c36] border-[#f7c948] text-white' : 'bg-[#1a1026] text-[#c7b3c4]'
                    }`}
                  >
                    <span>{a.name}</span>
                    <span className="w-2.5 h-2.5" style={{ background: a.color }} />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
