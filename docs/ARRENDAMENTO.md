# Arrendamento de casas — desenho

> **Estado:** PROPOSTA. Nada disto está implementado; é para rever antes de começar.
> **Data:** 2026-11-29
> **Fonte:** documento de produto «A ideia é desenvolver um aplicativo completo»
> (secções *Arrendamento de casas*, *Agendamento de visitas*, *Controle e
> penalização de usuários* e *Funcionalidades gerais*).
> **Revisão pedida a:** Josias (chat, avaliações) e Daniel / @luzartecompany-stack
> (pagamentos: a secção 6 mexe no `Payment`).

## 0. Resumo

- O arrendamento é um **classificado com visitas pagas**, não um aluguer com
  escrow. A renda e a caução combinam-se e pagam-se fora da app, como pede o
  documento de produto.
- A plataforma cobra três taxas: **100 MZN** por imóvel publicado (uma vez),
  **50 MZN** por visita e o **destaque** pago.
- As taxas passam pelo mesmo `Payment` do escrow. A cobrança M-Pesa, a
  confirmação do admin, o comprovativo, a reconciliação e o reembolso já
  existem e não se duplicam. A taxa fica retida até a visita (ou a revisão do
  anúncio) ter desfecho; só aí fica para a plataforma ou volta a quem pagou.
- A presença numa visita prova-se com um **código** que o cliente mostra e o
  proprietário introduz.
- As faltas do cliente contam numa janela de 90 dias: aviso, depois visita a
  preço dobrado, depois bloqueio de 30 dias. A falta do proprietário dá
  reembolso ao cliente e um strike ao proprietário.
- Entrega em cinco fatias (secção 11). Só a primeira, preparar o `Payment` para
  taxas, toca no dinheiro que já existe.

## 1. O que o documento de produto pede

| # | Requisito | Onde fica |
|---|---|---|
| R1 | O proprietário paga 100 MZN, uma vez, por imóvel publicado | §3.1, §6 |
| R2 | Anúncio com fotos reais, localização, preço, descrição e contactos | §3.1, §5 |
| R3 | O cliente pesquisa, vê o detalhe e fala com o proprietário pelo chat | §7, §9 |
| R4 | A renda paga-se directamente entre as partes; a app não a gere | §2 |
| R5 | A visita custa 50 MZN; paga, dá acesso ao agendamento (dia e hora), a notas sobre a visita e ao chat; o valor fica para a plataforma | §3.2 |
| R6 | A falta do cliente fica registada e é penalizada | §3.3 |
| R7 | Faltas repetidas, em visitas ou serviços: aviso; na reincidência, visita mais cara, limitações ou bloqueio temporário | §3.3 |
| R8 | Filtros por localização, preço e tipo de casa | §7 |
| R9 | Mapa integrado | §7 |
| R10 | Agendamento só depois de paga a taxa | §3.2 |
| R11 | Avaliação dos proprietários e verificação dos anúncios contra fraude | §3.4 |
| R12 | Destaque pago para aparecer primeiro | §3.5 |
| R13 | Pagamento seguro, política de reembolso clara, histórico e comprovativos, notificações, chat completo depois da taxa de visita, app leve | §3.2, §6, §9 |

## 2. O que fica de fora

- **A renda e a caução.** Não passam pela app (R4). O anúncio mostra a renda
  pedida, os meses adiantados e a caução, só como informação.
- **Estadias curtas, por noite.** Não estão no documento de produto. A secção 12
  diz como caberiam no escrow actual, se o dono do produto as quiser (H10).
- **Contrato de arrendamento.** Nem modelo de contrato nem assinatura na v1.
- **Faltas em serviços.** O R7 fala também de serviços. O registo de faltas
  (§5) já serve para eles, mas marcar um cliente ausente numa reserva de
  serviço é uma fatia própria dos serviços.

## 3. Regras de negócio

Os valores com * são propostas e ficam em `src/shared/constants/policy.ts`
(§10). As decisões que o documento de produto deixa em aberto estão na §13
(H1 a H10).

### 3.1 Publicar um imóvel

```
criar → AWAITING_LISTING_FEE ─(taxa confirmada)→ PENDING_REVIEW ─(admin aprova)→ ACTIVE ⇄ PAUSED
                                                   │        ↑                        │
                                           (admin rejeita) (dono corrige)     (dono marca)
                                                   ↓        │                        ↓
                                                  REJECTED ─┘                      RENTED ─(dono reactiva)→ ACTIVE

qualquer estado ─(admin, fraude)→ REMOVED       qualquer estado ─(dono)→ DELETED (soft delete)
```

- Publica quem é PROVIDER **com KYC aprovado**, e todos os anúncios passam
  pela revisão de um admin (H1). Nos equipamentos o KYC dispensa a revisão;
  aqui não, porque um anúncio falso de casa é a forma mais simples de cobrar
  visitas a quem procura casa.
