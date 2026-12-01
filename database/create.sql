-- MySQL 8.0 schema based on Phase 2 table
-- Run this file first, then load.sql.

-- Reset: drop tables so the script can be rerun.
-- Dropping a table also drops the triggers attached to it.

DROP TABLE IF EXISTS SESSION_PARTICIPANTS;
DROP TABLE IF EXISTS TEAM_PARTICIPANTS;
DROP TABLE IF EXISTS GAME_SESSION;
DROP TABLE IF EXISTS TEAM;
DROP TABLE IF EXISTS USERS;
DROP TABLE IF EXISTS LOCATIONS;
DROP TABLE IF EXISTS SPORTS;

-- Base tables (no dependencies on other tables)

-- SPORTS: list of sports that can be played (for example, soccer, basketball).
CREATE TABLE SPORTS (
    sport_id   INT         NOT NULL AUTO_INCREMENT,
    sport_name VARCHAR(50) NOT NULL,
    PRIMARY KEY (sport_id)
);

-- LOCATIONS: places where game sessions are held, with opening hours.
CREATE TABLE LOCATIONS (
    location_id           INT          NOT NULL AUTO_INCREMENT,
    location_name         VARCHAR(100) NOT NULL,
    location_availability BOOLEAN      NOT NULL DEFAULT TRUE,
    opening_time          TIME         NOT NULL DEFAULT '08:00:00',
    closing_time          TIME         NOT NULL DEFAULT '22:00:00',
    PRIMARY KEY (location_id),
    CONSTRAINT chk_location_hours CHECK (opening_time < closing_time)
);

-- Tables that depend on the base tables

-- USERS: people using the system. The preferred sport is optional, so if that
-- sport is deleted the user stays and the preference becomes NULL.
CREATE TABLE USERS (
    user_id          INT          NOT NULL AUTO_INCREMENT,
    user_name        VARCHAR(100) NOT NULL,
    pref_sport_id    INT          NULL     DEFAULT NULL,
    state            VARCHAR(50)  NULL     DEFAULT NULL,
    role             VARCHAR(20)  NOT NULL DEFAULT 'player',
    age              INT          NULL     DEFAULT NULL,
    experience_level VARCHAR(20)  NOT NULL DEFAULT 'beginner',
    PRIMARY KEY (user_id),
    CONSTRAINT chk_user_role  CHECK (role IN ('player', 'admin', 'manager')),
    CONSTRAINT chk_user_level CHECK (experience_level IN ('beginner', 'intermediate', 'advanced')),
    CONSTRAINT chk_user_age   CHECK (age IS NULL OR age > 0),
    CONSTRAINT fk_users_sport FOREIGN KEY (pref_sport_id)
        REFERENCES SPORTS(sport_id) ON DELETE SET NULL ON UPDATE RESTRICT
);

