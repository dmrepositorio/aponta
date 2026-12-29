import { forwardRef, useEffect, useRef, useState, type ReactNode } from 'react';
import { useEditor } from '@tiptap/react';
import { cn } from './utils';
import { buildEzRichTextEditorOptions } from './EzRichTextEditorOptions';
import { EzRichTextToolbar } from './EzRichTextToolbar';
import { EzRichTextContentArea } from './EzRichTextContentArea';

// Reexportadas pelo caminho antigo (issue 641): o teste e o index do DS as importam daqui.
export {
  collectImageFiles,
  insertImageAtCursor,
  tryHandleImageFiles,
} from './EzRichTextImagePaste';

export interface EzRichTextProps {
  /**
   * The text label displayed above the editor.
   */
  label?: string;
  /**
   * Optional helper or error message displayed below.
   */
  message?: string;
  /**
   * Indicates an error state (red border).
   */
  hasError?: boolean;
  /**
   * The initial HTML content.
   */
  value?: string;
  /**
   * Callback fired when content changes.
   */
  onChange?: (html: string) => void;
  /**
   * If true, disables editing.
   */
  disabled?: boolean;
  /**
   * CSS class.
   */
  className?: string;
  /**
   * Forwarded to the contenteditable editor surface as `data-testid`,
   * so E2E/integration tests can target it directly (Tiptap renders a
   * plain contenteditable div, not a native <textarea>/<input>).
   */
  testId?: string;
  /**
   * Uploads a pasted/dropped image and returns a durable URL.
   * When provided, clipboard images are uploaded instead of being
   * inlined as base64 — required for client-facing documentation.
   */
  onUploadImage?: (file: File) => Promise<string>;
  /**
   * Native browser spellcheck on the contenteditable surface.
   */
  spellCheck?: boolean;
  /**
   * BCP 47 language tag used by the native spellchecker.
   */
  lang?: string;
  /**
   * Extra class for the editor min-height.
   */
  minHeightClass?: string;
  /**
   * Optional renderer used by the preview (eye) mode so the technician
   * sees the same layout the client will receive.
   */
  renderPreview?: (html: string) => ReactNode;
}

function normalizeEditorHtml(html: string | undefined): string {
  const value = (html || '').trim();
  if (!value || value === '<p></p>') return '';
  return value;
}

/**
 * Aponta DS Rich Text Editor (Tiptap based, inspired by @sankhyalabs/ezui)
 * Features: Bold, Italic, Underline, Bullet List, Numbered List, Link, Image, and Preview Mode.
 */
export const EzRichText = forwardRef<HTMLDivElement, EzRichTextProps>(
  (
    {
      label,
      message,
      hasError = false,
      value = '',
      onChange,
      disabled = false,
      className,
      testId,
      onUploadImage,
      spellCheck = true,
      lang = 'pt-BR',
      minHeightClass = 'min-h-[120px]',
      renderPreview,
    },
    ref,
  ) => {
    const [isPreview, setIsPreview] = useState(false);
    const [isSourceMode, setIsSourceMode] = useState(false);
    const [sourceValue, setSourceValue] = useState('');
    const [isColorPickerOpen, setIsColorPickerOpen] = useState(false);
    const onUploadImageRef = useRef(onUploadImage);
    onUploadImageRef.current = onUploadImage;

    const editor = useEditor(
      buildEzRichTextEditorOptions({
        value,
        disabled,
        isPreview,
        onChange,
        minHeightClass,
        label,
        spellCheck,
        lang,
        onUploadImageRef,
      }),
    );

    useEffect(() => {
      const shouldBeEditable = !disabled && !isPreview && !isSourceMode;
      if (editor && editor.isEditable !== shouldBeEditable) {
        editor.setEditable(shouldBeEditable);
      }
    }, [disabled, isPreview, isSourceMode, editor]);

    useEffect(() => {
      if (!editor) return;
      const current = normalizeEditorHtml(editor.getHTML());
      const next = normalizeEditorHtml(value);
      if (current === next) return;
      editor.commands.setContent(value || '', { emitUpdate: false });
    }, [value, editor]);

    const handleToggleSourceMode = () => {
      if (!editor) return;
      if (isSourceMode) {
        editor.commands.setContent(sourceValue);
        setIsSourceMode(false);
      } else {
        setSourceValue(editor.getHTML());
        setIsColorPickerOpen(false);
        setIsSourceMode(true);
      }
    };

    return (
      <div className={cn('flex flex-col w-full gap-1.5', className)} ref={ref}>
        {label && (
          <label
            className={cn(
              'text-[14px] font-medium leading-none mb-0.5 select-none',
              disabled ? 'text-gray-400' : 'text-gray-900',
              hasError && 'text-red-700',
            )}
          >
            {label}
          </label>
        )}

        <div
          className={cn(
            'flex flex-col w-full border rounded-[12px] bg-surface overflow-hidden transition-colors',
            hasError
              ? 'border-red-600'
              : 'border-gray-200 focus-within:border-brand-600 focus-within:ring-1 focus-within:ring-brand-600',
            disabled && 'bg-gray-80 border-gray-100',
          )}
        >
          <EzRichTextToolbar
            editor={editor}
            disabled={disabled}
            isPreview={isPreview}
            setIsPreview={setIsPreview}
            isSourceMode={isSourceMode}
            isColorPickerOpen={isColorPickerOpen}
            setIsColorPickerOpen={setIsColorPickerOpen}
            handleToggleSourceMode={handleToggleSourceMode}
          />

          <EzRichTextContentArea
            editor={editor}
            value={value}
            testId={testId}
            isPreview={isPreview}
            isSourceMode={isSourceMode}
            sourceValue={sourceValue}
            setSourceValue={setSourceValue}
            handleToggleSourceMode={handleToggleSourceMode}
            minHeightClass={minHeightClass}
            renderPreview={renderPreview}
          />
        </div>

        {message && (
          <div
            className={cn(
              'flex items-center gap-1.5 text-[12px] font-medium leading-none mt-0.5',
              hasError ? 'text-red-700' : 'text-gray-500',
              disabled && 'text-gray-400',
            )}
          >
            <span>{message}</span>
          </div>
        )}
      </div>
    );
  },
);

EzRichText.displayName = 'EzRichText';