- A taxa de 100 MZN é **por imóvel e paga-se uma vez** (H2). Rejeitar e voltar
  a submeter, pausar, marcar como arrendado e reactivar não voltam a cobrar.
- A taxa fica retida enquanto o anúncio espera revisão:

  | Desfecho | Taxa de anúncio |
  |---|---|
  | Admin aprova | Fica para a plataforma |
  | Admin rejeita | Continua retida; o dono corrige e volta a submeter |
  | Dono desiste antes de ser aprovado | Reembolso total |
  | Admin remove por fraude | Fica para a plataforma |

- Editar um anúncio `ACTIVE` segue a regra dos equipamentos
  (CONTRATO-ESCROW-V2 §11), com duas diferenças: aqui a **localização** também
  devolve o anúncio à revisão, porque é a parte que um burlão muda; e o KYC
  aprovado não dispensa a revisão, porque é obrigatório para todos (H1). Título,
  descrição, tipo, localização e fotos novas voltam à revisão; renda, caução,
  meses adiantados e horários de visita não. Nunca há taxa nova.
- **A morada exacta e o telefone do proprietário não são públicos** (H5). O
  catálogo e o mapa mostram a zona, com as coordenadas arredondadas a duas
  casas como nos equipamentos (`src/shared/geo/approximate-location.ts`).
  Morada e telefone abrem-se ao cliente quando a visita fica marcada.
- **Selo «Imóvel verificado»**, opcional: o dono envia um documento que prove
  que pode arrendar o imóvel (H6). Fica no armazenamento privado, como os
  documentos de KYC (`CloudinaryService.uploadPrivateImage`), e o admin vê-o
  por um endereço que expira. Conferido, o anúncio ganha `verifiedAt`.

### 3.2 Visitas

```
pedir visita → AWAITING_FEE ─(taxa confirmada)→ AWAITING_SCHEDULE ─(cliente escolhe a hora)→ SCHEDULED
                    │                                  │                                          │
             (24h sem pagar)                (14 dias sem marcar)                                    │
                    ↓                                  ↓                                          │
                 EXPIRED                            EXPIRED                                       │
                                                                                                    │
SCHEDULED ─(proprietário introduz o código do cliente)→ COMPLETED
          ─(um lado regista a falta do outro)→ NO_SHOW_REPORTED ─(24h sem contestação)→ CLIENT_NO_SHOW | OWNER_NO_SHOW
                                                                ─(contestada)→ CONTESTED ─(admin decide)→ COMPLETED | CLIENT_NO_SHOW | OWNER_NO_SHOW
          ─(24h depois da hora, sem código nem registo)→ UNCONFIRMED
          ─(cliente ou proprietário cancela)→ CANCELLED
```

- **Paga-se primeiro, marca-se depois**, como diz o documento de produto. Há
  também uma razão prática: enquanto a confirmação M-Pesa for manual (até
  48 h, `PAYMENT_CONFIRMATION_WINDOW_HOURS`), um horário guardado antes do
  pagamento ficava preso por visitas que nunca se pagam, o mesmo problema que
  a D5 resolveu nas reservas.
- **Horários.** O proprietário define janelas semanais (por exemplo, sábado das
  09:00 às 12:00) e a duração de uma visita (30 min*). Os horários livres são
  as janelas partidas pela duração, de agora + 12 h* até 14 dias*, menos os já
  ocupados. Um horário, uma visita: índice único parcial. As horas são de
  Moçambique (`BUSINESS_UTC_OFFSET_HOURS`).
- Pedir visita a um imóvel sem horários livres nos próximos 14 dias responde
  409. Uma visita por cliente e por imóvel em aberto de cada vez.
- A taxa cobre **uma visita**, com **uma remarcação grátis*** pelo cliente até
  2 h* antes. As remarcações do proprietário não contam.
- **Código de presença.** Ao marcar gera-se um código de 6 dígitos; só o hash
  fica na base, como em `VerificationCode`. O cliente vê-o na app a partir de
  1 h* antes. O proprietário introdu-lo na visita e esta fica `COMPLETED`.
  Cinco tentativas erradas bloqueiam o código.
- **Faltas.** De 30 min* depois da hora até 24 h* depois, cada lado pode
  registar a falta do outro. O outro lado tem 24 h* para contestar; contestada,
  decide um admin com o histórico do chat e as tentativas de código. Sem
  contestação, a falta fica.
- O proprietário não ganha nada em registar uma falta falsa: a taxa vai para a
  plataforma de qualquer maneira. O cliente ganha os 50 MZN se registar uma
  falta falsa do proprietário; por isso o proprietário deve introduzir sempre
  o código, e a app deve dizê-lo.
