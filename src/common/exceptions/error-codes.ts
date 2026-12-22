/**
 * Códigos de erro estáveis da API Zuno.
 *
 * Cada resposta de erro inclui um `errorCode` que o frontend pode usar
 * para tratamento programático (em vez de comparar strings da mensagem,
 * que mudam com a língua e a redacção).
 *
 * Convenções:
 *  - SCREAMING_SNAKE_CASE
 *  - Prefixo do domínio (AUTH_, EQUIPMENT_, BOOKING_, etc.)
 *  - Os códigos genéricos (BAD_REQUEST, NOT_FOUND, ...) são usados como
 *    fallback quando nenhuma `ApiException` específica é lançada.
 *  - Só entra aqui um código que alguma resposta usa. Um código que nunca
 *    sai da API engana quem o lê como parte do contrato.
 */
export enum ErrorCode {
  // Genéricos (mapeados a partir do HTTP status)
  BAD_REQUEST = 'BAD_REQUEST',
  UNAUTHORIZED = 'UNAUTHORIZED',
  FORBIDDEN = 'FORBIDDEN',
  NOT_FOUND = 'NOT_FOUND',
  CONFLICT = 'CONFLICT',
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  TOO_MANY_REQUESTS = 'TOO_MANY_REQUESTS',
  INTERNAL_ERROR = 'INTERNAL_ERROR',
  SERVICE_UNAVAILABLE = 'SERVICE_UNAVAILABLE',

  // Auth
  AUTH_INVALID_CREDENTIALS = 'AUTH_INVALID_CREDENTIALS',
  AUTH_WRONG_CURRENT_PASSWORD = 'AUTH_WRONG_CURRENT_PASSWORD',
  AUTH_RECOVERY_PROOF_REQUIRED = 'AUTH_RECOVERY_PROOF_REQUIRED',
  AUTH_RECOVERY_PROOF_WRONG = 'AUTH_RECOVERY_PROOF_WRONG',

  // Equipment
  EQUIPMENT_NOT_AVAILABLE = 'EQUIPMENT_NOT_AVAILABLE',

  // Booking
  BOOKING_OVERLAP = 'BOOKING_OVERLAP',
  BOOKING_RENTAL_STARTED = 'BOOKING_RENTAL_STARTED',
  BOOKING_TOO_MANY_UNPAID = 'BOOKING_TOO_MANY_UNPAID',

  // Payment / Escrow
  PAYMENT_AMOUNT_MISMATCH = 'PAYMENT_AMOUNT_MISMATCH',
  PAYMENT_REFERENCE_ALREADY_USED = 'PAYMENT_REFERENCE_ALREADY_USED',
  PAYOUT_REFERENCE_ALREADY_USED = 'PAYOUT_REFERENCE_ALREADY_USED',
  PAYMENT_COLLECTION_UNAVAILABLE = 'PAYMENT_COLLECTION_UNAVAILABLE',
  PAYMENT_COLLECTION_IN_PROGRESS = 'PAYMENT_COLLECTION_IN_PROGRESS',
  PAYOUT_TRANSFER_UNAVAILABLE = 'PAYOUT_TRANSFER_UNAVAILABLE',
  MONEY_CONTROL_VIOLATION = 'MONEY_CONTROL_VIOLATION',
  PAYOUTS_ON_HOLD = 'PAYOUTS_ON_HOLD',

  // Dispute
  DISPUTE_LIMIT_REACHED = 'DISPUTE_LIMIT_REACHED',

  // Service / ServiceBooking
  SERVICE_BOOKING_IN_PROGRESS = 'SERVICE_BOOKING_IN_PROGRESS',

  // Property / Stay
  PROPERTY_NOT_AVAILABLE = 'PROPERTY_NOT_AVAILABLE',
  STAY_NIGHTS_UNAVAILABLE = 'STAY_NIGHTS_UNAVAILABLE',
  STAY_TOO_MANY_OPEN = 'STAY_TOO_MANY_OPEN',
  STAY_CHECK_IN_PASSED = 'STAY_CHECK_IN_PASSED',
  VISIT_TIME_INVALID = 'VISIT_TIME_INVALID',
  VISIT_ALREADY_OPEN = 'VISIT_ALREADY_OPEN',
  VISIT_NOT_OFFERED = 'VISIT_NOT_OFFERED',

  // Eliminar a conta
  ACCOUNT_DELETION_BLOCKED = 'ACCOUNT_DELETION_BLOCKED',
  ACCOUNT_DELETION_NOT_ALLOWED = 'ACCOUNT_DELETION_NOT_ALLOWED',

  // Idempotency
  IDEMPOTENCY_KEY_REUSED = 'IDEMPOTENCY_KEY_REUSED',
  IDEMPOTENCY_KEY_MISMATCH = 'IDEMPOTENCY_KEY_MISMATCH',
}

/**
 * Mapeia um HTTP status para um `ErrorCode` genérico, usado como fallback
 * quando o exception não traz código próprio.
 */
export function inferErrorCode(status: number): ErrorCode {
  switch (status) {
    case 400:
      return ErrorCode.BAD_REQUEST;
    case 401:
      return ErrorCode.UNAUTHORIZED;
    case 403:
      return ErrorCode.FORBIDDEN;
    case 404:
      return ErrorCode.NOT_FOUND;
    case 409:
      return ErrorCode.CONFLICT;
    case 422:
      return ErrorCode.VALIDATION_ERROR;
    case 429:
      return ErrorCode.TOO_MANY_REQUESTS;
    case 503:
      return ErrorCode.SERVICE_UNAVAILABLE;
    default:
      return ErrorCode.INTERNAL_ERROR;
  }
}
