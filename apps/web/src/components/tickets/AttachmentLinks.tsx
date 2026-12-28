import { Paperclip } from 'lucide-react';

export interface LinkedAttachment {
  id: string;
  originalName: string;
  mimeType: string;
  fileUrl: string;
}

/** Arquivos de um apontamento ou da resposta criada com ele, para abrir ou baixar (issue 732). */
export function AttachmentLinks({
  attachments,
}: {
  attachments?: LinkedAttachment[];
}) {
  if (!attachments?.length) return null;
  return (
    <ul aria-label="Anexos" className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
      {attachments.map((attachment) => (
        <li key={attachment.id} className="min-w-0">
          <a
            href={attachment.fileUrl}
            target="_blank"
            rel="noreferrer"
            className="ez-focus inline-flex max-w-full items-center gap-1.5 text-[13px] text-brand-600 hover:underline"
          >
            <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="truncate">{attachment.originalName}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