- **O que acontece à taxa de visita:**

  | Desfecho | Taxa | Conta como |
  |---|---|---|
  | `COMPLETED` | Fica para a plataforma | — |
  | `CLIENT_NO_SHOW` | Fica para a plataforma | Falta do cliente (§3.3) |
  | Cliente cancela até 2 h antes | Fica para a plataforma (H3) | — |
  | Cliente cancela a menos de 2 h | Fica para a plataforma | Falta do cliente |
  | Proprietário cancela; ou o imóvel é pausado, arrendado, removido ou suspenso com a visita em aberto; ou o proprietário apaga os horários com visitas por marcar | Reembolso total (H8) | Strike ao proprietário, se a visita já estava marcada |
  | `OWNER_NO_SHOW` | Reembolso total (H8) | Strike ao proprietário |
  | `UNCONFIRMED` | Fica para a plataforma | — |
  | `EXPIRED` por falta de pagamento | Não entrou dinheiro | — |
  | `EXPIRED` por 14 dias sem marcar | Fica para a plataforma | — |

- **Chat e contactos.** O chat com o proprietário abre quando a taxa é
  confirmada (R5) e continua depois da visita, para combinarem o arrendamento.
  A morada e o telefone abrem-se quando a visita fica marcada (H5).

### 3.3 Faltas e penalizações (R6, R7)

Cada falta final do cliente cria um registo `NoShow`. Contam as faltas dos
últimos 90 dias*:

| Faltas em 90 dias | Consequência |
|---|---|
| 1 | Aviso (push e no perfil privado) |
| 2 | Taxa de visita a dobrar* (100 MZN) nas visitas que pedir |
| 3 ou mais | Não pode pedir visitas durante 30 dias* (`User.visitsBlockedUntil`) |

- O preço calcula-se quando a visita é pedida e fica gravado nela. Uma falta
  nova não muda o preço de uma visita já paga.
- Uma contestação aceite anula a falta (`voidedAt`) e a contagem refaz-se.
- As «limitações na conta» do R7 ficam, na v1, no agendamento de visitas.
  Alargam-se aos serviços quando estes registarem faltas (§2).
- Do lado do proprietário usa-se o `ProviderStrike` que já existe: 3 strikes
  em 90 dias suspendem os anúncios durante 30 dias
  (`User.listingsSuspendedUntil`). A suspensão pausa também os imóveis, e as
  visitas em aberto são canceladas com reembolso.

### 3.4 Confiança (R11)

- Todos os anúncios passam por revisão (§3.1), e há o selo de imóvel
  verificado.
- **Avaliações.** Depois de uma visita `COMPLETED`, o cliente avalia o
  proprietário e o imóvel (1 a 5, comentário e «o imóvel corresponde ao
  anúncio?»). O proprietário pode avaliar o cliente. As regras são as de hoje:
  uma avaliação por autor e por visita, e as notas recalculam-se na mesma
  transacção. A nota do proprietário vai para `User.providerRating`.
- **Denúncias.** Um «não corresponde ao anúncio» numa avaliação, ou uma
  denúncia feita no anúncio, entra numa fila do admin (`PropertyReport`), que
  pode remover o anúncio por fraude.
- As fotos seguem as regras dos outros anúncios: só imagens carregadas para o
  armazenamento do projecto.

### 3.5 Destaque (R12)

- Só para anúncios `ACTIVE`. Pacotes de dias e preço em `policy.ts`; os
  preços não estão no documento de produto (H4).
- A taxa fica para a plataforma quando é confirmada, porque o destaque começa
  logo: `featuredUntil = max(agora, featuredUntil) + dias`.
- O catálogo mostra primeiro os anúncios em destaque (`featuredUntil > now()`)
  e depois aplica a ordenação escolhida. No mapa, o destaque vem no pino.
- Se o anúncio for pausado, arrendado ou removido durante o destaque, o prazo
  continua a correr e não há reembolso.

## 4. Quem faz o quê

| Acção | Quem |
|---|---|
| Publicar, editar, pausar, marcar arrendado, definir horários, comprar destaque | Proprietário (PROVIDER com KYC aprovado) |
| Pedir visita, pagar, marcar, remarcar, cancelar, mostrar código | Cliente (qualquer conta que não seja o proprietário do imóvel) |
| Introduzir o código, cancelar, registar falta do cliente | Proprietário |
| Registar falta do proprietário, contestar | O lado contrário |
| Aprovar, rejeitar, remover por fraude, conferir o documento, decidir contestações, tratar denúncias | ADMIN |

A regra «qualquer conta que não seja o proprietário» segue a proposta D4
(DECISOES-FASE-0): o papel decide-se pela posição na visita, não pelo
`User.role`.

## 5. Modelo de dados

Esboço em Prisma; os nomes acertam-se na implementação.

