import { AxiosError, type AxiosResponse } from 'axios';
import { describe, expect, it } from 'vitest';
import { attachmentRefusalWarning } from './attachmentRefusal';

const refusal = (status: number, message: unknown) =>
  new AxiosError('x', undefined, undefined, null, {
    status,
    data: { message },
  } as AxiosResponse);

describe('aviso de anexo recusado (#899)', () => {
  it.each([
    [
      'tipo',
      refusal(400, 'Tipo de arquivo não permitido: application/x-msdownload'),
      'O anexo "a.exe" não foi enviado: tipo de arquivo não permitido.',
    ],
    [
      'tamanho',
      refusal(413, 'File too large'),
      'O anexo "a.exe" não foi enviado: o arquivo passa do limite de 10 MB.',
    ],
    ['outra falha', new Error('rede'), 'O anexo "a.exe" não foi enviado.'],
  ])('%s', (_reason, error, warning) => {
    expect(attachmentRefusalWarning('a.exe', error)).toBe(warning);
  });
});
