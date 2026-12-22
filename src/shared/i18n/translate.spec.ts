import { EN } from './en';
import {
  languageFrom,
  namesLanguage,
  translate,
  translateBody,
} from './translate';

describe('translate', () => {
  it('leaves Portuguese as it is', () => {
    expect(translate('Reserva não encontrada.', 'pt')).toBe(
      'Reserva não encontrada.',
    );
  });

  it('finds a fixed message', () => {
    expect(translate('Reserva não encontrada.', 'en')).toBe(
      'Booking not found.',
    );
  });

  it('fills a template with the values of the Portuguese message', () => {
    expect(
      translate('Ana Mondlane confirmou a sua reserva de "Bomba INGCO"', 'en'),
    ).toBe('Ana Mondlane confirmed your booking of "Bomba INGCO"');
  });

  it('translates a fixed phrase put into a message', () => {
    expect(
      translate(
        'O pagamento de "Bomba INGCO" foi confirmado. Já pode entregar o equipamento.',
        'en',
      ),
    ).toBe(
      'The payment for "Bomba INGCO" is confirmed. You can hand over the equipment now.',
    );
    expect(
      translate('Só o dono do imóvel pode confirmar esta estadia.', 'en'),
    ).toBe("Only the property's owner can confirm this stay.");
  });

  it('rewrites an amount and a nested phrase the English way', () => {
    // The same format the payment notifier writes.
    const amount = `${(12700.5).toLocaleString('pt-PT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MZN`;

    expect(
      translate(
        `Enviámos o pagamento de ${amount} para o seu M-Pesa (referência QGH7RT51XK).`,
        'en',
      ),
    ).toBe(
      'We sent the payment of MZN 12,700.50 to your M-Pesa (reference QGH7RT51XK).',
    );
  });

  it('rewrites a visit date the English way', () => {
    // The same format the visits service writes.
    const when = new Date('2026-12-24T08:00:00Z').toLocaleString('pt-PT', {
      timeZone: 'Africa/Maputo',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      hour: '2-digit',
      minute: '2-digit',
    });

    expect(
      translate(
        `O dono confirmou a visita a "T3 na Matola" (${when}). Já pode ver a morada e o telefone.`,
        'en',
      ),
    ).toBe(
      'The owner confirmed the visit to "T3 na Matola" (Thursday 24 December at 10:00). You can now see the address and phone number.',
    );
  });

  it('keeps what someone typed', () => {
    expect(
      translate(
        '"Casa Azul" não foi aprovado. Motivo: Fotos escuras. Corrija o anúncio e guarde para pedir nova revisão.',
        'en',
      ),
    ).toBe(
      '"Casa Azul" wasn\'t approved. Reason: Fotos escuras. Fix the listing and save it to ask for a new review.',
    );
  });

  it('leaves a text the catalogue does not know', () => {
    expect(translate('Uma frase nova.', 'en')).toBe('Uma frase nova.');
  });

  it('keeps the same holes in every English text', () => {
    const holes = (s: string) => (s.match(/\{\d+\}/g) ?? []).sort().join();
    for (const [pt, en] of Object.entries(EN)) {
      expect([pt, holes(en)]).toEqual([pt, holes(pt)]);
    }
  });
});

describe('languageFrom', () => {
  it.each([
    ['en', 'en'],
    ['en-GB,en;q=0.9', 'en'],
    ['EN-us', 'en'],
    ['pt', 'pt'],
    ['pt-PT,en;q=0.5', 'pt'],
    ['fr', 'pt'],
    ['', 'pt'],
    [undefined, 'pt'],
  ])('%s → %s', (header, language) => {
    expect(languageFrom(header)).toBe(language);
  });

  it('knows when a request named no language', () => {
    expect(namesLanguage(undefined)).toBe(false);
    expect(namesLanguage(' ')).toBe(false);
    expect(namesLanguage('en')).toBe(true);
  });
});

describe('translateBody', () => {
  it('leaves a Portuguese answer untouched', () => {
    const body = { message: 'Sessão iniciada.' };
    expect(translateBody(body, 'pt')).toBe(body);
  });

  it('translates the message without changing the original body', () => {
    const body = { message: 'Sessão iniciada.', data: { id: 'u1' } };
    const out = translateBody(body, 'en');
    expect(out).toEqual({ message: 'Signed in.', data: { id: 'u1' } });
    expect(body.message).toBe('Sessão iniciada.');
  });

  it('translates the texts the server wrote inside the answer', () => {
    const body = {
      data: {
        canDelete: false,
        blockers: [
          { kind: 'STAYS', count: 2, label: '2 estadias em curso' },
          {
            kind: 'VISITS',
            count: 1,
            label: '1 visita a uma casa por terminar',
          },
        ],
        dispute: { resolution: 'Resolvido parcialmente com reembolso de 40%.' },
      },
    };
    expect(translateBody(body, 'en').data).toEqual({
      canDelete: false,
      blockers: [
        { kind: 'STAYS', count: 2, label: '2 stays under way' },
        { kind: 'VISITS', count: 1, label: '1 house visit not finished' },
      ],
      dispute: {
        resolution: EN['Resolvido parcialmente com reembolso de {0}%.'].replace(
          '{0}',
          '40',
        ),
      },
    });
  });

  it('leaves what people typed alone', () => {
    const body = {
      data: {
        // A quote's message is the supplier's own text.
        quote: { message: 'Sessão iniciada.' },
        // A typed reason that happens to look like a short template.
        visit: { reason: 'Faltou à visita ontem.' },
      },
    };
    expect(translateBody(body, 'en')).toBe(body);
  });

  it('uses the English name of something named in both languages', () => {
    const body = {
      data: [
        { id: 'c1', name: 'Canalização', nameEn: 'Plumbing' },
        { id: 'c2', name: 'Nova', nameEn: null },
        {
          id: 'e1',
          title: 'Bomba',
          category: { name: 'Limpeza', nameEn: 'Cleaning' },
        },
      ],
    };
    expect(translateBody(body, 'en').data).toEqual([
      { id: 'c1', name: 'Plumbing', nameEn: 'Plumbing' },
      { id: 'c2', name: 'Nova', nameEn: null },
      {
        id: 'e1',
        title: 'Bomba',
        category: { name: 'Cleaning', nameEn: 'Cleaning' },
      },
    ]);
    expect(translateBody(body, 'pt')).toBe(body);
  });

  it('keeps stored names for the screens that edit them', () => {
    const body = {
      message: 'Sessão iniciada.',
      data: [{ id: 'c1', name: 'Canalização', nameEn: 'Plumbing' }],
    };
    expect(translateBody(body, 'en', { storedNames: true })).toEqual({
      message: 'Signed in.',
      data: [{ id: 'c1', name: 'Canalização', nameEn: 'Plumbing' }],
    });
  });

  it('passes through what is not a plain object', () => {
    const when = new Date('2026-12-22T10:00:00Z');
    const body = { data: { when } };
    expect(translateBody(body, 'en').data.when).toBe(when);
    const buffer = Buffer.from('x');
    expect(translateBody(buffer, 'en')).toBe(buffer);
  });
});
