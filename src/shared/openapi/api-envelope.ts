import { applyDecorators, Type } from '@nestjs/common';
import { ApiExtraModels, ApiResponse, getSchemaPath } from '@nestjs/swagger';

import { PageMeta } from './page-meta.response';

type Schema = Record<string, unknown>;

interface EnvelopeOptions {
  /** 200 por omissão. Um POST que cria responde 201. */
  status?: number;
  description?: string;
}

interface PageOptions extends EnvelopeOptions {
  /**
   * O catálogo de equipamentos repete o total e a página fora de `meta`,
   * para a versão da app que ainda os lê aí.
   */
  flatTotals?: boolean;
}

/**
 * Um decorador de rota que só compila num método que devolve `Body`. É o que
 * prende o contrato ao código: se a rota deixar de devolver o que aqui se
 * promete, o `tsc` falha.
 */
type RouteReturning<Body> = <
  Handler extends (...args: never[]) => Body | Promise<Body>,
>(
  target: object,
  key: string | symbol,
  descriptor: TypedPropertyDescriptor<Handler>,
) => void;

interface Message {
  message: string;
}

const MESSAGE: Schema = {
  type: 'string',
  description: 'Frase para mostrar a quem usa a app.',
};

/** Todas as respostas trazem `message`; o resto depende da rota. */
function envelope(
  options: EnvelopeOptions,
  models: Type<unknown>[],
  properties: Record<string, Schema> = {},
) {
  return applyDecorators(
    ApiExtraModels(...models),
    ApiResponse({
      status: options.status ?? 200,
      description: options.description,
      schema: {
        type: 'object',
        required: ['message', ...Object.keys(properties)],
        properties: { message: MESSAGE, ...properties },
      },
    }),
  );
}

const ref = (model: Type<unknown>): Schema => ({ $ref: getSchemaPath(model) });
const listOf = (model: Type<unknown>): Schema => ({
  type: 'array',
  items: ref(model),
});

/** Resposta `{ message, data }`, com `data` no formato de `model`. */
export function ApiData<T>(
  model: Type<T>,
  options: EnvelopeOptions = {},
): RouteReturning<Message & { data: T }> {
  return envelope(options, [model], { data: ref(model) });
}

/** Como `ApiData`, numa rota em que `data` pode vir null. */
export function ApiNullableData<T>(
  model: Type<T>,
  options: EnvelopeOptions = {},
): RouteReturning<Message & { data: T | null }> {
  return envelope(options, [model], {
    data: { allOf: [ref(model)], nullable: true },
  });
}

/** Resposta `{ message, data }`, com `data` numa lista inteira de `model`. */
export function ApiDataList<T>(
  model: Type<T>,
  options: EnvelopeOptions = {},
): RouteReturning<Message & { data: T[] }> {
  return envelope(options, [model], { data: listOf(model) });
}

const COUNT: Schema = { type: 'number' };
const FLAT_TOTALS = {
  total: COUNT,
  page: COUNT,
  limit: COUNT,
  totalPages: COUNT,
};

/** Resposta `{ message, data, meta }`: uma página de `model`. */
export function ApiPage<T>(
  model: Type<T>,
  options: PageOptions = {},
): RouteReturning<Message & { data: T[]; meta: PageMeta }> {
  return envelope(options, [model, PageMeta], {
    data: listOf(model),
    meta: ref(PageMeta),
    ...(options.flatTotals ? FLAT_TOTALS : {}),
  });
}

/** Resposta só com `{ message }`. */
export function ApiMessage(
  options: EnvelopeOptions = {},
): RouteReturning<Message> {
  return envelope(options, []);
}

/** Resposta sem envelope: o corpo é o próprio `model`. */
export function ApiPlain<T>(
  model: Type<T>,
  options: EnvelopeOptions = {},
): RouteReturning<T> {
  return applyDecorators(
    ApiResponse({
      status: options.status ?? 200,
      description: options.description,
      type: model,
    }),
  );
}
