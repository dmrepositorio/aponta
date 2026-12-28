import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ArticlesService } from './articles.service';
import { CreateArticleDto } from './dto/create-article.dto';

// Issues #921 e #922: a API recusava "folderId", que a tela envia ao criar dentro de uma pasta.
describe('artigo criado dentro de uma pasta', () => {
  const agent = { id: 'agent-1', role: Role.AGENT };
  const body = { title: 'T', content: 'C', folderId: 'folder-1' };
  const prisma = {
    article: { create: jest.fn() },
    knowledgeFolder: { findUnique: jest.fn() },
  };
  const service = new ArticlesService(prisma as never, {} as never);

  beforeEach(() => jest.resetAllMocks());

  it('a validação aceita folderId', async () => {
    const pipe = new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    });
    await expect(
      pipe.transform(body, { type: 'body', metatype: CreateArticleDto }),
    ).resolves.toMatchObject({ folderId: 'folder-1' });
  });

  it('grava o artigo na pasta', async () => {
    prisma.knowledgeFolder.findUnique.mockResolvedValue({ id: 'folder-1' });
    await service.create(body as CreateArticleDto, agent);
    expect(prisma.article.create.mock.calls[0][0].data.folderId).toBe(
      'folder-1',
    );
  });

  it('recusa pasta inexistente sem gravar', async () => {
    prisma.knowledgeFolder.findUnique.mockResolvedValue(null);
    await expect(
      (async () => service.create(body as CreateArticleDto, agent))(),
    ).rejects.toThrow(BadRequestException);
    expect(prisma.article.create).not.toHaveBeenCalled();
  });
});
