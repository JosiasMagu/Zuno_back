import { Injectable, Logger } from '@nestjs/common';

import { PrismaService } from '../db/prisma.service';
import { LANGUAGES, Language, translate } from '../i18n/translate';

export interface PushPayload {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

/**
 * Push notifications through Expo. They are written in Portuguese and go out
 * in the language the recipient's app last asked for.
 */
@Injectable()
export class PushService {
  private readonly logger = new Logger(PushService.name);

  constructor(private readonly prisma: PrismaService) {}

  async send(payload: PushPayload): Promise<void> {
    if (!payload.to || !payload.to.startsWith('ExponentPushToken')) {
      return;
    }

    try {
      const language = await this.languageOf(payload.to);
      const title = translate(payload.title, language);
      const body = translate(payload.body, language);

      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
        },
        body: JSON.stringify({
          to: payload.to,
          title,
          body,
          data: payload.data ?? {},
          sound: 'default',
          priority: 'high',
        }),
      });

      const result = (await response.json()) as {
        data?: { status?: string; message?: string };
      };

      if (result?.data?.status === 'error') {
        this.logger.warn(
          `Push falhou para ${payload.to}: ${result.data.message}`,
        );
      } else {
        this.logger.log(`Push enviado para ${payload.to}: ${title}`);
      }
    } catch (error) {
      this.logger.error('Erro ao enviar push notification', error);
    }
  }

  /**
   * The language of the account the device belongs to. Portuguese when it
   * can't be told, so the notification still goes out.
   */
  private async languageOf(pushToken: string): Promise<Language> {
    try {
      const user = await this.prisma.user.findFirst({
        where: { pushToken },
        select: { language: true },
      });
      const language = user?.language as Language | undefined;
      return language && LANGUAGES.includes(language) ? language : 'pt';
    } catch (error) {
      this.logger.warn(`Língua do push por saber: ${String(error)}`);
      return 'pt';
    }
  }

  async sendToMany(payloads: PushPayload[]): Promise<void> {
    await Promise.allSettled(payloads.map((p) => this.send(p)));
  }
}
