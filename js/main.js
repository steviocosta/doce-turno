(function (global) {
  'use strict';

  const DoceTurno = (global.DoceTurno = global.DoceTurno || {});

  window.addEventListener('DOMContentLoaded', () => {
    const canvas = document.getElementById('game-canvas');
    const firstPersonCanvas = document.getElementById('first-person-canvas');
    const game = new DoceTurno.GameLoop(canvas, firstPersonCanvas);
    global.__doceTurno = game;

    let mouseCaptured = false;
    let drag = null;
    document.getElementById('btn-overview').addEventListener('click', () => game.releasePossession());
    document.addEventListener('pointerlockchange', () => {
      const captured = document.pointerLockElement === firstPersonCanvas;
      if (mouseCaptured && !captured) game.releasePossession();
      if (captured && !game.getFirstPersonStaff()) document.exitPointerLock();
      mouseCaptured = captured;
    });

    firstPersonCanvas.addEventListener('pointerdown', (event) => {
      if (event.button === 0 && !mouseCaptured) {
        drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
        firstPersonCanvas.setPointerCapture(event.pointerId);
      }
    });
    firstPersonCanvas.addEventListener('pointermove', (event) => {
      const staff = game.getFirstPersonStaff();
      if (!staff || mouseCaptured || drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      drag.moved ||= dx !== 0 || dy !== 0;
      drag.x = event.clientX;
      drag.y = event.clientY;
      game.firstPerson.look(staff, dx, dy);
    });
    firstPersonCanvas.addEventListener('pointerup', (event) => {
      if (drag?.id !== event.pointerId) return;
      if (!drag.moved && game.getFirstPersonStaff()) game.firstPerson.captureMouse();
      drag = null;
    });
    firstPersonCanvas.addEventListener('lostpointercapture', () => { drag = null; });
    document.addEventListener('mousemove', (event) => {
      const staff = game.getFirstPersonStaff();
      if (mouseCaptured && staff) game.firstPerson.look(staff, event.movementX, event.movementY);
    });

    // Clique no Canvas para assumir controle de personagens
    canvas.addEventListener('click', (e) => {
      const rect = canvas.getBoundingClientRect();
      const scaleX = canvas.width / rect.width;
      const scaleY = canvas.height / rect.height;
      const x = (e.clientX - rect.left) * scaleX;
      const y = (e.clientY - rect.top) * scaleY;
      game.handleCanvasClick(x, y);
    });

    // Controles de teclado
    window.addEventListener('keydown', (e) => {
      if (document.getElementById('view-settings').open) return;
      const titleOverlay = document.getElementById('screen-title');
      const isMenuOpen = titleOverlay && !titleOverlay.classList.contains('hidden');
      if (isMenuOpen) {
        if (e.key === 'Escape' && game.phase !== 'title' && game.phase !== 'gameover') {
          game.ui.resumeFromMenu();
        }
        return;
      }

      const marketModal = document.getElementById('modal-market');
      if (marketModal && !marketModal.classList.contains('hidden')) {
        if (e.key === 'Escape') game.ui.closeMarketModal();
        return;
      }

      const skillModal = document.getElementById('modal-skills');
      if (!skillModal.classList.contains('hidden')) {
        if (e.key === 'Escape') game.ui.closeSkillModal();
        return;
      }

      if (game.phase !== 'shift') return;

      const key = e.key.toLowerCase();
      if (key === 'o' && !e.repeat) {
        game.ui.openViewSettings();
        return;
      }

      if (key === 'w' || e.key === 'ArrowUp') { game.input.up = true; e.preventDefault(); }
      if (key === 's' || e.key === 'ArrowDown') { game.input.down = true; e.preventDefault(); }
      if (key === 'a' || e.key === 'ArrowLeft') { game.input.left = true; e.preventDefault(); }
      if (key === 'd' || e.key === 'ArrowRight') { game.input.right = true; e.preventDefault(); }

      // Interagir / QTE Turbo
      if (e.code === 'Space' || key === 'e') {
        e.preventDefault();
        if (!game.paused && !e.repeat) {
          const possessed = game.getPossessedStaff();
          if (possessed) possessed.triggerManualInteract(game);
        }
      }

      // Soltar controle para IA
      if (e.key === 'Escape') {
        game.releasePossession();
      }

      // Pausar
      if (key === 'p') {
        game.togglePause();
      }

      // Alternar câmera (Auto / Aproximada / Panorâmica)
      if (key === 'c') {
        game.cycleCameraMode();
      }

      // Atalhos 1..7 para assumir controle
      if (!e.repeat && /^[1-7]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        if (game.staff[idx]) {
          game.togglePossessStaff(game.staff[idx].id);
        }
      }
    });

    window.addEventListener('keyup', (e) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || e.key === 'ArrowUp') game.input.up = false;
      if (key === 's' || e.key === 'ArrowDown') game.input.down = false;
      if (key === 'a' || e.key === 'ArrowLeft') game.input.left = false;
      if (key === 'd' || e.key === 'ArrowRight') game.input.right = false;
    });

    window.addEventListener('blur', () => {
      drag = null;
      game.clearMovement();
      if (game.getFirstPersonStaff()) {
        game.paused = true;
        game.releasePossession();
      }
    });
  });
})(window);
