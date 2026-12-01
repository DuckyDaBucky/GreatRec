-- Run after load.sql, or by itself on an already-seeded GreatRec database.
-- Adds the named teams only when missing. Existing teams and sessions are preserved.
INSERT INTO TEAM (team_name, owner_user_id, sport_id)
SELECT starter.team_name, IF(starter.first_owner, owners.first_id, owners.last_id), s.sport_id
FROM (
    SELECT 'Volleyball' AS sport_name, 'Net Setters' AS team_name, TRUE AS first_owner
    UNION ALL SELECT 'Volleyball', 'Block Party', FALSE
    UNION ALL SELECT 'Badminton', 'Shuttle Squad', TRUE
    UNION ALL SELECT 'Badminton', 'Clear Aces', FALSE
) AS starter
JOIN SPORTS AS s ON s.sport_name = starter.sport_name
CROSS JOIN (
    SELECT MIN(user_id) AS first_id, MAX(user_id) AS last_id
    FROM USERS
    WHERE role = 'manager'
) AS owners
WHERE owners.first_id IS NOT NULL
  AND NOT EXISTS (
      SELECT 1
      FROM TEAM AS t
      WHERE t.sport_id = s.sport_id AND t.team_name = starter.team_name
  );
