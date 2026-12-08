// Broadcast HUD, pre-match club/formation setup, pause tactics menu, and full-time match statistics summary.

import { CLUBS, DIFFICULTIES, DURATIONS, FORMATIONS, MENTALITIES } from './config.js';

export class MatchHud {
  constructor(match, callbacks = {}) {
    this.match = match;
    this.callbacks = callbacks;

    this.selectedHome = match.homeClub.id;
    this.selectedAway = match.awayClub.id;
    this.selectedFormation = match.homeFormation;
    this.selectedDifficulty = match.difficulty;
    this.selectedDuration = match.realDurationSec;

    this.el = {
      scorebug: document.getElementById('scorebug'),
      homeCrest: document.getElementById('home-crest'),
      homeCode: document.getElementById('home-code'),
      homeScore: document.getElementById('home-score'),
      awayCrest: document.getElementById('away-crest'),
      awayCode: document.getElementById('away-code'),
      awayScore: document.getElementById('away-score'),
      matchHalf: document.getElementById('match-half'),
      matchClock: document.getElementById('match-clock'),
      stoppageBadge: document.getElementById('stoppage-badge'),
      mentalityPill: document.getElementById('mentality-pill'),
      btnMute: document.getElementById('btn-mute'),
      btnPause: document.getElementById('btn-pause'),
      commentaryBar: document.getElementById('commentary-bar'),

      eventBanner: document.getElementById('event-banner'),
      eventKicker: document.getElementById('event-kicker'),
      eventTitle: document.getElementById('event-title'),
      eventSub: document.getElementById('event-sub'),

      bottomHud: document.getElementById('bottom-hud'),
      activeNum: document.getElementById('active-num'),
      activeName: document.getElementById('active-name'),
      activeRole: document.getElementById('active-role'),
      staminaFill: document.getElementById('stamina-fill'),
      chargeFill: document.getElementById('charge-fill'),
      possHomeLabel: document.getElementById('poss-home-label'),
      possAwayLabel: document.getElementById('poss-away-label'),
      possHomeBar: document.getElementById('poss-home-bar'),
      shotsHomeLabel: document.getElementById('shots-home-label'),
      shotsAwayLabel: document.getElementById('shots-away-label'),

      titleOverlay: document.getElementById('title-overlay'),
      homeClubList: document.getElementById('home-club-list'),
      awayClubList: document.getElementById('away-club-list'),
      formationPicker: document.getElementById('formation-picker'),
      difficultyPicker: document.getElementById('difficulty-picker'),
      durationPicker: document.getElementById('duration-picker'),
      btnKickoff: document.getElementById('btn-kickoff'),
      btnDemo: document.getElementById('btn-demo'),

      pauseOverlay: document.getElementById('pause-overlay'),
      pauseMentalityPicker: document.getElementById('pause-mentality-picker'),
      btnResume: document.getElementById('btn-resume'),
      btnRestart: document.getElementById('btn-restart'),
      btnQuit: document.getElementById('btn-quit'),

      fulltimeOverlay: document.getElementById('fulltime-overlay'),
      ftBadge: document.getElementById('ft-badge'),
      ftHomeCrest: document.getElementById('ft-home-crest'),
      ftHomeName: document.getElementById('ft-home-name'),
      ftHomeScore: document.getElementById('ft-home-score'),
      ftAwayCrest: document.getElementById('ft-away-crest'),
      ftAwayName: document.getElementById('ft-away-name'),
      ftAwayScore: document.getElementById('ft-away-score'),
      ftVerdict: document.getElementById('ft-verdict'),
      ftStatsRows: document.getElementById('ft-stats-rows'),
      ftTimeline: document.getElementById('ft-timeline'),
      ftMotm: document.getElementById('ft-motm'),
      btnGoldenGoal: document.getElementById('btn-golden-goal'),
      btnRematch: document.getElementById('btn-rematch'),
      btnNewMatch: document.getElementById('btn-new-match'),
    };

    this.lastFulltimeRendered = false;
    this.#renderSetupSelectors();
    this.#bindButtons();
  }

