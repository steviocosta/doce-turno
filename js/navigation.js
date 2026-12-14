(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});
  const CLEARANCE = 12;

  function contains(box, x, y) {
    return x > box.left && x < box.right && y > box.top && y < box.bottom;
  }

  function intersects(box, a, b) {
    let entry = 0;
    let exit = 1;
    for (const [axis, min, max] of [['x', box.left, box.right], ['y', box.top, box.bottom]]) {
      const delta = b[axis] - a[axis];
      if (Math.abs(delta) < 0.00001) {
        if (a[axis] <= min || a[axis] >= max) return false;
        continue;
      }
      const near = (min - a[axis]) / delta;
      const far = (max - a[axis]) / delta;
      entry = Math.max(entry, Math.min(near, far));
      exit = Math.min(exit, Math.max(near, far));
      if (entry >= exit) return false;
    }
    return true;
  }

  function distance(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  class Navigation {
    constructor(map, publicOnly) {
      this.map = map;
      this.walls = map.getWalls();
      const stations = map.stations.filter((s) => s.enabled !== false)
        .map((s) => ({ x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h }));
      const staffZones = publicOnly ? map.zones.filter((zone) => zone.id === 'kitchen' || zone.id === 'stock') : [];
      this.obstacles = [...this.walls, ...stations, ...staffZones].map((rect) => ({
        left: rect.x - CLEARANCE, right: rect.x + rect.w + CLEARANCE,
        top: rect.y - CLEARANCE, bottom: rect.y + rect.h + CLEARANCE
      }));
    }

    isClear(a, b) {
      return !this.obstacles.some((obstacle) => intersects(obstacle, a, b));
    }

    hasWallBetween(a, b) {
      return this.walls.some((wall) => intersects({
        left: wall.x, right: wall.x + wall.w, top: wall.y, bottom: wall.y + wall.h
      }, a, b));
    }

    move(actor, dx, dy) {
      const { x, y } = actor;
      const target = this.map.clampPosition(x + dx, y + dy, 18);
      const resolve = (from, to) => {
        if (this.isClear(from, to)) return to;
        // Permite sair se uma transição colocou o personagem junto a um móvel.
        const exitsObstacle = this.obstacles.every((box) => {
          if (!intersects(box, from, to)) return true;
          if (!contains(box, from.x, from.y)) return false;
          const depth = (point) => Math.min(point.x - box.left, box.right - point.x,
            point.y - box.top, box.bottom - point.y);
          return depth(to) < depth(from);
        });
        return exitsObstacle ? to : from;
      };
      const point = resolve({ x, y }, { x: target.x, y });
      return resolve(point, { x: point.x, y: target.y });
    }

    getGraph() {
      if (this.graph) return this.graph;
      const corners = this.obstacles.flatMap((obstacle) =>
        [obstacle.left - 1, obstacle.right + 1].flatMap((x) =>
          [obstacle.top - 1, obstacle.bottom + 1].map((y) => ({ x, y }))));
      const nodes = corners.filter((point) => {
        const indoor = this.map.clampPosition(point.x, point.y, 18);
        return indoor.x === point.x && indoor.y === point.y &&
          !this.obstacles.some((box) => contains(box, point.x, point.y));
      }).map((point) => ({ ...point, edges: [] }));
      for (let i = 0; i < nodes.length; i++) {
        for (let j = i + 1; j < nodes.length; j++) {
          if (!this.isClear(nodes[i], nodes[j])) continue;
          const length = distance(nodes[i], nodes[j]);
          nodes[i].edges.push([j, length]);
          nodes[j].edges.push([i, length]);
        }
      }
      this.graph = nodes;
      return nodes;
    }

    findIndoorRoute(start, target) {
      if (this.isClear(start, target)) return [target];
      const nodes = this.getGraph();
      const best = nodes.map((point) => this.isClear(start, point) ? distance(start, point) : Infinity);
      const canFinish = nodes.map((point) => this.isClear(point, target));
      const visited = new Set();
      const previous = new Array(nodes.length).fill(-1);
      let finish = -1;
      let shortest = Infinity;

      for (let i = 0; i < nodes.length; i++) {
        let current = -1;
        for (let n = 0; n < nodes.length; n++) {
          if (!visited.has(n) && best[n] < shortest && (current === -1 || best[n] < best[current])) current = n;
        }
        if (current === -1) break;
        visited.add(current);
        const endCost = best[current] + distance(nodes[current], target);
        if (canFinish[current] && endCost < shortest) {
          shortest = endCost;
          finish = current;
        }
        for (const [next, length] of nodes[current].edges) {
          const cost = best[current] + length;
          if (cost < best[next]) {
            best[next] = cost;
            previous[next] = current;
          }
        }
      }
      if (finish === -1) return [];
      const route = [target];
      for (let n = finish; n >= 0; n = previous[n]) route.push({ x: nodes[n].x, y: nodes[n].y });
      return route.reverse();
    }

    findRoute(start, target) {
      const { entrance, exit, building } = this.map;
      const threshold = building.y + building.h - 32;
      const door = (point) => ({
        x: Math.abs(point.x - entrance.x) < Math.abs(point.x - exit.x) ? entrance.x : exit.x,
        y: threshold
      });
      const outsideStart = start.y > threshold;
      const outsideEnd = target.y > threshold;
      const insideStart = outsideStart ? door(start) : start;
      const insideEnd = outsideEnd ? door(target) : target;
      const route = this.findIndoorRoute(insideStart, insideEnd);
      if (!route.length) return [];
      if (outsideStart) route.unshift(insideStart);
      if (outsideEnd) route.push(target);
      return route;
    }

    routeLength(start, target) {
      const route = this.findRoute(start, target);
      if (!route.length) return Infinity;
      return route.reduce((sum, point, index) =>
        sum + distance(index === 0 ? start : route[index - 1], point), 0);
    }

    advance(actor, target, budget) {
      const last = actor.navigation;
      if (!last || last.map !== this || last.tx !== target.x || last.ty !== target.y ||
          last.x !== actor.x || last.y !== actor.y) {
        actor.navigation = {
          map: this, tx: target.x, ty: target.y, x: actor.x, y: actor.y,
          route: this.findRoute(actor, target), index: 0
        };
      }
      const route = actor.navigation;
      let x = actor.x;
      let y = actor.y;
      while (budget > 0 && route.index < route.route.length) {
        const point = route.route[route.index];
        const length = Math.hypot(point.x - x, point.y - y);
        if (length <= budget) {
          x = point.x;
          y = point.y;
          route.index += 1;
          budget -= length;
        } else {
          x += (point.x - x) * budget / length;
          y += (point.y - y) * budget / length;
          budget = 0;
        }
      }
      route.x = x;
      route.y = y;
      return { x, y, arrived: route.route.length > 0 && route.index === route.route.length };
    }
  }

  DoceTurno.Navigation = Navigation;
})(window);
