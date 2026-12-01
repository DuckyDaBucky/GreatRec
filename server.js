import express from 'express';
import mysql from 'mysql2/promise';
import { fileURLToPath } from 'node:url';

const {
  DB_SOCKET, DB_HOST = '127.0.0.1', DB_PORT = '3306',
  DB_USER, DB_PASSWORD, DB_NAME, PORT = '3000'
} = process.env;
if (!DB_USER || !DB_PASSWORD || !DB_NAME) {
  throw new Error('Set DB_USER, DB_PASSWORD, and DB_NAME in .env.');
}
const db = mysql.createPool({
  ...(DB_SOCKET ? { socketPath: DB_SOCKET } : { host: DB_HOST, port: Number(DB_PORT) }),
  user: DB_USER,
  password: DB_PASSWORD,
  database: DB_NAME,
  connectionLimit: 5
});

const app = express();
app.disable('x-powered-by');
app.use('/api', (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  if (['POST', 'PUT', 'DELETE'].includes(req.method) &&
      (!req.is('application/json') || req.get('Sec-Fetch-Site') === 'cross-site')) {
    return res.status(415).json({ error: 'Use a same-origin JSON request.' });
  }
  next();
}, express.json({ limit: '8kb' }));

async function execute(sql, params = []) {
  const [result] = await db.execute(sql, params);
  return result;
}

function reject(status, message) {
  throw Object.assign(new Error(message), { status });
}

function id(value) {
  const number = String(value ?? '');
  if (!/^[1-9]\d{0,9}$/.test(number) || Number(number) > 2147483647) {
    reject(400, 'Choose valid records before submitting.');
  }
  return Number(number);
}

const sessionQuery = `
  SELECT g.session_id, g.session_name, g.is_public, g.team1_id, g.team2_id, s.sport_name, l.location_name,
         home.team_name AS home_team, away.team_name AS away_team
  FROM GAME_SESSION AS g
  JOIN SPORTS AS s ON s.sport_id = g.sport_id
  JOIN LOCATIONS AS l ON l.location_id = g.location_id
  JOIN TEAM AS home ON home.team_id = g.team1_id
  JOIN TEAM AS away ON away.team_id = g.team2_id`;

app.get('/api/options', async (req, res) => {
  const [sports, locations, teams, players] = await Promise.all([
    execute('SELECT sport_id, sport_name FROM SPORTS ORDER BY sport_name'),
    execute(`SELECT location_id, location_name, location_availability, opening_time, closing_time
             FROM LOCATIONS ORDER BY location_name`),
    execute(`SELECT t.team_id, t.team_name, t.sport_id, s.sport_name, t.owner_user_id, u.user_name AS owner_name,
                    (SELECT GROUP_CONCAT(member.user_name ORDER BY member.user_name, member.user_id SEPARATOR ', ')
                     FROM TEAM_PARTICIPANTS AS p
                     JOIN USERS AS member ON member.user_id = p.user_id
                     WHERE p.team_id = t.team_id) AS member_names
             FROM TEAM AS t
             JOIN SPORTS AS s ON s.sport_id = t.sport_id
             JOIN USERS AS u ON u.user_id = t.owner_user_id
             ORDER BY t.team_name`),
    execute('SELECT user_id, user_name FROM USERS ORDER BY user_name')
  ]);
  res.json({ sports, locations, teams, players });
});

app.get('/api/search', async (req, res) => {
  const { sport_id, location_id, session_name = '' } = req.query;
  if (typeof session_name !== 'string' || session_name.length > 100) {
    reject(400, 'Search keywords must be at most 100 characters.');
  }
  const sport = sport_id ? id(sport_id) : null;
  const location = location_id ? id(location_id) : null;
  const rows = await execute(`${sessionQuery}
    WHERE g.is_public = TRUE AND (? IS NULL OR g.sport_id = ?)
      AND (? IS NULL OR g.location_id = ?) AND LOCATE(?, g.session_name) > 0
    ORDER BY g.session_id DESC`,
  [sport, sport, location, location, session_name.trim()]);
  res.json(rows);
});

app.get('/api/sessions', async (req, res) => {
  res.json(await execute(`${sessionQuery} ORDER BY g.session_id DESC`));
});

app.post('/api/sessions', async (req, res) => {
  const { session_name, is_public, sport_id, team1_id, team2_id, location_id } = req.body ?? {};
  const name = typeof session_name === 'string' ? session_name.trim() : '';
  if (!name || name.length > 100 || !['0', '1'].includes(is_public)) {
    reject(400, 'Enter a match title of up to 100 characters and choose its visibility.');
  }
  const result = await execute(`
    INSERT INTO GAME_SESSION (session_name, is_public, sport_id, team1_id, team2_id, location_id)
    VALUES (?, ?, ?, ?, ?, ?)`,
  [name, Number(is_public), id(sport_id), id(team1_id), id(team2_id), id(location_id)]);
  res.status(201).json({ session_id: result.insertId });
});

app.delete('/api/sessions/:sessionId', async (req, res) => {
  const result = await execute('DELETE FROM GAME_SESSION WHERE session_id = ?', [id(req.params.sessionId)]);
  if (!result.affectedRows) reject(404, 'That game no longer exists.');
  res.status(204).end();
});

