import type { UseEditorOptions } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Underline from '@tiptap/extension-underline';
import Link from '@tiptap/extension-link';
import Image from '@tiptap/extension-image';
import { Table } from '@tiptap/extension-table';
import TableRow from '@tiptap/extension-table-row';
import TableHeader from '@tiptap/extension-table-header';
import TableCell from '@tiptap/extension-table-cell';
import TextAlign from '@tiptap/extension-text-align';
import { TextStyle } from '@tiptap/extension-text-style';
import Color from '@tiptap/extension-color';
import Highlight from '@tiptap/extension-highlight';
import { cn } from './utils';
import { tryHandleImageFiles } from './EzRichTextImagePaste';

interface EzRichTextEditorOptionsInput {
  value: string;
  disabled: boolean;
  isPreview: boolean;
  onChange?: (html: string) => void;
  minHeightClass: string;
  label?: string;
  spellCheck: boolean;
  lang: string;
  onUploadImageRef: { current: ((file: File) => Promise<string>) | undefined };
}

// As opções do `useEditor` do EzRichText (issue 641). Saíram do componente sem mudar texto; o
// objeto continua sendo montado a cada render, como antes, e o upload é lido pela ref na hora
// do colar/soltar, para valer sempre o `onUploadImage` mais recente.
export function buildEzRichTextEditorOptions({
  value,
  disabled,
  isPreview,
  onChange,
  minHeightClass,
  label,
  spellCheck,
  lang,
  onUploadImageRef,
}: EzRichTextEditorOptionsInput): UseEditorOptions {
  return {
    // Tiptap v3 no longer re-renders the host component on every
    // transaction by default. The toolbar's active/disabled states
    // (bold/italic highlighting, table-context buttons, undo/redo)
    // all read live editor state on each render, so they need it on.
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit,
      Underline,
      Link.configure({
        openOnClick: false,
        HTMLAttributes: {
          class: 'text-brand-600 underline cursor-pointer',
        },
      }),
      Image.configure({
        HTMLAttributes: {
          class: 'block mx-auto max-w-full h-auto rounded-lg my-4',
        },
      }),
      Table.configure({ resizable: false }),
      TableRow,
      TableHeader,
      TableCell,
      TextAlign.configure({ types: ['heading', 'paragraph'] }),
      TextStyle,
      Color,
      Highlight,
    ],
    content: value,
    editable: !disabled && !isPreview,
    onUpdate: ({ editor }) => {
      onChange?.(editor.getHTML());
    },
    editorProps: {
      attributes: {
        ...(label ? { 'aria-label': label } : {}),
        'aria-multiline': 'true',
        class: cn(
          'prose prose-sm max-w-none focus:outline-none p-4 text-gray-900',
          minHeightClass,
        ),
        spellcheck: spellCheck ? 'true' : 'false',
        lang,
        autocorrect: 'on',
        autocapitalize: 'sentences',
      },
      handlePaste(_view, event) {
        if (
          !tryHandleImageFiles(
            _view,
            event.clipboardData ?? null,
            onUploadImageRef.current,
          )
        ) {
          return false;
        }
        event.preventDefault();
        return true;
      },
      handleDrop(_view, event) {
        if (
          !tryHandleImageFiles(
            _view,
            event.dataTransfer ?? null,
            onUploadImageRef.current,
          )
        ) {
          return false;
        }
        event.preventDefault();
        return true;
      },
    },
  };
}