```prisma
model Property {
  id                   String         @id @default(uuid())
  ownerId              String
  title                String
  description          String
  type                 PropertyType
  bedrooms             Int            // 0 = T0 / estúdio
  bathrooms            Int
  areaM2               Int?
  furnished            Boolean        @default(false)
  amenities            String[]       // água canalizada, energia, garagem, segurança…
  /// Só informação: a app não cobra a renda (R4).
  monthlyRent          Decimal        @db.Decimal(12, 2)
  rentMonthsUpfront    Int?
  depositMonths        Int?
  availableFrom        DateTime?
  province             String
  city                 String
  neighbourhood        String
  /// Morada exacta: só para o dono e para quem tem visita marcada.
  address              String
  latitude             Decimal        @db.Decimal(10, 7)
  longitude            Decimal        @db.Decimal(10, 7)
  /// Telefone de contacto do anúncio; por omissão o da conta.
  contactPhone         String?
  visitDurationMinutes Int            @default(30)
  status               PropertyStatus @default(AWAITING_LISTING_FEE)
  ownershipDocumentId  String?        // armazenamento privado
  verifiedAt           DateTime?
  featuredUntil        DateTime?
  rejectionReason      String?
  rejectedAt           DateTime?
  totalRating          Decimal?       @db.Decimal(3, 2)
  totalReviews         Int            @default(0)
  createdAt            DateTime       @default(now())
  updatedAt            DateTime       @updatedAt

  owner         User                  @relation(fields: [ownerId], references: [id])
  photos        PropertyPhoto[]
  visitWindows  PropertyVisitWindow[]
  visits        PropertyVisit[]
  fees          PropertyFee[]
  reports       PropertyReport[]
  conversations Conversation[]

  @@index([ownerId])
  @@index([status, featuredUntil])
  @@index([status, monthlyRent])
  @@index([status, type, bedrooms])
  @@index([city, neighbourhood])
  @@index([latitude, longitude])
}

model PropertyPhoto {            // igual a EquipmentPhoto
  id         String   @id @default(uuid())
  propertyId String
  url        String
  publicId   String?
  isPrimary  Boolean  @default(false)
  order      Int
  createdAt  DateTime @default(now())

  property Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@index([propertyId])
}

/// Janela semanal em que o proprietário recebe visitas, em hora de Moçambique.
model PropertyVisitWindow {
  id          String @id @default(uuid())
  propertyId  String
  weekday     Int    // 0 = domingo
  startMinute Int    // minutos desde as 00:00
  endMinute   Int

  property Property @relation(fields: [propertyId], references: [id], onDelete: Cascade)

  @@index([propertyId])
}

/// Uma taxa cobrada pela plataforma. O dinheiro está no Payment ligado.
model PropertyFee {
  id           String          @id @default(uuid())
  kind         PropertyFeeKind
  payerId      String
  propertyId   String
  amount       Decimal         @db.Decimal(12, 2)
  featuredDays Int?            // só em FEATURED
  createdAt    DateTime        @default(now())

  property Property       @relation(fields: [propertyId], references: [id])
  payment  Payment?
  visit    PropertyVisit?

  @@index([propertyId, kind])
  @@index([payerId])
}

model PropertyVisit {
  id                String              @id @default(uuid())
  propertyId        String
  clientId          String
  ownerId           String
  feeId             String              @unique
  /// Preço desta visita, já com a penalização que havia quando foi pedida.
  feeAmount         Decimal             @db.Decimal(12, 2)
  scheduledAt       DateTime?
  durationMinutes   Int
  clientNote        String?
  status            PropertyVisitStatus @default(AWAITING_FEE)
  expiresAt         DateTime?           // prazo do estado actual (pagar ou marcar)
  reschedules       Int                 @default(0)
  checkInCodeHash   String?
  checkInAttempts   Int                 @default(0)
  checkedInAt       DateTime?
  noShowParty       VisitParty?         // de quem é a falta registada
  noShowReportedAt  DateTime?
  contestedAt       DateTime?
  contestReason     String?
  resolvedById      String?
  resolvedAt        DateTime?
  cancelledBy       VisitParty?
  cancelledAt       DateTime?
  cancellationReason String?
  closedAt          DateTime?
  createdAt         DateTime            @default(now())
  updatedAt         DateTime            @updatedAt

  property Property    @relation(fields: [propertyId], references: [id])
  fee      PropertyFee @relation(fields: [feeId], references: [id])
  reviews  Review[]

  @@index([clientId])
  @@index([ownerId])
  @@index([status, scheduledAt])
  @@index([status, expiresAt])
  // Na migração, em SQL: um horário só pode ter uma visita marcada, e um
  // cliente só pode ter uma visita em aberto por imóvel.
}

/// Falta final de um cliente. Serve visitas agora e serviços depois.
model NoShow {
  id               String    @id @default(uuid())
  userId           String
  propertyVisitId  String?   @unique
  serviceBookingId String?   @unique
  createdAt        DateTime  @default(now())
  voidedAt         DateTime?
  voidedById       String?

  @@index([userId, createdAt])
}

model PropertyReport {
  id          String               @id @default(uuid())
  propertyId  String
  reporterId  String
  reason      PropertyReportReason
  description String?
  status      PropertyReportStatus @default(OPEN)
  handledById String?
  handledAt   DateTime?
  createdAt   DateTime             @default(now())

  property Property @relation(fields: [propertyId], references: [id])

  @@index([status])
  @@index([propertyId])
}

enum PropertyType {
  HOUSE      // casa
  APARTMENT  // apartamento / flat
  ROOM       // quarto
  ANNEX      // dependência
  OTHER
}

enum PropertyStatus {
  AWAITING_LISTING_FEE
  PENDING_REVIEW
  ACTIVE
  PAUSED
  RENTED
  REJECTED
  REMOVED
  DELETED
}

enum PropertyFeeKind {
  LISTING
  VISIT
  FEATURED
}

enum PropertyVisitStatus {
  AWAITING_FEE
  AWAITING_SCHEDULE
  SCHEDULED
  NO_SHOW_REPORTED
  CONTESTED
  COMPLETED
  CLIENT_NO_SHOW
  OWNER_NO_SHOW
  UNCONFIRMED
  CANCELLED
  EXPIRED
}

enum VisitParty {
  CLIENT
  OWNER
}

enum PropertyReportReason {
  NOT_AS_ADVERTISED
  ALREADY_RENTED
  SUSPECTED_FRAUD
  OTHER
}

enum PropertyReportStatus {
  OPEN
  DISMISSED
  ACTIONED
}
```

