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

    // ---- profile container entrance animation on page load ----
    function triggerProfileEntrance() {
      if (document.documentElement.hasAttribute('data-profile-loaded')) { return; }
      var container = document.querySelector('.GUNS__93-3c334130-83cd226e-15ccda62');
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          document.documentElement.setAttribute('data-profile-loaded', 'true');
          if (container) {
            var done = false;
            var finish = function () {
              if (done) { return; }
              done = true;
              document.documentElement.setAttribute('data-profile-loaded', 'done');
            };
            container.addEventListener('transitionend', function onEnd(e) {
              if (e.target === container && (e.propertyName === 'opacity' || e.propertyName === 'transform')) {
                container.removeEventListener('transitionend', onEnd);
                finish();
              }
            });
            window.setTimeout(finish, 950);
          }
        });
      });
    }

    if (document.readyState === 'complete') {
      triggerProfileEntrance();
    } else {
      window.addEventListener('load', triggerProfileEntrance, { once: true });
    }

    // ---- volume slider(s) & speaker mute/unmute ----
    var volumeContainer = document.querySelector('.GUNS__90-2f1123ac-d6ec9f60-17266127');
    var volumeBtn = volumeContainer ? volumeContainer.querySelector(':scope > span') : null;
    var volumeOnIcon = volumeBtn ? volumeBtn.querySelector('svg') : null;
    var volumeOffIcon = null;
    var currentVolume = 100;
    var lastNonZeroVolume = 100;
    var isMuted = false;

    if (volumeBtn && volumeOnIcon) {
      var svgNS = 'http://www.w3.org/2000/svg';
      volumeOffIcon = document.createElementNS(svgNS, 'svg');
      volumeOffIcon.setAttribute('width', '1em');
      volumeOffIcon.setAttribute('height', '1em');
      volumeOffIcon.setAttribute('viewBox', '0 0 48 48');
      volumeOffIcon.style.display = 'none';

      var defs = document.createElementNS(svgNS, 'defs');
      var mask = document.createElementNS(svgNS, 'mask');
      mask.setAttribute('id', 'ipTVolumeMute0');

      var g = document.createElementNS(svgNS, 'g');
      g.setAttribute('fill', 'none');
      g.setAttribute('stroke', '#fff');
      g.setAttribute('stroke-width', '4');

      var bodyPath = document.createElementNS(svgNS, 'path');
      bodyPath.setAttribute('fill', '#555');
      bodyPath.setAttribute('stroke-linejoin', 'round');
      bodyPath.setAttribute('d', 'M24 6v36c-7 0-12.201-9.16-12.201-9.16H6a2 2 0 0 1-2-2V17.01a2 2 0 0 1 2-2h5.799S17 6 24 6Z');

      var crossPath = document.createElementNS(svgNS, 'path');
      crossPath.setAttribute('stroke-linecap', 'round');
      crossPath.setAttribute('stroke-linejoin', 'round');
      crossPath.setAttribute('d', 'm40.735 20.286l-8.485 8.485m0-8.485l8.485 8.485');

      g.appendChild(bodyPath);
      g.appendChild(crossPath);
      mask.appendChild(g);
      defs.appendChild(mask);

      var rectPath = document.createElementNS(svgNS, 'path');
      rectPath.setAttribute('fill', 'currentColor');
      rectPath.setAttribute('d', 'M0 0h48v48H0z');
      rectPath.setAttribute('mask', 'url(#ipTVolumeMute0)');

      volumeOffIcon.appendChild(defs);
      volumeOffIcon.appendChild(rectPath);
      volumeBtn.appendChild(volumeOffIcon);

      volumeBtn.setAttribute('role', 'button');
      volumeBtn.setAttribute('tabindex', '0');
    }

    function updateSpeakerUI() {
      if (!volumeBtn || !volumeOnIcon || !volumeOffIcon) { return; }
      var muted = isMuted || currentVolume === 0;
      volumeOnIcon.style.display = muted ? 'none' : '';
      volumeOffIcon.style.display = muted ? '' : 'none';
      var label = muted ? 'Turn sound on' : 'Turn sound off';
      volumeBtn.setAttribute('aria-label', label);
      volumeBtn.setAttribute('aria-pressed', muted ? 'true' : 'false');
      volumeBtn.setAttribute('title', label);
    }

    function setVolume(pct) {
      pct = Math.max(0, Math.min(100, pct));
      currentVolume = pct;
      if (pct > 0) {
        lastNonZeroVolume = pct;
        isMuted = false;
      } else {
        isMuted = true;
      }
      if (music) {
        music.volume = pct / 100;
        music.muted = isMuted;
      }
      document.querySelectorAll('input[type="range"]').forEach(function (inp) {
        if (String(inp.value) !== String(pct)) { inp.value = String(pct); }
        inp.setAttribute('aria-valuenow', String(pct));
        var track = inp.parentElement;
        if (track) {
          var fill = track.querySelector('.GUNS__57-039aee70-e5a62261-c63c93e9');
          if (fill) { fill.style.width = pct + '%'; }
        }
      });
      updateSpeakerUI();
    }

    function toggleSound() {
      if (isMuted || currentVolume === 0) {
        setVolume(lastNonZeroVolume > 0 ? lastNonZeroVolume : 100);
      } else {
        setVolume(0);
      }
    }

    if (volumeBtn) {
      volumeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleSound();
      });
      volumeBtn.addEventListener('keydown', function (e) {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          e.stopPropagation();
          toggleSound();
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
      triggerProfileEntrance();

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

    // ---- audio player module & synced animated lyrics ----
    var LYRICS_END_TIME = 151.97;
    var LYRICS = [
      { time: 19.56, text: 'We love smokedope' },
      { time: 22.03, text: 'Roshe run from the plug' },
      { time: 23.86, text: "I just poured up drank in the club, I'm in love" },
      { time: 27.32, text: "Linked up like Bluetooth in a rush, you ain't tough" },
      { time: 29.65, text: "Eurosteppin' while I'm high off the drugs" },
      { time: 31.85, text: 'Mastercard in my pocket' },
      { time: 34.28, text: 'Goyard, I love shopping, buying all this nonsense' },
      { time: 37.17, text: 'Clear G-Shock, tell the time when I want it' },
      { time: 39.76, text: "Gold Casio, slight flex, it ain't nothing" },
      { time: 42.47, text: "Wax the street, please don't ever fuckin' talk to me" },
      { time: 45.46, text: 'Beat your ass, seen your bro up on Hall of Meat' },
      { time: 48.12, text: "Lil' bro want a vape, yeah he been a fiend" },
      { time: 51.01, text: "Weed plant so big, it's like a tree" },
      { time: 53.75, text: "On my PC, I ain't PC" },
      { time: 56.14, text: 'I like fully auto-guns and smoking big green' },
      { time: 58.68, text: 'If you need me, know where to find me' },
      { time: 61.25, text: 'I be posted up at my bros, smoking broccoli' },
      { time: 63.99, text: 'Eastbay, tucked back, rocking North Face' },
      { time: 66.52, text: 'Shawty got a big butt, but she got a mid face' },
      { time: 69.28, text: "I been winnin' mind games, yeah, my ass in first place" },
      { time: 71.93, text: 'LRG and coogi, exotic prints and everything' },
      { time: 74.68, text: 'Cheetah print up on my bitch fit, I like my girl feisty' },
      { time: 77.65, text: "You won't see me this lit until I up the pipe, g" },
      { time: 80.33, text: "Misfit, that's what my teacher said when I was 13" },
      { time: 82.97, text: "Idiot, I ain't smart, but I grew up so nicely" },
      { time: 85.77, text: "In the whip, it's so old I can't feel the AC" },
      { time: 88.35, text: "This the peak, comedown, but don't be down around me" },
      { time: 90.96, text: 'Since a jit, I been different but no one could see' },
      { time: 93.56, text: 'Adderall since 3rd grade, why mama do that to me?' },
      { time: 96.95, text: 'Why she do that to me?' },
      { time: 98.16, text: "Bad kid couldn't sit still, focused on the screen" },
      { time: 100.92, text: "I was hungry couldn't eat a meal, all my friends were phony" },
      { time: 103.89, text: 'I was so damn lonely, so I had to look cool' },
      { time: 106.53, text: 'Do that to me, why she do that me?' },
      { time: 108.95, text: "Bad kid couldn't sit still, focused on the screen" },
      { time: 111.54, text: "I was hungry couldn't eat a meal, all my friends were phony" },
      { time: 114.58, text: 'I was so damn lonely, so I had to look cool' },
      { time: 117.23, text: 'Do that to me, why she do that me?' },
      { time: 119.52, text: "Bad kid couldn't sit still, focused on the screen" },
      { time: 122.24, text: "I was hungry couldn't eat a meal, all my friends were phony" },
      { time: 125.20, text: 'I was so damn lonely, so I had to look cool' },
      { time: 127.98, text: 'Do that to me, why she do that me?' },
      { time: 130.17, text: 'Huh, why she do that me?' },
      { time: 132.92, text: 'Do that to me, why she do that me, yeah? (Why she do that to me?)' },
      { time: 136.94, text: 'Why she do that me, huh? (Why she do that to me?)' },
      { time: 139.62, text: 'Why she do that me, yeah? (Why she do that to me?)' },
      { time: 142.31, text: 'Why she do that me? (Why she do that to me?)' },
      { time: 144.90, text: 'Smokedope2016' },
      { time: 147.01, text: 'Why she do that me? (Why she do that to me?)' },
      { time: 149.03, text: 'Why she do that me? Do that to me? Yeah' }
    ];

    var playerCard = document.querySelector('.GUNS__7a-b515ab01-32744781-bd9f9596');
    if (music && playerCard) {
      var timeRow = playerCard.querySelector('.GUNS__5a-9d9e5c3d-397a1591-c0fefe6c');
      var timeSpans = timeRow ? timeRow.querySelectorAll(':scope > span') : [];
      var elapsedEl = timeSpans[0] || null;
      var durationEl = timeSpans[timeSpans.length - 1] || null;
      var seekBar = playerCard.querySelector('.GUNS__fc-03ce5e2f-6bc6ea9c-ea813d3c');
      var seekFill = playerCard.querySelector('.GUNS__03-b858da30-82d46c49-d8e1032c');
      var seekKnob = playerCard.querySelector('.GUNS__0f-890c4356-146e0815-1042f5ad');
      var controlsWrap = playerCard.querySelector('.GUNS__91-5d3a15c3-4e254f78-0eb14391');
      var controlBtns = controlsWrap ? controlsWrap.querySelectorAll(':scope > span') : [];
      var prevBtn = controlBtns[0] || null;
      var playBtn = playerCard.querySelector('.GUNS__b9-1a6f35f5-afca6fab-8fde5e51') || controlBtns[1] || null;
      var nextBtn = controlBtns[2] || null;
      var lyricsList = playerCard.querySelector('.GUNS__5f-a7f2729c-11c55425-52a11493');

      var CLS_LINE = 'GUNS__2e-d242fe25-ffd8fad1-13d3e894';
      var CLS_ACTIVE = 'GUNS__4a-47d44945-22d13b20-20f78547';
      var CLS_ADJACENT = 'GUNS__c5-db06c013-692dacc5-962a153e';
      var CLS_FAR = 'GUNS__59-d51bd889-d18dc8c2-de301fe0';
      var CLS_PAST = 'GUNS__bf-2bf24bb0-5db579c3-b9b1813d';
      var CLS_WORD_PAST = 'GUNS__37-5aaca171-22ad226a-bd293863';
      var CLS_WORD_ACTIVE = 'GUNS__aa-bbfb78ac-cbc395bf-f56146ce';
      var CLS_WORD_UPCOMING = 'GUNS__82-8f3728be-ecdceb50-91d141bb';

      var fallbackDuration = 154.749;
      var rafId = 0;
      var isDraggingSeek = false;
      var lastActiveIdx = -999;
      var pendingSeekTime = null;

      function seekTo(sec) {
        var dur = getDuration();
        var clamped = Math.max(0, Math.min(dur, sec));
        if (music.readyState >= 1) {
          pendingSeekTime = null;
          music.currentTime = clamped;
        } else {
          pendingSeekTime = clamped;
          try { music.load(); } catch (err) {}
        }
      }

      function formatTime(sec) {
        if (!isFinite(sec) || sec < 0) { sec = 0; }
        var total = Math.floor(sec);
        var mins = Math.floor(total / 60);
        var secs = total % 60;
        return mins + ':' + (secs < 10 ? '0' + secs : String(secs));
      }

      function getDuration() {
        return (isFinite(music.duration) && music.duration > 0) ? music.duration : fallbackDuration;
      }

      function createPlayerIcon(isPlaying) {
        var ns = 'http://www.w3.org/2000/svg';
        var svg = document.createElementNS(ns, 'svg');
        svg.setAttribute('width', '1em');
        svg.setAttribute('height', '1em');
        svg.setAttribute('viewBox', '0 0 24 24');
        var path = document.createElementNS(ns, 'path');
        path.setAttribute('fill', 'currentColor');
        if (isPlaying) {
          path.setAttribute('d', 'M14 19V5h4v14zm-8 0V5h4v14z');
        } else {
          path.setAttribute('d', 'M8 17.175V6.825q0-.425.3-.713t.7-.287q.125 0 .263.037t.262.113l8.15 5.175q.225.15.338.375t.112.475t-.112.475t-.338.375l-8.15 5.175q-.125.075-.262.113T9 18.175q-.4 0-.7-.288t-.3-.712');
        }
        svg.appendChild(path);
        return svg;
      }

      function syncPlayButton() {
        if (!playBtn) { return; }
        var playing = !music.paused && !music.ended;
        var expectedState = playing ? 'pause' : 'play';
        if (playBtn.getAttribute('data-icon-state') !== expectedState) {
          playBtn.setAttribute('data-icon-state', expectedState);
          while (playBtn.firstChild) { playBtn.removeChild(playBtn.firstChild); }
          playBtn.appendChild(createPlayerIcon(playing));
        }
        var label = playing ? 'Pause' : 'Play';
        playBtn.setAttribute('aria-label', label);
        playBtn.setAttribute('aria-pressed', playing ? 'true' : 'false');
        playBtn.setAttribute('title', label);
      }

      var lyricItems = [];
      if (lyricsList) {
        while (lyricsList.firstChild) { lyricsList.removeChild(lyricsList.firstChild); }
        LYRICS.forEach(function (entry, idx) {
          var p = document.createElement('p');
          p.setAttribute('data-lyrics-line', String(idx));
          p.setAttribute('role', 'button');
          p.setAttribute('tabindex', '0');
          p.setAttribute('aria-label', 'Jump to lyric: ' + entry.text);
          p.className = CLS_LINE;
          p.style.setProperty('--lyrics-line-offset', String(idx + 1));

          var outerSpan = document.createElement('span');
          outerSpan.className = 'GUNS__dc-cf64ef92-4bb94b35-9891925b GUNS__a1-c4fea561-e8c4fde6-6a1c7c13';

          var rawWords = entry.text.split(/\s+/).filter(Boolean);
          var totalWeight = 0;
          var wordEntries = rawWords.map(function (word) {
            var wSpan = document.createElement('span');
            wSpan.className = 'GUNS__8e-4fe2aba2-175171cf-c5941e61';
            wSpan.textContent = word;
            outerSpan.appendChild(wSpan);
            var weight = Math.max(2, word.replace(/[^\w]/g, '').length + 1);
            totalWeight += weight;
            return { el: wSpan, weight: weight, start: 0, end: 1 };
          });

          var acc = 0;
          wordEntries.forEach(function (w) {
            w.start = acc / totalWeight;
            acc += w.weight;
            w.end = acc / totalWeight;
          });

          p.appendChild(outerSpan);
          lyricsList.appendChild(p);

          function jumpToLine(e) {
            if (e) { e.stopPropagation(); }
            seekTo(entry.time);
            if (music.paused) {
              entered = true;
              music.play().catch(function () {});
            }
            syncPlayerUI();
          }

          p.addEventListener('click', jumpToLine);
          p.addEventListener('keydown', function (e) {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              jumpToLine(e);
            }
          });

          lyricItems.push({ el: p, time: entry.time, words: wordEntries });
        });
      }

      function findActiveLineIndex(t) {
        if (t < LYRICS[0].time) { return -1; }
        var idx = 0;
        for (var i = 0; i < LYRICS.length; i++) {
          if (t >= LYRICS[i].time) { idx = i; }
          else { break; }
        }
        return idx;
      }

      function syncLyrics(t) {
        if (!lyricItems.length) { return; }
        var activeIdx = findActiveLineIndex(t);
        var lineChanged = activeIdx !== lastActiveIdx;
        lastActiveIdx = activeIdx;

        for (var i = 0; i < lyricItems.length; i++) {
          var item = lyricItems[i];
          var offset = i - activeIdx;
          var absOffset = Math.abs(offset);

          if (lineChanged) {
            item.el.style.setProperty('--lyrics-line-offset', String(offset));
            item.el.classList.toggle(CLS_ACTIVE, offset === 0);
            item.el.classList.toggle(CLS_ADJACENT, absOffset === 1);
            item.el.classList.toggle(CLS_FAR, absOffset >= 4);
            item.el.classList.toggle(CLS_PAST, offset < 0);

            if (absOffset > 5) {
              item.el.style.opacity = '0';
              item.el.style.pointerEvents = 'none';
              item.el.setAttribute('aria-hidden', 'true');
            } else {
              item.el.style.opacity = '';
              item.el.style.pointerEvents = '';
              item.el.removeAttribute('aria-hidden');
            }

            if (offset === 0) {
              item.el.setAttribute('aria-current', 'true');
            } else {
              item.el.removeAttribute('aria-current');
            }
          }

          if (offset === 0) {
            var lineStart = item.time;
            var lineEnd = (i + 1 < lyricItems.length) ? lyricItems[i + 1].time : LYRICS_END_TIME;
            var span = Math.max(0.4, lineEnd - lineStart);
            var prog = Math.max(0, Math.min(1, (t - lineStart) / span));

            for (var j = 0; j < item.words.length; j++) {
              var w = item.words[j];
              var isPast = prog >= w.end;
              var isCurrent = prog >= w.start && prog < w.end;
              var isUpcoming = prog < w.start;
              w.el.classList.toggle(CLS_WORD_PAST, isPast);
              w.el.classList.toggle(CLS_WORD_ACTIVE, isCurrent);
              w.el.classList.toggle(CLS_WORD_UPCOMING, isUpcoming);
            }
          } else if (lineChanged) {
            for (var k = 0; k < item.words.length; k++) {
              item.words[k].el.classList.remove(CLS_WORD_PAST, CLS_WORD_ACTIVE, CLS_WORD_UPCOMING);
            }
          }
        }
      }

      function syncPlayerUI() {
        var dur = getDuration();
        var rawCur = (pendingSeekTime !== null && music.readyState < 1) ? pendingSeekTime : (music.currentTime || 0);
        var cur = Math.max(0, Math.min(dur, rawCur));
        var pct = dur > 0 ? Math.max(0, Math.min(100, (cur / dur) * 100)) : 0;

        if (elapsedEl) { elapsedEl.textContent = formatTime(cur); }
        if (durationEl) { durationEl.textContent = formatTime(dur); }
        if (seekFill) { seekFill.style.width = pct.toFixed(4) + '%'; }
        if (seekKnob) { seekKnob.style.left = pct.toFixed(4) + '%'; }
        if (seekBar) {
          seekBar.setAttribute('aria-valuemax', String(Math.round(dur)));
          seekBar.setAttribute('aria-valuenow', String(Math.round(cur)));
          seekBar.setAttribute('aria-valuetext', formatTime(cur) + ' of ' + formatTime(dur));
        }
        syncPlayButton();
        syncLyrics(cur);
      }

      function startLoop() {
        if (rafId) { return; }
        function tick() {
          syncPlayerUI();
          if (!music.paused && !music.ended) {
            rafId = window.requestAnimationFrame(tick);
          } else {
            rafId = 0;
          }
        }
        rafId = window.requestAnimationFrame(tick);
      }

      function stopLoop() {
        if (rafId) {
          window.cancelAnimationFrame(rafId);
          rafId = 0;
        }
      }

      function togglePlayPause(e) {
        if (e) { e.stopPropagation(); }
        if (music.paused || music.ended) {
          entered = true;
          music.play().catch(function () {});
        } else {
          music.pause();
        }
        syncPlayerUI();
      }

      function jumpPrev(e) {
        if (e) { e.stopPropagation(); }
        var t = (pendingSeekTime !== null && music.readyState < 1) ? pendingSeekTime : (music.currentTime || 0);
        var idx = findActiveLineIndex(t);
        if (idx >= 0 && (t - LYRICS[idx].time) > 1.5) {
          seekTo(LYRICS[idx].time);
        } else if (idx > 0) {
          seekTo(LYRICS[idx - 1].time);
        } else {
          seekTo(0);
        }
        syncPlayerUI();
      }

      function jumpNext(e) {
        if (e) { e.stopPropagation(); }
        var t = (pendingSeekTime !== null && music.readyState < 1) ? pendingSeekTime : (music.currentTime || 0);
        var idx = findActiveLineIndex(t);
        if (idx + 1 < LYRICS.length) {
          seekTo(LYRICS[idx + 1].time);
        } else {
          seekTo(0);
        }
        syncPlayerUI();
      }

      function bindButton(btn, fn) {
        if (!btn) { return; }
        btn.addEventListener('click', fn);
        btn.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            fn(e);
          }
        });
      }

      bindButton(playBtn, togglePlayPause);
      bindButton(prevBtn, jumpPrev);
      bindButton(nextBtn, jumpNext);

      if (seekBar) {
        var seekAtClientX = function (clientX) {
          var rect = seekBar.getBoundingClientRect();
          if (!rect.width) { return; }
          var ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
          seekTo(ratio * getDuration());
          syncPlayerUI();
        };

        seekBar.setAttribute('role', 'slider');
        seekBar.setAttribute('aria-label', 'Seek audio');
        seekBar.addEventListener('pointerdown', function (e) {
          e.preventDefault();
          e.stopPropagation();
          isDraggingSeek = true;
          if (seekBar.setPointerCapture) {
            try { seekBar.setPointerCapture(e.pointerId); } catch (err) {}
          }
          seekAtClientX(e.clientX);
        });
        seekBar.addEventListener('pointermove', function (e) {
          if (!isDraggingSeek) { return; }
          seekAtClientX(e.clientX);
        });
        var endDrag = function (e) {
          if (!isDraggingSeek) { return; }
          isDraggingSeek = false;
          if (seekBar.releasePointerCapture) {
            try { seekBar.releasePointerCapture(e.pointerId); } catch (err) {}
          }
        };
        seekBar.addEventListener('pointerup', endDrag);
        seekBar.addEventListener('pointercancel', endDrag);
        seekBar.addEventListener('keydown', function (e) {
          var dur = getDuration();
          var cur = (pendingSeekTime !== null && music.readyState < 1) ? pendingSeekTime : (music.currentTime || 0);
          if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
            e.preventDefault();
            seekTo(Math.max(0, cur - 5));
            syncPlayerUI();
          } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
            e.preventDefault();
            seekTo(Math.min(dur, cur + 5));
            syncPlayerUI();
          } else if (e.key === 'Home') {
            e.preventDefault();
            seekTo(0);
            syncPlayerUI();
          } else if (e.key === 'End') {
            e.preventDefault();
            seekTo(dur);
            syncPlayerUI();
          }
        });
      }

      music.addEventListener('play', function () {
        syncPlayerUI();
        startLoop();
      });
      music.addEventListener('pause', function () {
        stopLoop();
        syncPlayerUI();
      });
      music.addEventListener('ended', function () {
        stopLoop();
        syncPlayerUI();
      });
      music.addEventListener('timeupdate', syncPlayerUI);
      music.addEventListener('seeked', syncPlayerUI);
      music.addEventListener('loadedmetadata', function () {
        if (pendingSeekTime !== null) {
          var target = pendingSeekTime;
          pendingSeekTime = null;
          music.currentTime = target;
        }
        syncPlayerUI();
      });
      music.addEventListener('durationchange', syncPlayerUI);

      syncPlayerUI();
      if (!music.paused) { startLoop(); }
    }

    // ---- live Discord status via Lanyard API ----
    var LANYARD_URL = 'https://api.lanyard.rest/v1/users/1143526996870180904';
    var STATUS_ICONS = {
      online: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%2210%22%20fill%3D%22%2323a55a%22%2F%3E%3C%2Fsvg%3E',
      idle: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20fill%3D%22%23f0b232%22%20d%3D%22M12%202a10%2010%200%201%200%2010%2010c0-.46-.03-.91-.09-1.35A7.5%207.5%200%200%201%2013.35%202.09C12.91%202.03%2012.46%202%2012%202z%22%2F%3E%3C%2Fsvg%3E',
      dnd: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%2210%22%20fill%3D%22%23f23f43%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2210.2%22%20width%3D%2212%22%20height%3D%223.6%22%20rx%3D%221.8%22%20fill%3D%22%230b0b0b%22%2F%3E%3C%2Fsvg%3E',
      offline: 'assets/offline.png'
    };

    function resolveActivityImage(act) {
      var large = act && act.assets && act.assets.large_image;
      if (!large) { return null; }
      if (large.indexOf('mp:external/') === 0) {
        return 'https://media.discordapp.net/external/' + large.slice('mp:external/'.length);
      }
      if (large.indexOf('spotify:') === 0) {
        return 'https://i.scdn.co/image/' + large.slice('spotify:'.length);
      }
      if (act.application_id) {
        return 'https://cdn.discordapp.com/app-assets/' + act.application_id + '/' + large + '.png';
      }
      return null;
    }

    function renderLanyard(data) {
      var card = document.querySelector('.GUNS__a1-9c55e2ff-0953f188-17d83a59');
      if (!card || !data || !data.discord_user) { return; }

      var user = data.discord_user;
      var avatarImg = card.querySelector('.GUNS__83-d2bdaf6f-3cad8bdf-a3de98e7 > img:first-child');
      var statusImg = card.querySelector('.GUNS__22-0c0e9afd-711e289b-6f44184c');
      var nameSpan = card.querySelector('.GUNS__3c-6a7c3513-73d2b832-9139ae57 > span');
      var guildTagBox = card.querySelector('.GUNS__9b-72af2915-1aed0d7d-83c4ba4b');
      var badgeBox = card.querySelector('.GUNS__d1-695394d9-10f93f2a-443978b9');
      var statusTextSpan = card.querySelector('.GUNS__29-07f9604e-f4d8e0d9-ad473a5c');
      var artBox = card.querySelector('.GUNS__52-52910c19-55fca9a1-0a9f0587');

      if (avatarImg && user.id) {
        if (user.avatar) {
          var ext = user.avatar.indexOf('a_') === 0 ? 'gif' : 'webp';
          avatarImg.src = 'https://cdn.discordapp.com/avatars/' + user.id + '/' + user.avatar + '.' + ext + '?size=160';
        } else {
          var idx = Number((BigInt(user.id) >> 22n) % 6n);
          avatarImg.src = 'https://cdn.discordapp.com/embed/avatars/' + idx + '.png';
        }
        avatarImg.alt = (user.display_name || user.username || 'Discord') + ' avatar';
      }

      var statusKey = data.discord_status || 'offline';
      if (!STATUS_ICONS[statusKey]) { statusKey = 'offline'; }
      if (statusImg) {
        statusImg.src = STATUS_ICONS[statusKey];
        statusImg.alt = statusKey;
        statusImg.title = statusKey === 'dnd' ? 'Do Not Disturb' : statusKey.charAt(0).toUpperCase() + statusKey.slice(1);
      }

      if (nameSpan) {
        nameSpan.textContent = user.display_name || user.global_name || user.username || '';
      }

      if (guildTagBox) {
        var pg = user.primary_guild;
        if (pg && pg.tag) {
          guildTagBox.style.display = 'flex';
          var tagImg = guildTagBox.querySelector('img');
          var tagSpan = guildTagBox.querySelector('span');
          if (tagSpan) { tagSpan.textContent = pg.tag; }
          if (tagImg) {
            if (pg.badge && pg.identity_guild_id) {
              tagImg.src = 'https://cdn.discordapp.com/clan-badges/' + pg.identity_guild_id + '/' + pg.badge + '.png?size=32';
              tagImg.style.display = '';
            } else {
              tagImg.style.display = 'none';
            }
          }
        } else {
          guildTagBox.style.display = 'none';
        }
      }

      if (badgeBox) {
        var flags = typeof user.public_flags === 'number' ? user.public_flags : 0;
        badgeBox.style.display = (flags & 256) ? 'flex' : 'none';
      }

      if (artBox) {
        while (artBox.firstChild) { artBox.removeChild(artBox.firstChild); }
      }

      if (statusTextSpan) {
        while (statusTextSpan.firstChild) { statusTextSpan.removeChild(statusTextSpan.firstChild); }
        statusTextSpan.classList.remove('GUNS__72-cd73e190-809f964b-bfb2726a');

        var activities = Array.isArray(data.activities) ? data.activities : [];
        var customAct = null;
        var richAct = null;
        for (var i = 0; i < activities.length; i++) {
          if (activities[i].type === 4 && !customAct) { customAct = activities[i]; }
          else if (activities[i].type !== 4 && !richAct) { richAct = activities[i]; }
        }

        if (data.listening_to_spotify && data.spotify) {
          var spotifyText = 'Listening to ' + data.spotify.song + (data.spotify.artist ? ' — ' + data.spotify.artist : '');
          statusTextSpan.textContent = spotifyText;
          statusTextSpan.title = spotifyText;
          if (artBox && data.spotify.album_art_url) {
            var spImg = document.createElement('img');
            spImg.src = data.spotify.album_art_url;
            spImg.alt = data.spotify.album || 'Spotify album art';
            artBox.appendChild(spImg);
          }
        } else if (richAct) {
          var verb = richAct.type === 2 ? 'Listening to ' :
                     richAct.type === 3 ? 'Watching ' :
                     richAct.type === 1 ? 'Streaming ' :
                     richAct.type === 5 ? 'Competing in ' : 'Playing ';
          var actText = verb + (richAct.name || '') + (richAct.details ? ' — ' + richAct.details : richAct.state ? ' — ' + richAct.state : '');
          statusTextSpan.textContent = actText;
          statusTextSpan.title = actText;
          var artUrl = resolveActivityImage(richAct);
          if (artBox && artUrl) {
            var actImg = document.createElement('img');
            actImg.src = artUrl;
            actImg.alt = richAct.name || 'Activity';
            artBox.appendChild(actImg);
          }
        } else if (customAct && (customAct.state || (customAct.emoji && customAct.emoji.name))) {
          var fullTitle = '';
          if (customAct.emoji && customAct.emoji.id) {
            var emImg = document.createElement('img');
            emImg.src = 'https://cdn.discordapp.com/emojis/' + customAct.emoji.id + '.' + (customAct.emoji.animated ? 'gif' : 'webp') + '?size=32';
            emImg.alt = customAct.emoji.name || '';
            emImg.style.height = '15px';
            emImg.style.width = '15px';
            emImg.style.verticalAlign = '-2px';
            emImg.style.marginRight = '5px';
            emImg.style.borderRadius = '3px';
            statusTextSpan.appendChild(emImg);
          } else if (customAct.emoji && customAct.emoji.name) {
            fullTitle += customAct.emoji.name + (customAct.state ? ' ' : '');
          }
          if (customAct.state) {
            fullTitle += customAct.state;
          }
          if (fullTitle) {
            statusTextSpan.appendChild(document.createTextNode(fullTitle));
          }
          statusTextSpan.title = fullTitle;
        } else {
          var fallbackLabel = statusKey === 'dnd' ? 'Do Not Disturb' :
                              statusKey === 'online' ? 'Online' :
                              statusKey === 'idle' ? 'Idle' : 'currently offline';
          statusTextSpan.textContent = fallbackLabel;
          statusTextSpan.title = fallbackLabel;
          if (statusKey === 'offline') {
            statusTextSpan.classList.add('GUNS__72-cd73e190-809f964b-bfb2726a');
          }
        }
      }
    }

    function fetchLanyard() {
      if (typeof fetch !== 'function') { return; }
      fetch(LANYARD_URL, { cache: 'no-store' })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (json) {
          if (json && json.success && json.data) {
            renderLanyard(json.data);
          }
        })
        .catch(function () {});
    }

    fetchLanyard();
    window.setInterval(fetchLanyard, 15000);
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) { fetchLanyard(); }
    });

    // ---- live website viewership counter ----
    var viewsRow = document.querySelector('.GUNS__38-301bcaaf-9d61b88f-afdbaa22');
    var viewsSpan = viewsRow ? viewsRow.querySelector('.GUNS__c4-52afb1ed-980a1997-1f6253bb .GUNS__ba-7f5364ea-c3a36c5d-b0f3d011 > span') : null;
    if (viewsSpan) {
      var viewsSvg = viewsSpan.querySelector('svg');
      var viewsTextNode = null;
      for (var c = 0; c < viewsSpan.childNodes.length; c++) {
        if (viewsSpan.childNodes[c].nodeType === 3) {
          viewsTextNode = viewsSpan.childNodes[c];
          break;
        }
      }
      if (!viewsTextNode) {
        viewsTextNode = document.createTextNode('');
        if (viewsSvg && viewsSvg.nextSibling) {
          viewsSpan.insertBefore(viewsTextNode, viewsSvg.nextSibling);
        } else {
          viewsSpan.appendChild(viewsTextNode);
        }
      }

      var lastViews = -1;
      function renderViews(count) {
        if (typeof count !== 'number' || !isFinite(count) || count < 0) { return; }
        var normalized = Math.floor(count);
        if (normalized < lastViews) { return; }
        lastViews = normalized;
        viewsTextNode.nodeValue = ' ' + normalized.toLocaleString('en-US');
      }

      var viewStream = null;
      function connectViewStream() {
        if (typeof window.EventSource !== 'function') { return; }
        if (viewStream) {
          try { viewStream.close(); } catch (e) {}
        }
        viewStream = new window.EventSource('/api/views/stream');
        viewStream.onmessage = function (ev) {
          try {
            var payload = JSON.parse(ev.data);
            if (payload && typeof payload.views === 'number') {
              renderViews(payload.views);
            }
          } catch (e) {}
        };
      }

      connectViewStream();

      if (typeof fetch === 'function') {
        fetch('/api/views/hit', { method: 'POST', cache: 'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (data && typeof data.views === 'number') {
              renderViews(data.views);
            }
          })
          .catch(function () {});
      }

      document.addEventListener('visibilitychange', function () {
        if (!document.hidden && viewStream && viewStream.readyState === 2) {
          connectViewStream();
        }
      });
      window.addEventListener('pagehide', function () {
        if (viewStream) {
          try { viewStream.close(); } catch (e) {}
          viewStream = null;
        }
      });
    }
  });
})();
