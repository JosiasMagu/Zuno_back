import 'reflect-metadata';

import {
  ApiData,
  ApiDataList,
  ApiMessage,
  ApiNullableData,
  ApiPage,
  ApiPlain,
} from './api-envelope';

/** Onde o @nestjs/swagger guarda as respostas de uma rota. */
const API_RESPONSE = 'swagger/apiResponse';

class Thing {
  id!: string;
}

// As rotas que cumprem o que prometem. Se um decorador deixasse de aceitar
// uma delas, este ficheiro não compilava.
class Routes {
  @ApiData(Thing, { description: 'Uma coisa.' })
  one() {
    return { message: 'ok', data: { id: '1' } };
  }

  @ApiNullableData(Thing)
  maybe() {
    return Promise.resolve({ message: 'ok', data: null });
  }

  @ApiDataList(Thing, { status: 201 })
  all() {
    return { message: 'ok', data: [{ id: '1' }] };
  }

  @ApiPage(Thing, { flatTotals: true })
  page() {
    const meta = {
      page: 1,
      limit: 10,
      total: 1,
      totalPages: 1,
      hasNextPage: false,
      hasPreviousPage: false,
    };
    return { message: 'ok', data: [{ id: '1' }], meta };
  }

  @ApiMessage()
  done() {
    return { message: 'ok' };
  }

  @ApiPlain(Thing)
  bare() {
    return { id: '1' };
  }
}

// As rotas que prometem uma coisa e devolvem outra. Cada `@ts-expect-error`
// só compila enquanto o decorador recusar a rota: é a prova de que o
// contrato não se pode afastar do código sem o `tsc` falhar.
export class BrokenRoutes {
  // @ts-expect-error devolve um campo que não é o de Thing
  @ApiData(Thing)
  wrongShape() {
    return { message: 'ok', data: { name: 'x' } };
  }

  // @ts-expect-error devolve o tipo errado no campo
  @ApiData(Thing)
  wrongType() {
    return { message: 'ok', data: { id: 1 } };
  }

  // @ts-expect-error pode devolver null e o contrato não o diz
  @ApiData(Thing)
  unexpectedNull() {
    return { message: 'ok', data: null as Thing | null };
  }

  // @ts-expect-error promete uma lista e devolve um só
  @ApiDataList(Thing)
  notAList() {
    return { message: 'ok', data: { id: '1' } };
  }

  // @ts-expect-error falta o `meta` da página
  @ApiPage(Thing)
  noMeta() {
    return { message: 'ok', data: [{ id: '1' }] };
  }

  // @ts-expect-error falta a mensagem
  @ApiMessage()
  noMessage() {
    return { data: 1 };
  }
}

/** A resposta que o decorador pôs na rota, tal como o Swagger a lê. */
function documented(route: keyof Routes) {
  const responses = Reflect.getMetadata(
    API_RESPONSE,
    Routes.prototype[route],
  ) as Record<
    string,
    { description?: string; schema?: unknown; type?: unknown }
  >;
  const [[status, response]] = Object.entries(responses);

  return { status, ...response };
}

const THING = { $ref: '#/components/schemas/Thing' };
const MESSAGE = {
  type: 'string',
  description: 'Frase para mostrar a quem usa a app.',
};

describe('os decoradores do envelope', () => {
  it('ApiData documenta { message, data } com o modelo', () => {
    expect(documented('one')).toEqual({
      status: '200',
      description: 'Uma coisa.',
      schema: {
        type: 'object',
        required: ['message', 'data'],
        properties: { message: MESSAGE, data: THING },
      },
    });
  });

  it('ApiNullableData diz que data pode vir null', () => {
    expect(documented('maybe').schema).toMatchObject({
      properties: { data: { allOf: [THING], nullable: true } },
    });
  });

  it('ApiDataList documenta uma lista, com o estado pedido', () => {
    expect(documented('all')).toMatchObject({
      status: '201',
      schema: { properties: { data: { type: 'array', items: THING } } },
    });
  });

  it('ApiPage junta o meta e, a pedido, os totais fora dele', () => {
    expect(documented('page').schema).toMatchObject({
      required: [
        'message',
        'data',
        'meta',
        'total',
        'page',
        'limit',
        'totalPages',
      ],
      properties: {
        data: { type: 'array', items: THING },
        meta: { $ref: '#/components/schemas/PageMeta' },
      },
    });
  });

  it('ApiMessage documenta só a mensagem', () => {
    expect(documented('done').schema).toEqual({
      type: 'object',
      required: ['message'],
      properties: { message: MESSAGE },
    });
  });

  it('ApiPlain documenta o corpo sem envelope', () => {
    expect(documented('bare')).toMatchObject({ status: '200', type: Thing });
  });
});
