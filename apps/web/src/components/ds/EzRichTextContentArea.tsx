import type { Dispatch, ReactNode, SetStateAction } from 'react';
import { EditorContent, type Editor } from '@tiptap/react';
import { cn } from './utils';

interface EzRichTextContentAreaProps {
  editor: Editor;
  value: string;
  testId?: string;
  isPreview: boolean;
  isSourceMode: boolean;
  sourceValue: string;
  setSourceValue: Dispatch<SetStateAction<string>>;
  handleToggleSourceMode: () => void;
  minHeightClass: string;
  renderPreview?: (html: string) => ReactNode;
}

// A área do editor, do preview e do código-fonte do EzRichText (issue 641). Só recebe props: o
// estado dos modos e o texto do código-fonte ficam no EzRichText, porque a barra também os lê.
export function EzRichTextContentArea({
  editor,
  value,
  testId,
  isPreview,
  isSourceMode,
  sourceValue,
  setSourceValue,
  handleToggleSourceMode,
  minHeightClass,
  renderPreview,
}: EzRichTextContentAreaProps) {
  return (
    <>
      {/* Editor / Preview / Source Area */}
      <div
        data-testid={testId}
        className={cn(
          'w-full max-h-[400px] overflow-y-auto',
          isPreview ? 'bg-gray-50' : 'bg-surface',
        )}
      >
        {isSourceMode ? (
          <div className="flex flex-col">
            <textarea
              data-testid="rich-text-source"
              value={sourceValue}
              onChange={(e) => setSourceValue(e.target.value)}
              className={cn(
                'w-full p-4 font-mono text-xs text-gray-900 focus:outline-none resize-none',
                minHeightClass,
              )}
            />
            <div className="flex justify-end gap-2 p-2 border-t border-gray-200 bg-gray-80">
              <button
                type="button"
                onClick={handleToggleSourceMode}
                className="text-sm font-medium text-brand-700 hover:underline"
              >
                Aplicar
              </button>
            </div>
          </div>
        ) : isPreview ? (
          <div
            data-testid="rich-text-preview"
            className={cn(
              'prose prose-sm max-w-none p-4 text-gray-900 [&_img]:mx-auto [&_img]:block [&_img]:max-w-full [&_img]:h-auto [&_img]:rounded-lg [&_p]:min-h-[1.5em]',
              minHeightClass,
            )}
          >
            {renderPreview ? (
              renderPreview(editor?.getHTML() || value || '')
            ) : (
              <div
                dangerouslySetInnerHTML={{
                  __html: editor?.getHTML() || value || '',
                }}
              />
            )}
          </div>
        ) : (
          <EditorContent editor={editor} />
        )}
      </div>
    </>
  );
}
