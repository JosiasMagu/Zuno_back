import { PageMeta } from '../../../shared/openapi/page-meta.response';
import { UserRef } from '../../users/responses/user-ref.response';

/** Uma conversa, vista por um dos dois participantes. */
export class ConversationItem {
  id!: string;

  /** Preenchido numa conversa sobre um equipamento. */
  equipmentId!: string | null;

  /** Preenchido numa conversa sobre um serviço. */
  serviceId!: string | null;

  /** O título do anúncio de que se fala, equipamento ou serviço. */
  equipmentTitle!: string | null;

  /** A foto de capa do anúncio de que se fala. */
  equipmentImage!: string | null;

  /** A outra pessoa da conversa. */
  other!: UserRef;

  lastMessage!: string | null;

  lastMessageAt!: Date | null;

  createdAt!: Date;

  /**
   * Mensagens da outra pessoa que quem pergunta ainda não leu. Só vem
   * contado na lista de conversas; fora dela vem 0.
   */
  unreadCount!: number;
}

export class ChatMessage {
  id!: string;

  conversationId!: string;

  senderId!: string;

  senderName!: string;

  senderAvatar!: string | null;

  content!: string;

  isRead!: boolean;

  createdAt!: Date;
}

/** A conversa aberta ou reencontrada, com a mensagem que a acompanhou. */
export class StartedConversation {
  conversation!: ConversationItem;

  message!: ChatMessage;

  /** A conversa foi criada agora. False quando já existia. */
  isNew!: boolean;
}

/** Uma conversa com uma página das suas mensagens. */
export class ConversationThread {
  conversation!: ConversationItem;

  messages!: ChatMessage[];

  meta!: PageMeta;
}

export class UnreadCount {
  unreadCount!: number;
}
