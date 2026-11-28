/* Static clone of https://guns.lol/codn — re-implements the page-enter gate,
   background audio playback, volume control and small UI toggles without the
   original Next.js runtime / backend. */
(function () {
  'use strict';

  var CLICK_SOUND = 'assets/click.mp3';
  var ENTER_FADE_MS = 750;

  function ready(fn) {
    if (document.readyState !== 'loading') { fn(); }
    else { document.addEventListener('DOMContentLoaded', fn); }
  }

  ready(function () {
    var overlay = document.querySelector('.GUNS__43-018c3d03-bfee722b-0ec7977f');
    var music = document.querySelector('audio');
    var entered = false;

    // ---- volume slider(s) ----
    function setVolume(pct) {
      pct = Math.max(0, Math.min(100, pct));
      if (music) { music.volume = pct / 100; }
      document.querySelectorAll('input[type="range"]').forEach(function (inp) {
        if (String(inp.value) !== String(pct)) { inp.value = String(pct); }
        inp.setAttribute('aria-valuenow', String(pct));
        var track = inp.parentElement;
        if (track) {
          var fill = track.querySelector('.GUNS__57-039aee70-e5a62261-c63c93e9');
          if (fill) { fill.style.width = pct + '%'; }
        }
      });
    }

    document.querySelectorAll('input[type="range"]').forEach(function (inp) {
      inp.addEventListener('input', function () { setVolume(Number(inp.value)); });
      inp.addEventListener('change', function () { setVolume(Number(inp.value)); });
    });
    setVolume(100);

    // ---- page enter ----
    function enter() {
      if (entered) { return; }
      entered = true;

      // click sound
      try {
        var sfx = new Audio(CLICK_SOUND);
        sfx.volume = music ? music.volume : 1;
        sfx.play().catch(function () {});
      } catch (e) {}

      // background music
      if (music) {
        try { music.loop = true; music.play().catch(function () {}); } catch (e) {}
      }

      if (overlay) {
        overlay.classList.add('GUNS__da-7d43e412-1de3c2c1-729cfd30');
        overlay.style.opacity = '0';
        overlay.style.pointerEvents = 'none';
        window.setTimeout(function () {
          overlay.style.display = 'none';
          document.documentElement.style.overflow = '';
          document.body.style.overflow = '';
        }, ENTER_FADE_MS);
      }
      document.documentElement.setAttribute('data-user-page-enter-transition', 'done');
    }

    if (overlay) {
      overlay.addEventListener('click', enter);
      overlay.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') { enter(); }
      });
      overlay.setAttribute('tabindex', '0');
      overlay.setAttribute('role', 'button');
    } else {
      // no overlay present; start music on first interaction
      document.addEventListener('click', enter, { once: true });
    }

    // ---- "Scroll for more" ----
    document.querySelectorAll('.GUNS__1c-b0f698f7-d1505db6-7276de7d').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var firstSection = document.querySelector('.GUNS__9d-aa0d7193-ab3c9d09-69855837') ||
                           document.querySelector('.GUNS__93-3c334130-83cd226e-15ccda62');
        if (firstSection && firstSection.scrollIntoView) { firstSection.scrollIntoView({ behavior: 'smooth' }); }
        else { window.scrollTo({ top: window.innerHeight, behavior: 'smooth' }); }
      });
    });

    // ---- scroll reveal (simple IntersectionObserver fallback) ----
    if ('IntersectionObserver' in window) {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) {
          if (en.isIntersecting) {
            en.target.setAttribute('data-reveal-active', 'true');
            en.target.setAttribute('data-reveal-done', 'true');
            io.unobserve(en.target);
          }
        });
      }, { threshold: 0.05 });
      document.querySelectorAll('[data-reveal-active="false"]').forEach(function (el) { io.observe(el); });
    } else {
      document.querySelectorAll('[data-reveal-active="false"]').forEach(function (el) {
        el.setAttribute('data-reveal-active', 'true');
        el.setAttribute('data-reveal-done', 'true');
      });
    }

    // ---- audio player module: basic play/pause on the shared <audio> ----
    // find any button inside the portfolio audio module that toggles playback
    if (music) {
      document.querySelectorAll('[data-testid], button').forEach(function (btn) {
        var label = (btn.getAttribute('aria-label') || '').toLowerCase();
        if (label.indexOf('play') >= 0 || label.indexOf('pause') >= 0) {
          btn.addEventListener('click', function () {
            if (music.paused) { music.play().catch(function () {}); }
            else { music.pause(); }
          });
        }
      });
    }
  });
})();
