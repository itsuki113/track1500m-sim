const assert = require('assert');
const E = require('../js/engine.js');

let passed = 0;
function test(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

// 1. Prompt Example Verification: 100m = 18s (speed=40), speedEndurance = 100 -> 400m = 85.0s
test('Prompt example: 100m=18s, SE=100 => 400m=85.0s', () => {
  const res = E.calculatePredictedTimes({
    speed: 40,
    speedEndurance: 100,
    stamina: 80,
    physical: 50,
    raceIQ: 50,
  });
  assert.strictEqual(res.time100, 18.0);
  assert.ok(Math.abs(res.time400 - 85.0) < 1e-9, `Expected 85.0, got ${res.time400}`);
  // 1000m = 85.0 * 2.5 + (180 - 80)/10 = 212.5 + 10.0 = 222.5
  assert.ok(Math.abs(res.time1000 - 222.5) < 1e-9, `Expected 222.5, got ${res.time1000}`);
  assert.ok(Math.abs(res.base1500 - 333.75) < 1e-9);
});

// 2. Branch temp >= base for 400m formula
test('400m formula branch temp >= base', () => {
  // speed=40 => time100=18, base=10.8; speedEndurance=50 => temp=13 >= 10.8 => 400m = 13 * 8 = 104
  const res = E.calculatePredictedTimes({
    speed: 40,
    speedEndurance: 50,
    stamina: 100,
    physical: 100,
    raceIQ: 100,
  });
  assert.ok(Math.abs(res.time400 - 104.0) < 1e-9, `Expected 104.0, got ${res.time400}`);
  // 1000m = 104 * 2.5 + (180 - 100)/10 = 260 + 8 = 268
  assert.ok(Math.abs(res.time1000 - 268.0) < 1e-9);
});

// 3. Max core stats (one at 120, two at 105) and hard floor at 195.0s
test('Core stats cap and hard floor at 195.0s', () => {
  const maxPred = E.calculatePredictedTimes({
    speed: 105,
    speedEndurance: 105,
    stamina: 120,
    physical: 150,
    raceIQ: 150,
  });
  assert.ok(maxPred.base1500 >= 195.0, `Max stats base1500 ${maxPred.base1500} < 195.0`);
  assert.ok(maxPred.base1500 < 210.0, `Max stats base1500 ${maxPred.base1500} should be near world record`);

  // Artificial super-stats should be clamped at 195.0
  const crazyPred = E.calculatePredictedTimes({
    speed: 120,
    speedEndurance: 120,
    stamina: 120,
    physical: 200,
    raceIQ: 200,
  });
  assert.strictEqual(crazyPred.base1500, 195.0);
});

// 4. Initial stats generation (20..40 each, sum 110..150) over 2,000 trials
test('Initial stats always 20..40 each and sum in [110, 150]', () => {
  for (let i = 0; i < 2000; i++) {
    const s = E.generateInitialStats();
    let sum = 0;
    for (const k of E.STAT_KEYS) {
      assert.ok(Number.isInteger(s[k]), 'Must be integer');
      assert.ok(s[k] >= 20 && s[k] <= 40, `Stat ${k}=${s[k]} out of [20, 40]`);
      sum += s[k];
    }
    assert.ok(sum >= 110 && sum <= 150, `Sum ${sum} out of [110, 150]`);
  }
});

// 5. Full calendar & race schedule over all 123 weeks (Y1 Apr W1 -> Y3 Oct W3)
test('Full career calendar (123 weeks) and exact race schedule', () => {
  let y = 1, m = 4, w = 1;
  let totalWeeks = 1;
  let raceCount = 0;
  const raceDates = [];

  while (true) {
    if (E.isRaceWeek(y, m, w)) {
      raceCount++;
      raceDates.push(`${y}Y-${m}M-W${w}`);
    }
    if (y === 3 && m === 10 && w === 3) break;
    const next = E.getNextCalendarDate(y, m, w);
    y = next.year;
    m = next.month;
    w = next.week;
    totalWeeks++;
    assert.ok(totalWeeks <= 200, 'Infinite loop guard');
  }

  assert.strictEqual(totalWeeks, 123, `Expected 123 weeks, got ${totalWeeks}`);
  assert.strictEqual(raceCount, 30, `Expected 30 total races, got ${raceCount}`);
  assert.strictEqual(raceDates[0], '1Y-4M-W2');
  assert.strictEqual(raceDates[1], '1Y-4M-W4');
  assert.strictEqual(raceDates[raceDates.length - 1], '3Y-10M-W3');
  // Verify no races in Oct (Y1/Y2), Nov, Dec, Jan, Feb
  assert.strictEqual(E.isRaceWeek(1, 10, 3), false);
  assert.strictEqual(E.isRaceWeek(2, 10, 3), false);
  assert.strictEqual(E.isRaceWeek(1, 11, 3), false);
  assert.strictEqual(E.isRaceWeek(1, 12, 2), false);
  assert.strictEqual(E.isRaceWeek(1, 1, 3), false);
  assert.strictEqual(E.isRaceWeek(1, 2, 3), false);
  // Verify March W3 IS a race
  assert.strictEqual(E.isRaceWeek(1, 3, 3), true);
  assert.strictEqual(E.isRaceWeek(2, 3, 3), true);
});

// 6. Training gain probability buckets (exact boundary checks, 1/5 scaled)
test('Training gain exact probability boundaries (1/5 scale)', () => {
  // < 100 normal: 0..49.99->0.4, 50..78.99->0.2, 79..93.99->0.6, 94..96.99->0.8, 97..98.99->1.0, 99..99.99->2.0
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.0), 0.4);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.499), 0.4);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.50), 0.2);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.789), 0.2);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.79), 0.6);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.939), 0.6);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.94), 0.8);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.969), 0.8);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.97), 1.0);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.989), 1.0);
  assert.strictEqual(E.rollTrainingGain('dash', 50, () => 0.99), 2.0);

  // >= 100 normal: 0..49.99->0.4, 50..84.99->0.2, 85..94.99->0.6, 95..99.99->1.0
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.499), 0.4);
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.50), 0.2);
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.849), 0.2);
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.85), 0.6);
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.949), 0.6);
  assert.strictEqual(E.rollTrainingGain('dash', 100, () => 0.95), 1.0);

  // watch: 0..49.99->0.2, 50..84.99->0.4, 85..99.99->0.6
  assert.strictEqual(E.rollTrainingGain('watch', 10, () => 0.499), 0.2);
  assert.strictEqual(E.rollTrainingGain('watch', 110, () => 0.50), 0.4);
  assert.strictEqual(E.rollTrainingGain('watch', 110, () => 0.849), 0.4);
  assert.strictEqual(E.rollTrainingGain('watch', 110, () => 0.85), 0.6);
});

