// Envio da imagem colada na descrição do apontamento como anexo do chamado (issue 674).
import type { QueryClient } from '@tanstack/react-query';
import { api } from '../../lib/api';
import { preparePastedImage } from '../../lib/preparePastedImage';

export async function uploadWorklogImage(
  file: File,
  {
    ticketId,
    queryClient,
    setIsUploadingImage,
    setUploadError,
  }: {
    ticketId: string;
    queryClient: QueryClient;
    setIsUploadingImage: (uploading: boolean) => void;
    setUploadError: (message: string | null) => void;
  },
): Promise<string> {
  setIsUploadingImage(true);
  setUploadError(null);
  try {
    const formData = new FormData();
    const cleanFileName =
      file.name && file.name !== 'image.png'
        ? file.name
        : `evidencia_${new Date().toISOString().replace(/[:.]/g, '-')}.png`;
    const mimeType =
      file.type && file.type.startsWith('image/') ? file.type : 'image/png';
    const typedFile =
      file.type === mimeType
        ? file
        : new File([file], cleanFileName, { type: mimeType });
    const uploadFile = await preparePastedImage(typedFile);
    formData.append('file', uploadFile, uploadFile.name || cleanFileName);

    const res = await api.post<{
      id: string;
      fileUrl: string;
      originalName: string;
    }>(`/tickets/${ticketId}/attachments`, formData);

    queryClient.invalidateQueries({ queryKey: ['attachments', ticketId] });
    return res.data.fileUrl;
  } catch {
    setUploadError(
      'Falha ao processar e anexar imagem colada. Tente novamente.',
    );
    throw new Error('image-upload-failed');
  } finally {
    setIsUploadingImage(false);
  }
}
