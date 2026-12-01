-- GreatRec page queries for MySQL 8.4.
-- Run with your local MySQL admin account. These examples read data only.
USE greatrec_demo;

-- Home (index.html). The page shows navigation. This optional query summarizes its data.
SELECT
  (SELECT COUNT(*) FROM GAME_SESSION WHERE is_public = TRUE) AS public_games,
  (SELECT COUNT(*) FROM TEAM) AS teams,
  (SELECT COUNT(*) FROM LOCATIONS WHERE location_availability = TRUE) AS available_locations;

-- Profile (profile.html). The sport dropdown uses this directory.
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

-- Sessions (sessions.html). The invite and delete menus use the session list.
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

-- Participation (participation.html). Compare status before and after updating it
-- in the browser. After deleting the game, this query should also return no rows.
SELECT p.session_participants_id, p.session_id, u.user_id, u.user_name, p.status
FROM SESSION_PARTICIPANTS AS p
JOIN USERS AS u ON u.user_id = p.user_id
WHERE p.session_id = @session_id
ORDER BY p.session_participants_id;

-- Teams (teams.html). List each team's sport, owner, and roster member IDs.
SELECT t.team_id, t.team_name, s.sport_name, t.owner_user_id,
       u.user_name AS owner_name,
       (SELECT GROUP_CONCAT(p.user_id ORDER BY p.user_id SEPARATOR ', ')
        FROM TEAM_PARTICIPANTS AS p
        WHERE p.team_id = t.team_id) AS member_ids
FROM TEAM AS t
JOIN SPORTS AS s ON s.sport_id = t.sport_id
JOIN USERS AS u ON u.user_id = t.owner_user_id
ORDER BY t.team_name;

-- Locations (locations.html). Show the venue directory and operating hours.
SELECT location_id, location_name, location_availability, opening_time, closing_time
FROM LOCATIONS
ORDER BY location_name;

-- Search (search.html). Set an ID to NULL or the keyword to '' to clear a filter.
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
