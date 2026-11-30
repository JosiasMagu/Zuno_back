import { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  getSchemaPath,
  OpenAPIObject,
  SwaggerModule,
} from '@nestjs/swagger';

import { ApiErrorBody } from './api-error.response';

const JSON_BODY = 'application/json';
const HTTP_METHODS = ['get', 'post', 'put', 'patch', 'delete'] as const;

interface DocumentedResponse {
  content?: Record<string, unknown>;
}

interface DocumentedOperation {
  responses?: Record<string, DocumentedResponse>;
}

/** Uma operação do contrato, no formato "GET /api/v1/payments/{id}". */
export interface ContractOperation {
  name: string;
  /** A resposta de sucesso diz o formato do corpo. */
  typed: boolean;
}

function operationsOf(
  document: OpenAPIObject,
): [name: string, operation: DocumentedOperation][] {
  return Object.entries(document.paths).flatMap(([path, item]) =>
    HTTP_METHODS.filter((method) => item[method]).map(
      (method): [string, DocumentedOperation] => [
        `${method.toUpperCase()} ${path}`,
        item[method] as DocumentedOperation,
      ],
    ),
  );
}

/**
 * Todos os erros saem do HttpExceptionFilter com o mesmo corpo. Fica dito
 * aqui uma vez, em vez de em cada resposta de erro de cada rota.
 */
function describeErrorBodies(document: OpenAPIObject): void {
  const errorBody = {
    [JSON_BODY]: { schema: { $ref: getSchemaPath(ApiErrorBody) } },
  };

  for (const [, operation] of operationsOf(document)) {
    for (const [status, response] of Object.entries(
      operation.responses ?? {},
    )) {
      if (Number(status) >= 400 && !response.content) {
        response.content = errorBody;
      }
    }
  }
}

/**
 * O contrato da API, tirado do código: as rotas dos controladores, os DTOs
 * dos pedidos e as classes das respostas. É o mesmo documento que o /docs
 * mostra e que `npm run openapi:export` escreve em docs/openapi.json.
 */
export function buildOpenApiDocument(app: INestApplication): OpenAPIObject {
  const config = new DocumentBuilder()
    .setTitle('Zuno API')
    .setDescription('API oficial da plataforma Zuno')
    .setVersion('1.0.0')
    .addBearerAuth(
      {
        type: 'http',
        scheme: 'bearer',
        bearerFormat: 'JWT',
        description: 'Insere o access token JWT',
      },
      'access-token',
    )
    .build();

  const document = SwaggerModule.createDocument(app, config, {
    extraModels: [ApiErrorBody],
  });
  describeErrorBodies(document);

  return document;
}

/** Cada operação do contrato e se a sua resposta de sucesso tem formato. */
export function contractOperations(
  document: OpenAPIObject,
): ContractOperation[] {
  return operationsOf(document).map(([name, operation]) => ({
    name,
    typed: Object.entries(operation.responses ?? {}).some(
      ([status, response]) => status.startsWith('2') && !!response.content,
    ),
  }));
}

/**
 * O documento como texto estável: as chaves ordenadas, para duas gerações
 * do mesmo código darem o mesmo ficheiro e o diff mostrar só o que mudou.
 */
export function serializeDocument(document: OpenAPIObject): string {
  const sorted = (value: unknown): unknown => {
    if (Array.isArray(value)) {
      return value.map(sorted);
    }
    if (value && typeof value === 'object') {
      // Ordem dos códigos dos caracteres, igual em qualquer máquina.
      return Object.fromEntries(
        Object.entries(value)
          .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
          .map(([key, inner]) => [key, sorted(inner)]),
      );
    }
    return value;
  };

  return `${JSON.stringify(sorted(document), null, 2)}\n`;
}
