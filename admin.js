(function () {
  'use strict';

  // Session token is held strictly in JS memory (never localStorage/sessionStorage)
  var sessionToken = null;
  var state = {
    views: 0,
    siteData: null,
    envStatus: null,
    activeNav: 'dashboard',
    contentTab: 'projects',
    projectFilter: 'all',
    languageCategoryFilter: 'all',
    searchQuery: '',
    userRoleFilter: 'all',
    userSearch: ''
  };

  var vaultView = document.getElementById('vault-view');
  var consoleView = document.getElementById('console-view');
  var vaultHeading = document.getElementById('vault-heading');
  var vaultDesc = document.getElementById('vault-desc');
  var vaultError = document.getElementById('vault-error');
  var vaultErrorText = document.getElementById('vault-error-text');
  var vaultSourceNote = document.getElementById('vault-source-note');
  var unlockForm = document.getElementById('unlock-form');
  var unlockPasscodeInput = document.getElementById('unlock-passcode');
  var setupForm = document.getElementById('setup-form');
  var setupPasscodeInput = document.getElementById('setup-passcode');
  var setupConfirmInput = document.getElementById('setup-passcode-confirm');

  var sidebar = document.getElementById('sidebar');
  var mobileMenuBtn = document.getElementById('mobile-menu-btn');
  var breadcrumbEl = document.getElementById('topbar-breadcrumb');
  var topbarActionSlot = document.getElementById('topbar-action-slot');
  var consoleMain = document.getElementById('console-main');
  var lockConsoleBtn = document.getElementById('lock-console-btn');

  var modalRoot = document.getElementById('modal-root');
  var modalTitle = document.getElementById('modal-title');
  var modalBody = document.getElementById('modal-body');
  var modalCloseBtn = document.getElementById('modal-close-btn');

  var toastRoot = document.getElementById('toast-root');
  var toastMsg = document.getElementById('toast-message');
  var toastTimer = null;
  var viewsStream = null;

  function escapeHtml(val) {
    return String(val === null || val === undefined ? '' : val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    var s = String(raw || '').trim();
    if (!s) return '#';
    if (s.indexOf('assets/') === 0 || (s.indexOf('/') === 0 && s.indexOf('//') !== 0)) {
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

  function showToast(message) {
    if (!toastRoot || !toastMsg) return;
    toastMsg.textContent = message;
    toastRoot.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      toastRoot.hidden = true;
    }, 3200);
  }

  function showVaultError(msg) {
    if (!msg) {
      vaultError.hidden = true;
      return;
    }
    vaultErrorText.textContent = msg;
    vaultError.hidden = false;
  }

  function apiFetch(url, options) {
    var opts = Object.assign({}, options || {});
    var headers = Object.assign({ 'Content-Type': 'application/json' }, opts.headers || {});
    if (sessionToken) {
      headers.Authorization = 'Bearer ' + sessionToken;
    }
    opts.headers = headers;
    opts.cache = 'no-store';
    return fetch(url, opts).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401 && sessionToken) {
          lockLocally('Session expired. Unlock again to continue.');
          throw new Error(data.error || 'Session expired');
        }
        if (!res.ok) {
          throw new Error(data.error || ('Request failed (' + res.status + ')'));
        }
        return data;
      });
    });
  }

  function lockLocally(reasonMsg) {
    sessionToken = null;
    state.siteData = null;
    if (viewsStream) {
      try { viewsStream.close(); } catch (e) {}
      viewsStream = null;
    }
    consoleView.hidden = true;
    vaultView.hidden = false;
    closeModal();
    checkAuthStatus(reasonMsg);
  }

  function checkAuthStatus(notice) {
    showVaultError(notice || '');
    fetch('/api/admin/auth/status', { cache: 'no-store' })
      .then(function (res) { return res.json(); })
      .then(function (status) {
        if (status.setupRequired) {
          vaultHeading.textContent = 'Initialize Admin Passcode';
          vaultDesc.textContent = 'No server passcode is configured yet. Claim an initial passcode to protect this console.';
          vaultSourceNote.textContent = 'Stored hashed on server';
          unlockForm.hidden = true;
          setupForm.hidden = false;
          if (status.preloadedPasscode) {
            setupPasscodeInput.value = status.preloadedPasscode;
            setupConfirmInput.value = status.preloadedPasscode;
            vaultSourceNote.textContent = 'Passcode preloaded from .env';
          } else {
            setupPasscodeInput.value = '';
            setupConfirmInput.value = '';
          }
          setupPasscodeInput.focus();
        } else {
          vaultHeading.textContent = 'Admin Console Locked';
          vaultDesc.textContent = status.authSource === 'env'
            ? 'Enter the passcode configured in your server environment (.env).'
            : 'Enter your admin passcode to manage profile content, users, and settings.';
          vaultSourceNote.textContent = status.authSource === 'env' ? 'Passcode source: .env' : 'Passcode source: server store';
          setupForm.hidden = true;
          unlockForm.hidden = false;
          if (status.preloadedPasscode) {
            unlockPasscodeInput.value = status.preloadedPasscode;
            vaultSourceNote.textContent = 'Passcode preloaded from .env';
          } else {
            unlockPasscodeInput.value = '';
          }
          unlockPasscodeInput.focus();
        }
      })
      .catch(function () {
        vaultHeading.textContent = 'Connection Unavailable';
        vaultDesc.textContent = 'Unable to reach the admin authentication endpoint.';
      });
  }

  function connectViewsStream() {
    if (typeof window.EventSource !== 'function') return;
    if (viewsStream) {
      try { viewsStream.close(); } catch (e) {}
    }
    viewsStream = new window.EventSource('/api/views/stream');
    viewsStream.onmessage = function (ev) {
      try {
        var data = JSON.parse(ev.data);
        if (typeof data.views === 'number') {
          state.views = data.views;
          var kpiViews = document.getElementById('kpi-views-value');
          if (kpiViews) {
            kpiViews.textContent = data.views.toLocaleString('en-US');
          }
        }
      } catch (e) {}
    };
  }

  function loadOverviewAndEnter() {
    return apiFetch('/api/admin/overview').then(function (data) {
      state.views = data.views || 0;
      state.siteData = data.siteData;
      state.envStatus = data.envStatus;
      vaultView.hidden = true;
      consoleView.hidden = false;
      connectViewsStream();
      renderActiveSection();
    });
  }

  // ---- Toggle Passcode Visibility ----
  document.querySelectorAll('[data-toggle-vis]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var target = document.getElementById(btn.getAttribute('data-toggle-vis'));
      if (!target) return;
      target.type = target.type === 'password' ? 'text' : 'password';
    });
  });

  unlockForm.addEventListener('submit', function (e) {
    e.preventDefault();
    showVaultError('');
    var passcode = unlockPasscodeInput.value.trim();
    if (!passcode) return;
    var submitBtn = document.getElementById('unlock-submit');
    submitBtn.disabled = true;
    apiFetch('/api/admin/auth/unlock', {
      method: 'POST',
      body: JSON.stringify({ passcode: passcode })
    })
      .then(function (res) {
        sessionToken = res.token;
        unlockPasscodeInput.value = '';
        return loadOverviewAndEnter();
      })
      .catch(function (err) {
        showVaultError(err.message || 'Unlock failed');
      })
      .finally(function () {
        submitBtn.disabled = false;
      });
  });

  setupForm.addEventListener('submit', function (e) {
    e.preventDefault();
    showVaultError('');
    var p1 = setupPasscodeInput.value.trim();
    var p2 = setupConfirmInput.value.trim();
    if (p1.length < 6) {
      showVaultError('Passcode must be at least 6 characters.');
      return;
    }
    if (p1 !== p2) {
      showVaultError('Passcodes do not match.');
      return;
    }
    var submitBtn = document.getElementById('setup-submit');
    submitBtn.disabled = true;
    apiFetch('/api/admin/auth/setup', {
      method: 'POST',
      body: JSON.stringify({ passcode: p1 })
    })
      .then(function (res) {
        sessionToken = res.token;
        setupPasscodeInput.value = '';
        setupConfirmInput.value = '';
        return loadOverviewAndEnter();
      })
      .catch(function (err) {
        showVaultError(err.message || 'Setup failed');
      })
      .finally(function () {
        submitBtn.disabled = false;
      });
  });

  lockConsoleBtn.addEventListener('click', function () {
    apiFetch('/api/admin/auth/lock', { method: 'POST' })
      .catch(function () {})
      .finally(function () {
        lockLocally('');
      });
  });

  // ---- Navigation & Mobile Drawer ----
  document.querySelectorAll('[data-nav]').forEach(function (btn) {
    btn.addEventListener('click', function () {
      state.activeNav = btn.getAttribute('data-nav');
      document.querySelectorAll('[data-nav]').forEach(function (other) {
        other.setAttribute('aria-current', other === btn ? 'page' : 'false');
      });
      if (sidebar) sidebar.setAttribute('data-open', 'false');
      renderActiveSection();
    });
  });

  if (mobileMenuBtn && sidebar) {
    mobileMenuBtn.addEventListener('click', function () {
      var open = sidebar.getAttribute('data-open') === 'true';
      sidebar.setAttribute('data-open', open ? 'false' : 'true');
    });
  }

  // ---- Modal Helpers ----
  function openModal(title, htmlContent) {
    modalTitle.textContent = title;
    modalBody.innerHTML = htmlContent;
    modalRoot.hidden = false;
  }

  function closeModal() {
    modalRoot.hidden = true;
    modalBody.innerHTML = '';
  }

  modalCloseBtn.addEventListener('click', closeModal);
  modalRoot.addEventListener('click', function (e) {
    if (e.target === modalRoot) closeModal();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !modalRoot.hidden) closeModal();
  });

  function formatDate(iso) {
    if (!iso) return '—';
    try {
      return new Date(iso).toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch (e) {
      return iso;
    }
  }

  // ---- Render Sections ----
  function renderActiveSection() {
    if (!state.siteData) return;
    if (state.activeNav === 'dashboard') renderDashboard();
    else if (state.activeNav === 'content') renderContent();
    else if (state.activeNav === 'users') renderUsers();
    else if (state.activeNav === 'settings') renderSettings();
  }

  function renderDashboard() {
    breadcrumbEl.innerHTML = 'Console / <strong>Dashboard</strong>';
    topbarActionSlot.innerHTML = '<button id="dash-refresh-btn" type="button" class="btn">Refresh Data</button>';
    document.getElementById('dash-refresh-btn').addEventListener('click', function () {
      loadOverviewAndEnter().then(function () { showToast('Dashboard refreshed'); });
    });

    var sd = state.siteData;
    var env = state.envStatus || {};
    var publishedProjects = sd.projects.filter(function (p) { return p.status !== 'Draft'; }).length;
    var languagesList = Array.isArray(sd.languages) ? sd.languages : [];
    var visibleLanguages = languagesList.filter(function (l) { return l.visible !== false; }).length;
    var activeSocials = sd.socials.filter(function (s) { return s.visible !== false; }).length;
    var activeUsers = sd.users.filter(function (u) { return u.status === 'Active'; }).length;

    var logRows = (sd.activityLog || []).slice(0, 12).map(function (entry) {
      return '<tr>' +
        '<td class="mono" style="color: var(--text-muted); font-size: 12px; white-space: nowrap;">' + escapeHtml(formatDate(entry.timestamp)) + '</td>' +
        '<td class="mono" style="font-size: 12.5px;">' + escapeHtml(entry.action) + '</td>' +
        '<td style="color: var(--text-muted);">' + escapeHtml(entry.target) + '</td>' +
        '<td>' + escapeHtml(entry.summary) + '</td>' +
      '</tr>';
    }).join('');

    var passcodeNote = env.hasEnvPasscode
      ? 'Managed via server .env (ADMIN_PASSCODE)'
      : 'Stored as scrypt hash on server';

    consoleMain.innerHTML =
      '<div class="kpi-grid">' +
        '<div class="panel">' +
          '<div class="kpi-label">Profile Views</div>' +
          '<div id="kpi-views-value" class="kpi-value">' + Number(state.views || 0).toLocaleString('en-US') + '</div>' +
          '<div class="kpi-sub">Live SSE counter</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="kpi-label">Projects</div>' +
          '<div class="kpi-value">' + sd.projects.length + '</div>' +
          '<div class="kpi-sub">' + publishedProjects + ' published · ' + (sd.projects.length - publishedProjects) + ' draft</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="kpi-label">Languages &amp; Stack</div>' +
          '<div class="kpi-value">' + languagesList.length + '</div>' +
          '<div class="kpi-sub">' + visibleLanguages + ' visible · ' + (languagesList.length - visibleLanguages) + ' hidden</div>' +
        '</div>' +
        '<div class="panel">' +
          '<div class="kpi-label">Socials &amp; Users</div>' +
          '<div class="kpi-value">' + sd.users.length + '</div>' +
          '<div class="kpi-sub">' + activeUsers + ' active · ' + activeSocials + ' socials · ' + sd.tracks.length + ' tracks</div>' +
        '</div>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="section-header">' +
          '<div>' +
            '<h2 class="section-title">Environment & Lock Configuration</h2>' +
            '<p class="section-desc">Secrets stay in GitHub-ignored .env and server storage — never exposed in client code.</p>' +
          '</div>' +
          (!env.hasEnvPasscode ? '<button id="rotate-passcode-btn" type="button" class="btn btn-sm">Change Passcode</button>' : '') +
        '</div>' +
        '<div class="endpoint-list">' +
          '<div class="endpoint-row"><span>Passcode Protection</span><span class="status-text status-ok">' + escapeHtml(passcodeNote) + '</span></div>' +
          '<div class="endpoint-row"><span>Admin Route Path</span><span class="mono meta-inline">' + escapeHtml(env.adminPath || '/admin') + ' (ADMIN_ROUTE_SLUG)</span></div>' +
          '<div class="endpoint-row"><span>Internal Tool API Token</span><span class="meta-inline">' + (env.hasEnvApiToken ? 'Configured in .env (ADMIN_API_TOKEN)' : 'Not set — using interactive session tokens') + '</span></div>' +
          '<div class="endpoint-row"><span>Outbound Webhook</span><span class="meta-inline">' + (env.hasEnvWebhook ? 'Configured in .env (ADMIN_WEBHOOK_URL)' : (sd.integrations.webhookUrl ? 'Custom URL configured' : 'Not configured')) + '</span></div>' +
        '</div>' +
      '</div>' +

      '<div class="panel">' +
        '<div class="section-header">' +
          '<div>' +
            '<h2 class="section-title">Recent Activity</h2>' +
            '<p class="section-desc">Audit trail of recent admin changes and lock events.</p>' +
          '</div>' +
        '</div>' +
        (logRows
          ? '<div class="table-wrap"><table><thead><tr><th>Time</th><th>Action</th><th>Target</th><th>Summary</th></tr></thead><tbody>' + logRows + '</tbody></table></div>'
          : '<div class="empty-state">No activity recorded yet.</div>') +
      '</div>';

    var rotateBtn = document.getElementById('rotate-passcode-btn');
    if (rotateBtn) {
      rotateBtn.addEventListener('click', openRotatePasscodeModal);
    }
  }

  function openRotatePasscodeModal() {
    openModal(
      'Change Admin Passcode',
      '<form id="rotate-form" class="form-grid">' +
        '<div class="field form-span-2">' +
          '<label class="field-label" for="rot-current">Current Passcode</label>' +
          '<input id="rot-current" class="input" type="password" required>' +
        '</div>' +
        '<div class="field form-span-2">' +
          '<label class="field-label" for="rot-new">New Passcode (min 6 chars)</label>' +
          '<input id="rot-new" class="input" type="password" minlength="6" maxlength="128" required>' +
        '</div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="rot-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">Update Passcode</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('rot-cancel').addEventListener('click', closeModal);
    document.getElementById('rotate-form').addEventListener('submit', function (e) {
      e.preventDefault();
      apiFetch('/api/admin/auth/change-passcode', {
        method: 'POST',
        body: JSON.stringify({
          currentPasscode: document.getElementById('rot-current').value,
          newPasscode: document.getElementById('rot-new').value
        })
      })
        .then(function () {
          closeModal();
          showToast('Admin passcode updated');
          return loadOverviewAndEnter();
        })
        .catch(function (err) {
          showToast(err.message);
        });
    });
  }

  // ---- Content Management ----
  function renderContent() {
    var tabNames = {
      projects: 'Projects',
      languages: 'Languages & Stack',
      socials: 'Socials',
      profile: 'Site Copy & Bio',
      tracks: 'Music Tracks'
    };
    breadcrumbEl.innerHTML = 'Console / Content / <strong>' + escapeHtml(tabNames[state.contentTab] || 'Projects') + '</strong>';

    if (state.contentTab === 'projects') {
      topbarActionSlot.innerHTML = '<button id="add-content-btn" type="button" class="btn btn-primary">New Project</button>';
      document.getElementById('add-content-btn').addEventListener('click', function () { openProjectModal(null); });
    } else if (state.contentTab === 'languages') {
      topbarActionSlot.innerHTML = '<button id="add-content-btn" type="button" class="btn btn-primary">New Language</button>';
      document.getElementById('add-content-btn').addEventListener('click', function () { openLanguageModal(null); });
    } else if (state.contentTab === 'socials') {
      topbarActionSlot.innerHTML = '<button id="add-content-btn" type="button" class="btn btn-primary">New Social Link</button>';
      document.getElementById('add-content-btn').addEventListener('click', function () { openSocialModal(null); });
    } else if (state.contentTab === 'tracks') {
      topbarActionSlot.innerHTML = '<button id="add-content-btn" type="button" class="btn btn-primary">New Track</button>';
      document.getElementById('add-content-btn').addEventListener('click', function () { openTrackModal(null); });
    } else {
      topbarActionSlot.innerHTML = '<button id="save-profile-top-btn" type="button" class="btn btn-primary">Save Site Copy</button>';
    }

    var tabsHtml =
      '<div class="segmented" role="tablist" aria-label="Content categories" style="flex-wrap: wrap;">' +
        '<button type="button" class="seg-btn" data-ctab="projects" aria-pressed="' + (state.contentTab === 'projects') + '">Projects</button>' +
        '<button type="button" class="seg-btn" data-ctab="languages" aria-pressed="' + (state.contentTab === 'languages') + '">Languages</button>' +
        '<button type="button" class="seg-btn" data-ctab="socials" aria-pressed="' + (state.contentTab === 'socials') + '">Socials</button>' +
        '<button type="button" class="seg-btn" data-ctab="profile" aria-pressed="' + (state.contentTab === 'profile') + '">Site Copy &amp; Bio</button>' +
        '<button type="button" class="seg-btn" data-ctab="tracks" aria-pressed="' + (state.contentTab === 'tracks') + '">Music Tracks</button>' +
      '</div>';

    consoleMain.innerHTML = tabsHtml + '<div id="content-subview"></div>';
    document.querySelectorAll('[data-ctab]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.contentTab = btn.getAttribute('data-ctab');
        state.searchQuery = '';
        renderContent();
      });
    });

    var sub = document.getElementById('content-subview');
    if (state.contentTab === 'projects') renderProjectsTable(sub);
    else if (state.contentTab === 'languages') renderLanguagesTable(sub);
    else if (state.contentTab === 'socials') renderSocialsTable(sub);
    else if (state.contentTab === 'tracks') renderTracksTable(sub);
    else renderProfileEditor(sub);
  }

  function renderLanguagesTable(container) {
    var languages = Array.isArray(state.siteData.languages) ? state.siteData.languages : [];
    var q = state.searchQuery.toLowerCase();
    var categories = ['Language', 'Framework', 'API', 'Database', 'Messaging', 'Infrastructure', 'Cloud', 'Tool'];

    var filtered = languages.filter(function (l) {
      var matchCat = state.languageCategoryFilter === 'all' || l.category === state.languageCategoryFilter;
      var matchQ = !q ||
        (l.name || '').toLowerCase().includes(q) ||
        (l.category || '').toLowerCase().includes(q) ||
        (l.icon || '').toLowerCase().includes(q);
      return matchCat && matchQ;
    });

    var catOpts = '<option value="all">All Categories</option>' + categories.map(function (c) {
      return '<option value="' + c + '"' + (state.languageCategoryFilter === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');

    var rows = filtered.map(function (l) {
      var visCls = l.visible !== false ? 'status-ok' : 'status-warn';
      return '<tr>' +
        '<td><strong>' + escapeHtml(l.name) + '</strong></td>' +
        '<td class="meta-inline">' + escapeHtml(l.category || 'Language') + '</td>' +
        '<td class="mono meta-inline">' + escapeHtml(l.icon || 'dot') + '</td>' +
        '<td><span class="status-text ' + visCls + '">' + (l.visible !== false ? 'Visible' : 'Hidden') + '</span></td>' +
        '<td class="actions-col"><div class="row-actions">' +
          '<button type="button" class="btn btn-sm" data-edit-lang="' + escapeHtml(l.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-del-lang="' + escapeHtml(l.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="panel">' +
        '<div class="toolbar">' +
          '<div class="search-box">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
            '<input id="lang-search" class="input" type="search" placeholder="Search languages or stack..." value="' + escapeHtml(state.searchQuery) + '">' +
          '</div>' +
          '<select id="lang-cat-filter" class="select" aria-label="Filter by category" style="width: auto; min-width: 165px;">' + catOpts + '</select>' +
        '</div>' +
        (rows
          ? '<div class="table-wrap"><table><thead><tr><th>Name</th><th>Category</th><th>Icon Key</th><th>Visibility</th><th class="actions-col">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty-state"><p>No matching languages or technologies found.</p><button id="empty-new-lang" type="button" class="btn btn-primary">New Language</button></div>') +
      '</div>';

    document.getElementById('lang-search').addEventListener('input', function (e) {
      state.searchQuery = e.target.value;
      renderLanguagesTable(container);
      var el = document.getElementById('lang-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    document.getElementById('lang-cat-filter').addEventListener('change', function (e) {
      state.languageCategoryFilter = e.target.value;
      renderLanguagesTable(container);
    });

    var emptyBtn = document.getElementById('empty-new-lang');
    if (emptyBtn) emptyBtn.addEventListener('click', function () { openLanguageModal(null); });

    container.querySelectorAll('[data-edit-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-lang');
        var item = languages.find(function (l) { return l.id === id; });
        if (item) openLanguageModal(item);
      });
    });

    container.querySelectorAll('[data-del-lang]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-lang');
        var item = languages.find(function (l) { return l.id === id; });
        if (!item) return;
        openConfirmDeleteModal('Delete Language Entry', 'Remove "' + item.name + '" from the programming languages stack?', function () {
          return apiFetch('/api/admin/languages/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
            showToast('Language entry removed');
            return loadOverviewAndEnter();
          });
        });
      });
    });
  }

  function openLanguageModal(existing) {
    var isEdit = Boolean(existing);
    var categories = ['Language', 'Framework', 'API', 'Database', 'Messaging', 'Infrastructure', 'Cloud', 'Tool'];
    var catOpts = categories.map(function (c) {
      return '<option value="' + c + '"' + (existing && existing.category === c ? ' selected' : '') + '>' + c + '</option>';
    }).join('');
    var iconPresets = [
      'rust', 'go', 'python', 'typescript', 'javascript', 'c++', 'java', 'ruby',
      'bash', 'react', 'node.js', 'graphql', 'grpc', 'postgresql', 'kafka',
      'docker', 'redis', 'kubernetes', 'aws', 'dot'
    ];
    var datalistOpts = iconPresets.map(function (ic) {
      return '<option value="' + ic + '"></option>';
    }).join('');

    openModal(
      isEdit ? 'Edit Programming Language' : 'New Programming Language',
      '<form id="lang-form" class="form-grid">' +
        '<div class="field">' +
          '<label class="field-label" for="lf-name">Name</label>' +
          '<input id="lf-name" class="input" required maxlength="40" placeholder="TypeScript" value="' + escapeHtml(existing ? existing.name : '') + '">' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="lf-category">Category</label>' +
          '<select id="lf-category" class="select">' + catOpts + '</select>' +
        '</div>' +
        '<div class="field form-span-2">' +
          '<label class="field-label" for="lf-icon">Icon Key (preset or custom)</label>' +
          '<input id="lf-icon" class="input mono" list="lang-icon-presets" maxlength="40" placeholder="typescript, rust, go, python, dot..." value="' + escapeHtml(existing ? existing.icon : '') + '">' +
          '<datalist id="lang-icon-presets">' + datalistOpts + '</datalist>' +
        '</div>' +
        '<div class="field form-span-2">' +
          '<label class="checkbox-row"><input id="lf-visible" type="checkbox"' + (!existing || existing.visible !== false ? ' checked' : '') + '> Show on public profile</label>' +
        '</div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="lf-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Add Language') + '</button>' +
        '</div>' +
      '</form>'
    );

    var nameInput = document.getElementById('lf-name');
    var iconInput = document.getElementById('lf-icon');
    if (!isEdit && nameInput && iconInput) {
      nameInput.addEventListener('input', function () {
        if (!iconInput.dataset.touched) {
          iconInput.value = nameInput.value.trim().toLowerCase();
        }
      });
      iconInput.addEventListener('input', function () {
        iconInput.dataset.touched = iconInput.value.trim() ? '1' : '';
      });
    }

    document.getElementById('lf-cancel').addEventListener('click', closeModal);
    document.getElementById('lang-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var nameVal = document.getElementById('lf-name').value.trim();
      var payload = {
        name: nameVal,
        category: document.getElementById('lf-category').value,
        icon: document.getElementById('lf-icon').value.trim().toLowerCase() || nameVal.toLowerCase(),
        visible: document.getElementById('lf-visible').checked
      };
      var req = isEdit
        ? apiFetch('/api/admin/languages/' + encodeURIComponent(existing.id), { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/api/admin/languages', { method: 'POST', body: JSON.stringify(payload) });
      req.then(function () {
        closeModal();
        showToast(isEdit ? 'Language updated' : 'Language added');
        return loadOverviewAndEnter();
      }).catch(function (err) {
        showToast(err.message);
      });
    });
  }

  function renderProjectsTable(container) {
    var q = state.searchQuery.toLowerCase();
    var filtered = state.siteData.projects.filter(function (p) {
      var matchStatus = state.projectFilter === 'all' || p.status === state.projectFilter;
      var matchQ = !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || (p.tags || []).join(' ').toLowerCase().includes(q);
      return matchStatus && matchQ;
    });

    var rows = filtered.map(function (p) {
      var statusCls = p.status === 'Draft' ? 'status-warn' : 'status-ok';
      return '<tr>' +
        '<td><strong>' + escapeHtml(p.title) + '</strong><div class="meta-inline" style="max-width: 420px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;">' + escapeHtml(p.description) + '</div></td>' +
        '<td class="meta-inline">' + escapeHtml((p.tags || []).join(' · ') || '—') + '</td>' +
        '<td><span class="status-text ' + statusCls + '">' + escapeHtml(p.status || 'Published') + '</span></td>' +
        '<td class="actions-col"><div class="row-actions">' +
          '<button type="button" class="btn btn-sm" data-edit-proj="' + escapeHtml(p.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-del-proj="' + escapeHtml(p.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="panel">' +
        '<div class="toolbar">' +
          '<div class="search-box">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
            '<input id="proj-search" class="input" type="search" placeholder="Search projects..." value="' + escapeHtml(state.searchQuery) + '">' +
          '</div>' +
          '<div class="segmented">' +
            '<button type="button" class="seg-btn" data-pfilter="all" aria-pressed="' + (state.projectFilter === 'all') + '">All</button>' +
            '<button type="button" class="seg-btn" data-pfilter="Published" aria-pressed="' + (state.projectFilter === 'Published') + '">Published</button>' +
            '<button type="button" class="seg-btn" data-pfilter="Draft" aria-pressed="' + (state.projectFilter === 'Draft') + '">Draft</button>' +
          '</div>' +
        '</div>' +
        (rows
          ? '<div class="table-wrap"><table><thead><tr><th>Project</th><th>Tags</th><th>Status</th><th class="actions-col">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty-state"><p>No matching projects found.</p><button id="empty-new-proj" type="button" class="btn btn-primary">New Project</button></div>') +
      '</div>';

    document.getElementById('proj-search').addEventListener('input', function (e) {
      state.searchQuery = e.target.value;
      renderProjectsTable(container);
      var el = document.getElementById('proj-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    container.querySelectorAll('[data-pfilter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.projectFilter = btn.getAttribute('data-pfilter');
        renderProjectsTable(container);
      });
    });

    var emptyBtn = document.getElementById('empty-new-proj');
    if (emptyBtn) emptyBtn.addEventListener('click', function () { openProjectModal(null); });

    container.querySelectorAll('[data-edit-proj]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-proj');
        var item = state.siteData.projects.find(function (p) { return p.id === id; });
        if (item) openProjectModal(item);
      });
    });

    container.querySelectorAll('[data-del-proj]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-proj');
        var item = state.siteData.projects.find(function (p) { return p.id === id; });
        if (!item) return;
        openConfirmDeleteModal('Delete Project', 'Remove "' + item.title + '" from your profile?', function () {
          return apiFetch('/api/admin/projects/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
            showToast('Project deleted');
            return loadOverviewAndEnter();
          });
        });
      });
    });
  }

  function openProjectModal(existing) {
    var isEdit = Boolean(existing);
    openModal(
      isEdit ? 'Edit Project' : 'New Project',
      '<form id="proj-form" class="form-grid">' +
        '<div class="field">' +
          '<label class="field-label" for="pf-title">Title</label>' +
          '<input id="pf-title" class="input" required maxlength="80" value="' + escapeHtml(existing ? existing.title : '') + '">' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="pf-status">Status</label>' +
          '<select id="pf-status" class="select">' +
            '<option value="Published"' + (!existing || existing.status === 'Published' ? ' selected' : '') + '>Published</option>' +
            '<option value="Draft"' + (existing && existing.status === 'Draft' ? ' selected' : '') + '>Draft</option>' +
          '</select>' +
        '</div>' +
        '<div class="field form-span-2">' +
          '<label class="field-label" for="pf-desc">Description</label>' +
          '<textarea id="pf-desc" class="textarea" required maxlength="400">' + escapeHtml(existing ? existing.description : '') + '</textarea>' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="pf-tags">Tags (comma separated)</label>' +
          '<input id="pf-tags" class="input" placeholder="Rust, Raft" value="' + escapeHtml(existing ? (existing.tags || []).join(', ') : '') + '">' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="pf-url">Repository / Project URL</label>' +
          '<input id="pf-url" class="input" type="url" required placeholder="https://github.com/..." value="' + escapeHtml(existing ? existing.url : 'https://github.com') + '">' +
        '</div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="pf-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Create Project') + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('pf-cancel').addEventListener('click', closeModal);
    document.getElementById('proj-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        title: document.getElementById('pf-title').value.trim(),
        status: document.getElementById('pf-status').value,
        description: document.getElementById('pf-desc').value.trim(),
        tags: document.getElementById('pf-tags').value,
        url: document.getElementById('pf-url').value.trim()
      };
      var req = isEdit
        ? apiFetch('/api/admin/projects/' + encodeURIComponent(existing.id), { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/api/admin/projects', { method: 'POST', body: JSON.stringify(payload) });
      req.then(function () {
        closeModal();
        showToast(isEdit ? 'Project updated' : 'Project created');
        return loadOverviewAndEnter();
      }).catch(function (err) {
        showToast(err.message);
      });
    });
  }

  function renderSocialsTable(container) {
    var rows = state.siteData.socials.map(function (s) {
      var visCls = s.visible !== false ? 'status-ok' : 'status-warn';
      return '<tr>' +
        '<td><strong>' + escapeHtml(s.label) + '</strong></td>' +
        '<td class="meta-inline">' + escapeHtml(s.platform) + '</td>' +
        '<td>' + escapeHtml(s.handle) + '</td>' +
        '<td class="meta-inline"><a href="' + escapeHtml(safeUrl(s.url)) + '" target="_blank" rel="noopener noreferrer" style="color: inherit;">' + escapeHtml(s.url) + '</a></td>' +
        '<td><span class="status-text ' + visCls + '">' + (s.visible !== false ? 'Visible' : 'Hidden') + '</span></td>' +
        '<td class="actions-col"><div class="row-actions">' +
          '<button type="button" class="btn btn-sm" data-edit-soc="' + escapeHtml(s.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-del-soc="' + escapeHtml(s.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="panel">' +
        (rows
          ? '<div class="table-wrap"><table><thead><tr><th>Label</th><th>Platform</th><th>Handle</th><th>URL</th><th>Visibility</th><th class="actions-col">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty-state"><p>No social links added yet.</p><button id="empty-new-soc" type="button" class="btn btn-primary">New Social Link</button></div>') +
      '</div>';

    var emptyBtn = document.getElementById('empty-new-soc');
    if (emptyBtn) emptyBtn.addEventListener('click', function () { openSocialModal(null); });

    container.querySelectorAll('[data-edit-soc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-soc');
        var item = state.siteData.socials.find(function (s) { return s.id === id; });
        if (item) openSocialModal(item);
      });
    });

    container.querySelectorAll('[data-del-soc]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-soc');
        var item = state.siteData.socials.find(function (s) { return s.id === id; });
        if (!item) return;
        openConfirmDeleteModal('Delete Social Link', 'Remove "' + item.label + '" (' + item.handle + ')?', function () {
          return apiFetch('/api/admin/socials/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
            showToast('Social link deleted');
            return loadOverviewAndEnter();
          });
        });
      });
    });
  }

  function openSocialModal(existing) {
    var isEdit = Boolean(existing);
    var platforms = ['github', 'discord', 'youtube', 'instagram', 'x', 'website', 'email'];
    var platformOpts = platforms.map(function (p) {
      return '<option value="' + p + '"' + (existing && existing.platform === p ? ' selected' : '') + '>' + p + '</option>';
    }).join('');

    openModal(
      isEdit ? 'Edit Social Link' : 'New Social Link',
      '<form id="soc-form" class="form-grid">' +
        '<div class="field">' +
          '<label class="field-label" for="sf-platform">Platform Icon</label>' +
          '<select id="sf-platform" class="select">' + platformOpts + '</select>' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="sf-label">Display Label</label>' +
          '<input id="sf-label" class="input" required maxlength="40" placeholder="GitHub" value="' + escapeHtml(existing ? existing.label : '') + '">' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="sf-handle">Handle</label>' +
          '<input id="sf-handle" class="input" required maxlength="80" placeholder="@7edhee" value="' + escapeHtml(existing ? existing.handle : '') + '">' +
        '</div>' +
        '<div class="field">' +
          '<label class="field-label" for="sf-url">Destination URL</label>' +
          '<input id="sf-url" class="input" required placeholder="https://github.com/7edhee" value="' + escapeHtml(existing ? existing.url : 'https://') + '">' +
        '</div>' +
        '<div class="field form-span-2">' +
          '<label class="checkbox-row"><input id="sf-visible" type="checkbox"' + (!existing || existing.visible !== false ? ' checked' : '') + '> Show on public profile</label>' +
        '</div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="sf-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Add Social Link') + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('sf-cancel').addEventListener('click', closeModal);
    document.getElementById('soc-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        platform: document.getElementById('sf-platform').value,
        label: document.getElementById('sf-label').value.trim(),
        handle: document.getElementById('sf-handle').value.trim(),
        url: document.getElementById('sf-url').value.trim(),
        visible: document.getElementById('sf-visible').checked
      };
      var req = isEdit
        ? apiFetch('/api/admin/socials/' + encodeURIComponent(existing.id), { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/api/admin/socials', { method: 'POST', body: JSON.stringify(payload) });
      req.then(function () {
        closeModal();
        showToast(isEdit ? 'Social link updated' : 'Social link added');
        return loadOverviewAndEnter();
      }).catch(function (err) {
        showToast(err.message);
      });
    });
  }

  function renderProfileEditor(container) {
    var p = state.siteData.profile || {};
    var a = state.siteData.about || {};
    var c = state.siteData.copy || {};

    var draftBlocks = Array.isArray(a.blocks) && a.blocks.length
      ? a.blocks.map(function (b, idx) {
          return {
            id: b.id || ('bio_' + (idx + 1)),
            heading: b.heading || '',
            body: b.body || ''
          };
        })
      : [
          { id: 'bio_1', heading: a.introHeading || 'who am I', body: a.introBody || '' },
          { id: 'bio_2', heading: a.aboutHeading || 'about me', body: a.aboutBody || '' },
          { id: 'bio_3', heading: a.workHeading || 'what I do', body: a.workBody || '' },
          { id: 'bio_4', heading: a.focusHeading || 'focus', body: a.focusBody || '' }
        ];

    container.innerHTML =
      '<form id="profile-form" style="display: flex; flex-direction: column; gap: 20px;">' +
        '<div class="panel">' +
          '<div class="section-header">' +
            '<div>' +
              '<h2 class="section-title">Hero Identity &amp; Discord Card</h2>' +
              '<p class="section-desc">Edit your hero display name, badge links, avatar, and Discord fallback copy.</p>' +
            '</div>' +
          '</div>' +
          '<div class="form-grid">' +
            '<div class="field"><label class="field-label" for="pr-name">Display Name</label><input id="pr-name" class="input" required maxlength="60" value="' + escapeHtml(p.displayName) + '"></div>' +
            '<div class="field"><label class="field-label" for="pr-loc">Location</label><input id="pr-loc" class="input" maxlength="80" value="' + escapeHtml(p.location) + '"></div>' +
            '<div class="field form-span-2"><label class="field-label" for="pr-quote">Discord Status Fallback Quote</label><input id="pr-quote" class="input" maxlength="200" value="' + escapeHtml(p.quote) + '"></div>' +
            '<div class="field"><label class="field-label" for="pr-discord">Discord User ID (Lanyard)</label><input id="pr-discord" class="input mono" maxlength="40" value="' + escapeHtml(p.discordUserId) + '"></div>' +
            '<div class="field"><label class="field-label" for="pr-avatar">Avatar Image Path / URL</label><input id="pr-avatar" class="input" maxlength="500" value="' + escapeHtml(p.avatarUrl) + '"></div>' +
            '<div class="field"><label class="field-label" for="pr-badge-img">Featured Badge Image Path / URL</label><input id="pr-badge-img" class="input" maxlength="500" value="' + escapeHtml(p.featuredBadgeUrl) + '"></div>' +
            '<div class="field"><label class="field-label" for="pr-badge-link">Featured Badge Link URL</label><input id="pr-badge-link" class="input" maxlength="500" value="' + escapeHtml(p.featuredBadgeLink) + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-discord-offline">Discord Offline Label</label><input id="cp-discord-offline" class="input" maxlength="60" value="' + escapeHtml(c.discordOfflineText || 'currently offline') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-discord-guild">Discord Guild Tag Fallback</label><input id="cp-discord-guild" class="input" maxlength="16" value="' + escapeHtml(c.discordGuildTag || '7e') + '"></div>' +
          '</div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="section-header">' +
            '<div>' +
              '<h2 class="section-title">About Bio Blocks</h2>' +
              '<p class="section-desc">Add, edit, or remove any heading and text block displayed in the About card.</p>' +
            '</div>' +
            '<button id="add-bio-block-btn" type="button" class="btn btn-sm">Add Bio Block</button>' +
          '</div>' +
          '<div id="bio-blocks-list" style="display: flex; flex-direction: column; gap: 14px;"></div>' +
        '</div>' +

        '<div class="panel">' +
          '<div class="section-header">' +
            '<div>' +
              '<h2 class="section-title">Website Section Text &amp; Labels</h2>' +
              '<p class="section-desc">Customize section headings, subtitles, counter labels, project link text, and audio panel labels.</p>' +
            '</div>' +
          '</div>' +
          '<div class="form-grid">' +
            '<div class="field"><label class="field-label" for="cp-views-label">Views Counter Suffix</label><input id="cp-views-label" class="input" maxlength="40" value="' + escapeHtml(c.viewsLabel || 'views') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-views-tooltip">Views Badge Tooltip</label><input id="cp-views-tooltip" class="input" maxlength="60" value="' + escapeHtml(c.viewsTooltip || 'Profile Views') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-scroll-prompt">Scroll Indicator Text</label><input id="cp-scroll-prompt" class="input" maxlength="60" value="' + escapeHtml(c.scrollPrompt || 'Scroll for more') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-proj-cta">Project Card Link Label</label><input id="cp-proj-cta" class="input" maxlength="40" value="' + escapeHtml(c.projectLinkLabel || 'View Source') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-soc-heading">Socials Section Heading</label><input id="cp-soc-heading" class="input" maxlength="60" value="' + escapeHtml(c.socialsHeading || 'socials') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-soc-subtitle">Socials Section Subtitle</label><input id="cp-soc-subtitle" class="input" maxlength="200" value="' + escapeHtml(c.socialsSubtitle || '') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-proj-heading">Projects Section Heading</label><input id="cp-proj-heading" class="input" maxlength="60" value="' + escapeHtml(c.projectsHeading || 'projects') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-proj-subtitle">Projects Section Subtitle</label><input id="cp-proj-subtitle" class="input" maxlength="200" value="' + escapeHtml(c.projectsSubtitle || '') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-audio-title">Music Panel Title</label><input id="cp-audio-title" class="input" maxlength="50" value="' + escapeHtml(c.audioPanelTitle || 'Audio Controller') + '"></div>' +
            '<div class="field"><label class="field-label" for="cp-audio-badge">Music Random Badge Text</label><input id="cp-audio-badge" class="input" maxlength="30" value="' + escapeHtml(c.audioRandomBadge || 'Random On') + '"></div>' +
          '</div>' +
          '<div style="margin-top: 20px; display: flex; justify-content: flex-end;">' +
            '<button type="submit" class="btn btn-primary">Save All Website Text &amp; Bio</button>' +
          '</div>' +
        '</div>' +
      '</form>';

    var bioListEl = document.getElementById('bio-blocks-list');

    function renderBioBlocks() {
      if (!bioListEl) return;
      if (!draftBlocks.length) {
        bioListEl.innerHTML = '<div class="empty-state" style="padding: 20px;"><p>No bio blocks yet. Add a block to display content in About.</p></div>';
        return;
      }
      bioListEl.innerHTML = draftBlocks.map(function (b, idx) {
        return '<div class="bio-block-card" data-bio-idx="' + idx + '" style="border: 1px solid var(--border); border-radius: 8px; padding: 14px; background: var(--bg);">' +
          '<div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 10px;">' +
            '<span class="meta-inline mono">Block ' + (idx + 1) + '</span>' +
            '<button type="button" class="btn btn-sm btn-danger" data-rem-bio="' + idx + '">Remove</button>' +
          '</div>' +
          '<div class="form-grid">' +
            '<div class="field">' +
              '<label class="field-label" for="bio-h-' + idx + '">Heading</label>' +
              '<input id="bio-h-' + idx + '" class="input" data-bio-h="' + idx + '" maxlength="60" placeholder="who am I" value="' + escapeHtml(b.heading) + '">' +
            '</div>' +
            '<div class="field">' +
              '<label class="field-label" for="bio-b-' + idx + '">Body Text</label>' +
              '<input id="bio-b-' + idx + '" class="input" data-bio-b="' + idx + '" maxlength="400" placeholder="Description text..." value="' + escapeHtml(b.body) + '">' +
            '</div>' +
          '</div>' +
        '</div>';
      }).join('');

      bioListEl.querySelectorAll('[data-bio-h]').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var i = Number(inp.getAttribute('data-bio-h'));
          if (draftBlocks[i]) draftBlocks[i].heading = inp.value;
        });
      });

      bioListEl.querySelectorAll('[data-bio-b]').forEach(function (inp) {
        inp.addEventListener('input', function () {
          var i = Number(inp.getAttribute('data-bio-b'));
          if (draftBlocks[i]) draftBlocks[i].body = inp.value;
        });
      });

      bioListEl.querySelectorAll('[data-rem-bio]').forEach(function (btn) {
        btn.addEventListener('click', function () {
          var i = Number(btn.getAttribute('data-rem-bio'));
          draftBlocks.splice(i, 1);
          renderBioBlocks();
        });
      });
    }

    renderBioBlocks();

    document.getElementById('add-bio-block-btn').addEventListener('click', function () {
      if (draftBlocks.length >= 12) {
        showToast('Maximum of 12 bio blocks reached.');
        return;
      }
      draftBlocks.push({
        id: 'bio_' + Date.now().toString(36),
        heading: '',
        body: ''
      });
      renderBioBlocks();
      var newHeading = document.getElementById('bio-h-' + (draftBlocks.length - 1));
      if (newHeading) newHeading.focus();
    });

    var submitProfile = function () {
      var cleanBlocks = draftBlocks
        .map(function (b, idx) {
          return {
            id: b.id || ('bio_' + (idx + 1)),
            heading: String(b.heading || '').trim(),
            body: String(b.body || '').trim()
          };
        })
        .filter(function (b) { return b.heading || b.body; });

      var payload = {
        profile: {
          displayName: document.getElementById('pr-name').value.trim(),
          location: document.getElementById('pr-loc').value.trim(),
          quote: document.getElementById('pr-quote').value.trim(),
          discordUserId: document.getElementById('pr-discord').value.trim(),
          avatarUrl: document.getElementById('pr-avatar').value.trim(),
          featuredBadgeUrl: document.getElementById('pr-badge-img').value.trim(),
          featuredBadgeLink: document.getElementById('pr-badge-link').value.trim()
        },
        about: {
          blocks: cleanBlocks
        },
        copy: {
          viewsLabel: document.getElementById('cp-views-label').value.trim(),
          viewsTooltip: document.getElementById('cp-views-tooltip').value.trim(),
          scrollPrompt: document.getElementById('cp-scroll-prompt').value.trim(),
          socialsHeading: document.getElementById('cp-soc-heading').value.trim(),
          socialsSubtitle: document.getElementById('cp-soc-subtitle').value.trim(),
          projectsHeading: document.getElementById('cp-proj-heading').value.trim(),
          projectsSubtitle: document.getElementById('cp-proj-subtitle').value.trim(),
          projectLinkLabel: document.getElementById('cp-proj-cta').value.trim(),
          audioPanelTitle: document.getElementById('cp-audio-title').value.trim(),
          audioRandomBadge: document.getElementById('cp-audio-badge').value.trim(),
          discordOfflineText: document.getElementById('cp-discord-offline').value.trim(),
          discordGuildTag: document.getElementById('cp-discord-guild').value.trim()
        }
      };

      apiFetch('/api/admin/profile', { method: 'PUT', body: JSON.stringify(payload) })
        .then(function () {
          showToast('Website text, bio & profile saved');
          return loadOverviewAndEnter();
        })
        .catch(function (err) {
          showToast(err.message);
        });
    };

    document.getElementById('profile-form').addEventListener('submit', function (e) {
      e.preventDefault();
      submitProfile();
    });

    var topBtn = document.getElementById('save-profile-top-btn');
    if (topBtn) {
      topBtn.addEventListener('click', submitProfile);
    }
  }

  function renderTracksTable(container) {
    var rows = state.siteData.tracks.map(function (t) {
      var statusCls = t.enabled !== false ? 'status-ok' : 'status-warn';
      return '<tr>' +
        '<td><strong>' + escapeHtml(t.title) + '</strong></td>' +
        '<td>' + escapeHtml(t.artist) + '</td>' +
        '<td class="meta-inline">' + escapeHtml(t.tag) + '</td>' +
        '<td class="mono meta-inline">' + escapeHtml(t.src) + '</td>' +
        '<td><span class="status-text ' + statusCls + '">' + (t.enabled !== false ? 'Active' : 'Disabled') + '</span></td>' +
        '<td class="actions-col"><div class="row-actions">' +
          '<button type="button" class="btn btn-sm" data-edit-trk="' + escapeHtml(t.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-del-trk="' + escapeHtml(t.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    container.innerHTML =
      '<div class="panel">' +
        (rows
          ? '<div class="table-wrap"><table><thead><tr><th>Title</th><th>Artist</th><th>Genre</th><th>Source Path</th><th>Status</th><th class="actions-col">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty-state"><p>No audio tracks configured.</p><button id="empty-new-trk" type="button" class="btn btn-primary">New Track</button></div>') +
      '</div>';

    var emptyBtn = document.getElementById('empty-new-trk');
    if (emptyBtn) emptyBtn.addEventListener('click', function () { openTrackModal(null); });

    container.querySelectorAll('[data-edit-trk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-trk');
        var item = state.siteData.tracks.find(function (t) { return t.id === id; });
        if (item) openTrackModal(item);
      });
    });

    container.querySelectorAll('[data-del-trk]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-trk');
        var item = state.siteData.tracks.find(function (t) { return t.id === id; });
        if (!item) return;
        openConfirmDeleteModal('Delete Music Track', 'Remove "' + item.title + '" from playlist?', function () {
          return apiFetch('/api/admin/tracks/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
            showToast('Track deleted');
            return loadOverviewAndEnter();
          });
        });
      });
    });
  }

  function openTrackModal(existing) {
    var isEdit = Boolean(existing);
    openModal(
      isEdit ? 'Edit Track' : 'New Track',
      '<form id="trk-form" class="form-grid">' +
        '<div class="field"><label class="field-label" for="tf-title">Track Title</label><input id="tf-title" class="input" required value="' + escapeHtml(existing ? existing.title : '') + '"></div>' +
        '<div class="field"><label class="field-label" for="tf-artist">Artist</label><input id="tf-artist" class="input" required value="' + escapeHtml(existing ? existing.artist : '') + '"></div>' +
        '<div class="field"><label class="field-label" for="tf-tag">Genre Tag</label><input id="tf-tag" class="input" value="' + escapeHtml(existing ? existing.tag : '') + '"></div>' +
        '<div class="field"><label class="field-label" for="tf-src">Audio File Path or URL</label><input id="tf-src" class="input mono" required placeholder="assets/music/track.mp3" value="' + escapeHtml(existing ? existing.src : 'assets/music/') + '"></div>' +
        '<div class="field form-span-2"><label class="checkbox-row"><input id="tf-enabled" type="checkbox"' + (!existing || existing.enabled !== false ? ' checked' : '') + '> Include in randomized playlist</label></div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="tf-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Add Track') + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('tf-cancel').addEventListener('click', closeModal);
    document.getElementById('trk-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        title: document.getElementById('tf-title').value.trim(),
        artist: document.getElementById('tf-artist').value.trim(),
        tag: document.getElementById('tf-tag').value.trim(),
        src: document.getElementById('tf-src').value.trim(),
        enabled: document.getElementById('tf-enabled').checked
      };
      var req = isEdit
        ? apiFetch('/api/admin/tracks/' + encodeURIComponent(existing.id), { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/api/admin/tracks', { method: 'POST', body: JSON.stringify(payload) });
      req.then(function () {
        closeModal();
        showToast(isEdit ? 'Track updated' : 'Track added');
        return loadOverviewAndEnter();
      }).catch(function (err) {
        showToast(err.message);
      });
    });
  }

  // ---- Users Management ----
  function renderUsers() {
    breadcrumbEl.innerHTML = 'Console / <strong>Users</strong>';
    topbarActionSlot.innerHTML = '<button id="add-user-btn" type="button" class="btn btn-primary">New User</button>';
    document.getElementById('add-user-btn').addEventListener('click', function () { openUserModal(null); });

    var q = state.userSearch.toLowerCase();
    var filtered = state.siteData.users.filter(function (u) {
      var matchRole = state.userRoleFilter === 'all' || u.role === state.userRoleFilter;
      var matchQ = !q || u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || (u.handle || '').toLowerCase().includes(q);
      return matchRole && matchQ;
    });

    var rows = filtered.map(function (u) {
      var stCls = u.status === 'Active' ? 'status-ok' : 'status-bad';
      return '<tr>' +
        '<td><strong>' + escapeHtml(u.name) + '</strong> <span class="meta-inline">· ' + escapeHtml(u.handle || '') + '</span></td>' +
        '<td class="meta-inline">' + escapeHtml(u.email) + '</td>' +
        '<td>' + escapeHtml(u.role) + '</td>' +
        '<td><span class="status-text ' + stCls + '">' + escapeHtml(u.status) + '</span></td>' +
        '<td class="mono meta-inline">' + escapeHtml(formatDate(u.createdAt)) + '</td>' +
        '<td class="actions-col"><div class="row-actions">' +
          '<button type="button" class="btn btn-sm" data-edit-usr="' + escapeHtml(u.id) + '">Edit</button>' +
          '<button type="button" class="btn btn-sm btn-danger" data-del-usr="' + escapeHtml(u.id) + '">Delete</button>' +
        '</div></td>' +
      '</tr>';
    }).join('');

    consoleMain.innerHTML =
      '<div class="panel">' +
        '<div class="toolbar">' +
          '<div class="search-box">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>' +
            '<input id="usr-search" class="input" type="search" placeholder="Search users by name or email..." value="' + escapeHtml(state.userSearch) + '">' +
          '</div>' +
          '<div class="segmented">' +
            '<button type="button" class="seg-btn" data-ufilter="all" aria-pressed="' + (state.userRoleFilter === 'all') + '">All</button>' +
            '<button type="button" class="seg-btn" data-ufilter="Owner" aria-pressed="' + (state.userRoleFilter === 'Owner') + '">Owner</button>' +
            '<button type="button" class="seg-btn" data-ufilter="Editor" aria-pressed="' + (state.userRoleFilter === 'Editor') + '">Editor</button>' +
            '<button type="button" class="seg-btn" data-ufilter="Viewer" aria-pressed="' + (state.userRoleFilter === 'Viewer') + '">Viewer</button>' +
          '</div>' +
        '</div>' +
        (rows
          ? '<div class="table-wrap"><table><thead><tr><th>User</th><th>Email</th><th>Role</th><th>Status</th><th>Added</th><th class="actions-col">Actions</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : '<div class="empty-state"><p>No matching users found.</p><button id="empty-new-usr" type="button" class="btn btn-primary">New User</button></div>') +
      '</div>';

    document.getElementById('usr-search').addEventListener('input', function (e) {
      state.userSearch = e.target.value;
      renderUsers();
      var el = document.getElementById('usr-search');
      if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    });

    consoleMain.querySelectorAll('[data-ufilter]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        state.userRoleFilter = btn.getAttribute('data-ufilter');
        renderUsers();
      });
    });

    var emptyBtn = document.getElementById('empty-new-usr');
    if (emptyBtn) emptyBtn.addEventListener('click', function () { openUserModal(null); });

    consoleMain.querySelectorAll('[data-edit-usr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-edit-usr');
        var item = state.siteData.users.find(function (u) { return u.id === id; });
        if (item) openUserModal(item);
      });
    });

    consoleMain.querySelectorAll('[data-del-usr]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-del-usr');
        var item = state.siteData.users.find(function (u) { return u.id === id; });
        if (!item) return;
        openConfirmDeleteModal('Remove User', 'Delete user "' + item.name + '" (' + item.email + ')?', function () {
          return apiFetch('/api/admin/users/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () {
            showToast('User removed');
            return loadOverviewAndEnter();
          });
        });
      });
    });
  }

  function openUserModal(existing) {
    var isEdit = Boolean(existing);
    openModal(
      isEdit ? 'Edit User' : 'Add User',
      '<form id="usr-form" class="form-grid">' +
        '<div class="field"><label class="field-label" for="uf-name">Full Name</label><input id="uf-name" class="input" required value="' + escapeHtml(existing ? existing.name : '') + '"></div>' +
        '<div class="field"><label class="field-label" for="uf-handle">Handle</label><input id="uf-handle" class="input" placeholder="@handle" value="' + escapeHtml(existing ? existing.handle : '') + '"></div>' +
        '<div class="field form-span-2"><label class="field-label" for="uf-email">Email</label><input id="uf-email" class="input" type="email" required value="' + escapeHtml(existing ? existing.email : '') + '"></div>' +
        '<div class="field"><label class="field-label" for="uf-role">Role</label>' +
          '<select id="uf-role" class="select">' +
            '<option value="Owner"' + (existing && existing.role === 'Owner' ? ' selected' : '') + '>Owner</option>' +
            '<option value="Editor"' + (existing && existing.role === 'Editor' ? ' selected' : '') + '>Editor</option>' +
            '<option value="Viewer"' + (!existing || existing.role === 'Viewer' ? ' selected' : '') + '>Viewer</option>' +
          '</select>' +
        '</div>' +
        '<div class="field"><label class="field-label" for="uf-status">Status</label>' +
          '<select id="uf-status" class="select">' +
            '<option value="Active"' + (!existing || existing.status === 'Active' ? ' selected' : '') + '>Active</option>' +
            '<option value="Suspended"' + (existing && existing.status === 'Suspended' ? ' selected' : '') + '>Suspended</option>' +
          '</select>' +
        '</div>' +
        '<div class="modal-footer form-span-2">' +
          '<button type="button" class="btn" id="uf-cancel">Cancel</button>' +
          '<button type="submit" class="btn btn-primary">' + (isEdit ? 'Save Changes' : 'Create User') + '</button>' +
        '</div>' +
      '</form>'
    );
    document.getElementById('uf-cancel').addEventListener('click', closeModal);
    document.getElementById('usr-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        name: document.getElementById('uf-name').value.trim(),
        handle: document.getElementById('uf-handle').value.trim(),
        email: document.getElementById('uf-email').value.trim(),
        role: document.getElementById('uf-role').value,
        status: document.getElementById('uf-status').value
      };
      var req = isEdit
        ? apiFetch('/api/admin/users/' + encodeURIComponent(existing.id), { method: 'PUT', body: JSON.stringify(payload) })
        : apiFetch('/api/admin/users', { method: 'POST', body: JSON.stringify(payload) });
      req.then(function () {
        closeModal();
        showToast(isEdit ? 'User updated' : 'User added');
        return loadOverviewAndEnter();
      }).catch(function (err) {
        showToast(err.message);
      });
    });
  }

  // ---- Settings & Internal Tool Bridge ----
  function renderSettings() {
    breadcrumbEl.innerHTML = 'Console / <strong>Settings & Tools</strong>';
    topbarActionSlot.innerHTML = '<button id="export-json-btn" type="button" class="btn">Export Snapshot</button>';
    document.getElementById('export-json-btn').addEventListener('click', function () {
      apiFetch('/api/admin/export').then(function (snapshot) {
        var blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = '7edhee-site-backup.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Exported JSON snapshot');
      }).catch(function (err) {
        showToast(err.message);
      });
    });

    var s = state.siteData.settings;
    var integ = state.siteData.integrations || {};
    var events = Array.isArray(integ.webhookEvents) ? integ.webhookEvents : [];
    var origin = window.location.origin;

    var lastStatusHtml = '';
    if (integ.lastWebhookStatus) {
      var st = integ.lastWebhookStatus;
      lastStatusHtml = '<div class="meta-inline" style="margin-top: 10px;">Last delivery: <span class="' + (st.ok ? 'status-ok' : 'status-bad') + '">' +
        escapeHtml(st.message) + '</span> · ' + escapeHtml(st.event) + ' · ' + escapeHtml(formatDate(st.timestamp)) +
        (st.latencyMs ? ' · ' + st.latencyMs + 'ms' : '') + '</div>';
    }

    consoleMain.innerHTML =
      '<form id="settings-form" class="panel">' +
        '<div class="section-header">' +
          '<div>' +
            '<h2 class="section-title">Site & Media Settings</h2>' +
            '<p class="section-desc">Control metadata, background media, playback defaults, and visitor counter.</p>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field"><label class="field-label" for="st-title">Page Title</label><input id="st-title" class="input" required value="' + escapeHtml(s.pageTitle) + '"></div>' +
          '<div class="field"><label class="field-label" for="st-video">Background Video Path</label><input id="st-video" class="input mono" value="' + escapeHtml(s.videoBackgroundUrl) + '"></div>' +
          '<div class="field form-span-2"><label class="field-label" for="st-desc">Meta Description</label><input id="st-desc" class="input" value="' + escapeHtml(s.metaDescription) + '"></div>' +
          '<div class="field"><label class="field-label" for="st-vol">Default Music Volume (0–100)</label><input id="st-vol" class="input tabular-nums" type="number" min="0" max="100" value="' + Number(s.defaultVolume || 65) + '"></div>' +
          '<div class="field"><label class="field-label" for="st-views">Override Profile Views (Current: ' + Number(state.views || 0).toLocaleString('en-US') + ')</label><input id="st-views" class="input tabular-nums" type="number" min="0" placeholder="Leave blank to keep current"></div>' +
          '<div class="field"><label class="checkbox-row"><input id="st-autoplay" type="checkbox"' + (s.musicAutoplay ? ' checked' : '') + '> Auto-play background music on entrance</label></div>' +
          '<div class="field"><label class="checkbox-row"><input id="st-showviews" type="checkbox"' + (s.showViewCounter !== false ? ' checked' : '') + '> Display profile view counter badge</label></div>' +
        '</div>' +
        '<div style="margin-top: 20px; display: flex; justify-content: flex-end;">' +
          '<button type="submit" class="btn btn-primary">Save Settings</button>' +
        '</div>' +
      '</form>' +

      '<div class="panel">' +
        '<div class="section-header">' +
          '<div>' +
            '<h2 class="section-title">Internal Tool & Low-Code Builder Bridge</h2>' +
            '<p class="section-desc">Connect Retool, Appsmith, Budibase, n8n, or Zapier using OpenAPI + Bearer authentication (ADMIN_API_TOKEN in .env).</p>' +
          '</div>' +
          '<button id="dl-openapi-btn" type="button" class="btn btn-sm">Download OpenAPI 3.0</button>' +
        '</div>' +
        '<div class="endpoint-list">' +
          '<div class="endpoint-row"><span>Public Site Data (GET)</span><code class="mono meta-inline">' + escapeHtml(origin) + '/api/site</code></div>' +
          '<div class="endpoint-row"><span>Admin Overview (GET · Bearer)</span><code class="mono meta-inline">' + escapeHtml(origin) + '/api/admin/overview</code></div>' +
          '<div class="endpoint-row"><span>Projects / Users CRUD (POST/PUT/DELETE · Bearer)</span><code class="mono meta-inline">' + escapeHtml(origin) + '/api/admin/projects</code></div>' +
          '<div class="endpoint-row"><span>OpenAPI Schema (GET · Bearer)</span><code class="mono meta-inline">' + escapeHtml(origin) + '/api/admin/openapi.json</code></div>' +
        '</div>' +
      '</div>' +

      '<form id="webhook-form" class="panel">' +
        '<div class="section-header">' +
          '<div>' +
            '<h2 class="section-title">Outbound Webhook Automation</h2>' +
            '<p class="section-desc">Trigger external workflows on content, user, or settings changes. Alternatively set ADMIN_WEBHOOK_URL in .env.</p>' +
          '</div>' +
        '</div>' +
        '<div class="form-grid">' +
          '<div class="field form-span-2">' +
            '<label class="field-label" for="wh-url">' + (integ.envWebhookConfigured ? 'Webhook URL (Managed by ADMIN_WEBHOOK_URL in .env)' : 'Webhook Destination URL (https://...)') + '</label>' +
            '<input id="wh-url" class="input mono" type="url" placeholder="' + (integ.envWebhookConfigured ? 'Configured in .env' : 'https://hooks.example.com/trigger') + '" value="' + escapeHtml(integ.webhookUrl || '') + '"' + (integ.envWebhookConfigured ? ' disabled' : '') + '>' +
          '</div>' +
          '<div class="field form-span-2">' +
            '<span class="field-label">Subscribed Events</span>' +
            '<div style="display: flex; gap: 20px; flex-wrap: wrap;">' +
              '<label class="checkbox-row"><input type="checkbox" name="wh-ev" value="content.updated"' + (events.includes('content.updated') ? ' checked' : '') + '> content.updated</label>' +
              '<label class="checkbox-row"><input type="checkbox" name="wh-ev" value="user.changed"' + (events.includes('user.changed') ? ' checked' : '') + '> user.changed</label>' +
              '<label class="checkbox-row"><input type="checkbox" name="wh-ev" value="settings.updated"' + (events.includes('settings.updated') ? ' checked' : '') + '> settings.updated</label>' +
            '</div>' +
          '</div>' +
        '</div>' +
        lastStatusHtml +
        '<div style="margin-top: 20px; display: flex; justify-content: flex-end; gap: 10px;">' +
          '<button id="test-wh-btn" type="button" class="btn">Send Test Ping</button>' +
          '<button type="submit" class="btn btn-primary">Save Webhook</button>' +
        '</div>' +
      '</form>';

    document.getElementById('settings-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var payload = {
        pageTitle: document.getElementById('st-title').value.trim(),
        videoBackgroundUrl: document.getElementById('st-video').value.trim(),
        metaDescription: document.getElementById('st-desc').value.trim(),
        defaultVolume: Number(document.getElementById('st-vol').value),
        musicAutoplay: document.getElementById('st-autoplay').checked,
        showViewCounter: document.getElementById('st-showviews').checked,
        viewsOverride: document.getElementById('st-views').value
      };
      apiFetch('/api/admin/settings', { method: 'PUT', body: JSON.stringify(payload) })
        .then(function () {
          showToast('Settings saved');
          return loadOverviewAndEnter();
        })
        .catch(function (err) {
          showToast(err.message);
        });
    });

    document.getElementById('dl-openapi-btn').addEventListener('click', function () {
      apiFetch('/api/admin/openapi.json').then(function (spec) {
        var blob = new Blob([JSON.stringify(spec, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob);
        var a = document.createElement('a');
        a.href = url;
        a.download = '7edhee-openapi.json';
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        showToast('Downloaded OpenAPI schema');
      }).catch(function (err) {
        showToast(err.message);
      });
    });

    document.getElementById('webhook-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var checked = Array.prototype.slice.call(document.querySelectorAll('input[name="wh-ev"]:checked')).map(function (c) { return c.value; });
      apiFetch('/api/admin/integrations', {
        method: 'PUT',
        body: JSON.stringify({
          webhookUrl: document.getElementById('wh-url').value.trim(),
          webhookEvents: checked
        })
      })
        .then(function () {
          showToast('Webhook settings saved');
          return loadOverviewAndEnter();
        })
        .catch(function (err) {
          showToast(err.message);
        });
    });

    document.getElementById('test-wh-btn').addEventListener('click', function () {
      var btn = document.getElementById('test-wh-btn');
      btn.disabled = true;
      apiFetch('/api/admin/webhooks/test', {
        method: 'POST',
        body: JSON.stringify({ webhookUrl: document.getElementById('wh-url').value.trim() })
      })
        .then(function (res) {
          showToast(res.status && res.status.ok ? 'Test ping delivered' : ('Ping failed: ' + (res.status?.message || 'Error')));
          return loadOverviewAndEnter();
        })
        .catch(function (err) {
          showToast(err.message);
        })
        .finally(function () {
          btn.disabled = false;
        });
    });
  }

  function openConfirmDeleteModal(title, message, onConfirm) {
    openModal(
      title,
      '<p style="color: var(--text-muted); margin-bottom: 18px;">' + escapeHtml(message) + '</p>' +
      '<div class="modal-footer">' +
        '<button type="button" class="btn" id="cd-cancel">Cancel</button>' +
        '<button type="button" class="btn btn-danger" id="cd-confirm">Delete</button>' +
      '</div>'
    );
    document.getElementById('cd-cancel').addEventListener('click', closeModal);
    document.getElementById('cd-confirm').addEventListener('click', function () {
      var btn = document.getElementById('cd-confirm');
      btn.disabled = true;
      onConfirm()
        .then(closeModal)
        .catch(function (err) {
          showToast(err.message);
          btn.disabled = false;
        });
    });
  }

  checkAuthStatus('');
})();
