import { AccountProfile } from '../../users/responses/user.response';

/** Um par de tokens novo. O refresh token anterior deixa de servir. */
export class AuthTokens {
  /** Frase para mostrar a quem usa a app. */
  message!: string;

  /** JWT de curta duração, para o cabeçalho Authorization. */
  accessToken!: string;

  /** Troca-se em POST /auth/refresh por outro par; depois deixa de servir. */
  refreshToken!: string;
}

/** A sessão aberta no registo ou no login. */
export class AuthSession extends AuthTokens {
  user!: AccountProfile;
}
