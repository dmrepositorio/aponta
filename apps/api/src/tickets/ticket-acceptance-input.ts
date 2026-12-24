import { BadRequestException } from '@nestjs/common';
import { z } from 'zod';

const point = z.tuple([z.int().min(0).max(600), z.int().min(0).max(220)]);
const strokes = z
  .array(z.array(point).min(1).max(2000))
  .min(1)
  .max(50)
  .refine((lines) => {
    const points = lines.flat();
    if (points.length > 2000) return false;
    // Cliques isolados não desenham linhas no canvas.
    const drawn = lines.filter((line) => line.length > 1).flat();
    return new Set(drawn.map(([x, y]) => x + y * 601)).size >= 3;
  });

const text = (min: number, max: number) =>
  z
    .string()
    .trim()
    .min(min)
    .max(max)
    .refine((value) => !value.includes('\0'));
const presentation = { requesterId: text(1, 128), summary: text(1, 2000) };
export const acceptanceInput = z.discriminatedUnion('mode', [
  z.strictObject({ ...presentation, mode: z.literal('REMOTE') }),
  z.strictObject({
    ...presentation,
    mode: z.literal('IN_PERSON'),
    signerName: text(2, 120),
    strokes,
    confirmed: z.literal(true),
  }),
]);
export const confirmationInput = z.strictObject({ confirmed: z.literal(true) });
export const cancellationInput = z.strictObject({});

export function validateAcceptance<T>(schema: z.ZodType<T>, body: unknown): T {
  const result = schema.safeParse(body);
  if (!result.success)
    throw new BadRequestException('Dados do aceite inválidos.');
  return result.data;
}
