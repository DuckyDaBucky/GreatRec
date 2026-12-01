# GreatRec

GreatRec is a CS 4347 project for organizing pickup sports. The original HTML/CSS/JavaScript dashboard and a small Node.js API run on the same local origin. MySQL stores the sport, venue, and roster directories, sessions, and participation. The Profile form and the edit forms on Teams and Locations are validation previews. The Teams and Locations tables read live data.

## Run locally

Follow the [MySQL setup guide](database/README.md) to install MySQL, load the seed data, and configure the app. After setup, run these commands from the GreatRec folder:

```sh
npm ci
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

For an existing installation, follow the [team invitation database upgrade](database/README.md#update-an-existing-database-for-team-invitations).

In **Sessions**, choose a game, player, and home or away team when inviting. On **Participation**, select **Save team only** to change a player’s team and keep their current status.

## Browse the database visually

Run `npm run db:studio`, then open [Drizzle Studio](https://local.drizzle.studio).
Keep the command running while browsing. Studio connects to your existing MySQL
database and lists its tables and records.

The local setup uses a read-only `greatrec_viewer` account. Its credentials are
stored in the ignored `.env` file as `DB_STUDIO_USER` and `DB_STUDIO_PASSWORD`;
it uses the same database and socket settings as the app. On another computer,
create a local viewer account with `SELECT, SHOW VIEW` on `greatrec_demo.*` and
set those two variables before starting Studio.

## SQL queries by page

Open MySQL with `mysql -u root -p` (omit `-p` if your local root account has no password). At the `mysql>` prompt, select the database once:

```sql
USE greatrec_demo;
```

Copy any block below. Each block starts with no filters, so it shows all relevant rows by default. The queries only read table data. Run the full set with [database/page-queries.sql](database/page-queries.sql).

### Home

Count public games, teams, and available venues.

```sql
SELECT
  (SELECT COUNT(*) FROM GAME_SESSION WHERE is_public = TRUE) AS public_games,
  (SELECT COUNT(*) FROM TEAM) AS teams,
  (SELECT COUNT(*) FROM LOCATIONS WHERE location_availability = TRUE) AS available_locations;
```

### Profile

List sports and player profiles. Set `@player_id` to a user ID to look up one player. The website’s Profile form is a validation preview.

```sql
SELECT sport_id, sport_name
FROM SPORTS
ORDER BY sport_name;

-- Optional filter. Leave NULL to show all players.
SET @player_id = NULL;
SELECT u.user_id, u.user_name, u.state, u.age, u.experience_level,
       s.sport_name AS preferred_sport
FROM USERS AS u
LEFT JOIN SPORTS AS s ON s.sport_id = u.pref_sport_id
WHERE @player_id IS NULL OR u.user_id = @player_id
ORDER BY u.user_name, u.user_id;
```

### Sessions

List all games, including private games, with their sport, teams, and venue. Set `@session_id` to a game ID to see one game.

```sql
SET @session_id = NULL;
SELECT g.session_id, g.session_name, g.is_public, s.sport_name,
       h.team_name AS home_team, a.team_name AS away_team, l.location_name
FROM GAME_SESSION AS g
JOIN SPORTS AS s ON s.sport_id = g.sport_id
JOIN TEAM AS h ON h.team_id = g.team1_id
JOIN TEAM AS a ON a.team_id = g.team2_id
JOIN LOCATIONS AS l ON l.location_id = g.location_id
WHERE @session_id IS NULL OR g.session_id = @session_id
ORDER BY g.session_id DESC;
```

### Participation

List players’ registrations, assigned teams, and status across all games. Earlier invitations can have a blank team. Set `@session_id` to a game ID to see its registrations.

```sql
SET @session_id = NULL;
SELECT p.session_participants_id, g.session_id, g.session_name,
       u.user_id, u.user_name, t.team_name AS assigned_team, p.status
FROM SESSION_PARTICIPANTS AS p
JOIN GAME_SESSION AS g ON g.session_id = p.session_id
JOIN USERS AS u ON u.user_id = p.user_id
LEFT JOIN TEAM AS t ON t.team_id = p.team_id
WHERE @session_id IS NULL OR g.session_id = @session_id
ORDER BY g.session_id DESC, p.session_participants_id;
```

### Teams

List each team’s sport, owner, and roster member IDs.

```sql
SELECT t.team_id, t.team_name, s.sport_name, t.owner_user_id,
       u.user_name AS owner_name,
       (SELECT GROUP_CONCAT(p.user_id ORDER BY p.user_id SEPARATOR ', ')
        FROM TEAM_PARTICIPANTS AS p
        WHERE p.team_id = t.team_id) AS member_ids
FROM TEAM AS t
JOIN SPORTS AS s ON s.sport_id = t.sport_id
JOIN USERS AS u ON u.user_id = t.owner_user_id
ORDER BY t.team_name;
```

### Locations

List facilities, availability, and operating hours.

```sql
SELECT location_id, location_name, location_availability, opening_time, closing_time
FROM LOCATIONS
ORDER BY location_name;
```

### Search

List public games. To narrow the results, set a sport ID, a location ID, or a title keyword at the top of the block.

```sql
SET @search_sport_id = NULL;
SET @search_location_id = NULL;
SET @search_keyword = '';
SELECT g.session_id, g.session_name, s.sport_name, l.location_name,
       h.team_name AS home_team, a.team_name AS away_team
FROM GAME_SESSION AS g
JOIN SPORTS AS s ON s.sport_id = g.sport_id
JOIN LOCATIONS AS l ON l.location_id = g.location_id
JOIN TEAM AS h ON h.team_id = g.team1_id
JOIN TEAM AS a ON a.team_id = g.team2_id
WHERE g.is_public = TRUE
  AND (@search_sport_id IS NULL OR g.sport_id = @search_sport_id)
  AND (@search_location_id IS NULL OR g.location_id = @search_location_id)
  AND LOCATE(@search_keyword, g.session_name) > 0
ORDER BY g.session_id DESC;
```
