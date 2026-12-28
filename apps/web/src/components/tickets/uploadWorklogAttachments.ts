import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { attachmentRefusalWarning } from '../../lib/attachmentRefusal';

/**
 * Envia os arquivos de um apontamento já salvo (issue 732). Nunca lança: as horas estão gravadas, e
 * um erro aqui levaria a pessoa a lançá-las de novo. Devolve um aviso por arquivo recusado.
 */
export async function uploadWorklogAttachments(
  files: File[],
  {
    ticketId,
    worklogId,
    queryClient,
  }: { ticketId: string; worklogId: string; queryClient: QueryClient },
): Promise<string[]> {
  const uploads = await Promise.allSettled(
    files.map((file) => {
      const form = new FormData();
      form.append('file', file);
      return api.post(
        `/tickets/${ticketId}/worklogs/${worklogId}/attachments`,
        form,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
    }),
  );
  // Apontamentos, respostas e a lista de anexos ficam todos sob a chave do chamado.
  void queryClient.invalidateQueries({ queryKey: ['tickets', ticketId] });
  return uploads.flatMap((upload, index) =>
    upload.status === 'rejected'
      ? [attachmentRefusalWarning(files[index].name, upload.reason)]
      : [],
  );
}
