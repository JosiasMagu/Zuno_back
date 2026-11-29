/**
 * O que a moderação diz ao dono do anúncio, com as mesmas palavras nos
 * equipamentos e nos serviços.
 */
import { PushService } from '../push/push.service';
import { ListingStatus, ListingStatusValue } from './listing-moderation';

const SENT_TO_REVIEW =
  'Alterações guardadas. Como mudou o que tinha sido aprovado, o anúncio volta à revisão antes de ficar público.';
const RESUBMITTED =
  'Alterações guardadas. O anúncio foi enviado de novo para revisão.';

/** Junta-se à mensagem das fotos adicionadas quando o anúncio volta à revisão. */
export const PHOTOS_SENT_TO_REVIEW =
  ' Como as fotos mudaram, o anúncio volta à revisão antes de ficar público.';

/** A mensagem de uma edição. `saved` é a de quando o anúncio fica como estava. */
export function editOutcomeMessage(
  backToReview: boolean,
  previous: ListingStatusValue,
  saved: string,
): string {
  if (!backToReview) {
    return saved;
  }

  return previous === ListingStatus.REJECTED ? RESUBMITTED : SENT_TO_REVIEW;
}

/** Tirar uma foto só devolve à revisão um anúncio rejeitado: é uma correcção. */
export function photoRemovedMessage(backToReview: boolean): string {
  return backToReview
    ? 'Foto removida. O anúncio foi enviado de novo para revisão.'
    : 'Foto removida com sucesso.';
}

export function approvalNoticeBody(title: string): string {
  return `"${title}" já está visível no catálogo público.`;
}

export function rejectionNoticeBody(
  title: string,
  reason: string | null,
): string {
  const whatNext = 'Corrige o anúncio e guarda para pedir nova revisão.';

  return reason
    ? `"${title}" não foi aprovado. Motivo: ${reason.replace(/\.+$/, '')}. ${whatNext}`
    : `"${title}" não foi aprovado. ${whatNext}`;
}

/** Aviso push ao dono sobre a moderação. Se falhar, não trava a operação. */
export function notifyOwner(
  push: PushService,
  pushToken: string | null | undefined,
  notice: { title: string; body: string; data: Record<string, string> },
): void {
  if (!pushToken) {
    return;
  }

  push.send({ to: pushToken, ...notice }).catch(() => {});
}
