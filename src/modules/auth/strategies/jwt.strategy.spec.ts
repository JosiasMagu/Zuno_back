import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';

import { ACCESS_TOKEN_TYPE } from '../access-token';
import { SessionsService } from '../services/sessions.service';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
  const findUsable = jest.fn();
  const rememberLanguage = jest.fn();
  const sessions = {
    findUsable,
    rememberLanguage,
  } as unknown as SessionsService;
  const config = {
    getOrThrow: () => 'test-secret',
  } as unknown as ConfigService;
  const strategy = new JwtStrategy(config, sessions);

  const payload = { typ: ACCESS_TOKEN_TYPE, sid: 's1', sub: 'u1' } as const;
  const requestWith = (language?: string) =>
    ({
      headers: language === undefined ? {} : { 'accept-language': language },
    }) as unknown as Request;

  beforeEach(() => {
    jest.clearAllMocks();
    findUsable.mockResolvedValue({
      id: 's1',
      userId: 'u1',
      user: { id: 'u1', isActive: true, language: 'pt' },
    });
  });

  it('saves the language the app asks for when it changed', async () => {
    const user = await strategy.validate(requestWith('en'), payload);

    expect(rememberLanguage).toHaveBeenCalledWith('u1', 'en');
    expect(user).toMatchObject({ id: 'u1', sessionId: 's1' });
  });

  it('saves nothing when the language is the same or not named', async () => {
    await strategy.validate(requestWith('pt-PT'), payload);
    await strategy.validate(requestWith(), payload);

    expect(rememberLanguage).not.toHaveBeenCalled();
  });

  it('still refuses a closed session', async () => {
    findUsable.mockResolvedValue(null);

    await expect(
      strategy.validate(requestWith('en'), payload),
    ).rejects.toBeInstanceOf(UnauthorizedException);
    expect(rememberLanguage).not.toHaveBeenCalled();
  });
});