Mudanças em modelos existentes:

| Modelo | Mudança |
|---|---|
| `Payment` | `propertyFeeId String? @unique`; `ownerId` passa a opcional (§6) |
| `Conversation` | `propertyId String?`; o CHECK passa a «exactamente um de equipmentId, serviceId, propertyId»; índice único parcial `(clientId, ownerId, propertyId)` |
| `Review` | `propertyVisitId String?`; CHECK de três; índice único parcial `(propertyVisitId, authorId)` |
| `ProviderStrike` | `propertyVisitId String?` |
| `User` | `visitsBlockedUntil DateTime?` |
| `AuditAction` | Valores novos (§9) |

O nome do modelo é `PropertyFee` e não `PlatformFee` porque o `Payment` já
tem uma coluna `platformFee`, e uma relação com o mesmo nome colidia.

## 6. Dinheiro: as taxas no mesmo `Payment`

Esta é a decisão técnica que mais pesa e a que precisa da revisão do Daniel.

**Opção A, recomendada: a taxa é mais um alvo do `Payment`.** Tudo o que o
dinheiro precisa já trabalha por `paymentId`: `POST /payments/:id/collect`
(M-Pesa), `PATCH /payments/:id/declare`, `PATCH /payments/:id/mark-held`
(referência M-Pesa única), `PATCH /payments/:id/void-hold` (quatro olhos), o
comprovativo (`receiptNumber`), a reconciliação, o dinheiro por atribuir e os
reembolsos pela fila de payouts.

**Opção B: uma tabela de cobranças à parte.** Obriga a duplicar ou
generalizar tudo isso para uma segunda tabela. Pior: a unicidade da referência
M-Pesa é por tabela, e a mesma transferência podia fechar um pagamento e uma
cobrança.

O que a opção A muda:

1. **Alvo.** `Payment.propertyFeeId` com `@unique`. O CHECK da migração
   `add_services_module` passa a «exactamente um de `bookingId`,
   `serviceBookingId`, `propertyFeeId`».
2. **`ownerId` opcional.** Uma taxa não tem provider a receber. Pôr lá o
   proprietário fazia-a aparecer na lista de pagamentos dele como se fosse
   dele.
3. **Valores.** `rentalAmount = 0`, `depositAmount = 0`,
   `platformFee = totalCharged = valor da taxa`, `depositStatus = NONE`.
   `clientId` é quem paga, o que na taxa de anúncio é o proprietário. A
   invariante D2 mantém-se: taxa ficada = 0 + 0 + taxa; reembolsada = taxa + 0 + 0.
4. **Ledger.** Na entrada, `INFLOW CLIENT`, como hoje. Ficar para a plataforma
   é `OUTFLOW PLATFORM` com o pagamento `RELEASED` e sem payout. Reembolsar é
   `OUTFLOW CLIENT` com um `Payout CLIENT_REFUND` e o pagamento `REFUNDED`.
5. **Barreira.** `PATCH /payments/:id/release`, `PATCH /payments/:id/refund`,
   a abertura de disputas e a reclamação de depósito recusam pagamentos de
   taxa com 400 (`errorCode: PAYMENT_NOT_ESCROW`). O destino de uma taxa só o
   decide o módulo de imóveis. Sem esta barreira, um cliente que chamasse
   `release` sobre a taxa de visita entrava num caminho que espera um provider
   a receber. Leva testes próprios.
