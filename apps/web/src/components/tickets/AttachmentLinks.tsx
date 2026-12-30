// Links dos arquivos anexados a um apontamento ou a uma resposta (issue 732).
import { Paperclip } from 'lucide-react';

import type { LinkedAttachment } from '../../hooks/useWorklogs';

export function AttachmentLinks({
  attachments,
  label = 'Anexos',
}: {
  attachments?: LinkedAttachment[];
  label?: string;
}) {
  if (!attachments?.length) return null;
  return (
    <div className="mt-2">
      <span className="text-xs font-medium text-gray-600 block mb-1">
        {label}
      </span>
      <ul className="flex flex-wrap gap-2">
        {attachments.map((attachment) => (
          <li key={attachment.id}>
            <a
              href={attachment.fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex max-w-full items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1 text-sm text-brand-600 hover:underline"
            >
              <Paperclip className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="truncate">{attachment.originalName}</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
