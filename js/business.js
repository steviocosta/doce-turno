(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  const BUSINESS = {
    baseValue: 360,
    tablePrice: 90,
    premises: {
      compact: { name: 'Confeitaria compacta', capacity: 3, setUp: 0, rent: 0, assetValue: 0 },
      leased: { name: 'Salão ampliado alugado', capacity: 6, setUp: 160, rent: 24, assetValue: 0 },
      owned: { name: 'Salão ampliado próprio', capacity: 6, setUp: 560, rent: 0, assetValue: 460 }
    },
    equipment: {
      espresso_2: { name: 'Segunda máquina de expresso', price: 145 },
      oven_2: { name: 'Segundo forno', price: 180 }
    },
    cosmetics: {
      terracotta: { name: 'Piso Terracota', slot: 'floor', price: 75, color: '#b3674e' },
      pistachio: { name: 'Piso Pistache', slot: 'floor', price: 90, color: '#799576' },
      apron_rose: { name: 'Avental Rosé', slot: 'apron', price: 45, color: '#b55f81' },
      apron_ocean: { name: 'Avental Azul', slot: 'apron', price: 55, color: '#367995' }
    },
    ranks: [
      { name: 'Funcionário', level: 1, happiness: 0, days: 0 },
      { name: 'Líder de turno', level: 2, happiness: 55, days: 2 },
      { name: 'Gerente', level: 4, happiness: 65, days: 5 }
    ],
    ownerSkin: ['#f6d5b8', '#e5b896', '#bb825a', '#835840', '#54382c'],
    ownerHair: ['#30211e', '#5c3a21', '#964c30', '#ca9c58', '#b3acaa'],
    interestRate: 0.02,
    overtimeMultiplier: 1.5
  };

  function money(value) {
    return Math.round(value * 100) / 100;
  }

  class Business {
    constructor(data = { closingPolicy: 'peak' }, previouslyOpenTables = 1) {
      this.tables = DoceTurno.clamp(Math.trunc(data.tables ?? previouslyOpenTables) || 1, 1, 6);
      const defaultPremises = this.tables > 3 ? 'owned' : 'compact';
      this.premisesId = Object.hasOwn(BUSINESS.premises, data.premisesId) ? data.premisesId : defaultPremises;
      this.tables = Math.min(this.tables, this.premises.capacity);
      this.equipment = new Set((Array.isArray(data.equipment) ? data.equipment : [])
        .filter((id) => Object.hasOwn(BUSINESS.equipment, id)));
      this.cosmetics = new Set((Array.isArray(data.cosmetics) ? data.cosmetics : [])
        .filter((id) => Object.hasOwn(BUSINESS.cosmetics, id)));
      this.floor = this.cosmetics.has(data.floor) && BUSINESS.cosmetics[data.floor].slot === 'floor' ? data.floor : null;
      this.apron = this.cosmetics.has(data.apron) && BUSINESS.cosmetics[data.apron].slot === 'apron' ? data.apron : null;
      this.loan = Number.isFinite(data.loan) ? money(Math.max(0, data.loan)) : 0;
      this.extraCoverage = data.extraCoverage === true;
      this.closingPolicy = data.closingPolicy === 'peak' ? 'peak' : 'full';
      this.ownerOnPeak = data.ownerOnPeak === true;
    }

    get premises() {
      return BUSINESS.premises[this.premisesId];
    }

    get worth() {
      const equipmentValue = [...this.equipment].reduce((sum, id) => sum + BUSINESS.equipment[id].price, 0);
      return Math.round(BUSINESS.baseValue + this.premises.assetValue +
        ((this.tables - 1) * BUSINESS.tablePrice + equipmentValue) * 0.65);
    }

    get availableCredit() {
      return money(Math.max(0, Math.floor(this.worth * 0.6) - this.loan));
    }

    serialize() {
      return {
        tables: this.tables, premisesId: this.premisesId, equipment: [...this.equipment],
        cosmetics: [...this.cosmetics], floor: this.floor, apron: this.apron,
        loan: this.loan, extraCoverage: this.extraCoverage, closingPolicy: this.closingPolicy,
        ownerOnPeak: this.ownerOnPeak
      };
    }
  }

  DoceTurno.BUSINESS = BUSINESS;
  DoceTurno.Business = Business;
  DoceTurno.roundMoney = money;
})(window);
