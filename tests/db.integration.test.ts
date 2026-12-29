import { afterAll, expect, test } from 'bun:test';
import { config } from '../src/server/config';
import { closePool } from '../src/server/db';
import { RepositoryError, createMysqlRepository } from '../src/server/repository';

// Run with a test database only:
//   bun run db:setup:test
//   DB_NAME=videochat_test RUN_DB_TESTS=1 bun test tests/db.integration.test.ts
const enabled = Bun.env.RUN_DB_TESTS === '1' && config.db.database.endsWith('_test');
const dbTest = enabled ? test : test.skip;

afterAll(async () => {
  if (enabled) await closePool();
});

dbTest('persists rooms and queries defenders/judges in MySQL', async () => {
  const repo = createMysqlRepository();
  const suffix = crypto.randomUUID().slice(0, 8);
  const defenderEmail = `integrante_${suffix}@uvm.edu.ve`;
  const careers = await repo.listCareers();
  expect(careers.length).toBeGreaterThanOrEqual(5);
  const careerId = careers[0]!.id;

  const created = await repo.createThesis({
    title: `Tesis integración ${suffix}`,
    description: 'Prueba contra MySQL real',
    defenders: [
      {
        firstName: 'Ana',
        lastName: 'Pérez',
        idCard: `C-${suffix}`,
        email: defenderEmail,
        careerId,
      },
    ],
    judges: [
      { firstName: 'Luis', lastName: 'Gómez', email: `juez1_${suffix}@uvm.edu.ve` },
      { firstName: 'María', lastName: 'Díaz', email: `juez2_${suffix}@uvm.edu.ve` },
      { firstName: 'Pedro', lastName: 'Ruiz', email: `juez3_${suffix}@uvm.edu.ve` },
    ],
  });
  expect(created.code).toMatch(/^[0-9A-F]{12}$/);

  const room = await repo.getRoomByCode(created.code);
  expect(room).not.toBeNull();
  expect(room?.defenders[0]?.role).toBe('primary');
  expect(room?.defenders[0]?.defender.careerName).toBe(careers[0]!.name);
  expect(room?.judges.map((item) => item.role)).toEqual(['tutor', 'president', 'member']);

  const defender = await repo.findDefenderByEmail(defenderEmail);
  expect(defender?.firstName).toBe('Ana');
  expect((await repo.findDefenderInRoom(created.code, defenderEmail))?.defender.id).toBe(
    defender?.id,
  );
  expect(
    (await repo.findJudgeInRoom(created.code, `juez2_${suffix}@uvm.edu.ve`))?.judge.lastName,
  ).toBe('Díaz');
  expect(await repo.findDefenderInRoom(created.code, 'otro@uvm.edu.ve')).toBeNull();

  await expect(
    repo.createThesis({
      title: 'Duplicado',
      description: 'Correo repetido',
      defenders: [
        {
          firstName: 'Otra',
          lastName: 'Persona',
          idCard: 'X',
          email: defenderEmail,
          careerId,
        },
      ],
      judges: [
        { firstName: 'A', lastName: 'B', email: `dup1_${suffix}@uvm.edu.ve` },
        { firstName: 'C', lastName: 'D', email: `dup2_${suffix}@uvm.edu.ve` },
        { firstName: 'E', lastName: 'F', email: `dup3_${suffix}@uvm.edu.ve` },
      ],
    }),
  ).rejects.toThrow(RepositoryError);

  await expect(
    repo.createThesis({
      title: 'ID inválido',
      description: 'No debe guardar nada',
      defenders: [{ id: 999_999 }],
      judges: [
        { firstName: 'A', lastName: 'B', email: `bad1_${suffix}@uvm.edu.ve` },
        { firstName: 'C', lastName: 'D', email: `bad2_${suffix}@uvm.edu.ve` },
        { firstName: 'E', lastName: 'F', email: `bad3_${suffix}@uvm.edu.ve` },
      ],
    }),
  ).rejects.toThrow(RepositoryError);
});
