import { PushService } from '../push/push.service';
import { ListingStatus } from './listing-moderation';
import {
  editOutcomeMessage,
  notifyOwner,
  photoRemovedMessage,
  rejectionNoticeBody,
} from './listing-notices';

const SAVED = 'Equipamento atualizado com sucesso.';

describe('editOutcomeMessage', () => {
  it('usa a mensagem de quem chama quando o anúncio fica como estava', () => {
    expect(editOutcomeMessage(false, ListingStatus.ACTIVE, SAVED)).toBe(SAVED);
  });

  it('avisa que um anúncio activo voltou à revisão', () => {
    expect(editOutcomeMessage(true, ListingStatus.ACTIVE, SAVED)).toContain(
      'volta à revisão',
    );
  });

  it('avisa que um anúncio rejeitado foi enviado de novo', () => {
    expect(editOutcomeMessage(true, ListingStatus.REJECTED, SAVED)).toContain(
      'enviado de novo para revisão',
    );
  });
});

describe('photoRemovedMessage', () => {
  it('diz quando tirar a foto reenviou o anúncio para revisão', () => {
    expect(photoRemovedMessage(true)).toContain('enviado de novo');
    expect(photoRemovedMessage(false)).toBe('Foto removida com sucesso.');
  });
});

describe('rejectionNoticeBody', () => {
  it('leva o motivo e o que fazer a seguir', () => {
    expect(rejectionNoticeBody('Betoneira 300L', 'Fotos desfocadas')).toBe(
      '"Betoneira 300L" não foi aprovado. Motivo: Fotos desfocadas. Corrige o anúncio e guarda para pedir nova revisão.',
    );
  });

  it('não repete o ponto final de um motivo que já o traz', () => {
    expect(rejectionNoticeBody('Betoneira 300L', 'Fotos desfocadas.')).toBe(
      '"Betoneira 300L" não foi aprovado. Motivo: Fotos desfocadas. Corrige o anúncio e guarda para pedir nova revisão.',
    );
  });

  it('sem motivo, diz só o que fazer a seguir', () => {
    expect(rejectionNoticeBody('Betoneira 300L', null)).toBe(
      '"Betoneira 300L" não foi aprovado. Corrige o anúncio e guarda para pedir nova revisão.',
    );
  });
});

describe('notifyOwner', () => {
  const send = jest.fn();
  const push = { send } as unknown as PushService;
  const notice = {
    title: 'Anúncio rejeitado',
    body: 'Corrige o anúncio.',
    data: { type: 'equipment_rejected' },
  };

  beforeEach(() => send.mockReset().mockResolvedValue(undefined));

  it('envia o aviso para o telemóvel do dono', () => {
    notifyOwner(push, 'ExponentPushToken[abc]', notice);

    expect(send).toHaveBeenCalledWith({
      to: 'ExponentPushToken[abc]',
      ...notice,
    });
  });

  it('não envia nada a um dono sem telemóvel registado', () => {
    notifyOwner(push, null, notice);

    expect(send).not.toHaveBeenCalled();
  });

  it('uma falha no envio não chega a quem chamou', async () => {
    send.mockRejectedValue(new Error('rede em baixo'));

    expect(() =>
      notifyOwner(push, 'ExponentPushToken[abc]', notice),
    ).not.toThrow();
    // Dá tempo à promessa rejeitada: sem o catch, o Jest falhava aqui.
    await new Promise((resolve) => setImmediate(resolve));
  });
});
