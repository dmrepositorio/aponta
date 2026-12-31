// Importe antes do controller. Os decorators criam o storage ao carregar o módulo.
// Só o destino muda. O Multer continua validando e gravando os arquivos reais.
import { mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import multer from 'multer';

const directory = mkdtempSync(join(tmpdir(), 'aponta-multer-'));
const diskStorage = multer.diskStorage;
const storage = jest
  .spyOn(multer, 'diskStorage')
  .mockImplementation((options) =>
    diskStorage({ ...options, destination: directory }),
  );

afterAll(async () => {
  storage.mockRestore();
  await rm(directory, { recursive: true, force: true });
});
