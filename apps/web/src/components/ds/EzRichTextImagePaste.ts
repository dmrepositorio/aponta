import type { EditorView } from '@tiptap/pm/view';

// Colar e soltar imagem no editor (issue 641: saiu do EzRichText.tsx sem mudar texto, só o
// parâmetro `data` virou `dataTransfer`). O EzRichText reexporta estas funções pelo caminho
// antigo, porque o teste e o index do DS as importam de lá.
export function collectImageFiles(dataTransfer: DataTransfer | null): File[] {
  if (!dataTransfer) return [];
  const files: File[] = [];
  if (dataTransfer.files?.length) {
    for (const file of Array.from(dataTransfer.files)) {
      if (file.type.startsWith('image/')) files.push(file);
    }
  }
  if (files.length === 0 && dataTransfer.items) {
    for (const item of Array.from(dataTransfer.items)) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
  }
  return files;
}

export function insertImageAtCursor(
  view: EditorView,
  url: string,
  alt: string,
) {
  const image = view.state.schema.nodes.image;
  if (!image) return;
  const imageNode = image.create({ src: url, alt });
  let tr = view.state.tr.replaceSelectionWith(imageNode);
  const paragraph = view.state.schema.nodes.paragraph;
  if (paragraph) {
    tr = tr.insert(tr.selection.from, paragraph.create());
  }
  view.dispatch(tr.scrollIntoView());
}

export function tryHandleImageFiles(
  view: EditorView,
  dataTransfer: DataTransfer | null,
  upload?: (file: File) => Promise<string>,
): boolean {
  if (!upload) return false;
  const files = collectImageFiles(dataTransfer);
  if (files.length === 0) return false;
  void (async () => {
    for (const file of files) {
      try {
        const url = await upload(file);
        insertImageAtCursor(view, url, file.name || 'Evidência anexada');
      } catch {
        // Consumer surfaces upload errors.
      }
    }
  })();
  return true;
}
