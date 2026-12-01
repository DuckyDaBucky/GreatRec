# GreatRec

GreatRec is a CS 4347 project for finding and organizing pickup sports games. The Phase 3 dashboard uses HTML, CSS, and JavaScript. `database/` contains the separate MySQL schema and sample data from the team’s Phase 3 submission.

## Open the dashboard

Open `index.html` in a browser. The dashboard includes Profile, Sessions, Participation, Teams, Locations, and Search. This version filters sample rows in the browser and uses JavaScript for form validation and simulated participation updates. Use the team’s database-connected build for the graded live demo.

## Set up a fresh demo database

Use MySQL 8.0 or newer. In a new, empty database named `greatrec_demo`, run `create.sql` and then `load.sql` from inside `database/`. **`create.sql` drops the GreatRec tables in the selected database.** Leave your main database out of the reset. The loader uses `LOAD DATA LOCAL INFILE`, which must be enabled on the MySQL server and client.

```sh
cd database
mysql -u YOUR_USER -p -e 'CREATE DATABASE greatrec_demo'
mysql -u YOUR_USER -p greatrec_demo < create.sql
mysql --local-infile=1 -u YOUR_USER -p greatrec_demo < load.sql
```

To verify that the sample sessions loaded, run this query. The original seed data returns four public sessions, including two soccer sessions.

```sql
SELECT g.session_name, s.sport_name, l.location_name
FROM GAME_SESSION AS g
JOIN SPORTS AS s ON s.sport_id = g.sport_id
JOIN LOCATIONS AS l ON l.location_id = g.location_id
WHERE g.is_public = TRUE
ORDER BY g.session_id;
```

## Rehearse the live TA demo

Use `TA Demo Soccer` as the throwaway session name. Divide the speaking parts among your teammates and adjust this five-minute run of show to your slot.

| Time | Show the TA | What to say |
| --- | --- | --- |
| 0:00–0:30 | Home and navigation | Pickup games are hard to coordinate in a group chat. GreatRec puts teams, venues, and attendance in one place. |
| 0:30–1:00 | ER diagram | `GAME_SESSION` references a sport, location, and two teams. `SESSION_PARTICIPANTS` links users to sessions and stores each user's status. The unique user/session pair prevents duplicate registrations. |
| 1:00–2:00 | Create a public soccer session with two different soccer teams, find it via Search, and refresh | The search results come from the database. Go to your preopened MySQL tab and confirm the new row. With the supplied seed data, use North Stars, City Strikers, and North Field. |
| 2:00–3:00 | Invite a player and accept the invitation, or use an implemented update form | Show the before and after values in the browser and in MySQL. Show one working query or report that joins related tables. |
| 3:00–4:00 | Validate an error, then delete the throwaway record using an implemented delete control | Try using the same team twice. Show the error and confirm no bad row was written. Delete the demo record and refresh to show that it’s gone. If your UI deletes a different record type, set up a disposable example of that type. |
| 4:00–5:00 | Show a correction from earlier feedback | Pick an actual correction from your submission feedback. Show it working and explain the rule it enforces. |

Before presenting, verify that the live UI loads its sport, team, and location options from MySQL and uses valid database IDs. The Phase 3 sample names and sport IDs differ in places from the SQL seed, and the SQL schema requires two teams when a session is created. Refresh after each write during rehearsal and verify the corresponding row. Keep the dashboard, ER diagram, and MySQL query tabs queued up. The static dashboard is a fallback for explaining the interface if the live build fails.
