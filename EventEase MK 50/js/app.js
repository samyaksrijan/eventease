/**
 * EventEase - Application Controller
 * Events, Clubs, Event Heads, Procedures, Live Seat Stats, Strict Registered OTP & QR Tickets.
 */
(function () {
  'use strict';

  let state = { events: [], clubs: [], tickets: [], procedures: [], collegeDomains: [] };
  let organizerKey = sessionStorage.getItem("eventease_organizer") || "";
  let refreshVersion = 0;
  let activeTab = 'events';
  let activeCategory = 'all';
  let savedEvents = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem('eventease_saved_events') || '[]');
    if (Array.isArray(saved)) savedEvents = new Set(saved);
  } catch (_) {}
  let otpSession = null;

  const BLOCKED_PERSONAL_DOMAINS = new Set([
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.in',
    'yahoo.co.in',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'msn.com',
    'icloud.com',
    'me.com',
    'proton.me',
    'protonmail.com',
    'rediffmail.com',
    'aol.com',
    'zoho.com',
  ]);

  const $ = (id) => document.getElementById(id);

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function initials(name) {
    const parts = String(name || 'EE').trim().split(/\s+/);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  function formatDateParts(isoDate) {
    const d = new Date(isoDate + 'T00:00:00');
    if (Number.isNaN(d.getTime())) return { month: 'TBD', day: '--', full: isoDate };
    const month = d.toLocaleString('en-US', { month: 'short' }).toUpperCase();
    const day = String(d.getDate()).padStart(2, '0');
    const full = d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    return { month, day, full };
  }

  function categoryBadgeClass(cat) {
    if (cat === 'IDT & Innovation') return 'badge-cat-idt';
    if (cat === 'Technical') return 'badge-cat-tech';
    if (cat === 'Cultural') return 'badge-cat-cultural';
    return 'badge-cat-social';
  }

  function statusBadgeClass(status) {
    if (status === 'Open') return 'badge-status-open';
    if (status === 'Filling Fast' || status === 'Full') return 'badge-status-fast';
    return 'badge-status-upcoming';
  }

  function getClubById(clubId) {
    return state.clubs.find((c) => c.id === clubId) || null;
  }

  function getEventById(eventId) {
    return state.events.find((e) => e.id === eventId) || null;
  }

  function getEventFilledCount(eventId) {
    return getEventById(eventId)?.filled || 0;
  }

  function occupancy(filled, capacity) {
    if (!capacity) return 0;
    return Math.round(filled / capacity * 1000) / 10;
  }

  function canRegister(event) {
    return ['Open', 'Filling Fast'].includes(event.displayStatus);
  }

  function registerButton(event, label = 'Register') {
    return `<button class="btn btn-primary btn-sm" data-action="register-event" data-id="${esc(event.id)}" ${canRegister(event) ? '' : 'disabled'}>${canRegister(event) ? label : esc(event.displayStatus)}</button>`;
  }

  async function api(path, body) {
    const options = body === undefined ? {} : {
      method: 'POST',
      headers: {'Content-Type': 'application/json', 'X-Organizer-Key': organizerKey},
      body: JSON.stringify(body),
    };
    const response = await fetch('/api/' + path, options);
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'The EventEase server is unavailable.');
    return data;
  }

  async function refreshState() {
    const version = ++refreshVersion;
    try {
      const latest = await api('state');
      if (version !== refreshVersion) return;
      const changed = JSON.stringify(state) !== JSON.stringify(latest);
      state = latest;
      $('connectionStatus').textContent = state.emailReady ? 'Live bookings' : 'Email setup pending';
      if (changed) renderActiveTab();
    } catch (error) {
      if (version === refreshVersion) $('connectionStatus').textContent = 'Connection unavailable · counts may be outdated';
    }
  }

  function updateOrganizerControls() {
    document.querySelectorAll('[data-organizer]').forEach(el => el.hidden = !organizerKey);
    $('btnOrganizer').textContent = organizerKey ? 'Lock organizer tools' : 'Organizer access';
  }

  async function saveCatalog(kind, action, item) {
    try {
      await api('catalog', {kind, action, item});
      await refreshState();
      return true;
    } catch (error) {
      showInvalidPopup('Unable to save', esc(error.message));
      return false;
    }
  }

  function buildTicketQRPayload(ticket) {
    return `EVTEASE|TKT:${ticket.ticketId}`;
  }

  // ==================== VALIDATION HELPERS ====================
  function validateCollegeEmail(raw) {
    const email = String(raw || '').trim().toLowerCase();
    const basicRe = /^[a-z0-9._%+-]+@([a-z0-9.-]+\.[a-z]{2,})$/i;
    const match = email.match(basicRe);
    if (!match) {
      return {
        valid: false,
        title: 'Invalid Email Address',
        message: `Please enter a valid official college email address (e.g., <code>student@college.edu.in</code>). You entered: <code>${esc(raw || 'empty')}</code>.`,
      };
    }
    const domain = match[1].toLowerCase();
    if (domain === 'gmail.com' || domain === 'googlemail.com') {
      return {
        valid: false,
        title: 'Gmail IDs Are Not Allowed',
        message: `OTP verification cannot be sent to <strong>${esc(email)}</strong>. Personal <strong>Gmail</strong> accounts are blocked—please use your official <strong>College Email ID</strong> (e.g., <code>@college.edu.in</code>).`,
      };
    }
    if (BLOCKED_PERSONAL_DOMAINS.has(domain)) {
      return {
        valid: false,
        title: 'Personal Email Blocked',
        message: `<strong>${esc(domain)}</strong> is a public email provider. OTPs are restricted to official <strong>College Email IDs</strong> ending in <code>.edu.in</code>, <code>.edu</code>, or <code>.ac.in</code>.`,
      };
    }
    if (state.collegeDomains.length ? !state.collegeDomains.includes(domain) : !/\.(edu\.in|edu|ac\.in)$/i.test(domain)) {
      return {
        valid: false,
        title: 'Unrecognized College Email Domain',
        message: `<strong>${esc(email)}</strong> is not an academic college email domain. Please use your institution’s official email address.`,
      };
    }
    return { valid: true, email };
  }

  function showInvalidPopup(title, htmlMessage, footerHtml = '') {
    $('alertModalBody').innerHTML = `
      <div class="alert-popup">
        <div class="alert-popup-icon" aria-hidden="true">!</div>
        <h3 id="alertModalTitle" class="alert-popup-title">${esc(title)}</h3>
        <p class="alert-popup-msg">${htmlMessage}</p>
        <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
          ${footerHtml}
          <button type="button" class="btn btn-primary" data-close="modalAlert">Okay, Got It</button>
        </div>
      </div>
    `;
    openModal('modalAlert');
  }

  // Toast notifications
  function showToast(title, htmlBody, isOtp = false, duration = 6500) {
    const stack = $('toastStack');
    const el = document.createElement('div');
    el.className = 'toast' + (isOtp ? ' toast-otp' : '');
    el.innerHTML = `<div class="toast-title"><span>${esc(title)}</span><button class="btn-link" style="color:#cbd5e1;font-size:1rem;" aria-label="Dismiss">&times;</button></div><div>${htmlBody}</div>`;
    el.querySelector('button').addEventListener('click', () => el.remove());
    stack.appendChild(el);
    if (duration > 0) {
      setTimeout(() => {
        if (el.parentNode) el.remove();
      }, duration);
    }
    return el;
  }

  // Modal helpers
  function openModal(id) {
    const m = $(id);
    if (m) {
      m.classList.add('open');
      m.setAttribute('aria-hidden', 'false');
    }
  }

  function closeModal(id) {
    const m = $(id);
    if (m) {
      m.classList.remove('open');
      m.setAttribute('aria-hidden', 'true');
    }
    if (id === 'modalRegister') {
      clearInterval(otpSession?.timerId);
      otpSession = null;
    }
  }

  function isEventBoard(tab = activeTab) {
    return tab === 'events' || tab === 'saved';
  }

  function selectCategory(category) {
    activeCategory = category;
    $('eventCategoryPills').querySelectorAll('.pill').forEach(btn => {
      const selected = btn.dataset.category === category;
      btn.classList.toggle('active', selected);
      btn.setAttribute('aria-pressed', String(selected));
    });
  }

  function resetEventFilters(preserveSearch = false) {
    if (!preserveSearch) $('eventSearch').value = '';
    $('eventClubFilter').value = 'all';
    $('eventStatusFilter').value = 'all';
    $('eventSort').value = 'date';
    selectCategory('all');
  }

  function closeMobileMenu() {
    $('secondaryNav').classList.remove('open');
    $('mobileMore').setAttribute('aria-expanded', 'false');
  }

  function switchTab(tabName, { preserveSearch = false } = {}) {
    closeMobileMenu();
    $('mobileMore').classList.toggle('active', !['events', 'saved', 'tickets'].includes(tabName));
    const changed = activeTab !== tabName;
    if (changed && isEventBoard(tabName)) resetEventFilters(preserveSearch);
    if (changed && !isEventBoard(tabName)) $('eventSearch').value = '';
    activeTab = tabName;
    $('homeHero').hidden = tabName !== 'events';
    $('boardTitle').textContent = tabName === 'saved' ? 'Your saved events' : 'Discover campus events';
    $('boardDescription').textContent = tabName === 'saved'
      ? 'Your personal board of events to revisit.'
      : 'Find an event, save it for later or reserve your QR pass.';
    $('eventSearch').placeholder = tabName === 'saved' ? 'Search your saved events' : 'Search events, clubs or venues';

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      const selected = btn.dataset.tab === tabName;
      btn.classList.toggle('active', selected);
      if (selected) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });
    const panelName = isEventBoard() ? 'events' : tabName;
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + panelName);
    });
    renderActiveTab();
    if (changed) window.scrollTo({top: 0, behavior: 'instant'});
  }

  function getGlobalSeatStats() {
    let totalCapacity = 0;
    let totalFilled = 0;
    let totalCheckedIn = 0;
    state.events.forEach((ev) => {
      totalCapacity += Number(ev.capacity) || 0;
      totalFilled += ev.filled || 0;
      totalCheckedIn += ev.checkedIn || 0;
    });
    const remaining = Math.max(0, totalCapacity - totalFilled);
    const pct = occupancy(totalFilled, totalCapacity);
    return { totalCapacity, totalFilled, remaining, pct, totalCheckedIn };
  }

  function updateCounters() {
    updateOrganizerControls();
    const seatStats = getGlobalSeatStats();
    $('countEvents').textContent = state.events.length;
    $('countClubs').textContent = state.clubs.length;
    updateSavedCount();
    $('countSeatsTab').textContent = `${seatStats.totalFilled}/${seatStats.totalCapacity}`;
    $('countTickets').textContent = state.tickets.length;

    $('statEvents').textContent = state.events.length;
    $('statClubs').textContent = state.clubs.length;
    $('statSeatsFilled').textContent = `${seatStats.totalFilled} / ${seatStats.totalCapacity}`;
    $('statSeatsPct').textContent = `Seats booked (${seatStats.pct}%)`;
    $('statTickets').textContent = seatStats.totalCheckedIn;

    // Populate club filter dropdown
    const clubSelect = $('eventClubFilter');
    const prevClub = clubSelect.value || 'all';
    clubSelect.innerHTML =
      '<option value="all">All Clubs</option>' +
      state.clubs.map((c) => `<option value="${esc(c.id)}">${esc(c.shortName || c.name)}</option>`).join('');
    clubSelect.value = state.clubs.some((c) => c.id === prevClub) ? prevClub : 'all';

    // Populate Live Seats event filter dropdown
    const seatsEvtSel = $('seatsEventFilter');
    if (seatsEvtSel) {
      const prevEvt = seatsEvtSel.value || 'all';
      seatsEvtSel.innerHTML =
        '<option value="all">All Events</option>' +
        state.events.map((e) => `<option value="${esc(e.id)}">${esc(e.title)}</option>`).join('');
      seatsEvtSel.value = state.events.some((e) => e.id === prevEvt) ? prevEvt : 'all';
    }
  }

  function renderActiveTab() {
    updateCounters();
    if (isEventBoard()) renderEvents();
    else if (activeTab === 'clubs') renderClubs();
    else if (activeTab === 'heads') renderHeads();
    else if (activeTab === 'procedures') renderProcedures();
    else if (activeTab === 'seats') renderLiveSeats();
    else if (activeTab === 'tickets') renderTickets();
  }

  const boardObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(entries => {
    for (const {target: card} of entries) {
      const height = card.offsetHeight;
      if (!height) continue;
      const span = Math.ceil((height + 18) / 4);
      if (card.style.gridRowEnd !== 'span ' + span) card.style.gridRowEnd = 'span ' + span;
    }
  }) : null;

  function layoutBoard() {
    const grid = $('eventsGrid');
    if (!boardObserver) return;
    grid.classList.add('masonry-board');
    grid.querySelectorAll('.event-card').forEach(card => {
      card.style.gridRowEnd = 'span ' + Math.ceil((card.offsetHeight + 18) / 4);
      boardObserver.observe(card);
    });
  }

  function updateSavedCount() {
    $('countSaved').textContent = state.events.filter(event => savedEvents.has(event.id)).length;
  }

  // ==================== RENDER: EVENTS ====================
  function renderEvents() {
    const query = ($('eventSearch').value || '').trim().toLowerCase();
    const clubFilter = $('eventClubFilter').value;
    const statusFilter = $('eventStatusFilter').value;

    const boardEvents = activeTab === 'saved' ? state.events.filter(ev => savedEvents.has(ev.id)) : state.events;
    const filtered = boardEvents.filter((ev) => {
      if (activeCategory !== 'all' && ev.category !== activeCategory) return false;
      if (clubFilter !== 'all' && ev.clubId !== clubFilter) return false;
      if (statusFilter !== 'all' && ev.displayStatus !== statusFilter) return false;
      if (query) {
        const club = getClubById(ev.clubId);
        const hay = [
          ev.title,
          ev.venue,
          ev.category,
          ev.description,
          ev.head?.name,
          ev.head?.dept,
          club?.name,
          club?.shortName,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) return false;
      }
      return true;
    });

    const sort = $('eventSort').value;
    filtered.sort((a, b) => sort === 'available' ? (b.capacity - b.filled) - (a.capacity - a.filled) : sort === 'title' ? a.title.localeCompare(b.title) : a.date.localeCompare(b.date));
    const samples = filtered.filter(ev => ev.sample).length;
    $('eventsResult').textContent = `${filtered.length} of ${boardEvents.length} events${samples ? ' · ' + samples + ' sample listings' : ''}`;
    const hasFilters = Boolean(query || clubFilter !== 'all' || statusFilter !== 'all' || activeCategory !== 'all' || sort !== 'date');
    $('clearEventFilters').hidden = !hasFilters;
    const grid = $('eventsGrid');
    boardObserver?.disconnect();
    grid.classList.remove('masonry-board');
    if (!filtered.length) {
      const noSaved = activeTab === 'saved' && !boardEvents.length;
      grid.innerHTML = `
        <div class="empty-state">
          <h3>${noSaved ? 'Start your event board' : 'No matching events found'}</h3>
          <p>${noSaved ? 'Save events while you explore to find them here.' : 'Try clearing your search or filters.'}</p>
          <button class="btn btn-primary" data-action="${noSaved ? 'discover-events' : 'clear-event-filters'}">${noSaved ? 'Discover events' : 'Clear filters'}</button>
        </div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((ev) => {
        const club = getClubById(ev.clubId);
        const dt = formatDateParts(ev.date);
        const filled = getEventFilledCount(ev.id);
        const cap = Math.max(1, Number(ev.capacity) || 1);
        const left = Math.max(0, cap - filled);
        const pct = occupancy(filled, cap);
        return `
          <article class="card event-card ${categoryBadgeClass(ev.category)}" data-event-id="${esc(ev.id)}">
            <div class="pin-header">
              <div class="pin-top">
                <span class="event-category">${esc(ev.category)}</span>
                <button class="bookmark-button" data-action="save-event" data-id="${esc(ev.id)}" aria-label="${savedEvents.has(ev.id) ? 'Remove saved event' : 'Save event'}" aria-pressed="${savedEvents.has(ev.id)}">${savedEvents.has(ev.id) ? 'Saved ✓' : 'Save +'}</button>
              </div>
              <h3 class="card-title"><button class="pin-title" data-action="view-event" data-id="${esc(ev.id)}">${esc(ev.title)}</button></h3>
              <div class="pin-date" aria-label="${esc(dt.full)}">
                <span class="pin-date-text">${esc(dt.full)}</span>
                <span class="badge ${statusBadgeClass(ev.displayStatus)}">${esc(ev.displayStatus)}</span>
              </div>
            </div>
            <div class="pin-content">
              <div class="card-club-label">${esc(club ? club.name : 'Campus Central')}</div>
              <p class="card-desc">${esc(ev.description)}</p>
              <div class="pin-details">
                <div><span>Time</span><strong>${esc(ev.time)}</strong></div>
                <div><span>Venue</span><strong>${esc(ev.venue)}</strong></div>
              </div>
              <div class="seat-bar-wrap">
                <div class="seat-bar-label">
                  <span><strong>${filled} of ${cap} booked</strong> · ${canRegister(ev) ? left + " left" : "Closed"}</span>
                  <button type="button" class="btn-link" data-action="view-event-seats" data-id="${esc(ev.id)}">Seat stats &rarr;</button>
                </div>
                <div class="seat-bar" role="progressbar" aria-label="Booked capacity" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${filled}"><div class="seat-bar-fill" style="width:${pct}%"></div></div>
              </div>
              <div class="pin-actions">
                <button class="btn btn-outline btn-sm" data-action="view-event" data-id="${esc(ev.id)}">Details</button>
                ${registerButton(ev)}
                ${organizerKey ? `<button class="btn btn-outline btn-sm" data-action="edit-event" data-id="${esc(ev.id)}">Edit</button>` : ""}
              </div>
            </div>
          </article>
        `;
      })
      .join('');
    layoutBoard();
  }

  // ==================== RENDER: CLUBS ====================
  function renderClubs() {
    const query = ($('clubSearch').value || '').trim().toLowerCase();
    const filtered = state.clubs.filter((c) => {
      if (!query) return true;
      const hay = [c.name, c.shortName, c.category, c.tagline, c.venue, c.facultyAdvisor, c.head?.name].join(' ').toLowerCase();
      return hay.includes(query);
    });

    const grid = $('clubsGrid');
    if (!filtered.length) {
      grid.innerHTML = `<div class="empty-state"><h3>No matching clubs found</h3><p>Try another search.</p></div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((club) => {
        const clubEvents = state.events.filter((e) => e.clubId === club.id);
        return `
          <article class="card">
            <div class="card-top-bar">
              <span class="badge ${categoryBadgeClass(club.category)}">${esc(club.category)}</span>
              <span class="badge badge-status-upcoming">${clubEvents.length} Event${clubEvents.length === 1 ? '' : 's'}</span>
            </div>
            <div class="card-body">
              <div class="event-header-flex">
                <div class="club-badge-abbr">${esc((club.shortName || club.name).slice(0, 4).toUpperCase())}</div>
                <div>
                  <h3 class="card-title" data-action="view-club" data-id="${esc(club.id)}">${esc(club.name)}</h3>
                  <div class="card-club-label">${esc(club.venue)}</div>
                </div>
              </div>
              <p class="card-desc">${esc(club.tagline)}</p>
              <div class="club-stats-strip">
                <span><strong>${club.members || 0}</strong> Members</span>
                <span>•</span>
                <span>Advisor: <strong>${esc(club.facultyAdvisor)}</strong></span>
              </div>
              <div class="head-mini">
                <div class="avatar">${esc(initials(club.head?.name))}</div>
                <div>
                  <div class="head-mini-name">${esc(club.head?.name)} • ${esc(club.head?.role)}</div>
                  <div class="head-mini-sub">${esc(club.head?.dept)} • ${(club.procedure || []).length}-step joining SOP</div>
                </div>
              </div>
            </div>
            <div class="card-footer">
              ${organizerKey ? `<button class="btn btn-outline btn-sm" data-action="edit-club" data-id="${esc(club.id)}">Edit Club</button>` : ""}
              <button class="btn btn-secondary btn-sm" data-action="view-club" data-id="${esc(club.id)}">View Club &amp; Events</button>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== RENDER: EVENT HEADS ====================
  function renderHeads() {
    const query = ($('headSearch').value || '').trim().toLowerCase();
    const map = new Map();

    const addLead = (person, linkItem) => {
      if (!person || !person.name) return;
      const key = person.name.trim().toLowerCase();
      if (!map.has(key)) {
        map.set(key, {
          name: person.name,
          role: person.role || 'Coordinator',
          dept: person.dept || 'Campus',
          email: person.email || '',
          clubs: [],
          events: [],
        });
      }
      const entry = map.get(key);
      if (linkItem.type === 'club' && !entry.clubs.some((c) => c.id === linkItem.id)) {
        entry.clubs.push(linkItem);
      }
      if (linkItem.type === 'event' && !entry.events.some((e) => e.id === linkItem.id)) {
        entry.events.push(linkItem);
      }
    };

    state.clubs.forEach((c) => addLead(c.head, { type: 'club', id: c.id, label: c.shortName || c.name }));
    state.events.forEach((e) => addLead(e.head, { type: 'event', id: e.id, label: e.title }));

    let leads = Array.from(map.values());
    if (query) {
      leads = leads.filter((l) =>
        [l.name, l.role, l.dept, l.email, ...l.clubs.map((c) => c.label), ...l.events.map((e) => e.label)]
          .join(' ')
          .toLowerCase()
          .includes(query)
      );
    }

    const grid = $('headsGrid');
    if (!leads.length) {
      grid.innerHTML = `<div class="empty-state"><h3>No matching event heads found</h3></div>`;
      return;
    }

    grid.innerHTML = leads
      .map(
        (l) => `
      <div class="head-card">
        <div class="head-card-top">
          <div class="avatar avatar-lg">${esc(initials(l.name))}</div>
          <div>
            <div class="head-card-name">${esc(l.name)}</div>
            <div class="head-card-role">${esc(l.role)}</div>
            <div class="head-mini-sub">${esc(l.dept)}</div>
          </div>
        </div>
        <div class="meta-list" style="margin-bottom:0;">
          <div class="meta-item">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
            <span>${l.email ? `<a href="mailto:${esc(l.email)}">${esc(l.email)}</a>` : "Contact via host club"}</span>
          </div>
        </div>
        <div>
          <div class="ticket-field-label" style="margin-bottom:6px;">Leads Clubs &amp; Events</div>
          <div class="head-chips">
            ${l.clubs.map((c) => `<button class="chip" data-action="view-club" data-id="${esc(c.id)}">Club: ${esc(c.label)}</button>`).join('')}
            ${l.events.map((e) => `<button class="chip" data-action="view-event" data-id="${esc(e.id)}">Event: ${esc(e.label)}</button>`).join('')}
          </div>
        </div>
      </div>`
      )
      .join('');
  }

  // ==================== RENDER: PROCEDURES ====================
  function renderProcedures() {
    const grid = $('proceduresGrid');
    grid.innerHTML = state.procedures
      .map(
        (proc) => `
      <article class="proc-card">
        <div class="proc-card-head">
          <div>
            <h3>${esc(proc.title)}</h3>
            <span class="muted">${esc(proc.audience)}</span>
          </div>
          <span class="badge badge-cat-tech">${esc(proc.badge)}</span>
        </div>
        <ol class="step-list">
          ${proc.steps
            .map(
              (st, idx) => `
            <li class="step-item">
              <div class="step-num">${idx + 1}</div>
              <div>
                <div class="step-title">${esc(st.title)}</div>
                <div class="step-detail">${esc(st.detail)}</div>
              </div>
            </li>`
            )
            .join('')}
        </ol>
      </article>`
      )
      .join('');
  }

  // ==================== RENDER: LIVE SEAT STATS & ATTENDEE DETAILS ====================
  function renderLiveSeats() {
    const query = $('seatsSearch').value.trim().toLowerCase();
    const filter = $('seatsEventFilter').value;
    const events = state.events.filter(ev => (filter === 'all' || ev.id === filter) &&
      [ev.title, ev.venue, getClubById(ev.clubId)?.name].join(' ').toLowerCase().includes(query));
    const total = events.reduce((n, ev) => n + ev.capacity, 0);
    const filled = events.reduce((n, ev) => n + ev.filled, 0);
    const checkedIn = events.reduce((n, ev) => n + ev.checkedIn, 0);
    const available = events.reduce((n, ev) => n + (canRegister(ev) ? ev.capacity - ev.filled : 0), 0);
    $('liveSeatsKpi').innerHTML = [
      [filled + ' / ' + total, 'Confirmed bookings'], [available, 'Seats open for booking'],
      [total ? occupancy(filled, total) + '%' : '0%', 'Capacity booked'], [checkedIn, 'Checked in']
    ].map(([value, label]) => `<div class="live-kpi-card"><div class="live-kpi-val">${value}</div><div class="live-kpi-lbl">${label}</div></div>`).join('');
    $('liveSeatsList').innerHTML = events.length ? events.map(ev => {
      const left = Math.max(0, ev.capacity - ev.filled);
      const pct = occupancy(ev.filled, ev.capacity);
      return `<article class="live-seat-card">
        <div class="live-seat-card-head"><div><h3>${esc(ev.title)}</h3><div class="muted">${esc(formatDateParts(ev.date).full)} · ${esc(ev.venue)}</div></div>
        <span class="badge ${statusBadgeClass(ev.displayStatus)}">${esc(ev.displayStatus)}</span></div>
        <div class="seat-summary"><div class="seat-bar-label"><strong>${ev.filled} of ${ev.capacity} seats booked</strong><span>${pct}%</span></div>
          <div class="seat-bar" role="progressbar" aria-label="Booked capacity" aria-valuenow="${ev.filled}" aria-valuemax="${ev.capacity}" aria-valuemin="0"><div class="seat-bar-fill" style="width:${pct}%"></div></div>
          <div class="seat-summary-bottom"><span>${canRegister(ev) ? left + ' available' : 'Registration unavailable'} · ${ev.checkedIn} checked in</span><div class="card-footer-left">${organizerKey ? `<button class="btn btn-outline btn-sm" data-action="view-roster" data-id="${esc(ev.id)}">Attendees</button>` : ''}${registerButton(ev, 'Book seat')}</div></div></div>
      </article>`;
    }).join('') : '<div class="empty-state"><h3>No events match your filters</h3></div>';
  }

  async function openRoster(eventId) {
    try {
      const {attendees} = await api('roster', {eventId});
      $('rosterTitle').textContent = getEventById(eventId)?.title || 'Confirmed attendees';
      $('rosterBody').innerHTML = attendees.length ? `<p class="muted">${attendees.length} confirmed attendees</p><div class="attendee-table-wrap"><table class="attendee-table"><thead><tr><th>Seat</th><th>Name</th><th>Student ID</th><th>Department</th><th>Check-in</th></tr></thead><tbody>${attendees.map(t => `<tr><td>${t.seat}</td><td>${esc(t.studentName)}</td><td>${esc(t.studentId)}</td><td>${esc(t.dept)}</td><td>${t.checkedIn ? 'Checked in' : 'Reserved'}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">No confirmed bookings for this event yet.</p>';
      openModal('modalRoster');
    } catch (error) { showInvalidPopup('Unable to load attendees', esc(error.message)); }
  }

  // ==================== RENDER: MY TICKETS ====================
  function renderTickets() {
    const list = $('ticketsList');
    if (!state.tickets.length) {
      list.innerHTML = `
        <div class="empty-state">
          <h3>No event passes yet</h3>
          <p>Browse <strong>Events</strong>, register with your college email, and your QR ticket will appear here.</p>
        </div>`;
      return;
    }

    list.innerHTML = state.tickets
      .slice()
      .reverse()
      .map((t) => {
        const ev = getEventById(t.eventId);
        const club = ev ? getClubById(ev.clubId) : null;
        const dt = ev ? formatDateParts(ev.date) : { full: 'Scheduled' };
        const payload = buildTicketQRPayload(t);
        const qrSvg = window.EVENTEASE_QR.renderSVG(payload, 140, '#25213B', '#FFFFFF');

        return `
          <article class="ticket-pass">
            <div class="ticket-main">
              <div>
                <div class="ticket-brand-row">
                  <span class="ticket-college">EVENTEASE • OFFICIAL E-PASS</span>
                  <span class="ticket-verified">&#10003; OTP Verified</span>
                </div>
                <h3 class="ticket-event-title" style="margin-top:6px;">${esc(ev ? ev.title : 'Campus Event')}</h3>
                <div class="card-club-label" style="margin-bottom:10px;">${esc(club ? club.name : '')}</div>
              </div>
              <div class="ticket-meta-grid">
                <div><span class="ticket-field-label">Attendee</span><span class="ticket-field-val">${esc(t.studentName)}</span></div>
                <div><span class="ticket-field-label">Student ID</span><span class="ticket-field-val">${esc(t.studentId)}</span></div>
                <div><span class="ticket-field-label">Date &amp; Venue</span><span class="ticket-field-val">${esc(dt.full)} • ${esc(ev ? ev.venue : '')}</span></div>
                <div>
                  <span class="ticket-field-label">Gate Status</span>
                  <span class="ticket-field-val" style="color:${t.checkedIn ? '#b45309' : '#2f855a'}">
                    ${t.checkedIn ? 'Checked In at Gate' : 'Valid for Entry'}
                  </span>
                </div>
              </div>
              <div class="ticket-actions">
                <button class="btn btn-primary btn-sm" data-action="download-ticket" data-id="${esc(t.ticketId)}">Download PNG</button>
                <span class="badge badge-status-open">Seat #${t.seat}</span>
              </div>
            </div>
            <div class="ticket-stub">
              <div class="ticket-qr-wrap">${qrSvg}</div>
              <div class="ticket-id-code">${esc(t.ticketId)}</div>
              <span style="font-size:0.7rem;color:#64748b;text-align:center;">Scan at Venue Entry</span>
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== DETAIL MODALS ====================
  function openEventDetail(eventId) {
    const ev = getEventById(eventId);
    if (!ev) return;
    const club = getClubById(ev.clubId);
    const dt = formatDateParts(ev.date);
    const cap = Math.max(1, Number(ev.capacity) || 1);
    const filled = getEventFilledCount(ev.id);
    const left = Math.max(0, cap - filled);
    const pct = occupancy(filled, cap);

    $('eventDetailBody').innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <span class="badge ${categoryBadgeClass(ev.category)}">${esc(ev.category)}</span>
        <span class="badge ${statusBadgeClass(ev.displayStatus)}">${esc(ev.displayStatus)}</span>
      </div>
      <h2 id="detailEventTitle" class="modal-title" style="margin-bottom:4px;">${esc(ev.title)}</h2>
      <div class="card-club-label" style="margin-bottom:12px;">Hosted by ${esc(club ? club.name : 'Campus')}</div>
      <p style="color:#334155;font-size:0.94rem;margin:0 0 14px;">${esc(ev.description)}</p>

      <div class="meta-list" style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
        <div class="meta-item"><strong>Date &amp; Time:</strong> ${esc(dt.full)} (${esc(ev.time)})</div>
        <div class="meta-item"><strong>Campus Venue:</strong> ${esc(ev.venue)}</div>
        <div class="meta-item"><strong>Seat availability:</strong> <strong>${filled} / ${cap}</strong> seats filled (${pct}%) • <span style="color:var(--emerald);font-weight:600;">${canRegister(ev) ? left + " available" : "Registration unavailable"}</span></div>
      </div>

      <div class="detail-section">
        <h4>Event Heads &amp; Coordinators</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
          <div class="head-mini">
            <div class="avatar">${esc(initials(ev.head?.name))}</div>
            <div>
              <div class="head-mini-name">${esc(ev.head?.name)}</div>
              <div class="head-mini-sub">${esc(ev.head?.role)} • ${esc(ev.head?.dept)}</div>
              <div class="head-mini-sub">${esc(ev.head?.email)}</div>
            </div>
          </div>
          ${
            ev.coHead?.name
              ? `<div class="head-mini">
                  <div class="avatar" style="background:var(--blue);color:white;">${esc(initials(ev.coHead.name))}</div>
                  <div>
                    <div class="head-mini-name">${esc(ev.coHead.name)}</div>
                    <div class="head-mini-sub">${esc(ev.coHead.role || 'Co-Head')} • ${esc(ev.coHead.dept || 'Campus')}</div>
                  </div>
                </div>`
              : ''
          }
        </div>
      </div>

      <div class="detail-section">
        <h4>Event Participation Procedure</h4>
        <ol class="step-list">
          ${(ev.procedures || [])
            .map(
              (step, idx) => `
            <li class="step-item">
              <div class="step-num">${idx + 1}</div>
              <div class="step-detail" style="color:#0f172a;">${esc(step)}</div>
            </li>`
            )
            .join('')}
        </ol>
      </div>

      <div class="detail-actions event-detail-actions">
        <div class="event-edit-actions">
          <button class="btn btn-outline btn-sm" id="detailEditEvent" ${organizerKey ? "" : "hidden"}>Edit Event</button>
          <button class="btn btn-danger btn-sm" id="detailDeleteEvent" ${organizerKey ? "" : "hidden"}>Delete</button>
        </div>
        <button class="bookmark-button" data-action="save-event" data-id="${esc(ev.id)}" aria-label="${savedEvents.has(ev.id) ? 'Remove saved event' : 'Save event'}" aria-pressed="${savedEvents.has(ev.id)}">${savedEvents.has(ev.id) ? 'Saved ✓' : 'Save +'}</button>
        <button class="btn btn-primary" id="detailRegisterEvent" ${canRegister(ev) ? "" : "disabled"}>${canRegister(ev) ? "Register for event" : esc(ev.displayStatus)}</button>
      </div>
    `;

    $('detailEditEvent').onclick = () => {
      closeModal('modalEventDetail');
      openEventForm(ev.id);
    };
    $('detailDeleteEvent').onclick = async () => {
      if (confirm(`Delete "${ev.title}" from EventEase?`)) {
        if (!await saveCatalog('events', 'delete', {id: ev.id})) return;
        closeModal('modalEventDetail');
        renderActiveTab();
        showToast('Event Deleted', `"${esc(ev.title)}" has been removed.`);
      }
    };
    $('detailRegisterEvent').onclick = () => {
      closeModal('modalEventDetail');
      openRegistrationModal(ev.id);
    };

    openModal('modalEventDetail');
  }

  function openClubDetail(clubId) {
    const club = getClubById(clubId);
    if (!club) return;
    const clubEvents = state.events.filter((e) => e.clubId === club.id);

    $('clubDetailBody').innerHTML = `
      <span class="badge ${categoryBadgeClass(club.category)}" style="margin-bottom:8px;">${esc(club.category)}</span>
      <h2 id="detailClubTitle" class="modal-title" style="margin-bottom:4px;">${esc(club.name)}</h2>
      <p style="color:#475569;margin:0 0 14px;">${esc(club.tagline)}</p>

      <div class="meta-list" style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
        <div class="meta-item"><strong>Meeting Venue:</strong> ${esc(club.venue)}</div>
        <div class="meta-item"><strong>Faculty Advisor:</strong> ${esc(club.facultyAdvisor)}</div>
        <div class="meta-item"><strong>Active Members:</strong> ${club.members || 0} students</div>
      </div>

      <div class="detail-section">
        <h4>Club Head</h4>
        <div class="head-mini">
          <div class="avatar avatar-lg">${esc(initials(club.head?.name))}</div>
          <div>
            <div class="head-mini-name">${esc(club.head?.name)} (${esc(club.head?.role)})</div>
            <div class="head-mini-sub">${esc(club.head?.dept)}</div>
            <div class="head-mini-sub">${esc(club.head?.email)}</div>
          </div>
        </div>
      </div>

      <div class="detail-section">
        <h4>Club Joining &amp; Event Procedure</h4>
        <ol class="step-list">
          ${(club.procedure || [])
            .map(
              (st, idx) => `
            <li class="step-item">
              <div class="step-num">${idx + 1}</div>
              <div class="step-detail" style="color:#0f172a;">${esc(st)}</div>
            </li>`
            )
            .join('')}
        </ol>
      </div>

      <div class="detail-section">
        <h4>Events by ${esc(club.shortName || club.name)} (${clubEvents.length})</h4>
        ${
          clubEvents.length
            ? `<div class="head-chips">${clubEvents
                .map((e) => `<button class="chip" data-club-ev="${esc(e.id)}">${esc(e.title)} (${esc(e.date)})</button>`)
                .join('')}</div>`
            : `<p class="muted">No events listed yet for this club.</p>`
        }
      </div>

      <div class="detail-actions">
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline btn-sm" id="detailEditClub" ${organizerKey ? "" : "hidden"}>Edit Club</button>
          <button class="btn btn-danger btn-sm" id="detailDeleteClub" ${organizerKey ? "" : "hidden"}>Delete Club</button>
        </div>
        <button class="btn btn-primary" id="detailAddClubEvent" ${organizerKey ? "" : "hidden"}>+ Add Event for This Club</button>
      </div>
    `;

    $('clubDetailBody')
      .querySelectorAll('[data-club-ev]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          closeModal('modalClubDetail');
          openEventDetail(btn.dataset.clubEv);
        });
      });

    $('detailEditClub').onclick = () => {
      closeModal('modalClubDetail');
      openClubForm(club.id);
    };
    $('detailDeleteClub').onclick = async () => {
      if (confirm(`Delete club "${club.name}"?`)) {
        if (!await saveCatalog('clubs', 'delete', {id: club.id})) return;
        closeModal('modalClubDetail');
        renderActiveTab();
        showToast('Club Removed', `"${esc(club.name)}" was deleted.`);
      }
    };
    $('detailAddClubEvent').onclick = () => {
      closeModal('modalClubDetail');
      openEventForm(null, club.id);
    };

    openModal('modalClubDetail');
  }

  // ==================== EMAIL VERIFICATION ====================
  function openRegistrationModal(eventId = null) {
    const ev = eventId ? getEventById(eventId) : null;
    if (eventId && (!ev || !canRegister(ev))) {
      showInvalidPopup('Registration unavailable', 'This event is full or registration is closed.');
      return;
    }
    clearInterval(otpSession?.timerId);
    otpSession = { eventId, student: null };
    renderRegStep1();
    openModal('modalRegister');
  }

  function renderRegStep1() {
    const session = otpSession;
    const ev = getEventById(session.eventId);
    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title">${ev ? 'Reserve your seat' : 'Find your passes'}</h2>
      <p class="muted">${ev ? esc(ev.title) + ' · ' + (ev.capacity - ev.filled) + ' seats available' : 'Verify your college email to recover your passes.'}</p>
      <div class="reg-stepper"><div class="reg-step-pill active">1. Details</div><div class="reg-step-pill">2. Email code</div><div class="reg-step-pill">3. QR pass</div></div>
      <form id="regDetailsForm" class="form-grid" novalidate>
        ${ev ? `<div class="form-group span-2"><label for="regName">Full name</label><input id="regName" required autocomplete="name" value="${esc(session.student?.name)}" /></div>
        <div class="form-group"><label for="regStudentId">Student ID / USN</label><input id="regStudentId" required value="${esc(session.student?.studentId)}" /></div>
        <div class="form-group"><label for="regDept">Department &amp; semester</label><input id="regDept" required placeholder="e.g. CSE · 5th semester" value="${esc(session.student?.dept)}" /></div>` : ''}
        <div class="form-group span-2"><label for="regEmail">College email address</label><input type="email" id="regEmail" autocomplete="email" required placeholder="student@college.edu.in" value="${esc(session.student?.email)}" /><small class="muted">Use your academic email. Personal email addresses are blocked.</small></div>
        <div class="form-actions span-2"><button type="button" class="btn btn-outline" data-close="modalRegister">Cancel</button><button type="submit" class="btn btn-primary" id="btnSendOtp">Send email code</button></div>
      </form>`;
    $('regDetailsForm').addEventListener('submit', async e => {
      e.preventDefault();
      const student = { email: $('regEmail').value };
      if (ev) {
        student.name = $('regName').value.trim();
        student.studentId = $('regStudentId').value.trim().toUpperCase();
        student.dept = $('regDept').value.trim();
        if (!student.name || !student.studentId || !student.dept) {
          showInvalidPopup('Incomplete details', 'Enter your name, student ID, department and semester.');
          return;
        }
      }
      const mail = validateCollegeEmail(student.email);
      if (!mail.valid) { showInvalidPopup(mail.title, mail.message); return; }
      student.email = mail.email;
      session.student = student;
      await sendOtp();
    });
  }

  async function sendOtp() {
    const session = otpSession;
    if (!state.emailReady) {
      showInvalidPopup('Email verification unavailable', 'The organizer needs to connect the email service before registrations can be verified.');
      return;
    }
    const button = $('btnSendOtp') || $('btnResendOtp');
    button.disabled = true;
    try {
      const result = await api('otp/send', {...session.student, eventId: session.eventId});
      if (otpSession !== session) return;
      clearInterval(session.timerId);
      Object.assign(session, result);
      renderRegStep2();
    } catch (error) {
      if (otpSession === session) showInvalidPopup('Unable to send email code', esc(error.message));
    } finally {
      button.disabled = false;
    }
  }

  function renderRegStep2() {
    const session = otpSession;
    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title">Check your college email</h2>
      <p class="muted">Enter the six-digit code sent to <strong>${esc(session.student.email)}</strong>.</p>
      <div class="reg-stepper"><div class="reg-step-pill done">✓ Details</div><div class="reg-step-pill active">2. Email code</div><div class="reg-step-pill">3. QR pass</div></div>
      <form id="otpForm" novalidate>
        <div class="otp-box"><label for="otpCode">Verification code</label><input id="otpCode" class="otp-code" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="000000" required />
          <div>Expires in <strong id="otpCountdown">5:00</strong> · <button type="button" class="btn-link" id="btnResendOtp">Resend code</button></div>
          <p class="muted">Check your spam folder if the email hasn’t arrived.</p>
        </div>
        <div class="form-actions"><button type="button" class="btn btn-outline" id="btnBackToStep1">Back</button><button type="submit" class="btn btn-primary" id="btnVerifyOtp">Verify code</button></div>
      </form>`;
    const countdown = () => {
      const seconds = Math.max(0, Math.ceil((session.expiresAt - Date.now()) / 1000));
      $('otpCountdown').textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
      if (seconds === 0) clearInterval(session.timerId);
    };
    countdown();
    session.timerId = setInterval(countdown, 1000);
    $('otpCode').focus();
    $('otpCode').addEventListener('input', e => e.target.value = e.target.value.replace(/\D/g, ''));
    $('btnResendOtp').onclick = sendOtp;
    $('btnBackToStep1').onclick = () => { clearInterval(session.timerId); renderRegStep1(); };
    $('otpForm').onsubmit = async e => {
      e.preventDefault();
      const code = $('otpCode').value;
      if (!/^\d{6}$/.test(code)) { showInvalidPopup('Invalid code', 'Enter all six digits from your email.'); return; }
      const verify = $('btnVerifyOtp');
      verify.disabled = true;
      $('btnResendOtp').disabled = true;
      try {
        const result = await api('otp/verify', {challengeId: session.challengeId, code});
        await refreshState();
        if (otpSession !== session) return;
        clearInterval(session.timerId);
        if (result.ticket) completeRegistration(result.ticket);
        else { closeModal('modalRegister'); switchTab('tickets'); showToast('Email verified', 'Your passes are ready to view.'); }
      } catch (error) {
        if (otpSession === session) showInvalidPopup('Verification unsuccessful', esc(error.message));
      } finally {
        verify.disabled = false;
        const resend = $('btnResendOtp');
        if (resend) resend.disabled = false;
      }
    };
  }

  function completeRegistration(ticket) {
    const ev = getEventById(ticket.eventId);
    const qrSvg = window.EVENTEASE_QR.renderSVG(buildTicketQRPayload(ticket), 172, '#25213B', '#FFFFFF');
    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title">Your seat is confirmed!</h2>
      <p class="muted">Email verified · Seat #${ticket.seat} · ${esc(ev?.title)}</p>
      <div class="confirmation-pass">${qrSvg}<strong>${esc(ticket.ticketId)}</strong><span>${esc(ev?.venue)} · ${esc(formatDateParts(ev?.date || '').full)}</span></div>
      <div class="form-actions"><button class="btn btn-outline" id="regViewMyTickets">My passes</button><button class="btn btn-primary" id="regDownloadPng">Download QR pass</button></div>`;
    $('regDownloadPng').onclick = () => downloadTicketPNG(ticket.ticketId);
    $('regViewMyTickets').onclick = () => { closeModal('modalRegister'); switchTab('tickets'); };
  }

  // Draw crisp downloadable PNG ticket using HTML5 Canvas + EVENTEASE_QR
  function downloadTicketPNG(ticketId) {
    const ticket = state.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket) return;
    const ev = getEventById(ticket.eventId);
    const club = ev ? getClubById(ev.clubId) : null;
    const dt = ev ? formatDateParts(ev.date) : { full: 'TBD' };

    const canvas = document.createElement('canvas');
    canvas.width = 820;
    canvas.height = 380;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#25213B';
    ctx.fillRect(0, 0, canvas.width, 64);
    ctx.fillStyle = '#D9FA73';
    ctx.fillRect(0, 64, canvas.width, 3);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 19px Segoe UI, sans-serif';
    ctx.fillText('EVENTEASE — OFFICIAL EVENT E-PASS', 26, 39);

    ctx.fillStyle = '#D9FA73';
    ctx.font = 'bold 14px Segoe UI, sans-serif';
    ctx.fillText('✓ EMAIL VERIFIED', 650, 38);

    ctx.fillStyle = '#25213B';
    ctx.font = 'bold 21px Georgia, serif';
    const title = ev ? ev.title : 'Campus Event';
    ctx.fillText(title, 26, 108, 505);

    ctx.fillStyle = '#5845CB';
    ctx.font = '600 14px Segoe UI, sans-serif';
    ctx.fillText(club ? club.name : 'EventEase', 26, 134, 505);

    const drawField = (label, val, x, y, width = 495) => {
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.fillText(label.toUpperCase(), x, y);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px Segoe UI, sans-serif';
      ctx.fillText(String(val || ''), x, y + 20, width);
    };

    drawField('Attendee', ticket.studentName, 26, 172, 240);
    drawField('Student ID', ticket.studentId, 280, 172, 245);
    drawField('Date & Time', `${dt.full} (${ev ? ev.time : ''})`, 26, 232);
    drawField('Venue', ev ? ev.venue : 'Campus Venue', 26, 290);

    ctx.strokeStyle = '#CBD5E1';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(550, 82);
    ctx.lineTo(550, 360);
    ctx.stroke();
    ctx.setLineDash([]);

    window.EVENTEASE_QR.drawToCanvas(ctx, buildTicketQRPayload(ticket), 590, 92, 190, '#25213B', '#FFFFFF');

    ctx.fillStyle = '#25213B';
    ctx.font = 'bold 15px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ticket.ticketId, 685, 306, 245);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.fillText('Seat #' + ticket.seat + ' · Scan at venue gate', 685, 331, 245);

    const link = document.createElement('a');
    link.download = `${ticket.ticketId}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    showToast('Ticket Downloaded', `Saved <strong>${esc(ticket.ticketId)}.png</strong>.`);
  }

  // ==================== ADD / EDIT EVENT FORM ====================
  function openEventForm(eventId = null, preselectClubId = null) {
    const clubSel = $('evtClub');
    clubSel.innerHTML = state.clubs.map((c) => `<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');

    const ev = eventId ? getEventById(eventId) : null;
    $('eventFormTitle').textContent = ev ? 'Edit Campus Event' : 'Add New Campus Event';
    $('evtFormId').value = ev ? ev.id : '';
    $('evtTitle').value = ev ? ev.title : '';
    $('evtClub').value = ev ? ev.clubId : preselectClubId || (state.clubs[0]?.id || '');
    $('evtCategory').value = ev ? ev.category : 'IDT & Innovation';
    $('evtDate').value = ev ? ev.date : new Date().toISOString().slice(0, 10);
    $('evtTime').value = ev ? ev.time : '10:00 AM – 04:00 PM';
    $('evtVenue').value = ev ? ev.venue : 'Main Auditorium';
    $('evtCapacity').value = ev ? ev.capacity : 60;
    $('evtStatus').value = ev ? ev.status : 'Open';
    $('evtDesc').value = ev ? ev.description : '';
    $('evtHeadName').value = ev?.head?.name || '';
    $('evtHeadRole').value = ev?.head?.role || 'Event Head';
    $('evtHeadDept').value = ev?.head?.dept || '';
    $('evtHeadEmail').value = ev?.head?.email || '';
    $('evtProcedures').value = ev ? (ev.procedures || []).join('\n') : '';

    openModal('modalEventForm');
  }

  async function handleEventFormSubmit(e) {
    e.preventDefault();
    const mailCheck = validateCollegeEmail($('evtHeadEmail').value);
    if (!mailCheck.valid) {
      showInvalidPopup(mailCheck.title, mailCheck.message);
      return;
    }

    const id = $('evtFormId').value.trim();
    const procedures = $('evtProcedures')
      .value.split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      id: id || 'evt-' + crypto.randomUUID(),
      title: $('evtTitle').value.trim(),
      clubId: $('evtClub').value,
      category: $('evtCategory').value,
      date: $('evtDate').value,
      time: $('evtTime').value.trim(),
      venue: $('evtVenue').value.trim(),
      capacity: Number($('evtCapacity').value) || 60,
      status: $('evtStatus').value,
      description: $('evtDesc').value.trim(),
      head: {
        name: $('evtHeadName').value.trim(),
        role: $('evtHeadRole').value.trim(),
        dept: $('evtHeadDept').value.trim(),
        email: mailCheck.email,
      },
      procedures: procedures.length ? procedures : ['Register with OTP verification and present QR pass at venue.'],
    };

    if (id) payload.coHead = getEventById(id)?.coHead;
    if (!await saveCatalog('events', 'save', payload)) return;
    showToast('Event saved', esc(payload.title));
    closeModal('modalEventForm');
    switchTab('events');
  }

  // ==================== ADD / EDIT CLUB FORM ====================
  function openClubForm(clubId = null) {
    const club = clubId ? getClubById(clubId) : null;
    $('clubFormTitle').textContent = club ? 'Edit Campus Club' : 'Add New Campus Club';
    $('clubFormId').value = club ? club.id : '';
    $('clubName').value = club ? club.name : '';
    $('clubShortName').value = club ? club.shortName : '';
    $('clubCategory').value = club ? club.category : 'Technical';
    $('clubMembers').value = club ? club.members : 45;
    $('clubVenue').value = club ? club.venue : 'CSE Seminar Hall, Block C';
    $('clubAdvisor').value = club ? club.facultyAdvisor : '';
    $('clubTagline').value = club ? club.tagline : '';
    $('clubHeadName').value = club?.head?.name || '';
    $('clubHeadRole').value = club?.head?.role || 'Club President';
    $('clubHeadDept').value = club?.head?.dept || '';
    $('clubHeadEmail').value = club?.head?.email || '';
    $('clubProcedure').value = club ? (club.procedure || []).join('\n') : '';

    openModal('modalClubForm');
  }

  async function handleClubFormSubmit(e) {
    e.preventDefault();
    const mailCheck = validateCollegeEmail($('clubHeadEmail').value);
    if (!mailCheck.valid) {
      showInvalidPopup(mailCheck.title, mailCheck.message);
      return;
    }

    const id = $('clubFormId').value.trim();
    const procedure = $('clubProcedure')
      .value.split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const payload = {
      id: id || 'club-' + crypto.randomUUID(),
      name: $('clubName').value.trim(),
      shortName: $('clubShortName').value.trim(),
      category: $('clubCategory').value,
      members: Number($('clubMembers').value),
      venue: $('clubVenue').value.trim(),
      facultyAdvisor: $('clubAdvisor').value.trim(),
      tagline: $('clubTagline').value.trim(),
      founded: '2026',
      head: {
        name: $('clubHeadName').value.trim(),
        role: $('clubHeadRole').value.trim(),
        dept: $('clubHeadDept').value.trim(),
        email: mailCheck.email,
      },
      procedure: procedure.length ? procedure : ['Sign up on EventEase with OTP verification.'],
    };

    if (!await saveCatalog('clubs', 'save', payload)) return;
    showToast('Club saved', esc(payload.name));
    closeModal('modalClubForm');
    switchTab('clubs');
  }

  // ==================== QR TICKET GATE VERIFIER ====================
  function openScannerModal() {
    $('scannerInput').value = '';
    $('scannerResult').innerHTML = '';
    openModal('modalScanner');
  }

  async function verifyScannedInput() {
    const raw = $('scannerInput').value.trim();
    const result = $('scannerResult');
    const ticketId = (raw.match(/TKT:([A-Z0-9-]+)/i)?.[1] || raw).toUpperCase();
    try {
      const {ticket} = await api('ticket/lookup', {ticketId});
      if (ticket.checkedIn) {
        result.innerHTML = '<div class="scan-alert warn">This pass has already been checked in.</div>';
        return;
      }
      result.innerHTML = `<div class="scan-alert valid"><strong>Verified pass</strong><p>${esc(ticket.studentName)} · ${esc(ticket.studentId)} · ${esc(getEventById(ticket.eventId)?.title)}</p><button class="btn btn-primary" id="btnConfirmCheckIn">Confirm check-in</button></div>`;
      $('btnConfirmCheckIn').onclick = async () => {
        try {
          await api('ticket/check-in', {ticketId});
          await refreshState();
          result.innerHTML = '<div class="scan-alert valid">Check-in confirmed.</div>';
        } catch (error) { result.innerHTML = `<div class="scan-alert invalid">${esc(error.message)}</div>`; }
      };
    } catch (error) { result.innerHTML = `<div class="scan-alert invalid">${esc(error.message)}</div>`; }
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    $('mobileMore').addEventListener('click', () => {
      const open = $('secondaryNav').classList.toggle('open');
      $('mobileMore').setAttribute('aria-expanded', String(open));
    });
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('brandHome').addEventListener('click', (e) => {
      e.preventDefault();
      switchTab('events');
    });

    $('heroLiveSeatsBtn').addEventListener('click', () => switchTab('seats'));
    $('heroStatSeatsCard').addEventListener('click', () => switchTab('seats'));
    $('btnAddEvent').addEventListener('click', () => openEventForm());
    $('btnAddClub').addEventListener('click', () => openClubForm());
    $('btnAddClubInline').addEventListener('click', () => openClubForm());
    $('btnOrganizer').onclick = () => {
      if (organizerKey) {
        organizerKey = '';
        sessionStorage.removeItem('eventease_organizer');
        renderActiveTab();
      } else openModal('modalOrganizer');
    };
    $('organizerForm').onsubmit = async e => {
      e.preventDefault();
      organizerKey = $('organizerKey').value;
      try {
        await api('organizer', {});
        sessionStorage.setItem('eventease_organizer', organizerKey);
        closeModal('modalOrganizer');
        $('organizerKey').value = '';
        renderActiveTab();
      } catch (error) {
        organizerKey = '';
        showInvalidPopup('Organizer access denied', esc(error.message));
      }
    };
    $('btnOpenScanner').addEventListener('click', () => openScannerModal());
    $('btnRecoverTickets').addEventListener('click', () => openRegistrationModal());
    $('btnVerifyTicket').addEventListener('click', verifyScannedInput);

    // Search & Filters
    $('eventSearch').addEventListener('input', () => {
      if (!isEventBoard()) switchTab('events', {preserveSearch: true});
      else renderEvents();
    });
    $('clearEventFilters').addEventListener('click', () => {
      resetEventFilters();
      renderEvents();
    });
    $('eventClubFilter').addEventListener('change', renderEvents);
    $('eventStatusFilter').addEventListener('change', renderEvents);
    $('eventSort').addEventListener('change', renderEvents);
    $('clubSearch').addEventListener('input', renderClubs);
    $('headSearch').addEventListener('input', renderHeads);
    $('seatsSearch').addEventListener('input', renderLiveSeats);
    $('seatsEventFilter').addEventListener('change', renderLiveSeats);

    $('eventCategoryPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      selectCategory(btn.dataset.category);
      renderEvents();
    });

    // Delegated card actions
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.workspace-sidebar')) closeMobileMenu();
      const closeBtn = e.target.closest('[data-close]');
      if (closeBtn) {
        closeModal(closeBtn.dataset.close);
        return;
      }

      if (e.target.classList.contains('modal-backdrop')) {
        closeModal(e.target.id);
        return;
      }

      const actEl = e.target.closest('[data-action]');
      if (!actEl) return;
      const action = actEl.dataset.action;
      const id = actEl.dataset.id;

      if (action === 'save-event') {
        const saved = !savedEvents.has(id);
        if (saved) savedEvents.add(id);
        else savedEvents.delete(id);
        try { localStorage.setItem('eventease_saved_events', JSON.stringify([...savedEvents])); } catch (_) {}
        updateSavedCount();
        $('boardMessage').textContent = saved ? 'Event saved to your board.' : 'Event removed from your board.';
        if (activeTab === 'saved') {
          renderEvents();
          if (!$('modalEventDetail').classList.contains('open')) {
            const next = $('eventsGrid').querySelector('[data-action="save-event"], [data-action="discover-events"], [data-action="clear-event-filters"]');
            next?.focus({preventScroll: true});
          }
        }
        document.querySelectorAll('[data-action="save-event"]').forEach(button => {
          if (button.dataset.id !== id) return;
          button.setAttribute('aria-pressed', String(saved));
          button.setAttribute('aria-label', saved ? 'Remove saved event' : 'Save event');
          button.textContent = saved ? 'Saved ✓' : 'Save +';
        });
      } else if (action === 'discover-events') switchTab('events');
      else if (action === 'clear-event-filters') {
        resetEventFilters();
        renderEvents();
      } else if (action === 'view-roster') openRoster(id);
      else if (action === 'view-event') openEventDetail(id);
      else if (action === 'view-event-seats') {
        switchTab('seats');
        $('seatsEventFilter').value = id;
        renderLiveSeats();
      } else if (action === 'edit-event') openEventForm(id);
      else if (action === 'register-event') openRegistrationModal(id);
      else if (action === 'view-club') openClubDetail(id);
      else if (action === 'edit-club') openClubForm(id);
      else if (action === 'download-ticket') downloadTicketPNG(id);
      else if (action === 'test-scan-ticket') openScannerModal(id);
    });

    $('eventForm').addEventListener('submit', handleEventFormSubmit);
    $('clubForm').addEventListener('submit', handleClubFormSubmit);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        if ($('secondaryNav').classList.contains('open')) { closeMobileMenu(); return; }
        if ($('modalAlert').classList.contains('open')) { closeModal('modalAlert'); return; }
      const openModals = Array.from(document.querySelectorAll('.modal-backdrop.open'));
        if (openModals.length) {
          closeModal(openModals[openModals.length - 1].id);
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    refreshState();
    setInterval(refreshState, 10000);
    window.addEventListener("focus", refreshState);
  });
})();
