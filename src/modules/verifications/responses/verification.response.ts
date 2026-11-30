import { DocumentType, UserRole, VerificationStatus } from '@prisma/client';

import { ApiEnum } from '../../../shared/openapi/api-enum';

/** Uma foto de documento carregada, por submeter. Vale 24 horas. */
export class UploadedDocument {
  /** O identificador a enviar em POST /users/me/verification. */
  documentId!: string;
}

/** A verificação de identidade como a vê quem a pediu. */
export class VerificationSummary {
  id!: string;

  @ApiEnum(VerificationStatus, 'VerificationStatus')
  status!: VerificationStatus;

  @ApiEnum(DocumentType, 'DocumentType')
  documentType!: DocumentType;

  submittedAt!: Date;

  reviewedAt!: Date | null;

  rejectionReason!: string | null;
}

export class VerificationUser {
  id!: string;

  name!: string;

  @ApiEnum(UserRole, 'UserRole')
  role!: UserRole;
}

/** Uma verificação na fila do admin. Os documentos pedem-se à parte. */
export class VerificationAdminItem {
  id!: string;

  userId!: string;

  @ApiEnum(VerificationStatus, 'VerificationStatus')
  status!: VerificationStatus;

  @ApiEnum(DocumentType, 'DocumentType')
  documentType!: DocumentType;

  hasDocumentBack!: boolean;

  submittedAt!: Date;

  reviewedAt!: Date | null;

  reviewedBy!: string | null;

  rejectionReason!: string | null;

  user?: VerificationUser;
}

/** Endereços temporários dos documentos, para o admin os ver. */
export class VerificationDocuments {
  verificationId!: string;

  documentFront!: string | null;

  documentBack!: string | null;

  selfie!: string | null;

  /** A partir de quando os endereços deixam de abrir. */
  expiresAt!: Date;
}
