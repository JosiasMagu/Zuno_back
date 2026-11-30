import { existsSync, readFileSync, writeFileSync } from 'fs';
import { join } from 'path';

import { NestFactory } from '@nestjs/core';

import { AppModule } from './app.module';
import { applyApiPrefix } from './shared/http/api-prefix';
import {
  buildOpenApiDocument,
  contractOperations,
  serializeDocument,
} from './shared/openapi/openapi-document';

const CONTRACT_FILE = join(process.cwd(), 'docs', 'openapi.json');

/** O que está em disco, com os fins de linha que o git põe no Windows desfeitos. */
function contractOnDisk(): string | null {
  return existsSync(CONTRACT_FILE)
    ? readFileSync(CONTRACT_FILE, 'utf8').replace(/\r\n/g, '\n')
    : null;
}

/**
 * Escreve o contrato da API em docs/openapi.json. Corre sobre o código
 * compilado pelo `nest build`, porque os formatos saem do plugin do Swagger.
 *
 *   node dist/export-openapi.js           escreve o ficheiro
 *   node dist/export-openapi.js --check   falha se o ficheiro não bate com o código
 *
 * A aplicação sobe em modo de pré-visualização: lê as rotas e os tipos sem
 * criar os serviços, por isso não precisa da base de dados.
 */
async function main() {
  const app = await NestFactory.create(AppModule, {
    preview: true,
    abortOnError: false,
    logger: false,
  });
  applyApiPrefix(app);

  const document = buildOpenApiDocument(app);
  const contract = serializeDocument(document);
  const operations = contractOperations(document);
  const untyped = operations.filter(({ typed }) => !typed);

  console.log(
    `${operations.length} operações, ${operations.length - untyped.length} com o formato da resposta.`,
  );

  // Uma rota sem o formato da resposta é um buraco no contrato.
  if (untyped.length > 0) {
    console.error(
      [
        'Falta o formato da resposta em:',
        ...untyped.map(({ name }) => `  ${name}`),
        'Usa um dos decoradores de shared/openapi/api-envelope.',
      ].join('\n'),
    );
    process.exitCode = 1;
    return;
  }

  if (!process.argv.includes('--check')) {
    writeFileSync(CONTRACT_FILE, contract);
    console.log(`Contrato escrito em ${CONTRACT_FILE}.`);
    return;
  }

  if (contractOnDisk() !== contract) {
    console.error(
      'docs/openapi.json não bate com o código. Corre `npm run openapi:export` e junta o ficheiro ao commit.',
    );
    process.exitCode = 1;
  }
}

void main();
