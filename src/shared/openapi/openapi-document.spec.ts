import { Controller, Get, INestApplication } from '@nestjs/common';
import { ApiResponse, OpenAPIObject } from '@nestjs/swagger';
import { Test } from '@nestjs/testing';

import { ApiMessage } from './api-envelope';
import {
  buildOpenApiDocument,
  contractOperations,
  serializeDocument,
} from './openapi-document';

@Controller('things')
class ThingsController {
  @Get('typed')
  @ApiMessage({ description: 'Feito.' })
  @ApiResponse({ status: 404, description: 'Não existe.' })
  typed() {
    return { message: 'ok' };
  }

  @Get('untyped')
  @ApiResponse({ status: 200, description: 'Sem formato.' })
  untyped() {
    return { message: 'ok' };
  }
}

describe('o documento do contrato', () => {
  let app: INestApplication;
  let document: OpenAPIObject;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ThingsController],
    }).compile();
    app = moduleRef.createNestApplication();
    document = buildOpenApiDocument(app);
  });

  afterAll(() => app.close());

  it('dá a todos os erros o corpo do HttpExceptionFilter', () => {
    const notFound = document.paths['/things/typed'].get?.responses['404'];

    expect(notFound).toMatchObject({
      description: 'Não existe.',
      content: {
        'application/json': {
          schema: { $ref: '#/components/schemas/ApiErrorBody' },
        },
      },
    });
    expect(document.components?.schemas).toHaveProperty('ApiErrorBody');
  });

  it('distingue as rotas que dizem o formato da resposta das que não dizem', () => {
    expect(contractOperations(document)).toEqual([
      { name: 'GET /things/typed', typed: true },
      { name: 'GET /things/untyped', typed: false },
    ]);
  });

  describe('como texto', () => {
    it('ordena as chaves, para duas gerações darem o mesmo ficheiro', () => {
      const shuffled = {
        paths: { '/b': { get: {} }, '/a': { get: {} } },
        openapi: '3.0.0',
      } as unknown as OpenAPIObject;

      expect(serializeDocument(shuffled)).toBe(
        [
          '{',
          '  "openapi": "3.0.0",',
          '  "paths": {',
          '    "/a": {',
          '      "get": {}',
          '    },',
          '    "/b": {',
          '      "get": {}',
          '    }',
          '  }',
          '}',
          '',
        ].join('\n'),
      );
    });

    it('deixa as listas pela ordem em que vêm', () => {
      const withList = {
        required: ['message', 'data'],
      } as unknown as OpenAPIObject;

      expect(JSON.parse(serializeDocument(withList))).toEqual({
        required: ['message', 'data'],
      });
    });
  });
});
