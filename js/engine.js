/**
 * 1500m Track Athlete Simulation - Core Game Engine
 * Compatible with both browser (window.TrackEngine) and Node.js (module.exports).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.TrackEngine = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const STAT_KEYS = ['speed', 'speedEndurance', 'stamina', 'physical', 'raceIQ'];
  const CORE_STAT_KEYS = ['speed', 'speedEndurance', 'stamina'];
  const CORE_BASE_CAP = 105;
  const CORE_BREAKTHROUGH_CAP = 120;

  const STAT_META = {
    speed: {
      key: 'speed',
      name: 'スピード',
      short: 'SPD',
      desc: '100mの最大速度に影響',
    },
    speedEndurance: {
      key: 'speedEndurance',
      name: 'スピード持久力',
      short: 'SPE',
      desc: '400mの維持能力に影響',
    },
    stamina: {
      key: 'stamina',
      name: 'スタミナ',
      short: 'STA',
      desc: '1000mへの持続力に影響',
    },
    physical: {
      key: 'physical',
      name: 'フィジカル',
      short: 'PHY',
      desc: '接触時(3〜5回)の加減速判定',
    },
    raceIQ: {
      key: 'raceIQ',
      name: 'レースIQ',
      short: 'IQ',
      desc: '試合での実力発揮・展開力',
    },
  };

  const MIN_1500M_TIME = 195.0; // 3分15秒00

  const TRAININGS = [
    {
      id: 'weight',
      name: 'ウェイト',
      subtitle: '筋力・パワー強化',
      targets: ['speed', 'physical'],
      icon: '🏋️',
      accent: 'tartan',
    },
    {
      id: 'repetition',
      name: 'レペテーション',
      subtitle: '高強度スピード持久走',
      targets: ['speedEndurance', 'physical'],
      icon: '🔥',
      accent: 'amber',
    },
    {
      id: 'interval',
      name: 'インターバル',
      subtitle: '心肺・乳酸耐性トレ',
      targets: ['stamina', 'speedEndurance'],
      icon: '⏱️',
      accent: 'emerald',
    },
    {
      id: 'jog',
      name: 'ジョグ',
      subtitle: '有酸素ベース＆ペース感覚',
      targets: ['stamina', 'raceIQ'],
      icon: '🏃',
      accent: 'teal',
    },
    {
      id: 'dash',
      name: 'ダッシュ',
      subtitle: 'トップスピード＆キレ養成',
      targets: ['speed', 'speedEndurance'],
      icon: '⚡',
      accent: 'orange',
    },
    {
      id: 'watch',
      name: 'レース観戦',
      subtitle: '戦術研究・全能力を微強化',
      targets: ['speed', 'speedEndurance', 'stamina', 'physical', 'raceIQ'],
      icon: '👀',
      accent: 'sky',
      allowedWhenInjured: true,
    },
  ];

  // Academic calendar order within a single year: Apr (4) .. Dec (12), Jan (1) .. Mar (3)
  const MONTHS_IN_ACADEMIC_YEAR = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  const TOTAL_CAREER_WEEKS = 123; // Y1 (48) + Y2 (48) + Y3 Apr..Sep (24) + Y3 Oct W1..W3 (3)

  function randInt(min, max, rng) {
    const r = rng ? rng() : Math.random();
    return Math.floor(r * (max - min + 1)) + min;
  }

  function round1(value) {
    return Math.round(value * 10) / 10;
  }

  function getDisplayStat(value) {
    return Math.floor(round1(value));
  }

  function formatStat(value) {
    return String(getDisplayStat(value));
  }

  function getStatCap(key, breakthroughStat) {
    if (!CORE_STAT_KEYS.includes(key)) {
      return Infinity; // physical & raceIQ are uncapped
    }
    if (breakthroughStat === null || breakthroughStat === key) {
      return CORE_BREAKTHROUGH_CAP;
    }
    return CORE_BASE_CAP;
  }

  /**
   * Apply gains while enforcing dynamic caps:
   * - physical & raceIQ: uncapped
   * - speed / speedEndurance / stamina: the first stat whose integer value exceeds 105
   *   gets cap 120; the other two remain capped at 105.
   */
  function applyGainsToStats(currentStats, currentBreakthrough, gainMap) {
    const candidates = {};
    for (const k of STAT_KEYS) {
      candidates[k] = round1(currentStats[k] + (gainMap[k] || 0));
    }

    let nextBreakthrough = currentBreakthrough;
    if (nextBreakthrough === null) {
      let winner = null;
      let bestVal = -Infinity;
      for (const k of CORE_STAT_KEYS) {
        if (getDisplayStat(candidates[k]) > CORE_BASE_CAP && candidates[k] > bestVal) {
          bestVal = candidates[k];
          winner = k;
        }
      }
      if (winner !== null) {
        nextBreakthrough = winner;
      }
    }

    const nextStats = {};
    const actualGains = {};
    const displayGains = {};
    for (const k of STAT_KEYS) {
      const cap = getStatCap(k, nextBreakthrough);
      const val = Math.max(0, Math.min(cap, candidates[k]));
      nextStats[k] = val;
      actualGains[k] = round1(val - currentStats[k]);
      displayGains[k] = Math.max(0, getDisplayStat(val) - getDisplayStat(currentStats[k]));
    }

    return { nextStats, nextBreakthrough, actualGains, displayGains };
  }

  /**
   * Generate initial 5 stats: each integer in [20, 40], sum strictly in [110, 150].
   */
  function generateInitialStats(rng) {
    const rFn = rng || Math.random;
    for (let attempt = 0; attempt < 5000; attempt++) {
      const stats = {};
      let sum = 0;
      for (const key of STAT_KEYS) {
        const val = randInt(20, 40, rFn);
        stats[key] = val;
        sum += val;
      }
      if (sum >= 110 && sum <= 150) {
        return stats;
      }
    }
    // Deterministic fallback (should never be reached)
    return {
      speed: 26,
      speedEndurance: 26,
      stamina: 26,
      physical: 26,
      raceIQ: 26,
    };
  }

  /**
   * Calculate 100m, 400m, 1000m, and base 1500m times from current visible (integer) stats.
   */
  function calculatePredictedTimes(stats) {
    const speed = getDisplayStat(stats.speed);
    const speedEndurance = getDisplayStat(stats.speedEndurance);
    const stamina = getDisplayStat(stats.stamina);

    const time100 = (220 - speed) / 10;

    const temp = time100 - speedEndurance / 10;
    const base = time100 * 0.6;
    let time400;
    if (temp >= base) {
      time400 = temp * 2 * 4;
    } else {
      time400 = base * 2 * 4 - (base - temp) / 2;
    }

    const staminaMod = (180 - stamina) / 10;
    const time1000 = time400 * 2.5 + staminaMod;

    const rawBase1500 = time1000 * 1.5;
    const base1500 = Math.max(MIN_1500M_TIME, rawBase1500);

    return {
      time100,
      time400,
      time1000,
      rawBase1500,
      base1500,
      isBaseCapped: rawBase1500 < MIN_1500M_TIME,
    };
  }

  /**
   * Format seconds as "○分○○秒○○"
   */
  function formatTimeJapanese(seconds) {
    if (seconds == null || !isFinite(seconds)) return '--分--秒--';
    const clamped = Math.max(0, seconds);
    const totalCentis = Math.round(clamped * 100);
    const mins = Math.floor(totalCentis / 6000);
    const secs = Math.floor((totalCentis % 6000) / 100);
    const centis = totalCentis % 100;
    return `${mins}分${String(secs).padStart(2, '0')}秒${String(centis).padStart(2, '0')}`;
  }

  /**
   * Format shorter track distances (100m / 400m).
   */
  function formatShortTime(seconds) {
    if (seconds == null || !isFinite(seconds)) return '--秒--';
    if (seconds >= 60) return formatTimeJapanese(seconds);
    const totalCentis = Math.round(Math.max(0, seconds) * 100);
    const secs = Math.floor(totalCentis / 100);
    const centis = totalCentis % 100;
    return `${secs}秒${String(centis).padStart(2, '0')}`;
  }

  /**
   * Format time delta (e.g. "-3.00秒" or "+2.00秒")
   */
  function formatDeltaSeconds(delta) {
    if (delta === 0) return '±0秒';
    const sign = delta > 0 ? '+' : '-';
    const abs = Math.abs(delta);
    const str = Number.isInteger(abs) ? String(abs) : abs.toFixed(2);
    return `${sign}${str}秒`;
  }

  /**
   * Schedule rules:
   * - Monthly 1x (3, 7, 8, 9): Week 3
   * - Monthly 2x (4, 5, 6): Week 2 and Week 4
   * - Final race: Year 3, Month 10, Week 3
   */
  function isRaceWeek(year, month, week) {
    if (year === 3 && month === 10 && week === 3) return true;
    if ([3, 7, 8, 9].includes(month) && week === 3) return true;
    if ([4, 5, 6].includes(month) && (week === 2 || week === 4)) return true;
    return false;
  }

  function isFinalRaceWeek(year, month, week) {
    return year === 3 && month === 10 && week === 3;
  }

  function getRaceTitle(year, month, week) {
    if (isFinalRaceWeek(year, month, week)) {
      return '最終決戦・全日本1500m選手権';
    }
    const map = {
      4: week === 2 ? '春季記録会 1500m' : '地区春季大会 1500m',
      5: week === 2 ? '県総体予選 1500m' : '県総体決勝 1500m',
      6: week === 2 ? 'ブロック大会 1500m' : '初夏ナイター記録会 1500m',
      7: '夏季選手権大会 1500m',
      8: '真夏の挑戦・サマーカップ 1500m',
      9: '秋季陸上競技大会 1500m',
      3: 'シーズン開幕前トライアル 1500m',
    };
    const base = map[month] || '公式記録会 1500m';
    return `${year}年目 ${month}月 ${base}`;
  }

  /**
   * Compute 1-based career week number from (year, month, week).
   */
  function getCareerWeekIndex(year, month, week) {
    const monthPos = MONTHS_IN_ACADEMIC_YEAR.indexOf(month);
    return (year - 1) * 48 + monthPos * 4 + week;
  }

  /**
   * Advance (year, month, week) by 1 week following academic year (Apr->Mar).
   */
  function getNextCalendarDate(year, month, week) {
    if (week < 4) {
      return { year, month, week: week + 1 };
    }
    // week === 4 -> advance month
    if (month === 3) {
      return { year: year + 1, month: 4, week: 1 };
    }
    if (month === 12) {
      return { year, month: 1, week: 1 };
    }
    return { year, month: month + 1, week: 1 };
  }

  /**
   * How many weeks until the next race week (0 if current week is a race week).
   */
  function getWeeksUntilNextRace(year, month, week) {
    let y = year;
    let m = month;
    let w = week;
    for (let dist = 0; dist <= TOTAL_CAREER_WEEKS; dist++) {
      if (isRaceWeek(y, m, w)) return dist;
      if (y === 3 && m === 10 && w >= 3) return null;
      const next = getNextCalendarDate(y, m, w);
      y = next.year;
      m = next.month;
      w = next.week;
    }
    return null;
  }

  /**
   * Roll stat gain for a single stat during training (all gains scaled to 1/5, same probabilities).
   * - watch: 50% +0.2, 35% +0.4, 15% +0.6
   * - normal (<100): 50% +0.4, 29% +0.2, 15% +0.6, 3% +0.8, 2% +1.0, 1% +2.0
   * - normal (>=100): 50% +0.4, 35% +0.2, 10% +0.6, 5% +1.0
   */
  function rollTrainingGain(trainingId, currentStatValue, rng) {
    const r = (rng ? rng() : Math.random()) * 100;
    let baseGain;
    if (trainingId === 'watch') {
      if (r < 50) baseGain = 1;
      else if (r < 85) baseGain = 2;
      else baseGain = 3;
    } else if (currentStatValue < 100) {
      if (r < 50) baseGain = 2;
      else if (r < 79) baseGain = 1;
      else if (r < 94) baseGain = 3;
      else if (r < 97) baseGain = 4;
      else if (r < 99) baseGain = 5;
      else baseGain = 10;
    } else {
      if (r < 50) baseGain = 2;
      else if (r < 85) baseGain = 1;
      else if (r < 95) baseGain = 3;
      else baseGain = 5;
    }
    return round1(baseGain / 5);
  }

  /**
   * Determine post-race stat gain tier by 1500m race result (finalTime in seconds):
   * - Slower than 6:00 (> 360s):       each 1.5..5.0 (step 0.5), total 8.0..15.0
   * - 5:00 to 6:00 (300s..360s):       each 1.0..4.5 (step 0.5), total 7.0..12.0
   * - 4:00 to 5:00 (240s..300s):       each 0.5..4.0 (step 0.5), total 6.0..10.0
   * - Faster than 4:00 (< 240s):       each 0.2..3.0 (step 0.2), total 5.0..10.0
   */
  function getPostRaceGainTier(finalTime) {
    if (finalTime > 360.0) {
      return { step: 0.5, minUnits: 3, maxUnits: 10, totalMinUnits: 16, totalMaxUnits: 30 };
    }
    if (finalTime >= 300.0) {
      return { step: 0.5, minUnits: 2, maxUnits: 9, totalMinUnits: 14, totalMaxUnits: 24 };
    }
    if (finalTime >= 240.0) {
      return { step: 0.5, minUnits: 1, maxUnits: 8, totalMinUnits: 12, totalMaxUnits: 20 };
    }
    return { step: 0.2, minUnits: 1, maxUnits: 15, totalMinUnits: 25, totalMaxUnits: 50 };
  }

  /**
   * Post-race stat gains based on race finish time.
   */
  function rollPostRaceGains(finalTime, rng) {
    const rFn = rng || Math.random;
    const tier = getPostRaceGainTier(finalTime);
    const targetUnits = randInt(tier.totalMinUnits, tier.totalMaxUnits, rFn);
    const units = {};
    for (const k of STAT_KEYS) {
      units[k] = tier.minUnits;
    }
    let remaining = targetUnits - tier.minUnits * STAT_KEYS.length;
    while (remaining > 0) {
      const eligible = STAT_KEYS.filter((k) => units[k] < tier.maxUnits);
      const pick = eligible[Math.floor(rFn() * eligible.length)];
      units[pick] += 1;
      remaining -= 1;
    }
    const gains = {};
    for (const k of STAT_KEYS) {
      gains[k] = round1(units[k] * tier.step);
    }
    return { gains, total: round1(targetUnits * tier.step) };
  }

  function getPlacementRaceIQBonus(placement) {
    if (placement === 1) return 2;
    if (placement === 2) return 1;
    if (placement === 3) return 0.5;
    return 0;
  }

  /**
   * Simulate a 1500m race without mutating state yet.
   * Returns complete breakdown for track animation & post-race modal.
   */
  function simulateRace(state, rng) {
    const rFn = rng || Math.random;
    const stats = state.stats;
    const predicted = calculatePredictedTimes(stats);

    // 1. Contact events: 3 to 5 times
    const contactCount = randInt(3, 5, rFn);
    const contacts = [];
    let contactTotalDelta = 0;

    // Generate well-spaced trigger distances across the 1500m race (between 220m and 1360m)
    const spanStart = 220;
    const spanEnd = 1360;
    const segment = (spanEnd - spanStart) / contactCount;

    for (let i = 0; i < contactCount; i++) {
      const minD = Math.round(spanStart + i * segment + 20);
      const maxD = Math.round(spanStart + (i + 1) * segment - 20);
      const distance = randInt(minD, Math.max(minD, maxD), rFn);

      let delta = 0;
      let type = 'neutral';
      const phys = getDisplayStat(stats.physical);

      if (phys < 100) {
        const prob = (100 - phys) / 100;
        if (rFn() < prob) {
          delta = randInt(1, 5, rFn); // Deceleration (+1 to +5s)
          type = 'slow';
        }
      } else if (phys > 100) {
        const prob = (phys - 100) / 100;
        if (rFn() < prob) {
          delta = -randInt(1, 5, rFn); // Acceleration (-1 to -5s)
          type = 'boost';
        }
      }

      contactTotalDelta += delta;
      contacts.push({
        index: i + 1,
        distance,
        delta,
        type,
      });
    }

    // 2. Race IQ check (once per race)
    let iqDelta = 0;
    let iqType = 'neutral';
    const iq = getDisplayStat(stats.raceIQ);
    if (iq < 100) {
      const prob = (100 - iq) / 100;
      if (rFn() < prob) {
        iqDelta = randInt(1, 15, rFn); // Bad result (+1 to +15s)
        iqType = 'bad';
      }
    } else if (iq > 100) {
      const prob = (iq - 100) / 100;
      if (rFn() < prob) {
        iqDelta = -randInt(1, 15, rFn); // Good result (-1 to -15s)
        iqType = 'good';
      }
    }

    // 3. Final time with 195.0s lower cap
    const rawFinalTime = predicted.base1500 + contactTotalDelta + iqDelta;
    const finalTime = Math.max(MIN_1500M_TIME, rawFinalTime);

    const prevBest = state.personalBest;
    const isPersonalBest = prevBest === null || finalTime < prevBest;
    const pbImprovement = prevBest !== null && finalTime < prevBest ? prevBest - finalTime : 0;

    // 4. Generate dynamic rival field (varies by heat strength + player's race performance)
    //    so placements spread naturally across 1st–8th while rewarding good runs.
    const rivalNames = ['黒田', '佐藤', '高橋', '伊藤', '渡辺', '中村', '小林'];
    const rivalColors = ['#ef4444', '#3b82f6', '#a855f7', '#ec4899', '#14b8a6', '#f97316', '#64748b'];
    const perfDelta = finalTime - predicted.base1500;
    const clampedPerfShift = Math.max(-10, Math.min(10, perfDelta * 0.35));
    const heatShift = (rFn() - 0.5) * 14.0; // -7.0s (tough heat) to +7.0s (favorable heat)
    const heatCenter = finalTime - clampedPerfShift + heatShift;

    const rivals = rivalNames.map((name, idx) => {
      const spread = (rFn() - 0.5) * 14.0; // -7.0s to +7.0s individual variation
      const rTime = Math.max(MIN_1500M_TIME, heatCenter + spread);
      return {
        id: idx + 1,
        name,
        color: rivalColors[idx],
        finishTime: rTime,
        laneOffset: (idx % 3) * 0.25 + 0.12,
        kickBias: (rFn() - 0.5) * 0.06,
      };
    });

    const allTimes = [
      { isPlayer: true, time: finalTime },
      ...rivals.map((rv) => ({ isPlayer: false, time: rv.finishTime })),
    ].sort((a, b) => a.time - b.time || (a.isPlayer ? -1 : b.isPlayer ? 1 : 0));
    const placement = allTimes.findIndex((x) => x.isPlayer) + 1;

    // 5. Post-race stat gains (tiered by finalTime) + placement Race IQ bonus
    const { gains: raceGains, total: raceGainTotal } = rollPostRaceGains(finalTime, rFn);
    const placementIqBonus = getPlacementRaceIQBonus(placement);
    const combinedRaceGains = {
      ...raceGains,
      raceIQ: round1(raceGains.raceIQ + placementIqBonus),
    };

    // 6. Idaten Awakening (1% chance, applied AFTER normal post-race gains: +5 all stats)
    const idatenTriggered = rFn() < 0.01;

    // Calculate before / after stats using dynamic cap rules
    const beforeStats = { ...stats };
    const normalStep = applyGainsToStats(beforeStats, state.breakthroughStat || null, combinedRaceGains);
    const afterNormalStats = normalStep.nextStats;
    const actualRaceGains = normalStep.actualGains;
    const displayRaceGains = normalStep.displayGains;
    const displayRaceGainTotal = STAT_KEYS.reduce((s, k) => s + displayRaceGains[k], 0);

    let afterAllStats = { ...afterNormalStats };
    let nextBreakthroughStat = normalStep.nextBreakthrough;
    const actualIdatenGains = {};
    const displayIdatenGains = {};
    if (idatenTriggered) {
      const idatenMap = {};
      for (const key of STAT_KEYS) idatenMap[key] = 5;
      const idatenStep = applyGainsToStats(afterNormalStats, nextBreakthroughStat, idatenMap);
      afterAllStats = idatenStep.nextStats;
      nextBreakthroughStat = idatenStep.nextBreakthrough;
      for (const key of STAT_KEYS) {
        actualIdatenGains[key] = idatenStep.actualGains[key];
        displayIdatenGains[key] = idatenStep.displayGains[key];
      }
    }

    return {
      title: getRaceTitle(state.year, state.month, state.week),
      year: state.year,
      month: state.month,
      week: state.week,
      isFinalRace: isFinalRaceWeek(state.year, state.month, state.week),
      predicted,
      contacts,
      contactTotalDelta,
      iqDelta,
      iqType,
      rawFinalTime,
      finalTime,
      wasTimeCapped: rawFinalTime < MIN_1500M_TIME,
      prevBest,
      isPersonalBest,
      pbImprovement,
      placement,
      placementIqBonus,
      totalRunners: rivals.length + 1,
      rivals,
      rolledRaceGains: combinedRaceGains,
      rolledRaceGainTotal: round1(raceGainTotal + placementIqBonus),
      actualRaceGains,
      displayRaceGains,
      displayRaceGainTotal,
      idatenTriggered,
      actualIdatenGains,
      displayIdatenGains,
      beforeStats,
      afterNormalStats,
      afterAllStats,
      nextBreakthroughStat,
    };
  }

  /**
   * Create fresh game state.
   */
  function createInitialState(rng) {
    const stats = generateInitialStats(rng);
    const sum = STAT_KEYS.reduce((acc, k) => acc + stats[k], 0);
    return {
      year: 1,
      month: 4,
      week: 1,
      stats,
      breakthroughStat: null,
      injuryWeeks: 0,
      personalBest: null,
      personalBestDate: null,
      raceHistory: [],
      totalTrainings: 0,
      injuryCount: 0,
      miracleCount: 0,
      idatenCount: 0,
      gameOver: false,
      logs: [
        {
          id: 1,
          dateLabel: '1年4月 第1週',
          category: 'system',
          title: '1500m陸上選手としての育成がスタート！',
          detail: `初期ステータス合計 ${sum}（3年目の10月第3週まで最高記録を目指そう！）`,
        },
      ],
      nextLogId: 2,
    };
  }

  function addLog(state, category, title, detail) {
    state.logs.unshift({
      id: state.nextLogId++,
      dateLabel: `${state.year}年${state.month}月 第${state.week}週`,
      category,
      title,
      detail,
    });
    if (state.logs.length > 200) {
      state.logs.length = 200;
    }
  }

  function advanceWeekInternal(state) {
    const next = getNextCalendarDate(state.year, state.month, state.week);
    state.year = next.year;
    state.month = next.month;
    state.week = next.week;
  }

  /**
   * Perform a weekly training action.
   * Handles:
   * - Validation (not race week, not gameOver, injury restriction to 'watch' only)
   * - Stat growth rolls
   * - Injury roll (0.1% when healthy -> 1..4 weeks)
   * - Injury recovery & Miracle Revival (30% -> +20 all stats)
   * - Week advancement
   */
  function performTraining(state, trainingId, rng) {
    const rFn = rng || Math.random;
    if (state.gameOver) {
      throw new Error('Game is already over.');
    }
    if (isRaceWeek(state.year, state.month, state.week)) {
      throw new Error('Cannot train during a race week.');
    }
    const training = TRAININGS.find((t) => t.id === trainingId);
    if (!training) {
      throw new Error(`Unknown training: ${trainingId}`);
    }
    if (state.injuryWeeks > 0 && trainingId !== 'watch') {
      throw new Error('While injured, only watching races is allowed.');
    }

    const wasInjured = state.injuryWeeks > 0;
    const rolledGains = {};

    for (const key of training.targets) {
      rolledGains[key] = rollTrainingGain(trainingId, getDisplayStat(state.stats[key]), rFn);
    }

    const step = applyGainsToStats(state.stats, state.breakthroughStat || null, rolledGains);
    state.stats = step.nextStats;
    state.breakthroughStat = step.nextBreakthrough;
    const actualGains = {};
    const displayGains = {};
    for (const key of training.targets) {
      actualGains[key] = step.actualGains[key];
      displayGains[key] = step.displayGains[key];
    }

    state.totalTrainings += 1;

    const gainParts = training.targets
      .filter((k) => displayGains[k] > 0)
      .map((k) => `${STAT_META[k].name} +${displayGains[k]}`);
    const logDetail =
      gainParts.length > 0 ? gainParts.join(' / ') : '着実にトレーニングを積んだ';

    addLog(state, 'training', `${training.icon} ${training.name}を実施`, logDetail);

    let injuryTriggered = false;
    let newInjuryDuration = 0;
    let recovered = false;
    let miracleTriggered = false;
    const miracleGains = {};
    const displayMiracleGains = {};

    if (!wasInjured) {
      // 0.1% chance of injury when selecting training
      if (rFn() < 0.001) {
        injuryTriggered = true;
        newInjuryDuration = randInt(1, 4, rFn);
        state.injuryWeeks = newInjuryDuration;
        state.injuryCount += 1;
        addLog(
          state,
          'injury',
          `🩹 アクシデント！ケガ発生（全治${newInjuryDuration}週間）`,
          '回復まで「レース観戦」のみ実施可能・試合は欠場となります。'
        );
      }
    } else {
      // Decrement injury remaining weeks
      state.injuryWeeks -= 1;
      if (state.injuryWeeks === 0) {
        recovered = true;
        if (rFn() < 0.3) {
          miracleTriggered = true;
          state.miracleCount += 1;
          const miracleMap = {};
          for (const key of STAT_KEYS) miracleMap[key] = 7;
          const mStep = applyGainsToStats(state.stats, state.breakthroughStat || null, miracleMap);
          state.stats = mStep.nextStats;
          state.breakthroughStat = mStep.nextBreakthrough;
          for (const key of STAT_KEYS) {
            miracleGains[key] = mStep.actualGains[key];
            displayMiracleGains[key] = mStep.displayGains[key];
          }
          addLog(
            state,
            'miracle',
            '✨ 奇跡の大復活！全ステータス +7！',
            'ケガを乗り越えた驚異の回復力で大幅パワーアップ！'
          );
        } else {
          addLog(
            state,
            'recovery',
            '💚 ケガから完全復帰！',
            '来週から通常トレーニングと試合に復帰できます。'
          );
        }
      }
    }

    advanceWeekInternal(state);

    return {
      training,
      rolledGains,
      actualGains,
      displayGains,
      injuryTriggered,
      newInjuryDuration,
      recovered,
      miracleTriggered,
      miracleGains,
      displayMiracleGains,
    };
  }

  /**
   * Skip a race week because the athlete is injured.
   */
  function skipRaceDueToInjury(state, rng) {
    const rFn = rng || Math.random;
    if (state.gameOver) {
      throw new Error('Game is already over.');
    }
    if (!isRaceWeek(state.year, state.month, state.week)) {
      throw new Error('Current week is not a race week.');
    }
    if (state.injuryWeeks <= 0) {
      throw new Error('Athlete is not injured.');
    }

    const finalWeek = isFinalRaceWeek(state.year, state.month, state.week);
    const title = getRaceTitle(state.year, state.month, state.week);

    addLog(
      state,
      'injury',
      `🏥 ${title} をケガのため欠場`,
      finalWeek
        ? '最終試合を欠場し、3年間の育成が終了しました。'
        : '治療に専念し回復を待ちました。'
    );

    let recovered = false;
    let miracleTriggered = false;
    const miracleGains = {};
    const displayMiracleGains = {};

    state.injuryWeeks -= 1;
    if (state.injuryWeeks === 0) {
      recovered = true;
      if (!finalWeek && rFn() < 0.3) {
        miracleTriggered = true;
        state.miracleCount += 1;
        const miracleMap = {};
        for (const key of STAT_KEYS) miracleMap[key] = 7;
        const mStep = applyGainsToStats(state.stats, state.breakthroughStat || null, miracleMap);
        state.stats = mStep.nextStats;
        state.breakthroughStat = mStep.nextBreakthrough;
        for (const key of STAT_KEYS) {
          miracleGains[key] = mStep.actualGains[key];
          displayMiracleGains[key] = mStep.displayGains[key];
        }
        addLog(
          state,
          'miracle',
          '✨ 奇跡の大復活！全ステータス +7！',
          'ケガを乗り越えた驚異の回復力で大幅パワーアップ！'
        );
      } else if (!finalWeek) {
        addLog(
          state,
          'recovery',
          '💚 ケガから完全復帰！',
          '来週から通常トレーニングと試合に復帰できます。'
        );
      }
    }

    if (finalWeek) {
      state.gameOver = true;
    } else {
      advanceWeekInternal(state);
    }

    return {
      skippedTitle: title,
      isFinalRace: finalWeek,
      recovered,
      miracleTriggered,
      miracleGains,
      displayMiracleGains,
    };
  }

  /**
   * Commit a simulated race result into state and advance calendar (or finish game).
   */
  function applyRaceResult(state, raceResult) {
    if (state.gameOver) {
      throw new Error('Game is already over.');
    }

    // Apply post-race stats (normal + optional Idaten) and dynamic breakthrough lock
    state.stats = { ...raceResult.afterAllStats };
    state.breakthroughStat = raceResult.nextBreakthroughStat;

    if (raceResult.isPersonalBest) {
      state.personalBest = raceResult.finalTime;
      state.personalBestDate = `${raceResult.year}年${raceResult.month}月 第${raceResult.week}週`;
    }

    state.raceHistory.push({
      title: raceResult.title,
      dateLabel: `${raceResult.year}年${raceResult.month}月 第${raceResult.week}週`,
      finalTime: raceResult.finalTime,
      placement: raceResult.placement,
      isPersonalBest: raceResult.isPersonalBest,
      idatenTriggered: raceResult.idatenTriggered,
    });

    const pbTag = raceResult.isPersonalBest ? ' 【自己ベスト更新!】' : '';
    addLog(
      state,
      raceResult.isPersonalBest ? 'pb' : 'race',
      `🏁 ${raceResult.title}：${formatTimeJapanese(raceResult.finalTime)}（${raceResult.placement}位）${pbTag}`,
      `接触合計 ${formatDeltaSeconds(raceResult.contactTotalDelta)} / レースIQ ${formatDeltaSeconds(raceResult.iqDelta)} / 成長合計 +${raceResult.displayRaceGainTotal}`
    );

    if (raceResult.idatenTriggered) {
      state.idatenCount += 1;
      addLog(
        state,
        'idaten',
        '⚡ 韋駄天覚醒！全ステータス さらに +5！',
        '極限のレースで眠れる才能が一気に開花した！'
      );
    }

    if (raceResult.isFinalRace) {
      state.gameOver = true;
      addLog(
        state,
        'system',
        '🏆 全育成期間が終了しました！',
        `最終自己ベスト：${formatTimeJapanese(state.personalBest)}`
      );
    } else {
      advanceWeekInternal(state);
    }
  }

  /**
   * Determine final rank grade based on personal best 1500m time.
   */
  function evaluateFinalRank(bestTime) {
    if (bestTime === null || !isFinite(bestTime)) {
      return {
        grade: 'E',
        title: '記録なし',
        comment: '残念ながら公式記録を残すことができませんでした。次は万全の体調で挑みましょう！',
        color: '#64748b',
      };
    }
    if (bestTime < 200.0) {
      return {
        grade: 'SSS',
        title: '伝説の韋駄天（人類未踏領域）',
        comment: '3分20秒を切る異次元の超人記録！陸上史に永遠に刻まれる伝説のランナーです。',
        color: '#d97706',
      };
    }
    if (bestTime < 206.0) {
      return {
        grade: 'SS',
        title: '世界記録級スーパースター',
        comment: '世界記録（3分26秒00）を打ち破る歴史的快挙！世界中のスタジアムが熱狂しています。',
        color: '#ea580c',
      };
    }
    if (bestTime < 215.0) {
      return {
        grade: 'S',
        title: '世界大会ファイナリスト',
        comment: '世界のトップ選手と互角以上に渡り合える圧巻のスピードとスタミナです！',
        color: '#dc2626',
      };
    }
    if (bestTime < 225.0) {
      return {
        grade: 'A',
        title: '日本トップクラス',
        comment: '日本選手権の表彰台を狙えるエリートランナーに成長しました！',
        color: '#2563eb',
      };
    }
    if (bestTime < 240.0) {
      return {
        grade: 'B',
        title: '全国大会入賞レベル',
        comment: '4分切りの壁を突破！全国の大舞台で堂々と戦える実力者です。',
        color: '#16a34a',
      };
    }
    if (bestTime < 260.0) {
      return {
        grade: 'C',
        title: '地区大会主力ランナー',
        comment: '着実な成長を遂げました。さらなる高みを目指して育成を工夫してみましょう！',
        color: '#0891b2',
      };
    }
    return {
      grade: 'D',
      title: '伸びしろ十分のチャレンジャー',
      comment: '最後まで走り抜きました！スピードとスタミナのバランスを整えれば大きく記録が伸びます。',
      color: '#475569',
    };
  }

  return {
    STAT_KEYS,
    CORE_STAT_KEYS,
    CORE_BASE_CAP,
    CORE_BREAKTHROUGH_CAP,
    STAT_META,
    MIN_1500M_TIME,
    TRAININGS,
    TOTAL_CAREER_WEEKS,
    round1,
    getDisplayStat,
    formatStat,
    getStatCap,
    applyGainsToStats,
    generateInitialStats,
    calculatePredictedTimes,
    formatTimeJapanese,
    formatShortTime,
    formatDeltaSeconds,
    isRaceWeek,
    isFinalRaceWeek,
    getRaceTitle,
    getCareerWeekIndex,
    getNextCalendarDate,
    getWeeksUntilNextRace,
    rollTrainingGain,
    rollPostRaceGains,
    getPlacementRaceIQBonus,
    simulateRace,
    createInitialState,
    performTraining,
    skipRaceDueToInjury,
    applyRaceResult,
    evaluateFinalRank,
  };
});
