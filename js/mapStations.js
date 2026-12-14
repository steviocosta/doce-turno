(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  class MapSystem {
    constructor() {
      this.width = DoceTurno.CONSTANTS.WORLD_WIDTH || 1920;
      this.height = DoceTurno.CONSTANTS.WORLD_HEIGHT || 1120;

      // Limites arquitetônicos do edifício contínuo
      this.building = { x: 60, y: 56, w: 1800, h: 924 };

      // 4 Ambientes integrados dentro do mesmo estabelecimento
      this.zones = [
        {
          id: 'hall',
          name: 'SALÃO & BISTRÔ',
          x: 60,
          y: 56,
          w: 830,
          h: 924,
          floorColor: '#cfa477',
          accent: '#e8b06b'
        },
        {
          id: 'kitchen',
          name: 'COZINHA ARTESANAL',
          x: 890,
          y: 56,
          w: 590,
          h: 584,
          floorColor: '#ede8e0',
          accent: '#e87a5d'
        },
        {
          id: 'cashier',
          name: 'CAIXA & PAGAMENTOS',
          x: 890,
          y: 640,
          w: 590,
          h: 340,
          floorColor: '#e2eadc',
          accent: '#5ec28c'
        },
        {
          id: 'stock',
          name: 'ESTOQUE & DESCANSO',
          x: 1480,
          y: 56,
          w: 380,
          h: 924,
          floorColor: '#d4dfe8',
          accent: '#65b5e8'
        }
      ];

      this.entrance = { x: 180, y: 1030 };
      this.exit = { x: 1070, y: 1030 };
      this.staffExit = { x: 1070, y: 940 };

      this.entryQueueSpots = [
        { x: 180, y: 880 },
        { x: 270, y: 880 },
        { x: 360, y: 880 },
        { x: 450, y: 880 }
      ];

      this.cashierQueueSpots = [
        { x: 1135, y: 810 },
        { x: 1055, y: 840 },
        { x: 975, y: 865 },
        { x: 895, y: 880 }
      ];

      this.stations = this.createStations();
      for (const [extraId, baseId, x] of [['espresso_2', 'espresso_1', 1200], ['oven_2', 'oven_1', 1200]]) {
        const base = this.getStation(baseId);
        this.stations.push({
          ...base, id: extraId, x, label: `${base.label} 2`,
          interactPos: { ...base.interactPos, x }, owned: false, enabled: false
        });
      }
    }

    createStations() {
      return [
        // 6 Mesas amplamente espaçadas no Salão (grade 2x3; jogador escolhe de 1 a 6 ativas)
        {
          id: 'table_1',
          tableIndex: 1,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 1',
          x: 265,
          y: 235,
          w: 94,
          h: 66,
          seatPos: { x: 196, y: 235 },
          interactPos: { x: 265, y: 304 },
          enabled: true,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        {
          id: 'table_2',
          tableIndex: 2,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 2',
          x: 565,
          y: 235,
          w: 94,
          h: 66,
          seatPos: { x: 496, y: 235 },
          interactPos: { x: 565, y: 304 },
          enabled: true,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        {
          id: 'table_3',
          tableIndex: 3,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 3',
          x: 265,
          y: 460,
          w: 94,
          h: 66,
          seatPos: { x: 196, y: 460 },
          interactPos: { x: 265, y: 529 },
          enabled: true,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        {
          id: 'table_4',
          tableIndex: 4,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 4',
          x: 565,
          y: 460,
          w: 94,
          h: 66,
          seatPos: { x: 496, y: 460 },
          interactPos: { x: 565, y: 529 },
          enabled: true,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        {
          id: 'table_5',
          tableIndex: 5,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 5',
          x: 265,
          y: 685,
          w: 94,
          h: 66,
          seatPos: { x: 196, y: 685 },
          interactPos: { x: 265, y: 754 },
          enabled: false,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        {
          id: 'table_6',
          tableIndex: 6,
          type: 'table',
          zone: 'hall',
          label: 'Mesa 6',
          x: 565,
          y: 685,
          w: 94,
          h: 66,
          seatPos: { x: 496, y: 685 },
          interactPos: { x: 565, y: 754 },
          enabled: false,
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        // Vitrine & Balcão de Pedido Rápido
        {
          id: 'counter_1',
          type: 'counter_seat',
          zone: 'hall',
          label: 'Vitrine',
          x: 785,
          y: 505,
          w: 58,
          h: 118,
          seatPos: { x: 726, y: 505 },
          interactPos: { x: 785, y: 598 },
          occupantId: null,
          dirty: false,
          cleanProgress: 0
        },
        // Janela de Passagem (embutida na parede entre Cozinha e Salão)
        {
          id: 'pass_counter',
          type: 'pass_counter',
          zone: 'kitchen',
          label: 'Passagem',
          x: 890,
          y: 320,
          w: 50,
          h: 190,
          interactPos: { x: 952, y: 320 },
          waiterInteractPos: { x: 826, y: 320 },
          items: []
        },
        // Bancada Central de Insumos da Cozinha
        {
          id: 'kitchen_bench',
          type: 'kitchen_bench',
          zone: 'kitchen',
          label: 'Bancada Insumos',
          x: 1195,
          y: 145,
          w: 350,
          h: 76,
          interactPos: { x: 1195, y: 215 }
        },
        // Estações de Produção bem espaçadas na Cozinha
        {
          id: 'espresso_1',
          type: 'espresso',
          zone: 'kitchen',
          label: 'Máq. Expresso',
          x: 1065,
          y: 320,
          w: 88,
          h: 68,
          interactPos: { x: 1065, y: 386 },
          activeJob: null
        },
        {
          id: 'mixer_1',
          type: 'mixer',
          zone: 'kitchen',
          label: 'Batedeira',
          x: 1335,
          y: 320,
          w: 88,
          h: 68,
          interactPos: { x: 1335, y: 386 },
          activeJob: null
        },
        {
          id: 'assembly_1',
          type: 'assembly',
          zone: 'kitchen',
          label: 'Montagem',
          x: 1065,
          y: 515,
          w: 96,
          h: 68,
          interactPos: { x: 1065, y: 580 },
          activeJob: null
        },
        {
          id: 'oven_1',
          type: 'oven',
          zone: 'kitchen',
          label: 'Forno',
          x: 1335,
          y: 515,
          w: 96,
          h: 68,
          interactPos: { x: 1335, y: 580 },
          activeJob: null
        },
        // Caixa Registradora no Hall de Pagamentos
        {
          id: 'cashier_1',
          type: 'cashier',
          zone: 'cashier',
          label: 'Caixa',
          x: 1245,
          y: 800,
          w: 94,
          h: 72,
          interactPos: { x: 1245, y: 866 },
          progress: 0,
          processingCustomerId: null
        },
        // Depósito Principal (Estoque amplo)
        {
          id: 'depot',
          type: 'depot',
          zone: 'stock',
          label: 'Depósito',
          x: 1675,
          y: 265,
          w: 224,
          h: 196,
          interactPos: { x: 1675, y: 405 }
        },
        // Sala de Descanso da Equipe
        {
          id: 'break_area',
          type: 'break_area',
          zone: 'stock',
          label: 'Descanso',
          x: 1675,
          y: 775,
          w: 224,
          h: 146,
          interactPos: { x: 1675, y: 672 }
        }
      ];
    }

    resetForNewShift() {
      this.stations.forEach((s) => {
        if (s.type === 'table' || s.type === 'counter_seat') {
          s.occupantId = null;
          s.dirty = false;
          s.cleanProgress = 0;
        }
        if (s.type === 'pass_counter') {
          s.items = [];
        }
        if (s.activeJob !== undefined) {
          s.activeJob = null;
        }
        if (s.type === 'cashier') {
          s.progress = 0;
          s.processingCustomerId = null;
        }
      });
    }

    getStation(id) {
      return this.stations.find((s) => s.id === id) || null;
    }

    getStationsByType(type) {
      return this.stations.filter((s) => s.type === type && s.enabled !== false);
    }

    getWalls() {
      const b = this.building;
      const right = b.x + b.w;
      const south = b.y + b.h;
      return [
        { x: b.x - 8, y: b.y, w: 16, h: b.h, color: '#9b7154' },
        { x: right - 8, y: b.y, w: 16, h: b.h, color: '#9b7154' },
        { x: b.x, y: south - 8, w: 130 - b.x, h: 16, color: '#9b7154' },
        { x: 230, y: south - 8, w: 790, h: 16, color: '#9b7154' },
        { x: 1120, y: south - 8, w: right - 1120, h: 16, color: '#9b7154' },
        { x: 882, y: b.y, w: 16, h: 169, color: '#c8a989' },
        { x: 882, y: 415, w: 16, h: 80, color: '#c8a989' },
        { x: 882, y: 600, w: 16, h: 115, color: '#c8a989' },
        { x: 882, y: 915, w: 16, h: 65, color: '#c8a989' },
        { x: 898, y: 632, w: 242, h: 16, color: '#a9b4a2' },
        { x: 1250, y: 632, w: 105, h: 16, color: '#a9b4a2' },
        { x: 1472, y: b.y, w: 16, h: 164, color: '#8fa8af' },
        { x: 1472, y: 360, w: 16, h: 360, color: '#8fa8af' },
        { x: 1472, y: 845, w: 16, h: 135, color: '#8fa8af' }
      ];
    }

    getNavigation(publicOnly = false) {
      const key = publicOnly ? 'customerNavigation' : 'staffNavigation';
      if (!this[key]) this[key] = new DoceTurno.Navigation(this, publicOnly);
      return this[key];
    }

    applyBusiness(business) {
      this.staffNavigation = null;
      this.customerNavigation = null;
      const extensionWidth = business.premisesId === 'compact' ? 0 : 240;
      this.width = DoceTurno.CONSTANTS.WORLD_WIDTH + extensionWidth;
      this.building.w = 1800 + extensionWidth;
      this.zones.find((zone) => zone.id === 'stock').w = 380 + extensionWidth;
      this.floorAccent = DoceTurno.BUSINESS.cosmetics[business.floor]?.color || null;
      this.stations.forEach((s) => {
        if (s.type === 'table') s.owned = s.tableIndex <= business.tables;
        if (Object.hasOwn(DoceTurno.BUSINESS.equipment, s.id)) {
          s.owned = business.equipment.has(s.id);
          s.enabled = s.owned;
        }
      });
    }

    setActiveTableCount(count, owned = 6) {
      this.staffNavigation = null;
      this.customerNavigation = null;
      const clamped = DoceTurno.clamp(Math.trunc(count) || 1, 1, owned);
      this.stations.forEach((s) => {
        if (s.type === 'table') {
          s.enabled = s.tableIndex <= clamped;
        }
      });
      return clamped;
    }

    getFreeSeat() {
      const seats = this.stations.filter(
        (s) =>
          ((s.type === 'table' && s.enabled !== false) || s.type === 'counter_seat') &&
          !s.occupantId &&
          !s.dirty
      );
      if (!seats.length) return null;
      return seats[Math.floor(Math.random() * seats.length)];
    }

    findNearestStation(x, y, maxDist) {
      let best = null;
      let bestD = maxDist || 115;
      for (const s of this.stations) {
        if (s.enabled === false) continue;
        const d1 = DoceTurno.dist(x, y, s.x, s.y);
        const d2 = s.interactPos ? DoceTurno.dist(x, y, s.interactPos.x, s.interactPos.y) : 999;
        const d3 = s.waiterInteractPos ? DoceTurno.dist(x, y, s.waiterInteractPos.x, s.waiterInteractPos.y) : 999;
        const d = Math.min(d1, d2, d3);
        if (d < bestD && !this.getNavigation().hasWallBetween({ x, y }, s)) {
          bestD = d;
          best = s;
        }
      }
      return best;
    }

    clampPosition(x, y, radius) {
      const r = radius || 20;
      return {
        x: DoceTurno.clamp(x, this.building.x + 14 + r, this.building.x + this.building.w - 14 - r),
        y: DoceTurno.clamp(y, this.building.y + 34 + r, this.building.y + this.building.h - 14 - r)
      };
    }
  }

  DoceTurno.MapSystem = MapSystem;
})(window);
