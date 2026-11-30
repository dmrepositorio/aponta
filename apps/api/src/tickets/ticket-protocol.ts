import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

export const MAX_PROTOCOL_RETRY_ATTEMPTS = 3;

/**
 * Fixed width the numeric suffix of a protocol is zero-padded to (e.g.
 * `0001` in `AP-2026-0001`). This width must stay fixed for as long as
 * `ticket-creation.ts` relies on `orderBy: { protocol: 'desc' }` (a plain
 * string sort) to find the highest-numbered protocol for a year: a fixed
 * width plus a fixed-length prefix means every protocol string for a
 * given year has equal length, so lexicographic descending order is
 * exactly numeric descending order. Do not raise sequence numbers past
 * `MAX_PROTOCOL_SEQUENCE` without widening this constant (and updating
 * every existing protocol's padding) first.
 */
export const PROTOCOL_SEQUENCE_WIDTH = 4;
const MAX_PROTOCOL_SEQUENCE = 10 ** PROTOCOL_SEQUENCE_WIDTH - 1;

/**
 * Parses the numeric suffix out of the highest existing protocol for
 * the year (if any) and returns the next sequence number. Guards
 * against the padded suffix ever overflowing its fixed width, which
 * would break the string-sort-equals-numeric-sort assumption that
 * `orderBy: { protocol: 'desc' }` relies on.
 */
export function nextSequenceNumber(
  highestProtocol: string | undefined,
  yearPrefix: string,
): number {
  if (!highestProtocol) {
    return 1;
  }
  const suffix = highestProtocol.slice(yearPrefix.length);
  const parsed = Number.parseInt(suffix, 10);
  const current = Number.isNaN(parsed) ? 0 : parsed;
  const next = current + 1;
  if (next > MAX_PROTOCOL_SEQUENCE) {
    throw new BadRequestException(
      `Ticket protocol sequence for prefix ${yearPrefix} exhausted ` +
        `${PROTOCOL_SEQUENCE_WIDTH}-digit capacity (${MAX_PROTOCOL_SEQUENCE}); ` +
        'widen PROTOCOL_SEQUENCE_WIDTH before more tickets can be created this year.',
    );
  }
  return next;
}

export function isProtocolConflict(
  error: Prisma.PrismaClientKnownRequestError,
): boolean {
  const target = error.meta?.['target'];
  if (Array.isArray(target)) {
    return target.includes('protocol');
  }
  if (typeof target === 'string') {
    return target.includes('protocol');
  }
  // If Prisma didn't report which constraint failed, be conservative and
  // still treat it as a protocol conflict so we retry rather than fail
  // spuriously (protocol is the only unique constraint on Ticket).
  return true;
}
