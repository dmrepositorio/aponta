import type { RefObject } from 'react';
import { Controller } from 'react-hook-form';
import type { Control, FieldErrors, UseFormRegister } from 'react-hook-form';
import type { CatalogItem } from '../../pages/CreateTicketPage';
import type { TicketFormValues } from './TicketForm';
import {
  EzFieldset,
  EzTextInput,
  EzRichText,
  EzUpload,
  EzFileItem,
} from '../ds';

// Faixa do conteúdo do chamado (Título, Descrição, Anexos), separada do TicketForm para o arquivo
// caber numa leitura (issue 637). O erro de anexo obrigatório e a ref do upload ficam no TicketForm,
// porque é o envio do formulário que liga o erro e põe o foco no upload.
// A issue vai sem cerquilha porque scripts/check_tickets_palette.py lê cerquilha + 3 dígitos como cor.
interface TicketFormContentFieldsProps {
  control: Control<TicketFormValues>;
  register: UseFormRegister<TicketFormValues>;
  errors: FieldErrors<TicketFormValues>;
  catalogOverride?: CatalogItem | null;
  uploadRef: RefObject<HTMLDivElement | null>;
  showAttachmentsError: boolean;
  /** A mesa escolhida exige anexo (muda o rótulo do upload). */
  requireAttachments: boolean;
}

export function TicketFormContentFields({
  control,
  register,
  errors,
  catalogOverride,
  uploadRef,
  showAttachmentsError,
  requireAttachments,
}: TicketFormContentFieldsProps) {
  return (
    <EzFieldset
      legend="Detalhes do chamado"
      className="border-b border-gray-100 pb-6"
      fieldsClassName="gap-6"
    >
      <EzTextInput
        id="ticket-title"
        data-escape-page="true"
        label="Título (Assunto)"
        {...register('title')}
        hasError={!!errors.title}
        message={errors.title?.message}
        readOnly={!!catalogOverride}
        disabled={!!catalogOverride}
        required
      />

      <Controller
        name="description"
        control={control}
        render={({ field }) => (
          <EzRichText
            testId="ticket-description"
            label="Descrição Detalhada"
            value={field.value}
            onChange={field.onChange}
            hasError={!!errors.description}
            message={errors.description?.message}
          />
        )}
      />

      <Controller
        name="attachments"
        control={control}
        render={({ field }) => (
          <div className="space-y-2">
            <EzUpload
              ref={uploadRef}
              tabIndex={-1}
              data-testid="ticket-attachments"
              aria-describedby={
                showAttachmentsError ? 'ticket-attachments-error' : undefined
              }
              hasError={showAttachmentsError}
              label={
                requireAttachments
                  ? 'Anexos (obrigatório nesta mesa)'
                  : 'Anexar arquivos (Imagens, PDF, Docs)'
              }
              accept="image/*,.pdf,.doc,.docx"
              multiple
              onChange={(files) =>
                field.onChange([...(field.value || []), ...files])
              }
            />
            {showAttachmentsError && (
              <p
                id="ticket-attachments-error"
                role="alert"
                className="text-[12px] font-medium text-red-700"
              >
                Anexe ao menos um arquivo: esta mesa exige anexo.
              </p>
            )}
            {field.value && field.value.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-3">
                {field.value.map((f, i) => (
                  <EzFileItem
                    key={i}
                    file={f}
                    onRemove={() => {
                      const newFiles = [...field.value!];
                      newFiles.splice(i, 1);
                      field.onChange(newFiles);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}
      />
    </EzFieldset>
  );
}