// 7. Post-race stat gains across all 4 finish-time tiers
test('Post-race stat gains match all 4 race-time tiers over 2,000 trials each', () => {
  const tiers = [
    { label: '>6:00', time: 400.0, minEach: 1.5, maxEach: 5.0, minTot: 8.0, maxTot: 15.0, expectedTotals: 15 },
    { label: '5:00-6:00', time: 330.0, minEach: 1.0, maxEach: 4.5, minTot: 7.0, maxTot: 12.0, expectedTotals: 11 },
    { label: '4:00-5:00', time: 270.0, minEach: 0.5, maxEach: 4.0, minTot: 6.0, maxTot: 10.0, expectedTotals: 9 },
    { label: '<4:00', time: 220.0, minEach: 0.2, maxEach: 3.0, minTot: 5.0, maxTot: 10.0, expectedTotals: 26 },
  ];
  for (const t of tiers) {
    const seenTotals = new Set();
    for (let i = 0; i < 2000; i++) {
      const { gains, total } = E.rollPostRaceGains(t.time);
      assert.ok(total >= t.minTot && total <= t.maxTot, `${t.label}: total ${total} out of [${t.minTot},${t.maxTot}]`);
      seenTotals.add(total);
      let sum = 0;
      for (const k of E.STAT_KEYS) {
        assert.ok(
          gains[k] >= t.minEach && gains[k] <= t.maxEach,
          `${t.label}: ${k}=${gains[k]} out of [${t.minEach},${t.maxEach}]`
        );
        sum += gains[k];
      }
      assert.strictEqual(E.round1(sum), total);
    }
    assert.strictEqual(seenTotals.size, t.expectedTotals, `${t.label}: expected ${t.expectedTotals} distinct totals`);
  }
});

// 8. Physical=100 and RaceIQ=100 produce 0 delta; final time never below 195.0s
test('Physical=100 & RaceIQ=100 yield 0% variation; contact count in [3,5]', () => {
  const st = E.createInitialState();
  st.stats = { speed: 100, speedEndurance: 100, stamina: 100, physical: 100, raceIQ: 100 };
  for (let i = 0; i < 200; i++) {
    const res = E.simulateRace(st);
    assert.ok(res.contacts.length >= 3 && res.contacts.length <= 5);
    assert.strictEqual(res.contactTotalDelta, 0);
    assert.strictEqual(res.iqDelta, 0);
    assert.ok(res.finalTime >= 195.0);
  }
});

