const field = (form, name) => form.elements.namedItem(name);
const values = form => Object.fromEntries(new FormData(form));
const capitalize = text => text[0].toUpperCase() + text.slice(1);

async function request(path, method = 'GET', body) {
  const options = method === 'GET' ? {} : {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body ?? {})
  };
  const response = await fetch('/api' + path, options);
  if (response.status === 204) return;
  const data = await response.json();
  if (!response.ok) throw new Error(data.error);
  return data;
}

function showFeedback(target, message) {
  if (!target) return;
  target.textContent = message;
  target.classList.toggle('shown', Boolean(message));
}

function populate(select, rows, getId, getLabel) {
  const selected = select.value;
  select.replaceChildren(select.options[0], ...rows.map(row => new Option(getLabel(row), getId(row))));
  if ([...select.options].some(option => option.value === selected)) select.value = selected;
}

function renderRows(target, rows) {
  target.replaceChildren(...rows.map(cells => {
    const row = document.createElement('tr');
    cells.forEach(value => { row.insertCell().textContent = value; });
    return row;
  }));
}

const forms = Object.fromEntries(
  [...document.querySelectorAll('form[data-form]')].map(form => [form.dataset.form, form])
);

function handleSubmit(form, run) {
  const button = form.querySelector('button[type=submit]');
  const feedback = document.getElementById(form.dataset.feedback);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    showFeedback(feedback, '');
    try {
      showFeedback(feedback, await run(values(form)));
    } catch (error) {
      showFeedback(feedback, error.message);
    } finally {
      button.disabled = false;
    }
  });
}

async function setupSessions(options) {
  const { session, invite, delete: remove } = forms;
  const loadSessions = async () => {
    const games = await request('/sessions');
    for (const form of [invite, remove]) {
      populate(field(form, 'session_id'), games, g => g.session_id, g => g.session_name + ' (#' + g.session_id + ')');
    }
  };

  function loadTeams() {
    const sport = field(session, 'sport_id').value;
    const teams = options.teams.filter(t => String(t.sport_id) === sport);
    for (const name of ['team1_id', 'team2_id']) {
      const select = field(session, name);
      populate(select, teams, t => t.team_id, t => t.team_name);
      select.options[0].textContent = !sport ? 'Choose a sport first' :
        teams.length < 2 ? 'Fewer than two teams for this sport' : 'Select team…';
    }
  }
  loadTeams();
  field(session, 'sport_id').addEventListener('change', loadTeams);
  session.addEventListener('reset', () => setTimeout(loadTeams, 0));
  await loadSessions();

  handleSubmit(session, async data => {
    const game = await request('/sessions', 'POST', data);
    session.reset();
    await loadSessions();
    field(invite, 'session_id').value = game.session_id;
    return 'Created ' + data.session_name.trim() + ' (#' + game.session_id + ').';
  });
  handleSubmit(invite, async data => {
    await request('/sessions/' + data.session_id + '/participation', 'POST', { user_id: data.user_id });
    return 'Player status saved as Invited.';
  });
  handleSubmit(remove, async data => {
    const game = field(remove, 'session_id').selectedOptions[0].textContent;
    if (!window.confirm('Delete ' + game + ' and its participant registrations?')) return '';
    await request('/sessions/' + data.session_id, 'DELETE');
    await loadSessions();
    return 'Deleted ' + game + '.';
  });
}

const participationActions = {
  invited: [['joined', 'Accept invitation'], ['declined', 'Decline invitation']],
  joined: [['left', 'Leave game']],
  none: [['joined', 'Join public game']],
  declined: [['joined', 'Join public game']],
  left: [['joined', 'Rejoin public game']]
};

