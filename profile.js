/* Static profile runtime — handles entrance animation, audio playback,
   volume control, synced admin content hydration, Lanyard presence, and live viewership. */
(function () {
  'use strict';

  function ready(fn) {
    if (document.readyState !== 'loading') { fn(); }
    else { document.addEventListener('DOMContentLoaded', fn); }
  }

  function escapeHtml(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw, allowRelative) {
    var s = String(raw || '').trim();
    if (!s) { return '#'; }
    if (allowRelative && (s.indexOf('assets/') === 0 || (s.indexOf('/') === 0 && s.indexOf('//') !== 0))) {
      return s;
    }
    try {
      var u = new URL(s);
      if (u.protocol === 'https:' || u.protocol === 'http:' || u.protocol === 'mailto:') {
        return u.toString();
      }
    } catch (e) {}
    return '#';
  }

  var SOCIAL_ICONS = {
    github: '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor"><path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/></svg>',
    discord: '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994.021-.041.001-.09-.041-.106a13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.927 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.028zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/></svg>',
    youtube: '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor"><path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/></svg>',
    instagram: '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="24" height="24" fill="currentColor"><path d="M12 2.163c3.204 0 3.584.012 4.85.07 3.252.148 4.771 1.691 4.919 4.919.058 1.265.069 1.645.069 4.849 0 3.205-.012 3.584-.069 4.849-.149 3.225-1.664 4.771-4.919 4.919-1.266.058-1.644.07-4.85.07-3.204 0-3.584-.012-4.849-.07-3.26-.149-4.771-1.699-4.919-4.92-.058-1.265-.07-1.644-.07-4.849 0-3.204.013-3.583.07-4.849.149-3.227 1.664-4.771 4.919-4.919 1.266-.057 1.645-.069 4.849-.069zm0-2.163c-3.259 0-3.667.014-4.947.072-4.358.2-6.78 2.618-6.98 6.98-.059 1.281-.073 1.689-.073 4.948 0 3.259.014 3.668.072 4.948.2 4.358 2.618 6.78 6.98 6.98 1.281.058 1.689.072 4.948.072 3.259 0 3.668-.014 4.948-.072 4.354-.2 6.782-2.618 6.979-6.98.059-1.28.073-1.689.073-4.948 0-3.259-.014-3.667-.072-4.947-.196-4.354-2.617-6.78-6.979-6.98-1.281-.059-1.69-.073-4.949-.073zm0 5.838c-3.403 0-6.162 2.759-6.162 6.162s2.759 6.163 6.162 6.163 6.162-2.759 6.162-6.163c0-3.403-2.759-6.162-6.162-6.162zm0 10.162c-2.209 0-4-1.79-4-4 0-2.209 1.791-4 4-4s4 1.791 4 4c0 2.21-1.791 4-4 4zm6.406-11.845c-.796 0-1.441.645-1.441 1.44s.645 1.44 1.441 1.44c.795 0 1.439-.645 1.439-1.44s-.644-1.44-1.439-1.44z"/></svg>',
    x: '<svg role="img" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" width="22" height="22" fill="currentColor"><path d="M18.901 1.153h3.68l-8.04 9.19L24 22.846h-7.406l-5.8-7.584-6.638 7.584H.474l8.6-9.83L0 1.154h7.594l5.243 6.932ZM17.61 20.644h2.039L6.486 3.24H4.298Z"/></svg>',
    email: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><rect x="2" y="4" width="20" height="16" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>',
    website: '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="2" y1="12" x2="22" y2="12"/><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"/></svg>'
  };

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
        src: 'assets/music/eastbay.mp3',
        tag: 'Hip Hop'
      },
      {
        title: 'Dreams',
        artist: 'Bensound',
        src: 'assets/music/dreams.mp3',
        tag: 'Chill / Synth'
      },
      {
        title: 'Creative Minds',
        artist: 'Bensound',
        src: 'assets/music/creative-minds.mp3',
        tag: 'Acoustic Beat'
      },
      {
        title: 'Energy',
        artist: 'Bensound',
        src: 'assets/music/energy.mp3',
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
    var nextBtn = document.getElementById('ctrl-btn-next');
    var randomBtn = document.getElementById('ctrl-btn-random');
    var muteBtn = document.getElementById('ctrl-btn-mute');
    var volIcon = document.getElementById('ctrl-vol-icon');
    var volSlider = document.getElementById('ctrl-vol-slider');
    var tracklistEl = document.getElementById('ctrl-tracklist');

    var currentSongIdx = Math.floor(Math.random() * SONGS.length);
    var isRandomMode = true;
    var currentVol = 65;
    var isMuted = false;
    var isDraggingSeek = false;
    var autoplayEnabled = true;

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
        var numLabel = idx + 1 < 10 ? '0' + (idx + 1) : String(idx + 1);
        item.innerHTML = '<div style="display: flex; align-items: center; gap: 8px; min-width: 0;">' +
          '<span style="font-size: 11px; color: ' + (isActive ? '#fff' : 'rgba(226,226,226,0.4)') + '; font-weight: 700; width: 16px;">' + escapeHtml(numLabel) + '</span>' +
          '<div style="min-width: 0;">' +
            '<div style="font-size: 13px; font-weight: ' + (isActive ? '600' : '400') + '; color: ' + (isActive ? '#fff' : 'rgba(226,226,226,0.8)') + '; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHtml(song.title) + '</div>' +
            '<div style="font-size: 11px; color: rgba(226,226,226,0.45); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">' + escapeHtml(song.artist) + '</div>' +
          '</div>' +
        '</div>' +
        '<div style="display: flex; align-items: center; gap: 6px;">' +
          (isPlaying ? '<span style="display: inline-flex; align-items: flex-end; gap: 1.5px; height: 10px; width: 8px;"><span style="width: 2px; height: 10px; background: #fff; animation: gunsMusicWave 0.7s infinite;"></span><span style="width: 2px; height: 6px; background: #fff; animation: gunsMusicWave 0.7s infinite 0.2s;"></span></span>' : '') +
          '<span style="font-size: 10px; padding: 2px 6px; border-radius: 4px; background: rgba(255,255,255,0.06); color: rgba(226,226,226,0.5);">' + escapeHtml(song.tag) + '</span>' +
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
      if (!SONGS.length) { return; }
      currentSongIdx = (idx + SONGS.length) % SONGS.length;
      var song = SONGS[currentSongIdx];
      if (bgAudio && song) {
        bgAudio.src = safeUrl(song.src, true);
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
      isMuted = pct === 0;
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
      if (isOpen) { closeController(); }
      else { openController(); }
    }

    if (bgAudio) {
      bgAudio.volume = currentVol / 100;
      bgAudio.loop = false;
      loadSong(currentSongIdx);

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

      function attemptAutoPlay() {
        if (!autoplayEnabled) { return; }
        if (!bgAudio.paused) {
          updatePlayStateUI(true);
          return;
        }
        var p = bgAudio.play();
        if (p !== undefined) {
          p.then(function () {
            updatePlayStateUI(true);
          }).catch(function () {
            if (soundPill) {
              soundPill.setAttribute('data-playing', 'waiting');
            }
          });
        }
      }

      attemptAutoPlay();

      var gestureEvents = ['pointerdown', 'mousedown', 'touchstart', 'click', 'keydown', 'wheel', 'scroll'];
      function onFirstUserGesture() {
        if (autoplayEnabled && bgAudio.paused) {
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
      document.addEventListener('click', function (e) {
        if (!controllerPanel) { return; }
        if (controllerPanel.getAttribute('data-open') === 'true') {
          if (!controllerPanel.contains(e.target) && soundPill && !soundPill.contains(e.target)) {
            closeController();
          }
        }
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') { closeController(); }
      });
      if (playBtn) {
        playBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          if (bgAudio.paused) { bgAudio.play().catch(function () {}); }
          else { bgAudio.pause(); }
        });
      }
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
      if (randomBtn) {
        randomBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          playRandomSong();
        });
      }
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
          if (isActive) { scrollDots[i].setAttribute('aria-current', 'true'); }
          else { scrollDots[i].removeAttribute('aria-current'); }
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

    // ---- scroll reveal ----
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

    // ---- Dynamic Hydration from Admin Store (/api/site) ----
    var LANYARD_URL = 'https://api.lanyard.rest/v1/users/1143526996870180904';

    // Cache initial skill icon SVGs so existing icons stay crisp while new skills work seamlessly
    var existingSkillIcons = {};
    document.querySelectorAll('.GUNS__8c-afdd5c2e-0a88e335-5e9756c2 .GUNS__08-f3542ffc-cbe67775-602210e2').forEach(function (tagEl) {
      var label = (tagEl.textContent || '').trim().toLowerCase();
      var svg = tagEl.querySelector('svg');
      if (label && svg) {
        existingSkillIcons[label] = svg.outerHTML;
      }
    });

    function hydrateProfileFromApi() {
      if (typeof fetch !== 'function') { return; }
      fetch('/api/site', { cache: 'no-store' })
        .then(function (res) { return res.ok ? res.json() : null; })
        .then(function (site) {
          if (!site) { return; }

          if (site.settings) {
            if (site.settings.pageTitle) {
              document.title = site.settings.pageTitle;
            }
            if (typeof site.settings.musicAutoplay === 'boolean') {
              autoplayEnabled = site.settings.musicAutoplay;
              if (!autoplayEnabled && bgAudio && !bgAudio.paused) {
                bgAudio.pause();
              }
            }
            if (typeof site.settings.defaultVolume === 'number') {
              setVolume(site.settings.defaultVolume);
            }
            if (site.settings.videoBackgroundUrl) {
              var videoEl = document.querySelector('.profile-video-bg-media');
              var safeVideo = safeUrl(site.settings.videoBackgroundUrl, true);
              if (videoEl && safeVideo !== '#' && videoEl.getAttribute('src') !== safeVideo) {
                videoEl.setAttribute('src', safeVideo);
              }
            }
            var viewsBadge = document.querySelector('.GUNS__38-301bcaaf-9d61b88f-afdbaa22');
            if (viewsBadge) {
              viewsBadge.style.display = site.settings.showViewCounter === false ? 'none' : '';
            }
          }

          if (site.profile) {
            var twWrapper = document.querySelector('.Typewriter__wrapper');
            if (twWrapper && site.profile.displayName) {
              twWrapper.textContent = site.profile.displayName;
            }
            var heroAvatar = document.querySelector('.GUNS__5f-efece4b5-517a4ed2-4257cacf');
            if (heroAvatar && site.profile.avatarUrl) {
              var safeAv = safeUrl(site.profile.avatarUrl, true);
              if (safeAv !== '#') { heroAvatar.src = safeAv; }
            }
            if (site.profile.discordUserId) {
              LANYARD_URL = 'https://api.lanyard.rest/v1/users/' + encodeURIComponent(site.profile.discordUserId);
            }
          }

          if (site.about) {
            var bioContainer = document.querySelector('.GUNS__70-7cf7bb9a-2028ce23-c344e5f1');
            if (bioContainer) {
              bioContainer.innerHTML =
                '<h3><code>' + escapeHtml(site.about.introHeading) + '</code></h3>' +
                '<ul><li>' + escapeHtml(site.about.introBody) + '</li></ul><br>' +
                '<h3><code>' + escapeHtml(site.about.aboutHeading) + '</code></h3>' +
                '<blockquote>' + escapeHtml(site.about.aboutBody) + '</blockquote><br>' +
                '<h3><code>' + escapeHtml(site.about.workHeading) + '</code></h3>' +
                '<blockquote>' + escapeHtml(site.about.workBody) + '</blockquote><br>' +
                '<h3><code>' + escapeHtml(site.about.focusHeading) + '</code></h3>' +
                '<blockquote>' + escapeHtml(site.about.focusBody) + '</blockquote>';
            }

            var tagsContainer = document.querySelector('.GUNS__8c-afdd5c2e-0a88e335-5e9756c2');
            if (tagsContainer && Array.isArray(site.about.skills)) {
              tagsContainer.innerHTML = '';
              site.about.skills.forEach(function (skill, idx) {
                var span = document.createElement('span');
                span.className = 'GUNS__08-f3542ffc-cbe67775-602210e2';
                span.setAttribute('data-reveal-part', 'about-tag-item');
                span.style.setProperty('--portfolioRevealOrder', String(idx + 4));
                var iconHtml = existingSkillIcons[String(skill).toLowerCase()] ||
                  '<span class="GUNS__3b-b89689a3-b4ad956c-d7edd925" style="background: currentcolor;"></span>';
                span.innerHTML = iconHtml;
                span.appendChild(document.createTextNode(skill));
                tagsContainer.appendChild(span);
              });
            }
          }

          if (Array.isArray(site.socials) && scrollSections[2]) {
            var socialsGrid = scrollSections[2].querySelector('div[style*="display: grid"]');
            if (socialsGrid) {
              socialsGrid.innerHTML = '';
              site.socials.forEach(function (soc) {
                var a = document.createElement('a');
                a.href = safeUrl(soc.url, false);
                a.target = '_blank';
                a.rel = 'noopener noreferrer';
                a.className = 'GUNS__78-fd8143c6-c7385e6f-9b42faf4 GUNS__31-3479f742-128ab5c7-86a5334e';
                a.style.cssText = 'position: relative; cursor: pointer; pointer-events: auto; z-index: 10; padding: 24px; border-radius: var(--containerRadius); background: var(--containerColor); border: var(--containerBorder); display: flex; align-items: center; gap: 16px; text-decoration: none; color: var(--textColor);';
                var iconSvg = SOCIAL_ICONS[soc.platform] || SOCIAL_ICONS.website;
                a.innerHTML =
                  '<div style="font-size: 28px; display: flex; align-items: center; justify-content: center; width: 48px; height: 48px; background: rgba(226,226,226,0.08); border-radius: 12px;">' + iconSvg + '</div>' +
                  '<div><h3 style="font-size: 16px; font-weight: 600; margin-bottom: 2px;">' + escapeHtml(soc.label) + '</h3>' +
                  '<p style="font-size: 12.5px; color: var(--textColorDarker);">' + escapeHtml(soc.handle) + '</p></div>';
                socialsGrid.appendChild(a);
              });
            }
          }

          if (Array.isArray(site.projects) && scrollSections[3]) {
            var projectsGrid = scrollSections[3].querySelector('div[style*="display: grid"]');
            if (projectsGrid) {
              projectsGrid.innerHTML = '';
              site.projects.forEach(function (proj) {
                var card = document.createElement('div');
                card.className = 'GUNS__78-fd8143c6-c7385e6f-9b42faf4 GUNS__31-3479f742-128ab5c7-86a5334e';
                card.style.cssText = 'position: relative; cursor: pointer; pointer-events: auto; z-index: 10; padding: 24px; border-radius: var(--containerRadius); background: var(--containerColor); border: var(--containerBorder); display: flex; flex-direction: column; justify-content: space-between;';
                var tagsHtml = (proj.tags || []).map(function (t) {
                  return '<span style="font-size: 12px; padding: 4px 10px; background: rgba(226,226,226,0.1); border-radius: 6px; color: var(--textColor);">' + escapeHtml(t) + '</span>';
                }).join('');
                card.innerHTML =
                  '<div>' +
                    '<h3 style="font-size: 20px; font-weight: 600; color: var(--textColor); margin-bottom: 8px;">' + escapeHtml(proj.title) + '</h3>' +
                    '<p style="font-size: 14px; color: var(--textColorDarker); margin-bottom: 16px; line-height: 1.5;">' + escapeHtml(proj.description) + '</p>' +
                  '</div>' +
                  '<div>' +
                    '<div style="display: flex; gap: 8px; flex-wrap: wrap; margin-bottom: 16px;">' + tagsHtml + '</div>' +
                    '<a href="' + escapeHtml(safeUrl(proj.url, false)) + '" target="_blank" rel="noopener noreferrer" style="font-size: 13.5px; font-weight: 500; color: var(--textColor); text-decoration: underline;">View Source &rarr;</a>' +
                  '</div>';
                projectsGrid.appendChild(card);
              });
            }
          }

          if (Array.isArray(site.tracks) && site.tracks.length) {
            var currentTitle = SONGS[currentSongIdx] ? SONGS[currentSongIdx].title : '';
            SONGS = site.tracks.map(function (t) {
              return { title: t.title, artist: t.artist, tag: t.tag, src: t.src };
            });
            var matchIdx = SONGS.findIndex(function (s) { return s.title === currentTitle; });
            if (matchIdx >= 0) {
              currentSongIdx = matchIdx;
              updateTrackUI();
            } else {
              currentSongIdx = Math.floor(Math.random() * SONGS.length);
              loadSong(currentSongIdx);
            }
          }
        })
        .catch(function () {});
    }

    hydrateProfileFromApi();

    // ---- live Discord status via Lanyard API ----
    var STATUS_ICONS = {
      online: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%2210%22%20fill%3D%22%2323a55a%22%2F%3E%3C%2Fsvg%3E',
      idle: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Cpath%20fill%3D%22%23f0b232%22%20d%3D%22M12%202a10%2010%200%201%200%2010%2010c0-.46-.03-.91-.09-1.35A7.5%207.5%200%200%201%2013.35%202.09C12.91%202.03%2012.46%202%2012%202z%22%2F%3E%3C%2Fsvg%3E',
      dnd: 'data:image/svg+xml;utf8,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%2024%2024%22%3E%3Ccircle%20cx%3D%2212%22%20cy%3D%2212%22%20r%3D%2210%22%20fill%3D%22%23f23f43%22%2F%3E%3Crect%20x%3D%226%22%20y%3D%2210.2%22%20width%3D%2212%22%20height%3D%223.6%22%20rx%3D%221.8%22%20fill%3D%22%230b0b0b%22%2F%3E%3C%2Fsvg%3E',
      offline: 'assets/image/status-offline.png'
    };

    function resolveActivityImage(act) {
      var large = act && act.assets && act.assets.large_image;
      if (!large) { return null; }
      if (large.indexOf('mp:external/') === 0) {
        return 'https://media.discordapp.net/external/' + large.slice('mp:external/'.length);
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

        if (richAct) {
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
    var viewsCountEl = document.getElementById('profile-views-count');
    var viewsSpan = viewsRow ? viewsRow.querySelector('.GUNS__c4-52afb1ed-980a1997-1f6253bb .GUNS__ba-7f5364ea-c3a36c5d-b0f3d011 > span') : null;
    if (viewsCountEl || viewsSpan) {
      var viewsTextNode = null;
      if (!viewsCountEl && viewsSpan) {
        var viewsSvg = viewsSpan.querySelector('svg');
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
      }

      var lastViews = -1;
      function renderViews(count) {
        if (typeof count !== 'number' || !isFinite(count) || count < 0) { return; }
        var normalized = Math.floor(count);
        if (normalized < lastViews) { return; }
        lastViews = normalized;
        var formatted = normalized.toLocaleString('en-US');
        if (viewsCountEl) {
          viewsCountEl.textContent = formatted;
        } else if (viewsTextNode) {
          viewsTextNode.nodeValue = ' ' + formatted;
        }
      }

      function fetchCurrentViews() {
        if (typeof fetch !== 'function') { return; }
        fetch('/api/views', { cache: 'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (data && typeof data.views === 'number') {
              renderViews(data.views);
            }
          })
          .catch(function () {});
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
      fetchCurrentViews();

      if (typeof fetch === 'function') {
        fetch('/api/views', { method: 'POST', cache: 'no-store' })
          .then(function (res) { return res.ok ? res.json() : null; })
          .then(function (data) {
            if (data && typeof data.views === 'number') {
              renderViews(data.views);
            }
          })
          .catch(function () {});
      }

      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) {
          fetchCurrentViews();
          if (viewStream && viewStream.readyState === 2) {
            connectViewStream();
          }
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
