import { PrismaService } from '../db/prisma.service';
import { PushService } from './push.service';

describe('PushService', () => {
  const findFirst = jest.fn();
  const prisma = { user: { findFirst } } as unknown as PrismaService;
  const fetchMock = jest.fn();
  const originalFetch = global.fetch;
  let push: PushService;

  beforeEach(() => {
    jest.clearAllMocks();
    fetchMock.mockResolvedValue({ json: () => Promise.resolve({ data: {} }) });
    global.fetch = fetchMock;
    push = new PushService(prisma);
  });

  afterAll(() => {
    global.fetch = originalFetch;
  });

  const sent = () =>
    JSON.parse((fetchMock.mock.calls[0][1] as { body: string }).body) as {
      to: string;
      title: string;
      body: string;
      data: unknown;
    };

  const payload = {
    to: 'ExponentPushToken[abc]',
    title: '💰 Pagamento por confirmar',
    body: 'Sessão iniciada.',
    data: { type: 'payment-declared' },
  };

  it('writes the notification in the language of the account behind the device', async () => {
    findFirst.mockResolvedValue({ language: 'en' });

    await push.send(payload);

    expect(findFirst).toHaveBeenCalledWith({
      where: { pushToken: 'ExponentPushToken[abc]' },
      select: { language: true },
    });
    expect(sent()).toMatchObject({
      to: 'ExponentPushToken[abc]',
      title: '💰 Payment to confirm',
      body: 'Signed in.',
      data: { type: 'payment-declared' },
    });
  });

  it('keeps Portuguese for a Portuguese account or a device nobody owns', async () => {
    for (const user of [{ language: 'pt' }, null, { language: 'xx' }]) {
      fetchMock.mockClear();
      findFirst.mockResolvedValue(user);

      await push.send(payload);

      expect(sent()).toMatchObject({
        title: '💰 Pagamento por confirmar',
        body: 'Sessão iniciada.',
      });
    }
  });

  it('does not look anything up for a token Expo would refuse', async () => {
    await push.send({ ...payload, to: 'not-a-token' });

    expect(findFirst).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('still sends, in Portuguese, when the lookup fails', async () => {
    findFirst.mockRejectedValue(new Error('db down'));

    await push.send(payload);

    expect(sent()).toMatchObject({ title: '💰 Pagamento por confirmar' });
  });
});
