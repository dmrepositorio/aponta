import { join } from 'node:path';

// O build da API leva src/assets ao lado do bundle. O e-mail não depende do site para exibir a marca.
export const apontaLogo = {
  cid: 'marca@aponta',
  contentType: 'image/png',
  contentDisposition: 'inline' as const,
  path: join(__dirname, 'assets', 'aponta-verde.png'),
};
