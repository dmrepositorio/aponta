import axios from 'axios';

/** Aviso de um anexo que não subiu, com o motivo quando a API o informa (#899). */
export function attachmentRefusalWarning(
  fileName: string,
  error: unknown,
): string {
  const refused = `O anexo "${fileName}" não foi enviado`;
  if (!axios.isAxiosError(error)) return `${refused}.`;
  // 413 vem do limite da API (MAX_FILE_SIZE em attachments.controller.ts).
  if (error.response?.status === 413)
    return `${refused}: o arquivo passa do limite de 10 MB.`;
  const message = (error.response?.data as { message?: unknown } | undefined)
    ?.message;
  if (
    typeof message === 'string' &&
    message.startsWith('Tipo de arquivo não permitido')
  )
    return `${refused}: tipo de arquivo não permitido.`;
  return `${refused}.`;
}
