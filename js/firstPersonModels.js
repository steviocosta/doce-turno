(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});
  const FACES = [
    { corners: [0, 1, 5, 4], shade: 0.80 },
    { corners: [1, 2, 6, 5], shade: 0.70 },
    { corners: [2, 3, 7, 6], shade: 0.92 },
    { corners: [3, 0, 4, 7], shade: 0.86 },
    { corners: [4, 5, 6, 7], shade: 1.00 }
  ];

  function addBox(mesh, x, y, width, depth, base, height, hex) {
    const left = x - width / 2;
    const right = x + width / 2;
    const front = y - depth / 2;
    const back = y + depth / 2;
    const top = base + height;
    const corners = [
      [left, base, front], [right, base, front], [right, base, back], [left, base, back],
      [left, top, front], [right, top, front], [right, top, back], [left, top, back]
    ];
    const color = [1, 3, 5].map((offset) => parseInt(hex.slice(offset, offset + 2), 16) / 255);
    for (const face of FACES) {
      for (const index of [0, 1, 2, 0, 2, 3]) {
        mesh.push(...corners[face.corners[index]], ...color.map((value) => value * face.shade));
      }
    }
  }

  function addRound(mesh, x, y, base, scale, profile, color) {
    const rgb = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16) / 255);
    const point = ([radius, height], angle) => [
      x + Math.cos(angle) * radius * scale, base + height * scale, y + Math.sin(angle) * radius * scale
    ];
    for (let i = 0; i < 12; i++) {
      const start = i * Math.PI / 6;
      const end = (i + 1) * Math.PI / 6;
      const shade = 0.83 + Math.sin(start + 0.4) * 0.13;
      for (let edge = 1; edge < profile.length; edge++) {
        const a = point(profile[edge - 1], start);
        const b = point(profile[edge - 1], end);
        const c = point(profile[edge], end);
        const d = point(profile[edge], start);
        for (const vertex of [a, b, c, a, c, d]) mesh.push(...vertex, ...rgb.map((value) => value * shade));
      }
    }
  }

  function addWedge(mesh, base, height, color) {
    const corners = [[-7, -5], [0, 7], [7, -5], [4, -7], [-4, -7]];
    const low = corners.map(([x, y]) => [x, base, y]);
    const top = corners.map(([x, y]) => [x, base + height, y]);
    const rgb = [1, 3, 5].map((offset) => parseInt(color.slice(offset, offset + 2), 16) / 255);
    for (let i = 0; i < corners.length; i++) {
      const j = (i + 1) % corners.length;
      const tint = i < 2 ? 0.88 : 0.74;
      for (const point of [low[i], low[j], top[j], low[i], top[j], top[i]]) {
        mesh.push(...point, ...rgb.map((value) => value * tint));
      }
      if (i > 0 && i < corners.length - 1) {
        for (const point of [top[0], top[i], top[j]]) mesh.push(...point, ...rgb);
      }
    }
  }

  function addCroissant(mesh) {
    const tip = Math.PI * 0.10;
    const center = (ring, side) => {
      const angle = tip + ring / 10 * (Math.PI - tip * 2);
      const crossSection = side * Math.PI / 4;
      const thickness = 1.05 + Math.sin(ring * Math.PI / 10) * 2.8;
      const outward = thickness * Math.cos(crossSection);
      return [(6.7 + outward) * Math.cos(angle), 2.7 + thickness * 0.72 * Math.sin(crossSection),
        (6.5 + outward) * Math.sin(angle) - 4.7];
    };
    for (let ring = 0; ring < 10; ring++) {
      for (let side = 0; side < 8; side++) {
        const a = center(ring, side);
        const b = center(ring + 1, side);
        const c = center(ring + 1, side + 1);
        const d = center(ring, side + 1);
        const shade = 0.83 + Math.sin(side * Math.PI / 4) * 0.13;
        const glazed = ring % 2 === 0;
        for (const point of [a, b, c, a, c, d]) {
          mesh.push(...point, shade * 0.99, shade * (glazed ? 0.69 : 0.79), shade * 0.37);
        }
      }
    }
  }

  function addDrink(mesh, isCappuccino, hasFoam) {
    const porcelain = isCappuccino ? '#d8ecdf' : '#fff5db';
    const top = isCappuccino ? 9.9 : 8.6;
    const radius = isCappuccino ? 7.5 : 6.3;
    addRound(mesh, 0, 0, 0, 1, [[0, 0], [10, 0], [11, 1], [10, 1.7], [0, 1.7]], porcelain);
    addRound(mesh, 0, 0, 0, 1, [
      [0, 1.7], [radius - 1.5, 1.7], [radius, top - 0.8], [radius, top],
      [radius - 0.9, top], [radius - 1, top - 1.3]
    ], porcelain);
    addRound(mesh, 0, 0, 0, 1, [[radius - 0.95, top - 0.9], [0, top - 0.9]], hasFoam ? '#e5b077' : '#694025');
    if (hasFoam) {
      addRound(mesh, 0, 0.4, 0, 1, [[3.8, top - 0.87], [0, top - 0.87]], '#fff3d6');
      addRound(mesh, -1.15, -1, 0, 1, [[1.7, top - 0.84], [0, top - 0.84]], '#fbdeb1');
    }
    addBox(mesh, radius + 1.1, 0, 3.8, 1.5, top - 1.8, 1.2, porcelain);
    addBox(mesh, radius + 0.9, 0, 3.4, 1.5, 3, 1.2, porcelain);
    addBox(mesh, radius + 2.5, 0, 1.3, 1.5, 3.6, top - 4.8, porcelain);
  }

  function buildItem(item) {
    const mesh = [];
    const box = (...args) => addBox(mesh, ...args);
    const round = (profile, color, x = 0, y = 0) => addRound(mesh, x, y, 0, 1, profile, color);
    if (item.kind === 'crate') {
      const color = DoceTurno.CONSTANTS.INGREDIENTS[item.ingredient]?.color || '#c69a65';
      box(0, 0, 21, 16, 0, 9, '#ad7949');
      box(0, 0, 18, 13, 9, 0.3, '#805536');
      for (const side of [-1, 1]) box(0, side * 7.9, 20, 1.1, 2, 2, '#795239');
      if (['cream', 'vanilla', 'flour', 'sugar'].includes(item.ingredient)) {
        const bottle = item.ingredient === 'vanilla';
        for (const x of [-4.5, 4.5]) {
          box(x, 0, 7, 9, 9.3, 6.5, color);
          box(x, 0, 6, 5, 13.5, 2.5, '#fff2d4');
          box(x, 0, bottle ? 2.8 : 5.5, 5, 15.8, bottle ? 2.6 : 1, '#8f5c47');
        }
      } else if (item.ingredient === 'butter' || item.ingredient === 'chocolate') {
        for (const x of [-4.5, 4.5]) {
          box(x, 0, 7.6, 11, 9.3, 3.2, color);
          box(x, 0, 7.8, 4, 12.3, 0.7, '#e6b581');
        }
      } else {
        for (const [x, y] of [[-5, -3], [4, -3], [-4, 3.5], [4.5, 3]]) {
          if (item.ingredient === 'egg') {
            round([[2, 9.25], [2.9, 10.8], [2.4, 13.8], [0, 15.2]], color, x, y);
          } else if (item.ingredient === 'strawberry') {
            round([[1.5, 9.25], [3, 12.6], [2, 14], [0, 14]], color, x, y);
            box(x, y, 2, 2, 14, 0.7, '#629544');
          } else {
            box(x, y, 4.2, 3.5, 9.25, 2.3, color);
            box(x, y, 0.7, 3.3, 11.4, 0.3, '#b38b58');
          }
        }
      }
      return mesh;
    }
    const recipe = DoceTurno.CONSTANTS.RECIPES[item.recipeId];
    if (!recipe) return mesh;
    const partial = item.kind === 'partial';
    if (recipe.id === 'espresso' || recipe.id === 'cappuccino') {
      addDrink(mesh, recipe.id === 'cappuccino', recipe.id === 'cappuccino' && !partial);
      return mesh;
    }
    if (partial && recipe.steps[item.stepIdx - 1]?.stationType === 'mixer') {
      round([[0, 0], [5, 0], [7.6, 5], [7, 5], [6.6, 4]], '#be7252');
      round([[6.6, 4.1], [0, 4.1]], recipe.color);
      return mesh;
    }
    round([[0, 0], [9, 0], [11, 1.45], [10, 1.55], [0, 1.55]], '#f4dfbc');
    switch (recipe.id) {
      case 'cupcake':
        round([[4.9, 1.5], [6.6, 6], [5.8, 7], [0, 7]], '#bd7950');
        round([[6.5, 6], [5.9, 8.6], [4.2, 9], [3.75, 10.3], [2.3, 10.5], [1.6, 12.2], [0, 12.5]], recipe.color);
        box(-3, 0.5, 1.1, 1, 9, 0.9, '#fff1ad');
        box(2.5, 1.2, 1.2, 0.9, 8.9, 0.9, '#b56e9f');
        break;
      case 'brownie':
        box(0, 0, 14, 12, 1.5, 5, recipe.color);
        box(0, 0, 14.2, 12.2, 6.1, 1.1, '#673624');
        for (const [x, y] of [[-3.9, -1.2], [-0.5, 3], [3.3, -2.4]]) {
          box(x, y, 2, 1.5, 7, 0.8, '#9b5d3d');
        }
        break;
      case 'croissant':
        if (partial) {
          box(0, 0, 13, 10, 1.5, 2.8, '#e1b675');
          box(0, 1, 10, 7, 4.3, 1.05, '#f4d69e');
        } else addCroissant(mesh);
        break;
      case 'pudding':
        round([[8, 1.5], [7.2, 5.2], [6.5, 7.7], [2.6, 7.7], [2.3, 2.15], [0, 2.15]], recipe.color);
        round([[7.05, 5.7], [6.55, 7.8], [2.55, 7.8], [2.38, 6.6]], recipe.accent);
        break;
      case 'tart':
        round([[7.5, 1.55], [8.8, 5.25], [8, 5.6], [7.25, 4.4], [0, 4.4]], '#c88b4e');
        round([[7.3, 4.5], [7.1, 5.2], [0, 5.2]], '#f5d491');
        for (const [x, y] of [[-3.4, -2.6], [3.2, -2.5], [0, 1.6]]) {
          round([[2.25, 5.15], [2.4, 6.3], [1.2, 8.6], [0, 9]], recipe.color, x, y);
          box(x, y, 1.2, 1.4, 8.55, 0.7, '#779650');
        }
        break;
      case 'cheesecake':
        addWedge(mesh, 1.55, 1.55, '#be8b54');
        addWedge(mesh, 3.1, 5.2, recipe.color);
        if (!partial) {
          addWedge(mesh, 8.3, 0.65, '#c85062');
          round([[0, 8.9], [1.85, 9.6], [1.6, 10.9], [0, 11.2]], '#84283b', -1.6, -2.7);
        }
        break;
      case 'macaron':
        round([[5.6, 1.5], [7, 2.2], [7.15, 3.15], [6.8, 3.7], [0, 3.7]], '#8fae5c');
        if (!partial) round([[6.1, 3.7], [6.7, 4.4], [6.1, 5.1], [0, 5.1]], recipe.accent);
        round([[6.9, 5], [7.2, 5.8], [6.7, 6.8], [5.5, 7.9], [3.3, 8.45], [0, 8.55]], recipe.color);
        break;
    }
    return mesh;
  }

  const itemModels = new Map();

  function addItem(mesh, item, x, y, base, scale = 1) {
    const step = item.kind === 'partial' ? item.stepIdx : '';
    const key = [item.kind, item.recipeId, step, item.ingredient].join('|');
    if (!itemModels.has(key)) itemModels.set(key, buildItem(item));
    const model = itemModels.get(key);
    for (let i = 0; i < model.length; i += 6) {
      mesh.push(x + model[i] * scale, base + model[i + 1] * scale, y + model[i + 2] * scale,
        model[i + 3], model[i + 4], model[i + 5]);
    }
  }

  function addProductionEquipment(mesh, station) {
    const { x, y, type, w, h } = station;
    const box = (dx, dy, width, depth, base, height, color) =>
      addBox(mesh, x + dx, y + dy, width, depth, base, height, color);
    if (type === 'espresso') {
      const front = h * 0.32;
      box(0, 0, w * 0.76, h * 0.66, 50, 26, '#394d50');
      box(0, 0, w * 0.43, h * 0.23, 76, 1, '#f3d5a1');
      box(0, front, w * 0.64, 4, 63, 10, '#b9c7c4');
      for (const offset of [-17, 0, 17]) box(offset, front + 3, 5, 2, 66, 4, '#314346');
      for (const offset of [-11, 11]) {
        box(offset, front + 3, 8, 5, 56, 4, '#6d8283');
        box(offset, front + 4, 3, 4, 53, 4, '#dce1d9');
      }
    } else if (type === 'mixer') {
      box(-9, -4, 49, 43, 50, 3.5, '#9b4d45');
      box(-24, -6, 12, 23, 53, 15, '#b7594e');
      box(-11, -6, 39, 22, 63, 5, '#cf715d');
      box(6, -6, 12, 16, 60.5, 4, '#a64c49');
      box(6, -6, 3, 3, 56.5, 5, '#dce5df');
      addRound(mesh, x + 6, y - 6, 53, 1, [[0, 0], [8, 0], [11, 3], [10.2, 3], [8, 1]], '#b9cecb');
      box(-24, 5.5, 6, 2, 61, 3.5, '#f4c784');
    } else if (type === 'oven') {
      box(0, -3, w * 0.83, h * 0.78, 50, 27, '#687a80');
      const front = h * 0.36;
      box(0, front, w * 0.78, 3, 52, 17, '#3e4b53');
      box(0, front + 2, w * 0.61, 2, 55, 11, '#202d35');
      box(0, front + 3, w * 0.55, 1.5, 56.5, 1.7, '#ba8a56');
      box(0, front + 4, w * 0.62, 4, 68, 2.2, '#d4dbcd');
      for (const offset of [-19, 0, 19]) box(offset, front + 1.4, 6, 3, 72, 3.6, '#262e36');
    } else if (type === 'assembly') {
      box(-14, 3, 42, 26, 50, 1.1, '#b48354');
      box(-14, 3, 34, 20, 51.15, 0.4, '#d9a87c');
      box(-19, 2, 25, 3.2, 51.6, 2.8, '#efca98');
      box(-19, 2, 32, 1.3, 52.2, 1.2, '#916749');
      addRound(mesh, x + 22, y - 12, 50, 1, [[5, 0], [7, 3.6], [6.1, 3.6], [5, 1.5]], '#c06e51');
      box(7, -11, 17, 3, 50, 0.8, '#dde4dc');
      box(-4, -11, 8, 2.6, 50, 1.5, '#744938');
      box(-19, -14, 16, 1.2, 50, 0.8, '#b6c6c3');
      addRound(mesh, x - 8, y - 14, 50, 1, [[3.5, 0], [4, 1], [3.1, 1], [2.7, 0.5], [0, 0.5]], '#dce5df');
    }
  }

  function addPlaceSetting(mesh, station, height) {
    const { x, y, seatPos, type } = station;
    const stool = type === 'counter_seat';
    const seatHeight = stool ? 34 : 22;
    const wood = '#764f3c';
    addBox(mesh, seatPos.x, seatPos.y, 23, 24, seatHeight - 3, 3, '#bc835b');
    for (const dx of [-8, 8]) {
      for (const dy of [-8, 8]) addBox(mesh, seatPos.x + dx, seatPos.y + dy, 3, 3, 0, seatHeight - 3, wood);
    }
    if (!stool) addBox(mesh, seatPos.x - 10, seatPos.y, 3, 23, seatHeight, 17, wood);
    const cutleryBase = height + 1;
    addBox(mesh, x - 15, y + 15, 16, 6, cutleryBase, 0.5, '#f5d1ab');
    addBox(mesh, x - 15, y + 14, 13, 1, cutleryBase + 0.5, 0.6, '#bfcfcd');
    for (const dy of [-1.2, 0, 1.2]) {
      addBox(mesh, x - 8, y + 14 + dy, 3.5, 0.55, cutleryBase + 0.5, 0.6, '#dce5df');
    }
    addBox(mesh, x - 15, y + 17, 14, 1.4, cutleryBase + 0.5, 0.6, '#dce5df');
  }

  function addPerson(mesh, person, heading, pose) {
    const start = mesh.length;
    const box = (...args) => addBox(mesh, ...args);
    const { seatedHeight, stride, lift, reach } = pose;
    const hip = seatedHeight || 33 + lift;
    const skin = person.skinColor || '#edbf9d';
    const shirt = person.shirtColor || '#597682';
    const apron = person.apronColor || DoceTurno.CONSTANTS.ROLES[person.role]?.color;
    const pants = '#403531';
    const carrying = person.carrying?.length > 0;
    const limb = (x, h1, z1, h2, z2, width, color) => {
      const length = Math.hypot(h2 - h1, z2 - z1);
      if (!length) return;
      const first = mesh.length;
      box(x, 0, width, width, 0, length, color);
      const cos = (h2 - h1) / length;
      const sin = (z2 - z1) / length;
      for (let i = first; i < mesh.length; i += 6) {
        const height = mesh[i + 1];
        const depth = mesh[i + 2];
        mesh[i + 1] = h1 + height * cos - depth * sin;
        mesh[i + 2] = z1 + height * sin + depth * cos;
      }
    };
    for (const side of [-1, 1]) {
      const foot = seatedHeight ? 15 : stride * side;
      const footHeight = seatedHeight > 22 ? 10 : Math.max(0, foot) * 0.29;
      const kneeHeight = seatedHeight ? hip - 2 : (hip + footHeight) / 2;
      const knee = seatedHeight ? foot : foot * 0.42 + 2;
      limb(side * 6, hip, 0, kneeHeight, knee, 8, pants);
      limb(side * 6, kneeHeight, knee, footHeight + 4, foot, 7, pants);
      box(side * 6, foot + 2, 8, 12, footHeight, 5, '#30292a');

      const hand = carrying ? 19 : side === 1 && reach ? 15 + reach * 4 : -side * stride * 0.7;
      const handHeight = hip + (carrying ? 14 : side === 1 && reach ? 17 + reach * 10 : 2);
      const elbowHeight = (hip + 23 + handHeight) / 2 - (carrying ? 6 : 3);
      limb(side * 14, hip + 23, 0, elbowHeight, hand * 0.4, 7, shirt);
      limb(side * 14, elbowHeight, hand * 0.4, handHeight, hand, 5, skin);
      box(side * 14, hand, 5, 5, handHeight - 2, 5, skin);
    }
    box(0, 0, 23, 15, hip, 26, shirt);
    if (apron) box(0, 7.8, 17, 1.4, hip - 2, 22, apron);
    box(0, 0, 16, 15, hip + 26, 15, skin);
    box(0, -1.4, 17, 16, hip + 39, 5, person.hairColor || '#513523');
    for (const x of [-3.5, 3.5]) box(x, 7.6, 1.5, 0.6, hip + 33, 1.6, '#463235');
    if (carrying) {
      const items = person.carrying.slice(0, 2);
      items.forEach((item, i) => addItem(mesh, item, (i - (items.length - 1) / 2) * 17, 20, hip + 16, 0.7));
    }
    const cos = Math.cos(heading);
    const sin = Math.sin(heading);
    for (let i = start; i < mesh.length; i += 6) {
      const x = mesh[i];
      const z = mesh[i + 2];
      mesh[i] = person.x + x * cos + z * sin;
      mesh[i + 2] = person.y + z * cos - x * sin;
    }
  }

  DoceTurno.FirstPersonModels = { addBox, addItem, addProductionEquipment, addPlaceSetting, addPerson };
})(window);