  sync(input, muted) {
    const m = this.match;
    const isPlayingHud = m.phase !== 'title' && m.phase !== 'fulltime';

    this.el.scorebug.classList.toggle('hidden', !isPlayingHud);
    this.el.commentaryBar.classList.toggle('hidden', !isPlayingHud || !m.commentary);
    this.el.bottomHud.classList.toggle('hidden', !isPlayingHud);
    this.el.titleOverlay.classList.toggle('hidden', m.phase !== 'title');
    this.el.pauseOverlay.classList.toggle('hidden', !m.paused);
    this.el.fulltimeOverlay.classList.toggle('hidden', m.phase !== 'fulltime');

    this.el.btnMute.textContent = muted ? 'SFX OFF' : 'SFX ON';

    if (isPlayingHud) {
      this.#syncScorebug();
      this.el.commentaryBar.textContent = m.commentary || '';
      this.#syncBottomHud(input);
      this.#syncBanner();
    } else {
      this.el.eventBanner.classList.add('hidden');
    }

    if (m.phase === 'fulltime') {
      if (!this.lastFulltimeRendered) {
        this.#renderFulltimeSummary();
        this.lastFulltimeRendered = true;
      }
    } else {
      this.lastFulltimeRendered = false;
    }
  }

  #syncScorebug() {
    const m = this.match;
    this.#styleCrest(this.el.homeCrest, m.homeClub);
    this.#styleCrest(this.el.awayCrest, m.awayClub);
    this.el.homeCode.textContent = m.homeClub.code;
    this.el.awayCode.textContent = m.awayClub.code;
    this.el.homeScore.textContent = String(m.score.home);
    this.el.awayScore.textContent = String(m.score.away);
    this.el.matchHalf.textContent = m.half === 1 ? '1ST' : m.half === 2 ? '2ND' : 'ET';
    this.el.matchClock.textContent = m.getFormattedClock();

    if (m.stoppageAddedMin > 0) {
      this.el.stoppageBadge.textContent = `+${m.stoppageAddedMin}'`;
      this.el.stoppageBadge.classList.remove('hidden');
    } else {
      this.el.stoppageBadge.classList.add('hidden');
    }

