-- Run after create.sql in MySQL 8.0+.
-- Execute from the directory containing the CSV files.
-- Requires LOCAL INFILE to be enabled by the server and client.

LOAD DATA LOCAL INFILE 'sports.csv'
INTO TABLE SPORTS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(sport_id, sport_name);

LOAD DATA LOCAL INFILE 'locations.csv'
INTO TABLE LOCATIONS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(location_id, location_name, location_availability, opening_time, closing_time);

LOAD DATA LOCAL INFILE 'users.csv'
INTO TABLE USERS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(user_id, user_name, pref_sport_id, state, role, age, experience_level);

LOAD DATA LOCAL INFILE 'team.csv'
INTO TABLE TEAM
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(team_id, team_name, owner_user_id, sport_id);

LOAD DATA LOCAL INFILE 'game_session.csv'
INTO TABLE GAME_SESSION
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(session_id, session_name, is_public, sport_id, team1_id, team2_id, location_id);

LOAD DATA LOCAL INFILE 'team_participants.csv'
INTO TABLE TEAM_PARTICIPANTS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(team_participant_id, user_id, team_id);

LOAD DATA LOCAL INFILE 'session_participants.csv'
INTO TABLE SESSION_PARTICIPANTS
FIELDS TERMINATED BY ',' OPTIONALLY ENCLOSED BY '"'
LINES TERMINATED BY '\n'
IGNORE 1 LINES
(session_participants_id, status, user_id, session_id);
