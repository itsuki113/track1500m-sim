/**
 * 1500m Track Race HTML5 Canvas Animator
 * Renders a 400m athletics oval track with 3.75-lap (1500m) counter-clockwise race,
 * rival pack, contact popups & burst effects, live stopwatch, and remaining distance.
 */
(function (root) {
  'use strict';

  const RACE_DISTANCE = 1500;
  const LAP_DISTANCE = 400;
  // 1500m starts 300m before finish = 0.25 lap ahead of the finish line (counter-clockwise)
  const START_LAP_OFFSET = 0.25;
  const ANIM_DURATION_MS = 6500; // ~6.5 seconds smooth race

  class TrackRaceAnimator {
    constructor(canvas, hudCallbacks) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.hud = hudCallbacks || {};
      this.rafId = null;
      this.running = false;
      this.finished = false;
      this.raceResult = null;
      this.onComplete = null;

      this.startTimestamp = 0;
      this.triggeredContacts = new Set();
      this.floatingPopups = [];
      this.burstEffects = [];
      this.shakeTime = 0;
      this.maxRaceTime = 240;

      // Track geometry constants (normalized to canvas logical size 820 x 440)
      this.W = 820;
      this.H = 440;
      this.cx = 410;
      this.cy = 225;
      this.straightLen = 290; // Each straight segment
      this.innerRadius = 102; // Infield turf radius
      this.trackWidth = 68;   // 6 lanes total
      this.lanes = 6;
    }

    /**
     * Setup HiDPI canvas backing store.
     */
    setupResolution() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      this.canvas.width = this.W * dpr;
      this.canvas.height = this.H * dpr;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    /**
     * Map normalized track progress p in [0, 1) (counter-clockwise) and laneRatio in [0, 1]
     * to (x, y) coordinates on the 400m oval.
     * p = 0.00 is the finish line on the bottom-right home straight!
     * Counter-clockwise path:
     *   - Finish line is at x = cx + straightLen/2, y = cy + R (end of bottom straight)
     *   - Wait: let's place finish line at end of bottom straight (right side of bottom straight),
     *     so runners move LEFT->RIGHT on the bottom home stretch, curve UP around right bend,
     *     move RIGHT->LEFT on top backstretch, curve DOWN around left bend!
     *   Let's check counter-clockwise from bottom-right (finish line, s = 0):
     *   - Right semicircle: angle from +PI/2 down to -PI/2 (length = PI * R)
     *   - Top straight: from x = cx + L/2 to cx - L/2 at y = cy - R (length = L)
     *   - Left semicircle: angle from -PI/2 down to -3*PI/2 (length = PI * R)
     *   - Bottom straight (Home stretch!): from x = cx - L/2 to cx + L/2 at y = cy + R (length = L)
     *   At s = totalLen (equiv s = 0), runner crosses the Finish Line at (cx + L/2, cy + R) heading RIGHT!
     */
    getTrackPoint(lapFraction, laneRatio) {
      const p = ((lapFraction % 1) + 1) % 1;
      const R = this.innerRadius + 8 + laneRatio * (this.trackWidth - 16);
      const L = this.straightLen;
      const halfL = L / 2;
      const arcLen = Math.PI * R;
      const perimeter = 2 * L + 2 * arcLen;
      let d = p * perimeter;

      // 1) Right curve: bottom (+PI/2) -> top (-PI/2) counter-clockwise
      if (d < arcLen) {
        const theta = Math.PI / 2 - (d / arcLen) * Math.PI;
        return {
          x: this.cx + halfL + R * Math.cos(theta),
          y: this.cy + R * Math.sin(theta),
          angle: theta - Math.PI / 2,
        };
      }
      d -= arcLen;

      // 2) Top straight (backstretch): right -> left
      if (d < L) {
        return {
          x: this.cx + halfL - d,
          y: this.cy - R,
          angle: Math.PI,
        };
      }
      d -= L;

      // 3) Left curve: top (-PI/2) -> bottom (-3*PI/2) counter-clockwise
      if (d < arcLen) {
        const theta = -Math.PI / 2 - (d / arcLen) * Math.PI;
        return {
          x: this.cx - halfL + R * Math.cos(theta),
          y: this.cy + R * Math.sin(theta),
          angle: theta - Math.PI / 2,
        };
      }
      d -= arcLen;

      // 4) Bottom straight (home stretch): left -> right -> FINISH LINE
      return {
        x: this.cx - halfL + d,
        y: this.cy + R,
        angle: 0,
      };
    }

    start(raceResult, onComplete) {
      this.stop();
      this.setupResolution();
      this.raceResult = raceResult;
      this.onComplete = onComplete;
      this.running = true;
      this.finished = false;
      this.triggeredContacts = new Set();
      this.floatingPopups = [];
      this.burstEffects = [];
      this.shakeTime = 0;

      // Ensure simulation runs until the player finishes (plus brief 0.45s hold at goal)
      this.playerFinishTime = raceResult.finalTime;
      this.maxRaceTime = raceResult.finalTime;
      this.startTimestamp = performance.now();

      const tick = (now) => {
        if (!this.running) return;
        const elapsedMs = now - this.startTimestamp;
        const progress = Math.min(1, elapsedMs / ANIM_DURATION_MS);
        const simTime = progress * this.playerFinishTime;

        this.updateState(simTime, progress, elapsedMs);
        this.render(simTime, progress);

        if (progress < 1) {
          this.rafId = requestAnimationFrame(tick);
        } else {
          // Draw final frame cleanly, hold briefly for dramatic finish impact, then complete
          this.finished = true;
          this.render(this.playerFinishTime, 1);
          this.rafId = setTimeout(() => {
            this.running = false;
            if (this.onComplete) this.onComplete(this.raceResult);
          }, 650);
        }
      };

      this.rafId = requestAnimationFrame(tick);
    }

    skip() {
      if (!this.running) return;
      this.stop();
      this.finished = true;
      // Trigger any unshown contact popups in HUD ticker? No need, go straight to results
      if (this.onComplete) this.onComplete(this.raceResult);
    }

    stop() {
      this.running = false;
      if (this.rafId !== null) {
        cancelAnimationFrame(this.rafId);
        clearTimeout(this.rafId);
        this.rafId = null;
      }
    }

    /**
     * Smooth player distance curve (includes subtle contact surge/stumble and final kick).
     */
    getPlayerDistance(progress) {
      if (progress <= 0) return 0;
      if (progress >= 1) return RACE_DISTANCE;
      // Slight realistic pacing curve: brisk start, steady middle, strong final kick
      const base = progress + 0.015 * Math.sin(progress * Math.PI * 2) - 0.012 * Math.sin(progress * Math.PI);
      return Math.max(0, Math.min(RACE_DISTANCE, base * RACE_DISTANCE));
    }

    getRivalDistance(rival, simTime) {
      const p = Math.min(1, simTime / rival.finishTime);
      if (p <= 0) return 0;
      if (p >= 1) return RACE_DISTANCE;
      const kick = rival.kickBias * Math.sin(p * Math.PI);
      return Math.max(0, Math.min(RACE_DISTANCE, (p + kick) * RACE_DISTANCE));
    }

    updateState(simTime, progress, elapsedMs) {
      const playerDist = this.getPlayerDistance(progress);
      const remaining = Math.max(0, Math.round(RACE_DISTANCE - playerDist));

      // Check contact triggers
      for (const c of this.raceResult.contacts) {
        if (!this.triggeredContacts.has(c.index) && playerDist >= c.distance) {
          this.triggeredContacts.add(c.index);

          const lapFrac = START_LAP_OFFSET + playerDist / LAP_DISTANCE;
          const pt = this.getTrackPoint(lapFrac, 0.16);

          let label;
          let color;
          let bgColor;
          if (c.type === 'boost') {
            label = `⚡ 接触！加速 ${c.delta}秒`;
            color = '#ecfdf5';
            bgColor = '#059669';
          } else if (c.type === 'slow') {
            label = `💥 接触！減速 +${c.delta}秒`;
            color = '#fef2f2';
            bgColor = '#dc2626';
            this.shakeTime = 14;
          } else {
            label = `🛡️ 接触！耐えた ±0秒`;
            color = '#f8fafc';
            bgColor = '#475569';
          }

          this.floatingPopups.push({
            x: pt.x,
            y: pt.y - 18,
            label,
            color,
            bgColor,
            life: 1.0,
            type: c.type,
          });

          this.burstEffects.push({
            x: pt.x,
            y: pt.y,
            radius: 6,
            maxRadius: 42,
            color: c.type === 'boost' ? '#10b981' : c.type === 'slow' ? '#ef4444' : '#94a3b8',
            alpha: 0.95,
          });

          if (this.hud.onContact) {
            this.hud.onContact(c, label);
          }
        }
      }

      // Decay popups and bursts
      for (const p of this.floatingPopups) {
        p.y -= 0.45;
        p.life -= 0.012;
      }
      this.floatingPopups = this.floatingPopups.filter((p) => p.life > 0);

      for (const b of this.burstEffects) {
        b.radius += 1.6;
        b.alpha -= 0.032;
      }
      this.burstEffects = this.burstEffects.filter((b) => b.alpha > 0);

      if (this.shakeTime > 0) this.shakeTime -= 1;

      // Live rank computation
      let ahead = 0;
      for (const rv of this.raceResult.rivals) {
        if (this.getRivalDistance(rv, simTime) > playerDist) {
          ahead++;
        }
      }
      const currentRank = progress >= 1 ? this.raceResult.placement : ahead + 1;

      // Lap label
      let lapLabel = '1周目';
      if (remaining === 0) lapLabel = 'GOAL!!';
      else if (remaining <= 100) lapLabel = 'ラスト100m！';
      else if (remaining <= 400) lapLabel = 'ファイナルラップ';
      else if (remaining <= 800) lapLabel = '3周目';
      else if (remaining <= 1200) lapLabel = '2周目';

      if (this.hud.onTick) {
        this.hud.onTick({
          simTime,
          remaining,
          playerDist,
          lapLabel,
          currentRank,
          totalRunners: this.raceResult.totalRunners,
          progress,
        });
      }
    }

    drawTrackBase(ctx) {
      const { W, H, cx, cy, straightLen, innerRadius, trackWidth, lanes } = this;
      const halfL = straightLen / 2;
      const outerR = innerRadius + trackWidth;

      // Outer stadium apron / apron grass
      const bgGrad = ctx.createLinearGradient(0, 0, 0, H);
      bgGrad.addColorStop(0, '#1e462a');
      bgGrad.addColorStop(1, '#163620');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, W, H);

      // Subtle stadium concrete rim
      ctx.save();
      this.traceOvalPath(ctx, cx, cy, halfL, outerR + 12);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();
      ctx.restore();

      // Tartan Track Surface (Red-brown rubberized track)
      ctx.save();
      this.traceOvalPath(ctx, cx, cy, halfL, outerR);
      const trackGrad = ctx.createRadialGradient(cx, cy, innerRadius, cx, cy, outerR + 140);
      trackGrad.addColorStop(0, '#cb4d33');
      trackGrad.addColorStop(1, '#a93822');
      ctx.fillStyle = trackGrad;
      ctx.fill();
      ctx.restore();

      // White lane divider lines
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.72)';
      ctx.lineWidth = 1.3;
      for (let i = 0; i <= lanes; i++) {
        const r = innerRadius + (trackWidth / lanes) * i;
        this.traceOvalPath(ctx, cx, cy, halfL, r);
        ctx.lineWidth = i === 0 || i === lanes ? 2.4 : 1.1;
        ctx.strokeStyle = i === 0 || i === lanes ? 'rgba(255,255,255,0.92)' : 'rgba(255,255,255,0.55)';
        ctx.stroke();
      }
      ctx.restore();

      // Infield Grass with mowed stripes
      ctx.save();
      this.traceOvalPath(ctx, cx, cy, halfL, innerRadius - 1);
      ctx.clip();
      ctx.fillStyle = '#2f8a48';
      ctx.fillRect(cx - halfL - innerRadius, cy - innerRadius, (halfL + innerRadius) * 2, innerRadius * 2);

      ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
      const stripeW = 34;
      for (let x = cx - halfL - innerRadius; x < cx + halfL + innerRadius; x += stripeW * 2) {
        ctx.fillRect(x, cy - innerRadius, stripeW, innerRadius * 2);
      }

      // Inner decorative field markings
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(cx - 125, cy - 58, 250, 116);
      ctx.beginPath();
      ctx.arc(cx, cy, 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();

      // 1500m Start Line (at p = 0.25 -> top-right backstretch entrance)
      const startPtIn = this.getTrackPoint(START_LAP_OFFSET, 0);
      const startPtOut = this.getTrackPoint(START_LAP_OFFSET, 1);
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 2.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(startPtIn.x, startPtIn.y);
      ctx.lineTo(startPtOut.x, startPtOut.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#fef08a';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('1500m START', startPtOut.x, startPtOut.y - 10);
      ctx.restore();

      // Finish Line (at bottom-right straight end, x = cx + halfL, y from cy + innerRadius to cy + outerR)
      ctx.save();
      const fx = cx + halfL;
      const fy1 = cy + innerRadius;
      const fy2 = cy + outerR;
      const squares = 10;
      const sqH = (fy2 - fy1) / squares;
      for (let i = 0; i < squares; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(fx - 4, fy1 + i * sqH, 4, sqH);
        ctx.fillStyle = i % 2 === 0 ? '#0f172a' : '#ffffff';
        ctx.fillRect(fx, fy1 + i * sqH, 4, sqH);
      }
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('GOAL / FINISH', fx, fy2 + 18);
      ctx.restore();

      // Direction arrow on home stretch
      ctx.save();
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▶ ▶ ▶  HOME STRETCH  ▶ ▶ ▶', cx - 10, cy + innerRadius + trackWidth / 2 + 4);
      ctx.restore();
    }

    traceOvalPath(ctx, cx, cy, halfL, r) {
      ctx.beginPath();
      ctx.moveTo(cx - halfL, cy - r);
      ctx.lineTo(cx + halfL, cy - r);
      ctx.arc(cx + halfL, cy, r, -Math.PI / 2, Math.PI / 2, false);
      ctx.lineTo(cx - halfL, cy + r);
      ctx.arc(cx - halfL, cy, r, Math.PI / 2, (Math.PI * 3) / 2, false);
      ctx.closePath();
    }

    drawInfieldScoreboard(ctx, simTime, remaining, lapLabel) {
      const { cx, cy } = this;
      ctx.save();

      // Scoreboard panel inside the green turf
      const bw = 270;
      const bh = 96;
      const bx = cx - bw / 2;
      const by = cy - bh / 2;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.84)';
      this.roundRect(ctx, bx, by, bw, bh, 12);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Lap pill
      ctx.fillStyle = remaining <= 400 ? '#f59e0b' : '#38bdf8';
      ctx.font = 'bold 12px "Noto Sans JP", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lapLabel, cx, by + 22);

      // Live stopwatch
      const formatted = window.TrackEngine
        ? window.TrackEngine.formatTimeJapanese(simTime)
        : simTime.toFixed(2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 26px "JetBrains Mono", "Consolas", monospace';
      ctx.fillText(formatted, cx, by + 56);

      // Remaining distance
      ctx.fillStyle = remaining <= 100 ? '#fca5a5' : '#cbd5e1';
      ctx.font = 'bold 13px "Noto Sans JP", sans-serif';
      ctx.fillText(remaining === 0 ? 'FINISH!' : `残り ${remaining}m`, cx, by + 81);

      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    render(simTime, progress) {
      const ctx = this.ctx;
      ctx.save();

      // Subtle shake on slow contact
      if (this.shakeTime > 0) {
        const mag = (this.shakeTime / 14) * 3.5;
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      this.drawTrackBase(ctx);

      const playerDist = this.getPlayerDistance(progress);
      const remaining = Math.max(0, Math.round(RACE_DISTANCE - playerDist));
      let lapLabel = '1周目（3周と4分の3）';
      if (remaining === 0) lapLabel = '🏁 GOAL!!';
      else if (remaining <= 100) lapLabel = '🔥 ラスト100m！';
      else if (remaining <= 400) lapLabel = '🔔 ファイナルラップ（残り1周）';
      else if (remaining <= 800) lapLabel = '3周目';
      else if (remaining <= 1200) lapLabel = '2周目';

      this.drawInfieldScoreboard(ctx, simTime, remaining, lapLabel);

      // Draw burst effects
      for (const b of this.burstEffects) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(b.x, b.y, b.radius, 0, Math.PI * 2);
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = Math.max(0, b.alpha);
        ctx.lineWidth = 3.5;
        ctx.stroke();
        ctx.restore();
      }

      // Draw rival runners first
      for (const rv of this.raceResult.rivals) {
        const dist = this.getRivalDistance(rv, simTime);
        const lapFrac = START_LAP_OFFSET + dist / LAP_DISTANCE;
        const pt = this.getTrackPoint(lapFrac, rv.laneOffset);

        ctx.save();
        // Drop shadow
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.beginPath();
        ctx.ellipse(pt.x, pt.y + 5, 7, 3.5, 0, 0, Math.PI * 2);
        ctx.fill();

        // Runner dot
        ctx.fillStyle = rv.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.restore();
      }

      // Draw player runner on top (bright gold with pulsing halo + YOU tag)
      const pLapFrac = START_LAP_OFFSET + playerDist / LAP_DISTANCE;
      const pPt = this.getTrackPoint(pLapFrac, 0.14);

      ctx.save();
      // Pulsing outer ring
      const pulse = 13 + Math.sin(performance.now() * 0.015) * 2.5;
      ctx.beginPath();
      ctx.arc(pPt.x, pPt.y, pulse, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.32)';
      ctx.fill();

      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(pPt.x, pPt.y + 6, 9, 4.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Player body
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(pPt.x, pPt.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      // Inner star dot
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(pPt.x - 2.5, pPt.y - 2.5, 2.5, 0, Math.PI * 2);
      ctx.fill();

      // "自選手" label pill
      ctx.font = 'bold 11px "Noto Sans JP", sans-serif';
      const tag = 'YOU';
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillStyle = '#0f172a';
      this.roundRect(ctx, pPt.x - tw / 2, pPt.y - 28, tw, 16, 4);
      ctx.fill();
      ctx.fillStyle = '#fde047';
      ctx.textAlign = 'center';
      ctx.fillText(tag, pPt.x, pPt.y - 16);
      ctx.restore();

      // Draw floating contact popups on top of everything
      for (const pop of this.floatingPopups) {
        ctx.save();
        ctx.globalAlpha = Math.min(1, pop.life * 1.6);
        ctx.font = 'bold 13px "Noto Sans JP", sans-serif';
        const textW = ctx.measureText(pop.label).width;
        const pw = textW + 18;
        const ph = 26;
        // Clamp popup inside canvas bounds
        const px = Math.max(10, Math.min(this.W - pw - 10, pop.x - pw / 2));
        const py = Math.max(10, Math.min(this.H - ph - 10, pop.y - ph));

        ctx.fillStyle = pop.bgColor;
        this.roundRect(ctx, px, py, pw, ph, 13);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.85)';
        ctx.lineWidth = 1.5;
        ctx.stroke();

        ctx.fillStyle = pop.color;
        ctx.textAlign = 'center';
        ctx.fillText(pop.label, px + pw / 2, py + 17);
        ctx.restore();
      }

      ctx.restore();
    }
  }

  root.TrackRaceAnimator = TrackRaceAnimator;
})(typeof self !== 'undefined' ? self : this);
