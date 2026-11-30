/** O corpo de todas as respostas de erro, montado pelo HttpExceptionFilter. */
export class ApiErrorBody {
  /**
   * Código estável para a app decidir o que fazer. Os específicos estão em
   * `ErrorCode`; sem um, vem o genérico do estado HTTP.
   * @example 'BOOKING_OVERLAP'
   */
  errorCode!: string;

  /** @example 400 */
  statusCode!: number;

  /** Frase para mostrar a quem usa a app. */
  message!: string;

  /** Contexto adicional, quando o erro o traz. */
  details?: unknown;

  /** O caminho pedido. */
  path!: string;

  /** O mesmo identificador do cabeçalho X-Request-Id e dos logs. */
  requestId?: string;

  timestamp!: Date;
}
