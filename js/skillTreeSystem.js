(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  const LEGACY_SKILLS = new Set([
    'agil_1', 'agil_2', 'agil_3', 'tech_1', 'tech_2', 'tech_3', 'focus_1', 'focus_2', 'focus_3'
  ]);

  const SKILL_BRANCHES = {
    service: {
      name: 'Atendimento',
      nodes: [
        { id: 'service_queue', tier: 1, name: 'Leitura de fila', req: null,
          desc: 'IA · Prioriza mesas abaixo de 50% de paciência ao escolher o próximo atendimento.',
          effects: { urgentOrderThreshold: 0.50 } },
        { id: 'service_tray', tier: 2, name: 'Bandeja dupla', req: 'service_queue',
          desc: 'Manual · Leva até dois itens por viagem.',
          effects: { manualCarryBonus: 1 } },
        { id: 'service_flow', tier: 3, name: 'Atendimento de salão', req: 'service_tray',
          desc: 'Ambos · Atividades de salão 14% mais rápidas e bônus de gorjeta nos pedidos em que atua.',
          effects: { hallSpeedBonus: 0.14, tipBonus: 0.08 } }
      ]
    },
    production: {
      name: 'Produção',
      nodes: [
        { id: 'production_check', tier: 1, name: 'Rotina de bancada', req: null,
          desc: 'Ambos · Reduz a chance de erro de preparo em 25%.',
          effects: { errorReduction: 0.25 } },
        { id: 'production_turbo', tier: 2, name: 'Ponto preciso', req: 'production_check',
          desc: 'Manual · Estende a faixa do Turbo em 8 pontos percentuais para cada lado.',
          effects: { turboWindowBonus: 0.08 } },
        { id: 'production_flow', tier: 3, name: 'Ritmo de confeitaria', req: 'production_turbo',
          desc: 'Ambos · Acelera o trabalho nas estações de preparo em 15%.',
          effects: { kitchenSpeedBonus: 0.15 } }
      ]
    },
    operations: {
      name: 'Operação',
      nodes: [
        { id: 'operations_stock', tier: 1, name: 'Estoque preventivo', req: null,
          desc: 'IA · Considera a reposição quando a bancada cai abaixo de 70% da capacidade.',
          effects: { restockThresholdBonus: 0.15 } },
        { id: 'operations_crate', tier: 2, name: 'Reposição em lote', req: 'operations_stock',
          desc: 'Ambos · A caixa de reposição passa a levar até seis unidades.',
          effects: { crateCapacityBonus: 2 } },
        { id: 'operations_stamina', tier: 3, name: 'Fôlego de turno', req: 'operations_crate',
          desc: 'Ambos · Ganha 15 de energia máxima e gasta 20% menos energia em feriados.',
          effects: { maxEnergyBonus: 15, stressReduction: 0.20 } }
      ]
    }
  };

  const SKILL_NODES = new Map(Object.values(SKILL_BRANCHES)
    .flatMap((branch) => branch.nodes.map((node) => [node.id, node])));

  class SkillTreeSystem {
    static getBranches() {
      return SKILL_BRANCHES;
    }

    static findNode(nodeId) {
      return SKILL_NODES.get(nodeId) || null;
    }

    static refundLegacySkills(staff) {
      if (!Array.isArray(staff.unlockedSkills)) return 0;
      const legacy = new Set(staff.unlockedSkills.filter((id) => LEGACY_SKILLS.has(id)));
      if (!legacy.size) return 0;
      staff.unlockedSkills = staff.unlockedSkills.filter((id) => !legacy.has(id));
      staff.skillPoints = (staff.skillPoints ?? 1) + legacy.size;
      return legacy.size;
    }

    static canUnlock(staff, nodeId) {
      if (!staff || staff.skillPoints <= 0) return false;
      if (staff.unlockedSkills.includes(nodeId)) return false;
      const node = this.findNode(nodeId);
      if (!node) return false;
      if (node.req && !staff.unlockedSkills.includes(node.req)) return false;
      return true;
    }

    static unlock(staff, nodeId) {
      if (!this.canUnlock(staff, nodeId)) return false;
      staff.skillPoints -= 1;
      staff.unlockedSkills.push(nodeId);
      const mods = this.computeModifiers(staff);
      staff.maxEnergy = 100 + mods.maxEnergyBonus;
      staff.energy = Math.min(staff.maxEnergy, staff.energy);
      return true;
    }

    static computeModifiers(staff) {
      const mods = {
        moveSpeedMult: 1.0,
        workSpeedMult: 1.0,
        errorReduction: 0,
        tipBonus: 0,
        manualCarryBonus: 0,
        urgentOrderThreshold: 0,
        hallSpeedBonus: 0,
        kitchenSpeedBonus: 0,
        turboWindowBonus: 0,
        restockThresholdBonus: 0,
        crateCapacityBonus: 0,
        stressReduction: 0,
        maxEnergyBonus: 0
      };

      const unlocked = (staff && staff.unlockedSkills) || [];
      unlocked.forEach((id) => {
        const node = this.findNode(id);
        if (!node || !node.effects) return;
        for (const [key, value] of Object.entries(node.effects)) mods[key] += value;
      });

      // Bônus sutil e realista por nível (sem velocidade artificial)
      const lvl = Math.max(1, staff ? staff.level : 1);
      mods.moveSpeedMult = Math.min(1.10, 1 + (lvl - 1) * 0.012);
      mods.workSpeedMult = Math.min(1.15, 1 + (lvl - 1) * 0.018);

      return mods;
    }

    static xpRequiredForLevel(level) {
      return Math.round(70 + (level - 1) * 45);
    }

    static grantXp(staff, amount) {
      if (!staff || amount <= 0) return { leveledUp: false };
      staff.xp += amount;
      let leveledUp = false;
      while (staff.xp >= this.xpRequiredForLevel(staff.level)) {
        staff.xp -= this.xpRequiredForLevel(staff.level);
        staff.level += 1;
        staff.skillPoints += 1;
        leveledUp = true;
      }
      return { leveledUp };
    }

    static applyRegression(staff, amount, reason) {
      if (!staff || amount <= 0) return { regressedLevel: false, reason };
      staff.xp -= amount;
      let regressedLevel = false;
      if (staff.xp < 0) {
        if (staff.level > 1) {
          staff.level -= 1;
          staff.xp = Math.max(0, Math.round(this.xpRequiredForLevel(staff.level) * 0.55));
          regressedLevel = true;
        } else {
          staff.xp = 0;
        }
      }
      return { regressedLevel, reason };
    }
  }

  DoceTurno.SkillTreeSystem = SkillTreeSystem;
})(window);
