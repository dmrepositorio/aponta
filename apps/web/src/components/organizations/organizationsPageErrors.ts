/** Mensagem da API para o usuário: lista do ValidationPipe junta; 5xx (texto técnico em inglês) cai no fallback. */
export function apiErrorMessage(err: unknown, fallback: string): string {
  const response = (
    err as {
      response?: { status?: number; data?: { message?: string | string[] } };
    }
  ).response;
  const message = Array.isArray(response?.data?.message)
    ? response.data.message.join(' ')
    : response?.data?.message;
  return message && (response?.status ?? 0) < 500 ? message : fallback;
}

/** DMTE-559: 409 do cadastro/edição de CNPJ (ou CPF) repetido vira pop-up; devolve a mensagem da API ou null. */
export function duplicateDocumentMessage(err: unknown): string | null {
  const response = (
    err as { response?: { status?: number; data?: { message?: string } } }
  ).response;
  return response?.status === 409 &&
    response.data?.message &&
    !/acrônimo/i.test(response.data.message)
    ? response.data.message
    : null;
}
