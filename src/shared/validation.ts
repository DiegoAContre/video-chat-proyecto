import { z } from 'zod';

// Keep email validation dependency-free of zod version-specific helpers.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(120)
  .refine((value) => emailPattern.test(value), 'Correo inválido');

const idSchema = z.number().int().positive();

export const existingDefenderSchema = z.object({ id: idSchema }).strict();

export const newDefenderSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    idCard: z.string().trim().min(1).max(30),
    email: emailSchema,
    careerId: idSchema,
  })
  .strict();

export const defenderInputSchema = z.union([existingDefenderSchema, newDefenderSchema]);

export const existingJudgeSchema = z.object({ id: idSchema }).strict();

export const newJudgeSchema = z
  .object({
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    email: emailSchema,
  })
  .strict();

export const judgeInputSchema = z.union([existingJudgeSchema, newJudgeSchema]);

export const createRoomSchema = z
  .object({
    title: z.string().trim().min(1).max(255),
    description: z.string().trim().min(1).max(3000),
    defenders: z.array(defenderInputSchema).min(1).max(2),
    judges: z.array(judgeInputSchema).length(3),
  })
  .strict();

export const joinRoomSchema = z
  .object({
    role: z.enum(['student', 'judge', 'guest']),
    email: emailSchema.optional(),
    username: z.string().trim().min(1).max(40).optional(),
  })
  .strict()
  .superRefine((value, ctx) => {
    if (value.role !== 'guest' && !value.email) {
      ctx.addIssue({
        code: 'custom',
        path: ['email'],
        message: 'El correo es obligatorio para este rol',
      });
    }
  });

export const shareSessionSchema = z.object({ token: z.string().min(1).max(100) }).strict();

export const clientMessageSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('join'),
    token: z.string().min(1).max(100),
    peerId: z.string().min(1).max(120),
  }),
  z.object({
    type: z.literal('chat'),
    text: z.string().trim().min(1).max(500),
  }),
  z.object({
    type: z.literal('audio-request'),
    requesting: z.boolean(),
  }),
  z.object({
    type: z.literal('audio-control'),
    targetParticipantId: z.string().min(1).max(100),
    allowed: z.boolean(),
  }),
  z.object({ type: z.literal('mute-all') }),
]);

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
export type ClientMessageInput = z.infer<typeof clientMessageSchema>;
