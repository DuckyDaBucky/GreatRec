# MySQL setup

If GreatRec is already set up on your computer, start MySQL, run `npm start` from the GreatRec folder, and open [http://127.0.0.1:3000](http://127.0.0.1:3000). Follow the steps below once for a fresh setup.

### 1. Get the files and install the tools

- Clone this repository with `git clone https://github.com/DuckyDaBucky/GreatRec.git` or use **Code → Download ZIP** and extract it. Get the seven seed CSVs from your team's **Phase 3 Task C ZIP**. Put those CSVs alongside `create.sql` and `load.sql` in `database/`.
- Install [Node.js 22 or newer](https://nodejs.org/en/download) and MySQL Community Server 8.4 with the `mysql` command-line client. On Windows or Linux, use the [MySQL installation guide](https://dev.mysql.com/doc/refman/8.4/en/installing.html) for your OS and start the MySQL service. On Windows, add MySQL's `bin` folder to your PATH or use the full path to `mysql.exe`.
- On macOS with Homebrew, install and start [MySQL 8.4](https://formulae.brew.sh/formula/mysql%408.4). The last line makes the `mysql` command available in that Terminal tab.

  ```sh
  brew install mysql@8.4
  brew services start mysql@8.4
  export PATH="$(brew --prefix mysql@8.4)/bin:$PATH"
  ```

### 2. Create and seed the database

Open Terminal or PowerShell in the GreatRec project folder. Run:

```sh
cd database
mysql --local-infile=1 --show-warnings -u root -p
```

Enter your **MySQL root password** when prompted. If your local Homebrew install has no root password, omit `-p`.

At the `mysql>` prompt, run this line first:

```sql
CREATE DATABASE greatrec_demo;
```

**Continue only if creation succeeds.** If `greatrec_demo` already exists, reuse it if it holds your GreatRec data. Skip the import on an existing database because `create.sql` drops GreatRec tables in the selected database.

With the newly created database, run:

```sql
USE greatrec_demo;
SOURCE create.sql
SET @previous_local_infile = @@GLOBAL.local_infile;
SET GLOBAL local_infile = ON;
SOURCE load.sql
SET GLOBAL local_infile = @previous_local_infile;
SOURCE seed-extra-teams.sql
SHOW TABLES;
SELECT session_id, session_name FROM GAME_SESSION
WHERE is_public = TRUE ORDER BY session_id;
```

You should see **seven tables** and **four public games**, including **Weekend Soccer Match**. The `SOURCE` commands read files from the directory where you launched `mysql`. If a CSV is missing, check that all seven original seed files are in `database/`.

### Starter teams and existing databases

The original CSVs load six teams. `seed-extra-teams.sql` adds four more so every sport has two starter teams:

| Sport | Starter teams |
| --- | --- |
| Soccer | North Stars, City Strikers |
| Basketball | Downtown Hoops, East Ballers |
| Tennis | Court Aces, Topspin Club |
| Volleyball | Net Setters, Block Party |
| Badminton | Shuttle Squad, Clear Aces |

If your GreatRec database already has the original seeds, open MySQL as an admin **from the `database/` folder** and run:

```sql
USE greatrec_demo;
SOURCE seed-extra-teams.sql
```

The starter-team script adds missing names and leaves existing teams, rosters, and games in place. It uses the sports and manager accounts from the original seed data.

Verify the teams in MySQL:

```sql
SELECT s.sport_name, t.team_name
FROM TEAM AS t
JOIN SPORTS AS s ON s.sport_id = t.sport_id
ORDER BY s.sport_name, t.team_name;
```

In the app, open **Teams** to see the full list. On **Sessions**, choose the sport first, then select its home and away teams. Refresh the page after adding seeds while the app is open.

### Update an existing database for team invitations

If you previously installed GreatRec, use your MySQL admin account to add the team column once. From the `database/` folder, open `mysql`, then run the schema change if the column is missing. Run the grant once the account and column are in place.

```sql
USE greatrec_demo;
SOURCE add-invitation-team.sql
GRANT UPDATE (team_id) ON greatrec_demo.SESSION_PARTICIPANTS TO 'greatrec_app'@'localhost';
```

The update preserves the games, rosters, and registrations you already have. Earlier registrations remain unassigned. Fresh installations get the column from `create.sql`.

### 3. Create the local app account

Still at `mysql>`, replace `REPLACE_WITH_YOUR_OWN_PASSWORD` below with a strong local password. A random string of letters and numbers is easy to copy into `.env`.

```sql
CREATE USER 'greatrec_app'@'localhost' IDENTIFIED BY 'REPLACE_WITH_YOUR_OWN_PASSWORD';
GRANT SELECT ON greatrec_demo.SPORTS TO 'greatrec_app'@'localhost';
GRANT SELECT ON greatrec_demo.LOCATIONS TO 'greatrec_app'@'localhost';
GRANT SELECT (user_id, user_name) ON greatrec_demo.USERS TO 'greatrec_app'@'localhost';
GRANT SELECT ON greatrec_demo.TEAM TO 'greatrec_app'@'localhost';
GRANT SELECT ON greatrec_demo.TEAM_PARTICIPANTS TO 'greatrec_app'@'localhost';
GRANT SELECT, INSERT, DELETE ON greatrec_demo.GAME_SESSION TO 'greatrec_app'@'localhost';
GRANT SELECT, INSERT, UPDATE (status, team_id) ON greatrec_demo.SESSION_PARTICIPANTS TO 'greatrec_app'@'localhost';
```

If you already have the GreatRec app account and its password, use those credentials. Type `exit` to return to your shell.

### 4. Configure and start GreatRec

From the project folder, copy `.env.example` to a file named `.env`.

- macOS or Linux: `cp .env.example .env`
- Windows PowerShell: `Copy-Item .env.example .env`

Open `.env` in a text editor and set `DB_PASSWORD` to the app account password you just chose. The example uses `127.0.0.1:3306`. If your local MySQL server uses a different port, change `DB_PORT`. On macOS or Linux, you can also set `DB_SOCKET` to the path shown by `SELECT @@socket;` to connect over a Unix socket. Keep `.env` and the seed CSVs in your local copy.

From the project folder containing `package.json`, run:

```sh
npm ci
npm start
```

Keep this Terminal tab open. Visit [http://127.0.0.1:3000](http://127.0.0.1:3000), click **Search**, and look for **Weekend Soccer Match**. If the server reports a connection error, check that MySQL is running and that the account, password, and port in `.env` match your installation.

For copy-paste SQL examples, see [SQL queries by page](../README.md#sql-queries-by-page).
