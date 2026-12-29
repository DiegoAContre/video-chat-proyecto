import type { Pool, ResultSetHeader, RowDataPacket } from 'mysql2/promise';
import type {
  Career,
  Defender,
  DefenderRole,
  Judge,
  JudgeRole,
  RoomInfo,
  ThesisDefender,
  ThesisJudge,
} from '../shared/types';
import { getPool } from './db';
import { generateRoomCode } from './room-code';

export type DefenderInput =
  | { id: number }
  | {
      firstName: string;
      lastName: string;
      idCard: string;
      email: string;
      careerId: number;
    };

export type JudgeInput =
  | { id: number }
  | {
      firstName: string;
      lastName: string;
      email: string;
    };

export interface CreateThesisData {
  title: string;
  description: string;
  defenders: DefenderInput[];
  judges: JudgeInput[];
}

export class RepositoryError extends Error {
  constructor(
    message: string,
    readonly status: number = 400,
  ) {
    super(message);
    this.name = 'RepositoryError';
  }
}

export interface Repository {
  listCareers(): Promise<Career[]>;
  findDefenderByEmail(email: string): Promise<Defender | null>;
  findJudgeByEmail(email: string): Promise<Judge | null>;
  createThesis(data: CreateThesisData): Promise<{ id: number; code: string }>;
  getRoomByCode(code: string): Promise<RoomInfo | null>;
  findDefenderInRoom(code: string, email: string): Promise<{ defender: Defender } | null>;
  findJudgeInRoom(code: string, email: string): Promise<{ judge: Judge } | null>;
}

interface CareerRow extends RowDataPacket {
  id: number;
  name: string;
}

interface DefenderRow extends RowDataPacket {
  id: number;
  first_name: string;
  last_name: string;
  id_card: string;
  email: string;
  career_id: number;
  career_name: string;
}

interface JudgeRow extends RowDataPacket {
  id: number;
  first_name: string;
  last_name: string;
  email: string;
}

interface ThesisRow extends RowDataPacket {
  id: number;
  code: string;
  title: string;
  description: string;
}

interface ThesisDefenderRow extends DefenderRow {
  role: DefenderRole;
}

interface ThesisJudgeRow extends JudgeRow {
  role: JudgeRole;
}

function mapDefender(row: DefenderRow): Defender {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    idCard: row.id_card,
    email: row.email,
    careerId: row.career_id,
    careerName: row.career_name,
  };
}

function mapJudge(row: JudgeRow): Judge {
  return {
    id: row.id,
    firstName: row.first_name,
    lastName: row.last_name,
    email: row.email,
  };
}

function isDuplicateEntry(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === 'ER_DUP_ENTRY';
}

