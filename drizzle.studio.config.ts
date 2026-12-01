import { defineConfig } from 'drizzle-kit';

const { DB_HOST = '127.0.0.1', DB_PORT = '3306', DB_SOCKET,
  DB_NAME, DB_STUDIO_USER, DB_STUDIO_PASSWORD } = process.env;

if (!DB_NAME || !DB_STUDIO_USER || !DB_STUDIO_PASSWORD) {
  throw new Error('Set DB_NAME, DB_STUDIO_USER, and DB_STUDIO_PASSWORD in .env.');
}

const url = new URL(`mysql://${DB_HOST}:${DB_PORT}`);
url.username = DB_STUDIO_USER;
url.password = DB_STUDIO_PASSWORD;
url.pathname = `/${DB_NAME}`;
if (DB_SOCKET) url.searchParams.set('socketPath', DB_SOCKET);

export default defineConfig({
  dialect: 'mysql',
  dbCredentials: { url: url.toString() },
});