    const ment = MENTALITIES[m.homeMentality] ?? MENTALITIES.balanced;
    this.el.mentalityPill.textContent = ment.label;
  }

  #syncBottomHud(input) {
    const m = this.match;
    const active = m.getActivePlayer();
    if (active) {
      this.el.activeNum.textContent = `#${active.num}`;
      this.el.activeName.textContent = active.name.toUpperCase();
      this.el.activeRole.textContent = active.role;
      const stam = Math.round(active.stamina);
      this.el.staminaFill.style.width = `${stam}%`;
      this.el.staminaFill.style.background = stam > 45
        ? 'linear-gradient(90deg, #10b981, #34d399)'
        : stam > 22
          ? 'linear-gradient(90deg, #d97706, #f5b700)'
          : 'linear-gradient(90deg, #dc2626, #f87171)';

      const chargePct = input
        ? Math.round(Math.max(input.shotCharge, input.passCharge) * 100)
        : 0;
      this.el.chargeFill.style.width = `${chargePct}%`;
    }

    const totalPoss = m.stats.home.possessionSec + m.stats.away.possessionSec;
    const homePct = Math.round((m.stats.home.possessionSec / Math.max(0.01, totalPoss)) * 100);
    const awayPct = 100 - homePct;
    this.el.possHomeLabel.textContent = `${m.homeClub.code} ${homePct}%`;
    this.el.possAwayLabel.textContent = `${awayPct}% ${m.awayClub.code}`;
    this.el.possHomeBar.style.width = `${homePct}%`;
    this.el.possHomeBar.style.background = m.homeClub.primary;
    this.el.shotsHomeLabel.textContent = `Shots: ${m.stats.home.shots} (${m.stats.home.shotsOnTarget})`;
    this.el.shotsAwayLabel.textContent = `Shots: ${m.stats.away.shots} (${m.stats.away.shotsOnTarget})`;
  }

  #syncBanner() {
    const b = this.match.banner;
    if (!b) {
      this.el.eventBanner.classList.add('hidden');
      return;
    }
    this.el.eventBanner.classList.remove('hidden');
    this.el.eventBanner.style.borderColor = b.accent || '#f5b700';
    this.el.eventKicker.textContent = b.kicker;
    this.el.eventTitle.textContent = b.title;
    this.el.eventSub.textContent = b.sub;
  }

  #renderFulltimeSummary() {
    const m = this.match;
    this.#styleCrest(this.el.ftHomeCrest, m.homeClub);
    this.#styleCrest(this.el.ftAwayCrest, m.awayClub);
    this.el.ftHomeName.textContent = m.homeClub.name.toUpperCase();
    this.el.ftAwayName.textContent = m.awayClub.name.toUpperCase();
    this.el.ftHomeScore.textContent = String(m.score.home);
    this.el.ftAwayScore.textContent = String(m.score.away);
    this.el.ftBadge.textContent = `FULL TIME · ${m.getFormattedClock()} · ESTADIO AURALIS`;

    if (m.score.home > m.score.away) {
      this.el.ftVerdict.textContent = `${m.homeClub.name.toUpperCase()} VICTORY`;
      this.el.ftVerdict.style.color = '#34d399';
      this.el.btnGoldenGoal?.classList.add('hidden');
    } else if (m.score.away > m.score.home) {
      this.el.ftVerdict.textContent = `${m.awayClub.name.toUpperCase()} VICTORY`;
      this.el.ftVerdict.style.color = '#f87171';
      this.el.btnGoldenGoal?.classList.add('hidden');
    } else {
      this.el.ftVerdict.textContent = 'HONORS EVEN · FULL-TIME DRAW';
      this.el.ftVerdict.style.color = '#f5b700';
      this.el.btnGoldenGoal?.classList.toggle('hidden', m.isGoldenGoal);
    }

    const totalPoss = Math.max(0.01, m.stats.home.possessionSec + m.stats.away.possessionSec);
    const homePoss = Math.round((m.stats.home.possessionSec / totalPoss) * 100);
    const awayPoss = 100 - homePoss;
    const homePassAcc = m.stats.home.passesAttempted > 0
      ? Math.round((m.stats.home.passesCompleted / m.stats.home.passesAttempted) * 100)
      : 82;
    const awayPassAcc = m.stats.away.passesAttempted > 0
      ? Math.round((m.stats.away.passesCompleted / m.stats.away.passesAttempted) * 100)
      : 78;

    const rows = [
      { label: 'Possession', h: `${homePoss}%`, a: `${awayPoss}%`, hv: homePoss, av: awayPoss },
      { label: 'Shots (On Target)', h: `${m.stats.home.shots} (${m.stats.home.shotsOnTarget})`, a: `${m.stats.away.shots} (${m.stats.away.shotsOnTarget})`, hv: m.stats.home.shots, av: m.stats.away.shots },
      { label: 'Expected Goals (xG)', h: m.stats.home.xg.toFixed(2), a: m.stats.away.xg.toFixed(2), hv: m.stats.home.xg, av: m.stats.away.xg },
      { label: 'Pass Accuracy', h: `${homePassAcc}%`, a: `${awayPassAcc}%`, hv: homePassAcc, av: awayPassAcc },
      { label: 'Presses & Tackles Won', h: `${m.stats.home.tacklesWon} / ${m.stats.home.presses}`, a: `${m.stats.away.tacklesWon} / ${m.stats.away.presses}`, hv: m.stats.home.tacklesWon, av: m.stats.away.tacklesWon },
    ];

    this.el.ftStatsRows.innerHTML = rows.map((row) => {
      const sum = Math.max(0.01, row.hv + row.av);
      const hp = Math.round((row.hv / sum) * 100);
      return `
        <div class="stat-row">
          <div class="stat-row-top">
            <span>${row.h}</span>
            <span class="stat-label">${row.label}</span>
            <span>${row.a}</span>
          </div>
          <div class="stat-bar-split">
            <div class="stat-bar-home" style="width:${hp}%; background:${m.homeClub.primary}"></div>
            <div class="stat-bar-away" style="width:${100 - hp}%; background:${m.awayClub.primary}"></div>
          </div>
        </div>
      `;
    }).join('');

    if (m.goals.length === 0) {
      this.el.ftTimeline.innerHTML = '<div class="timeline-item"><span>No goals scored — tactical stalemate</span></div>';
    } else {
      this.el.ftTimeline.innerHTML = m.goals.map((g) => `
        <div class="timeline-item">
          <div><span class="timeline-min">${g.minute}'</span><strong>${g.scorerName}</strong> (${g.clubCode})</div>
          <span style="color:#9eb0c8;font-size:11px;">${g.detail}</span>
        </div>
      `).join('');
    }

    const motm = m.getManOfTheMatch();
    this.el.ftMotm.innerHTML = `
      <strong>MAN OF THE MATCH · RATING ${motm.rating}</strong>
      <div>#${motm.player.num} ${motm.player.name} (${motm.club.name}) · ${motm.player.goals}G · ${motm.player.passes} Passes · ${motm.player.tackles} Tackles</div>
    `;
  }

  #renderSetupSelectors() {
    const renderClubButtons = (container, currentId, onPick) => {
      container.innerHTML = '';
      for (const club of CLUBS) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `club-btn${club.id === currentId ? ' selected' : ''}`;
        btn.innerHTML = `
          <span class="club-swatch" style="background:linear-gradient(135deg, ${club.primary} 55%, ${club.secondary} 55%)"></span>
          <span class="club-info">
            <span class="club-name">${club.name} (${club.code})</span>
            <span class="club-style">${club.style}</span>
          </span>
        `;
        btn.addEventListener('click', () => {
          onPick(club.id);
          this.#renderSetupSelectors();
          this.match.configure({ homeClubId: this.selectedHome, awayClubId: this.selectedAway });
          this.match.buildSquads();
          this.match.arrangeKickoff('home');
        });
        container.appendChild(btn);
      }
    };

    renderClubButtons(this.el.homeClubList, this.selectedHome, (id) => {
      this.selectedHome = id;
      if (this.selectedAway === id) {
        this.selectedAway = CLUBS.find((c) => c.id !== id).id;
      }
    });
    renderClubButtons(this.el.awayClubList, this.selectedAway, (id) => {
      this.selectedAway = id;
      if (this.selectedHome === id) {
        this.selectedHome = CLUBS.find((c) => c.id !== id).id;
      }
    });

    const renderPills = (container, items, selectedId, onPick) => {
      container.innerHTML = '';
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `pill-btn${item.id === selectedId ? ' selected' : ''}`;
        btn.textContent = item.label;
        btn.addEventListener('click', () => {
          onPick(item.id);
          this.#renderSetupSelectors();
        });
        container.appendChild(btn);
      }
    };

    renderPills(this.el.formationPicker, Object.values(FORMATIONS), this.selectedFormation, (id) => {
      this.selectedFormation = id;
    });
    renderPills(this.el.difficultyPicker, Object.values(DIFFICULTIES), this.selectedDifficulty, (id) => {
      this.selectedDifficulty = id;
    });
    renderPills(this.el.durationPicker, DURATIONS, this.selectedDuration, (id) => {
      this.selectedDuration = id;
    });
    renderPills(this.el.pauseMentalityPicker, Object.values(MENTALITIES), this.match.homeMentality, (id) => {
      this.match.setMentality(id);
      this.#renderSetupSelectors();
    });
  }

  #styleCrest(node, club) {
    node.style.background = `linear-gradient(135deg, ${club.primary} 55%, ${club.secondary} 55%)`;
    node.style.color = '#ffffff';
    node.textContent = club.code[0];
  }

  #bindButtons() {
    this.el.btnKickoff.addEventListener('click', () => {
      this.callbacks.onStartMatch?.({
        homeClubId: this.selectedHome,
        awayClubId: this.selectedAway,
        formation: this.selectedFormation,
        difficulty: this.selectedDifficulty,
        durationSec: this.selectedDuration,
        spectateAI: false,
      });
    });

    this.el.btnDemo.addEventListener('click', () => {
      this.callbacks.onStartMatch?.({
        homeClubId: this.selectedHome,
        awayClubId: this.selectedAway,
        formation: this.selectedFormation,
        difficulty: this.selectedDifficulty,
        durationSec: this.selectedDuration,
        spectateAI: true,
      });
    });

    this.el.btnMute.addEventListener('click', () => this.callbacks.onMuteToggle?.());
    this.el.btnPause.addEventListener('click', () => this.callbacks.onPauseToggle?.());
    this.el.btnResume.addEventListener('click', () => this.callbacks.onPauseToggle?.());
    this.el.btnRestart.addEventListener('click', () => {
      this.callbacks.onStartMatch?.({
        homeClubId: this.selectedHome,
        awayClubId: this.selectedAway,
        formation: this.selectedFormation,
        difficulty: this.selectedDifficulty,
        durationSec: this.selectedDuration,
        spectateAI: this.match.spectateAI,
      });
    });
    this.el.btnQuit.addEventListener('click', () => {
      this.match.paused = false;
      this.match.phase = 'title';
      this.match.banner = null;
    });

    this.el.btnGoldenGoal?.addEventListener('click', () => {
      this.callbacks.onGoldenGoal?.();
    });

    this.el.btnRematch.addEventListener('click', () => {
      this.callbacks.onStartMatch?.({
        homeClubId: this.selectedHome,
        awayClubId: this.selectedAway,
        formation: this.selectedFormation,
        difficulty: this.selectedDifficulty,
        durationSec: this.selectedDuration,
        spectateAI: false,
      });
    });

    this.el.btnNewMatch.addEventListener('click', () => {
      this.match.phase = 'title';
      this.match.banner = null;
    });
  }
}