-- TEAM: a team owned by one user and playing one sport.
-- An owner cannot be deleted while they still own teams (RESTRICT).
CREATE TABLE TEAM (
    team_id       INT          NOT NULL AUTO_INCREMENT,
    team_name     VARCHAR(100) NOT NULL,
    owner_user_id INT          NOT NULL,
    sport_id      INT          NOT NULL,
    PRIMARY KEY (team_id),
    CONSTRAINT fk_team_owner FOREIGN KEY (owner_user_id)
        REFERENCES USERS(user_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_team_sport FOREIGN KEY (sport_id)
        REFERENCES SPORTS(sport_id) ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- GAME_SESSION: a match between two different teams at one location.
CREATE TABLE GAME_SESSION (
    session_id   INT          NOT NULL AUTO_INCREMENT,
    session_name VARCHAR(100) NOT NULL,
    is_public    BOOLEAN      NOT NULL DEFAULT TRUE,
    sport_id     INT          NOT NULL,
    team1_id     INT          NOT NULL,
    team2_id     INT          NOT NULL,
    location_id  INT          NOT NULL,
    PRIMARY KEY (session_id),
    CONSTRAINT chk_different_teams CHECK (team1_id <> team2_id),
    CONSTRAINT fk_session_sport FOREIGN KEY (sport_id)
        REFERENCES SPORTS(sport_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_session_team1 FOREIGN KEY (team1_id)
        REFERENCES TEAM(team_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_session_team2 FOREIGN KEY (team2_id)
        REFERENCES TEAM(team_id) ON DELETE RESTRICT ON UPDATE RESTRICT,
    CONSTRAINT fk_session_location FOREIGN KEY (location_id)
        REFERENCES LOCATIONS(location_id) ON DELETE RESTRICT ON UPDATE RESTRICT
);

-- 3. Junction tables (many-to-many relationships)

-- TEAM_PARTICIPANTS: which users belong to which teams.
-- Deleting a user or a team removes the matching membership rows (CASCADE).
CREATE TABLE TEAM_PARTICIPANTS (
    team_participant_id INT NOT NULL AUTO_INCREMENT,
    user_id             INT NOT NULL,
    team_id             INT NOT NULL,
    PRIMARY KEY (team_participant_id),
    CONSTRAINT uq_team_membership UNIQUE (user_id, team_id),
    CONSTRAINT fk_team_participant_user FOREIGN KEY (user_id)
        REFERENCES USERS(user_id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT fk_team_participant_team FOREIGN KEY (team_id)
        REFERENCES TEAM(team_id) ON DELETE CASCADE ON UPDATE RESTRICT
);

-- SESSION_PARTICIPANTS: which users registered for which game sessions,
-- with their status and optional team for that game.
-- Deleting a user or a session removes the registrations.
CREATE TABLE SESSION_PARTICIPANTS (
    session_participants_id INT         NOT NULL AUTO_INCREMENT,
    status                  VARCHAR(20) NOT NULL DEFAULT 'invited',
    user_id                 INT         NOT NULL,
    session_id              INT         NOT NULL,
    team_id                 INT         NULL DEFAULT NULL,
    PRIMARY KEY (session_participants_id),
    CONSTRAINT chk_participant_status
        CHECK (status IN ('invited', 'joined', 'declined', 'left')),
    CONSTRAINT uq_session_registration UNIQUE (user_id, session_id),
    CONSTRAINT fk_session_participant_user FOREIGN KEY (user_id)
        REFERENCES USERS(user_id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT fk_session_participant_session FOREIGN KEY (session_id)
        REFERENCES GAME_SESSION(session_id) ON DELETE CASCADE ON UPDATE RESTRICT,
    CONSTRAINT fk_session_participant_team FOREIGN KEY (team_id)
        REFERENCES TEAM(team_id) ON DELETE SET NULL ON UPDATE RESTRICT
);

-- Triggers: cross-table sport consistency
-- Phase 2 requires both teams in a session to play the session's sport.
-- MySQL cannot express that with a CHECK constraint, so
-- these triggers enforce it.
DELIMITER $$

-- Rule: reject a new session unless both teams play the session's sport.
CREATE TRIGGER trg_session_sport_insert BEFORE INSERT ON GAME_SESSION
FOR EACH ROW
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM TEAM t1 CROSS JOIN TEAM t2
        WHERE t1.team_id = NEW.team1_id
          AND t2.team_id = NEW.team2_id
          AND t1.sport_id = NEW.sport_id
          AND t2.sport_id = NEW.sport_id
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Both teams must play the session sport';
    END IF;
END$$

-- Rule: the same check applies when an existing session is updated.
CREATE TRIGGER trg_session_sport_update BEFORE UPDATE ON GAME_SESSION
FOR EACH ROW
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM TEAM t1 CROSS JOIN TEAM t2
        WHERE t1.team_id = NEW.team1_id
          AND t2.team_id = NEW.team2_id
          AND t1.sport_id = NEW.sport_id
          AND t2.sport_id = NEW.sport_id
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Both teams must play the session sport';
    END IF;
END$$

-- Rule: do not let a team change sport since that would make an existing session invalid.
CREATE TRIGGER trg_team_sport_update BEFORE UPDATE ON TEAM
FOR EACH ROW
BEGIN
    IF NEW.sport_id <> OLD.sport_id AND EXISTS (
        SELECT 1
        FROM GAME_SESSION gs
        WHERE (gs.team1_id = OLD.team_id OR gs.team2_id = OLD.team_id)
          AND gs.sport_id <> NEW.sport_id
    ) THEN
        SIGNAL SQLSTATE '45000'
            SET MESSAGE_TEXT = 'Team sport conflicts with an existing session';
    END IF;
END$$

DELIMITER ;