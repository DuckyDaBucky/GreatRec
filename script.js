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
  const inviteSession = field(invite, 'session_id');
  const inviteTeam = field(invite, 'team_id');
  let games = [];

  function loadInviteTeams() {
    const game = games.find(g => String(g.session_id) === inviteSession.value);
    const sides = game ? [
      { teamId: game.team1_id, label: 'Home: ' + game.home_team },
      { teamId: game.team2_id, label: 'Away: ' + game.away_team }
    ] : [];
    populate(inviteTeam, sides, side => side.teamId, side => side.label);
    inviteTeam.options[0].textContent = game ? 'Select a team' : 'Select a session first';
  }

  const loadSessions = async () => {
    games = await request('/sessions');
    for (const form of [invite, remove]) {
      populate(field(form, 'session_id'), games, g => g.session_id, g => g.session_name + ' (#' + g.session_id + ')');
    }
    loadInviteTeams();
  };
  inviteSession.addEventListener('change', () => {
    inviteTeam.value = '';
    loadInviteTeams();
  });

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
    inviteSession.value = game.session_id;
    inviteTeam.value = '';
    loadInviteTeams();
    return 'Created ' + data.session_name.trim() + ' (#' + game.session_id + ').';
  });
  handleSubmit(invite, async data => {
    await request('/sessions/' + data.session_id + '/participation', 'POST', {
      user_id: data.user_id,
      team_id: data.team_id
    });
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
  const action = field(form, 'status');
  const statusLabel = document.getElementById('current-status');
  const teamField = field(form, 'team_id');
  const submit = form.querySelector('button[type=submit]');
  const detailPanel = document.getElementById('game-details');
  const table = document.getElementById('participant-rows');
  const feedback = document.getElementById(form.dataset.feedback);
  let game;
  let currentStatus;
  let loadNumber = 0;

  populate(sessionField, games, g => g.session_id, g => g.session_name + ' (#' + g.session_id + ')');

  function renderStatus() {
    const participant = game?.participants.find(p => String(p.user_id) === userField.value);
    currentStatus = participant?.status ?? 'none';
    const ready = game && userField.value;
    const actions = ready && (game.session.is_public || ['invited', 'joined'].includes(currentStatus))
      ? [...participationActions[currentStatus]] : [];
    if (participant) actions.push(['keep', 'Save team only']);

    teamField.disabled = !actions.length;
    teamField.replaceChildren(new Option(ready ? 'Unassigned' : 'Choose a session and player', ''));
    if (ready) {
      const { team1_id, team2_id, home_team, away_team } = game.session;
      teamField.append(new Option('Home: ' + home_team, team1_id), new Option('Away: ' + away_team, team2_id));
      teamField.value = participant?.team_id ?? '';
    }

    action.replaceChildren(new Option('Select action', ''), ...actions.map(([value, label]) => new Option(label, value)));
    action.disabled = !actions.length;
    submit.textContent = 'Update status';
    statusLabel.textContent = ready
      ? (currentStatus === 'none' ? 'No registration' : capitalize(currentStatus))
      : 'Choose a session and player';
  }

  async function loadGame() {
    const number = ++loadNumber;
    game = undefined;
    renderStatus();
    detailPanel.replaceChildren();
    renderRows(table, []);
    if (!sessionField.value) return;
    const result = await request('/sessions/' + sessionField.value + '/participation');
    if (number !== loadNumber) return;
    game = result;
    const { session, participants } = game;
    for (const [label, value] of [
      ['Session', session.session_id + ' · ' + session.session_name],
      ['Sport', session.sport_name],
      ['Teams', session.home_team + ' vs ' + session.away_team],
      ['Location', session.location_name],
      ['Visibility', session.is_public ? 'Public' : 'Private']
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
    renderRows(table, participants.map(p => [
      p.session_participants_id, p.user_id, p.user_name, p.session_id, p.team_name ?? 'Unassigned', capitalize(p.status)
    ]));
    renderStatus();
  }

  sessionField.addEventListener('change', () => {
    showFeedback(feedback, '');
    loadGame().catch(error => showFeedback(feedback, error.message));
  });
  userField.addEventListener('change', () => {
    showFeedback(feedback, '');
    renderStatus();
  });
  action.addEventListener('change', () => {
    submit.textContent = action.value === 'keep' ? 'Save team' : 'Update status';
  });
  handleSubmit(form, async data => {
    if (!data.status || !game) return 'Choose an available action.';
    const result = await request('/sessions/' + data.session_id + '/participation/' + data.user_id,
      'PUT', { current_status: currentStatus, status: data.status, team_id: data.team_id });
    await loadGame();
    return data.status === 'keep' ? 'Team saved.' : 'Status saved as ' + capitalize(result.status) + '.';
  });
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

  for (const form of formsOnPage) form.querySelector('button[type=submit]').disabled = false;
}

const search = document.getElementById('search-form');
const formsOnPage = [...Object.values(forms), ...(search ? [search] : [])];
if (formsOnPage.length) {
  for (const form of formsOnPage) form.querySelector('button[type=submit]').disabled = true;
  initialize(formsOnPage, search).catch(error => {
    for (const form of formsOnPage) {
      showFeedback(document.getElementById(form.dataset.feedback || 'search-response'), error.message);
    }
    if (search) document.getElementById('result-count').textContent = 'Search unavailable';
  });
}
