(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});
  const EYE_HEIGHT = 74;
  const REACH = 140;
  const STATION_HEIGHT = {
    table: 38, counter_seat: 52, pass_counter: 48, kitchen_bench: 48,
    espresso: 76, mixer: 68, assembly: 51, oven: 77, cashier: 65,
    depot: 80, break_area: 34
  };
  const ZONE_COLORS = {
    hall: '#98623e', kitchen: '#526d65', cashier: '#446e60', stock: '#596b80'
  };
  const STATION_LIGHTS = { idle: '#fff0cc', working: '#e78b49', turbo: '#ffc85c', ready: '#89d5a2' };
  const PRODUCTION_EQUIPMENT = new Set(['espresso', 'mixer', 'oven', 'assembly']);
  const TRANSFER_SECONDS = 0.28;
  const { addBox, addItem, addProductionEquipment, addPlaceSetting, addPerson } = DoceTurno.FirstPersonModels;
  const SEATED_STATES = new Set(['waiting_order', 'waiting_food', 'eating']);

  function addSteamPuff(mesh, x, y, height, radius, right, up) {
    const edge = (i) => {
      const angle = i * Math.PI / 3;
      const h = Math.cos(angle) * radius;
      const v = Math.sin(angle) * radius * 0.8;
      return [x + h * right[0] + v * up[0], height + v * up[1], y + h * right[2] + v * up[2]];
    };
    for (let i = 0; i < 6; i++) {
      mesh.push(x, height, y, 0.96, 0.89, 0.82,
        ...edge(i), 0.86, 0.80, 0.75, ...edge(i + 1), 0.86, 0.80, 0.75);
    }
  }

  function stationBounds(station) {
    return [
      station.x - station.w / 2, station.y - station.h / 2,
      station.x + station.w / 2, station.y + station.h / 2
    ];
  }

  function rayDepth(origin, direction, min, max, range) {
    let entry = 0;
    let exit = range;
    for (let axis = 0; axis < 3; axis++) {
      if (Math.abs(direction[axis]) < 0.00001) {
        if (origin[axis] < min[axis] || origin[axis] > max[axis]) return Infinity;
        continue;
      }
      const a = (min[axis] - origin[axis]) / direction[axis];
      const b = (max[axis] - origin[axis]) / direction[axis];
      entry = Math.max(entry, Math.min(a, b));
      exit = Math.min(exit, Math.max(a, b));
      if (entry > exit) return Infinity;
    }
    return entry;
  }

  class FirstPersonView {
    constructor(canvas, map) {
      this.canvas = canvas;
      this.map = map;
      this.yaw = 0;
      this.pitch = -0.23;
      this.settings = { sensitivity: 100, fieldOfView: 70, cameraBob: false, reducedMotion: false };
      this.staffId = null;
      this.staticKey = '';
      this.personHeadings = new WeakMap();
      this.gl = canvas.getContext('webgl', { alpha: false });
      this.ready = Boolean(this.gl);
      if (!this.ready) return;

      const gl = this.gl;
      const program = gl.createProgram();
      const shaders = [
        [gl.VERTEX_SHADER, `
          attribute vec3 position;
          attribute vec3 color;
          uniform vec3 eye, forward, right, up;
          uniform float aspect, focal;
          varying vec3 surface;
          varying float distanceFromEye;
          void main() {
            vec3 delta = position - eye;
            float depth = dot(delta, forward);
            gl_Position = vec4(dot(delta, right) * focal / aspect,
              dot(delta, up) * focal, depth * 1.0015 - 4.0, depth);
            surface = color;
            distanceFromEye = depth;
          }`],
        [gl.FRAGMENT_SHADER, `
          precision mediump float;
          uniform float opacity;
          varying vec3 surface;
          varying float distanceFromEye;
          void main() {
            float fog = smoothstep(280.0, 1840.0, distanceFromEye);
            gl_FragColor = vec4(mix(surface, vec3(0.29, 0.22, 0.19), fog * 0.62), opacity);
          }`]
      ];
      for (const [type, source] of shaders) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
      }
      gl.linkProgram(program);
      this.ready = gl.getProgramParameter(program, gl.LINK_STATUS);
      if (!this.ready) {
        gl.deleteProgram(program);
        return;
      }
      gl.useProgram(program);
      gl.enable(gl.DEPTH_TEST);
      this.position = gl.getAttribLocation(program, 'position');
      this.color = gl.getAttribLocation(program, 'color');
      gl.enableVertexAttribArray(this.position);
      gl.enableVertexAttribArray(this.color);
      this.uniforms = Object.fromEntries(['eye', 'forward', 'right', 'up', 'aspect', 'focal', 'opacity']
        .map((name) => [name, gl.getUniformLocation(program, name)]));
      this.staticBuffer = gl.createBuffer();
      this.dynamicBuffer = gl.createBuffer();
      this.heldBuffer = gl.createBuffer();
      canvas.addEventListener('webglcontextlost', () => {
        // A visão panorâmica continua disponível caso o navegador perca o contexto 3D.
        this.ready = false;
      });
    }

    captureMouse() {
      if (document.pointerLockElement !== this.canvas) {
        // O arraste continua disponível se o navegador impedir a captura.
        this.canvas.requestPointerLock?.()?.catch(() => {});
      }
    }

    enter(staff) {
      if (this.staffId !== staff.id) {
        this.yaw = Number.isFinite(staff.lookYaw) ? staff.lookYaw : 0;
        this.pitch = -0.23;
        this.staffId = staff.id;
        this.transfer = null;
      }
      this.canvas.classList.remove('hidden');
    }

    leave() {
      if (!this.staffId) return;
      this.staffId = null;
      this.transfer = null;
      this.canvas.classList.add('hidden');
      if (document.pointerLockElement === this.canvas) document.exitPointerLock();
    }

    look(staff, dx, dy) {
      const speed = 0.003 * this.settings.sensitivity / 100;
      this.yaw = (this.yaw + dx * speed) % (Math.PI * 2);
      this.pitch = DoceTurno.clamp(this.pitch - dy * speed, -1.25, 0.95);
      staff.lookYaw = this.yaw;
    }

    getEyeHeight(staff) {
      const moving = Math.hypot(staff.vx, staff.vy) > 5;
      return EYE_HEIGHT + (moving && this.settings.cameraBob && !this.settings.reducedMotion
        ? Math.sin(staff.walkPhase) * 1.7 : 0);
    }

    getBasis() {
      const cx = Math.cos(this.yaw);
      const sy = Math.sin(this.yaw);
      const cp = Math.cos(this.pitch);
      const sp = Math.sin(this.pitch);
      return {
        forward: [cx * cp, sp, sy * cp],
        right: [-sy, 0, cx],
        up: [-cx * sp, cp, -sy * sp]
      };
    }

    getItemSurface(station, index = 0) {
      const height = STATION_HEIGHT[station.type];
      if (station.type === 'pass_counter') {
        return { x: station.x, y: station.y + (index - 2.5) * 25, height };
      }
      if (station.type === 'table' || station.type === 'counter_seat') {
        return { x: station.x - (station.type === 'table' ? 27 : 12), y: station.y, height: height + 1 };
      }
      if (station.type === 'mixer' || station.type === 'assembly') {
        return { x: station.x + 24, y: station.y + 12, height: 50 };
      }
      return { x: station.x, y: station.y + 8, height: height + 1 };
    }

    playItemTransfer(game, action, item, station, slot, count, surfaceIndex = 0) {
      this.transfer = this.settings.reducedMotion ? null : {
        action, item, slot, count, stationId: station.id,
        surface: this.getItemSurface(station, surfaceIndex), time: game.shiftElapsed
      };
    }

    getVisibleTransfer(game, staff, basis) {
      const transfer = this.transfer;
      if (!transfer) return null;
      const station = this.map.getStation(transfer.stationId);
      const itemPresent = transfer.action === 'pick' ? staff.carrying.includes(transfer.item) :
        station.type !== 'pass_counter' || station.items.includes(transfer.item);
      if (!itemPresent) {
        this.transfer = null;
        return null;
      }
      const age = (game.shiftElapsed - transfer.time) / TRANSFER_SECONDS;
      const fromEye = [transfer.surface.x - staff.x, transfer.surface.height - this.getEyeHeight(staff),
        transfer.surface.y - staff.y];
      const dot = (axis) => axis.reduce((sum, value, i) => sum + value * fromEye[i], 0);
      const surface = { x: dot(basis.right), z: dot(basis.forward), height: dot(basis.up) };
      if (this.settings.reducedMotion || age < 0 || age >= 1 || surface.z < 8 ||
          Math.abs(surface.x) > surface.z * 1.5 || Math.abs(surface.height) > surface.z) {
        this.transfer = null;
        return null;
      }
      return { ...transfer, surface, progress: age * age * (3 - 2 * age) };
    }

    drawHeldItems(staff, aspect, transfer) {
      if (!staff.carrying.length && !transfer) return;
      const gl = this.gl;
      const mesh = [];
      const scale = Math.min(0.86, aspect * 0.72);
      const sway = this.settings.cameraBob && !this.settings.reducedMotion && Math.hypot(staff.vx, staff.vy) > 5
        ? Math.sin(staff.walkPhase) * 0.9 : 0;
      const hold = (slot, count) => ({
        x: (count > 1 ? (slot === 0 ? -14 : 14) : 6) * scale,
        z: 33,
        height: -17 + sway
      });
      const sleeve = staff.apronColor || DoceTurno.CONSTANTS.ROLES[staff.role]?.color || '#597682';
      const paint = (item, pose, size) => {
        const side = pose.x < 0 ? -1 : 1;
        const handX = pose.x + side * 7 * size;
        addBox(mesh, handX + side * 2 * size, pose.z - 6 * size, 7 * size, 13 * size,
          pose.height - 6 * size, 5 * size, sleeve);
        addBox(mesh, handX, pose.z - 1.6 * size, 8 * size, 8 * size,
          pose.height - 3 * size, 4.4 * size, staff.skinColor || '#edbf9d');
        addItem(mesh, item, pose.x, pose.z, pose.height + 1.4 * size, size);
      };
      staff.carrying.forEach((item, slot) => {
        if (item !== transfer?.item) paint(item, hold(slot, staff.carrying.length), scale);
      });
      if (transfer) {
        const near = hold(transfer.slot, transfer.count);
        const towardSurface = transfer.action === 'place' ? transfer.progress : 1 - transfer.progress;
        const size = scale + (1 - scale) * towardSurface;
        paint(transfer.item, {
          x: near.x + (transfer.surface.x - near.x) * towardSurface,
          z: near.z + (transfer.surface.z - near.z) * towardSurface,
          height: near.height + (transfer.surface.height - 1.4 - near.height) * towardSurface
        }, size);
      }

      // O objeto em mãos tem profundidade própria e acompanha a câmera.
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform3f(this.uniforms.eye, 0, 0, 0);
      gl.uniform3f(this.uniforms.forward, 0, 0, 1);
      gl.uniform3f(this.uniforms.right, 1, 0, 0);
      gl.uniform3f(this.uniforms.up, 0, 1, 0);
      gl.uniform1f(this.uniforms.opacity, 1);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.heldBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(mesh), gl.DYNAMIC_DRAW);
      this.draw(this.heldBuffer, mesh.length / 6);
    }

    drawSurfaceItems(mesh, game, transfer) {
      const place = (item, station, index) => {
        if (transfer?.action === 'place' && transfer.stationId === station.id &&
            transfer.item.orderId === item.orderId) return;
        const point = this.getItemSurface(station, index);
        addItem(mesh, item, point.x, point.y, point.height);
      };
      for (const station of this.map.stations) {
        const job = station.activeJob;
        if (job?.progress >= 1) {
          const recipe = DoceTurno.CONSTANTS.RECIPES[job.recipeId];
          place({
            kind: job.stepIdx === recipe.steps.length - 1 ? 'dish' : 'partial',
            recipeId: job.recipeId,
            stepIdx: job.stepIdx + 1
          }, station);
        }
        if (station.type === 'pass_counter') {
          station.items.slice(0, 6).forEach((item, index) => place(item, station, index));
        }
      }
      for (const guest of game.customers) {
        const station = guest.state === 'eating' && this.map.getStation(guest.seatId);
        if (station) place({ kind: 'dish', recipeId: guest.desiredRecipeId, orderId: guest.orderId }, station);
      }
    }

    drawPeople(mesh, game, staff) {
      const reducedMotion = this.settings.reducedMotion;
      for (const person of [...game.customers, ...game.staff]) {
        if (person === staff || person.isOffSite) continue;
        const seat = SEATED_STATES.has(person.state) && this.map.getStation(person.seatId);
        const task = person.aiTask;
        const workstation = person.state === 'working' && task?.type === 'attend_station' &&
          this.map.getStation(task.stationId);
        const facing = seat || workstation ||
          (person.state === 'waiting_pay' && this.map.stations.find((s) => s.type === 'cashier'));
        const moving = !seat && !workstation && Math.hypot(person.vx, person.vy) > 5;
        let heading = this.personHeadings.get(person) ?? Math.PI / 2;
        if (facing) heading = Math.atan2(facing.x - person.x, facing.y - person.y);
        else if (moving) heading = Math.atan2(person.vx, person.vy);
        this.personHeadings.set(person, heading);

        const step = moving && !reducedMotion ? Math.sin(person.walkPhase) : 0;
        const eating = person.state === 'eating' && seat;
        const reach = !reducedMotion && (eating || workstation)
          ? (eating ? 0.5 - 0.5 * Math.cos(person.eatTimer * 4) : 0.5 + 0.45 * Math.sin(game.shiftElapsed * 7))
          : 0;
        addPerson(mesh, person, heading, {
          seatedHeight: seat ? (seat.type === 'counter_seat' ? 34 : 22) : 0,
          stride: step * 10,
          lift: Math.abs(step) * 1.7,
          reach
        });
      }
    }

    getTarget(staff) {
      const { forward } = this.getBasis();
      const origin = [staff.x, this.getEyeHeight(staff), staff.y];
      let best = REACH;
      let target = null;
      for (const station of this.map.stations) {
        if (station.enabled === false) continue;
        const [left, front, right, back] = stationBounds(station);
        const depth = rayDepth(origin, forward, [left, 0, front], [right, STATION_HEIGHT[station.type], back], best);
        if (depth < best && !this.map.getNavigation().hasWallBetween(staff, {
          x: staff.x + forward[0] * depth, y: staff.y + forward[2] * depth
        })) {
          best = depth;
          target = station;
        }
      }
      return target;
    }

    move(staff, dx, dy) {
      return this.map.getNavigation().move(staff, dx, dy);
    }

    buildRoom() {
      const mesh = [];
      for (const zone of this.map.zones) {
        const floorColor = zone.id === 'hall' ? this.map.floorAccent || zone.floorColor : zone.floorColor;
        addBox(mesh, zone.x + zone.w / 2, zone.y + zone.h / 2, zone.w, zone.h, -5, 5, floorColor);
        const tile = zone.id === 'hall' ? 60 : 80;
        for (let x = zone.x + tile; x < zone.x + zone.w; x += tile) {
          addBox(mesh, x, zone.y + zone.h / 2, 2, zone.h, 0, 0.3, zone.accent);
        }
        for (let y = zone.y + tile; y < zone.y + zone.h; y += tile) {
          addBox(mesh, zone.x + zone.w / 2, y, zone.w, 2, 0, 0.3, zone.accent);
        }
        if (zone.y === this.map.building.y) {
          addBox(mesh, zone.x + zone.w / 2, zone.y + 5, zone.w, 10, 0, 145, ZONE_COLORS[zone.id]);
          addBox(mesh, zone.x + zone.w / 2, zone.y + 12, zone.w, 4, 40, 3, zone.accent);
        }
      }
      for (const wall of this.map.getWalls()) {
        addBox(mesh, wall.x + wall.w / 2, wall.y + wall.h / 2, wall.w, wall.h, 0, 128, wall.color);
        addBox(mesh, wall.x + wall.w / 2, wall.y + wall.h / 2, wall.w + 2, wall.h + 2, 128, 3, '#efd7b7');
      }

      for (const s of this.map.stations) {
        if (s.enabled === false) continue;
        const height = STATION_HEIGHT[s.type];
        const color = ZONE_COLORS[s.zone];
        if (s.seatPos) addPlaceSetting(mesh, s, height);
        if (s.type !== 'table') {
          const body = Math.min(height - 4, 46);
          addBox(mesh, s.x, s.y, s.w - 4, s.h - 4, 0, body, color);
          addBox(mesh, s.x, s.y, s.w, s.h, body, 4, '#ebc9a3');
          if (PRODUCTION_EQUIPMENT.has(s.type)) {
            addProductionEquipment(mesh, s);
          } else if (height > body + 4) {
            addBox(mesh, s.x, s.y, s.w * 0.76, s.h * 0.66, body + 4, height - body - 4, '#394d50');
            addBox(mesh, s.x, s.y, s.w * 0.43, s.h * 0.23, height, 1, '#f3d5a1');
          }
          continue;
        }
        for (const dx of [-1, 1]) {
          for (const dy of [-1, 1]) {
            addBox(mesh, s.x + dx * (s.w / 2 - 9), s.y + dy * (s.h / 2 - 9), 7, 7, 0, height, color);
          }
        }
        addBox(mesh, s.x, s.y, s.w, s.h, height - 5, 5, '#bc835b');
        addBox(mesh, s.x, s.y, 23, 23, height, 1, '#f2d0a6');
      }
      return new Float32Array(mesh);
    }

    draw(buffer, count) {
      const gl = this.gl;
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.vertexAttribPointer(this.position, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(this.color, 3, gl.FLOAT, false, 24, 12);
      gl.drawArrays(gl.TRIANGLES, 0, count);
    }

    drawRoute(mesh, staff, station) {
      if (!station) {
        this.guidance = null;
        return;
      }
      const navigation = this.map.getNavigation();
      let guide = this.guidance;
      if (!guide || guide.navigation !== navigation || guide.staffId !== staff.id ||
          guide.stationId !== station.id || Math.hypot(guide.x - staff.x, guide.y - staff.y) > 30) {
        const target = station.waiterInteractPos && staff.x < station.x
          ? station.waiterInteractPos
          : station.interactPos;
        const route = navigation.findRoute(staff, target);
        const dots = [];
        let x = staff.x;
        let y = staff.y;
        let gap = 38;
        for (const point of route) {
          let length = Math.hypot(point.x - x, point.y - y);
          while (length >= gap && dots.length < 10) {
            x += (point.x - x) * gap / length;
            y += (point.y - y) * gap / length;
            dots.push({ x, y });
            length = Math.hypot(point.x - x, point.y - y);
            gap = 45;
          }
          if (dots.length >= 10) break;
          gap -= length;
          x = point.x;
          y = point.y;
        }
        guide = { navigation, staffId: staff.id, stationId: station.id, x: staff.x, y: staff.y, dots };
        this.guidance = guide;
      }
      for (const point of guide.dots) addBox(mesh, point.x, point.y, 8, 8, 0.8, 0.8, '#ffc85c');
    }

    render(game, staff) {
      const gl = this.gl;
      const canvas = this.canvas;
      const width = Math.max(1, Math.min(1600, canvas.clientWidth));
      const height = Math.max(1, Math.round(width * canvas.clientHeight / Math.max(1, canvas.clientWidth)));
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
      }
      gl.viewport(0, 0, width, height);
      gl.clearColor(0.24, 0.18, 0.16, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const basis = this.getBasis();
      const { forward, right, up } = basis;
      const transfer = this.getVisibleTransfer(game, staff, basis);
      gl.uniform3f(this.uniforms.eye, staff.x, this.getEyeHeight(staff), staff.y);
      gl.uniform3fv(this.uniforms.forward, forward);
      gl.uniform3fv(this.uniforms.right, right);
      gl.uniform3fv(this.uniforms.up, up);
      gl.uniform1f(this.uniforms.aspect, width / height);
      gl.uniform1f(this.uniforms.focal, 1 / Math.tan(this.settings.fieldOfView * Math.PI / 360));
      gl.uniform1f(this.uniforms.opacity, 1);

      const roomStyle = [game.activeTables, this.map.width, this.map.floorAccent, ...game.business.equipment].join('|');
      if (this.staticKey !== roomStyle) {
        this.staticKey = roomStyle;
        const room = this.buildRoom();
        gl.bindBuffer(gl.ARRAY_BUFFER, this.staticBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, room, gl.STATIC_DRAW);
        this.staticCount = room.length / 6;
      }
      this.draw(this.staticBuffer, this.staticCount);

      const props = [];
      this.drawSurfaceItems(props, game, transfer);
      const destination = game.getGuidanceStation(staff);
      this.drawRoute(props, staff, destination);
      this.drawPeople(props, game, staff);
      const target = this.getTarget(staff);
      const markedId = destination?.id;
      const steam = [];
      for (const s of this.map.stations) {
        if (!s.activeJob && s !== target && s.id !== markedId) continue;
        const height = STATION_HEIGHT[s.type] + 3;
        const state = game.getProductionState(s, s === target ? staff : null);
        const color = STATION_LIGHTS[state];
        const lightWidth = s === target ? s.w * 0.55 : 14;
        addBox(props, s.x, s.y, lightWidth, 8, height, state === 'ready' ? 6 : 2, color);
        if (state === 'ready' || state === 'turbo') {
          addBox(props, s.x, s.y, state === 'ready' ? 8 : 4, 5, height + 8, state === 'ready' ? 5 : 12, color);
        }
        if ((state === 'working' || state === 'turbo') && !this.settings.reducedMotion &&
            (s.type === 'espresso' || s.type === 'oven')) {
          for (let i = 0; i < 3; i++) {
            const age = (game.shiftElapsed * 1.3 + i / 3) % 1;
            addSteamPuff(steam, s.x + Math.sin(age * 4 + i) * 6, s.y,
              height + 8 + age * 31, 4 + age * 7, right, up);
          }
        }
        if (s.id === markedId) {
          addBox(props, s.x, s.y, 12, 12, height + 20, 12, '#ffc85c');
        }
      }
      gl.bindBuffer(gl.ARRAY_BUFFER, this.dynamicBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(props), gl.DYNAMIC_DRAW);
      this.draw(this.dynamicBuffer, props.length / 6);
      if (steam.length) {
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
        gl.depthMask(false);
        gl.uniform1f(this.uniforms.opacity, 0.29);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(steam), gl.DYNAMIC_DRAW);
        this.draw(this.dynamicBuffer, steam.length / 6);
        gl.depthMask(true);
        gl.disable(gl.BLEND);
      }
      this.drawHeldItems(staff, width / height, transfer);
      return target;
    }
  }

  DoceTurno.FirstPersonView = FirstPersonView;
})(window);
