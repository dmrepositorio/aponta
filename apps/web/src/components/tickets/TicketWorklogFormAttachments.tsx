// Anexos do formulário do apontamento (issue 732): reaproveita o envio de anexos do chamado
// (tipos e limite de 25 MB da API) e guarda só os ids para vincular ao salvar o apontamento.
import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import { Paperclip, X } from 'lucide-react';
import { api } from '../../lib/api';
import type { LinkedAttachment } from '../../hooks/useWorklogs';
import { EzAlert, EzButton, EzSpinner } from '../ds';
import { attachmentsQueryKey } from './TicketAttachments';

const MAX_FILE_BYTES = 25 * 1024 * 1024;

function failureMessage(file: File, error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 413)
      return `"${file.name}" passa do limite de 25 MB.`;
    const detail = (error.response?.data as { message?: string } | undefined)
      ?.message;
    if (error.response?.status === 400 && detail)
      return `"${file.name}": ${detail}`;
  }
  return `Não foi possível anexar "${file.name}". Tente novamente.`;
}

export function TicketWorklogFormAttachments({
  ticketId,
  attachments,
  setAttachments,
}: {
  ticketId: string;
  attachments: LinkedAttachment[];
  setAttachments: (
    update: (current: LinkedAttachment[]) => LinkedAttachment[],
  ) => void;
}) {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);

  const upload = async (files: File[]) => {
    setIsUploading(true);
    const failures: string[] = [];
    for (const file of files) {
      if (file.size > MAX_FILE_BYTES) {
        failures.push(`"${file.name}" passa do limite de 25 MB.`);
        continue;
      }
      try {
        const formData = new FormData();
        formData.append('file', file, file.name);
        const saved = await api.post<LinkedAttachment>(
          `/tickets/${ticketId}/attachments`,
          formData,
        );
        setAttachments((current) => [...current, saved.data]);
      } catch (error) {
        failures.push(failureMessage(file, error));
      }
    }
    setErrors(failures);
    setIsUploading(false);
    if (inputRef.current) inputRef.current.value = '';
    void queryClient.invalidateQueries({
      queryKey: attachmentsQueryKey(ticketId),
    });
  };

  const remove = async (attachment: LinkedAttachment) => {
    try {
      await api.delete(`/tickets/${ticketId}/attachments/${attachment.id}`);
      setAttachments((current) =>
        current.filter((item) => item.id !== attachment.id),
      );
      void queryClient.invalidateQueries({
        queryKey: attachmentsQueryKey(ticketId),
      });
    } catch {
      setErrors([`Não foi possível remover "${attachment.originalName}".`]);
    }
  };

  return (
    <div className="space-y-1.5" data-testid="worklog-attachments">
      <div className="flex flex-wrap items-center gap-3">
        <input
          ref={inputRef}
          id="worklog-attachment-input"
          data-testid="worklog-attachment-input"
          type="file"
          multiple
          disabled={isUploading}
          onChange={(event) =>
            void upload(Array.from(event.target.files ?? []))
          }
          className="sr-only"
        />
        <EzButton
          type="button"
          variant="secondary"
          size="small"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
        >
          <Paperclip className="h-4 w-4" aria-hidden="true" />
          Anexar arquivos
        </EzButton>
        {isUploading && (
          <span className="flex items-center gap-2 text-[12px] text-brand-700">
            <EzSpinner size={14} />
            Enviando arquivos...
          </span>
        )}
      </div>
      {attachments.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {attachments.map((attachment) => (
            <li
              key={attachment.id}
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1 text-sm text-gray-800"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{attachment.originalName}</span>
              <button
                type="button"
                onClick={() => void remove(attachment)}
                aria-label={`Remover anexo ${attachment.originalName}`}
                className="ez-focus grid size-5 place-items-center rounded text-gray-600 hover:text-red-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      {errors.map((message) => (
        <EzAlert key={message} variant="error" className="py-1.5 text-[12px]">
          {message}
        </EzAlert>
      ))}
    </div>
  );
}