export function createMysqlRepository(pool: Pool = getPool()): Repository {
  return {
    async listCareers() {
      const [rows] = await pool.query<CareerRow[]>('SELECT id, name FROM careers ORDER BY name');
      return rows.map((row) => ({ id: row.id, name: row.name }));
    },

    async findDefenderByEmail(email) {
      const [rows] = await pool.query<DefenderRow[]>(
        `SELECT d.id, d.first_name, d.last_name, d.id_card, d.email, d.career_id,
                c.name AS career_name
         FROM defenders d
         JOIN careers c ON c.id = d.career_id
         WHERE d.email = ?
         LIMIT 1`,
        [email],
      );
      return rows[0] ? mapDefender(rows[0]) : null;
    },

    async findJudgeByEmail(email) {
      const [rows] = await pool.query<JudgeRow[]>(
        `SELECT id, first_name, last_name, email
         FROM judges
         WHERE email = ?
         LIMIT 1`,
        [email],
      );
      return rows[0] ? mapJudge(rows[0]) : null;
    },

    async createThesis(data) {
      const connection = await pool.getConnection();
      try {
        await connection.beginTransaction();

        const defenderIds: number[] = [];
        for (const defender of data.defenders) {
          if ('id' in defender) {
            const [rows] = await connection.query<RowDataPacket[]>(
              'SELECT id FROM defenders WHERE id = ? LIMIT 1',
              [defender.id],
            );
            if (rows.length === 0) {
              throw new RepositoryError(`Defensor no encontrado (id ${defender.id})`);
            }
            defenderIds.push(defender.id);
          } else {
            try {
              const [result] = await connection.execute<ResultSetHeader>(
                `INSERT INTO defenders (first_name, last_name, id_card, email, career_id)
                 VALUES (?, ?, ?, ?, ?)`,
                [defender.firstName, defender.lastName, defender.idCard, defender.email, defender.careerId],
              );
              defenderIds.push(result.insertId);
            } catch (error) {
              if (isDuplicateEntry(error)) {
                throw new RepositoryError('Ya existe un defensor con ese correo', 409);
              }
              throw error;
            }
          }
        }

        const judgeIds: number[] = [];
        for (const judge of data.judges) {
          if ('id' in judge) {
            const [rows] = await connection.query<RowDataPacket[]>(
              'SELECT id FROM judges WHERE id = ? LIMIT 1',
              [judge.id],
            );
            if (rows.length === 0) {
              throw new RepositoryError(`Juez no encontrado (id ${judge.id})`);
            }
            judgeIds.push(judge.id);
          } else {
            try {
              const [result] = await connection.execute<ResultSetHeader>(
                `INSERT INTO judges (first_name, last_name, email)
                 VALUES (?, ?, ?)`,
                [judge.firstName, judge.lastName, judge.email],
              );
              judgeIds.push(result.insertId);
            } catch (error) {
              if (isDuplicateEntry(error)) {
                throw new RepositoryError('Ya existe un juez con ese correo', 409);
              }
              throw error;
            }
          }
        }

        let code = '';
        let thesisId = 0;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          code = generateRoomCode();
          try {
            const [result] = await connection.execute<ResultSetHeader>(
              'INSERT INTO theses (title, description, code) VALUES (?, ?, ?)',
              [data.title, data.description, code],
            );
            thesisId = result.insertId;
            break;
          } catch (error) {
            if (isDuplicateEntry(error) && attempt < 4) continue;
            throw error;
          }
        }
        if (!thesisId) {
          throw new Error('No se pudo generar un código de sala único');
        }

        const defenderRoles: DefenderRole[] = ['primary', 'secondary'];
        for (let i = 0; i < defenderIds.length; i += 1) {
          await connection.execute(
            'INSERT INTO thesis_defenders (thesis_id, defender_id, role) VALUES (?, ?, ?)',
            [thesisId, defenderIds[i], defenderRoles[i]],
          );
        }

        const judgeRoles: JudgeRole[] = ['tutor', 'president', 'member'];
        for (let i = 0; i < judgeIds.length; i += 1) {
          await connection.execute(
            'INSERT INTO thesis_judges (thesis_id, judge_id, role) VALUES (?, ?, ?)',
            [thesisId, judgeIds[i], judgeRoles[i]],
          );
        }

        await connection.commit();
        return { id: thesisId, code };
      } catch (error) {
        await connection.rollback();
        if (error instanceof RepositoryError) throw error;
        if (typeof error === 'object' && error !== null && 'code' in error) {
          if (error.code === 'ER_NO_REFERENCED_ROW_2') {
            throw new RepositoryError('Carrera no encontrada');
          }
        }
        throw error;
      } finally {
        connection.release();
      }
    },

    async getRoomByCode(code) {
      const [thesisRows] = await pool.query<ThesisRow[]>(
        'SELECT id, code, title, description FROM theses WHERE code = ? LIMIT 1',
        [code],
      );
      const thesis = thesisRows[0];
      if (!thesis) return null;

      const [defenderRows] = await pool.query<ThesisDefenderRow[]>(
        `SELECT td.role, d.id, d.first_name, d.last_name, d.id_card, d.email,
                d.career_id, c.name AS career_name
         FROM thesis_defenders td
         JOIN defenders d ON d.id = td.defender_id
         JOIN careers c ON c.id = d.career_id
         WHERE td.thesis_id = ?
         ORDER BY FIELD(td.role, 'primary', 'secondary')`,
        [thesis.id],
      );

      const [judgeRows] = await pool.query<ThesisJudgeRow[]>(
        `SELECT tj.role, j.id, j.first_name, j.last_name, j.email
         FROM thesis_judges tj
         JOIN judges j ON j.id = tj.judge_id
         WHERE tj.thesis_id = ?
         ORDER BY FIELD(tj.role, 'tutor', 'president', 'member')`,
        [thesis.id],
      );

      const defenders: ThesisDefender[] = defenderRows.map((row) => ({
        role: row.role,
        defender: mapDefender(row),
      }));
      const judges: ThesisJudge[] = judgeRows.map((row) => ({
        role: row.role,
        judge: mapJudge(row),
      }));

      return {
        id: thesis.id,
        code: thesis.code,
        title: thesis.title,
        description: thesis.description,
        defenders,
        judges,
      };
    },

    async findDefenderInRoom(code, email) {
      const [rows] = await pool.query<DefenderRow[]>(
        `SELECT d.id, d.first_name, d.last_name, d.id_card, d.email,
                d.career_id, c.name AS career_name
         FROM theses t
         JOIN thesis_defenders td ON td.thesis_id = t.id
         JOIN defenders d ON d.id = td.defender_id
         JOIN careers c ON c.id = d.career_id
         WHERE t.code = ? AND d.email = ?
         LIMIT 1`,
        [code, email],
      );
      return rows[0] ? { defender: mapDefender(rows[0]) } : null;
    },

    async findJudgeInRoom(code, email) {
      const [rows] = await pool.query<JudgeRow[]>(
        `SELECT j.id, j.first_name, j.last_name, j.email
         FROM theses t
         JOIN thesis_judges tj ON tj.thesis_id = t.id
         JOIN judges j ON j.id = tj.judge_id
         WHERE t.code = ? AND j.email = ?
         LIMIT 1`,
        [code, email],
      );
      return rows[0] ? { judge: mapJudge(rows[0]) } : null;
    },
  };
}
