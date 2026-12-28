import { EzFileItem, EzUpload } from '../ds';
import type { WorklogFormFields } from './useWorklogFormFields';

/** Arquivos escolhidos no apontamento; sobem depois de salvar (issue 732). */
export function TicketWorklogFormAttachments({
  attachmentFiles,
  setAttachmentFiles,
}: Pick<WorklogFormFields, 'attachmentFiles' | 'setAttachmentFiles'>) {
  return (
    <div className="space-y-2">
      <EzUpload
        data-testid="worklog-attachments"
        label="Anexar arquivos (imagens, PDF, Word, ZIP ou texto, até 10 MB cada)"
        accept="image/png,image/jpeg,image/webp,.pdf,.doc,.docx,.zip,.txt"
        multiple
        onChange={(files) =>
          setAttachmentFiles((chosen) => [...chosen, ...files])
        }
      />
      {attachmentFiles.length > 0 && (
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {attachmentFiles.map((file, index) => (
            <EzFileItem
              key={`${file.name}-${index}`}
              file={file}
              onRemove={() =>
                setAttachmentFiles((chosen) =>
                  chosen.filter((_, position) => position !== index),
                )
              }
            />
          ))}
        </div>
      )}
    </div>
  );
}
