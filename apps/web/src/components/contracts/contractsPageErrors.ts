// A exclusão (na página) e o salvar (no formulário) mostram a mensagem do servidor do mesmo jeito; por isso
// a função fica num arquivo só (issue 645).
export function extractErrorMessage(error: unknown, fallback: string): string {
  const message = (
    error as { response?: { data?: { message?: string | string[] } } }
  )?.response?.data?.message;
  return Array.isArray(message) ? message.join('. ') : message || fallback;
}