6. **Auto-release.** A query de `autoReleaseDue` já exige `booking` ou
   `serviceBooking`, e `owner: { isActive: true }`, por isso ignora as taxas.
   Fica um teste a prová-lo.
7. **Aviso de entrada.** Hoje `applyConfirmedMoney` destrava a reserva quando
   o dinheiro entra. Para as taxas tem de avisar o módulo de imóveis na mesma
   transacção (a visita passa a `AWAITING_SCHEDULE`, o anúncio a
   `PENDING_REVIEW`, o destaque começa). Proposta: uma interface pequena,
   `PaymentTargetHandler` (`onHeld`, `onExpired`), que o módulo de imóveis
   regista no de pagamentos. Assim pagamentos não importa imóveis e não há
   dependência circular. Mais tarde, equipamentos e serviços podem passar para
   a mesma interface e tirar parte das ~80 referências a `serviceBookingId`
   espalhadas pelo código, mas isso não faz parte deste trabalho.
8. **Atrasos.** Uma confirmação que chega depois de a visita expirar segue o
   caminho actual do dinheiro por atribuir (`UnallocatedFunds`, `LATE`) e é
   devolvida.
9. **Histórico.** Os pagamentos de taxa aparecem em `GET /payments/me` a quem
   pagou, com comprovativo (R13). O `PaymentPresenter` ganha
   `propertyFee: { kind, propertyId, visitId }`.

## 7. Endpoints

Todas as listas usam `PaginationQueryDto`, e as respostas seguem
`{ message, data, meta? }` com presenters.

**Catálogo (público)**

| Método e rota | O que faz |
|---|---|
| `GET /properties` | Anúncios `ACTIVE`. Filtros: `province`, `city`, `neighbourhood`, `type`, `minRent`, `maxRent`, `minBedrooms`, `furnished`, `verifiedOnly`. Ordem: destaque primeiro, depois `NEWEST`, `RENT_ASC` ou `RENT_DESC` |
| `GET /properties/map` | Pinos dentro de `minLat`, `maxLat`, `minLng`, `maxLng`, com os mesmos filtros: `{ id, lat, lng, monthlyRent, type, bedrooms, featured }`, coordenadas aproximadas, até 200 por pedido. Leve, para redes fracas |
| `GET /properties/:id` | Detalhe público, sem morada nem telefone |
| `GET /properties/:id/visit-slots?from&to` | Horários livres |

**Proprietário**

| Método e rota | O que faz |
|---|---|
| `POST /properties` | Cria em `AWAITING_LISTING_FEE` e devolve o pagamento da taxa de anúncio |
| `PATCH /properties/:id` | Edita (regras da §3.1) |
| `POST /property-photos/upload`, `POST /property-photos/upload-multiple` (com `propertyId` no corpo); `PATCH /property-photos/:photoId/set-primary`; `DELETE /property-photos/:photoId` | Fotos, iguais a `service-photos` |
| `POST /properties/:id/ownership-document` | Documento para o selo (privado) |
| `PUT /properties/:id/visit-windows` | Substitui as janelas de visita |
| `PATCH /properties/:id/status` | `{ status: ACTIVE \| PAUSED \| RENTED }` |
| `POST /properties/:id/featured` | `{ days }`: cria a taxa de destaque |
| `POST /properties/:id/withdraw` | Desiste antes da aprovação (reembolsa a taxa de anúncio) |
| `DELETE /properties/:id` | Soft delete; 400 com visitas marcadas |
| `GET /properties/me/listings`, `GET /properties/me/listings/:id` | Os anúncios do dono, com morada e `rejectionReason` |

**Visitas**

| Método e rota | Quem | O que faz |
|---|---|---|
| `POST /properties/:id/visits` | Cliente | Cria a visita `AWAITING_FEE`, a taxa e o pagamento. 403 se bloqueado; 409 se já tem uma visita em aberto ou não há horários |
| `PATCH /property-visits/:id/schedule` | Cliente | `{ scheduledAt, note? }`; também serve para remarcar |
| `PATCH /property-visits/:id/cancel` | Cliente ou proprietário | `{ reason }` |
| `GET /property-visits/:id/check-in-code` | Cliente | A partir de 1 h antes |
| `PATCH /property-visits/:id/check-in` | Proprietário | `{ code }` → `COMPLETED` |
| `PATCH /property-visits/:id/no-show` | Cliente ou proprietário | Regista a falta do outro lado |
| `PATCH /property-visits/:id/contest` | O lado acusado | `{ reason }` |
| `GET /property-visits/me?as=client\|owner` | Ambos | As visitas do utilizador |
| `GET /property-visits/:id` | As partes e o admin | Detalhe; morada e telefone só se a visita estiver marcada |

**Admin**