async function setupParticipation(form) {
  const games = await request('/sessions');
  const sessionField = field(form, 'session_id');
  const userField = field(form, 'user_id');
  const statusLabel = document.getElementById('current-status');
  const guidance = document.getElementById('participation-guidance');
  const actionsPanel = document.getElementById('participation-actions');
  const identity = document.getElementById('demo-identity');
  const detailPanel = document.getElementById('game-details');
  const table = document.getElementById('participant-rows');
  const rosterTable = document.getElementById('participant-table');
  const summary = document.getElementById('participant-summary');
  const empty = document.getElementById('participant-empty');
  const feedback = document.getElementById(form.dataset.feedback);
  let game;
  let currentStatus = 'none';
  let loadNumber = 0;
  let saving = false;

  populate(sessionField, games, g => g.session_id, g => g.session_name + (g.is_public ? ' · Public' : ' · Private'));
  form.addEventListener('submit', event => event.preventDefault());

  function renderStatus() {
    actionsPanel.replaceChildren();
    const ready = game && userField.value;
    currentStatus = game?.participants.find(p => String(p.user_id) === userField.value)?.status ?? 'none';
    statusLabel.textContent = ready
      ? (currentStatus === 'none' ? 'Not registered' : capitalize(currentStatus))
      : 'Choose a player and game';
    if (!ready) {
      guidance.textContent = 'Your available actions will appear here.';
      return;
    }
    const actions = game.session.is_public || ['invited', 'joined'].includes(currentStatus)
      ? participationActions[currentStatus] ?? [] : [];
    const explanations = {
      invited: 'You have an invitation. Accept to join the game, or decline it.',
      joined: 'You are on the roster. You can leave this game if your plans change.',
      none: 'This is a public game. Join to add yourself to the roster.',
      declined: 'You declined this game. Since it is public, you can still join.',
      left: 'You left this game. Since it is public, you can rejoin.'
    };
    guidance.textContent = actions.length ? explanations[currentStatus]
      : 'This is a private game. You need an invitation to join.';
    for (const [value, label] of actions) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = value === 'joined' ? 'btn primary' : 'btn';
      button.textContent = label;
      button.disabled = saving;
      button.addEventListener('click', () => updateStatus(value));
      actionsPanel.append(button);
    }
  }

  async function loadGame() {
    const number = ++loadNumber;
    game = undefined;
    renderStatus();
    detailPanel.textContent = 'Choose a game to see its teams, location, and visibility.';
    renderRows(table, []);
    rosterTable.hidden = true;
    empty.hidden = false;
    empty.textContent = 'No game selected.';
    summary.textContent = 'Choose a game to view its roster.';
    if (!sessionField.value || !userField.value) return;
    statusLabel.textContent = 'Loading participation…';
    detailPanel.textContent = 'Loading game…';
    empty.textContent = 'Loading roster…';
    try {
      const result = await request('/sessions/' + sessionField.value + '/participation');
      if (number !== loadNumber) return;
      game = result;
      const { session, participants } = game;
      detailPanel.replaceChildren();
      for (const [label, value] of [
        ['Game', session.session_name],
        ['Sport', session.sport_name],
        ['Teams', session.home_team + ' vs ' + session.away_team],
        ['Location', session.location_name],
        ['Visibility', session.is_public ? 'Public' : 'Private · invitation required']
      ]) {
        const detail = document.createElement('div');
        detail.className = 'detail';
        const heading = document.createElement('b');
        heading.textContent = label;
        const content = document.createElement('span');
        content.textContent = value;
        detail.append(heading, content);
        detailPanel.append(detail);
      }
      const counts = Object.fromEntries(['joined', 'invited', 'declined', 'left'].map(status =>
        [status, participants.filter(p => p.status === status).length]));
      summary.textContent = `${counts.joined} joined · ${counts.invited} invited · ${counts.declined} declined · ${counts.left} left`;
      const sorted = [...participants].sort((a, b) => a.user_name.localeCompare(b.user_name));
      renderRows(table, sorted.map(p => [
        p.user_name + (String(p.user_id) === userField.value ? ' (you)' : ''), capitalize(p.status)
      ]));
      rosterTable.hidden = !participants.length;
      empty.hidden = Boolean(participants.length);
      empty.textContent = 'No players have registered for this game yet.';
      renderStatus();
    } catch (error) {
      if (number !== loadNumber) return;
      statusLabel.textContent = 'Participation unavailable';
      detailPanel.textContent = 'Game details could not be loaded. Select a game to try again.';
      empty.textContent = 'Roster unavailable.';
      summary.textContent = 'Unable to load registrations.';
      throw error;
    }
  }

  async function updateStatus(status) {
    if (saving || !game || !userField.value) return;
    const sessionId = sessionField.value;
    const userId = userField.value;
    const previousStatus = currentStatus;
    saving = true;
    sessionField.disabled = true;
    userField.disabled = true;
    renderStatus();
    showFeedback(feedback, 'Saving participation…');
    try {
      const result = await request('/sessions/' + sessionId + '/participation/' + userId,
        'PUT', { current_status: previousStatus, status });
      await loadGame();
      const messages = { joined: 'You joined the game.', declined: 'Invitation declined.', left: 'You left the game.' };
      showFeedback(feedback, messages[result.status]);
    } catch (error) {
      // Refresh after a conflict so the next action uses the current database status.
      try { await loadGame(); } catch { /* Keep the original action error visible. */ }
      showFeedback(feedback, error.message);
    } finally {
      saving = false;
      userField.disabled = false;
      sessionField.disabled = !userField.value || !games.length;
      renderStatus();
    }
  }

  sessionField.addEventListener('change', () => {
    showFeedback(feedback, '');
    loadGame().catch(error => showFeedback(feedback, error.message));
  });
  userField.addEventListener('change', () => {
    identity.textContent = userField.value
      ? 'Demo: viewing as ' + userField.selectedOptions[0].textContent
      : 'Choose a player to get started.';
    sessionField.disabled = !userField.value || !games.length;
    sessionField.options[0].textContent = !userField.value ? 'Choose a player first'
      : games.length ? 'Choose a game…' : 'No games available';
    if (!userField.value) sessionField.value = '';
    showFeedback(feedback, '');
    loadGame().catch(error => showFeedback(feedback, error.message));
  });
  renderStatus();
}

