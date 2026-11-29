/* Static profile runtime — handles entrance animation, audio playback,
   volume control, synced lyrics, Lanyard presence, and live viewership. */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') { fn(); }
    else { document.addEventListener('DOMContentLoaded', fn); }
  }

  ready(function () {
    

    // ---- global page fade-in & entrance animation after initial asset loading ----
    var entranceTriggered = false;
    function triggerProfileEntrance() {
      if (entranceTriggered || document.documentElement.hasAttribute('data-profile-loaded')) { return; }
      entranceTriggered = true;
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
          } else {
            document.documentElement.setAttribute('data-profile-loaded', 'done');
          }
        });
      });
    }

    function revealWhenAssetsReady() {
      if (document.fonts && document.fonts.ready && typeof Promise === 'function') {
        Promise.race([
          document.fonts.ready,
          new Promise(function (resolve) { window.setTimeout(resolve, 450); })
        ]).then(triggerProfileEntrance, triggerProfileEntrance);
      } else {
        triggerProfileEntrance();
      }
    }

    if (document.readyState === 'complete') {
      revealWhenAssetsReady();
    } else {
      window.addEventListener('load', revealWhenAssetsReady, { once: true });
      window.setTimeout(triggerProfileEntrance, 2200);
    }

    // ---- 4-track randomized background music & popup controller ----
    var SONGS = [
      {
        title: 'Eastbay',
        artist: 'SMOKEDOPE2016',
        src: 'assets/c67d48c0-4091-4bea-8003-883da46e2fe7.mp3',
        tag: 'Hip Hop'
      },
      {
        title: 'Dreams',
        artist: 'Bensound',
        src: 'assets/dreams.mp3',
        tag: 'Chill / Synth'
      },
      {
        title: 'Creative Minds',
        artist: 'Bensound',
        src: 'assets/creativeminds.mp3',
        tag: 'Acoustic Beat'
      },
      {
        title: 'Energy',
        artist: 'Bensound',
        src: 'assets/energy.mp3',
        tag: 'Electronic'
      }
    ];

    var bgAudio = document.getElementById('bg-music') || document.querySelector('audio');
    var soundPill = document.getElementById('guns-music-pill');
    var musicText = document.getElementById('guns-music-text');
    var controllerPanel = document.getElementById('guns-music-controller-panel');
    var closeBtn = document.getElementById('guns-music-close');
    var discIcon = document.getElementById('guns-disc-icon');
    var songTitleEl = document.getElementById('ctrl-song-title');
    var songArtistEl = document.getElementById('ctrl-song-artist');
    var seekBar = document.getElementById('ctrl-seek-bar');
    var seekFill = document.getElementById('ctrl-seek-fill');
    var timeCur = document.getElementById('ctrl-time-current');
    var timeTotal = document.getElementById('ctrl-time-total');
    var prevBtn = document.getElementById('ctrl-btn-prev');
    var playBtn = document.getElementById('ctrl-btn-play');
    var playIcon = document.getElementById('ctrl-play-icon');
    var nextBtn = document.getElementById('ctrl-btn-next');
    var randomBtn = document.getElementById('ctrl-btn-random');
    var muteBtn = document.getElementById('ctrl-btn-mute');
    var volIcon = document.getElementById('ctrl-vol-icon');
    var volSlider = document.getElementById('ctrl-vol-slider');
    var tracklistEl = document.getElementById('ctrl-tracklist');

    // Randomize initial song selection every time the page enters/loads
    var currentSongIdx = Math.floor(Math.random() * SONGS.length);
    var isRandomMode = true;
    var currentVol = 65;
    var isMuted = false;
    var isDraggingSeek = false;

    function formatTime(sec) {
      if (!isFinite(sec) || sec < 0) { sec = 0; }
      var total = Math.floor(sec);
      var mins = Math.floor(total / 60);
      var secs = total % 60;
      return mins + ':' + (secs < 10 ? '0' + secs : String(secs));
    }

    function renderTracklist() {
      if (!tracklistEl) { return; }
      tracklistEl.innerHTML = '';
      SONGS.forEach(function (song, idx) {
        var item = document.createElement('div');
        item.className = 'guns-track-item';
        item.setAttribute('data-index', String(idx));
        var isActive = (idx === currentSongIdx);
        item.setAttribute('data-active', isActive ? 'true' : 'false');

        var isPlaying = isActive && bgAudio && !bgAudio.paused;
        item.innerHTML = '<div style="display: flex; align-items: center; gap: 8px; min-width: 0;">' +
          '<span style="font-size: 11px; color: ' + (isActive ? '#fff' : 'rgba(226,226,226,0.4)') + '; font-weight: 700; width: 16px;">0' + (idx + 1) + '</span>' +
          '<div style="min-width: 0;">' +
            '<div style="font-size: 13px; font-weight: ' + (isActive ? '600' : '400') + '; color: ' + (isActive ? '#fff' : 'rgba(226,226,226,0.8)') + '; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + song.title + '</div>' +
            '<div style="font-size: 11px; color: rgba(226,226,226,0.45); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + song.artist + '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display: flex; align-items: center; gap: 6px;">' +
          (isPlaying ? '<span style="display: inline-flex; align-items: flex-end; gap: 1.5px; height: 10px; width: 8px;"><span style="width: 2px; height: 10px; background: #fff; animation: gunsMusicWave 0.7s infinite;"></span><span style="width: 2px; height: 6px; background: #fff; animation: gunsMusicWave 0.7s infinite 0.2s;"></span></span>' : '') +
          '<span style="font-size: 10px; padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,0.06); color: rgba(226,226,226,0.5);">' + song.tag + '</span>' +
        '</div>';

        item.addEventListener('click', function () {
          loadAndPlay(idx);
        });

        tracklistEl.appendChild(item);
      });
    }

    function updateTrackUI() {
      var song = SONGS[currentSongIdx];
      if (!song) { return; }
      if (musicText) { musicText.textContent = song.title; }
      if (songTitleEl) { songTitleEl.textContent = song.title; }
      if (songArtistEl) { songArtistEl.textContent = song.artist; }
      renderTracklist();
    }

    function updatePlayStateUI(isPlaying) {
      if (soundPill) {
        soundPill.setAttribute('data-playing', isPlaying ? 'true' : 'false');
      }
      if (discIcon) {
        if (isPlaying) {
          discIcon.classList.add('guns-disc-spinning');
        } else {
          discIcon.classList.remove('guns-disc-spinning');
        }
      }
      if (playBtn) {
        playBtn.setAttribute('title', isPlaying ? 'Pause' : 'Play');
        playBtn.innerHTML = isPlaying
          ? '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>'
          : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
      }
      renderTracklist();
    }

    function loadSong(idx) {
      currentSongIdx = (idx + SONGS.length) % SONGS.length;
      var song = SONGS[currentSongIdx];
      if (bgAudio) {
        bgAudio.src = song.src;
        bgAudio.load();
      }
      updateTrackUI();
    }

    function loadAndPlay(idx) {
      loadSong(idx);
      if (bgAudio) {
        bgAudio.play().then(function () {
          updatePlayStateUI(true);
        }).catch(function () {});
      }
    }

    function getRandomIndexExcept(curr) {
      if (SONGS.length <= 1) { return 0; }
      var next;
      do {
        next = Math.floor(Math.random() * SONGS.length);
      } while (next === curr);
      return next;
    }

    function playRandomSong() {
      var nextIdx = getRandomIndexExcept(currentSongIdx);
      loadAndPlay(nextIdx);
    }

    function nextTrack() {
      if (isRandomMode) {
        playRandomSong();
      } else {
        loadAndPlay((currentSongIdx + 1) % SONGS.length);
      }
    }

    function prevTrack() {
      if (bgAudio && bgAudio.currentTime > 2.5) {
        bgAudio.currentTime = 0;
        bgAudio.play().catch(function () {});
        return;
      }
      if (isRandomMode) {
        playRandomSong();
      } else {
        loadAndPlay((currentSongIdx - 1 + SONGS.length) % SONGS.length);
      }
    }

    function setVolume(pct) {
      pct = Math.max(0, Math.min(100, pct));
      currentVol = pct;
      if (pct === 0) {
        isMuted = true;
      } else {
        isMuted = false;
      }
      if (bgAudio) {
        bgAudio.volume = pct / 100;
        bgAudio.muted = isMuted;
      }
      if (volSlider) {
        volSlider.value = String(pct);
      }
      updateVolumeUI();
    }

    function updateVolumeUI() {
      if (!volIcon) { return; }
      if (isMuted || currentVol === 0) {
        volIcon.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><line x1="23" y1="9" x2="17" y2="15"/><line x1="17" y1="9" x2="23" y2="15"/>';
      } else {
        volIcon.innerHTML = '<polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/>';
      }
    }

    function toggleMute() {
      if (isMuted || currentVol === 0) {
        setVolume(currentVol > 0 ? currentVol : 65);
      } else {
        setVolume(0);
      }
    }

    function openController() {
      if (!controllerPanel) { return; }
      controllerPanel.setAttribute('data-open', 'true');
    }

    function closeController() {
      if (!controllerPanel) { return; }
      controllerPanel.setAttribute('data-open', 'false');
    }

    function toggleController() {
      if (!controllerPanel) { return; }
      var isOpen = controllerPanel.getAttribute('data-open') === 'true';
      if (isOpen) {
        closeController();
      } else {
        openController();
      }
    }

    if (bgAudio) {
      bgAudio.volume = currentVol / 100;
      bgAudio.loop = false; // We randomize on 'ended' event!

      // Initial song configuration (randomized)
      loadSong(currentSongIdx);

      // Track ends -> pick next random track automatically
      bgAudio.addEventListener('ended', function () {
        playRandomSong();
      });

      bgAudio.addEventListener('play', function () {
        updatePlayStateUI(true);
      });

      bgAudio.addEventListener('pause', function () {
        updatePlayStateUI(false);
      });

      bgAudio.addEventListener('timeupdate', function () {
        if (isDraggingSeek) { return; }
        var cur = bgAudio.currentTime || 0;
        var dur = bgAudio.duration || 0;
        if (timeCur) { timeCur.textContent = formatTime(cur); }
        if (timeTotal && dur > 0) { timeTotal.textContent = formatTime(dur); }
        if (seekFill) {
          var pct = dur > 0 ? (cur / dur) * 100 : 0;
          seekFill.style.width = Math.min(100, Math.max(0, pct)) + '%';
        }
      });

      bgAudio.addEventListener('loadedmetadata', function () {
        var dur = bgAudio.duration || 0;
        if (timeTotal && dur > 0) { timeTotal.textContent = formatTime(dur); }
      });

      // 1. Attempt Auto-Play on page entrance
      function attemptAutoPlay() {
        if (!bgAudio.paused) {
          updatePlayStateUI(true);
          return;
        }
        var p = bgAudio.play();
        if (p !== undefined) {
          p.then(function () {
            updatePlayStateUI(true);
          }).catch(function () {
            // Blocked by browser gesture policy until first interaction
            if (soundPill) {
              soundPill.setAttribute('data-playing', 'waiting');
            }
          });
        }
      }

      attemptAutoPlay();

      // 2. Fallback on user's very first interaction anywhere on screen
      var gestureEvents = ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'wheel', 'scroll'];
      function onFirstUserGesture() {
        if (bgAudio.paused) {
          bgAudio.play().then(function () {
            updatePlayStateUI(true);
          }).catch(function () {});
        }
        gestureEvents.forEach(function (ev) {
          window.removeEventListener(ev, onFirstUserGesture, { capture: true });
          document.removeEventListener(ev, onFirstUserGesture, { capture: true });
        });
      }
      gestureEvents.forEach(function (ev) {
        window.addEventListener(ev, onFirstUserGesture, { capture: true, passive: true });
        document.addEventListener(ev, onFirstUserGesture, { capture: true, passive: true });
      });

      // 3. Pill click toggles the controller popup
      if (soundPill) {
        soundPill.addEventListener('click', function (e) {
          e.stopPropagation();
          toggleController();
        });
      }

      if (closeBtn) {
        closeBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          closeController();
        });
      }

      // Close popup when clicking outside
      document.addEventListener('click', function (e) {
        if (!controllerPanel) { return; }
        if (controllerPanel.getAttribute('data-open') === 'true') {
          if (!controllerPanel.contains(e.target) && !soundPill.contains(e.target)) {
            closeController();
          }
        }
      });

      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') {
          closeController();
        }
      });

      // Play / Pause button
      if (playBtn) {
        playBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (bgAudio.paused) {
            bgAudio.play().catch(function () {});
          } else {
            bgAudio.pause();
          }
        });
      }

      // Next / Prev buttons
      if (nextBtn) {
        nextBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          nextTrack();
        });
      }

      if (prevBtn) {
        prevBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          prevTrack();
        });
      }

      // Randomize button
      if (randomBtn) {
        randomBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          playRandomSong();
        });
      }

      // Volume slider & mute
      if (volSlider) {
        volSlider.addEventListener('input', function () {
          setVolume(Number(volSlider.value));
        });
      }

      if (muteBtn) {
        muteBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          toggleMute();
        });
      }

      // Seek bar click
      if (seekBar) {
        seekBar.addEventListener('click', function (e) {
          var rect = seekBar.getBoundingClientRect();
          var clickPos = (e.clientX - rect.left) / rect.width;
          var dur = bgAudio.duration || 0;
          if (dur > 0) {
            bgAudio.currentTime = Math.max(0, Math.min(dur, clickPos * dur));
          }
        });
      }

      setVolume(currentVol);
      renderTracklist();
    }

    // ---- 16:9 profile background video space ----
    document.querySelectorAll('.profile-video-bg-space').forEach(function (space) {
      var video = space.querySelector('.profile-video-bg-media');
      if (!video) { return; }
      var configuredSrc = (space.getAttribute('data-video-src') || '').trim();
      var hasSourceChild = Boolean(video.querySelector('source[src]'));
      if (configuredSrc && !video.getAttribute('src') && !hasSourceChild) {
        video.setAttribute('src', configuredSrc);
      }
      var hasMedia = Boolean((video.getAttribute('src') || '').trim()) || hasSourceChild;
      if (!hasMedia) { return; }

      var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      var markReady = function () {
        video.setAttribute('data-ready', 'true');
        if (reduceMotion) {
          try { video.pause(); } catch (e) {}
        } else {
          try { video.play().catch(function () {}); } catch (e) {}
        }
      };

      if (video.readyState >= 2) {
        markReady();
      } else {
        video.addEventListener('loadeddata', markReady, { once: true });
        video.addEventListener('canplay', markReady, { once: true });
      }
    });

    // ---- "Scroll for more" ----
    document.querySelectorAll('.GUNS__1c-b0f698f7-d1505db6-7276de7d').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var firstSection = document.querySelector('.GUNS__9d-aa0d7193-ab3c9d09-69855837') ||
                           document.querySelector('.GUNS__93-3c334130-83cd226e-15ccda62');
        if (firstSection && firstSection.scrollIntoView) { firstSection.scrollIntoView({ behavior: 'smooth' }); }
        else { window.scrollTo({ top: window.innerHeight, behavior: 'smooth' }); }
      });
    });

    // ---- right-side section scroll indicator ----
    var scrollNav = document.querySelector('.GUNS__91-10a31676-9447bfb7-f8a8c061');
    var scrollDots = scrollNav ? Array.prototype.slice.call(scrollNav.querySelectorAll(':scope > span')) : [];
    var scrollSections = Array.prototype.slice.call(document.querySelectorAll('.GUNS__7b-ad72801c-d3bb8b46-0894ec4e .GUNS__a7-42c2b4ef-18d7dfdb-651f60fe'));
    if (scrollDots.length && scrollSections.length) {
      var activeDotIdx = -1;
      var scrollLockUntil = 0;
      var scrollRaf = 0;

      function setActiveDot(idx) {
        if (idx === activeDotIdx || idx < 0 || idx >= scrollDots.length) { return; }
        activeDotIdx = idx;
        for (var i = 0; i < scrollDots.length; i++) {
          var isActive = i === idx;
          scrollDots[i].setAttribute('data-active', isActive ? 'true' : 'false');
          if (isActive) {
            scrollDots[i].setAttribute('aria-current', 'true');
          } else {
            scrollDots[i].removeAttribute('aria-current');
          }
        }
      }

      function computeActiveSection() {
        if (Date.now() < scrollLockUntil) { return; }
        var scrollTop = window.scrollY || window.pageYOffset || 0;
        var winH = window.innerHeight || document.documentElement.clientHeight || 0;
        var docH = document.documentElement.scrollHeight || 0;

        if (scrollTop < 80) {
          setActiveDot(0);
          return;
        }
        if (docH > winH && (scrollTop + winH) >= (docH - 24)) {
          setActiveDot(Math.min(scrollDots.length, scrollSections.length) - 1);
          return;
        }

        var focalY = winH * 0.45;
        var bestIdx = 0;
        var bestDist = Infinity;
        var count = Math.min(scrollDots.length, scrollSections.length);
        for (var i = 0; i < count; i++) {
          var rect = scrollSections[i].getBoundingClientRect();
          var centerY = rect.top + rect.height / 2;
          var dist = Math.abs(centerY - focalY);
          if (dist < bestDist) {
            bestDist = dist;
            bestIdx = i;
          }
        }
        setActiveDot(bestIdx);
      }

      function scheduleScrollSync() {
        if (scrollRaf) { return; }
        scrollRaf = window.requestAnimationFrame(function () {
          scrollRaf = 0;
          computeActiveSection();
        });
      }

      function scrollToSectionIndex(idx) {
        var target = scrollSections[idx];
        if (!target) { return; }
        scrollLockUntil = Date.now() + 700;
        setActiveDot(idx);
        if (idx === 0) {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        } else if (target.scrollIntoView) {
          var rect = target.getBoundingClientRect();
          var winH = window.innerHeight || document.documentElement.clientHeight || 0;
          var blockMode = rect.height <= winH * 0.85 ? 'center' : 'start';
          target.scrollIntoView({ behavior: 'smooth', block: blockMode });
        }
      }

      scrollDots.forEach(function (dot, idx) {
        if (idx >= scrollSections.length) { return; }
        dot.addEventListener('click', function (e) {
          e.stopPropagation();
          scrollToSectionIndex(idx);
        });
        dot.addEventListener('keydown', function (e) {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            e.stopPropagation();
            scrollToSectionIndex(idx);
          } else if (e.key === 'ArrowDown' || e.key === 'ArrowRight') {
            e.preventDefault();
            var nextIdx = Math.min(scrollDots.length - 1, idx + 1);
            scrollDots[nextIdx].focus();
            scrollToSectionIndex(nextIdx);
          } else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') {
            e.preventDefault();
            var prevIdx = Math.max(0, idx - 1);
            scrollDots[prevIdx].focus();
            scrollToSectionIndex(prevIdx);
          }
        });
      });

      var clearLock = function () { scrollLockUntil = 0; };
      window.addEventListener('wheel', clearLock, { passive: true });
      window.addEventListener('touchstart', clearLock, { passive: true });
      window.addEventListener('scroll', scheduleScrollSync, { passive: true });
      window.addEventListener('resize', scheduleScrollSync, { passive: true });
      computeActiveSection();
    }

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