| Método e rota | O que faz |
|---|---|
| `GET /properties/admin/pending` | Fila de revisão |
| `PATCH /properties/:id/approve`, `/reject`, `/remove` | `reject` e `remove` levam `{ reason }`; `remove` é o caminho de fraude |
| `GET /properties/:id/ownership-document` | Endereço que expira, com auditoria, como nos documentos de KYC |
| `PATCH /properties/:id/verify` | Põe o selo |
| `GET /property-visits/admin/contested`; `PATCH /property-visits/:id/resolve` | Contestações; `{ outcome: COMPLETED \| CLIENT_NO_SHOW \| OWNER_NO_SHOW }` |
| `GET /property-reports`; `PATCH /property-reports/:id` | Denúncias |

**Taxas.** Pagam-se pelas rotas que já existem (`collect`, `declare`, e
`mark-held` para o admin), com o `paymentId` que vem na resposta de quem cria
a taxa.

## 8. Jobs agendados

Um `PropertiesScheduler` com o decorador `@Job` e o `processDue` que os outros
schedulers já usam. Idempotente: as queries filtram pelo estado.

| Job | Frequência | O que faz |
|---|---|---|
| `property-visits-expire` | 10 min | `AWAITING_FEE` passado o prazo → `EXPIRED`, pagamento `FAILED`. `AWAITING_SCHEDULE` com 14 dias → `EXPIRED`, taxa para a plataforma |
| `property-visits-close` | 1 h | `SCHEDULED` 24 h depois da hora sem código nem registo → `UNCONFIRMED`. `NO_SHOW_REPORTED` sem contestação em 24 h → falta final, com o registo `NoShow` ou o strike, e o destino da taxa |
| `property-visits-reminders` | 1 h | Avisos 24 h e 2 h antes, às duas partes |
| `property-featured-ending` | 1 h | Aviso ao dono 24 h antes do fim do destaque |

## 9. Impacto noutros módulos

- **chat:** conversa por imóvel. Só o cliente a começa, e só com uma visita a
  partir de `AWAITING_SCHEDULE`; sem ela, 403 (`errorCode:
  CHAT_REQUIRES_VISIT_FEE`).
- **reviews:** alvo novo, `propertyVisitId`, e a nota do imóvel.
- **payments:** §6.
- **strikes:** `src/shared/strikes/provider-strikes.ts` passa a aceitar
  visitas.
- **disputes:** não se usa nas visitas. Uma visita de 50 MZN não justifica
  prazos de resposta nem depósitos; a contestação é um campo da visita e o
  admin decide-a numa fila própria.
- **auditoria:** `PROPERTY_CREATED`, `PROPERTY_SENT_TO_REVIEW`,
  `PROPERTY_APPROVED`, `PROPERTY_REJECTED`, `PROPERTY_REMOVED`,
  `PROPERTY_VERIFIED`, `PROPERTY_OWNERSHIP_DOCUMENT_VIEWED`,
  `PROPERTY_FEATURED`, `PROPERTY_VISIT_REQUESTED`, `PROPERTY_VISIT_SCHEDULED`,
  `PROPERTY_VISIT_CANCELLED`, `PROPERTY_VISIT_COMPLETED`,
  `PROPERTY_VISIT_NO_SHOW_REPORTED`, `PROPERTY_VISIT_CONTESTED`,
  `PROPERTY_VISIT_RESOLVED`, `USER_VISITS_BLOCKED`, `PLATFORM_FEE_KEPT`,
  `PLATFORM_FEE_REFUNDED`.
- **push** (`data.type`): `property_fee_confirmed`, `property_approved`,
  `property_rejected`, `property_visit_scheduled`, `property_visit_reminder`,
  `property_visit_cancelled`, `property_visit_no_show`,
  `property_visit_resolved`, `visits_blocked`, `property_featured_ending`.

## 10. Constantes novas em `policy.ts`

```ts
/** Taxa única para publicar um imóvel (R1). */
export const PROPERTY_LISTING_FEE = 100;
/** Taxa de uma visita (R5). */
export const PROPERTY_VISIT_FEE = 50;
/** Multiplicador da taxa de visita para quem tem faltas a mais (R7). */
export const VISIT_FEE_SURCHARGE_MULTIPLIER = 2;
/** Janela em que as faltas contam, em dias. */
export const VISIT_NO_SHOW_WINDOW_DAYS = 90;
/** Faltas a partir das quais a visita fica mais cara. */
export const VISIT_NO_SHOWS_FOR_SURCHARGE = 2;
/** Faltas a partir das quais não se pode pedir visitas. */
export const VISIT_NO_SHOWS_FOR_BLOCK = 3;
/** Dias do bloqueio. */
export const VISIT_BLOCK_DAYS = 30;
/** Horas para pagar a taxa de visita. */
export const VISIT_PAYMENT_WINDOW_HOURS = 24;
/** Dias para marcar a visita depois de paga, e alcance dos horários. */
export const VISIT_SCHEDULE_WINDOW_DAYS = 14;
/** Antecedência mínima para marcar, em horas. */
export const VISIT_MIN_LEAD_HOURS = 12;
/** Até quantas horas antes o cliente remarca ou cancela sem contar como falta. */
export const VISIT_LATE_CHANGE_HOURS = 2;
/** Remarcações grátis por visita. */
export const VISIT_FREE_RESCHEDULES = 1;
/** Minutos de tolerância antes de se poder registar uma falta. */
export const VISIT_NO_SHOW_TOLERANCE_MINUTES = 30;
/** Minutos antes da hora a partir dos quais o cliente vê o código. */
export const VISIT_CHECK_IN_CODE_LEAD_MINUTES = 60;
/** Horas depois da hora para registar uma falta, e depois para a contestar. */
export const VISIT_REPORT_WINDOW_HOURS = 24;
export const VISIT_CONTEST_WINDOW_HOURS = 24;
/** Pacotes de destaque: preços por definir (H4). */
export const FEATURED_PACKAGES: { days: number; price: number }[] = [];
```