function setupSearch(form) {
  const count = document.getElementById('result-count');
  const empty = document.getElementById('search-empty');
  const feedback = document.getElementById('search-response');
  const table = document.querySelector('#search-results tbody');
  let searchNumber = 0;

  function restoreFilters() {
    const params = new URLSearchParams(location.search);
    for (const name of ['sport_id', 'location_id', 'session_name']) {
      field(form, name).value = params.get(name) ?? '';
    }
  }

  async function search(updateUrl = false) {
    const number = ++searchNumber;
    const params = new URLSearchParams(Object.entries(values(form)).filter(([, value]) => value));
    if (updateUrl) history.replaceState(null, '', location.pathname + (params.size ? '?' + params : ''));
    empty.classList.remove('shown');
    renderRows(table, []);
    showFeedback(feedback, '');
    count.textContent = 'Loading…';
    try {
      const rows = await request('/search?' + params);
      if (number !== searchNumber) return;
      renderRows(table, rows.map(g => [
        g.session_id, g.session_name, g.sport_name, g.home_team + ' vs ' + g.away_team, g.location_name, 'Public'
      ]));
      count.textContent = rows.length + (rows.length === 1 ? ' game found' : ' games found');
      empty.classList.toggle('shown', rows.length === 0);
    } catch (error) {
      if (number !== searchNumber) return;
      count.textContent = 'Search unavailable';
      showFeedback(feedback, error.message);
    }
  }
  form.addEventListener('submit', event => {
    event.preventDefault();
    search(true);
  });
  form.addEventListener('reset', () => setTimeout(() => search(true), 0));
  restoreFilters();
  return search();
}

async function initialize(formsOnPage, search) {
  const options = await request('/options');
  for (const select of document.querySelectorAll('select[name=sport_id], select[name=pref_sport_id]')) {
    populate(select, options.sports, s => s.sport_id, s => s.sport_name);
  }
  for (const select of document.querySelectorAll('select[name=location_id]')) {
    populate(select, options.locations, l => l.location_id, l => l.location_name);
  }
  for (const select of document.querySelectorAll('select[name=user_id], select[name=owner_user_id]')) {
    populate(select, options.players, p => p.user_id, p => p.user_name);
  }

  if (forms.membership) {
    populate(field(forms.membership, 'team_id'), options.teams, t => t.team_id, t => t.team_name);
    renderRows(document.getElementById('directory-rows'), options.teams.map(t => [
      t.team_id, t.team_name, t.sport_name, t.owner_user_id + ' · ' + t.owner_name, t.member_names ?? '—'
    ]));
  }
  if (forms.location) {
    renderRows(document.getElementById('directory-rows'), options.locations.map(l => [
      l.location_id, l.location_name, l.location_availability ? 'Available' : 'Unavailable',
      l.opening_time.slice(0, 5), l.closing_time.slice(0, 5)
    ]));
  }

  for (const name of ['profile', 'team', 'membership', 'location']) {
    if (forms[name]) handleSubmit(forms[name], () => 'Preview validated. Database unchanged.');
  }
  if (forms.session) await setupSessions(options);
  if (forms.participation) await setupParticipation(forms.participation);
  if (search) await setupSearch(search);

  for (const form of formsOnPage) form.querySelectorAll('button[type=submit]').forEach(button => { button.disabled = false; });
}

const search = document.getElementById('search-form');
const formsOnPage = [...Object.values(forms), ...(search ? [search] : [])];
if (formsOnPage.length) {
  for (const form of formsOnPage) form.querySelectorAll('button[type=submit]').forEach(button => { button.disabled = true; });
  initialize(formsOnPage, search).catch(error => {
    for (const form of formsOnPage) {
      showFeedback(document.getElementById(form.dataset.feedback || 'search-response'), error.message);
    }
    if (search) document.getElementById('result-count').textContent = 'Search unavailable';
  });
}
