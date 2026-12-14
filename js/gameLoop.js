(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  const SHIRT_COLORS = ['#5b8fb9', '#c86d51', '#7d9d6c', '#9c7ca5', '#d99b52', '#528f8c', '#b85d79'];
  const IN_SERVICE = new Set(['queued', 'walking_to_seat', 'waiting_order', 'waiting_food', 'eating', 'walking_to_cashier', 'waiting_pay']);
  const PRODUCTION_TASKS = new Set(['start_cook', 'continue_partial', 'attend_station', 'finish_station']);
  const VIEW_SETTINGS_KEY = 'doce_turno_view_settings';

  class GameLoop {
    constructor(canvas, firstPersonCanvas) {
      this.canvas = canvas;
      this.sound = new DoceTurno.SoundManager();
      this.map = new DoceTurno.MapSystem();
      this.renderer = new DoceTurno.Renderer(canvas);
      this.viewSettings = this.loadViewSettings();
      this.sound.settings = this.viewSettings;
      this.firstPerson = firstPersonCanvas ? new DoceTurno.FirstPersonView(firstPersonCanvas, this.map) : null;
      if (this.firstPerson) this.firstPerson.settings = this.viewSettings;
      this.calendar = new DoceTurno.CalendarSystem(1);

      this.phase = 'title'; // title | preshift | shift | postshift | gameover
      this.paused = true;
      this.timeScale = 1;

      this.money = DoceTurno.CONSTANTS.STARTING_MONEY;
      this.reputation = DoceTurno.CONSTANTS.STARTING_REPUTATION;
      this.business = new DoceTurno.Business();
      this.activeTables = 1;
      this.map.applyBusiness(this.business);
      this.map.setActiveTableCount(this.activeTables, this.business.tables);
      this.dayInfo = this.calendar.getDayInfo();

      this.depotStock = {};
      this.kitchenBench = {};
      this.staff = [];
      this.candidates = [];
      this.customers = [];
      this.entryQueue = [];
      this.cashierQueue = [];
      this.orderQueue = [];
      this.floatingTexts = [];
      this.particles = [];

      this.possessedStaffId = null;
      this.operationFocus = null;
      this.shiftElapsed = 0;
      this.closing = false;
      this.spawnTimer = 0;

      // Câmera suave (overview panorâmico ou follow imersivo no personagem controlado)
      this.camera = {
        mode: 'auto', // 'auto' (segue quando controla, panorâmico quando solta) | 'overview' | 'follow'
        x: this.map.width / 2,
        y: this.map.height / 2,
        zoom: 0.66
      };

      // Métricas do dia
      this.todayMetrics = this.createEmptyMetrics();

      // Input state
      this.input = { up: false, down: false, left: false, right: false };

      this.ui = new DoceTurno.UIManager(this);
      this.lastFrameTime = performance.now();
      this.hudSyncAccum = 0;

      this.ui.showTitleScreen();
      requestAnimationFrame((t) => this.tick(t));
    }

    createEmptyMetrics() {
      return {
        salesRevenue: 0,
        tipsRevenue: 0,
        stockSpent: 0,
        servedCount: 0,
        complaintsCount: 0,
        closingCustomers: 0,
        closingReleased: 0,
        closingSales: 0,
        closingComplaints: 0,
        repStart: this.reputation
      };
    }

    loadViewSettings() {
      let saved;
      try {
        saved = JSON.parse(localStorage.getItem(VIEW_SETTINGS_KEY));
      } catch {
        saved = null;
      }
      return {
        sensitivity: DoceTurno.clamp(Number.isFinite(saved?.sensitivity) ? saved.sensitivity : 100, 25, 200),
        fieldOfView: DoceTurno.clamp(Number.isFinite(saved?.fieldOfView) ? saved.fieldOfView : 70, 55, 95),
        effectsVolume: DoceTurno.clamp(Number.isFinite(saved?.effectsVolume) ? saved.effectsVolume : 100, 0, 100),
        ambienceVolume: DoceTurno.clamp(Number.isFinite(saved?.ambienceVolume) ? saved.ambienceVolume : 55, 0, 100),
        cameraBob: saved?.cameraBob === true,
        reducedMotion: typeof saved?.reducedMotion === 'boolean'
          ? saved.reducedMotion : Boolean(global.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      };
    }

    saveViewSettings() {
      try {
        localStorage.setItem(VIEW_SETTINGS_KEY, JSON.stringify(this.viewSettings));
      } catch {
        // Os ajustes continuam válidos para esta sessão.
      }
    }

    get owner() {
      return this.staff.find((s) => s.isOwner);
    }

    ensureOwner() {
      if (this.owner) return;
      this.staff.push(new DoceTurno.StaffEntity({
        id: 'shop_owner', name: 'Dono da loja', isOwner: true, role: 'allrounder',
        baseSpeed: 6, basePrecision: 6, baseStamina: 6
      }));
    }

    applyBusiness() {
      this.map.applyBusiness(this.business);
      this.activeTables = this.map.setActiveTableCount(this.activeTables, this.business.tables);
      this.owner.apronColor = DoceTurno.BUSINESS.cosmetics[this.business.apron]?.color || null;
    }

    promoteStaff(staff) {
      if (this.phase !== 'preshift' || !this.canPromoteStaff(staff)) return false;
      staff.careerRank += 1;
      staff.happiness = Math.min(100, staff.happiness + 12);
      this.saveGame();
      return true;
    }

    canPromoteStaff(staff) {
      if (!staff || staff.isOwner) return false;
      const rank = DoceTurno.BUSINESS.ranks[staff.careerRank + 1];
      return Boolean(rank && staff.level >= rank.level && staff.careerDays >= rank.days && staff.happiness >= rank.happiness);
    }

    changeBusiness(action, value) {
      if (this.phase !== 'preshift') return 'Esta ação está disponível antes de abrir a confeitaria.';
      const config = DoceTurno.BUSINESS;
      const business = this.business;
      let price = 0;
      if (action === 'table') {
        if (business.tables >= business.premises.capacity) return 'O imóvel já atingiu o limite de mesas.';
        price = config.tablePrice;
      } else if (action === 'premises') {
        if (!['leased', 'owned'].includes(value) || business.premisesId === 'owned' ||
            business.premisesId === value || !this.staff.some((s) => s.careerRank === 2)) {
          return 'A expansão precisa de um gerente e de um imóvel disponível.';
        }
        price = config.premises[value].setUp;
      } else if (action === 'equipment') {
        if (!Object.hasOwn(config.equipment, value) || business.equipment.has(value) ||
            business.premisesId === 'compact') return 'Equipamento extra disponível no imóvel ampliado.';
        price = config.equipment[value].price;
      } else if (action === 'cosmetic') {
        if (!Object.hasOwn(config.cosmetics, value)) return 'Cosmético indisponível.';
        price = business.cosmetics.has(value) ? 0 : config.cosmetics[value].price;
      } else if (action === 'loan' || action === 'repay') {
        const amount = Number(value);
        if (!Number.isFinite(amount) || amount <= 0 || DoceTurno.roundMoney(amount) !== amount) return 'Informe um valor válido.';
        const limit = action === 'loan' ? business.availableCredit : Math.min(this.money, business.loan);
        if (amount > limit) return 'O valor excede o limite disponível.';
        const delta = action === 'loan' ? amount : -amount;
        business.loan = DoceTurno.roundMoney(business.loan + delta);
        this.money = DoceTurno.roundMoney(this.money + delta);
        this.saveGame();
        return '';
      } else {
        return 'Ação indisponível.';
      }
      if (this.money < price && price > 0) return 'Caixa insuficiente para esta compra.';
      this.money = DoceTurno.roundMoney(this.money - price);
      if (action === 'table') business.tables += 1;
      if (action === 'premises') business.premisesId = value;
      if (action === 'equipment') business.equipment.add(value);
      if (action === 'cosmetic') {
        business.cosmetics.add(value);
        business[config.cosmetics[value].slot] = value;
      }
      this.applyBusiness();
      this.saveGame();
      return '';
    }

    callOwner() {
      const staff = this.owner;
      if (this.phase !== 'shift' || staff.schedulePhase !== 'reserve') return false;
      staff.ownerCallShift = { startHour: this.getCurrentGameHour(), endHour: 20 };
      staff.schedulePhase = 'working';
      staff.isOffSite = false;
      staff.x = this.map.entrance.x;
      staff.y = 925;
      if (this.closing) this.closingStaffIds.add(staff.id);
      this.ui.updateTopHud();
      this.ui.renderStaffBar();
      return true;
    }

    /* ==================== NEW GAME / SAVE / LOAD ==================== */
    startNewGame() {
      this.calendar = new DoceTurno.CalendarSystem(1);
      this.dayInfo = this.calendar.getDayInfo();
      this.money = DoceTurno.CONSTANTS.STARTING_MONEY;
      this.reputation = DoceTurno.CONSTANTS.STARTING_REPUTATION;
      this.business = new DoceTurno.Business();
      this.activeTables = 1;
      this.shiftElapsed = 0;
      this.closing = false;

      // Estoque inicial equilibrado (10 ingredientes)
      this.depotStock = {
        coffee: 7, flour: 7, sugar: 6, egg: 7, butter: 6,
        cream: 6, chocolate: 6, strawberry: 5, vanilla: 5, pistachio: 5
      };
      this.kitchenBench = {
        coffee: 4, flour: 4, sugar: 4, egg: 4, butter: 4,
        cream: 4, chocolate: 4, strawberry: 3, vanilla: 3, pistachio: 3
      };

      // Começa com 2 personagens multifuncionais em turnos escalonados (cobrindo 07:00 às 20:00!)
      this.staff = [
        new DoceTurno.StaffEntity({
          name: 'Clara',
          role: 'allrounder',
          shiftId: 'morning',
          lunchHour: 11,
          dayOffWeekday: 2, // Quarta-feira
          salary: 30,
          baseSpeed: 6,
          basePrecision: 6,
          baseStamina: 6,
          level: 1,
          skillPoints: 1,
          hairColor: '#5c3a21',
          skinColor: '#f6d5b8'
        }),
        new DoceTurno.StaffEntity({
          name: 'Lucas',
          role: 'allrounder',
          shiftId: 'evening',
          lunchHour: 15,
          dayOffWeekday: 3, // Quinta-feira
          salary: 30,
          baseSpeed: 5,
          basePrecision: 6,
          baseStamina: 6,
          level: 1,
          skillPoints: 1,
          hairColor: '#2c1b18',
          skinColor: '#e5b896'
        })
      ];
      this.ensureOwner();
      this.applyBusiness();

      this.possessedStaffId = null;
      this.todayMetrics = this.createEmptyMetrics();
      this.generateDailyCandidates();
      this.map.resetForNewShift();
      this.staff.forEach((s, i) => s.resetForNewShift(i, this.dayInfo));

      this.phase = 'preshift';
      this.paused = true;
      this.ui.hideTitleScreen();
      this.ui.openPreShiftModal();
      this.ui.toast('Bem-vindo ao Doce Turno! Prepare o estoque e abra a confeitaria.', 'info');
    }

    saveGame(totalDay = this.calendar.totalDay) {
      try {
        const payload = {
          version: 4,
          totalDay,
          money: this.money,
          reputation: this.reputation,
          activeTables: this.activeTables,
          business: this.business.serialize(),
          preShiftStockSpent: this.phase === 'preshift' ? this.todayMetrics.stockSpent : 0,
          depotStock: this.depotStock,
          kitchenBench: this.kitchenBench,
          staff: this.staff.map((s) => s.serialize())
        };
        localStorage.setItem(DoceTurno.CONSTANTS.SAVE_KEY, JSON.stringify(payload));
        return true;
      } catch (e) {
        return false;
      }
    }

    peekSave() {
      try {
        const raw = localStorage.getItem(DoceTurno.CONSTANTS.SAVE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
      } catch (e) {
        return null;
      }
    }

    loadGame() {
      const data = this.peekSave();
      if (!data) {
        this.startNewGame();
        return;
      }
      this.calendar = new DoceTurno.CalendarSystem(data.totalDay || 1);
      this.dayInfo = this.calendar.getDayInfo();
      this.money = typeof data.money === 'number' ? data.money : DoceTurno.CONSTANTS.STARTING_MONEY;
      this.reputation = typeof data.reputation === 'number' ? data.reputation : DoceTurno.CONSTANTS.STARTING_REPUTATION;
      this.activeTables = Number.isFinite(data.activeTables) ? data.activeTables : 1;
      this.business = new DoceTurno.Business(data.business || {}, this.activeTables);
      this.depotStock = Object.assign(
        { coffee: 6, flour: 6, sugar: 6, egg: 6, butter: 6, cream: 5, chocolate: 6, strawberry: 5, vanilla: 5, pistachio: 5 },
        data.depotStock || {}
      );
      this.kitchenBench = Object.assign(
        { coffee: 4, flour: 4, sugar: 4, egg: 4, butter: 4, cream: 4, chocolate: 4, strawberry: 3, vanilla: 3, pistachio: 3 },
        data.kitchenBench || {}
      );
      const isLegacyEconomy = !data.version || data.version < 2;
      const seenIds = new Set();
      const defaultShiftCycle = ['morning', 'evening', 'mid'];
      let refundedPoints = 0;
      this.staff = (data.staff || []).map((s, i) => {
        const clone = { ...s };
        refundedPoints += DoceTurno.SkillTreeSystem.refundLegacySkills(clone);
        if (!clone.id || seenIds.has(clone.id)) {
          clone.id = 'staff_fixed_' + Date.now().toString(36) + '_' + (i + 1);
        }
        if (isLegacyEconomy && clone.salary > 42) {
          clone.salary = Math.max(32, Math.round(clone.salary * 0.62));
        }
        if (!clone.shiftId) {
          clone.shiftId = defaultShiftCycle[i % defaultShiftCycle.length];
        }
        if (clone.dayOffWeekday == null) {
          clone.dayOffWeekday = (i + 2) % 7;
        }
        seenIds.add(clone.id);
        return new DoceTurno.StaffEntity(clone);
      });
      this.ensureOwner();
      this.applyBusiness();

      this.possessedStaffId = null;
      this.todayMetrics = this.createEmptyMetrics();
      this.todayMetrics.stockSpent = Number.isFinite(data.preShiftStockSpent) ? data.preShiftStockSpent : 0;
      this.shiftElapsed = 0;
      this.closing = false;
      this.generateDailyCandidates();
      this.map.resetForNewShift();
      this.staff.forEach((s, i) => s.resetForNewShift(i, this.dayInfo));

      this.phase = 'preshift';
      this.paused = true;
      this.ui.hideTitleScreen();
      this.ui.openPreShiftModal();
      if (refundedPoints > 0) {
        this.saveGame();
        this.ui.toast(`Árvore atualizada. ${refundedPoints} ponto(s) devolvido(s) à equipe.`, 'info');
      }
      this.ui.toast(`Jogo carregado! Dia ${this.dayInfo.totalDay} pronto para começar.`, 'success');
    }

    /* ==================== PRE-SHIFT ACTIONS ==================== */
    generateDailyCandidates() {
      const usedNames = new Set(this.staff.map((s) => s.name));
      const pool = DoceTurno.CONSTANTS.STAFF_FIRST_NAMES.filter((n) => !usedNames.has(n));
      const roles = ['waiter', 'baker', 'cashier', 'stocker', 'allrounder'];
      this.candidates = [];

      for (let i = 0; i < 4; i++) {
        const name = pool.length ? pool.splice(Math.floor(Math.random() * pool.length), 1)[0] : `Chef ${i + 1}`;
        const role = roles[(this.calendar.totalDay + i) % roles.length];
        const baseSpeed = 4 + Math.floor(Math.random() * 5);
        const basePrecision = 4 + Math.floor(Math.random() * 5);
        const baseStamina = 4 + Math.floor(Math.random() * 5);
        const score = baseSpeed + basePrecision + baseStamina;
        const salary = 28 + Math.round(score * 1.4);
        const hireFee = 55 + score * 3;

        this.candidates.push({
          id: 'cand_' + this.calendar.totalDay + '_' + i,
          name,
          role,
          baseSpeed,
          basePrecision,
          baseStamina,
          salary,
          hireFee,
          hairColor: DoceTurno.CONSTANTS.HAIR_COLORS[Math.floor(Math.random() * DoceTurno.CONSTANTS.HAIR_COLORS.length)],
          skinColor: DoceTurno.CONSTANTS.SKIN_COLORS[Math.floor(Math.random() * DoceTurno.CONSTANTS.SKIN_COLORS.length)]
        });
      }
    }

    buyIngredient(ingredientId, qty) {
      const ing = DoceTurno.CONSTANTS.INGREDIENTS[ingredientId];
      if (!ing) return;
      const cost = ing.cost * qty;
      if (this.money < cost) {
        this.sound.playError();
        this.ui.toast('Dinheiro insuficiente!', 'danger');
        return;
      }
      this.money -= cost;
      this.depotStock[ingredientId] = (this.depotStock[ingredientId] || 0) + qty;
      this.todayMetrics.stockSpent += cost;
      this.sound.playCash();
      this.ui.renderStockTab();
      this.ui.renderOverviewTab();
      this.ui.updateTopHud();
    }

    buyRecommendedStock() {
      const target = this.dayInfo.holiday ? 18 : (this.dayInfo.isWeekend ? 14 : 10);
      let boughtAny = false;
      Object.values(DoceTurno.CONSTANTS.INGREDIENTS).forEach((ing) => {
        const have = (this.depotStock[ing.id] || 0) + (this.kitchenBench[ing.id] || 0);
        const need = Math.max(0, target - have);
        if (need > 0) {
          const affordable = Math.min(need, Math.floor(this.money / ing.cost));
          if (affordable > 0) {
            this.money -= affordable * ing.cost;
            this.depotStock[ing.id] = (this.depotStock[ing.id] || 0) + affordable;
            this.todayMetrics.stockSpent += affordable * ing.cost;
            boughtAny = true;
          }
        }
      });

      if (boughtAny) {
        this.sound.playCash();
        this.ui.toast('📦 Pacote recomendado adquirido!', 'success');
        this.ui.renderStockTab();
        this.ui.renderOverviewTab();
        this.ui.updateTopHud();
      } else {
        this.ui.toast('Seu estoque já está bem abastecido para hoje!', 'info');
      }
    }

    hireCandidate(candId) {
      if (this.phase !== 'preshift' || this.staff.length >= DoceTurno.CONSTANTS.MAX_STAFF) return;
      const idx = this.candidates.findIndex((c) => c.id === candId);
      if (idx === -1) return;
      const c = this.candidates[idx];
      if (this.money < c.hireFee) {
        this.sound.playError();
        return;
      }
      this.money -= c.hireFee;
      this.candidates.splice(idx, 1);

      // Escolhe o turno menos coberto para o novo contratado
      const shiftOrder = ['morning', 'evening', 'mid'];
      const counts = { morning: 0, mid: 0, evening: 0 };
      this.staff.filter((s) => !s.isOwner || s.ownerScheduled)
        .forEach((s) => { counts[s.shiftId] = (counts[s.shiftId] || 0) + 1; });
      shiftOrder.sort((a, b) => counts[a] - counts[b]);
      const chosenShift = shiftOrder[0];

      const newStaff = new DoceTurno.StaffEntity({
        name: c.name,
        role: c.role,
        shiftId: chosenShift,
        dayOffWeekday: (this.staff.length + 2) % 7,
        salary: c.salary,
        baseSpeed: c.baseSpeed,
        basePrecision: c.basePrecision,
        baseStamina: c.baseStamina,
        level: 1,
        skillPoints: 1,
        hairColor: c.hairColor,
        skinColor: c.skinColor
      });
      newStaff.resetForNewShift(this.staff.length);
      this.staff.splice(this.staff.indexOf(this.owner), 0, newStaff);

      this.sound.playSuccess();
      this.ui.toast(`🎉 ${c.name} entrou para a equipe!`, 'success');
      this.ui.renderHRTab();
      this.ui.renderScheduleTab();
      this.ui.renderOverviewTab();
      this.ui.renderStaffBar();
      this.ui.updateTopHud();
    }

    fireStaff(staffId) {
      if (this.phase !== 'preshift') return;
      const idx = this.staff.findIndex((s) => s.id === staffId);
      if (idx === -1 || this.staff[idx].isOwner) return;
      const removed = this.staff.splice(idx, 1)[0];
      if (this.possessedStaffId === removed.id) {
        this.releasePossession();
      }
      this.sound.playClick();
      this.ui.toast(`${removed.name} foi desligado(a) da equipe.`, 'info');
      this.ui.renderHRTab();
      this.ui.renderScheduleTab();
      this.ui.renderOverviewTab();
      this.ui.renderStaffBar();
    }

    /* ==================== SHIFT LIFECYCLE ==================== */
    startShift() {
      if (this.phase !== 'preshift') return;

      this.phase = 'shift';
      this.paused = false;
      this.closing = false;
      this.doorsClosedAt = null;
      this.operationFocus = null;
      this.shiftElapsed = 0;
      this.spawnTimer = this.dayInfo.isTrainingDay ? 4 : 1.6;
      this.customers = [];
      this.entryQueue = [];
      this.cashierQueue = [];
      this.orderQueue = [];
      this.floatingTexts = [];
      this.particles = [];
      this.todayMetrics.repStart = this.reputation;

      this.map.resetForNewShift();
      this.staff.forEach((s, i) => s.resetForNewShift(i, this.dayInfo));
      const { open } = this.getOperatingHours();
      this.shiftElapsed = (open - DoceTurno.CONSTANTS.SHIFT_START_HOUR) / this.gameHoursPerSecond();

      this.possessedStaffId = null;

      this.ui.closePreShiftModal();
      this.sound.playBell();
      this.ui.toast(this.staff.some((s) => !s.isOffToday(this.dayInfo))
        ? `Confeitaria aberta às ${this.getFormattedClock()}.` : 'Sem equipe escalada para abrir hoje.', 'info');
      this.ui.updateTopHud();
      this.ui.renderStaffBar();
    }

    getDailyOverhead() {
      const extraStaff = Math.max(0, this.staff.filter((s) => !s.isOwner).length - 2);
      return DoceTurno.CONSTANTS.DAILY_FIXED_OVERHEAD + extraStaff * DoceTurno.CONSTANTS.OVERHEAD_PER_EXTRA_STAFF +
        this.business.premises.rent;
    }

    endShift() {
      if (this.phase !== 'shift') return;

      this.phase = 'postshift';
      this.releasePossession();
      this.paused = true;
      this.sound.playBell();

      let salariesPaid = 0;
      let performanceBonusesPaid = 0;
      let overtimePaid = 0;
      const hasManager = this.staff.some((s) => s.careerRank === 2 && !s.isOffToday(this.dayInfo));
      const resigned = new Set();

      // Avaliação de progressão / regressão dinâmica, folgas, férias e pagamento
      const staffReport = this.staff.map((s) => {
        const offReason = s.isOffToday(this.dayInfo);
        const basePay = s.getEffectiveSalary();
        const perfBonus = offReason ? 0 : s.getPerformanceBonus();
        const overtime = DoceTurno.roundMoney(basePay / 8 * s.overtimeHours * DoceTurno.BUSINESS.overtimeMultiplier);
        const totalPay = DoceTurno.roundMoney(basePay + perfBonus + overtime);
        salariesPaid += basePay;
        performanceBonusesPaid += perfBonus;
        overtimePaid += overtime;

        let note = '';
        if (offReason === 'reserve') {
          note = 'Dono fora da escala';
        } else if (offReason === 'vacation') {
          s.idleDays = 0;
          s.vacationDaysLeft = Math.max(0, s.vacationDaysLeft - 1);
          if (s.vacationDaysLeft === 0) {
            DoceTurno.SkillTreeSystem.grantXp(s, 15);
            s.xpDeltaToday += 15;
            note = '🌴 Retornou das férias revigorado (+15 XP)';
          } else {
            note = `🌴 Em férias (restam ${s.vacationDaysLeft}d)`;
          }
        } else if (offReason === 'day_off') {
          s.idleDays = 0;
          note = '🏖️ Folga semanal remunerada';
        } else if (!s.isOwner) {
          s.daysWorkedSinceVacation += 1;
          if (s.tasksCompletedToday === 0) {
            s.idleDays += 1;
            if (s.idleDays >= 2) {
              const reg = DoceTurno.SkillTreeSystem.applyRegression(s, 15, 'Ociosidade');
              s.xpDeltaToday -= 15;
              note = reg.regressedLevel ? 'Regrediu de nível por ociosidade' : 'Penalidade por ociosidade';
            } else {
              note = 'Ocioso hoje';
            }
          } else {
            s.idleDays = 0;
            if (s.exhaustedTimeToday > 22) {
              const reg = DoceTurno.SkillTreeSystem.applyRegression(s, 12, 'Exaustão');
              s.xpDeltaToday -= 12;
              note = reg.regressedLevel ? 'Regrediu por exaustão' : 'Trabalhou exausto (-12 XP)';
            } else if (s.errorsToday === 0 && s.tasksCompletedToday >= 4) {
              DoceTurno.SkillTreeSystem.grantXp(s, 12);
              s.xpDeltaToday += 12;
              note = 'Turno impecável (+12 XP)';
            }
          }
        }
        if (!s.isOwner) {
          if (!offReason) s.careerDays += 1;
          const morale = offReason ? 7 : 4 + (hasManager ? 2 : 0) + Math.min(5, s.tipsToday / 2) -
            Math.min(13, s.overtimeHours * 4) - Math.min(9, s.exhaustedTimeToday / 4) -
            Math.min(7, this.todayMetrics.complaintsCount * 1.1);
          s.happiness = DoceTurno.clamp(Math.round(s.happiness + morale), 0, 100);
          s.unhappyDays = s.happiness < 30 ? s.unhappyDays + 1 : 0;
          if (s.unhappyDays >= 2) {
            resigned.add(s.id);
            note = 'Pediu demissão após dois dias com felicidade abaixo de 30%';
          }
        }
        return {
          name: s.name,
          level: s.level,
          tasks: s.tasksCompletedToday,
          xpDelta: s.xpDeltaToday,
          basePay,
          perfBonus,
          overtime,
          overtimeHours: s.overtimeHours,
          tips: s.tipsToday,
          happiness: s.isOwner ? null : s.happiness,
          totalPay,
          note
        };
      });

      const overheadPaid = this.getDailyOverhead();
      const interestPaid = DoceTurno.roundMoney(this.business.loan * DoceTurno.BUSINESS.interestRate);
      this.money = DoceTurno.roundMoney(this.money - salariesPaid - performanceBonusesPaid - overtimePaid - overheadPaid - interestPaid);
      this.staff = this.staff.filter((s) => !resigned.has(s.id));

      const netProfit = DoceTurno.roundMoney(
        this.todayMetrics.salesRevenue -
        this.todayMetrics.stockSpent -
        salariesPaid -
        performanceBonusesPaid -
        overtimePaid -
        overheadPaid -
        interestPaid);

      const summary = {
        dayInfo: this.dayInfo,
        closedAt: this.getFormattedClock(),
        doorsClosedAt: this.doorsClosedAt,
        closingCustomers: this.todayMetrics.closingCustomers,
        closingReleased: this.todayMetrics.closingReleased,
        closingPolicy: this.business.closingPolicy,
        closingSales: this.todayMetrics.closingSales,
        closingComplaints: this.todayMetrics.closingComplaints,
        salesRevenue: this.todayMetrics.salesRevenue,
        tipsRevenue: this.todayMetrics.tipsRevenue,
        stockSpent: this.todayMetrics.stockSpent,
        salariesPaid,
        performanceBonusesPaid,
        overtimePaid,
        interestPaid,
        overheadPaid,
        netProfit,
        servedCount: this.todayMetrics.servedCount,
        complaintsCount: this.todayMetrics.complaintsCount,
        repDelta: this.reputation - this.todayMetrics.repStart,
        staffReport
      };

      if (this.money < -this.business.worth) {
        this.phase = 'gameover';
        const reason = `O caixa ficou em ${DoceTurno.formatMoney(this.money)}, abaixo do limite dado pelo patrimônio de ${DoceTurno.formatMoney(this.business.worth)}.`;
        localStorage.removeItem(DoceTurno.CONSTANTS.SAVE_KEY);
        this.ui.openGameOverModal(reason);
        return;
      }

      // O relatório continua no dia encerrado; a retomada começa na manhã seguinte.
      summary.saved = this.saveGame(this.calendar.totalDay + 1);
      this.ui.openPostShiftModal(summary);
    }

    advanceToNextMorning() {
      if (this.phase !== 'postshift') return;

      this.calendar.advanceDay();
      this.dayInfo = this.calendar.getDayInfo();
      this.shiftElapsed = 0;
      this.closing = false;
      this.todayMetrics = this.createEmptyMetrics();
      this.generateDailyCandidates();
      this.phase = 'preshift';
      this.paused = true;
      this.staff.forEach((s, i) => s.resetForNewShift(i, this.dayInfo));
      this.saveGame();
      this.ui.closePostShiftModal();
      this.ui.openPreShiftModal();
    }

    /* ==================== GAMEPLAY HELPERS ==================== */
    getReputationPriceMultiplier() {
      // Balanceado: Reputação 50 = 1.02x; Reputação 100 = 1.22x; Reputação 10 = 0.86x
      return 0.82 + (this.reputation / 100) * 0.40;
    }

    setActiveTables(newCount) {
      if (this.phase !== 'preshift') return;
      const clamped = this.map.setActiveTableCount(newCount, this.business.tables);
      if (clamped === this.activeTables) return;
      this.activeTables = clamped;
      this.saveGame();
      this.sound.playClick();
      this.ui.toast(`🪑 Salão ajustado para ${this.activeTables} mesa(s) ativa(s).`, 'info');
      this.ui.updateTopHud();
      if (this.phase === 'preshift') {
        this.ui.renderOverviewTab();
      }
    }

    getRecipePrice(recipeId) {
      const rec = DoceTurno.CONSTANTS.RECIPES[recipeId];
      if (!rec) return 0;
      const ingCost = rec.steps.reduce((sum, st) => sum + DoceTurno.CONSTANTS.INGREDIENTS[st.ingredient].cost, 0);
      const rawPrice = Math.round(rec.basePrice * this.getReputationPriceMultiplier() * this.dayInfo.priceBonus);
      // Garante que nenhuma receita seja vendida mais barata que seus ingredientes (margem mínima segura)
      return Math.max(Math.ceil(ingCost * 1.8), rawPrice);
    }

    gameHoursPerSecond() {
      const c = DoceTurno.CONSTANTS;
      return (c.SHIFT_END_HOUR - c.SHIFT_START_HOUR) / c.SHIFT_DURATION_REAL_SEC;
    }

    getCurrentGameHour() {
      return DoceTurno.CONSTANTS.SHIFT_START_HOUR + this.shiftElapsed * this.gameHoursPerSecond();
    }

    getOperatingHours() {
      const c = DoceTurno.CONSTANTS;
      const shifts = this.staff.filter((s) => !s.isOffToday(this.dayInfo)).map((s) => s.getShiftConfig());
      const open = shifts.length ? Math.min(...shifts.map((s) => s.startHour)) : c.SHIFT_START_HOUR;
      const regularEnd = Math.max(c.SHIFT_START_HOUR, ...shifts.map((s) => s.endHour));
      const close = Math.min(c.SHIFT_END_HOUR, regularEnd + (shifts.length && this.business.extraCoverage ? 2 : 0));
      return { open, regularEnd, close };
    }

    canWorkOvertime(staff) {
      if (this.closing) return this.closingStaffIds.has(staff.id);
      if (!this.business.extraCoverage || staff.isOffToday(this.dayInfo)) return false;
      const { regularEnd, close } = this.getOperatingHours();
      return staff.getShiftConfig().endHour === regularEnd && this.getCurrentGameHour() < close;
    }

    getClosingTeam(regularEnd) {
      return this.staff.filter((s) => !s.isOffToday(this.dayInfo) && s.getShiftConfig().endHour === regularEnd);
    }

    startClosing(regularEnd) {
      this.closing = true;
      this.doorsClosedAt = this.getFormattedClock();
      this.todayMetrics.closingCustomers = this.getPendingCustomers().length;
      this.closingStaffIds = new Set(this.getClosingTeam(regularEnd).map((s) => s.id));
      this.closingLeadId = null;
      this.ui.toast('Portas fechadas para novas chegadas. A equipe termina os atendimentos em andamento.', 'info');
    }

    adjustClosingCoverage(pendingCount) {
      if (this.business.closingPolicy !== 'peak') return;
      if (this.business.ownerOnPeak && pendingCount >= 3 && this.callOwner()) {
        this.ui.toast('O dono veio apoiar o fechamento.', 'info');
      }
      if (!this.closingStaffIds.size || (pendingCount > 0 && this.closingStaffIds.size === 1)) return;
      const team = this.staff.filter((s) => this.closingStaffIds.has(s.id));
      if (!team.length) return;
      if (!this.closingLeadId) {
        const present = team.filter((s) => s.isAvailableForControl());
        const candidates = present.length ? present : team;
        this.closingLeadId = (candidates.find((s) => s.isOwner) ||
          candidates.find((s) => s.role === 'allrounder') || candidates[0]).id;
      }

      // Um responsável cobre até dois clientes. Depois da entrada fechar, a demanda só diminui.
      const required = Math.ceil(pendingCount / 2);
      if (team.length <= required) return;
      const releasable = team.filter((s) => (!pendingCount || s.id !== this.closingLeadId) && s.id !== this.possessedStaffId &&
        !s.isOwner && !s.marketRun && !s.carrying.length &&
        !['attend_station', 'finish_station'].includes(s.aiTask?.type));
      for (const staff of releasable.slice(0, team.length - required)) {
        this.closingStaffIds.delete(staff.id);
        this.todayMetrics.closingReleased += 1;
      }
    }

    getPendingCustomers() {
      return this.customers.filter((c) => IN_SERVICE.has(c.state));
    }

    canFinishClosing() {
      return this.getPendingCustomers().length === 0 && !this.staff.some((s) => s.marketRun);
    }

    grantStaffVacation(staffId) {
      const st = this.staff.find((s) => s.id === staffId);
      if (!st || !st.canTakeVacation()) return false;
      st.vacationDaysLeft = 3; // 3 dias de férias remuneradas
      st.daysWorkedSinceVacation = 0;
      this.sound.playSuccess();
      this.ui.toast(`🌴 ${st.name} entrou em férias remuneradas por 3 dias!`, 'success');
      if (this.phase === 'preshift') {
        this.ui.renderScheduleTab();
        this.ui.renderHRTab();
        this.ui.renderStaffBar();
      }
      return true;
    }

    getHourlyCoverage() {
      const start = DoceTurno.CONSTANTS.SHIFT_START_HOUR;
      const end = DoceTurno.CONSTANTS.SHIFT_END_HOUR;
      const hours = [];
      const operating = this.getOperatingHours();
      for (let h = start; h < end; h++) {
        let working = 0;
        let lunch = 0;
        this.staff.forEach((s) => {
          if (s.isOffToday(this.dayInfo)) return;
          const cfg = s.getShiftConfig();
          const endHour = cfg.endHour === operating.regularEnd ? operating.close : cfg.endHour;
          if (h >= cfg.startHour && h < endHour) {
            if (h === s.lunchHour) lunch += 1;
            else working += 1;
          }
        });
        hours.push({ hour: h, working, lunch });
      }
      return hours;
    }

    getFormattedClock() {
      const mins = Math.floor(this.getCurrentGameHour() * 60 + 0.00001);
      const h = Math.floor(mins / 60) % 24;
      const m = mins % 60;
      return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + (mins >= 1440 ? ' (+1d)' : '');
    }

    getPossessedStaff() {
      if (!this.possessedStaffId) return null;
      return this.staff.find((s) => s.id === this.possessedStaffId) || null;
    }

    getFirstPersonStaff() {
      return this.phase === 'shift' && this.firstPerson?.ready ? this.getPossessedStaff() : null;
    }

    clearMovement() {
      Object.assign(this.input, { up: false, down: false, left: false, right: false });
    }

    syncFirstPerson(staff = this.getFirstPersonStaff()) {
      if (!this.firstPerson) return;
      if (staff) {
        this.firstPerson.enter(staff);
      } else {
        this.firstPerson.leave();
      }
      this.ui.showFirstPerson(Boolean(staff));
    }

    togglePossessStaff(staffId) {
      if (this.phase !== 'shift') return;
      if (this.possessedStaffId === staffId) {
        this.releasePossession();
        return;
      } else {
        const st = this.staff.find((s) => s.id === staffId);
        if (!st) return;
        if (st.schedulePhase === 'reserve') this.callOwner();
        if (st.marketRun) {
          this.ui.toast(`🛒 ${st.name} está no mercado no momento!`, 'info');
          return;
        }
        if (st.schedulePhase === 'day_off') {
          this.ui.toast(`🏖️ ${st.name} está de folga semanal hoje!`, 'info');
          return;
        }
        if (st.schedulePhase === 'vacation') {
          this.ui.toast(`🌴 ${st.name} está de férias (faltam ${st.vacationDaysLeft} dia(s))!`, 'info');
          return;
        }
        if (st.schedulePhase === 'lunch') {
          this.ui.toast(`🍽️ ${st.name} está em horário de almoço (${st.lunchHour}h–${st.lunchHour + 1}h)!`, 'info');
          return;
        }
        if (st.schedulePhase === 'before_shift') {
          this.ui.toast(`🕗 ${st.name} só entra no turno às ${st.getShiftConfig().startHour}:00!`, 'info');
          return;
        }
        if (st.schedulePhase === 'leaving_shift' || st.schedulePhase === 'after_shift') {
          this.ui.toast(`👋 ${st.name} já completou suas 8h de trabalho hoje!`, 'info');
          return;
        }
        this.possessedStaffId = st.id;
        st.aiTask = null;
        this.clearMovement();
        this.syncFirstPerson();
        if (this.getFirstPersonStaff()) this.firstPerson.captureMouse();
        this.sound.playClick();
      }
      this.ui.updateTopHud();
      this.ui.renderStaffBar();
    }

    getMissingIngredients() {
      return Object.keys(DoceTurno.CONSTANTS.INGREDIENTS).filter(
        (k) => (this.depotStock[k] || 0) + (this.kitchenBench[k] || 0) <= 1
      );
    }

    sendStaffToMarket(staffId, items) {
      if (this.phase !== 'shift') return false;
      const st = this.staff.find((s) => s.id === staffId);
      if (!st || !st.isAvailableForControl()) {
        this.ui.toast('Este funcionário não está disponível para ir ao mercado.', 'danger');
        return false;
      }
      if (!items || !items.length) return false;

      const markup = DoceTurno.CONSTANTS.MARKET_URGENT_MARKUP;
      const totalCost = items.reduce((sum, entry) => {
        const ing = DoceTurno.CONSTANTS.INGREDIENTS[entry.ingredient];
        return sum + Math.round(ing.cost * entry.qty * markup);
      }, 0);

      if (this.money < totalCost) {
        this.sound.playError();
        this.ui.toast(`Dinheiro insuficiente! Precisa de ${DoceTurno.formatMoney(totalCost)}.`, 'danger');
        return false;
      }

      this.money -= totalCost;
      this.todayMetrics.stockSpent += totalCost;
      st.sendToMarket(items, this);
      this.sound.playCash();
      this.ui.toast(`🛒 ${st.name} foi ao mercado buscar insumos (${DoceTurno.formatMoney(totalCost)})!`, 'info');
      this.ui.updateTopHud();
      this.ui.renderStaffBar();
      return true;
    }

    releasePossession() {
      if (this.possessedStaffId) {
        this.possessedStaffId = null;
        this.clearMovement();
        if (this.firstPerson?.staffId) {
          this.camera.mode = 'overview';
          this.camera.x = this.map.width / 2;
          this.camera.y = this.map.height / 2;
          this.camera.zoom = Math.min(this.canvas.width / this.map.width, this.canvas.height / this.map.height);
        }
        this.syncFirstPerson(null);
        this.sound.playClick();
        this.ui.updateTopHud();
        this.ui.renderStaffBar();
      }
    }

    cycleSpeed() {
      const speeds = [1, 1.5, 2];
      const nextIdx = (speeds.indexOf(this.timeScale) + 1) % speeds.length;
      this.timeScale = speeds[nextIdx];
      this.sound.playClick();
      this.ui.updateTopHud();
    }

    togglePause() {
      if (this.phase !== 'shift') return;
      this.paused = !this.paused;
      this.sound.playClick();
      this.ui.updateTopHud();
    }

    spawnFloatingText(x, y, text, color) {
      this.floatingTexts.push({ x, y, text, color, life: 1.45, maxLife: 1.45 });
    }

    spawnParticles(x, y, color, count, kind) {
      const n = count || 6;
      for (let i = 0; i < n; i++) {
        const angle = (Math.PI * 2 * i) / n + (Math.random() - 0.5) * 0.6;
        const speed = kind === 'steam' ? 14 + Math.random() * 14 : 32 + Math.random() * 48;
        this.particles.push({
          x: x + (Math.random() - 0.5) * 10,
          y: y + (Math.random() - 0.5) * 6,
          vx: kind === 'steam' ? (Math.random() - 0.5) * 10 : Math.cos(angle) * speed,
          vy: kind === 'steam' ? -speed : Math.sin(angle) * speed - 22,
          color: color || '#f4c152',
          size: kind === 'steam' ? 4 + Math.random() * 4 : 3 + Math.random() * 3,
          kind: kind || 'dot',
          life: kind === 'steam' ? 0.9 + Math.random() * 0.4 : 0.65 + Math.random() * 0.35,
          maxLife: kind === 'steam' ? 1.3 : 1.0
        });
      }
    }

    getLowestBenchIngredient(allowHigh, thresholdBonus = 0) {
      let bestKey = null;
      let lowestRatio = allowHigh ? 0.99 : 0.55 + thresholdBonus;
      for (const key of Object.keys(DoceTurno.CONSTANTS.INGREDIENTS)) {
        if ((this.depotStock[key] || 0) <= 0) continue;
        const maxB = DoceTurno.CONSTANTS.INGREDIENTS[key].benchMax;
        const ratio = (this.kitchenBench[key] || 0) / maxB;
        if (ratio < lowestRatio) {
          lowestRatio = ratio;
          bestKey = key;
        }
      }
      return bestKey;
    }

    getRemainingCustomerSteps(customer) {
      const steps = DoceTurno.CONSTANTS.RECIPES[customer.desiredRecipeId].steps;
      if (['queued', 'walking_to_seat', 'waiting_order'].includes(customer.state)) return steps;
      if (customer.state !== 'waiting_food') return [];
      const order = this.orderQueue.find((entry) => entry.id === customer.orderId);
      if (!order) return [];
      if (!order.inProgress) return steps;
      const job = this.map.stations.find((s) => s.activeJob?.orderId === order.id)?.activeJob;
      if (job) return steps.slice(job.stepIdx + 1);
      const partial = this.staff.flatMap((s) => s.carrying).concat(this.map.getStation('pass_counter').items)
        .find((item) => item.kind === 'partial' && item.orderId === order.id);
      return partial ? steps.slice(partial.stepIdx) : steps;
    }

    getUrgentRestockIngredient(excludeStaffId) {
      const incoming = new Set();
      for (const staff of this.staff) {
        for (const item of staff.carrying) {
          if (item.kind === 'crate') incoming.add(item.ingredient);
        }
        for (const item of staff.marketRun?.items || []) incoming.add(item.ingredient);
      }
      for (const customer of this.getPendingCustomers()) {
        const step = this.getRemainingCustomerSteps(customer)[0];
        if (step && this.kitchenBench[step.ingredient] <= 0 && this.depotStock[step.ingredient] > 0 &&
            !incoming.has(step.ingredient) && !this.isTaskClaimed('restock', step.ingredient, excludeStaffId)) {
          return step.ingredient;
        }
      }
      return null;
    }

    getAvailableRecipes(weights, remainingSeconds) {
      const recipes = DoceTurno.CONSTANTS.RECIPES;
      const supply = { ...this.depotStock };
      for (const [ingredient, quantity] of Object.entries(this.kitchenBench)) supply[ingredient] += quantity;
      for (const staff of this.staff) {
        for (const item of staff.carrying) {
          if (item.kind === 'crate') supply[item.ingredient] += item.amount;
        }
      }
      let pendingSeconds = 0;
      for (const customer of this.getPendingCustomers()) {
        const steps = this.getRemainingCustomerSteps(customer);
        for (const step of steps) supply[step.ingredient] -= 1;
        pendingSeconds += steps.length
          ? 13 + steps.reduce((total, step) => total + step.duration * 1.35, 0)
          : 4;
      }
      const lastRound = remainingSeconds <= DoceTurno.CONSTANTS.LAST_ROUND_SECONDS;
      const capacity = Math.max(1, this.staff.filter((s) => s.isAvailableForControl()).length);
      return weights.filter(({ id }) => {
        const ingredients = { ...supply };
        const { steps } = recipes[id];
        const serviceSeconds = 24 + steps.reduce((total, step) => total + step.duration * 1.35, 0);
        return steps.every((step) => --ingredients[step.ingredient] >= 0) &&
          (!lastRound || (pendingSeconds / capacity + serviceSeconds <= remainingSeconds + 16));
      });
    }

    getOperationAlerts() {
      if (this.phase !== 'shift') return [];
      const alerts = [];
      if (this.cashierQueue.length >= (this.closing ? 1 : 2)) {
        alerts.push({ id: 'cashier', stationId: 'cashier_1', text: `Caixa · ${this.cashierQueue.length} na fila` });
      }

      const { RECIPES, INGREDIENTS } = DoceTurno.CONSTANTS;
      for (const customer of this.customers) {
        if (customer.state !== 'waiting_food') continue;
        const order = this.orderQueue.find((entry) => entry.id === customer.orderId);
        const step = this.getRemainingCustomerSteps(customer)[0];
        if (!order || !step) continue;
        const recipe = RECIPES[order.recipeId];
        const seat = this.map.getStation(customer?.seatId);
        const location = seat ? ` · ${seat.label}` : '';
        if (this.kitchenBench[step.ingredient] <= 0) {
          const canRestock = this.depotStock[step.ingredient] > 0;
          alerts.push({
            id: order.id, ingredientId: step.ingredient,
            stationId: canRestock ? 'depot' : 'kitchen_bench',
            text: `${recipe.short}${location} · ${canRestock ? 'Repor' : 'Comprar'} ${INGREDIENTS[step.ingredient].name}`
          });
          continue;
        }
        if (order.inProgress || (!this.closing && this.shiftElapsed - order.createdAt < 7)) continue;
        const station = this.map.getStationsByType(step.stationType).find((s) => !s.activeJob)
          || this.map.getStationsByType(step.stationType)[0];
        const reason = station.activeJob ? 'Estação ocupada' : 'Aguardando preparo';
        alerts.push({
          id: order.id, orderId: order.id, stationId: station.id,
          text: `${recipe.short}${location} · ${reason}`
        });
      }

      for (const customer of this.customers) {
        if (customer.state !== 'waiting_order' ||
            (!this.closing && customer.patience / customer.maxPatience > 0.82)) continue;
        const station = this.map.getStation(customer.seatId);
        if (station) {
          alerts.push({ id: customer.id, stationId: station.id, text: `${station.label} · Pedido ainda não anotado` });
        }
      }
      return alerts.slice(0, 4);
    }

    focusOperation(alertId) {
      const alert = this.getOperationAlerts().find((item) => item.id === alertId);
      if (!alert) return;
      this.operationFocus = { ...alert, until: this.shiftElapsed + 20 };
      this.camera.mode = 'overview';
      this.ui.updateTopHud();
    }

    getOperationFocus() {
      return this.phase === 'shift' && this.operationFocus?.until > this.shiftElapsed ? this.operationFocus : null;
    }

    getGuidanceStation(staff) {
      const item = staff.carrying[0];
      if (item?.kind === 'crate') return this.map.getStation('kitchen_bench');
      if (item?.kind === 'partial') {
        const step = DoceTurno.CONSTANTS.RECIPES[item.recipeId].steps[item.stepIdx];
        const stations = this.map.getStationsByType(step.stationType);
        return stations.find((station) => !station.activeJob) || stations[0];
      }
      if (item?.kind === 'dish') {
        const customer = this.customers.find((person) =>
          person.orderId === item.orderId && person.state === 'waiting_food');
        if (customer) return this.map.getStation(customer.seatId);
      }
      return this.map.getStation(this.getOperationFocus()?.stationId);
    }

    getProductionState(station, staff) {
      const job = station?.activeJob;
      if (!job) return 'idle';
      if (job.progress >= 1) return 'ready';
      if (staff && !job.qteUsed) {
        const { start, end } = staff.getTurboWindow(job);
        if (job.progress >= start && job.progress <= end) return 'turbo';
      }
      return 'working';
    }

    getStationAudio(station) {
      const player = this.getFirstPersonStaff();
      if (!player) return { gain: 0.58, pan: 0 };
      const dx = station.x - player.x;
      const dy = station.y - player.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= 510) return null;
      const { right } = this.firstPerson.getBasis();
      const wall = this.map.getNavigation().hasWallBetween(player, station);
      return {
        gain: ((510 - distance) / 510) ** 1.4 * (wall ? 0.28 : 1),
        pan: distance > 0 ? DoceTurno.clamp((dx * right[0] + dy * right[2]) / distance, -1, 1) : 0
      };
    }

    advanceProduction(station, amount) {
      const job = station.activeJob;
      if (!job || job.progress >= 1) return;
      job.progress = Math.min(1, job.progress + amount);
      if (job.progress === 1) {
        const spatial = this.getStationAudio(station);
        if (spatial) this.sound.playStationReady(spatial);
      }
    }

    isTaskClaimed(type, targetId, excludeStaffId) {
      return this.staff.some((s) => {
        if (s.id === excludeStaffId || s.id === this.possessedStaffId || !s.aiTask) return false;
        if (s.aiTask.type !== type) return false;
        if (!targetId) return true;
        return (
          s.aiTask.customerId === targetId ||
          s.aiTask.stationId === targetId ||
          s.aiTask.orderId === targetId ||
          s.aiTask.ingredient === targetId
        );
      });
    }

    isProductionStationClaimed(stationId, excludeStaffId) {
      return this.staff.some((staff) => staff.id !== excludeStaffId &&
        staff.id !== this.possessedStaffId && staff.isAvailableForControl() &&
        staff.aiTask?.stationId === stationId && PRODUCTION_TASKS.has(staff.aiTask.type));
    }

    findClosestStation(staff, stations) {
      if (stations.length <= 1) return stations[0] || null;
      const navigation = this.map.getNavigation();
      let bestDistance = Infinity;
      let closest = null;
      for (const station of stations) {
        const length = navigation.routeLength(staff, station.interactPos);
        if (length < bestDistance) {
          bestDistance = length;
          closest = station;
        }
      }
      return closest;
    }

    isCustomerTargetedByOther(customerId, excludeStaffId) {
      return this.staff.some(
        (s) => s.id !== excludeStaffId && s.aiTask && s.aiTask.type === 'deliver_dish' && s.aiTask.customerId === customerId
      );
    }

    spawnCustomer(remainingSeconds = Infinity) {
      if (this.closing) return;
      // Limite de clientes proporcional às mesas ativas (reduzir mesas protege contra superlotação!)
      const maxSimultaneous = this.activeTables + 5;
      if (this.entryQueue.length >= Math.ceil(this.activeTables / 2)) return;
      if (this.customers.length >= maxSimultaneous) return;

      // Escolhe entre as 9 receitas conforme dia da semana / festivo / clima
      const wComplex = this.dayInfo.complexDemandWeight;
      const weights = this.dayInfo.isTrainingDay ? [
        { id: 'espresso', w: 1.4 },
        { id: 'cappuccino', w: 1.0 },
        { id: 'cupcake', w: 0.6 }
      ] : [
        { id: 'espresso', w: 1.1 * this.dayInfo.weather.coffeeBoost },
        { id: 'cappuccino', w: 0.9 * this.dayInfo.weather.coffeeBoost },
        { id: 'cupcake', w: 0.9 * wComplex },
        { id: 'brownie', w: 0.8 * wComplex },
        { id: 'croissant', w: 0.8 * wComplex },
        { id: 'pudding', w: 0.78 * wComplex },
        { id: 'tart', w: 0.52 * wComplex },
        { id: 'cheesecake', w: 0.50 * wComplex },
        { id: 'macaron', w: 0.48 * wComplex }
      ];
      const available = this.getAvailableRecipes(weights, remainingSeconds);
      if (!available.length) return;
      let recipeId = available[0].id;
      // O primeiro atendimento ensina o ciclo com uma receita de uma etapa.
      if (!this.dayInfo.isTrainingDay || this.todayMetrics.servedCount > 0 || recipeId !== 'espresso') {
        const totalW = available.reduce((acc, item) => acc + item.w, 0);
        let r = Math.random() * totalW;
        for (const item of available) {
          r -= item.w;
          if (r < 0) {
            recipeId = item.id;
            break;
          }
        }
      }

      const name = DoceTurno.CONSTANTS.CUSTOMER_NAMES[
        Math.floor(Math.random() * DoceTurno.CONSTANTS.CUSTOMER_NAMES.length)
      ];
      const cust = new DoceTurno.CustomerEntity({
        name,
        desiredRecipeId: recipeId,
        x: this.map.entrance.x,
        y: this.map.entrance.y,
        shirtColor: SHIRT_COLORS[Math.floor(Math.random() * SHIRT_COLORS.length)],
        maxPatience: this.dayInfo.holiday ? 108 : 120
      });

      this.customers.push(cust);
      this.entryQueue.push(cust);
      this.repositionEntryQueue();
    }

    repositionEntryQueue() {
      this.entryQueue.forEach((c, idx) => {
        const spot = this.map.entryQueueSpots[Math.min(idx, this.map.entryQueueSpots.length - 1)];
        c.targetX = spot.x;
        c.targetY = spot.y;
      });
    }

    completeCustomerPayment(cust, cashierStaff) {
      if (cust.state !== 'waiting_pay') return;
      const price = this.getRecipePrice(cust.desiredRecipeId);
      const cashierTip = cashierStaff ? cashierStaff.getModifiers().tipBonus : 0;
      // Gorjetas justas (6% a 15% base + bônus de habilidade)
      const tipRate = 0.06 + cust.servedPatienceRatio * 0.09 + ((cust.servedTipBonus || 0) + cashierTip) * 0.65;
      const tip = Math.round(price * tipRate);

      const recipient = this.staff.find((s) => s.id === cust.servedByStaffId) || cashierStaff;
      this.money = DoceTurno.roundMoney(this.money + price);
      this.todayMetrics.salesRevenue += price;
      if (recipient) {
        recipient.tipsToday += tip;
        recipient.tipsTotal += tip;
        this.todayMetrics.tipsRevenue += tip;
      }
      this.todayMetrics.servedCount += 1;
      if (this.closing) this.todayMetrics.closingSales += 1;

      const repGain = cust.servedPatienceRatio > 0.65 ? 1.5 : 0.8;
      this.reputation = DoceTurno.clamp(this.reputation + repGain, 0, 100);

      cust.state = 'leaving_happy';
      cust.targetX = this.map.exit.x;
      cust.targetY = this.map.exit.y;

      this.sound.playCash();
      this.spawnParticles(cust.x, cust.y - 20, '#f4c152', 7, 'coin');
      this.spawnFloatingText(cust.x, cust.y - 36, `+${DoceTurno.formatMoney(price)} no caixa`, '#5ec28c');
      if (recipient && tip) this.spawnFloatingText(cust.x, cust.y - 62, `+${DoceTurno.formatMoney(tip)} · ${recipient.name}`, '#f4c152');
      if (cashierStaff) cashierStaff.recordSuccess(this, 11);
    }

    registerComplaint(cust) {
      this.todayMetrics.complaintsCount += 1;
      if (this.closing) this.todayMetrics.closingComplaints += 1;
      this.reputation = DoceTurno.clamp(this.reputation - 4.5, 0, 100);
      this.sound.playComplaint();
      this.spawnFloatingText(cust.x, cust.y - 40, '😡 Reclamação! -4.5 ★', '#e45757');
      this.ui.toast(`😡 ${cust.name} perdeu a paciência e fez uma reclamação!`, 'danger');
    }

    cycleCameraMode() {
      if (this.getFirstPersonStaff()) {
        this.releasePossession();
        return;
      }
      const modes = ['auto', 'follow', 'overview'];
      const idx = (modes.indexOf(this.camera.mode) + 1) % modes.length;
      this.camera.mode = modes[idx];
      this.sound.playClick();
      const labels = {
        auto: '🎥 Câmera: Automática (Zoom ao controlar)',
        follow: '🎥 Câmera: Aproximada (Imersiva)',
        overview: '🎥 Câmera: Panorâmica (Mapa inteiro)'
      };
      this.ui.toast(labels[this.camera.mode], 'info');
      this.ui.updateTopHud();
    }

    updateCamera(rawDt) {
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      const mw = this.map.width;
      const mh = this.map.height;
      const fitZoom = Math.min(cw / mw, ch / mh);

      const possessed = this.getPossessedStaff();
      const shouldFollow =
        (this.camera.mode === 'follow' && (possessed || this.staff[0])) ||
        (this.camera.mode === 'auto' && this.phase === 'shift' && !!possessed);

      let targetZoom = fitZoom;
      let targetX = mw / 2;
      let targetY = mh / 2;

      if (shouldFollow) {
        const focus = possessed || this.staff[0];
        targetZoom = 0.96;
        targetX = focus.x;
        targetY = focus.y;
      }

      const lerp = this.viewSettings.reducedMotion ? 1 : 1 - Math.exp(-5.5 * rawDt);
      this.camera.zoom += (targetZoom - this.camera.zoom) * lerp;
      this.camera.x += (targetX - this.camera.x) * lerp;
      this.camera.y += (targetY - this.camera.y) * lerp;

      // Mantém a câmera dentro dos limites do mundo
      const halfW = (cw / 2) / this.camera.zoom;
      const halfH = (ch / 2) / this.camera.zoom;
      if (halfW * 2 >= mw) {
        this.camera.x = mw / 2;
      } else {
        this.camera.x = DoceTurno.clamp(this.camera.x, halfW, mw - halfW);
      }
      if (halfH * 2 >= mh) {
        this.camera.y = mh / 2;
      } else {
        this.camera.y = DoceTurno.clamp(this.camera.y, halfH, mh - halfH);
      }
    }

    screenToWorld(canvasX, canvasY) {
      const cw = this.canvas.width;
      const ch = this.canvas.height;
      return {
        x: (canvasX - cw / 2) / this.camera.zoom + this.camera.x,
        y: (canvasY - ch / 2) / this.camera.zoom + this.camera.y
      };
    }

    /* ==================== MAIN LOOP ==================== */
    tick(now) {
      const rawDt = Math.min(0.05, (now - this.lastFrameTime) / 1000);
      this.lastFrameTime = now;

      if (this.phase === 'shift' && !this.paused) {
        const dt = rawDt * this.timeScale;
        this.updateShift(dt);
      }

      const staff = this.getFirstPersonStaff();
      if (!staff && this.firstPerson?.staffId) {
        this.clearMovement();
        this.camera.mode = 'overview';
        this.syncFirstPerson(null);
      }
      if (staff) {
        if (this.firstPerson.staffId !== staff.id) this.syncFirstPerson(staff);
        const target = this.firstPerson.render(this, staff);
        this.ui.updateFirstPersonAction(staff, target);
      } else {
        this.updateCamera(rawDt);
        this.renderer.render(this, rawDt);
      }
      requestAnimationFrame((t) => this.tick(t));
    }

    updateShift(dt) {
      this.shiftElapsed += dt;

      const hours = this.getOperatingHours();
      if (!this.closing && this.getCurrentGameHour() >= hours.close) this.startClosing(hours.regularEnd);
      if (this.closing && this.canFinishClosing()) {
        this.endShift();
        return;
      }
      if (this.closing) this.adjustClosingCoverage(this.getPendingCustomers().length);

      if (!this.closing && this.staff.some((s) => s.isAvailableForControl())) {
        this.spawnTimer -= dt;
        if (this.spawnTimer <= 0) {
          const remainingSeconds = (hours.close - this.getCurrentGameHour()) / this.gameHoursPerSecond();
          const lastRound = remainingSeconds <= DoceTurno.CONSTANTS.LAST_ROUND_SECONDS;
          if (!lastRound || (this.entryQueue.length === 0 && this.map.getFreeSeat())) this.spawnCustomer(remainingSeconds);
          const repFactor = 0.78 + (this.reputation / 100) * 0.52;
          const tableFactor = 0.68 + this.activeTables * 0.11; // 1 mesa = 0.79x, 4 mesas = 1.12x, 6 mesas = 1.34x
          const baseInterval = 8.8 / (this.dayInfo.flowMultiplier * repFactor * tableFactor);
          const maxInterval = this.dayInfo.isTrainingDay ? 36 : 12;
          this.spawnTimer = DoceTurno.clamp(baseInterval * (0.8 + Math.random() * 0.4), 2.8, maxInterval);
        }
      }

      // Estações de produção avançam passivamente + emitem vapor quando ativas
      for (const s of this.map.stations) {
        const job = s.activeJob;
        if (job && job.progress < 1) {
          if (!job.attended) {
            this.advanceProduction(s, (dt * 0.24) / job.duration);
          }
          job.attended = false;
          if (job.progress < 1 && s.type !== 'assembly' && this.shiftElapsed >= (job.nextAmbienceAt ?? 0)) {
            job.nextAmbienceAt = this.shiftElapsed + 0.9;
            const spatial = this.getStationAudio(s);
            if (spatial) this.sound.playStationAmbience(s.type, spatial);
          }
          if ((s.type === 'espresso' || s.type === 'oven') && Math.random() < dt * 4.5) {
            this.spawnParticles(s.x, s.y - 16, 'rgba(255,250,242,0.75)', 1, 'steam');
          }
        }
      }

      // Atualiza partículas
      this.particles.forEach((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        if (p.kind !== 'steam') p.vy += 65 * dt;
        p.life -= dt;
      });
      this.particles = this.particles.filter((p) => p.life > 0);

      // Atualiza equipe
      this.staff.forEach((s) => {
        s.update(dt, this, this.possessedStaffId === s.id);
      });

      // Atualiza clientes e filas
      this.repositionEntryQueue();
      this.customers.forEach((c) => c.update(dt, this));
      this.customers = this.customers.filter((c) => !c.removed);

      // Textos flutuantes
      this.floatingTexts.forEach((ft) => {
        ft.y -= 26 * dt;
        ft.life -= dt;
      });
      this.floatingTexts = this.floatingTexts.filter((ft) => ft.life > 0);

      // Atualiza HUD periodicamente
      this.hudSyncAccum += dt;
      if (this.hudSyncAccum >= 0.2) {
        this.hudSyncAccum = 0;
        this.ui.updateTopHud();
        this.ui.renderStaffBar();
      }

      if (this.closing && this.canFinishClosing()) {
        this.endShift();
      }
    }

    handleCanvasClick(canvasX, canvasY) {
      if (this.phase !== 'shift') return;
      const world = this.screenToWorld(canvasX, canvasY);
      // Verifica se clicou em algum funcionário para assumir controle
      for (const s of this.staff) {
        if (!s.isOffSite && DoceTurno.dist(world.x, world.y, s.x, s.y) <= 34) {
          this.togglePossessStaff(s.id);
          return;
        }
      }
    }
  }

  DoceTurno.GameLoop = GameLoop;
})(window);
