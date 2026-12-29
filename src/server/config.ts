export const config = {
  port: Number(Bun.env.PORT ?? 3000),
  db: {
    host: Bun.env.DB_HOST ?? '127.0.0.1',
    port: Number(Bun.env.DB_PORT ?? 3306),
    user: Bun.env.DB_USER ?? 'root',
    password: Bun.env.DB_PASSWORD ?? '',
    database: Bun.env.DB_NAME ?? 'videochat',
  },
  testDbName: Bun.env.TEST_DB_NAME ?? 'videochat_test',
  allowedOrigins: (Bun.env.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
} as const;

export function getDbConfig(database: string = config.db.database) {
  return {
    host: config.db.host,
    port: config.db.port,
    user: config.db.user,
    password: config.db.password,
    database,
  };
}
