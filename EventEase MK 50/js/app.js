/**
 * EventEase - Application Controller
 * Events, Clubs, Event Heads, Procedures, Live Seat Stats, Strict Registered OTP & QR Tickets.
 */
(function () {
  'use strict';

  let state = window.EVENTEASE_DATA.loadState();
  let activeTab = 'events';
  let activeCategory = 'all';
  let otpSession = null; // { eventId, student, channel: 'mobile', confirmationResult, expiresAt, timerId }
  let activeRecaptchaVerifier = null;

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
    if (status === 'Filling Fast') return 'badge-status-fast';
    return 'badge-status-upcoming';
  }

  function getClubById(clubId) {
    return state.clubs.find((c) => c.id === clubId) || null;
  }

  function getEventById(eventId) {
    return state.events.find((e) => e.id === eventId) || null;
  }

  function getEventTickets(eventId) {
    return state.tickets.filter((t) => t.eventId === eventId);
  }

  function getEventFilledCount(eventId) {
    return getEventTickets(eventId).length;
  }

  function buildTicketQRPayload(ticket) {
    return `EVTEASE|TKT:${ticket.ticketId}|EVT:${ticket.eventId}|ID:${ticket.studentId}|OTP:${ticket.otpVerified ? 'OK' : 'NO'}`;
  }

  // ==================== VALIDATION HELPERS ====================
  function normalizeMobile(raw) {
    let cleaned = String(raw || '').trim().replace(/[\s()-]/g, '');
    if (cleaned.startsWith('+91')) cleaned = cleaned.slice(3);
    else if (cleaned.length === 12 && cleaned.startsWith('91')) cleaned = cleaned.slice(2);
    return cleaned;
  }

  function validateMobileNumber(raw) {
    const original = String(raw || '').trim();
    const norm = normalizeMobile(original);
    if (!/^\d{10}$/.test(norm)) {
      return {
        valid: false,
        title: 'Invalid Mobile Number',
        message: `Mobile number must be an exact <strong>10-digit number</strong> (without letters or extra digits). You entered: <code>${esc(original || 'empty')}</code>.`,
      };
    }
    if (!/^[6-9]\d{9}$/.test(norm)) {
      return {
        valid: false,
        title: 'Invalid 10-Digit Mobile Number',
        message: `<strong>${esc(norm)}</strong> is not a valid 10-digit mobile number. Valid mobile numbers must start with digits <strong>6, 7, 8, or 9</strong>.`,
      };
    }
    if (/^(\d)\1{9}$/.test(norm)) {
      return {
        valid: false,
        title: 'Invalid Mobile Number',
        message: `<strong>${esc(norm)}</strong> cannot be a repeated dummy digit sequence. Please enter a real registered 10-digit mobile number.`,
      };
    }
    return { valid: true, mobile: norm };
  }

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
    if (!/\.(edu\.in|edu|ac\.in)$/i.test(domain)) {
      return {
        valid: false,
        title: 'Unrecognized College Email Domain',
        message: `<strong>${esc(email)}</strong> is not an academic college email domain. Please enter a valid college email ending with <code>.edu.in</code>, <code>.edu</code>, or <code>.ac.in</code>.`,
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
    if (id === 'modalRegister' && otpSession && otpSession.timerId) {
      clearInterval(otpSession.timerId);
    }
  }

  function switchTab(tabName) {
    activeTab = tabName;
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-panel').forEach((panel) => {
      panel.classList.toggle('active', panel.id === 'tab-' + tabName);
    });
    renderActiveTab();
  }

  function getGlobalSeatStats() {
    let totalCapacity = 0;
    let totalFilled = 0;
    let totalCheckedIn = 0;
    state.events.forEach((ev) => {
      totalCapacity += Number(ev.capacity) || 0;
      const evTickets = getEventTickets(ev.id);
      totalFilled += evTickets.length;
      totalCheckedIn += evTickets.filter((t) => t.checkedIn).length;
    });
    const remaining = Math.max(0, totalCapacity - totalFilled);
    const pct = totalCapacity > 0 ? Math.round((totalFilled / totalCapacity) * 100) : 0;
    return { totalCapacity, totalFilled, remaining, pct, totalCheckedIn };
  }

  function updateCounters() {
    updateSmsStatusBadge();
    const seatStats = getGlobalSeatStats();
    $('countEvents').textContent = state.events.length;
    $('countClubs').textContent = state.clubs.length;
    $('countSeatsTab').textContent = `${seatStats.totalFilled}/${seatStats.totalCapacity}`;
    $('countTickets').textContent = state.tickets.length;

    $('statEvents').textContent = state.events.length;
    $('statClubs').textContent = state.clubs.length;
    $('statSeatsFilled').textContent = `${seatStats.totalFilled} / ${seatStats.totalCapacity}`;
    $('statSeatsPct').textContent = `Live Seats Filled (${seatStats.pct}%)`;
    $('statTickets').textContent = state.tickets.length;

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
    if (activeTab === 'events') renderEvents();
    else if (activeTab === 'clubs') renderClubs();
    else if (activeTab === 'heads') renderHeads();
    else if (activeTab === 'procedures') renderProcedures();
    else if (activeTab === 'seats') renderLiveSeats();
    else if (activeTab === 'tickets') renderTickets();
  }

  // ==================== RENDER: EVENTS ====================
  function renderEvents() {
    const query = ($('eventSearch').value || '').trim().toLowerCase();
    const clubFilter = $('eventClubFilter').value;
    const statusFilter = $('eventStatusFilter').value;

    const filtered = state.events.filter((ev) => {
      if (activeCategory !== 'all' && ev.category !== activeCategory) return false;
      if (clubFilter !== 'all' && ev.clubId !== clubFilter) return false;
      if (statusFilter !== 'all' && ev.status !== statusFilter) return false;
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

    const grid = $('eventsGrid');
    if (!filtered.length) {
      grid.innerHTML = `
        <div class="empty-state">
          <h3>No matching events found</h3>
          <p>Try clearing filters or click <strong>+ Add Event</strong> to publish a new college or club event.</p>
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
        const pct = Math.min(100, Math.round((filled / cap) * 100));
        return `
          <article class="card">
            <div class="card-top-bar">
              <span class="badge ${categoryBadgeClass(ev.category)}">${esc(ev.category)}</span>
              <span class="badge ${statusBadgeClass(ev.status)}">${esc(ev.status)}</span>
            </div>
            <div class="card-body">
              <div class="event-header-flex">
                <div class="date-box" aria-label="Date ${esc(dt.full)}">
                  <div class="date-box-month">${esc(dt.month)}</div>
                  <div class="date-box-day">${esc(dt.day)}</div>
                </div>
                <div>
                  <h3 class="card-title" data-action="view-event" data-id="${esc(ev.id)}">${esc(ev.title)}</h3>
                  <div class="card-club-label">${esc(club ? club.name : 'Campus Central')}</div>
                </div>
              </div>
              <p class="card-desc">${esc(ev.description)}</p>
              <div class="meta-list">
                <div class="meta-item">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/></svg>
                  <span>${esc(dt.full)} • ${esc(ev.time)}</span>
                </div>
                <div class="meta-item">
                  <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  <span>${esc(ev.venue)}</span>
                </div>
              </div>
              <div class="seat-bar-wrap">
                <div class="seat-bar-label">
                  <span>Live seats: <strong>${filled} / ${cap}</strong> (${left} left)</span>
                  <button type="button" class="btn-link" style="font-size:0.75rem;" data-action="view-event-seats" data-id="${esc(ev.id)}">View Details &rarr;</button>
                </div>
                <div class="seat-bar"><div class="seat-bar-fill" style="width:${pct}%"></div></div>
              </div>
              <div class="head-mini">
                <div class="avatar">${esc(initials(ev.head?.name))}</div>
                <div>
                  <div class="head-mini-name">${esc(ev.head?.name)} <span style="font-weight:500;color:#64748b">• Event Head</span></div>
                  <div class="head-mini-sub">${esc(ev.head?.dept)} • ${esc((ev.procedures || []).length)} procedure steps</div>
                </div>
              </div>
            </div>
            <div class="card-footer">
              <div class="card-footer-left">
                <button class="btn btn-outline btn-sm" data-action="view-event" data-id="${esc(ev.id)}">Details &amp; SOP</button>
                <button class="btn btn-outline btn-sm" data-action="edit-event" data-id="${esc(ev.id)}" title="Edit Event">Edit</button>
              </div>
              <button class="btn btn-primary btn-sm" data-action="register-event" data-id="${esc(ev.id)}">Register &amp; QR</button>
            </div>
          </article>
        `;
      })
      .join('');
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
      grid.innerHTML = `<div class="empty-state"><h3>No matching clubs found</h3><p>Click <strong>+ Add New Club</strong> to register a club.</p></div>`;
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
              <button class="btn btn-outline btn-sm" data-action="edit-club" data-id="${esc(club.id)}">Edit Club</button>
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
          phone: person.phone || 'On Request',
          email: person.email || 'events@college.edu.in',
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
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.127.96.361 1.903.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.907.339 1.85.573 2.81.7A2 2 0 0 1 22 16.92z"/></svg>
            <span>${esc(l.phone)}</span>
          </div>
          <div class="meta-item">
            <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/></svg>
            <span>${esc(l.email)}</span>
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
    const stats = getGlobalSeatStats();
    $('liveSeatsKpi').innerHTML = `
      <div class="live-kpi-card">
        <div class="live-kpi-val">${stats.totalFilled} <span style="font-size:0.95rem;color:#64748b;">/ ${stats.totalCapacity}</span></div>
        <div class="live-kpi-lbl">Total Seats Filled Across Campus</div>
      </div>
      <div class="live-kpi-card">
        <div class="live-kpi-val" style="color:var(--emerald);">${stats.remaining}</div>
        <div class="live-kpi-lbl">Available Seats Remaining</div>
      </div>
      <div class="live-kpi-card">
        <div class="live-kpi-val" style="color:var(--blue);">${stats.pct}%</div>
        <div class="live-kpi-lbl">Live Overall Occupancy</div>
      </div>
      <div class="live-kpi-card">
        <div class="live-kpi-val">${stats.totalCheckedIn}</div>
        <div class="live-kpi-lbl">Attendees Checked In at Gate</div>
      </div>
    `;

    const query = ($('seatsSearch').value || '').trim().toLowerCase();
    const evtFilter = $('seatsEventFilter').value;

    const eventsToShow = state.events.filter((ev) => evtFilter === 'all' || ev.id === evtFilter);
    const listEl = $('liveSeatsList');

    if (!eventsToShow.length) {
      listEl.innerHTML = `<div class="empty-state"><h3>No events match your filter</h3></div>`;
      return;
    }

    listEl.innerHTML = eventsToShow
      .map((ev) => {
        const club = getClubById(ev.clubId);
        const dt = formatDateParts(ev.date);
        const allTickets = getEventTickets(ev.id);
        const cap = Math.max(1, Number(ev.capacity) || 1);
        const filled = allTickets.length;
        const left = Math.max(0, cap - filled);
        const pct = Math.min(100, Math.round((filled / cap) * 100));
        const checkedIn = allTickets.filter((t) => t.checkedIn).length;

        const matchingTickets = allTickets.filter((t) => {
          if (!query) return true;
          return [t.studentName, t.studentId, t.dept, t.mobile, t.email, t.ticketId, ev.title]
            .join(' ')
            .toLowerCase()
            .includes(query);
        });

        return `
          <article class="live-seat-card">
            <div class="live-seat-card-head">
              <div>
                <h3 style="margin:0 0 3px;font-size:1.05rem;color:var(--navy);">${esc(ev.title)}</h3>
                <div class="muted" style="font-size:0.81rem;">
                  ${esc(club ? club.name : 'Campus')} • ${esc(dt.full)} • ${esc(ev.venue)}
                </div>
              </div>
              <div class="live-seat-metrics">
                <span class="seat-pill-stat">${filled} / ${cap} Filled (${pct}%)</span>
                <span class="seat-pill-stat seat-pill-avail">${left} Available</span>
                <span class="seat-pill-stat" style="background:var(--gold-tint);color:var(--gold-dark);">${checkedIn} Checked In</span>
                <button type="button" class="btn btn-primary btn-sm" data-action="register-event" data-id="${esc(ev.id)}">+ Book Seat</button>
              </div>
            </div>
            <div style="padding:12px 20px 6px;">
              <div class="seat-bar"><div class="seat-bar-fill" style="width:${pct}%"></div></div>
            </div>
            <div class="attendee-table-wrap">
              ${
                matchingTickets.length
                  ? `<table class="attendee-table">
                      <thead>
                        <tr>
                          <th>Seat #</th>
                          <th>Student Name &amp; ID</th>
                          <th>Branch &amp; Sem</th>
                          <th>Registered Mobile</th>
                          <th>College Email</th>
                          <th>Ticket ID &amp; OTP</th>
                          <th>Gate Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        ${matchingTickets
                          .map((t, idx) => {
                            const seatIdx = allTickets.indexOf(t) + 1;
                            return `
                              <tr>
                                <td><span class="seat-num-badge">#${String(seatIdx).padStart(2, '0')}</span></td>
                                <td><strong>${esc(t.studentName)}</strong><br><span style="font-size:0.75rem;color:#64748b;">${esc(t.studentId)}</span></td>
                                <td>${esc(t.dept)}</td>
                                <td><code>${esc(t.mobile)}</code></td>
                                <td>${esc(t.email)}</td>
                                <td>
                                  <code style="font-weight:700;color:var(--navy);">${esc(t.ticketId)}</code><br>
                                  <span style="font-size:0.72rem;color:var(--emerald);font-weight:600;">&#10003; OTP (${esc(t.otpChannel || 'mobile')})</span>
                                </td>
                                <td>
                                  <span class="badge ${t.checkedIn ? 'badge-status-fast' : 'badge-status-open'}">
                                    ${t.checkedIn ? 'Checked In' : 'Reserved / Valid'}
                                  </span>
                                </td>
                              </tr>`;
                          })
                          .join('')}
                      </tbody>
                    </table>`
                  : `<div style="padding:16px 20px;font-size:0.85rem;color:#64748b;">${
                      query ? 'No attendees match your search query for this event.' : 'No seats filled yet for this event.'
                    }</div>`
              }
            </div>
          </article>
        `;
      })
      .join('');
  }

  // ==================== RENDER: MY TICKETS ====================
  function renderTickets() {
    const list = $('ticketsList');
    if (!state.tickets.length) {
      list.innerHTML = `
        <div class="empty-state">
          <h3>No event passes yet</h3>
          <p>Browse <strong>Events</strong>, register with your 10-digit mobile + college email OTP verification, and your QR ticket will appear here.</p>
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
        const qrSvg = window.EVENTEASE_QR.renderSVG(payload, 140, '#1A2B45', '#FFFFFF');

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
                <button class="btn btn-outline btn-sm" data-action="test-scan-ticket" data-id="${esc(t.ticketId)}">Test Gate Scan</button>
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

  // ==================== REGISTERED DIRECTORY MODAL ====================
  function openDirectoryModal(onSelectCallback = null) {
    const rows = state.registeredStudents
      .map(
        (s) => `
      <tr>
        <td><strong>${esc(s.name)}</strong><br><span style="font-size:0.74rem;color:#64748b;">${esc(s.studentId)} • ${esc(s.dept)}</span></td>
        <td><code>${esc(s.mobile)}</code></td>
        <td>${esc(s.email)}</td>
        <td>
          ${
            onSelectCallback
              ? `<button type="button" class="btn btn-primary btn-sm" data-pick-student="${esc(s.mobile)}">Use Contact</button>`
              : `<span class="badge badge-status-open">Verified</span>`
          }
        </td>
      </tr>`
      )
      .join('');

    $('directoryBody').innerHTML = `
      <div class="attendee-table-wrap" style="border:1px solid var(--border);border-radius:12px;margin-bottom:16px;max-height:270px;overflow-y:auto;">
        <table class="attendee-table">
          <thead>
            <tr>
              <th>Student</th>
              <th>Registered 10-Digit Mobile</th>
              <th>College Email ID</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>

      <div style="background:var(--surface-soft);border:1px solid var(--border);border-radius:12px;padding:14px 16px;">
        <div style="font-size:0.84rem;font-weight:700;color:var(--navy);margin-bottom:10px;">+ Enroll New Student Mobile &amp; College Email</div>
        <form id="dirEnrollForm" class="form-grid">
          <div class="form-group">
            <label for="dirName">Student Name *</label>
            <input type="text" id="dirName" required placeholder="e.g., Kavya Rao" />
          </div>
          <div class="form-group">
            <label for="dirId">Student ID *</label>
            <input type="text" id="dirId" required placeholder="e.g., CS24099" style="text-transform:uppercase;" />
          </div>
          <div class="form-group">
            <label for="dirDept">Branch &amp; Sem *</label>
            <input type="text" id="dirDept" required placeholder="e.g., CSE • 5th Sem" />
          </div>
          <div class="form-group">
            <label for="dirMobile">10-Digit Mobile Number *</label>
            <input type="text" id="dirMobile" required placeholder="e.g., 9845098450" />
          </div>
          <div class="form-group span-2">
            <label for="dirEmail">Official College Email ID (No Gmail) *</label>
            <input type="email" id="dirEmail" required placeholder="e.g., kavya.cs24@college.edu.in" />
          </div>
          <div class="form-actions span-2">
            <button type="submit" class="btn btn-primary btn-sm">Add to Registered Directory</button>
          </div>
        </form>
      </div>
    `;

    if (onSelectCallback) {
      $('directoryBody')
        .querySelectorAll('[data-pick-student]')
        .forEach((btn) => {
          btn.addEventListener('click', () => {
            const stu = state.registeredStudents.find((x) => x.mobile === btn.dataset.pickStudent);
            if (stu) {
              closeModal('modalDirectory');
              onSelectCallback(stu);
            }
          });
        });
    }

    $('dirEnrollForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const mobCheck = validateMobileNumber($('dirMobile').value);
      if (!mobCheck.valid) {
        showInvalidPopup(mobCheck.title, mobCheck.message);
        return;
      }
      const mailCheck = validateCollegeEmail($('dirEmail').value);
      if (!mailCheck.valid) {
        showInvalidPopup(mailCheck.title, mailCheck.message);
        return;
      }

      const newStu = {
        studentId: $('dirId').value.trim().toUpperCase(),
        name: $('dirName').value.trim(),
        dept: $('dirDept').value.trim(),
        mobile: mobCheck.mobile,
        email: mailCheck.email,
      };

      const exists = state.registeredStudents.some(
        (s) => s.mobile === newStu.mobile || s.email.toLowerCase() === newStu.email
      );
      if (exists) {
        showInvalidPopup('Already Registered', `Mobile <strong>${esc(newStu.mobile)}</strong> or email <strong>${esc(newStu.email)}</strong> is already in the Campus Directory.`);
        return;
      }

      state.registeredStudents.unshift(newStu);
      window.EVENTEASE_DATA.saveState(state);
      showToast('Contact Registered', `${esc(newStu.name)} (${esc(newStu.mobile)}) added to Campus Directory.`);
      if (onSelectCallback) {
        closeModal('modalDirectory');
        onSelectCallback(newStu);
      } else {
        openDirectoryModal(null);
      }
    });

    openModal('modalDirectory');
  }

  // ==================== DETAIL MODALS ====================
  function openEventDetail(eventId) {
    const ev = getEventById(eventId);
    if (!ev) return;
    const club = getClubById(ev.clubId);
    const dt = formatDateParts(ev.date);
    const evTickets = getEventTickets(ev.id);
    const cap = Math.max(1, Number(ev.capacity) || 1);
    const filled = evTickets.length;
    const left = Math.max(0, cap - filled);
    const pct = Math.min(100, Math.round((filled / cap) * 100));

    $('eventDetailBody').innerHTML = `
      <div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px;">
        <span class="badge ${categoryBadgeClass(ev.category)}">${esc(ev.category)}</span>
        <span class="badge ${statusBadgeClass(ev.status)}">${esc(ev.status)}</span>
      </div>
      <h2 id="detailEventTitle" class="modal-title" style="margin-bottom:4px;">${esc(ev.title)}</h2>
      <div class="card-club-label" style="margin-bottom:12px;">Hosted by ${esc(club ? club.name : 'Campus')}</div>
      <p style="color:#334155;font-size:0.94rem;margin:0 0 14px;">${esc(ev.description)}</p>

      <div class="meta-list" style="background:#f8fafc;padding:12px 14px;border-radius:10px;border:1px solid #e2e8f0;">
        <div class="meta-item"><strong>Date &amp; Time:</strong> ${esc(dt.full)} (${esc(ev.time)})</div>
        <div class="meta-item"><strong>Campus Venue:</strong> ${esc(ev.venue)}</div>
        <div class="meta-item"><strong>Live Seat Telemetry:</strong> <strong>${filled} / ${cap}</strong> seats filled (${pct}%) • <span style="color:var(--emerald);font-weight:600;">${left} available</span></div>
      </div>

      <div class="detail-section">
        <h4>Live Filled Seats &amp; Attendee Details (${filled})</h4>
        ${
          evTickets.length
            ? `<div class="attendee-table-wrap" style="border:1px solid var(--border);border-radius:10px;max-height:210px;overflow-y:auto;">
                <table class="attendee-table">
                  <thead>
                    <tr>
                      <th>Seat</th>
                      <th>Name &amp; ID</th>
                      <th>Mobile &amp; Email</th>
                      <th>Ticket</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${evTickets
                      .map(
                        (t, i) => `
                      <tr>
                        <td><span class="seat-num-badge">#${String(i + 1).padStart(2, '0')}</span></td>
                        <td><strong>${esc(t.studentName)}</strong><br><span style="font-size:0.74rem;color:#64748b;">${esc(t.studentId)} • ${esc(t.dept)}</span></td>
                        <td><code>${esc(t.mobile)}</code><br><span style="font-size:0.74rem;color:#64748b;">${esc(t.email)}</span></td>
                        <td><code>${esc(t.ticketId)}</code><br><span style="font-size:0.72rem;color:${t.checkedIn ? '#b45309' : '#2f855a'};">${t.checkedIn ? 'Checked In' : 'Valid'}</span></td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<p class="muted">No seats booked yet for this event.</p>`
        }
      </div>

      <div class="detail-section">
        <h4>Event Heads &amp; Coordinators</h4>
        <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px;">
          <div class="head-mini">
            <div class="avatar">${esc(initials(ev.head?.name))}</div>
            <div>
              <div class="head-mini-name">${esc(ev.head?.name)}</div>
              <div class="head-mini-sub">${esc(ev.head?.role)} • ${esc(ev.head?.dept)}</div>
              <div class="head-mini-sub">${esc(ev.head?.phone)} • ${esc(ev.head?.email)}</div>
            </div>
          </div>
          ${
            ev.coHead?.name
              ? `<div class="head-mini">
                  <div class="avatar" style="background:var(--blue);">${esc(initials(ev.coHead.name))}</div>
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

      <div class="detail-actions">
        <div style="display:flex;gap:8px;">
          <button class="btn btn-outline btn-sm" id="detailEditEvent">Edit Event</button>
          <button class="btn btn-danger btn-sm" id="detailDeleteEvent">Delete</button>
        </div>
        <button class="btn btn-primary" id="detailRegisterEvent">Register with OTP &amp; Get QR Pass</button>
      </div>
    `;

    $('detailEditEvent').onclick = () => {
      closeModal('modalEventDetail');
      openEventForm(ev.id);
    };
    $('detailDeleteEvent').onclick = () => {
      if (confirm(`Delete "${ev.title}" from EventEase?`)) {
        state.events = state.events.filter((item) => item.id !== ev.id);
        window.EVENTEASE_DATA.saveState(state);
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
            <div class="head-mini-sub">${esc(club.head?.phone)} • ${esc(club.head?.email)}</div>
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
          <button class="btn btn-outline btn-sm" id="detailEditClub">Edit Club</button>
          <button class="btn btn-danger btn-sm" id="detailDeleteClub">Delete Club</button>
        </div>
        <button class="btn btn-primary" id="detailAddClubEvent">+ Add Event for This Club</button>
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
    $('detailDeleteClub').onclick = () => {
      if (confirm(`Delete club "${club.name}"?`)) {
        state.clubs = state.clubs.filter((c) => c.id !== club.id);
        window.EVENTEASE_DATA.saveState(state);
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

  // ==================== REAL SMS OTP (FIREBASE PHONE AUTH) ====================
  function updateSmsStatusBadge() {
    const dot = $('smsStatusDot');
    const lbl = $('smsStatusLabel');
    if (!dot || !lbl || !window.EVENTEASE_FIREBASE) return;
    const ready = window.EVENTEASE_FIREBASE.hasFirebaseConfig();
    dot.classList.toggle('ready', ready);
    lbl.textContent = ready ? 'SMS Ready' : 'SMS Setup';
  }

  function openSmsSetupModal() {
    const cfg = window.EVENTEASE_FIREBASE ? window.EVENTEASE_FIREBASE.getFirebaseConfig() : null;
    $('fbPasteSnippet').value = '';
    $('fbApiKey').value = cfg?.apiKey || '';
    $('fbAuthDomain').value = cfg?.authDomain || '';
    $('fbProjectId').value = cfg?.projectId || '';
    $('fbAppId').value = cfg?.appId || '';
    openModal('modalSmsSetup');
  }

  function resetRecaptchaWidget() {
    if (activeRecaptchaVerifier) {
      try {
        activeRecaptchaVerifier.clear();
      } catch (_) {}
      activeRecaptchaVerifier = null;
    }
    const container = $('recaptcha-container');
    if (container) {
      container.innerHTML = '<div id="recaptcha-mount"></div>';
    }
  }

  function ensureFirebaseReady() {
    if (window.location.protocol === 'file:') {
      showInvalidPopup(
        'Run Over Localhost or HTTPS',
        'Real mobile SMS OTP (Firebase Phone Auth) cannot run over <code>file:///</code>. Please open EventEase via <code>http://localhost:8090/</code> (using <code>start-server.ps1</code>) or host it on <code>https://</code> (e.g., Netlify Drop).'
      );
      return false;
    }
    if (typeof window.firebase === 'undefined' || !window.firebase.auth) {
      showInvalidPopup(
        'Firebase SDK Unavailable',
        'Unable to load Google Firebase Phone Auth SDK. Please check your internet connection and reload the page.'
      );
      return false;
    }
    const cfg = window.EVENTEASE_FIREBASE ? window.EVENTEASE_FIREBASE.getFirebaseConfig() : null;
    if (!cfg) {
      showInvalidPopup(
        'Real SMS Gateway Setup Needed',
        'Please connect your free Google Firebase Phone Auth config (takes 1 minute) so EventEase can send real SMS OTPs to 10-digit mobile numbers.',
        '<button type="button" class="btn btn-primary" id="alertOpenSmsSetupBtn">Open SMS Setup</button>'
      );
      const btn = $('alertOpenSmsSetupBtn');
      if (btn) {
        btn.onclick = () => {
          closeModal('modalAlert');
          openSmsSetupModal();
        };
      }
      return false;
    }
    if (!window.firebase.apps.length) {
      window.firebase.initializeApp(cfg);
    }
    return true;
  }

  // ==================== REGISTRATION + STRICT REAL SMS OTP + QR PASS ====================
  function openRegistrationModal(eventId) {
    const ev = getEventById(eventId);
    if (!ev) return;

    const filled = getEventFilledCount(ev.id);
    if (filled >= Number(ev.capacity)) {
      showInvalidPopup(
        'Event Capacity Full',
        `All <strong>${ev.capacity}</strong> seats for <strong>${esc(ev.title)}</strong> are currently filled. Check Live Seat Stats or choose another event.`
      );
      return;
    }

    if (otpSession && otpSession.timerId) clearInterval(otpSession.timerId);
    resetRecaptchaWidget();
    otpSession = { eventId: ev.id, student: null, channel: 'mobile', confirmationResult: null, expiresAt: 0, timerId: null };

    renderRegStep1(ev);
    openModal('modalRegister');
  }

  function renderRegStep1(ev) {
    const sampleChips = state.registeredStudents
      .slice(0, 3)
      .map(
        (s) =>
          `<button type="button" class="chip" data-reg-sample="${esc(s.mobile)}">${esc(s.name.split(' ')[0])} (${esc(s.mobile)})</button>`
      )
      .join('');

    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title" style="margin-bottom:4px;">Event Registration</h2>
      <p class="muted" style="margin-bottom:14px;">${esc(ev.title)} • <strong>${getEventFilledCount(ev.id)} / ${ev.capacity}</strong> seats filled</p>
      <div class="reg-stepper">
        <div class="reg-step-pill active">1. Verified Contact</div>
        <div class="reg-step-pill">2. Real SMS OTP</div>
        <div class="reg-step-pill">3. QR E-Ticket</div>
      </div>

      <div class="reg-helper-box" style="margin-bottom:14px;">
        <strong>Strict Campus Rule:</strong> Real SMS OTP is sent <u>only</u> to registered <strong>10-digit mobile numbers</strong> paired with an <strong>official college email ID</strong> (<code>@college.edu.in</code>). Gmail &amp; invalid numbers are blocked.
        <div class="reg-quick-row">
          <span style="align-self:center;font-weight:600;color:var(--navy);">Quick-fill registered:</span>
          ${sampleChips}
          <button type="button" class="btn-link" id="btnRegBrowseDir" style="font-size:0.78rem;">Browse All / Enroll</button>
        </div>
      </div>

      <form id="regDetailsForm" class="form-grid" novalidate>
        <div class="form-group span-2">
          <label for="regName">Full Name *</label>
          <input type="text" id="regName" required placeholder="e.g., Rohan Hegde" />
        </div>
        <div class="form-group">
          <label for="regStudentId">Student ID / USN *</label>
          <input type="text" id="regStudentId" required placeholder="e.g., CS23064" style="text-transform:uppercase;" />
        </div>
        <div class="form-group">
          <label for="regDept">Department &amp; Sem *</label>
          <input type="text" id="regDept" required placeholder="e.g., CSE • 5th Sem" />
        </div>
        <div class="form-group">
          <label for="regMobile">Registered 10-Digit Mobile No. *</label>
          <input type="text" id="regMobile" required maxlength="14" placeholder="10-digit no. (e.g., 9845012345)" />
        </div>
        <div class="form-group">
          <label for="regEmail">Official College Email ID *</label>
          <input type="email" id="regEmail" required placeholder="e.g., rohan.cs23@college.edu.in" />
        </div>
        <div class="span-2" id="recaptcha-container" style="min-height:0;"></div>
        <div class="form-actions span-2">
          <button type="button" class="btn btn-outline" data-close="modalRegister">Cancel</button>
          <button type="submit" class="btn btn-primary" id="btnSendRealOtp">Validate &amp; Send Real SMS OTP &rarr;</button>
        </div>
      </form>
    `;

    const fillStudentIntoForm = (stu) => {
      $('regName').value = stu.name;
      $('regStudentId').value = stu.studentId;
      $('regDept').value = stu.dept;
      $('regMobile').value = stu.mobile;
      $('regEmail').value = stu.email;
    };

    $('registerModalBody')
      .querySelectorAll('[data-reg-sample]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          const stu = state.registeredStudents.find((s) => s.mobile === btn.dataset.regSample);
          if (stu) fillStudentIntoForm(stu);
        });
      });

    $('btnRegBrowseDir').addEventListener('click', () => {
      openDirectoryModal((stu) => fillStudentIntoForm(stu));
    });

    $('regDetailsForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const name = $('regName').value.trim();
      const studentId = $('regStudentId').value.trim().toUpperCase();
      const dept = $('regDept').value.trim();
      const rawMobile = $('regMobile').value;
      const rawEmail = $('regEmail').value;

      if (!name || !studentId || !dept) {
        showInvalidPopup('Incomplete Student Details', 'Please fill in your Full Name, Student ID, and Department &amp; Semester.');
        return;
      }

      // 1. Validate 10-digit mobile number strictly
      const mobCheck = validateMobileNumber(rawMobile);
      if (!mobCheck.valid) {
        showInvalidPopup(mobCheck.title, mobCheck.message);
        return;
      }

      // 2. Validate official college email strictly (blocks Gmail & personal emails)
      const mailCheck = validateCollegeEmail(rawEmail);
      if (!mailCheck.valid) {
        showInvalidPopup(mailCheck.title, mailCheck.message);
        return;
      }

      // 3. Verify contact is registered in the Campus Registered Directory
      const matchedByMobile = state.registeredStudents.find((s) => s.mobile === mobCheck.mobile);
      const matchedByEmail = state.registeredStudents.find((s) => s.email.toLowerCase() === mailCheck.email);

      if (!matchedByMobile || !matchedByEmail) {
        const extraBtns = `
          <button type="button" class="btn btn-outline" id="alertOpenDirBtn">Pick Registered Contact</button>
          <button type="button" class="btn btn-secondary" id="alertEnrollNowBtn">Register &amp; Send SMS OTP</button>
        `;
        showInvalidPopup(
          'Unregistered Mobile or College Email',
          `<strong>${esc(mobCheck.mobile)}</strong> / <strong>${esc(mailCheck.email)}</strong> is not yet in the Registered Campus Directory. Real SMS OTPs are sent strictly to registered mobile numbers paired with college email IDs.`,
          extraBtns
        );

        const dirBtn = $('alertOpenDirBtn');
        if (dirBtn) {
          dirBtn.onclick = () => {
            closeModal('modalAlert');
            openDirectoryModal((stu) => fillStudentIntoForm(stu));
          };
        }
        const enrollBtn = $('alertEnrollNowBtn');
        if (enrollBtn) {
          enrollBtn.onclick = () => {
            state.registeredStudents.unshift({
              studentId,
              name,
              dept,
              mobile: mobCheck.mobile,
              email: mailCheck.email,
            });
            window.EVENTEASE_DATA.saveState(state);
            closeModal('modalAlert');
            showToast('Contact Registered', `${esc(mobCheck.mobile)} &amp; ${esc(mailCheck.email)} enrolled in Campus Directory.`);
            otpSession.student = { name, studentId, dept, mobile: mobCheck.mobile, email: mailCheck.email };
            otpSession.channel = 'mobile';
            issueRealSmsOtp(ev);
          };
        }
        return;
      }

      if (matchedByMobile.mobile !== matchedByEmail.mobile) {
        showInvalidPopup(
          'Contact Mismatch',
          `The registered mobile number <strong>${esc(mobCheck.mobile)}</strong> and college email <strong>${esc(mailCheck.email)}</strong> belong to different student profiles. Please use matching registered credentials.`
        );
        return;
      }

      // 4. Prevent duplicate registration for same event
      const dupTicket = getEventTickets(ev.id).find(
        (t) => t.mobile === mobCheck.mobile || t.studentId === studentId
      );
      if (dupTicket) {
        showInvalidPopup(
          'Already Registered for Event',
          `Student <strong>${esc(dupTicket.studentName)}</strong> (${esc(dupTicket.studentId)}) already holds ticket <code>${esc(dupTicket.ticketId)}</code> for this event.`
        );
        return;
      }

      otpSession.student = {
        name,
        studentId,
        dept,
        mobile: mobCheck.mobile,
        email: mailCheck.email,
      };
      otpSession.channel = 'mobile';
      issueRealSmsOtp(ev);
    });
  }

  async function issueRealSmsOtp(ev) {
    if (!ensureFirebaseReady()) return;

    const sendBtn = $('btnSendRealOtp') || $('btnResendOtp');
    if (sendBtn) {
      sendBtn.disabled = true;
      sendBtn.textContent = 'Sending Real SMS...';
    }

    try {
      resetRecaptchaWidget();
      const mountEl = $('recaptcha-mount') || 'recaptcha-container';
      activeRecaptchaVerifier = new window.firebase.auth.RecaptchaVerifier(mountEl, {
        size: 'invisible',
      });
      await activeRecaptchaVerifier.render();

      const phoneE164 = '+91' + otpSession.student.mobile;
      const confirmationResult = await window.firebase
        .auth()
        .signInWithPhoneNumber(phoneE164, activeRecaptchaVerifier);

      otpSession.confirmationResult = confirmationResult;
      otpSession.expiresAt = Date.now() + 120 * 1000;
      if (otpSession.timerId) clearInterval(otpSession.timerId);

      renderRegStep2(ev);
      showToast(
        'Real SMS OTP Dispatched',
        `A real 6-digit SMS OTP has been sent to <strong>+91 ${esc(otpSession.student.mobile)}</strong>. Check your phone messages.`
      );
    } catch (err) {
      resetRecaptchaWidget();
      if (sendBtn) {
        sendBtn.disabled = false;
        sendBtn.textContent = sendBtn.id === 'btnResendOtp' ? 'Resend SMS OTP' : 'Validate & Send Real SMS OTP →';
      }
      const msg =
        err && err.code === 'auth/unauthorized-domain'
          ? `This domain (<code>${esc(window.location.hostname)}</code>) is not authorized in your Firebase project. Add it under <strong>Firebase Console &rarr; Authentication &rarr; Settings &rarr; Authorized domains</strong>.`
          : err && err.code === 'auth/too-many-requests'
          ? 'Too many SMS requests from this number/device. Please wait a few minutes and try again.'
          : err && err.code === 'auth/quota-exceeded'
          ? 'Firebase daily free SMS quota has been reached for this project.'
          : `Could not send SMS OTP: <code>${esc(err?.message || err)}</code>`;
      showInvalidPopup('SMS Delivery Failed', msg);
    }
  }

  function renderRegStep2(ev) {
    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title" style="margin-bottom:4px;">Verify Real SMS OTP</h2>
      <p class="muted" style="margin-bottom:14px;">Enter the 6-digit SMS code sent to <strong>+91 ${esc(otpSession.student.mobile)}</strong></p>
      <div class="reg-stepper">
        <div class="reg-step-pill done">&#10003; Verified Contact</div>
        <div class="reg-step-pill active">2. Real SMS OTP</div>
        <div class="reg-step-pill">3. QR E-Ticket</div>
      </div>

      <div class="otp-box">
        <div style="font-size:0.86rem;font-weight:700;color:var(--navy);">Enter 6-Digit SMS Verification Code</div>
        <div class="otp-digits" id="otpDigitsGroup">
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 1" />
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 2" />
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 3" />
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 4" />
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 5" />
          <input type="text" inputmode="numeric" maxlength="1" class="otp-digit" aria-label="OTP Digit 6" />
        </div>
        <div id="recaptcha-container" style="min-height:0;"></div>
        <div style="font-size:0.8rem;color:#475569;">
          Session timer: <strong id="otpCountdown">120s</strong> &bull;
          <button type="button" class="btn-link" id="btnResendOtp">Resend SMS OTP</button>
        </div>
        <div id="otpErrorMsg" class="otp-error"></div>
      </div>

      <div class="form-actions" style="margin-top:16px;">
        <button type="button" class="btn btn-outline" id="btnBackToStep1">&larr; Back</button>
        <button type="button" class="btn btn-primary" id="btnVerifyOtp">Verify SMS OTP &amp; Get QR Ticket</button>
      </div>
    `;

    const digits = Array.from(document.querySelectorAll('.otp-digit'));
    digits[0].focus();
    digits.forEach((inp, idx) => {
      inp.addEventListener('input', () => {
        inp.value = inp.value.replace(/\D/g, '').slice(0, 1);
        if (inp.value && idx < 5) digits[idx + 1].focus();
      });
      inp.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !inp.value && idx > 0) {
          digits[idx - 1].focus();
        }
      });
      inp.addEventListener('paste', (e) => {
        const pasted = (e.clipboardData || window.clipboardData).getData('text').replace(/\D/g, '').slice(0, 6);
        if (pasted.length) {
          e.preventDefault();
          pasted.split('').forEach((ch, j) => {
            if (digits[j]) digits[j].value = ch;
          });
          digits[Math.min(5, pasted.length - 1)].focus();
        }
      });
    });

    otpSession.timerId = setInterval(() => {
      const left = Math.max(0, Math.ceil((otpSession.expiresAt - Date.now()) / 1000));
      const el = $('otpCountdown');
      if (el) el.textContent = left + 's';
      if (left <= 0) clearInterval(otpSession.timerId);
    }, 500);

    $('btnResendOtp').addEventListener('click', () => issueRealSmsOtp(ev));
    $('btnBackToStep1').addEventListener('click', () => {
      clearInterval(otpSession.timerId);
      resetRecaptchaWidget();
      renderRegStep1(ev);
    });

    $('btnVerifyOtp').addEventListener('click', async () => {
      const entered = digits.map((d) => d.value).join('');
      if (entered.length !== 6) {
        $('otpErrorMsg').textContent = 'Please enter all 6 digits received via SMS.';
        showInvalidPopup('Incomplete OTP', 'Please enter the complete 6-digit OTP sent to your mobile number.');
        return;
      }

      const verifyBtn = $('btnVerifyOtp');
      verifyBtn.disabled = true;
      verifyBtn.textContent = 'Verifying...';

      try {
        await otpSession.confirmationResult.confirm(entered);
        clearInterval(otpSession.timerId);
        resetRecaptchaWidget();
        try {
          await window.firebase.auth().signOut();
        } catch (_) {}
        completeRegistration(ev);
      } catch (err) {
        verifyBtn.disabled = false;
        verifyBtn.textContent = 'Verify SMS OTP & Get QR Ticket';
        const msg =
          err && err.code === 'auth/code-expired'
            ? 'This SMS OTP has expired. Please click <strong>Resend SMS OTP</strong> to get a fresh code.'
            : 'The 6-digit SMS OTP you entered is incorrect. Please check your phone messages and try again.';
        $('otpErrorMsg').textContent = 'Invalid or expired SMS OTP.';
        showInvalidPopup('Invalid SMS OTP', msg);
      }
    });
  }

  function completeRegistration(ev) {
    const ticketId = 'EVT-2026-' + Math.floor(1000 + Math.random() * 9000);
    const ticket = {
      ticketId,
      eventId: ev.id,
      studentName: otpSession.student.name,
      studentId: otpSession.student.studentId,
      dept: otpSession.student.dept,
      mobile: otpSession.student.mobile,
      email: otpSession.student.email,
      otpChannel: otpSession.channel,
      otpVerified: true,
      checkedIn: false,
      issuedAt: new Date().toISOString(),
    };

    state.tickets.push(ticket);
    window.EVENTEASE_DATA.saveState(state);
    renderActiveTab();

    const club = getClubById(ev.clubId);
    const dt = formatDateParts(ev.date);
    const qrSvg = window.EVENTEASE_QR.renderSVG(buildTicketQRPayload(ticket), 172, '#1A2B45', '#FFFFFF');
    const seatNo = getEventFilledCount(ev.id);

    $('registerModalBody').innerHTML = `
      <h2 id="regModalTitle" class="modal-title" style="color:#2F855A;margin-bottom:4px;">&#10003; OTP Verified &amp; Seat #${String(seatNo).padStart(2, '0')} Locked!</h2>
      <p class="muted" style="margin-bottom:14px;">Present this QR Pass at <strong>${esc(ev.venue)}</strong> on ${esc(dt.full)}.</p>
      <div class="reg-stepper">
        <div class="reg-step-pill done">&#10003; Verified Contact</div>
        <div class="reg-step-pill done">&#10003; OTP Verified</div>
        <div class="reg-step-pill done">&#10003; QR E-Ticket</div>
      </div>

      <div style="border:1px solid #e2e8f0;border-radius:18px;overflow:hidden;background:#fafbfd;text-align:center;padding:20px;">
        <div style="font-size:0.74rem;font-weight:700;letter-spacing:0.06em;color:#1a2b45;margin-bottom:6px;">
          EVENTEASE • OFFICIAL EVENT E-PASS
        </div>
        <div style="font-size:1.05rem;font-weight:800;color:#1a2b45;">${esc(ev.title)}</div>
        <div style="font-size:0.82rem;color:#3b5b8c;font-weight:600;margin-bottom:12px;">${esc(club ? club.name : '')}</div>

        <div style="display:inline-block;background:#fff;padding:10px;border-radius:12px;border:1px solid #e2e8f0;margin-bottom:10px;">
          ${qrSvg}
        </div>
        <div class="ticket-id-code" style="font-size:0.95rem;">${esc(ticket.ticketId)} • Seat #${String(seatNo).padStart(2, '0')}</div>
        <div style="font-size:0.84rem;color:#334155;margin-top:6px;">
          <strong>${esc(ticket.studentName)}</strong> (${esc(ticket.studentId)}) • ${esc(ticket.dept)}
        </div>
      </div>

      <div class="form-actions" style="margin-top:16px;">
        <button type="button" class="btn btn-outline" id="regViewLiveSeats">View Live Seats</button>
        <button type="button" class="btn btn-outline" id="regViewMyTickets">My Tickets</button>
        <button type="button" class="btn btn-primary" id="regDownloadPng">Download PNG</button>
      </div>
    `;

    $('regDownloadPng').addEventListener('click', () => downloadTicketPNG(ticket.ticketId));
    $('regViewMyTickets').addEventListener('click', () => {
      closeModal('modalRegister');
      switchTab('tickets');
    });
    $('regViewLiveSeats').addEventListener('click', () => {
      closeModal('modalRegister');
      switchTab('seats');
    });
  }

  // Draw crisp downloadable PNG ticket using HTML5 Canvas + EVENTEASE_QR
  function downloadTicketPNG(ticketId) {
    const ticket = state.tickets.find((t) => t.ticketId === ticketId);
    if (!ticket) return;
    const ev = getEventById(ticket.eventId);
    const club = ev ? getClubById(ev.clubId) : null;
    const dt = ev ? formatDateParts(ev.date) : { full: 'TBD' };

    const canvas = document.createElement('canvas');
    canvas.width = 760;
    canvas.height = 340;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = '#1A2B45';
    ctx.fillRect(0, 0, canvas.width, 64);
    ctx.fillStyle = '#E6C070';
    ctx.fillRect(0, 64, canvas.width, 3);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 19px Segoe UI, sans-serif';
    ctx.fillText('EVENTEASE — OFFICIAL EVENT E-PASS', 26, 39);

    ctx.fillStyle = '#6EE7B7';
    ctx.font = 'bold 14px Segoe UI, sans-serif';
    ctx.fillText('✓ OTP VERIFIED', 605, 38);

    ctx.fillStyle = '#1A2B45';
    ctx.font = 'bold 21px Georgia, serif';
    const title = (ev ? ev.title : 'Campus Event').slice(0, 44);
    ctx.fillText(title, 26, 108);

    ctx.fillStyle = '#3B5B8C';
    ctx.font = '600 14px Segoe UI, sans-serif';
    ctx.fillText(club ? club.name : 'EventEase', 26, 134);

    const drawField = (label, val, x, y) => {
      ctx.fillStyle = '#64748B';
      ctx.font = 'bold 11px Segoe UI, sans-serif';
      ctx.fillText(label.toUpperCase(), x, y);
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 15px Segoe UI, sans-serif';
      ctx.fillText(String(val || ''), x, y + 20);
    };

    drawField('Attendee', ticket.studentName, 26, 172);
    drawField('Student ID', ticket.studentId, 260, 172);
    drawField('Date & Time', `${dt.full} (${ev ? ev.time : ''})`, 26, 232);
    drawField('Venue', ev ? ev.venue : 'Campus Venue', 26, 290);

    ctx.strokeStyle = '#CBD5E1';
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(510, 82);
    ctx.lineTo(510, 322);
    ctx.stroke();
    ctx.setLineDash([]);

    window.EVENTEASE_QR.drawToCanvas(ctx, buildTicketQRPayload(ticket), 545, 92, 180, '#1A2B45', '#FFFFFF');

    ctx.fillStyle = '#1A2B45';
    ctx.font = 'bold 15px Consolas, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(ticket.ticketId, 635, 298);
    ctx.fillStyle = '#64748B';
    ctx.font = '12px Segoe UI, sans-serif';
    ctx.fillText('Scan at Venue Gate', 635, 318);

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
    $('evtDate').value = ev ? ev.date : '2027-01-18';
    $('evtTime').value = ev ? ev.time : '10:00 AM – 04:00 PM';
    $('evtVenue').value = ev ? ev.venue : 'Main Auditorium';
    $('evtCapacity').value = ev ? ev.capacity : 60;
    $('evtStatus').value = ev ? ev.status : 'Open';
    $('evtDesc').value = ev ? ev.description : '';
    $('evtHeadName').value = ev?.head?.name || '';
    $('evtHeadRole').value = ev?.head?.role || 'Event Head';
    $('evtHeadDept').value = ev?.head?.dept || '';
    $('evtHeadPhone').value = ev?.head?.phone || '';
    $('evtHeadEmail').value = ev?.head?.email || '';
    $('evtProcedures').value = ev ? (ev.procedures || []).join('\n') : '';

    openModal('modalEventForm');
  }

  function handleEventFormSubmit(e) {
    e.preventDefault();
    const mobCheck = validateMobileNumber($('evtHeadPhone').value);
    if (!mobCheck.valid) {
      showInvalidPopup(mobCheck.title, mobCheck.message);
      return;
    }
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
      id: id || 'evt-' + Date.now(),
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
        phone: mobCheck.mobile,
        email: mailCheck.email,
      },
      procedures: procedures.length ? procedures : ['Register with OTP verification and present QR pass at venue.'],
    };

    if (id) {
      const existing = getEventById(id);
      payload.coHead = existing?.coHead;
      state.events = state.events.map((item) => (item.id === id ? payload : item));
      showToast('Event Updated', `"${esc(payload.title)}" has been updated.`);
    } else {
      state.events.unshift(payload);
      showToast('Event Published', `"${esc(payload.title)}" is now live on EventEase!`);
    }

    window.EVENTEASE_DATA.saveState(state);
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
    $('clubHeadPhone').value = club?.head?.phone || '';
    $('clubHeadEmail').value = club?.head?.email || '';
    $('clubProcedure').value = club ? (club.procedure || []).join('\n') : '';

    openModal('modalClubForm');
  }

  function handleClubFormSubmit(e) {
    e.preventDefault();
    const mobCheck = validateMobileNumber($('clubHeadPhone').value);
    if (!mobCheck.valid) {
      showInvalidPopup(mobCheck.title, mobCheck.message);
      return;
    }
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
      id: id || 'club-' + Date.now(),
      name: $('clubName').value.trim(),
      shortName: $('clubShortName').value.trim(),
      category: $('clubCategory').value,
      members: Number($('clubMembers').value) || 30,
      venue: $('clubVenue').value.trim(),
      facultyAdvisor: $('clubAdvisor').value.trim(),
      tagline: $('clubTagline').value.trim(),
      founded: '2026',
      head: {
        name: $('clubHeadName').value.trim(),
        role: $('clubHeadRole').value.trim(),
        dept: $('clubHeadDept').value.trim(),
        phone: mobCheck.mobile,
        email: mailCheck.email,
      },
      procedure: procedure.length ? procedure : ['Sign up on EventEase with OTP verification.'],
    };

    if (id) {
      state.clubs = state.clubs.map((c) => (c.id === id ? { ...c, ...payload } : c));
      showToast('Club Updated', `"${esc(payload.name)}" details saved.`);
    } else {
      state.clubs.unshift(payload);
      showToast('Club Added', `"${esc(payload.name)}" is now listed in Campus Clubs!`);
    }

    window.EVENTEASE_DATA.saveState(state);
    closeModal('modalClubForm');
    switchTab('clubs');
  }

  // ==================== QR TICKET GATE VERIFIER ====================
  function openScannerModal(prefillTicketId = '') {
    $('scannerInput').value = prefillTicketId;
    $('scannerResult').innerHTML = '';

    const picks = state.tickets
      .slice(-4)
      .reverse()
      .map(
        (t) =>
          `<button type="button" class="chip" data-pick="${esc(buildTicketQRPayload(t))}">Use ${esc(t.ticketId)} (${esc(t.studentId)})</button>`
      )
      .join('');
    $('scannerQuickPicks').innerHTML = picks
      ? `<span style="font-size:0.76rem;color:#64748b;align-self:center;">Quick fill:</span> ${picks}`
      : '';

    $('scannerQuickPicks')
      .querySelectorAll('[data-pick]')
      .forEach((btn) => {
        btn.addEventListener('click', () => {
          $('scannerInput').value = btn.dataset.pick;
          verifyScannedInput();
        });
      });

    openModal('modalScanner');
    if (prefillTicketId) verifyScannedInput();
  }

  function verifyScannedInput() {
    const raw = ($('scannerInput').value || '').trim();
    const resEl = $('scannerResult');
    if (!raw) {
      resEl.innerHTML = `<div class="scan-alert invalid">Please enter a Ticket ID or paste a scanned QR payload.</div>`;
      return;
    }

    let lookupId = raw;
    const match = raw.match(/TKT:([A-Z0-9-]+)/i);
    if (match) lookupId = match[1];

    const ticket = state.tickets.find((t) => t.ticketId.toUpperCase() === lookupId.toUpperCase());
    if (!ticket) {
      resEl.innerHTML = `<div class="scan-alert invalid"><strong>Invalid Pass</strong><br>No ticket found matching <code>${esc(lookupId)}</code>.</div>`;
      return;
    }

    const ev = getEventById(ticket.eventId);
    if (ticket.checkedIn) {
      resEl.innerHTML = `
        <div class="scan-alert warn">
          <strong>Already Checked In!</strong><br>
          Ticket <code>${esc(ticket.ticketId)}</code> for <strong>${esc(ticket.studentName)}</strong> (${esc(ticket.studentId)}) was already scanned.
        </div>`;
      return;
    }

    resEl.innerHTML = `
      <div class="scan-alert valid">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
          <div>
            <strong>&#10003; Valid OTP-Verified Pass</strong><br>
            <span>${esc(ticket.studentName)} (${esc(ticket.studentId)}) — ${esc(ev ? ev.title : '')}</span>
          </div>
          <button type="button" class="btn btn-primary btn-sm" id="btnConfirmCheckIn">Mark Checked In</button>
        </div>
      </div>`;

    $('btnConfirmCheckIn').addEventListener('click', () => {
      ticket.checkedIn = true;
      window.EVENTEASE_DATA.saveState(state);
      renderActiveTab();
      resEl.innerHTML = `
        <div class="scan-alert valid">
          <strong>&#10003; Entry Approved &amp; Checked In!</strong><br>
          ${esc(ticket.studentName)} (${esc(ticket.studentId)}) admitted to <strong>${esc(ev ? ev.venue : 'Venue')}</strong>.
        </div>`;
      showToast('Gate Check-In Complete', `${esc(ticket.studentName)} (${esc(ticket.studentId)}) checked in.`);
    });
  }

  // ==================== EVENT LISTENERS ====================
  function bindEvents() {
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });
    $('brandHome').addEventListener('click', (e) => {
      e.preventDefault();
      switchTab('events');
    });

    $('heroExploreBtn').addEventListener('click', () => {
      switchTab('events');
      $('eventsGrid').scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    $('heroLiveSeatsBtn').addEventListener('click', () => switchTab('seats'));
    $('heroStatSeatsCard').addEventListener('click', () => switchTab('seats'));
    $('heroAddEventBtn').addEventListener('click', () => openEventForm());
    $('btnAddEvent').addEventListener('click', () => openEventForm());
    $('btnAddClub').addEventListener('click', () => openClubForm());
    $('btnAddClubInline').addEventListener('click', () => openClubForm());
    $('btnOpenSmsSetup').addEventListener('click', openSmsSetupModal);
    $('btnOpenDirectory').addEventListener('click', () => openDirectoryModal(null));

    // Firebase SMS Setup Modal handlers
    $('fbPasteSnippet').addEventListener('input', () => {
      const raw = $('fbPasteSnippet').value;
      const grab = (key) => {
        const m = raw.match(new RegExp(key + '\\s*:\\s*["\']([^"\']+)["\']'));
        return m ? m[1].trim() : '';
      };
      const apiKey = grab('apiKey');
      const authDomain = grab('authDomain');
      const projectId = grab('projectId');
      const appId = grab('appId');
      if (apiKey) $('fbApiKey').value = apiKey;
      if (authDomain) $('fbAuthDomain').value = authDomain;
      if (projectId) $('fbProjectId').value = projectId;
      if (appId) $('fbAppId').value = appId;
    });

    $('smsSetupForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const cfg = {
        apiKey: $('fbApiKey').value.trim(),
        authDomain: $('fbAuthDomain').value.trim(),
        projectId: $('fbProjectId').value.trim(),
        appId: $('fbAppId').value.trim(),
      };
      if (!cfg.apiKey || !cfg.authDomain || !cfg.projectId || !cfg.appId) {
        showInvalidPopup('Incomplete Firebase Config', 'Please fill in all 4 Firebase fields (API Key, Auth Domain, Project ID, and App ID).');
        return;
      }
      window.EVENTEASE_FIREBASE.saveFirebaseConfig(cfg);
      updateSmsStatusBadge();
      closeModal('modalSmsSetup');
      showToast('Real SMS OTP Enabled', 'Firebase Phone Auth config saved! You can now send real SMS OTPs to 10-digit mobile numbers.');
    });

    $('btnClearSmsConfig').addEventListener('click', () => {
      window.EVENTEASE_FIREBASE.clearFirebaseConfig();
      updateSmsStatusBadge();
      closeModal('modalSmsSetup');
      showToast('SMS Config Cleared', 'Cleared saved Firebase Phone Auth configuration.');
    });
    $('btnOpenScanner').addEventListener('click', () => openScannerModal());
    $('btnTicketsOpenScanner').addEventListener('click', () => openScannerModal());
    $('btnVerifyTicket').addEventListener('click', verifyScannedInput);

    // Search & Filters
    $('eventSearch').addEventListener('input', renderEvents);
    $('eventClubFilter').addEventListener('change', renderEvents);
    $('eventStatusFilter').addEventListener('change', renderEvents);
    $('clubSearch').addEventListener('input', renderClubs);
    $('headSearch').addEventListener('input', renderHeads);
    $('seatsSearch').addEventListener('input', renderLiveSeats);
    $('seatsEventFilter').addEventListener('change', renderLiveSeats);

    $('eventCategoryPills').addEventListener('click', (e) => {
      const btn = e.target.closest('.pill');
      if (!btn) return;
      activeCategory = btn.dataset.category;
      $('eventCategoryPills')
        .querySelectorAll('.pill')
        .forEach((p) => p.classList.toggle('active', p === btn));
      renderEvents();
    });

    // Delegated card actions
    document.addEventListener('click', (e) => {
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

      if (action === 'view-event') openEventDetail(id);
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

    $('btnResetDemo').addEventListener('click', () => {
      if (confirm('Reset all events, clubs, registered directory, and tickets back to default demo data?')) {
        state = window.EVENTEASE_DATA.resetState();
        renderActiveTab();
        showToast('Demo Reset', 'Restored default events, clubs, and live seat records.');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        const openModals = Array.from(document.querySelectorAll('.modal-backdrop.open'));
        if (openModals.length) {
          closeModal(openModals[openModals.length - 1].id);
        }
      }
    });
  }

  document.addEventListener('DOMContentLoaded', () => {
    bindEvents();
    renderActiveTab();
  });
})();