// 9. Injury restriction, race skip while injured, and Miracle Revival (+20 all stats)
test('Injury locks trainings to watch only, skips race, and triggers Miracle Revival', () => {
  const st = E.createInitialState();
  st.stats = { speed: 30, speedEndurance: 30, stamina: 30, physical: 30, raceIQ: 30 };
  st.injuryWeeks = 2; // Y1 Apr W1

  // Should reject physical training while injured
  assert.throws(() => E.performTraining(st, 'dash'), /only watching races/);

  // Watch race succeeds (W1 -> W2), injuryWeeks 2 -> 1
  const t1 = E.performTraining(st, 'watch', () => 0.1);
  assert.strictEqual(st.injuryWeeks, 1);
  assert.strictEqual(st.week, 2); // Y1 Apr W2 is a race week!
  assert.strictEqual(E.isRaceWeek(st.year, st.month, st.week), true);

  // Skip race due to injury with rng returning 0.1 (< 0.30 -> Miracle Revival!)
  const beforeMiracle = { ...st.stats };
  const s1 = E.skipRaceDueToInjury(st, () => 0.1);
  assert.strictEqual(s1.recovered, true);
  assert.strictEqual(s1.miracleTriggered, true);
  assert.strictEqual(st.injuryWeeks, 0);
  for (const k of E.STAT_KEYS) {
    assert.strictEqual(st.stats[k], E.round1(beforeMiracle[k] + 7));
  }
});

// 10. Idaten Awakening (+5 after normal post-race gains)
test('Idaten Awakening applies +5 after normal post-race stat gains', () => {
  const st = E.createInitialState();
  st.stats = { speed: 40, speedEndurance: 40, stamina: 40, physical: 100, raceIQ: 100 };
  // Use deterministic RNG that always returns 0.005 (triggers idaten < 0.01)
  const res = E.simulateRace(st, () => 0.005);
  assert.strictEqual(res.idatenTriggered, true);
  for (const k of E.STAT_KEYS) {
    assert.strictEqual(res.afterAllStats[k], E.round1(res.afterNormalStats[k] + 5));
  }
});

// 11. Full playthrough simulation from Y1 Apr W1 to Y3 Oct W3 game over
test('Complete 123-week career playthrough finishes cleanly at Y3 Oct W3', () => {
  const st = E.createInitialState();
  let steps = 0;
  while (!st.gameOver) {
    steps++;
    assert.ok(steps <= 130, 'Too many steps');
    const raceWk = E.isRaceWeek(st.year, st.month, st.week);
    if (raceWk) {
      if (st.injuryWeeks > 0) {
        E.skipRaceDueToInjury(st);
      } else {
        const res = E.simulateRace(st);
        E.applyRaceResult(st, res);
      }
    } else {
      const choice = st.injuryWeeks > 0 ? 'watch' : E.TRAININGS[steps % 6].id;
      E.performTraining(st, choice);
    }
  }
  assert.strictEqual(st.year, 3);
  assert.strictEqual(st.month, 10);
  assert.strictEqual(st.week, 3);
  assert.strictEqual(steps, 123);
  assert.ok(st.personalBest >= 195.0);
  console.log(
    `   -> Sample full career finished: PB=${E.formatTimeJapanese(st.personalBest)}, Stats=${JSON.stringify(
      st.stats
    )}, Races=${st.raceHistory.length}`
  );
});

// 12. Time formatting edge case (e.g. 239.999 -> 4分00秒00, not 3分59秒100)
test('Time formatting handles centisecond rollover cleanly', () => {
  assert.strictEqual(E.formatTimeJapanese(195.0), '3分15秒00');
  assert.strictEqual(E.formatTimeJapanese(239.999), '4分00秒00');
  assert.strictEqual(E.formatTimeJapanese(245.05), '4分05秒05');
});

