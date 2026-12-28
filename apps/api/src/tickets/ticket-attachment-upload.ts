import { BadRequestException } from '@nestjs/common';
import { MulterOptions } from '@nestjs/platform-express/multer/interfaces/multer-options.interface';
import { randomUUID } from 'crypto';
import { diskStorage } from 'multer';
import { resolveSafeUploadExtension } from '../common/safe-upload-extension';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_MIME = [
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'application/zip',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

/** Regras de upload do chamado, as mesmas para o anexo do apontamento (#732). */
export const TICKET_ATTACHMENT_UPLOAD: MulterOptions = {
  storage: diskStorage({
    destination: './uploads',
    // Extension is derived ONLY from the already-allowlisted MIME
    // type, never from the client-supplied `originalname` — see
    // safe-upload-extension.ts for why that matters.
    filename: (_req, file, cb) => {
      const unique = randomUUID();
      cb(null, `${unique}${resolveSafeUploadExtension(file.mimetype)}`);
    },
  }),
  limits: { fileSize: MAX_FILE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME.includes(file.mimetype)) {
      cb(
        new BadRequestException(
          `Tipo de arquivo não permitido: ${file.mimetype}`,
        ),
        false,
      );
      return;
    }
    cb(null, true);
  },
};

/** Colunas do arquivo gravado em disco, iguais nos dois uploads. */
export function storedFileColumns(file: Express.Multer.File) {
  return {
    filename: file.filename,
    originalName: file.originalname,
    mimeType: file.mimetype,
    fileUrl: `/uploads/${file.filename}`,
  };
}
