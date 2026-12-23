import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWavePlan,
  clampToArena,
  computeDamage,
  computeEightWayDashDir,
  createDefaultSave,
  decayStylePoints,
  deserializeSave,
  getPlayerStats,
  getUpgradeCost,
  nextComboStep,
  purchaseUpgrade,
  shogunPhase,
  softLockSelect,
  stylePointsForEvent,
  styleRankFromPoints,
  GROUND_COMBO,
  AERIAL_COMBO,
} from './rules';

test('style rank progresses D -> C -> B -> A -> S -> SSS and decays cleanly', () => {
  assert.equal(styleRankFromPoints(0), 'D');
  assert.equal(styleRankFromPoints(115), 'C');
  assert.equal(styleRankFromPoints(260), 'B');
  assert.equal(styleRankFromPoints(450), 'A');
  assert.equal(styleRankFromPoints(700), 'S');
  assert.equal(styleRankFromPoints(950), 'SSS');
  assert.ok(stylePointsForEvent('parry') > stylePointsForEvent('hit'));
  assert.ok(decayStylePoints(500, 1) < 500);
  assert.equal(decayStylePoints(5, 10), 0);
});

test('combo steps wrap cleanly for 6-hit ground and 4-hit aerial combos', () => {
  assert.equal(GROUND_COMBO.length, 6);
  assert.equal(AERIAL_COMBO.length, 4);
  assert.equal(nextComboStep(0, 0, false), 0);
  assert.equal(nextComboStep(4, 5, false), 5);
  assert.equal(nextComboStep(5, 6, false), 0);
  assert.equal(nextComboStep(2, 3, true), 3);
  assert.equal(nextComboStep(3, 4, true), 0);
  assert.equal(AERIAL_COMBO[3].isHelmBreaker, true);
});

test('damage scales with style rank, element seal, armor break, and steel parry bonus', () => {
  const base = computeDamage({
    baseDamage: 24,
    attackMult: 1.0,
    elementMult: 1.0,
    element: 'fire',
    styleRank: 'D',
  });
  const sssJutsu = computeDamage({
    baseDamage: 24,
    attackMult: 2.35,
    elementMult: 1.56,
    element: 'fire',
    styleRank: 'SSS',
    isJutsu: true,
    armorBroken: true,
  });
  assert.equal(base.damage, 24);
  assert.equal(base.isCrit, false);
  assert.ok(sssJutsu.damage > base.damage * 6);
  assert.equal(sssJutsu.isCrit, true);

  const steelCounter = computeDamage({
    baseDamage: 24,
    attackMult: 3.1,
    elementMult: 1.0,
    element: 'steel',
    styleRank: 'A',
    isCounter: true,
  });
  const fireCounter = computeDamage({
    baseDamage: 24,
    attackMult: 3.1,
    elementMult: 1.0,
    element: 'fire',
    styleRank: 'A',
    isCounter: true,
  });
  assert.ok(steelCounter.damage > fireCounter.damage);
});

test('wave plans escalate archetypes, trigger boss every 5 waves, and rotate arenas', () => {
  const w1 = buildWavePlan(1);
  assert.equal(w1.isBossWave, false);
  assert.equal(w1.arena, 'torii');
  assert.ok(w1.enemies.includes('ninja'));

  const w3 = buildWavePlan(3);
  assert.ok(w3.enemies.includes('oni'));
  assert.ok(w3.enemies.includes('tengu'));

  const w5 = buildWavePlan(5);
  assert.equal(w5.isBossWave, true);
  assert.equal(w5.enemies[0], 'shogun');
  assert.equal(w5.arena, 'torii');

  const w6 = buildWavePlan(6);
  assert.equal(w6.arena, 'castle');

  const w11 = buildWavePlan(11);
  assert.equal(w11.arena, 'shrine');

  assert.equal(shogunPhase(0.9), 1);
  assert.equal(shogunPhase(0.55), 2);
  assert.equal(shogunPhase(0.2), 3);
});

test('armory upgrades validate cost, max level, and save serialization', () => {
  const save = createDefaultSave();
  save.souls = 100;
  const cost0 = getUpgradeCost('blade', 0);
  const res = purchaseUpgrade(save, 'blade');
  assert.equal(res.ok, true);
  assert.equal(res.save.souls, 100 - cost0);
  assert.equal(res.save.upgrades.blade, 1);

  const tooExpensive = purchaseUpgrade(res.save, 'blade');
  assert.equal(tooExpensive.ok, false);

  const stats = getPlayerStats(res.save);
  assert.ok(stats.baseDamage > getPlayerStats(save).baseDamage);

  const roundTrip = deserializeSave(JSON.stringify(res.save));
  assert.deepEqual(roundTrip, res.save);

  const corrupted = deserializeSave('{not valid json');
  assert.deepEqual(corrupted, createDefaultSave());
});

test('soft-lock prioritizes preferred target, facing alignment, and bosses', () => {
  const enemies = [
    { id: 1, x: 0, z: 5, alive: true, kind: 'ninja' as const },
    { id: 2, x: 5, z: 0, alive: true, kind: 'oni' as const },
    { id: 3, x: 0, z: 4.5, alive: true, kind: 'shogun' as const },
  ];
  const pick = softLockSelect(enemies, 0, 0, 0, 12, null);
  assert.equal(pick?.id, 3);

  const lockedPick = softLockSelect(enemies, 0, 0, 0, 12, 2);
  assert.equal(lockedPick?.id, 2);
});

test('8-way dash snaps directions and arena clamp bounds position', () => {
  const forward = computeEightWayDashDir(0, -1, 0, 0);
  assert.ok(Math.abs(forward.dx) < 1e-5);
  assert.ok(Math.abs(forward.dz + 1) < 1e-5);

  const diag = computeEightWayDashDir(1, -1, 0, 0);
  assert.ok(Math.abs(Math.hypot(diag.dx, diag.dz) - 1) < 1e-5);

  const clamped = clampToArena(30, 40, 20);
  assert.ok(Math.abs(Math.hypot(clamped.x, clamped.z) - 20) < 1e-5);
});