app.get('/api/sessions/:sessionId/participation', async (req, res) => {
  const sessionId = id(req.params.sessionId);
  const [session] = await execute(`${sessionQuery} WHERE g.session_id = ?`, [sessionId]);
  if (!session) reject(404, 'That game no longer exists.');
  const participants = await execute(`
    SELECT p.session_participants_id, p.user_id, u.user_name, p.session_id, p.status,
           p.team_id, t.team_name
    FROM SESSION_PARTICIPANTS AS p
    JOIN USERS AS u ON u.user_id = p.user_id
    LEFT JOIN TEAM AS t ON t.team_id = p.team_id
    WHERE p.session_id = ? ORDER BY p.session_participants_id`, [sessionId]);
  res.json({ session, participants });
});

app.post('/api/sessions/:sessionId/participation', async (req, res) => {
  const { user_id, team_id } = req.body ?? {};
  const teamId = id(team_id);
  const result = await execute(`
    INSERT INTO SESSION_PARTICIPANTS (status, user_id, session_id, team_id)
    SELECT 'invited', ?, session_id, ?
    FROM GAME_SESSION
    WHERE session_id = ? AND ? IN (team1_id, team2_id)`,
  [id(user_id), teamId, id(req.params.sessionId), teamId]);
  if (!result.affectedRows) reject(422, 'Choose the home or away team for this game.');
  res.status(201).json({ status: 'invited' });
});

app.put('/api/sessions/:sessionId/participation/:userId', async (req, res) => {
  const sessionId = id(req.params.sessionId);
  const userId = id(req.params.userId);
  const { status, current_status, team_id } = req.body ?? {};
  const [game] = await execute(
    'SELECT is_public, team1_id, team2_id FROM GAME_SESSION WHERE session_id = ?', [sessionId]);
  if (!game) reject(404, 'That game no longer exists.');
  const allowed = {
    invited: ['joined', 'declined'],
    joined: ['left'],
    declined: game.is_public ? ['joined'] : [],
    left: game.is_public ? ['joined'] : [],
    none: game.is_public ? ['joined'] : []
  };
  const savingTeamOnly = status === 'keep' && current_status !== 'none' && team_id !== undefined;
  if (!Object.hasOwn(allowed, current_status) || (!savingTeamOnly && !allowed[current_status].includes(status))) {
    reject(422, 'That participation change is unavailable.');
  }
  const nextStatus = savingTeamOnly ? current_status : status;
  const teamId = team_id == null || team_id === '' ? null : id(team_id);
  if (teamId !== null && ![game.team1_id, game.team2_id].includes(teamId)) {
    reject(422, 'Choose the home or away team for this game.');
  }

  if (current_status === 'none') {
    await execute('INSERT INTO SESSION_PARTICIPANTS (status, user_id, session_id, team_id) VALUES (?, ?, ?, ?)',
      [nextStatus, userId, sessionId, teamId]);
  } else {
    const result = await execute(`
      UPDATE SESSION_PARTICIPANTS
      SET status = ?, team_id = IF(?, ?, team_id)
      WHERE session_id = ? AND user_id = ? AND status = ?`,
    [nextStatus, team_id !== undefined, teamId, sessionId, userId, current_status]);
    if (!result.affectedRows) reject(409, 'The status changed. Reload the game details and try again.');
  }
  res.json({ status: nextStatus });
});

for (const file of [
  'index.html', 'profile.html', 'sessions.html', 'participation.html', 'teams.html',
  'locations.html', 'search.html', 'script.js', 'styles.css'
]) {
  app.get(file === 'index.html' ? ['/', '/index.html'] : '/' + file, (req, res) => {
    res.sendFile(fileURLToPath(new URL(file, import.meta.url)));
  });
}

app.use('/api', (req, res) => res.status(404).json({ error: 'API route not found.' }));
app.use((err, req, res, next) => {
  if (err.code === 'ER_CHECK_CONSTRAINT_VIOLATED' && err.message.includes('chk_different_teams')) {
    return res.status(422).json({ error: 'Select two different teams. A team cannot play against itself.' });
  }
  if (err.code === 'ER_SIGNAL_EXCEPTION') {
    return res.status(422).json({ error: 'Both teams must play the selected sport.' });
  }
  if (err.code === 'ER_NO_REFERENCED_ROW_2') {
    return res.status(422).json({ error: 'A selected record is unavailable. Refresh and try again.' });
  }
  if (err.code === 'ER_DUP_ENTRY') {
    return res.status(409).json({ error: 'This player already has a registration for that game.' });
  }
  if (err.status >= 400 && err.status < 500) {
    return res.status(err.status).json({ error: err.type ? 'Invalid request body.' : err.message });
  }
  console.error(err.code || err.message);
  res.status(500).json({ error: 'GreatRec could not complete the request.' });
});

await execute('SELECT 1');
app.listen(Number(PORT), '127.0.0.1', () => {
  console.log('GreatRec is running at http://127.0.0.1:' + PORT);
});