// 13. Hidden fractional accumulation carries over cleanly and displays integer gains only
test('Fractional stat gains accumulate behind the scenes and display integer increments only', () => {
  const st = E.createInitialState();
  st.stats = { speed: 30, speedEndurance: 30, stamina: 30, physical: 30, raceIQ: 30 };

  // Training 1: +0.4 -> internal 30.4, visible 30, displayGain 0
  const o1 = E.performTraining(st, 'dash', () => 0.1);
  assert.strictEqual(st.stats.speed, 30.4);
  assert.strictEqual(E.getDisplayStat(st.stats.speed), 30);
  assert.strictEqual(o1.displayGains.speed, 0);

  // Move to non-race week (W3) and train again: +0.4 -> internal 30.8, visible 30, displayGain 0
  st.week = 3;
  const o2 = E.performTraining(st, 'dash', () => 0.1);
  assert.strictEqual(st.stats.speed, 30.8);
  assert.strictEqual(E.getDisplayStat(st.stats.speed), 30);
  assert.strictEqual(o2.displayGains.speed, 0);

  // Move to non-race week (M5 W1) and train again: +0.4 -> internal 31.2, visible 31, displayGain +1!
  st.month = 5;
  st.week = 1;
  const o3 = E.performTraining(st, 'dash', () => 0.1);
  assert.strictEqual(st.stats.speed, 31.2);
  assert.strictEqual(E.getDisplayStat(st.stats.speed), 31);
  assert.strictEqual(o3.displayGains.speed, 1);
});

// 14. Dynamic cap: physical & raceIQ uncapped; first of speed/SE/stamina to exceed 105 caps at 120, others at 105
test('Dynamic caps: physical & raceIQ uncapped; first core stat over 105 gets 120 cap, others 105', () => {
  const st = E.createInitialState();
  st.stats = { speed: 105, speedEndurance: 105, stamina: 105, physical: 140, raceIQ: 160 };
  st.breakthroughStat = null;

  // Push speedEndurance over 105 first (e.g. +2 -> 107) while speed & stamina stay 105
  let step = E.applyGainsToStats(st.stats, st.breakthroughStat, {
    speedEndurance: 2,
    physical: 20,
    raceIQ: 30,
  });
  assert.strictEqual(step.nextBreakthrough, 'speedEndurance');
  assert.strictEqual(step.nextStats.speedEndurance, 107);
  assert.strictEqual(step.nextStats.physical, 160);
  assert.strictEqual(step.nextStats.raceIQ, 190);

  // Now try raising all 5 stats by +20: speedEndurance caps at 120, speed & stamina stay capped at 105, physical & raceIQ keep climbing
  step = E.applyGainsToStats(step.nextStats, step.nextBreakthrough, {
    speed: 20,
    speedEndurance: 20,
    stamina: 20,
    physical: 20,
    raceIQ: 20,
  });
  assert.strictEqual(step.nextBreakthrough, 'speedEndurance');
  assert.strictEqual(step.nextStats.speed, 105);
  assert.strictEqual(step.nextStats.speedEndurance, 120);
  assert.strictEqual(step.nextStats.stamina, 105);
  assert.strictEqual(step.nextStats.physical, 180);
  assert.strictEqual(step.nextStats.raceIQ, 210);
});

// 15. Placement Race IQ bonus (1st +2, 2nd +1, 3rd +0.5, 4th+ 0)
test('Placement Race IQ bonus applies +2 / +1 / +0.5 / 0 accurately', () => {
  assert.strictEqual(E.getPlacementRaceIQBonus(1), 2);
  assert.strictEqual(E.getPlacementRaceIQBonus(2), 1);
  assert.strictEqual(E.getPlacementRaceIQBonus(3), 0.5);
  assert.strictEqual(E.getPlacementRaceIQBonus(4), 0);
  assert.strictEqual(E.getPlacementRaceIQBonus(8), 0);

  // Verify 1st, 2nd, 3rd placements are all genuinely achievable across simulated races
  const st = E.createInitialState();
  st.stats = { speed: 95, speedEndurance: 95, stamina: 100, physical: 115, raceIQ: 115 };
  const seenPlacements = new Set();
  for (let i = 0; i < 300; i++) {
    const res = E.simulateRace(st);
    seenPlacements.add(res.placement);
    assert.strictEqual(res.placementIqBonus, E.getPlacementRaceIQBonus(res.placement));
  }
  assert.ok(seenPlacements.has(1), '1st place should be achievable');
  assert.ok(seenPlacements.has(2), '2nd place should be achievable');
  assert.ok(seenPlacements.has(3), '3rd place should be achievable');

  // Verify well-spread placements across all 1st–8th at stats=100 (no artificial clustering at 4th)
  const st100 = E.createInitialState();
  st100.stats = { speed: 100, speedEndurance: 100, stamina: 100, physical: 100, raceIQ: 100 };
  const counts = Array(9).fill(0);
  for (let i = 0; i < 1000; i++) counts[E.simulateRace(st100).placement]++;
  for (let rank = 1; rank <= 8; rank++) {
    assert.ok(counts[rank] >= 60 && counts[rank] <= 220, `Rank ${rank} count ${counts[rank]}/1000 out of natural spread`);
  }
});

console.log(`\nALL ${passed} TESTS PASSED!`);
