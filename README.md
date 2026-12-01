# GreatRec

GreatRec is a CS 4347 project for organizing pickup sports. The original HTML/CSS/JavaScript dashboard and a small Node.js API run on the same local origin. MySQL stores the sport, venue, and roster directories, sessions, and participation. The Profile form and the edit forms on Teams and Locations are validation previews. The Teams and Locations tables read live data.

## Run locally

Follow the [MySQL setup guide](database/README.md) to install MySQL, load the seed data, and configure the app. After setup, run these commands from the GreatRec folder:

```sh
npm ci
npm start
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000).

## SQL queries by page

Open MySQL with `mysql -u root -p` (omit `-p` if your local root account has no password). At the `mysql>` prompt, select the database once:

```sql
USE greatrec_demo;
```

Copy any block below into MySQL. These queries only read data. You can also run them together using [database/page-queries.sql](database/page-queries.sql).

### Home

Count public games, teams, and available venues. This is a database summary for the Home page.

```sql
SELECT
  (SELECT COUNT(*) FROM GAME_SESSION WHERE is_public = TRUE) AS public_games,
  (SELECT COUNT(*) FROM TEAM) AS teams,
  (SELECT COUNT(*) FROM LOCATIONS WHERE location_availability = TRUE) AS available_locations;
```

### Profile

List sports for the dropdown and look up a sample player. The Profile form is a validation preview.

```sql
SELECT sport_id, sport_name
FROM SPORTS
ORDER BY sport_name;

-- Profile lookup for the demo. The current profile form is a validation preview.
SET @player_id = 2; -- Jamie Lee in the seed data.
SELECT u.user_id, u.user_name, u.state, u.age, u.experience_level,
       s.sport_name AS preferred_sport
FROM USERS AS u
LEFT JOIN SPORTS AS s ON s.sport_id = u.pref_sport_id
WHERE u.user_id = @player_id;
```

### Sessions

List games and show the sport, teams, and venue for a specific game. Use the session ID shown in the browser.

```sql
SELECT session_id, session_name, is_public
FROM GAME_SESSION
ORDER BY session_id DESC;

-- Replace 1 with the ID the browser displays after you create a demo game.
-- Run this SELECT again after deleting that game. It should return no rows.
SET @session_id = 1;
SELECT g.session_id, g.session_name, g.is_public, s.sport_name,
       h.team_name AS home_team, a.team_name AS away_team, l.location_name
FROM GAME_SESSION AS g
JOIN SPORTS AS s ON s.sport_id = g.sport_id
JOIN TEAM AS h ON h.team_id = g.team1_id
JOIN TEAM AS a ON a.team_id = g.team2_id
JOIN LOCATIONS AS l ON l.location_id = g.location_id
WHERE g.session_id = @session_id;
```

### Participation

Show who is registered and their current status. Use the same session ID before and after a browser update.

```sql
SET @session_id = 1; -- Replace 1 with your session ID.
-- in the browser. After deleting the game, this query should also return no rows.
SELECT p.session_participants_id, p.session_id, u.user_id, u.user_name, p.status
FROM SESSION_PARTICIPANTS AS p
JOIN USERS AS u ON u.user_id = p.user_id
WHERE p.session_id = @session_id
ORDER BY p.session_participants_id;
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

Find public games by sport, venue, and keyword. Set an ID to `NULL` or the keyword to an empty string to clear that filter.

```sql
-- Soccer at North Field uses sport 1 and location 1 in the supplied seed.
SET @search_sport_id = 1;
SET @search_location_id = 1;
SET @search_keyword = 'Soccer';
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
