import type { Dispatch, SetStateAction } from 'react';
import type { Editor } from '@tiptap/react';
import { cn } from './utils';
import {
  Quote,
  Undo2,
  Redo2,
  Code2,
  List,
  ListOrdered,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  EzRichTextAlignmentButtons,
  EzRichTextColorPicker,
  EzRichTextInlineFormatButtons,
  EzRichTextInsertButtons,
  EzRichTextTableControls,
} from './EzRichTextToolbarGroups';

interface EzRichTextToolbarProps {
  editor: Editor;
  disabled: boolean;
  isPreview: boolean;
  setIsPreview: Dispatch<SetStateAction<boolean>>;
  isSourceMode: boolean;
  isColorPickerOpen: boolean;
  setIsColorPickerOpen: Dispatch<SetStateAction<boolean>>;
  handleToggleSourceMode: () => void;
}

// A barra de ferramentas do EzRichText (issue 641). Só recebe props: os modos (preview, código-fonte)
// e o seletor de cor ficam no EzRichText, que também os usa na área do editor.
export function EzRichTextToolbar({
  editor,
  disabled,
  isPreview,
  setIsPreview,
  isSourceMode,
  isColorPickerOpen,
  setIsColorPickerOpen,
  handleToggleSourceMode,
}: EzRichTextToolbarProps) {
  // Toolbar button component
  const ToolbarButton = ({
    active,
    onClick,
    disabled: btnDisabled,
    icon: IconNode,
    title,
  }: any) => (
    <button
      type="button"
      disabled={btnDisabled || disabled}
      onClick={onClick}
      title={title}
      className={cn(
        'p-1.5 rounded transition-colors',
        active
          ? 'bg-brand-100 text-brand-700'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
        (btnDisabled || disabled) &&
          'opacity-50 cursor-not-allowed hover:bg-transparent hover:text-gray-600',
      )}
    >
      <IconNode className="w-4 h-4" />
    </button>
  );

  // New formatting controls (table/alignment/color/strike/etc.) are
  // meaningless while previewing the rendered HTML or editing raw source,
  // so they share this single disabled flag.
  const formattingDisabled = isPreview || isSourceMode;

  return (
    <>
      {/* Toolbar */}
      <div className="flex items-center gap-1 p-1.5 border-b border-gray-200 bg-gray-80 flex-wrap">
        <EzRichTextInlineFormatButtons
          ToolbarButton={ToolbarButton}
          editor={editor}
          isPreview={isPreview}
          formattingDisabled={formattingDisabled}
        />

        <EzRichTextColorPicker
          ToolbarButton={ToolbarButton}
          editor={editor}
          isColorPickerOpen={isColorPickerOpen}
          setIsColorPickerOpen={setIsColorPickerOpen}
          formattingDisabled={formattingDisabled}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <ToolbarButton
          icon={Quote}
          title="Citação"
          active={editor?.isActive('blockquote')}
          onClick={() => editor?.chain().focus().toggleBlockquote().run()}
          disabled={formattingDisabled}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <EzRichTextAlignmentButtons
          ToolbarButton={ToolbarButton}
          editor={editor}
          formattingDisabled={formattingDisabled}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <ToolbarButton
          icon={List}
          title="Lista"
          active={editor?.isActive('bulletList')}
          onClick={() => editor?.chain().focus().toggleBulletList().run()}
          disabled={isPreview}
        />
        <ToolbarButton
          icon={ListOrdered}
          title="Lista Numerada"
          active={editor?.isActive('orderedList')}
          onClick={() => editor?.chain().focus().toggleOrderedList().run()}
          disabled={isPreview}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <EzRichTextInsertButtons
          ToolbarButton={ToolbarButton}
          editor={editor}
          isPreview={isPreview}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <EzRichTextTableControls
          ToolbarButton={ToolbarButton}
          editor={editor}
          formattingDisabled={formattingDisabled}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <ToolbarButton
          icon={Undo2}
          title="Desfazer"
          onClick={() => editor?.chain().focus().undo().run()}
          disabled={formattingDisabled || !editor?.can().undo()}
        />
        <ToolbarButton
          icon={Redo2}
          title="Refazer"
          onClick={() => editor?.chain().focus().redo().run()}
          disabled={formattingDisabled || !editor?.can().redo()}
        />

        <div className="w-px h-5 bg-gray-300 mx-1" />

        <ToolbarButton
          icon={Code2}
          title={isSourceMode ? 'Sair do Código-fonte' : 'Código-fonte'}
          active={isSourceMode}
          onClick={handleToggleSourceMode}
          disabled={isPreview}
        />

        <div className="flex-1" />

        <ToolbarButton
          icon={isPreview ? EyeOff : Eye}
          title={isPreview ? 'Sair do Preview' : 'Visualizar Preview'}
          active={isPreview}
          onClick={() => setIsPreview((prev) => !prev)}
          disabled={isSourceMode}
        />
      </div>
    </>
  );
}
