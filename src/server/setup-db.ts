import { readFile } from 'node:fs/promises';
import { createConnection } from 'mysql2/promise';
import { config, getDbConfig } from './config';

const isTest = process.argv.includes('--test');
const database = isTest ? config.testDbName : config.db.database;

if (!/^[A-Za-z0-9_]+$/.test(database)) {
  throw new Error(`Nombre de base de datos inválido: ${database}`);
}
if (isTest && !database.endsWith('_test')) {
  throw new Error(`La base de datos de pruebas debe terminar en _test: ${database}`);
}

const admin = await createConnection({
  host: config.db.host,
  port: config.db.port,
  user: config.db.user,
  password: config.db.password,
  multipleStatements: true,
});

try {
  if (isTest) {
    await admin.query(`DROP DATABASE IF EXISTS \`${database}\``);
  }
  await admin.query(
    `CREATE DATABASE IF NOT EXISTS \`${database}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_spanish_ci`,
  );
} finally {
  await admin.end();
}

const connection = await createConnection({
  ...getDbConfig(database),
  multipleStatements: true,
});

try {
  const schema = await readFile(new URL('../../db/schema.sql', import.meta.url), 'utf8');
  await connection.query(schema);
  const seed = await readFile(new URL('../../db/seed.sql', import.meta.url), 'utf8');
  await connection.query(seed);
} finally {
  await connection.end();
}

console.log(`Base de datos "${database}" lista`);