## 11. Entrega por fatias

Cada fatia entra em produção sozinha e traz um E2E de caminho feliz, como
`test/` já tem para os serviços.

| Fatia | Conteúdo | Notas |
|---|---|---|
| **F0** — `Payment` para taxas | §6 inteira, sem nenhum endpoint de imóveis | A única que toca no dinheiro existente. Testes: `release`, `refund` e disputas recusam taxas; o auto-release ignora-as; o `mark-held` de uma taxa chama o handler; a reconciliação conta-as. Revisão do Daniel |
| **F1** — Anúncios | `Property`, fotos, taxa de anúncio, revisão do admin, catálogo com filtros, mapa | Já dá para publicar e procurar casas |
| **F2** — Visitas | Janelas e horários, pedir visita e taxa, marcar, código, cancelar, jobs, chat e contactos desbloqueados, avisos push | O coração do R5 |
| **F3** — Faltas e confiança | Faltas e contestação, escada de penalização, strikes, avaliações, denúncias, selo de verificado | R6, R7 e R11 |
| **F4** — Destaque | Pacotes, taxa e ordenação | Depende de H4 |

## 12. Mais tarde: estadias curtas

Se o dono do produto quiser casas por noite (H10), cabem no escrow de dois
checkpoints sem regras novas de dinheiro: a entrada (check-in) é a entrega e
liberta a renda menos a taxa; a saída (check-out) é a devolução e solta a
caução, com reclamação por danos em 48 h. A ocupação por datas de
`booking-occupancy.ts` já trata o dia de saída como livre, que é a contagem
por noites. Faltaria um preço por noite, a ligação da reserva ao imóvel e as
regras de cancelamento próprias de alojamento. Fica fora até haver decisão.

## 13. Decisões em aberto

| # | Pergunta | Proposta | Porquê |
|---|---|---|---|
| H1 | Quem pode publicar, e com que revisão? | PROVIDER com KYC aprovado; todos os anúncios revistos por um admin, sem auto-aprovação | Casas falsas são o risco principal do R11 |
| H2 | A taxa de anúncio reembolsa-se? | Fica retida até à aprovação; reembolso se o dono desistir antes; fica para a plataforma se for aprovado ou removido por fraude. Única por imóvel | É a «política clara de reembolso» do R13 aplicada ao anúncio |
| H3 | O cliente que cancela com antecedência perde a taxa? | Sim, mas pode remarcar uma vez de graça até 2 h antes. Alternativa: crédito para outra visita | O documento de produto diz que a taxa é da plataforma; a remarcação cobre o imprevisto |
| H4 | Destaque: pacotes, preços e reembolso | Por definir pelo dono do produto; sem reembolso depois de começar | O documento de produto não diz |
| H5 | Contactos no anúncio público? | Não: zona no anúncio; morada e telefone com a visita marcada; chat com a taxa paga | O R2 pede contactos no anúncio, mas mostrá-los a todos tornava a taxa de visita e o chat dispensáveis (R5, R13) |
| H6 | Que documento vale para o selo de verificado? | Por validar (título do imóvel, DUAT, contrato com o dono no caso de um agente…) | Depende da prática local; convém confirmar com quem conhece o mercado |
| H7 | Agentes ou intermediários podem publicar em nome do dono? | Sim na v1, como responsáveis pelo anúncio; sem modelo próprio | É comum, e proibir empurrava-os para fora da app |
| H8 | Reembolso de 50 MZN em dinheiro ou em crédito? | Em dinheiro, pela fila de payouts | O documento de produto promete que ninguém perde dinheiro; rever quando se souber o custo real de um envio M-Pesa, que pode pesar em 50 MZN |
| H9 | Que tipos de imóvel? | `HOUSE`, `APARTMENT`, `ROOM`, `ANNEX`, `OTHER` | É o filtro «tipo de casa» do R8; enum em vez de categorias, porque a lista muda pouco |
| H10 | Estadias curtas entram? | Não nesta fase (§12) | Não estão no documento de produto |
