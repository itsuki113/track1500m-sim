/**
 * 1500m Track Athlete Simulation - UI Controller
 */
(function () {
  'use strict';

  const E = window.TrackEngine;

  let state = null;
  let lastStatDeltas = {};
  let pendingRaceResult = null;
  let animator = null;

  // DOM Elements
  const el = {
    dateDisplay: document.getElementById('dateDisplay'),
    nextRaceTag: document.getElementById('nextRaceTag'),
    careerProgressFill: document.getElementById('careerProgressFill'),
    careerWeekCount: document.getElementById('careerWeekCount'),
    conditionBadge: document.getElementById('conditionBadge'),
    conditionText: document.getElementById('conditionText'),
    restartBtn: document.getElementById('restartBtn'),

    pbRankBadge: document.getElementById('pbRankBadge'),
    pbTimeDisplay: document.getElementById('pbTimeDisplay'),
    pbMetaDisplay: document.getElementById('pbMetaDisplay'),
    statSumBadge: document.getElementById('statSumBadge'),
    statsList: document.getElementById('statsList'),

    stadiumBanner: document.querySelector('.stadium-banner'),
    phasePill: document.getElementById('phasePill'),
    weekHeadline: document.getElementById('weekHeadline'),
    weekSubtext: document.getElementById('weekSubtext'),
    raceCountVal: document.getElementById('raceCountVal'),
    eventAlertBanner: document.getElementById('eventAlertBanner'),

    actionCardTitle: document.getElementById('actionCardTitle'),
    actionCardHint: document.getElementById('actionCardHint'),
    trainingGrid: document.getElementById('trainingGrid'),
    raceActionBox: document.getElementById('raceActionBox'),
    raceTypeBadge: document.getElementById('raceTypeBadge'),
    raceTitlePreview: document.getElementById('raceTitlePreview'),
    raceDescPreview: document.getElementById('raceDescPreview'),
    startRaceBtn: document.getElementById('startRaceBtn'),
    skipRaceInjuryBtn: document.getElementById('skipRaceInjuryBtn'),
    gameOverActionBox: document.getElementById('gameOverActionBox'),
    reopenFinalBtn: document.getElementById('reopenFinalBtn'),
    newGameFromPanelBtn: document.getElementById('newGameFromPanelBtn'),

    logCountPill: document.getElementById('logCountPill'),
    logList: document.getElementById('logList'),

    // Race Modal
    raceModal: document.getElementById('raceModal'),
    raceModalDate: document.getElementById('raceModalDate'),
    raceModalTitle: document.getElementById('raceModalTitle'),
    skipAnimBtn: document.getElementById('skipAnimBtn'),
    raceAnimStage: document.getElementById('raceAnimStage'),
    raceResultStage: document.getElementById('raceResultStage'),
    hudElapsed: document.getElementById('hudElapsed'),
    hudRemaining: document.getElementById('hudRemaining'),
    hudLap: document.getElementById('hudLap'),
    hudRank: document.getElementById('hudRank'),
    raceCanvas: document.getElementById('raceCanvas'),
    raceContactFeed: document.getElementById('raceContactFeed'),

    resFinalTime: document.getElementById('resFinalTime'),
    resPbBadge: document.getElementById('resPbBadge'),
    resSubInfo: document.getElementById('resSubInfo'),
    resBaseTime: document.getElementById('resBaseTime'),
    resContactCount: document.getElementById('resContactCount'),
    resContactTotal: document.getElementById('resContactTotal'),
    resContactDetails: document.getElementById('resContactDetails'),
    resIqDelta: document.getElementById('resIqDelta'),
    resIqDesc: document.getElementById('resIqDesc'),
    resStatGainsList: document.getElementById('resStatGainsList'),
    resGainTotal: document.getElementById('resGainTotal'),
    resIdatenBox: document.getElementById('resIdatenBox'),
    resIdatenText: document.getElementById('resIdatenText'),
    closeRaceResultBtn: document.getElementById('closeRaceResultBtn'),

    // Final Modal
    finalModal: document.getElementById('finalModal'),
    finalRankCircle: document.getElementById('finalRankCircle'),
    finalRankTitle: document.getElementById('finalRankTitle'),
    finalBestTime: document.getElementById('finalBestTime'),
    finalRankComment: document.getElementById('finalRankComment'),
    finRacesRun: document.getElementById('finRacesRun'),
    finTrainings: document.getElementById('finTrainings'),
    finIdaten: document.getElementById('finIdaten'),
    finInjuryMiracle: document.getElementById('finInjuryMiracle'),
    finalStatsRow: document.getElementById('finalStatsRow'),
    finalHistoryList: document.getElementById('finalHistoryList'),
    finalCloseBtn: document.getElementById('finalCloseBtn'),
    finalRestartBtn: document.getElementById('finalRestartBtn'),

    // Restart Modal
    restartModal: document.getElementById('restartModal'),
    cancelRestartBtn: document.getElementById('cancelRestartBtn'),
    confirmRestartBtn: document.getElementById('confirmRestartBtn'),
  };

  function showEventBanner(type, text) {
    el.eventAlertBanner.className = `event-alert-banner ${type}`;
    el.eventAlertBanner.textContent = text;
  }

  function clearEventBanner() {
    el.eventAlertBanner.className = 'event-alert-banner hidden';
    el.eventAlertBanner.textContent = '';
  }

  function initNewGame() {
    if (animator) animator.stop();
    state = E.createInitialState();
    lastStatDeltas = {};
    pendingRaceResult = null;
    clearEventBanner();
    el.raceModal.classList.add('hidden');
    el.finalModal.classList.add('hidden');
    el.restartModal.classList.add('hidden');
    renderAll();
  }

  function renderHeader() {
    const weekIdx = E.getCareerWeekIndex(state.year, state.month, state.week);
    const pct = Math.min(100, Math.round((weekIdx / E.TOTAL_CAREER_WEEKS) * 100));

    el.dateDisplay.textContent = `${state.year}年目 ${state.month}月 第${state.week}週`;
    el.careerProgressFill.style.width = `${pct}%`;
    el.careerWeekCount.textContent = `${weekIdx} / ${E.TOTAL_CAREER_WEEKS}週`;

    if (state.gameOver) {
      el.nextRaceTag.textContent = '育成完了';
      el.nextRaceTag.classList.remove('is-race');
    } else {
      const dist = E.getWeeksUntilNextRace(state.year, state.month, state.week);
      if (dist === 0) {
        el.nextRaceTag.textContent = E.isFinalRaceWeek(state.year, state.month, state.week)
          ? '今週：最終決戦！'
          : '今週は試合！';
        el.nextRaceTag.classList.add('is-race');
      } else if (dist !== null) {
        el.nextRaceTag.textContent = `次の試合まで あと${dist}週`;
        el.nextRaceTag.classList.remove('is-race');
      } else {
        el.nextRaceTag.textContent = '';
      }
    }

    if (state.injuryWeeks > 0) {
      el.conditionBadge.classList.remove('healthy');
      el.conditionBadge.classList.add('injured');
      el.conditionText.textContent = `ケガ中：残り${state.injuryWeeks}週`;
    } else {
      el.conditionBadge.classList.remove('injured');
      el.conditionBadge.classList.add('healthy');
      el.conditionText.textContent = '状態：健康';
    }
  }

  function renderLeftPanel() {
    // PB Card
    if (state.personalBest !== null) {
      const evalRank = E.evaluateFinalRank(state.personalBest);
      el.pbTimeDisplay.textContent = E.formatTimeJapanese(state.personalBest);
      el.pbMetaDisplay.textContent = `達成：${state.personalBestDate}（${evalRank.title}）`;
      el.pbRankBadge.textContent = `RANK ${evalRank.grade}`;
    } else {
      el.pbTimeDisplay.textContent = '--分--秒--';
      el.pbMetaDisplay.textContent = 'まだ公式記録がありません';
      el.pbRankBadge.textContent = '--';
    }

    // Stats List
    let sum = 0;
    el.statsList.innerHTML = '';
    for (const key of E.STAT_KEYS) {
      const meta = E.STAT_META[key];
      const val = state.stats[key];
      const cap = E.STAT_CAPS[key];
      sum += val;
      const pct = Math.min(100, (val / cap) * 100);
      const mark100Pct = (100 / cap) * 100;
      const delta = lastStatDeltas[key] || 0;

      const row = document.createElement('div');
      row.className = 'stat-row';

      const barClass = val >= cap ? 'is-max' : val >= 100 ? 'over-100' : '';
      const valClass = val >= 100 ? 'over-100' : '';

      row.innerHTML = `
        <div class="stat-row-top">
          <div class="stat-name-group">
            <span class="stat-name">${meta.name}</span>
            <span class="stat-desc">${meta.desc}</span>
          </div>
          <div class="stat-value-group">
            ${delta > 0 ? `<span class="stat-delta">+${delta}</span>` : ''}
            <span class="stat-val ${valClass}">${val}</span>
            <span class="stat-cap">/ ${cap}</span>
          </div>
        </div>
        <div class="stat-bar-track">
          <div class="stat-bar-fill ${barClass}" style="width: ${pct}%"></div>
          <div class="stat-100-mark" style="left: ${mark100Pct}%" title="100ライン"></div>
        </div>
      `;
      el.statsList.appendChild(row);
    }
    el.statSumBadge.textContent = `合計 ${sum}`;
  }

  function renderCenterPanel() {
    const raceWeek = E.isRaceWeek(state.year, state.month, state.week);
    const finalWeek = E.isFinalRaceWeek(state.year, state.month, state.week);
    const injured = state.injuryWeeks > 0;

    el.raceCountVal.textContent = `${state.raceHistory.length}戦`;

    // Banner appearance
    el.stadiumBanner.classList.remove('is-race-week', 'is-injured');
    if (state.gameOver) {
      el.phasePill.textContent = '育成終了';
      el.weekHeadline.textContent = '3年間の1500m陸上生活が完結しました！';
      el.weekSubtext.textContent = '「最終結果・ランクを見る」から総合成績を確認できます。';
    } else if (injured && raceWeek) {
      el.stadiumBanner.classList.add('is-injured');
      el.phasePill.textContent = `ケガ療養中（残り${state.injuryWeeks}週）`;
      el.weekHeadline.textContent = 'ケガのため今週の試合は出場できません';
      el.weekSubtext.textContent = '試合を欠場して治療に専念し、早期復帰を目指しましょう。';
    } else if (injured) {
      el.stadiumBanner.classList.add('is-injured');
      el.phasePill.textContent = `ケガ療養中（残り${state.injuryWeeks}週）`;
      el.weekHeadline.textContent = 'ケガ中：「レース観戦」のみ実施可能です';
      el.weekSubtext.textContent = '回復時に30%の確率で「奇跡の大復活（全能力+20）」が発生します！';
    } else if (raceWeek) {
      el.stadiumBanner.classList.add('is-race-week');
      el.phasePill.textContent = finalWeek ? '最終決戦！' : '公式試合ウィーク';
      el.weekHeadline.textContent = finalWeek
        ? 'ついに3年目10月！集大成のラストレース！'
        : '今週は1500m公式戦です！';
      el.weekSubtext.textContent = '試合後は全5ステータスが大きく成長（合計+15〜35）し、1%で韋駄天覚醒のチャンス！';
    } else {
      el.phasePill.textContent = 'トレーニング週';
      el.weekHeadline.textContent = '今週のトレーニングを選択してください';
      el.weekSubtext.textContent = '試合予定：4・5・6月は第2・4週、3・7・8・9月は第3週、3年目10月第3週が最終決戦！';
    }

    // Action panels visibility
    if (state.gameOver) {
      el.trainingGrid.classList.add('hidden');
      el.raceActionBox.classList.add('hidden');
      el.gameOverActionBox.classList.remove('hidden');
      el.actionCardTitle.textContent = '🏆 育成完了';
      el.actionCardHint.textContent = '';
      return;
    }

    el.gameOverActionBox.classList.add('hidden');

    if (raceWeek) {
      el.trainingGrid.classList.add('hidden');
      el.raceActionBox.classList.remove('hidden');
      el.actionCardTitle.textContent = finalWeek ? '🏆 最終試合（1500m）' : '🏟️ 試合ウィーク（1500m）';
      el.actionCardHint.textContent = injured ? 'ケガ中のため欠場となります' : 'トレーニング不可・自動で試合へ';

      el.raceTypeBadge.textContent = finalWeek
        ? '最終決戦・1500m（3.75周）'
        : '公式戦・1500m（3.75周）';
      el.raceTitlePreview.textContent = E.getRaceTitle(state.year, state.month, state.week);

      if (injured) {
        el.raceDescPreview.textContent = `現在ケガ療養中（残り${state.injuryWeeks}週）のため本レースには出場できません。試合をスキップして回復を待ちます。`;
        el.startRaceBtn.classList.add('hidden');
        el.skipRaceInjuryBtn.classList.remove('hidden');
      } else {
        el.raceDescPreview.textContent =
          '400mトラックを3.75周走破！レース中の接触（3〜5回）とレースIQの展開力が最終タイムを決めます。';
        el.startRaceBtn.classList.remove('hidden');
        el.skipRaceInjuryBtn.classList.add('hidden');
      }
    } else {
      el.raceActionBox.classList.add('hidden');
      el.trainingGrid.classList.remove('hidden');
      el.actionCardTitle.textContent = '🏃 トレーニング選択（1週間進行）';
      el.actionCardHint.textContent = injured
        ? 'ケガ中のため「レース観戦」のみ選択可能'
        : '100未満は稀に+10の大成長！';

      el.trainingGrid.innerHTML = '';
      for (const t of E.TRAININGS) {
        const disabled = injured && !t.allowedWhenInjured;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'training-btn' + (injured && t.allowedWhenInjured ? ' watch-highlight' : '');
        btn.disabled = disabled;

        const targetPills =
          t.id === 'watch'
            ? '<span class="target-pill">全5ステータス（個別抽選 +1〜3）</span>'
            : t.targets
                .map((k) => `<span class="target-pill">${E.STAT_META[k].name}</span>`)
                .join('');

        btn.innerHTML = `
          <div class="training-btn-top">
            <span class="training-icon">${t.icon}</span>
            <div>
              <span class="training-name">${t.name}</span>
              <span class="training-sub">${t.subtitle}</span>
            </div>
          </div>
          <div class="training-targets">${targetPills}</div>
          ${disabled ? '<span class="training-lock-note">🩹 ケガ中のため選択不可</span>' : ''}
        `;
        btn.addEventListener('click', () => handleTrainingSelect(t.id));
        el.trainingGrid.appendChild(btn);
      }
    }
  }

  function renderLogs() {
    el.logCountPill.textContent = `${state.logs.length}件`;
    el.logList.innerHTML = '';
    for (const item of state.logs) {
      const div = document.createElement('div');
      div.className = `log-item cat-${item.category}`;
      div.innerHTML = `
        <div class="log-date">${item.dateLabel}</div>
        <div class="log-title">${item.title}</div>
        ${item.detail ? `<div class="log-detail">${item.detail}</div>` : ''}
      `;
      el.logList.appendChild(div);
    }
  }

  function renderAll() {
    renderHeader();
    renderLeftPanel();
    renderCenterPanel();
    renderLogs();
  }

  function handleTrainingSelect(trainingId) {
    if (state.gameOver) return;
    clearEventBanner();

    const outcome = E.performTraining(state, trainingId);
    lastStatDeltas = { ...outcome.actualGains };

    if (outcome.miracleTriggered) {
      for (const k of E.STAT_KEYS) {
        lastStatDeltas[k] = (lastStatDeltas[k] || 0) + (outcome.miracleGains[k] || 0);
      }
      showEventBanner('miracle', '✨ 奇跡の大復活が発生！ケガから復帰し、全ステータスが +20 されました！');
    } else if (outcome.recovered) {
      showEventBanner('recovery', '💚 ケガから完全復帰しました！通常メニューと試合に戻れます。');
    } else if (outcome.injuryTriggered) {
      showEventBanner(
        'injury',
        `🩹 アクシデント！練習中にケガ発生（全治${outcome.newInjuryDuration}週間）。回復までレース観戦のみ可能・試合は欠場となります。`
      );
    }

    renderAll();
  }

  function handleSkipRaceInjury() {
    if (state.gameOver) return;
    clearEventBanner();
    const outcome = E.skipRaceDueToInjury(state);
    lastStatDeltas = {};

    if (outcome.miracleTriggered) {
      lastStatDeltas = { ...outcome.miracleGains };
      showEventBanner('miracle', '✨ 奇跡の大復活が発生！ケガから復帰し、全ステータスが +20 されました！');
    } else if (outcome.recovered && !outcome.isFinalRace) {
      showEventBanner('recovery', '💚 ケガから完全復帰しました！');
    }

    renderAll();

    if (state.gameOver) {
      openFinalModal();
    }
  }

  function handleStartRace() {
    if (state.gameOver) return;
    clearEventBanner();

    pendingRaceResult = E.simulateRace(state);

    // Prepare Race Modal UI
    el.raceModalDate.textContent = `${pendingRaceResult.year}年目 ${pendingRaceResult.month}月 第${pendingRaceResult.week}週`;
    el.raceModalTitle.textContent = pendingRaceResult.title;
    el.raceAnimStage.classList.remove('hidden');
    el.raceResultStage.classList.add('hidden');
    el.skipAnimBtn.classList.remove('hidden');
    el.raceContactFeed.innerHTML =
      '<span class="ticker-placeholder">号砲一閃！各選手1500m（3.75周）のスタートを切りました！</span>';

    el.hudElapsed.textContent = '0分00秒00';
    el.hudRemaining.textContent = '1500m';
    el.hudLap.textContent = '1周目';
    el.hudRank.textContent = `-- / ${pendingRaceResult.totalRunners}位`;

    el.raceModal.classList.remove('hidden');

    if (!animator) {
      animator = new window.TrackRaceAnimator(el.raceCanvas, {
        onTick: (info) => {
          el.hudElapsed.textContent = E.formatTimeJapanese(info.simTime);
          el.hudRemaining.textContent = info.remaining === 0 ? 'GOAL!' : `残り ${info.remaining}m`;
          el.hudLap.textContent = info.lapLabel;
          el.hudRank.textContent = `${info.currentRank}位 / ${info.totalRunners}人`;
        },
        onContact: (contact, label) => {
          // Clear placeholder on first contact
          const ph = el.raceContactFeed.querySelector('.ticker-placeholder');
          if (ph) ph.remove();
          const badge = document.createElement('span');
          badge.className = `feed-badge ${contact.type}`;
          badge.textContent = `${label}（${contact.distance}m地点）`;
          el.raceContactFeed.appendChild(badge);
        },
      });
    }

    animator.start(pendingRaceResult, (res) => {
      showRaceResultSummary(res);
    });
  }

  function showRaceResultSummary(res) {
    el.skipAnimBtn.classList.add('hidden');
    el.raceAnimStage.classList.add('hidden');
    el.raceResultStage.classList.remove('hidden');

    el.resFinalTime.textContent = E.formatTimeJapanese(res.finalTime);
    if (res.isPersonalBest) {
      el.resPbBadge.classList.remove('hidden');
      const impStr =
        res.prevBest !== null ? `（-${res.pbImprovement.toFixed(2)}秒 更新!）` : '（初公式記録！）';
      el.resPbBadge.textContent = `NEW PB! ${impStr}`;
    } else {
      el.resPbBadge.classList.add('hidden');
    }

    el.resSubInfo.textContent = `着順：${res.placement}位 / ${res.totalRunners}人${
      res.wasTimeCapped ? ' ※タイム下限（3分15秒00）適用' : ''
    }`;

    // Breakdown
    el.resBaseTime.textContent = E.formatTimeJapanese(res.predicted.base1500);
    el.resContactCount.textContent = String(res.contacts.length);
    el.resContactTotal.textContent = E.formatDeltaSeconds(res.contactTotalDelta);
    el.resContactTotal.className =
      'mono ' +
      (res.contactTotalDelta < 0
        ? 'delta-good'
        : res.contactTotalDelta > 0
        ? 'delta-bad'
        : 'delta-neutral');

    el.resContactDetails.innerHTML = '';
    for (const c of res.contacts) {
      const chip = document.createElement('span');
      chip.className = `contact-chip ${c.type}`;
      const label =
        c.type === 'boost'
          ? `接触${c.index}：加速 ${c.delta}秒`
          : c.type === 'slow'
          ? `接触${c.index}：減速 +${c.delta}秒`
          : `接触${c.index}：±0秒`;
      chip.textContent = label;
      el.resContactDetails.appendChild(chip);
    }

    // Race IQ result
    el.resIqDelta.textContent = E.formatDeltaSeconds(res.iqDelta);
    el.resIqDelta.className =
      'mono ' +
      (res.iqDelta < 0 ? 'delta-good' : res.iqDelta > 0 ? 'delta-bad' : 'delta-neutral');
    if (res.iqType === 'good') {
      el.resIqDesc.textContent = `🧠 抜群のレース運び！完璧なペース配分とスパートで ${Math.abs(
        res.iqDelta
      )}秒 の大幅短縮に成功！`;
    } else if (res.iqType === 'bad') {
      el.resIqDesc.textContent = `💦 レース展開で後手を踏み、実力を出し切れず +${res.iqDelta}秒 のロス…`;
    } else {
      el.resIqDesc.textContent = '📊 落ち着いた展開で実力通りのペースを刻みました（変動なし）。';
    }

    // Stat gains
    el.resStatGainsList.innerHTML = '';
    for (const key of E.STAT_KEYS) {
      const meta = E.STAT_META[key];
      const before = res.beforeStats[key];
      const after = res.afterNormalStats[key];
      const rolled = res.rolledRaceGains[key];
      const actual = res.actualRaceGains[key];
      const row = document.createElement('div');
      row.className = 'res-gain-row';
      row.innerHTML = `
        <span>${meta.name}</span>
        <span>
          <span class="mono">${before} → ${after}</span>
          <span class="res-gain-val"> (+${actual}${actual < rolled ? ' MAX' : ''})</span>
        </span>
      `;
      el.resStatGainsList.appendChild(row);
    }
    el.resGainTotal.textContent = `+${res.rolledRaceGainTotal}`;

    // Idaten Awakening
    if (res.idatenTriggered) {
      el.resIdatenBox.className = 'res-idaten-box triggered';
      el.resIdatenText.textContent = '⚡ 発生！！全ステータス さらに +10！';
    } else {
      el.resIdatenBox.className = 'res-idaten-box none';
      el.resIdatenText.textContent = 'なし（発生率1%）';
    }

    el.closeRaceResultBtn.textContent = res.isFinalRace
      ? '🏆 最終結果・ランク発表へ ▶'
      : '次の週へ進む ▶';
  }

  function handleCloseRaceResult() {
    if (!pendingRaceResult) return;
    const res = pendingRaceResult;
    pendingRaceResult = null;

    // Record stat delta indicators for main panel
    lastStatDeltas = {};
    for (const key of E.STAT_KEYS) {
      lastStatDeltas[key] = res.afterAllStats[key] - res.beforeStats[key];
    }

    E.applyRaceResult(state, res);
    el.raceModal.classList.add('hidden');
    renderAll();

    if (state.gameOver) {
      openFinalModal();
    }
  }

  function openFinalModal() {
    const evaluation = E.evaluateFinalRank(state.personalBest);

    el.finalRankCircle.textContent = evaluation.grade;
    el.finalRankTitle.textContent = evaluation.title;
    el.finalBestTime.textContent = E.formatTimeJapanese(state.personalBest);
    el.finalRankComment.textContent = evaluation.comment;

    el.finRacesRun.textContent = `${state.raceHistory.length}戦`;
    el.finTrainings.textContent = `${state.totalTrainings}回`;
    el.finIdaten.textContent = `${state.idatenCount}回`;
    el.finInjuryMiracle.textContent = `${state.injuryCount}回 / ${state.miracleCount}回`;

    el.finalStatsRow.innerHTML = '';
    for (const key of E.STAT_KEYS) {
      const meta = E.STAT_META[key];
      const div = document.createElement('div');
      div.className = 'final-stat-chip';
      div.innerHTML = `<span>${meta.name}</span><strong>${state.stats[key]}</strong>`;
      el.finalStatsRow.appendChild(div);
    }

    el.finalHistoryList.innerHTML = '';
    if (state.raceHistory.length === 0) {
      el.finalHistoryList.innerHTML = '<div class="history-row">出走記録なし</div>';
    } else {
      for (const r of [...state.raceHistory].reverse()) {
        const row = document.createElement('div');
        row.className = 'history-row';
        row.innerHTML = `
          <span>${r.dateLabel} ${r.title}${r.isPersonalBest ? ' 🏅PB' : ''}${
          r.idatenTriggered ? ' ⚡覚醒' : ''
        }</span>
          <strong class="mono">${E.formatTimeJapanese(r.finalTime)}（${r.placement}位）</strong>
        `;
        el.finalHistoryList.appendChild(row);
      }
    }

    el.finalModal.classList.remove('hidden');
  }

  // Event Listeners
  el.startRaceBtn.addEventListener('click', handleStartRace);
  el.skipRaceInjuryBtn.addEventListener('click', handleSkipRaceInjury);
  el.skipAnimBtn.addEventListener('click', () => {
    if (animator) animator.skip();
  });
  el.closeRaceResultBtn.addEventListener('click', handleCloseRaceResult);

  el.restartBtn.addEventListener('click', () => {
    el.restartModal.classList.remove('hidden');
  });
  el.cancelRestartBtn.addEventListener('click', () => {
    el.restartModal.classList.add('hidden');
  });
  el.confirmRestartBtn.addEventListener('click', initNewGame);

  el.reopenFinalBtn.addEventListener('click', openFinalModal);
  el.newGameFromPanelBtn.addEventListener('click', initNewGame);
  el.finalCloseBtn.addEventListener('click', () => {
    el.finalModal.classList.add('hidden');
  });
  el.finalRestartBtn.addEventListener('click', initNewGame);

  // Boot
  initNewGame();
})();
