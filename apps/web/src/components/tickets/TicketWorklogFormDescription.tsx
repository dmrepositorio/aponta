// Descrição do apontamento, com imagens coladas e a pré-visualização do documento do cliente
// (issue 674). O `EzRichText` vem de `../ds`, como antes (o teste substitui esse módulo).
import { EzAlert, EzRichText, EzSpinner } from '../ds';
import { RichContentView } from './RichContentView';
import type { WorklogFormFields } from './useWorklogFormFields';

export function TicketWorklogFormDescription({
  description,
  setDescription,
  handleUploadImageFile,
  isUploadingImage,
  uploadError,
}: Pick<
  WorklogFormFields,
  'description' | 'setDescription' | 'isUploadingImage' | 'uploadError'
> & {
  handleUploadImageFile: (file: File) => Promise<string>;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap gap-x-3 gap-y-1 items-center justify-between">
        <label className="text-sm font-medium text-gray-900 block">
          Descrição <span className="text-red-500">*</span>
        </label>
        <span className="text-xs text-gray-600">
          Cole imagens com{' '}
          <kbd className="px-1 py-0.5 bg-gray-100 border border-gray-200 rounded text-xs font-mono text-gray-600">
            Ctrl+V
          </kbd>{' '}
        </span>
      </div>
      <EzRichText
        testId="worklog-description-input"
        value={description}
        onChange={setDescription}
        onUploadImage={handleUploadImageFile}
        spellCheck={true}
        lang="pt-BR"
        minHeightClass="min-h-36 sm:min-h-[240px]"
        renderPreview={(html) => <RichContentView content={html} />}
      />
      <div className="flex flex-wrap gap-x-3 gap-y-1 items-center justify-between text-xs text-gray-600">
        <span className="text-gray-500 flex items-center gap-1.5">
          <span className="w-1.5 h-1.5 rounded-full bg-green-500 inline-block" />
          Corretor ortográfico ativo (pt-BR)
        </span>
        <span>
          Use o ícone de olho para pré-visualizar o documento do cliente
        </span>
      </div>

      {isUploadingImage && (
        <div
          data-testid="worklog-uploading-indicator"
          className="flex items-center gap-2 text-[12px] text-brand-700 bg-brand-50 border border-brand-200 px-3 py-2 rounded-[6px]"
        >
          <EzSpinner size={14} />
          <span>Fazendo upload da captura de tela colada...</span>
        </div>
      )}

      {uploadError && (
        <EzAlert variant="error" className="py-1.5 text-[12px]">
          {uploadError}
        </EzAlert>
      )}
    </div>
  );
}
