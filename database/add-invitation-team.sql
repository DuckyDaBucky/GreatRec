-- Apply once to a GreatRec database created before invitations had team assignments.
ALTER TABLE SESSION_PARTICIPANTS
    ADD COLUMN team_id INT NULL DEFAULT NULL AFTER session_id,
    ADD CONSTRAINT fk_session_participant_team FOREIGN KEY (team_id)
        REFERENCES TEAM(team_id) ON DELETE SET NULL ON UPDATE RESTRICT;
