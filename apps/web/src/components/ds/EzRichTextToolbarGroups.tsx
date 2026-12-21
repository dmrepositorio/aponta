import type { ComponentType, Dispatch, SetStateAction } from 'react';
import type { Editor } from '@tiptap/react';
import {
  Bold,
  Italic,
  Underline as UnderlineIcon,
  Strikethrough,
  Highlighter,
  Palette,
  AlignLeft,
  AlignCenter,
  AlignRight,
  AlignJustify,
  Table2,
  Rows3,
  Columns3,
  Trash2,
  Link2,
  Image as ImageIcon,
} from 'lucide-react';

// Grupos de botões da barra do EzRichText (issue 641). Nenhum guarda estado: o seletor de cor
// aberto fica no EzRichText, porque entrar no código-fonte também o fecha.
//
// O `ToolbarButton` vem da barra como prop, e não importado, de propósito: no original ele era
// declarado dentro do render, então cada render cria um tipo novo e o React remonta os botões
// (o foco num botão se perde a cada transação do editor). Tirá-lo do render muda isso; fica para
// uma entrega própria, se o dono quiser.
export type EzRichTextToolbarButtonComponent = ComponentType<any>;

interface EzRichTextToolbarGroupProps {
  ToolbarButton: EzRichTextToolbarButtonComponent;
  editor: Editor;
}

/** Fixed, backend-safe palette: the sanitizer only keeps explicit hex/rgb
 * `color`/`background-color` values, so we offer a small curated set
 * instead of a free-form native color input. */
const TEXT_COLORS: Array<{ label: string; value: string }> = [
  { label: 'Padrão', value: '#111827' },
  { label: 'Vermelho', value: '#dc2626' },
  { label: 'Verde', value: '#16a34a' },
  { label: 'Azul', value: '#2563eb' },
  { label: 'Laranja', value: '#ea580c' },
  { label: 'Roxo', value: '#7c3aed' },
];

// Negrito, itálico, sublinhado, tachado e realce.
export function EzRichTextInlineFormatButtons({
  ToolbarButton,
  editor,
  isPreview,
  formattingDisabled,
}: EzRichTextToolbarGroupProps & {
  isPreview: boolean;
  formattingDisabled: boolean;
}) {
  return (
    <>
      <ToolbarButton
        icon={Bold}
        title="Negrito"
        active={editor?.isActive('bold')}
        onClick={() => editor?.chain().focus().toggleBold().run()}
        disabled={isPreview}
      />
      <ToolbarButton
        icon={Italic}
        title="Itálico"
        active={editor?.isActive('italic')}
        onClick={() => editor?.chain().focus().toggleItalic().run()}
        disabled={isPreview}
      />
      <ToolbarButton
        icon={UnderlineIcon}
        title="Sublinhado"
        active={editor?.isActive('underline')}
        onClick={() => editor?.chain().focus().toggleUnderline().run()}
        disabled={isPreview}
      />
      <ToolbarButton
        icon={Strikethrough}
        title="Tachado"
        active={editor?.isActive('strike')}
        onClick={() => editor?.chain().focus().toggleStrike().run()}
        disabled={formattingDisabled}
      />
      <ToolbarButton
        icon={Highlighter}
        title="Realce"
        active={editor?.isActive('highlight')}
        onClick={() => editor?.chain().focus().toggleHighlight().run()}
        disabled={formattingDisabled}
      />
    </>
  );
}

// O botão de cor do texto e a paleta fixa (`TEXT_COLORS`).
export function EzRichTextColorPicker({
  ToolbarButton,
  editor,
  isColorPickerOpen,
  setIsColorPickerOpen,
  formattingDisabled,
}: EzRichTextToolbarGroupProps & {
  isColorPickerOpen: boolean;
  setIsColorPickerOpen: Dispatch<SetStateAction<boolean>>;
  formattingDisabled: boolean;
}) {
  const handleSetColor = (color: string) => {
    editor?.chain().focus().setColor(color).run();
    setIsColorPickerOpen(false);
  };

  const handleUnsetColor = () => {
    editor?.chain().focus().unsetColor().run();
    setIsColorPickerOpen(false);
  };

  return (
    <>
      <div className="relative">
        <ToolbarButton
          icon={Palette}
          title="Cor do texto"
          active={isColorPickerOpen}
          onClick={() => setIsColorPickerOpen((prev) => !prev)}
          disabled={formattingDisabled}
        />
        {isColorPickerOpen && (
          <div className="absolute z-10 top-full left-0 mt-1 flex flex-wrap gap-1 p-2 bg-surface border border-gray-200 rounded-lg shadow-lg w-[140px]">
            {TEXT_COLORS.map((color) => (
              <button
                key={color.value}
                type="button"
                title={`Cor: ${color.label}`}
                onClick={() => handleSetColor(color.value)}
                className="w-6 h-6 rounded-full border border-gray-300"
                style={{ backgroundColor: color.value }}
              />
            ))}
            <button
              type="button"
              title="Remover cor"
              onClick={handleUnsetColor}
              className="w-full mt-1 text-[11px] text-gray-600 hover:text-gray-900 text-left"
            >
              Remover cor
            </button>
          </div>
        )}
      </div>
    </>
  );
}

