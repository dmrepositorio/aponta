import { randomUUID } from 'node:crypto';
import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Role } from '@prisma/client';
import request from 'supertest';
import { JwtStrategy } from '../auth/jwt.strategy';
import { ScopeAccess } from '../core/security/scope-access';
import { FeatureFlagsService } from '../feature-flags/feature-flags.service';
import { DEFAULT_PERMISSION_GROUPS } from '../permission-groups/default-permission-groups';
import { PermissionsService } from '../permissions/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { CommentsController } from './comments.controller';
import { CommentsService } from './comments.service';
import { MaskAccess } from './mask-access';

const endpoint = '/tickets/t1/comments';
const requester = { id: 'u1', role: Role.CLIENT, organizationId: 'a' };
const team = { id: 'agent', role: Role.AGENT, name: 'Equipe restrita' };
const publicReply = {
  id: 'public',
  content: 'Retorno',
  isInternal: false,
  author: team,
  attachments: [{ id: 'public-file' }],
};
const privateNote = {
  id: 'private',
  content: 'Sigiloso',
  isInternal: true,
  author: team,
  attachments: [{ id: 'private-file' }],
};

// O HTTP, o JWT, a autorização e a projeção são reais. Apenas o banco é simulado.
describe.each([false, true])(
  'GET de Comunicação com rbac-permission-only=%s',
  (flagOn) => {
    let app: INestApplication;
    const secret = randomUUID();
    const jwt = new JwtService({ secret });
    let role: Role;
    let permissions: string[];
    let comments: (typeof publicReply)[];
    const ticket = jest.fn();
    const create = jest.fn();
    const findMany = jest.fn(({ where }) =>
      comments.filter(
        (item) =>
          where.isInternal === undefined ||
          where.isInternal === item.isInternal,
      ),
    );
    const run = (method: 'get' | 'post' = 'get') =>
      request(app.getHttpServer())
        [method](endpoint)
        .auth(jwt.sign({ sub: requester.id }), { type: 'bearer' });

    beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
        controllers: [CommentsController],
        providers: [
          JwtStrategy,
          CommentsService,
          MaskAccess,
          ScopeAccess,
          PermissionsService,
          {
            provide: ConfigService,
            useValue: new ConfigService({ JWT_SECRET: secret }),
          },
          { provide: EventEmitter2, useValue: new EventEmitter2() },
          {
            provide: FeatureFlagsService,
            useValue: { isRbacPermissionOnly: () => flagOn },
          },
          {
            provide: UsersService,
            useValue: { findById: async () => ({ ...requester, role }) },
          },
          {
            provide: PrismaService,
            useValue: {
              user: {
                findUnique: async ({ where }: { where: { id: string } }) => ({
                  permissionGroupLinks: [
                    {
                      permissionGroup: {
                        permissions:
                          where.id === team.id
                            ? DEFAULT_PERMISSION_GROUPS.AGENT.permissions
                            : permissions,
                      },
                    },
                  ],
                }),
              },
              ticket: { findUnique: ticket },
              comment: { findMany, create },
            },
          },
        ],
      }).compile();
      app = moduleRef.createNestApplication();
      await app.init();
    });
    afterAll(async () => {
      await app.close();
    });
    beforeEach(() => {
      jest.clearAllMocks();
      role = Role.CLIENT;
      permissions = DEFAULT_PERMISSION_GROUPS.CLIENT.permissions;
      ticket
        .mockReset()
        .mockResolvedValue({ id: 't1', requesterId: requester.id });
      comments = [publicReply, privateNote];
    });

    it('permite ao solicitante consultar somente respostas públicas e oculta autoria da equipe', async () => {
      const response = await run();
      expect(response.status).toBe(200);
      expect(response.body).toEqual([
        { ...publicReply, author: { ...team, name: null, authorKind: 'TEAM' } },
      ]);
      expect(findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            ticketId: 't1',
            isInternal: false,
            ticket: { requesterId: requester.id },
          }),
          orderBy: { createdAt: 'asc' },
        }),
      );
    });

    it('não distingue só notas internas de uma conversa vazia', async () => {
      for (const rows of [[], [privateNote]]) {
        comments = rows;
        const response = await run();
        expect(response.status).toBe(200);
        expect(response.body).toEqual([]);
      }
    });

    it('não distingue chamados de terceiros na mesma ou outra empresa de ID inexistente', async () => {
      const responses = [];
      for (const other of [
        null,
        { requesterId: 'u2', organizationId: 'a' },
        { requesterId: 'u3', organizationId: 'b' },
      ]) {
        ticket.mockResolvedValueOnce(other);
        const response = await run();
        expect(response.status).toBe(404);
        responses.push(response.text);
      }
      expect(new Set(responses).size).toBe(1);
      expect(findMany).not.toHaveBeenCalled();
    });

    it('nega requisições sem JWT e permissões incompletas sem consultar o chamado', async () => {
      expect((await request(app.getHttpServer()).get(endpoint)).status).toBe(
        401,
      );
      for (const grants of [
        [],
        ['VIEW_OWN_TICKETS'],
        ['ACCESS_CLIENT_PORTAL'],
      ]) {
        permissions = grants;
        expect((await run()).status).toBe(403);
      }
      expect(ticket).not.toHaveBeenCalled();
    });

    it('mantém a negativa do Cliente Master padrão e o acesso da equipe', async () => {
      role = Role.CLIENT_MASTER;
      permissions = DEFAULT_PERMISSION_GROUPS.CLIENT_MASTER.permissions;
      expect((await run()).status).toBe(403);
      role = Role.AGENT;
      permissions = DEFAULT_PERMISSION_GROUPS.AGENT.permissions;
      const response = await run();
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(2);
    });

    it('preserva acesso explícito à comunicação e a máscara do modo atual', async () => {
      permissions = [...permissions, 'VIEW_ADD_INTERNAL_COMMUNICATION'];
      const response = await run();
      expect(response.status).toBe(200);
      expect(response.body).toHaveLength(flagOn ? 2 : 1);
    });

    it('não autoriza postagem de comentário ou nota pelo Cliente padrão', async () => {
      for (const isInternal of [true, false]) {
        expect(
          (await run('post').send({ content: 'Teste', isInternal })).status,
        ).toBe(403);
      }
      expect(create).not.toHaveBeenCalled();
    });
  },
);
