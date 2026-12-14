(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  class UIManager {
    constructor(game) {
      this.game = game;
      this.activeSkillStaffId = null;
      this.bindStaticEvents();
      document.documentElement.classList.toggle('reduced-motion', game.viewSettings.reducedMotion);
    }

    bindStaticEvents() {
      const $ = (id) => document.getElementById(id);

      // Title screen
      $('btn-resume').addEventListener('click', () => {
        this.game.sound.playClick();
        this.resumeFromMenu();
      });
      $('btn-new-game').addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.startNewGame();
      });
      $('btn-continue').addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.loadGame();
      });

      // Top HUD controls
      $('btn-tables-dec').addEventListener('click', () => {
        this.game.setActiveTables(this.game.activeTables - 1);
      });
      $('btn-tables-inc').addEventListener('click', () => {
        this.game.setActiveTables(this.game.activeTables + 1);
      });
      $('btn-market').addEventListener('click', () => {
        this.openMarketModal();
      });
      $('market-alert-btn').addEventListener('click', () => {
        this.openMarketModal();
      });
      $('btn-close-market').addEventListener('click', () => {
        this.closeMarketModal();
      });
      $('btn-market-buy-missing').addEventListener('click', () => {
        const staffId = $('market-staff-select').value;
        const missing = this.game.getMissingIngredients();
        if (!missing.length) {
          this.toast('Nenhum ingrediente está faltando no momento!', 'info');
          return;
        }
        const items = missing.map((ing) => ({ ingredient: ing, qty: 5 }));
        if (this.game.sendStaffToMarket(staffId, items)) {
          this.closeMarketModal();
        }
      });
      $('btn-camera').addEventListener('click', () => {
        this.game.cycleCameraMode();
      });
      $('operation-alert-list').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-operation-id]');
        if (button) this.game.focusOperation(button.dataset.operationId);
      });
      $('btn-speed').addEventListener('click', () => {
        this.game.cycleSpeed();
      });
      $('btn-pause').addEventListener('click', () => {
        this.game.togglePause();
      });
      $('btn-sound').addEventListener('click', () => {
        this.game.sound.enabled = !this.game.sound.enabled;
        $('btn-sound').textContent = this.game.sound.enabled ? '🔊' : '🔇';
      });
      $('btn-menu').addEventListener('click', () => {
        this.game.sound.playClick();
        this.showTitleScreen();
      });
      $('btn-view-settings').addEventListener('click', () => this.openViewSettings());
      $('btn-title-view-settings').addEventListener('click', () => this.openViewSettings());
      $('view-settings').addEventListener('input', () => this.updateViewSettings());
      $('view-settings').addEventListener('close', () => {
        this.game.paused = this.settingsPreviousPause;
        this.updateTopHud();
      });

      // Pre-shift modal tabs
      document.querySelectorAll('.tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
          document.querySelectorAll('.tab-panel').forEach((p) => p.classList.add('hidden'));
          btn.classList.add('active');
          const panel = document.getElementById(btn.dataset.tab);
          if (panel) panel.classList.remove('hidden');
          if (btn.dataset.tab === 'tab-business') this.renderBusinessTab();
          if (btn.dataset.tab === 'tab-schedule') this.renderScheduleTab();
        });
      });

      $('btn-open-shop').addEventListener('click', () => {
        this.game.startShift();
      });
      $('schedule-closing-policy').addEventListener('change', (event) => {
        if (this.game.phase !== 'preshift') return;
        this.game.business.closingPolicy = event.target.value === 'peak' ? 'peak' : 'full';
        this.game.saveGame();
        this.renderScheduleTab();
      });
      $('schedule-owner-on-peak').addEventListener('change', (event) => {
        if (this.game.phase !== 'preshift') return;
        this.game.business.ownerOnPeak = event.target.checked;
        this.game.saveGame();
      });
      $('business-panel').addEventListener('click', (event) => {
        const button = event.target.closest('button[data-business]');
        if (!button) return;
        const { business, value } = button.dataset;
        const amount = $('business-bank-amount').value;
        const message = this.game.changeBusiness(business, value ?? amount);
        $('business-message').textContent = message || 'Alteração aplicada.';
        this.renderBusinessTab();
        this.renderOverviewTab();
        this.updateTopHud();
        this.renderStaffBar();
      });
      $('business-panel').addEventListener('change', (event) => {
        if (event.target.id !== 'business-overtime' || this.game.phase !== 'preshift') return;
        this.game.business.extraCoverage = event.target.checked;
        this.game.saveGame();
        this.renderScheduleTab();
      });
      $('business-panel').addEventListener('submit', (event) => {
        if (event.target.id !== 'business-owner-form') return;
        event.preventDefault();
        const g = this.game;
        if (g.phase !== 'preshift') return;
        const values = new FormData(event.target);
        const data = DoceTurno.BUSINESS;
        g.owner.name = String(values.get('name') || '').replace(/[^\p{L}\p{N} .'-]/gu, '').trim().slice(0, 24) || 'Dono da loja';
        if (data.ownerSkin.includes(values.get('skin'))) g.owner.skinColor = values.get('skin');
        if (data.ownerHair.includes(values.get('hair'))) g.owner.hairColor = values.get('hair');
        g.owner.ownerScheduled = values.has('scheduled');
        g.owner.resetForNewShift(g.staff.indexOf(g.owner), g.dayInfo);
        g.saveGame();
        $('business-message').textContent = 'Perfil do dono salvo.';
        this.renderBusinessTab();
        this.renderScheduleTab();
        this.renderHRTab();
        this.renderStaffBar();
      });

      $('btn-buy-recommended').addEventListener('click', () => {
        this.game.buyRecommendedStock();
      });

      // Post-shift
      $('btn-next-day').addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.advanceToNextMorning();
      });

      // Skill tree
      $('btn-close-skills').addEventListener('click', () => {
        this.closeSkillModal();
      });

      // Game over
      $('btn-restart-gameover').addEventListener('click', () => {
        this.game.sound.playClick();
        this.game.startNewGame();
      });
    }

    openViewSettings() {
      const dialog = document.getElementById('view-settings');
      if (dialog.open) return;
      const g = this.game;
      this.settingsPreviousPause = g.paused;
      g.paused = true;
      g.clearMovement();
      g.releasePossession();
      document.getElementById('view-sensitivity').value = g.viewSettings.sensitivity;
      document.getElementById('view-fov').value = g.viewSettings.fieldOfView;
      document.getElementById('effects-volume').value = g.viewSettings.effectsVolume;
      document.getElementById('ambience-volume').value = g.viewSettings.ambienceVolume;
      document.getElementById('view-camera-bob').checked = g.viewSettings.cameraBob;
      document.getElementById('view-reduced-motion').checked = g.viewSettings.reducedMotion;
      this.renderViewSettings();
      dialog.showModal();
      this.updateTopHud();
    }

    updateViewSettings() {
      const settings = this.game.viewSettings;
      settings.sensitivity = Number(document.getElementById('view-sensitivity').value);
      settings.fieldOfView = Number(document.getElementById('view-fov').value);
      settings.effectsVolume = Number(document.getElementById('effects-volume').value);
      settings.ambienceVolume = Number(document.getElementById('ambience-volume').value);
      settings.cameraBob = document.getElementById('view-camera-bob').checked;
      settings.reducedMotion = document.getElementById('view-reduced-motion').checked;
      document.documentElement.classList.toggle('reduced-motion', settings.reducedMotion);
      this.renderViewSettings();
      this.game.saveViewSettings();
    }

    renderViewSettings() {
      const settings = this.game.viewSettings;
      document.getElementById('view-sensitivity-value').value = `${settings.sensitivity}%`;
      document.getElementById('view-fov-value').value = `${settings.fieldOfView}°`;
      document.getElementById('effects-volume-value').value = `${settings.effectsVolume}%`;
      document.getElementById('ambience-volume-value').value = `${settings.ambienceVolume}%`;
      document.getElementById('view-camera-bob').disabled = settings.reducedMotion;
    }

    toast(message, type) {
      const container = document.getElementById('toast-container');
      if (!container) return;
      const el = document.createElement('div');
      el.className = 'toast ' + (type || 'info');
      el.textContent = message;
      container.appendChild(el);
      setTimeout(() => {
        el.style.opacity = '0';
        el.style.transition = 'opacity 0.25s';
        setTimeout(() => el.remove(), 260);
      }, 3200);
    }

    showTitleScreen() {
      const hasActiveGame = this.game.phase !== 'title' && this.game.phase !== 'gameover';
      this.wasPausedBeforeMenu = this.game.paused;
      this.game.releasePossession();
      this.game.paused = true;

      document.getElementById('screen-title').classList.remove('hidden');

      const btnResume = document.getElementById('btn-resume');
      btnResume.classList.toggle('hidden', !hasActiveGame);

      const saved = this.game.peekSave();
      const btnCont = document.getElementById('btn-continue');
      const preview = document.getElementById('save-preview');
      if (saved) {
        btnCont.classList.remove('hidden');
        btnCont.classList.toggle('btn-primary', !hasActiveGame);
        btnCont.classList.toggle('btn-secondary', hasActiveGame);
        preview.classList.remove('hidden');
        preview.textContent = `Jogo salvo: Dia ${saved.totalDay} • ${DoceTurno.formatMoney(saved.money)} • Reputação ${Math.round(saved.reputation)} ★ • ${saved.staff.length} funcionário(s)`;
      } else {
        btnCont.classList.add('hidden');
        preview.classList.add('hidden');
      }
      this.updateTopHud();
    }

    resumeFromMenu() {
      this.hideTitleScreen();
      if (this.game.phase === 'shift') {
        this.game.paused = false;
      } else {
        this.game.paused = !!this.wasPausedBeforeMenu;
      }
      this.updateTopHud();
    }

    hideTitleScreen() {
      document.getElementById('screen-title').classList.add('hidden');
    }

    updateTopHud() {
      const g = this.game;
      const d = g.dayInfo;
      if (!d) return;
      const remaining = g.phase === 'shift' ? (g.getOperatingHours().close - g.getCurrentGameHour()) / g.gameHoursPerSecond() : Infinity;
      const shiftLabel = g.closing ? `Portas fechadas · ${g.getPendingCustomers().length} em atendimento` :
        remaining <= DoceTurno.CONSTANTS.LAST_ROUND_SECONDS ? 'Últimos pedidos' : 'Loja aberta';

      document.getElementById('hud-phase-label').textContent =
        g.phase === 'preshift' ? 'Pré-Expediente' :
        g.phase === 'shift' ? (g.paused ? 'Pausado' : shiftLabel) :
        g.phase === 'postshift' ? 'Fechamento' : 'Confeitaria';

      document.getElementById('hud-date').textContent = d.formattedDate;
      document.getElementById('hud-weekday').textContent = d.weekdayShort;
      document.getElementById('hud-weather').textContent = d.weather.label;
      document.getElementById('hud-clock').textContent = g.getFormattedClock();
      document.getElementById('hud-money').textContent = DoceTurno.formatMoney(g.money);

      const rep = Math.round(g.reputation);
      document.getElementById('hud-rep-val').textContent = `${rep} ★`;
      document.getElementById('hud-rep-bar').style.width = `${DoceTurno.clamp(rep, 0, 100)}%`;

      const badge = document.getElementById('hud-event-badge');
      badge.className = 'event-badge ' + d.eventType;
      badge.textContent = d.eventLabel;

      const camBtn = document.getElementById('btn-camera');
      if (camBtn && g.camera) {
        const camLabels = { auto: '🎥 Auto', follow: '🎥 Perto', overview: '🎥 Mapa' };
        camBtn.textContent = camLabels[g.camera.mode] || '🎥 Auto';
      }

      document.getElementById('btn-speed').textContent = g.timeScale + 'x';
      const pauseBtn = document.getElementById('btn-pause');
      pauseBtn.textContent = g.paused ? '▶' : '⏸';
      pauseBtn.classList.toggle('active', g.paused && g.phase === 'shift');

      // Controle de mesas ativas no HUD
      const tablesVal = document.getElementById('hud-tables-val');
      if (tablesVal) {
        tablesVal.textContent = `🪑 ${g.activeTables}/${g.business.tables}`;
        document.getElementById('btn-tables-dec').disabled = g.phase !== 'preshift' || g.activeTables <= 1;
        document.getElementById('btn-tables-inc').disabled = g.phase !== 'preshift' || g.activeTables >= g.business.tables;
      }

      // Botão de Mercado e Alerta de Falta de Ingredientes
      const marketBtn = document.getElementById('btn-market');
      const alertBtn = document.getElementById('market-alert-btn');
      const missing = g.phase === 'shift' ? g.getMissingIngredients() : [];
      if (marketBtn) {
        marketBtn.classList.toggle('hidden', g.phase !== 'shift');
        marketBtn.classList.toggle('active', missing.length > 0);
      }
      if (alertBtn) {
        alertBtn.classList.toggle('hidden', g.phase !== 'shift' || missing.length === 0);
        if (missing.length > 0) {
          const icons = missing.slice(0, 4).map((k) => DoceTurno.CONSTANTS.INGREDIENTS[k].icon).join(' ');
          alertBtn.textContent = `⚠️ Falta ${icons}! Enviar ao Mercado 🛒`;
        }
      }

      // Control hint bar
      const hint = document.getElementById('control-hint');
      const controlText = document.getElementById('control-hint-text');
      const trainingHint = document.getElementById('training-hint');
      const possessed = g.getPossessedStaff();
      const manualHint = g.phase === 'shift' && possessed
        ? `Controlando ${possessed.name} · WASD para andar · ${g.getFirstPersonStaff() ? 'Mouse para olhar · ' : ''}E para interagir · Esc para voltar`
        : '';
      const tutorial = g.phase === 'shift' && d.isTrainingDay ? this.getTrainingHint() : '';
      hint.classList.toggle('hidden', !manualHint && !tutorial);
      if (controlText.textContent !== manualHint) controlText.textContent = manualHint;
      if (trainingHint.textContent !== tutorial) trainingHint.textContent = tutorial;
      this.renderOperationAlerts();
    }

    renderOperationAlerts() {
      const g = this.game;
      const alerts = g.getFirstPersonStaff() ? [] : g.getOperationAlerts();
      const panel = document.getElementById('operation-alerts');
      panel.classList.toggle('hidden', !alerts.length);
      const list = document.getElementById('operation-alert-list');
      const items = alerts.map(({ id, text }) => ({ id, text }));
      const signature = JSON.stringify(items);
      if (list.dataset.signature !== signature) {
        list.dataset.signature = signature;
        list.replaceChildren(...items.map(({ id, text }) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'icon-btn';
          button.dataset.operationId = id;
          button.textContent = text;
          return button;
        }));
      }
      const focusedId = g.getOperationFocus()?.id;
      for (const button of list.children) {
        button.setAttribute('aria-pressed', String(button.dataset.operationId === focusedId));
      }
    }

    showFirstPerson(active) {
      document.getElementById('first-person-hud').classList.toggle('hidden', !active);
      document.getElementById('game-canvas').classList.toggle('hidden', active);
    }

    updateFirstPersonAction(staff, target) {
      const hint = document.getElementById('first-person-action');
      const location = document.getElementById('first-person-location');
      const zone = this.game.map.zones.find((area) =>
        staff.x >= area.x && staff.x < area.x + area.w && staff.y >= area.y && staff.y < area.y + area.h);
      const carried = staff.carrying.map((item) => {
        if (item.kind === 'crate') return DoceTurno.CONSTANTS.INGREDIENTS[item.ingredient].name;
        const recipe = DoceTurno.CONSTANTS.RECIPES[item.recipeId];
        if (item.kind === 'partial') return `${recipe.short} · ${recipe.steps[item.stepIdx].label}`;
        const customer = this.game.customers.find((person) => person.orderId === item.orderId);
        const seat = this.game.map.getStation(customer?.seatId);
        return seat ? `${recipe.short} para ${seat.label}` : recipe.name;
      });
      const focus = this.game.getOperationFocus();
      const markedStation = this.game.getGuidanceStation(staff);
      const deliveryAlreadyShown = staff.carrying[0]?.kind === 'dish' &&
        this.game.customers.some((person) => person.orderId === staff.carrying[0].orderId &&
          person.state === 'waiting_food' && person.seatId === markedStation?.id);
      const locationText = [zone?.name || 'Confeitaria', ...carried,
        ...(markedStation && !deliveryAlreadyShown ? [`Destino: ${markedStation.label}`] : [])].join(' · ');
      if (location.textContent !== locationText) location.textContent = locationText;
      let text = target ? target.label : '';
      const job = target?.activeJob;
      const production = this.game.getProductionState(target, staff);
      if (job) {
        const recipe = DoceTurno.CONSTANTS.RECIPES[job.recipeId];
        const step = recipe.steps[job.stepIdx].label;
        if (production === 'ready') {
          text = `✓ Etapa pronta · E para recolher ${recipe.short}`;
        } else if (production === 'turbo') {
          text = `⚡ E para usar o Turbo · ${step}`;
        } else {
          text = `Em preparo · ${step} · ${Math.floor(job.progress * 100)}%`;
        }
      } else if (target?.dirty) {
        text = 'E · Limpar mesa';
      } else if (target?.occupantId) {
        const customer = this.game.customers.find((person) => person.id === target.occupantId);
        if (customer?.state === 'waiting_order') text = 'E · Anotar pedido';
        if (customer?.state === 'waiting_food') text = 'E · Entregar pedido';
      } else if (target?.type === 'cashier' && this.game.cashierQueue.length) {
        text = 'E · Receber pagamento';
      } else if (target && ['espresso', 'mixer', 'oven', 'assembly'].includes(target.type)) {
        const markedOrder = this.game.orderQueue.find((order) => order.id === focus?.orderId && !order.inProgress);
        const recipe = markedOrder && DoceTurno.CONSTANTS.RECIPES[markedOrder.recipeId];
        text = recipe?.steps[0].stationType === target.type && staff.carrying.length === 0
          ? `E · Preparar ${recipe.short} marcado`
          : `E · ${target.label}`;
      } else if (target?.type === 'depot') {
        text = 'E · Buscar ingredientes';
      } else if (target?.type === 'pass_counter') {
        if (staff.carrying.some((item) => item.kind === 'partial' || item.kind === 'dish') && target.items.length < 6) {
          text = 'E · Deixar preparo na passagem';
        } else if (target.items.length && staff.carrying.length < staff.getCarryCapacity(true)) {
          text = 'E · Recolher preparo da passagem';
        }
      } else if (target?.type === 'kitchen_bench' && staff.carrying.some((item) => item.kind === 'crate')) {
        text = 'E · Repor bancada';
      }
      if (staff.alertText && staff.alertTimer > 0) {
        text = staff.alertText;
      } else if (!document.pointerLockElement && !text) {
        text = 'Clique na cena ou arraste para olhar';
      }
      if (hint.textContent !== text) hint.textContent = text;
      if (hint.dataset.production !== production) hint.dataset.production = production;
    }

    getTrainingHint() {
      const g = this.game;
      if (g.todayMetrics.servedCount > 0) {
        return 'Primeiro pagamento recebido. Use os alertas para marcar gargalos ou assuma alguém com as teclas de 1 a 7.';
      }
      if (g.cashierQueue.length > 0 || g.customers.some((c) => c.state === 'eating')) {
        return 'Pedido entregue. O cliente vai ao caixa, e a mesa precisa ser limpa para receber outro pedido.';
      }
      if (g.orderQueue.length > 0) {
        return 'Pedido na cozinha. Se estiver no controle, aperte Espaço/E na faixa dourada da estação para ativar o Turbo.';
      }
      if (g.customers.length > 0) {
        return 'Acompanhe o primeiro cliente. A equipe anota o pedido quando ele se senta.';
      }
      return 'A equipe começa no automático. Use 1 a 7 para assumir um funcionário e Esc para devolver o controle.';
    }

    renderStaffBar() {
      const g = this.game;
      const container = document.getElementById('staff-cards');
      if (!container) return;

      const sig = g.staff.map((s) => s.id).join('|');
      const needsRebuild = container.dataset.sig !== sig;

      if (needsRebuild) {
        container.dataset.sig = sig;
        container.innerHTML = '';

        g.staff.forEach((s, idx) => {
          const card = document.createElement('div');
          card.className = 'staff-card';
          card.dataset.staffId = s.id;
          card.innerHTML = `
            <div class="staff-card-top">
              <div class="staff-identity">
                <span class="staff-key">${idx + 1}</span>
                <span class="staff-name"></span>
              </div>
              <span class="staff-lvl"></span>
            </div>
            <div class="staff-role-row">
              <span class="role-chip"></span>
              <span class="staff-status"></span>
            </div>
            <div class="mini-bars">
              <div class="mini-bar-row">
                <span>EN</span>
                <div class="mini-track"><div class="mini-fill-energy"></div></div>
              </div>
              <div class="mini-bar-row">
                <span>XP</span>
                <div class="mini-track"><div class="mini-fill-xp"></div></div>
              </div>
            </div>
            <div class="staff-actions">
              <button class="btn-possess" data-id="${s.id}"></button>
              <button class="btn-skill" data-id="${s.id}"></button>
            </div>
          `;

          card.querySelector('.btn-possess').addEventListener('click', () => {
            g.togglePossessStaff(s.id);
          });
          card.querySelector('.btn-skill').addEventListener('click', () => {
            this.openSkillModal(s.id);
          });

          container.appendChild(card);
        });
      }

      // Atualização in-place sem recriar DOM (cliques sempre responsivos)
      g.staff.forEach((s, idx) => {
        const card = container.children[idx];
        if (!card) return;
        const isPossessed = g.possessedStaffId === s.id;
        const roleCfg = DoceTurno.CONSTANTS.ROLES[s.role] || DoceTurno.CONSTANTS.ROLES.allrounder;
        const energyPct = Math.round((s.energy / s.maxEnergy) * 100);
        const xpReq = DoceTurno.SkillTreeSystem.xpRequiredForLevel(s.level);
        const xpPct = Math.min(100, Math.round((s.xp / xpReq) * 100));
        const energyClass = energyPct < 25 ? 'low' : (energyPct < 55 ? 'mid' : '');

        card.className = 'staff-card' + (isPossessed ? ' controlled' : '');
        card.querySelector('.staff-key').textContent = String(idx + 1);
        card.querySelector('.staff-name').textContent = s.name;
        card.querySelector('.staff-lvl').textContent = `Nv.${s.level}`;

        const chip = card.querySelector('.role-chip');
        chip.className = `role-chip ${s.role}`;
        chip.textContent = roleCfg.short;
        card.querySelector('.staff-status').textContent =
          s.schedulePhase === 'overtime' ? `Hora extra · ${s.statusText}` : s.statusText;

        const enBar = card.querySelector('.mini-fill-energy');
        enBar.className = `mini-fill-energy ${energyClass}`;
        enBar.style.width = `${energyPct}%`;
        card.querySelector('.mini-fill-xp').style.width = `${xpPct}%`;

        const btnPossess = card.querySelector('.btn-possess');
        if (s.marketRun) {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = '🛒 No Mercado';
        } else if (s.schedulePhase === 'vacation') {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = `🌴 Férias (${s.vacationDaysLeft}d)`;
        } else if (s.schedulePhase === 'day_off') {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = '🏖️ Folga';
        } else if (s.schedulePhase === 'lunch') {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = '🍽️ Almoço';
        } else if (s.schedulePhase === 'before_shift') {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = `🕗 Entra ${s.getShiftConfig().startHour}h`;
        } else if (s.schedulePhase === 'leaving_shift' || s.schedulePhase === 'after_shift') {
          btnPossess.className = 'btn-possess';
          btnPossess.disabled = true;
          btnPossess.textContent = '✅ 8h Concluídas';
        } else {
          btnPossess.disabled = false;
          btnPossess.className = 'btn-possess' + (isPossessed ? ' active' : '');
          btnPossess.textContent = isPossessed ? 'Soltar (IA)' : s.schedulePhase === 'reserve' ? 'Chamar dono' : 'Assumir Controle';
        }

        const btnSkill = card.querySelector('.btn-skill');
        btnSkill.className = 'btn-skill' + (s.skillPoints > 0 ? ' has-points' : '');
        btnSkill.textContent = s.skillPoints > 0 ? `🌳 +${s.skillPoints}` : '🌳 Skills';
      });
    }

    /* ==================== PRE-SHIFT MODAL ==================== */
    openPreShiftModal() {
      const g = this.game;
      const d = g.dayInfo;
      document.getElementById('preshift-title').textContent =
        `🌅 Preparação da Manhã — Dia ${d.totalDay} (${d.dayOfMonth} de ${d.monthFull}, Ano ${d.year})`;
      document.getElementById('preshift-subtitle').textContent =
        `${d.weekdayFull} • ${d.weather.label} • ${d.eventLabel}`;
      document.getElementById('preshift-training').classList.toggle('hidden', !d.isTrainingDay);

      this.renderOverviewTab();
      this.renderStockTab();
      this.renderHRTab();
      this.renderScheduleTab();
      this.renderRecipesTab();
      this.renderBusinessTab();
      document.getElementById('business-message').textContent = '';

      document.getElementById('modal-preshift').classList.remove('hidden');
      document.getElementById('modal-postshift').classList.add('hidden');
      document.getElementById('modal-gameover').classList.add('hidden');
      this.updateTopHud();
      this.renderStaffBar();
    }

    closePreShiftModal() {
      document.getElementById('modal-preshift').classList.add('hidden');
    }

    renderOverviewTab() {
      const g = this.game;
      const d = g.dayInfo;

      const flowPct = Math.round((d.flowMultiplier - 1) * 100);
      const flowStr = flowPct >= 0 ? `+${flowPct}%` : `${flowPct}%`;
      const bonusPct = Math.round((d.priceBonus - 1) * 100);

      document.getElementById('overview-today').innerHTML = `
        <div class="status-row"><span>Evento do Dia</span><strong>${d.eventLabel}</strong></div>
        <div class="status-row"><span>Clima</span><strong>${d.weather.label}</strong></div>
        <div class="status-row"><span>Fluxo Esperado</span><strong>${flowStr} clientes</strong></div>
        <div class="status-row"><span>Bônus de Preço</span><strong>+${bonusPct}% por pedido</strong></div>
        <div class="status-row"><span>Cardápio esperado</span><strong>${d.isTrainingDay ? 'Cafés e cupcake' : (d.complexDemandWeight > 1.2 ? 'Mais doces complexos' : 'Demanda equilibrada')}</strong></div>
      `;

      const week = g.calendar.getUpcomingWeek();
      document.getElementById('overview-week').innerHTML = week.map((w, idx) => `
        <div class="week-day ${idx === 0 ? 'today' : ''} ${w.eventType}">
          <div><strong>${w.weekdayShort}</strong></div>
          <div>${w.dayOfMonth}/${w.monthNumber}</div>
          <div style="font-size:14px;margin-top:2px;">${w.holiday ? w.holiday.icon : (w.isWeekend ? '🎉' : '☕')}</div>
        </div>
      `).join('');

      const dailyPayroll = g.staff.reduce((sum, s) => sum + s.getEffectiveSalary(), 0);
      const dailyOverhead = g.getDailyOverhead();
      const repMult = g.getReputationPriceMultiplier();
      document.getElementById('overview-status').innerHTML = `
        <div class="status-row"><span>Dinheiro em Caixa</span><strong class="pos">${DoceTurno.formatMoney(g.money)}</strong></div>
        <div class="status-row"><span>Reputação da Loja</span><strong>${Math.round(g.reputation)} / 100 ★ (x${repMult.toFixed(2)} preço)</strong></div>
        <div class="status-row"><span>Equipe Ativa</span><strong>${g.staff.length} / ${DoceTurno.CONSTANTS.MAX_STAFF}</strong></div>
        <div class="status-row">
          <span>Mesas Abertas no Salão</span>
          <span style="display:inline-flex;align-items:center;gap:6px;">
            <button id="ov-tables-dec" class="mini-step-btn" ${g.activeTables <= 1 ? 'disabled' : ''}>−</button>
            <strong>${g.activeTables} / ${g.business.tables}</strong>
            <button id="ov-tables-inc" class="mini-step-btn" ${g.activeTables >= g.business.tables ? 'disabled' : ''}>+</button>
          </span>
        </div>
        <div class="status-row"><span>Folha Salarial (c/ Nível)</span><strong class="neg">${DoceTurno.formatMoney(dailyPayroll)}/dia</strong></div>
        <div class="status-row"><span>Aluguel, Luz &amp; Água</span><strong class="neg">${DoceTurno.formatMoney(dailyOverhead)}/dia</strong></div>
      `;

      document.getElementById('ov-tables-dec').addEventListener('click', () => g.setActiveTables(g.activeTables - 1));
      document.getElementById('ov-tables-inc').addEventListener('click', () => g.setActiveTables(g.activeTables + 1));

      const holidays = g.calendar.getUpcomingHolidays(4);
      document.getElementById('overview-holidays').innerHTML = holidays.map((h) => `
        <div class="status-row">
          <span>${h.info.holiday.icon} ${h.info.holiday.name} (${h.info.dayOfMonth} ${h.info.monthName})</span>
          <strong>${h.daysUntil === 0 ? 'HOJE!' : `em ${h.daysUntil} dia(s)`}</strong>
        </div>
      `).join('');
    }

    renderStockTab() {
      const g = this.game;
      const grid = document.getElementById('stock-grid');
      grid.innerHTML = '';

      Object.values(DoceTurno.CONSTANTS.INGREDIENTS).forEach((ing) => {
        const depotQty = g.depotStock[ing.id] || 0;
        const benchQty = g.kitchenBench[ing.id] || 0;
        const total = depotQty + benchQty;
        const packCost5 = ing.cost * 5;
        const packCost10 = ing.cost * 10;

        const card = document.createElement('div');
        card.className = 'stock-card';
        card.innerHTML = `
          <div class="stock-head">
            <span class="stock-name">${ing.icon} ${ing.name}</span>
            <span class="muted">${DoceTurno.formatMoney(ing.cost)}/un</span>
          </div>
          <div class="stock-qty ${total < 6 ? 'low' : ''}">
            Depósito: <strong>${depotQty}</strong> • Bancada: <strong>${benchQty}/${ing.benchMax}</strong>
          </div>
          <div class="stock-buy-row">
            <button class="btn btn-secondary btn-sm buy-5" ${g.money < packCost5 ? 'disabled' : ''}>+5 (${DoceTurno.formatMoney(packCost5)})</button>
            <button class="btn btn-primary btn-sm buy-10" ${g.money < packCost10 ? 'disabled' : ''}>+10 (${DoceTurno.formatMoney(packCost10)})</button>
          </div>
        `;

        card.querySelector('.buy-5').addEventListener('click', () => g.buyIngredient(ing.id, 5));
        card.querySelector('.buy-10').addEventListener('click', () => g.buyIngredient(ing.id, 10));
        grid.appendChild(card);
      });
    }

    renderHRTab() {
      const g = this.game;
      document.getElementById('hr-team-count').textContent = g.staff.length;

      const teamEl = document.getElementById('hr-current-team');
      teamEl.innerHTML = '';

      g.staff.forEach((s) => {
        const card = document.createElement('div');
        card.className = 'hr-card';
        const roleOptions = Object.values(DoceTurno.CONSTANTS.ROLES)
          .map((r) => `<option value="${r.id}" ${s.role === r.id ? 'selected' : ''}>${r.label}</option>`)
          .join('');

        const effSalary = s.getEffectiveSalary();
        const nextRank = DoceTurno.BUSINESS.ranks[s.careerRank + 1];
        const title = s.isOwner ? 'Dono' : DoceTurno.BUSINESS.ranks[s.careerRank].name;
        const salaryLabel = effSalary > s.salary
          ? `${DoceTurno.formatMoney(effSalary)}/dia <small>(base ${DoceTurno.formatMoney(s.salary)})</small>`
          : `${DoceTurno.formatMoney(effSalary)}/dia`;

        card.innerHTML = `
          <div class="hr-card-top">
            <strong>${s.name} · ${title} <span style="color:var(--gold)">Nv.${s.level}</span></strong>
            <span class="muted">Salário: ${salaryLabel}</span>
          </div>
          <div class="hr-stats">
            <span>⚡ Vel: ${s.baseSpeed}</span>
            <span>🎯 Prec: ${s.basePrecision}</span>
            <span>💪 Res: ${s.baseStamina}</span>
            <span>🌳 Pts: ${s.skillPoints}</span>
            ${s.isOwner ? '' : `<span>Felicidade: ${s.happiness}%</span>`}
            <span>Gorjetas acumuladas: ${DoceTurno.formatMoney(s.tipsTotal)}</span>
          </div>
          <div class="hr-controls">
            <select class="hr-select" aria-label="Setor">${roleOptions}</select>
            <button class="btn btn-secondary btn-sm btn-open-tree">Habilidades</button>
            ${!s.isOwner && nextRank ? `<button class="btn btn-secondary btn-sm btn-promote" ${g.canPromoteStaff(s) ? '' : 'disabled'}>Promover a ${nextRank.name}</button>` : ''}
            ${s.isOwner ? '' : '<button class="btn btn-danger btn-sm btn-fire">Demitir</button>'}
          </div>
          ${!s.isOwner && nextRank ? `<small class="muted">Requer nível ${nextRank.level}, ${nextRank.days} dias trabalhados e ${nextRank.happiness}% de felicidade.</small>` : ''}
          ${!s.isOwner && s.unhappyDays ? '<small class="neg">Risco de demissão. Revise a escala e a carga de hora extra.</small>' : ''}
        `;

        card.querySelector('.hr-select').addEventListener('change', (e) => {
          s.role = e.target.value;
          g.sound.playClick();
          this.renderStaffBar();
          this.renderOverviewTab();
        });
        card.querySelector('.btn-open-tree').addEventListener('click', () => this.openSkillModal(s.id));
        card.querySelector('.btn-fire')?.addEventListener('click', () => g.fireStaff(s.id));
        card.querySelector('.btn-promote')?.addEventListener('click', () => {
          if (!g.promoteStaff(s)) return;
          this.renderHRTab();
          this.renderBusinessTab();
          this.renderOverviewTab();
          this.renderStaffBar();
        });
        teamEl.appendChild(card);
      });

      const candEl = document.getElementById('hr-candidates');
      candEl.innerHTML = '';

      if (!g.candidates.length) {
        candEl.innerHTML = '<p class="muted">Todos os candidatos de hoje já foram contratados!</p>';
        return;
      }

      g.candidates.forEach((c) => {
        const roleCfg = DoceTurno.CONSTANTS.ROLES[c.role];
        const canHire = g.staff.length < DoceTurno.CONSTANTS.MAX_STAFF && g.money >= c.hireFee;
        const card = document.createElement('div');
        card.className = 'hr-card';
        card.innerHTML = `
          <div class="hr-card-top">
            <strong>${c.name} <span class="role-chip ${c.role}">${roleCfg.short}</span></strong>
            <span class="muted">Salário: ${DoceTurno.formatMoney(c.salary)}/dia</span>
          </div>
          <div class="hr-stats">
            <span>⚡ Vel: ${c.baseSpeed}</span>
            <span>🎯 Prec: ${c.basePrecision}</span>
            <span>💪 Res: ${c.baseStamina}</span>
          </div>
          <div class="hr-controls">
            <button class="btn btn-primary btn-sm btn-hire" ${canHire ? '' : 'disabled'}>
              Contratar (Taxa ${DoceTurno.formatMoney(c.hireFee)})
            </button>
          </div>
        `;
        card.querySelector('.btn-hire').addEventListener('click', () => g.hireCandidate(c.id));
        candEl.appendChild(card);
      });
    }

    renderScheduleTab() {
      const g = this.game;
      const coverage = g.getHourlyCoverage();
      const hours = g.getOperatingHours();
      document.getElementById('btn-open-shop').textContent =
        `Abrir Confeitaria (${hours.open}h–${hours.close}h)`;
      const closingTeam = g.getClosingTeam(hours.regularEnd);
      const hourlyCost = closingTeam.reduce((sum, staff) =>
        sum + staff.getEffectiveSalary() / DoceTurno.CONSTANTS.MAX_STAFF_WORK_HOURS *
        DoceTurno.BUSINESS.overtimeMultiplier, 0);
      const names = closingTeam.map((staff) => staff.name).join(', ');
      document.getElementById('schedule-closing').textContent = names
        ? `Disponíveis ao fechar: ${names} · ${DoceTurno.formatMoney(hourlyCost)} por hora extra com todos`
        : 'Nenhum funcionário escalado para o fechamento.';
      document.getElementById('schedule-closing-policy').value = g.business.closingPolicy;
      document.getElementById('schedule-closing-policy-help').textContent = g.business.closingPolicy === 'peak'
        ? 'Um responsável fica até o último cliente. A partir de três clientes, fica o reforço disponível. A equipe de apoio é liberada quando o movimento baixa e termina o que tem em mãos.'
        : 'Todos os funcionários do último turno ficam até terminar o atendimento ou retornar do mercado.';
      const callOwner = document.getElementById('schedule-owner-on-peak');
      callOwner.checked = g.business.ownerOnPeak;
      callOwner.disabled = g.business.closingPolicy !== 'peak' || g.owner.ownerScheduled;
      const bar = document.getElementById('schedule-coverage-bar');
      const warn = document.getElementById('schedule-warning');
      const list = document.getElementById('schedule-staff-list');
      if (!bar || !list) return;

      const emptyHours = [];
      bar.innerHTML = coverage.map((c) => {
        if (c.working === 0) emptyHours.push(`${String(c.hour).padStart(2, '0')}h`);
        const cls = c.working === 0 ? 'empty' : (c.lunch > 0 ? 'lunch' : 'ok');
        const lunchTag = c.lunch > 0 ? `<div style="font-size:9px;color:var(--gold);">🍽️${c.lunch}</div>` : '';
        return `
          <div class="cov-cell ${cls}">
            <div style="font-weight:700;">${String(c.hour).padStart(2, '0')}h</div>
            <div style="font-size:13px;font-weight:800;">${c.working}</div>
            ${lunchTag}
          </div>
        `;
      }).join('');

      if (emptyHours.length > 0) {
        warn.classList.remove('hidden');
        warn.textContent = `Sem cobertura às ${emptyHours.join(', ')}. Entrada prevista até ${hours.close}h conforme a escala de hoje.`;
      } else {
        warn.classList.add('hidden');
      }

      const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
      list.innerHTML = '';

      g.staff.forEach((s) => {
        const shiftCfg = s.getShiftConfig();
        const offToday = s.isOffToday(g.dayInfo);
        const statusBadge =
          offToday === 'reserve' ? '<span class="role-chip stocker">Dono de reserva</span>' :
          offToday === 'vacation' ? `<span class="role-chip stocker">🌴 Férias (${s.vacationDaysLeft}d)</span>` :
          offToday === 'day_off' ? `<span class="role-chip waiter">🏖️ Folga Hoje</span>` :
          `<span class="role-chip cashier">✅ Trabalha Hoje (${shiftCfg.short})</span>`;

        const shiftOptions = Object.values(DoceTurno.CONSTANTS.SHIFTS)
          .map((sh) => `<option value="${sh.id}" ${s.shiftId === sh.id ? 'selected' : ''}>${sh.label}</option>`)
          .join('');

        const lunchOptions = shiftCfg.lunchOptions
          .map((lh) => `<option value="${lh}" ${s.lunchHour === lh ? 'selected' : ''}>${lh}:00–${lh + 1}:00</option>`)
          .join('');

        const dayOffOptions = weekdays
          .map((wd, idx) => `<option value="${idx}" ${s.dayOffWeekday === idx ? 'selected' : ''}>${wd}</option>`)
          .join('');

        const vacStatus = s.isOwner ? '<span class="muted">Escala opcional em Loja & Patrimônio</span>' : s.vacationDaysLeft > 0
          ? `<span style="color:var(--sky);">🌴 Em férias remuneradas (faltam ${s.vacationDaysLeft} dia(s))</span>`
          : s.isOverdueVacation()
            ? `<span class="neg">⚠️ Férias vencidas (${s.daysWorkedSinceVacation}d trabalhados, -15% vel)!</span>`
            : s.canTakeVacation()
              ? `<span class="pos">🌴 Férias liberadas (${s.daysWorkedSinceVacation} dias trabalhados)!</span>`
              : `<span class="muted">Férias: ${s.daysWorkedSinceVacation}/30 dias trabalhados</span>`;

        const card = document.createElement('div');
        card.className = 'schedule-card';
        card.innerHTML = `
          <div class="hr-card-top">
            <strong>${s.name} <span class="muted small">(${DoceTurno.CONSTANTS.ROLES[s.role].short})</span></strong>
            ${statusBadge}
          </div>
          <div class="schedule-fields">
            <label class="schedule-field">
              <span>Turno (8h + 1h almoço)</span>
              <select class="hr-select sel-shift">${shiftOptions}</select>
            </label>
            <label class="schedule-field">
              <span>Almoço (1h)</span>
              <select class="hr-select sel-lunch">${lunchOptions}</select>
            </label>
            <label class="schedule-field">
              <span>Folga Semanal</span>
              <select class="hr-select sel-dayoff" ${s.isOwner ? 'disabled' : ''}>${dayOffOptions}</select>
            </label>
          </div>
          <div class="vacation-row">
            ${vacStatus}
            ${s.canTakeVacation() ? `<button class="btn btn-primary btn-sm btn-vac">🌴 Dar Férias (3d)</button>` : ''}
          </div>
        `;

        card.querySelector('.sel-shift').addEventListener('change', (e) => {
          s.setShift(e.target.value);
          g.sound.playClick();
          this.renderScheduleTab();
          this.renderStaffBar();
        });
        card.querySelector('.sel-lunch').addEventListener('change', (e) => {
          s.lunchHour = parseInt(e.target.value, 10);
          g.sound.playClick();
          this.renderScheduleTab();
        });
        card.querySelector('.sel-dayoff').addEventListener('change', (e) => {
          s.dayOffWeekday = parseInt(e.target.value, 10);
          g.sound.playClick();
          s.resetForNewShift(g.staff.indexOf(s), g.dayInfo);
          this.renderScheduleTab();
          this.renderStaffBar();
        });
        const vacBtn = card.querySelector('.btn-vac');
        if (vacBtn) {
          vacBtn.addEventListener('click', () => g.grantStaffVacation(s.id));
        }

        list.appendChild(card);
      });
    }

    renderRecipesTab() {
      const g = this.game;
      const grid = document.getElementById('recipes-grid');
      grid.innerHTML = '';

      Object.values(DoceTurno.CONSTANTS.RECIPES).forEach((rec) => {
        const currentPrice = g.getRecipePrice(rec.id);
        const ingCost = rec.steps.reduce((sum, st) => sum + DoceTurno.CONSTANTS.INGREDIENTS[st.ingredient].cost, 0);
        const margin = currentPrice - ingCost;
        const stepsHtml = rec.steps
          .map((st, idx) => `<span class="step-pill">${idx + 1}. ${st.label} (${DoceTurno.CONSTANTS.INGREDIENTS[st.ingredient].icon})</span>`)
          .join('');

        const card = document.createElement('div');
        card.className = 'recipe-card';
        card.innerHTML = `
          <div class="hr-card-top">
            <strong>${rec.name}</strong>
            <strong class="pos">${DoceTurno.formatMoney(currentPrice)}</strong>
          </div>
          <div class="muted small">
            Insumos: ${DoceTurno.formatMoney(ingCost)} • Margem: <strong class="pos">+${DoceTurno.formatMoney(margin)}</strong> • ${'★'.repeat(rec.complexity)}
          </div>
          <div class="recipe-steps">${stepsHtml}</div>
        `;
        grid.appendChild(card);
      });
    }

    renderBusinessTab() {
      const g = this.game;
      const shop = g.business;
      const s = g.owner;
      const cfg = DoceTurno.BUSINESS;
      const format = DoceTurno.formatMoney;
      const manager = g.staff.some((staff) => staff.careerRank === 2);
      const disabled = (condition) => condition ? 'disabled' : '';
      const choices = (colors, chosen) => colors.map((color, i) =>
        `<option value="${color}" ${chosen === color ? 'selected' : ''}>Tom ${i + 1}</option>`).join('');
      const button = (action, value, label, blocked) =>
        `<button type="button" class="btn btn-secondary btn-sm" data-business="${action}" ${value ? `data-value="${value}"` : ''} ${disabled(blocked)}>${label}</button>`;
      document.getElementById('business-panel').innerHTML = `
        <div class="info-card business-card">
          <h3>Imóvel e equipamentos</h3>
          <p>${shop.premises.name} · ${shop.tables}/${shop.premises.capacity} mesas compradas</p>
          <p class="muted small">Um balcão fixo. Escolha quantas mesas abrir na aba Resumo.</p>
          ${button('table', '', `Comprar mesa · ${format(cfg.tablePrice)}`, shop.tables >= shop.premises.capacity || g.money < cfg.tablePrice)}
          ${button('premises', 'leased', `Alugar salão maior · ${format(cfg.premises.leased.setUp)} + ${format(cfg.premises.leased.rent)}/dia`,
            !manager || shop.premisesId !== 'compact' || g.money < cfg.premises.leased.setUp)}
          ${button('premises', 'owned', `Comprar salão maior · ${format(cfg.premises.owned.setUp)}`,
            !manager || shop.premisesId === 'owned' || g.money < cfg.premises.owned.setUp)}
          ${!manager && shop.premisesId !== 'owned' ? '<p class="muted small">Promova um gerente na aba Equipe para ampliar o imóvel.</p>' : ''}
          ${Object.entries(cfg.equipment).map(([id, item]) => button('equipment', id,
            shop.equipment.has(id) ? `${item.name} · instalada` : `${item.name} · ${format(item.price)}`,
            shop.equipment.has(id) || shop.premisesId === 'compact' || g.money < item.price)).join('')}
        </div>
        <div class="info-card business-card">
          <h3>Banco</h3>
          <p>Caixa ${format(g.money)} · Patrimônio ${format(shop.worth)}</p>
          <p>Dívida ${format(shop.loan)} · Limite disponível ${format(shop.availableCredit)}</p>
          <p class="muted small">Juros de 2% por dia, debitados ao fechar. A loja vai à falência se o saldo negativo ultrapassar o patrimônio.</p>
          <label class="schedule-field"><span>Valor em R$</span><input class="hr-select" id="business-bank-amount" type="number" min="0.01" step="0.01" placeholder="0,00"></label>
          ${button('loan', '', 'Pedir empréstimo', shop.availableCredit <= 0)}
          ${button('repay', '', 'Amortizar', shop.loan <= 0 || g.money <= 0)}
        </div>
        <div class="info-card business-card">
          <h3>Dono da confeitaria</h3>
          <form id="business-owner-form" class="business-card">
            <label class="schedule-field"><span>Nome</span><input class="hr-select" name="name" maxlength="24" value="${s.name}"></label>
            <label class="schedule-field"><span>Pele</span><select class="hr-select" name="skin">${choices(cfg.ownerSkin, s.skinColor)}</select></label>
            <label class="schedule-field"><span>Cabelo</span><select class="hr-select" name="hair">${choices(cfg.ownerHair, s.hairColor)}</select></label>
            <label><input type="checkbox" name="scheduled" ${s.ownerScheduled ? 'checked' : ''}> Escalar o dono para o turno escolhido em Escala</label>
            <button class="btn btn-primary btn-sm" type="submit">Salvar perfil</button>
          </form>
          <p class="muted small">Fora da escala, selecione o dono durante o expediente para chamar ajuda.</p>
          <label><input type="checkbox" id="business-overtime" ${shop.extraCoverage ? 'checked' : ''}> Autorizar até 2h extras antes do fechamento quando faltar o turno seguinte</label>
        </div>
        <div class="info-card business-card">
          <h3>Cosméticos</h3>
          <p class="muted small">Compre com o caixa do jogo e troque entre os itens adquiridos.</p>
          ${Object.entries(cfg.cosmetics).map(([id, item]) => {
            const equipped = shop[item.slot] === id;
            const owned = shop.cosmetics.has(id);
            return button('cosmetic', id, `${item.name} · ${equipped ? 'em uso' : owned ? 'equipar' : format(item.price)}`,
              equipped || (!owned && g.money < item.price));
          }).join('')}
        </div>
      `;
    }

    /* ==================== POST-SHIFT MODAL ==================== */
    openPostShiftModal(summary) {
      document.getElementById('postshift-title').textContent =
        `🌙 Fechamento — Dia ${summary.dayInfo.totalDay} (${summary.dayInfo.formattedDate})`;
      document.getElementById('postshift-subtitle').textContent =
        `${summary.dayInfo.weekdayFull} · ${summary.dayInfo.eventLabel}` +
        (summary.doorsClosedAt ? ` · Portas fechadas às ${summary.doorsClosedAt}` : '') +
        ` · Atendimento encerrado às ${summary.closedAt}`;
      document.getElementById('postshift-save-status').textContent = summary.saved
        ? '💾 Progresso salvo. A retomada começa na próxima manhã.'
        : 'Não foi possível salvar. O jogo tentará salvar ao avançar.';

      const netClass = summary.netProfit >= 0 ? 'pos' : 'neg';
      const repSign = summary.repDelta >= 0 ? '+' : '';
      const repClass = summary.repDelta >= 0 ? 'pos' : 'neg';

      const staffRows = summary.staffReport.map((sr) => {
        const deltaStr = sr.xpDelta >= 0 ? `+${sr.xpDelta} XP` : `${sr.xpDelta} XP`;
        const cls = sr.xpDelta >= 0 ? 'pos' : 'neg';
        const bonusStr = sr.perfBonus > 0 ? ` + ${DoceTurno.formatMoney(sr.perfBonus)} bônus` : '';
        const note = sr.note ? ` <span class="muted small">(${sr.note})</span>` : '';
        return `
          <div class="summary-line">
            <span>${sr.name} (Nv.${sr.level}) — ${sr.tasks} tarefas${note}</span>
            <span>
              <span class="muted small" style="margin-right:8px;">Pago: ${DoceTurno.formatMoney(sr.basePay)}${bonusStr}
                ${sr.overtime > 0 ? ` · Extra ${DoceTurno.formatMoney(sr.overtime)} (${Math.round(sr.overtimeHours * 60)} min)` : ''}
                ${sr.tips > 0 ? ` · Gorjeta ${DoceTurno.formatMoney(sr.tips)}` : ''}
                ${sr.happiness != null ? ` · Felicidade ${sr.happiness}%` : ''}
              </span>
              <strong class="${cls}">${deltaStr}</strong>
            </span>
          </div>
        `;
      }).join('');

      document.getElementById('postshift-body').innerHTML = `
        <div class="summary-grid">
          <div class="summary-box">
            <h3>💰 Balanço Financeiro</h3>
            <div class="summary-line"><span>Vendas (${summary.servedCount} pedidos)</span><span class="pos">+${DoceTurno.formatMoney(summary.salesRevenue)}</span></div>
            <div class="summary-line"><span>Gorjetas entregues à equipe</span><span>${DoceTurno.formatMoney(summary.tipsRevenue)}</span></div>
            <div class="summary-line"><span>Insumos Comprados</span><span class="neg">-${DoceTurno.formatMoney(summary.stockSpent)}</span></div>
            <div class="summary-line"><span>Salários (Nível + Skills)</span><span class="neg">-${DoceTurno.formatMoney(summary.salariesPaid)}</span></div>
            <div class="summary-line"><span>Bônus de Desempenho</span><span class="neg">-${DoceTurno.formatMoney(summary.performanceBonusesPaid || 0)}</span></div>
            <div class="summary-line"><span>Horas extras</span><span class="neg">-${DoceTurno.formatMoney(summary.overtimePaid)}</span></div>
            <div class="summary-line"><span>Juros do banco</span><span class="neg">-${DoceTurno.formatMoney(summary.interestPaid)}</span></div>
            <div class="summary-line"><span>Aluguel, Luz &amp; Água</span><span class="neg">-${DoceTurno.formatMoney(summary.overheadPaid || 0)}</span></div>
            <div class="summary-line total"><span>Resultado do Dia</span><span class="${netClass}">${DoceTurno.formatMoney(summary.netProfit)}</span></div>
          </div>

          <div class="summary-box">
            <h3>⭐ Atendimento &amp; Reputação</h3>
            <div class="summary-line"><span>Clientes Atendidos</span><strong class="pos">${summary.servedCount}</strong></div>
            <div class="summary-line"><span>Reclamações</span><strong class="${summary.complaintsCount > 0 ? 'neg' : 'pos'}">${summary.complaintsCount}</strong></div>
            ${summary.closingCustomers ? `
              <div class="summary-line"><span>Clientes ao fechar a entrada</span><strong>${summary.closingCustomers}</strong></div>
              <div class="summary-line"><span>Atendidos depois do fechamento</span><strong class="pos">${summary.closingSales}</strong></div>
              <div class="summary-line"><span>Saíram sem completar o atendimento</span><strong>${summary.closingComplaints}</strong></div>
              ${summary.closingPolicy === 'peak' ? `<div class="summary-line"><span>Funcionários liberados antes do fim</span><strong>${summary.closingReleased}</strong></div>` : ''}
            ` : ''}
            <div class="summary-line"><span>Variação de Reputação</span><strong class="${repClass}">${repSign}${summary.repDelta.toFixed(1)} ★</strong></div>
            <div class="summary-line total"><span>Reputação Atual</span><strong>${Math.round(this.game.reputation)} / 100 ★</strong></div>
          </div>
        </div>

        <div class="summary-box">
          <h3>👥 Evolução da Equipe</h3>
          ${staffRows}
        </div>
      `;

      document.getElementById('modal-postshift').classList.remove('hidden');
      this.updateTopHud();
      this.renderStaffBar();
    }

    closePostShiftModal() {
      document.getElementById('modal-postshift').classList.add('hidden');
    }

    /* ==================== SKILL TREE MODAL ==================== */
    openSkillModal(staffId) {
      const staff = this.game.staff.find((s) => s.id === staffId);
      if (!staff) return;
      this.activeSkillStaffId = staffId;
      if (this.game.phase === 'shift') {
        this.game.releasePossession();
        this.game.paused = true;
      }
      this.renderSkillModal();
      document.getElementById('modal-skills').classList.remove('hidden');
      this.updateTopHud();
    }

    closeSkillModal() {
      document.getElementById('modal-skills').classList.add('hidden');
      this.activeSkillStaffId = null;
      if (this.game.phase === 'shift') {
        this.game.paused = false;
      }
      this.updateTopHud();
    }

    renderSkillModal() {
      const staff = this.game.staff.find((s) => s.id === this.activeSkillStaffId);
      if (!staff) return;

      const roleCfg = DoceTurno.CONSTANTS.ROLES[staff.role];
      const xpReq = DoceTurno.SkillTreeSystem.xpRequiredForLevel(staff.level);

      document.getElementById('skills-title').textContent = `🌳 Árvore de Habilidades — ${staff.name}`;
      document.getElementById('skills-staff-header').innerHTML = `
        <div>
          <strong>${staff.name}</strong> • <span class="role-chip ${staff.role}">${roleCfg.label}</span> • Nível <strong>${staff.level}</strong> (${staff.xp}/${xpReq} XP)
        </div>
        <div>
          Pontos Disponíveis: <strong style="color:var(--mint);font-size:16px;">${staff.skillPoints}</strong>
        </div>
      `;

      const branchesEl = document.getElementById('skills-branches');
      branchesEl.innerHTML = '';

      const branches = DoceTurno.SkillTreeSystem.getBranches();
      Object.values(branches).forEach((branch) => {
        const col = document.createElement('div');
        col.className = 'skill-branch';
        col.innerHTML = `<h3>${branch.name}</h3>`;

        branch.nodes.forEach((node) => {
          const unlocked = staff.unlockedSkills.includes(node.id);
          const available = DoceTurno.SkillTreeSystem.canUnlock(staff, node.id);
          const requirement = node.req && DoceTurno.SkillTreeSystem.findNode(node.req);
          const stateClass = unlocked ? 'unlocked' : (available ? 'available' : 'locked');

          const nodeEl = document.createElement('div');
          nodeEl.className = `skill-node ${stateClass}`;
          nodeEl.innerHTML = `
            <div class="skill-node-title">
              <span>${node.name}</span>
              <span class="small">${unlocked ? '✅ Ativa' : `Nível ${node.tier}`}</span>
            </div>
            <div class="skill-node-desc">${node.desc}</div>
            ${requirement && !staff.unlockedSkills.includes(requirement.id) ? `<div class="muted small">Requer ${requirement.name}</div>` : ''}
            ${!unlocked ? `<button class="btn btn-sm ${available ? 'btn-primary' : 'btn-secondary'}" ${available ? '' : 'disabled'}>Desbloquear (1 pt)</button>` : ''}
          `;

          const btn = nodeEl.querySelector('button');
          if (btn && available) {
            btn.addEventListener('click', () => {
              if (DoceTurno.SkillTreeSystem.unlock(staff, node.id)) {
                this.game.sound.playLevelUp();
                this.toast(`✨ ${staff.name} desbloqueou "${node.name}"!`, 'success');
                this.renderSkillModal();
                this.renderStaffBar();
                if (this.game.phase === 'preshift') {
                  this.renderHRTab();
                  this.renderOverviewTab();
                }
                if (this.game.phase === 'postshift') {
                  this.game.saveGame(this.game.calendar.totalDay + 1);
                }
              }
            });
          }

          col.appendChild(nodeEl);
        });

        branchesEl.appendChild(col);
      });
    }

    /* ==================== MARKET MODAL (DURING SHIFT) ==================== */
    openMarketModal() {
      if (this.game.phase !== 'shift') return;
      this.game.releasePossession();
      this.game.paused = true;
      this.renderMarketModal();
      document.getElementById('modal-market').classList.remove('hidden');
      this.updateTopHud();
    }

    closeMarketModal() {
      document.getElementById('modal-market').classList.add('hidden');
      if (this.game.phase === 'shift') {
        this.game.paused = false;
      }
      this.updateTopHud();
    }

    renderMarketModal() {
      const g = this.game;
      const select = document.getElementById('market-staff-select');
      const available = g.staff.filter((s) => s.isAvailableForControl());

      // Ordena colocando Estoquistas primeiro
      available.sort((a, b) => (a.role === 'stocker' ? -1 : b.role === 'stocker' ? 1 : 0));

      select.innerHTML = '';
      if (!available.length) {
        select.innerHTML = '<option value="">Todos os funcionários já estão no mercado!</option>';
      } else {
        available.forEach((s) => {
          const time = s.role === 'stocker'
            ? Math.round(DoceTurno.CONSTANTS.MARKET_BASE_DURATION_SEC * 0.6)
            : DoceTurno.CONSTANTS.MARKET_BASE_DURATION_SEC;
          const roleLabel = DoceTurno.CONSTANTS.ROLES[s.role].short;
          const opt = document.createElement('option');
          opt.value = s.id;
          opt.textContent = `${s.name} (${roleLabel}) — ~${time}s fora`;
          select.appendChild(opt);
        });
      }

      const grid = document.getElementById('market-grid');
      grid.innerHTML = '';
      const markup = DoceTurno.CONSTANTS.MARKET_URGENT_MARKUP;

      Object.values(DoceTurno.CONSTANTS.INGREDIENTS).forEach((ing) => {
        const depotQty = g.depotStock[ing.id] || 0;
        const benchQty = g.kitchenBench[ing.id] || 0;
        const total = depotQty + benchQty;
        const cost5 = Math.round(ing.cost * 5 * markup);
        const canSend = available.length > 0 && g.money >= cost5;

        const card = document.createElement('div');
        card.className = 'stock-card';
        card.innerHTML = `
          <div class="stock-head">
            <span class="stock-name">${ing.icon} ${ing.name}</span>
          </div>
          <div class="stock-qty ${total <= 2 ? 'low' : ''}">
            Depósito: <strong>${depotQty}</strong> • Bancada: <strong>${benchQty}</strong>
          </div>
          <button class="btn btn-primary btn-sm btn-send-ing" ${canSend ? '' : 'disabled'}>
            🛒 Enviar (+5 por ${DoceTurno.formatMoney(cost5)})
          </button>
        `;

        card.querySelector('.btn-send-ing').addEventListener('click', () => {
          const staffId = select.value;
          if (g.sendStaffToMarket(staffId, [{ ingredient: ing.id, qty: 5 }])) {
            this.closeMarketModal();
          }
        });

        grid.appendChild(card);
      });
    }

    openGameOverModal(reason) {
      document.getElementById('gameover-body').innerHTML = `
        <p style="margin-bottom:12px;">${reason}</p>
        <div class="summary-box">
          <div class="summary-line"><span>Dias Sobrevividos</span><strong>${this.game.calendar.totalDay}</strong></div>
          <div class="summary-line"><span>Saldo Final</span><strong>${DoceTurno.formatMoney(this.game.money)}</strong></div>
          <div class="summary-line"><span>Reputação Final</span><strong>${Math.round(this.game.reputation)} ★</strong></div>
        </div>
      `;
      document.getElementById('modal-gameover').classList.remove('hidden');
    }
  }

  DoceTurno.UIManager = UIManager;
})(window);
