import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import type { Request } from 'express';
import { map, Observable } from 'rxjs';

import { STORED_NAMES } from './stored-names.decorator';
import { languageFrom, translateBody } from './translate';

/**
 * Responses go out in the language the app asked for in Accept-Language.
 * The services write their messages in Portuguese; this translates them on
 * the way out. The idempotency interceptor sits outside this one, so a
 * retried request gets back the answer it got the first time, in the same
 * language.
 */
@Injectable()
export class TranslateResponseInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context.switchToHttp().getRequest<Request>();
    const language = languageFrom(request.headers['accept-language']);
    if (language === 'pt') return next.handle();
    const storedNames =
      Reflect.getMetadata(STORED_NAMES, context.getHandler()) === true;
    return next
      .handle()
      .pipe(
        map((body: unknown) => translateBody(body, language, { storedNames })),
      );
  }
}
