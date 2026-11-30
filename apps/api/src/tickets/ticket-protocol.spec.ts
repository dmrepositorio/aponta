import { BadRequestException } from '@nestjs/common';
import { prismaKnownRequestError } from '../testing/fake-ticket-operation-context';
import {
  isProtocolConflict,
  MAX_PROTOCOL_RETRY_ATTEMPTS,
  nextSequenceNumber,
  PROTOCOL_SEQUENCE_WIDTH,
} from './ticket-protocol';

describe('nextSequenceNumber (#605)', () => {
  const prefix = 'AP-2026-';

  it('primeiro chamado do ano começa em 1', () => {
    expect(nextSequenceNumber(undefined, prefix)).toBe(1);
  });

  it('segue o maior protocolo existente, ignorando o prefixo', () => {
    expect(nextSequenceNumber('AP-2026-0041', prefix)).toBe(42);
  });

  it('sufixo ilegível conta como zero e recomeça em 1', () => {
    expect(nextSequenceNumber('AP-2026-XXXX', prefix)).toBe(1);
  });

  it('aceita o último número que cabe na largura fixa', () => {
    expect(nextSequenceNumber('AP-2026-9998', prefix)).toBe(9999);
  });

  it('recusa passar da largura fixa, que quebraria a ordenação por texto', () => {
    expect(() => nextSequenceNumber('AP-2026-9999', prefix)).toThrow(
      BadRequestException,
    );
    expect(() => nextSequenceNumber('AP-2026-9999', prefix)).toThrow(
      /AP-2026- exhausted 4-digit capacity \(9999\)/,
    );
  });

  it('largura e tentativas continuam as do contrato do protocolo', () => {
    expect(PROTOCOL_SEQUENCE_WIDTH).toBe(4);
    expect(MAX_PROTOCOL_RETRY_ATTEMPTS).toBe(3);
  });
});

describe('isProtocolConflict (#605)', () => {
  it('alvo em lista: só é conflito de protocolo se citar protocol', () => {
    expect(
      isProtocolConflict(
        prismaKnownRequestError('P2002', { target: ['protocol'] }),
      ),
    ).toBe(true);
    expect(
      isProtocolConflict(
        prismaKnownRequestError('P2002', { target: ['csatToken'] }),
      ),
    ).toBe(false);
  });

  it('alvo em texto: mesmo critério', () => {
    expect(
      isProtocolConflict(
        prismaKnownRequestError('P2002', { target: 'Ticket_protocol_key' }),
      ),
    ).toBe(true);
    expect(
      isProtocolConflict(
        prismaKnownRequestError('P2002', { target: 'Ticket_other_key' }),
      ),
    ).toBe(false);
  });

  it('sem alvo informado, trata como conflito para tentar de novo', () => {
    expect(isProtocolConflict(prismaKnownRequestError('P2002'))).toBe(true);
  });
});