// Alinhar à esquerda, centralizar, à direita e justificar.
export function EzRichTextAlignmentButtons({
  ToolbarButton,
  editor,
  formattingDisabled,
}: EzRichTextToolbarGroupProps & { formattingDisabled: boolean }) {
  return (
    <>
      <ToolbarButton
        icon={AlignLeft}
        title="Alinhar à esquerda"
        active={editor?.isActive({ textAlign: 'left' })}
        onClick={() => editor?.chain().focus().setTextAlign('left').run()}
        disabled={formattingDisabled}
      />
      <ToolbarButton
        icon={AlignCenter}
        title="Centralizar"
        active={editor?.isActive({ textAlign: 'center' })}
        onClick={() => editor?.chain().focus().setTextAlign('center').run()}
        disabled={formattingDisabled}
      />
      <ToolbarButton
        icon={AlignRight}
        title="Alinhar à direita"
        active={editor?.isActive({ textAlign: 'right' })}
        onClick={() => editor?.chain().focus().setTextAlign('right').run()}
        disabled={formattingDisabled}
      />
      <ToolbarButton
        icon={AlignJustify}
        title="Justificar"
        active={editor?.isActive({ textAlign: 'justify' })}
        onClick={() => editor?.chain().focus().setTextAlign('justify').run()}
        disabled={formattingDisabled}
      />
    </>
  );
}

// Inserir link e inserir imagem por URL (pedidos ao usuário com `window.prompt`).
export function EzRichTextInsertButtons({
  ToolbarButton,
  editor,
  isPreview,
}: EzRichTextToolbarGroupProps & { isPreview: boolean }) {
  const handleAddLink = () => {
    if (!editor) return;
    const previousUrl = editor.getAttributes('link').href;
    const url = window.prompt('URL do link:', previousUrl);

    if (url === null) return;
    if (url === '') {
      editor.chain().focus().extendMarkRange('link').unsetLink().run();
      return;
    }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  const handleAddImage = () => {
    const url = window.prompt('URL da imagem:');
    if (url) {
      editor?.chain().focus().setImage({ src: url }).run();
    }
  };

  return (
    <>
      <ToolbarButton
        icon={Link2}
        title="Inserir Link"
        active={editor?.isActive('link')}
        onClick={handleAddLink}
        disabled={isPreview}
      />
      <ToolbarButton
        icon={ImageIcon}
        title="Inserir Imagem (URL)"
        onClick={handleAddImage}
        disabled={isPreview}
      />
    </>
  );
}

// Inserir tabela e, com o cursor numa tabela, os botões de linha, coluna e remoção.
export function EzRichTextTableControls({
  ToolbarButton,
  editor,
  formattingDisabled,
}: EzRichTextToolbarGroupProps & { formattingDisabled: boolean }) {
  return (
    <>
      <ToolbarButton
        icon={Table2}
        title="Inserir tabela"
        active={editor?.isActive('table')}
        onClick={() =>
          editor
            ?.chain()
            .focus()
            .insertTable({ rows: 3, cols: 3, withHeaderRow: true })
            .run()
        }
        disabled={formattingDisabled}
      />
      {editor?.isActive('table') && (
        <>
          <ToolbarButton
            icon={Rows3}
            title="Adicionar linha"
            onClick={() => editor?.chain().focus().addRowAfter().run()}
            disabled={formattingDisabled}
          />
          <ToolbarButton
            icon={Rows3}
            title="Remover linha"
            onClick={() => editor?.chain().focus().deleteRow().run()}
            disabled={formattingDisabled}
          />
          <ToolbarButton
            icon={Columns3}
            title="Adicionar coluna"
            onClick={() => editor?.chain().focus().addColumnAfter().run()}
            disabled={formattingDisabled}
          />
          <ToolbarButton
            icon={Columns3}
            title="Remover coluna"
            onClick={() => editor?.chain().focus().deleteColumn().run()}
            disabled={formattingDisabled}
          />
          <ToolbarButton
            icon={Trash2}
            title="Remover tabela"
            onClick={() => editor?.chain().focus().deleteTable().run()}
            disabled={formattingDisabled}
          />
        </>
      )}
    </>
  );
}
