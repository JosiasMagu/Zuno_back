# Módulo de Imóveis (Casas)

Aluguer de casas na Zuno, em dois modos:

- **Estadia curta** — por noite (fim de semana, viagem de trabalho). Segue o
  mesmo ciclo do aluguer de equipamento: pedido → confirmação → pagamento no
  escrow → entrada → saída → caução devolvida.
- **Arrendamento** — por mês, de longa duração. A Zuno **liga o inquilino ao
  dono**: visita → candidatura → aprovação → pagamento de entrada → entrega das
  chaves. **Depois de o inquilino ter a casa, a Zuno não faz mais nada**: as
  rendas mensais, a caução durante o contrato e o fim do contrato ficam entre
  os dois.

Um imóvel pode estar disponível num modo ou nos dois (`rentalMode = BOTH`).

Reutiliza o que já existe: `Payment` e o escrow (com depósito), M-Pesa
declarado, `Dispute` (incluindo reclamação de caução), `Review`,
`Conversation`, strikes e auditoria. Este documento é o contrato entre o
backend e a app.

---

## Entidades do domínio

### `Property` (imóvel)

| Campo | Tipo | Notas |
|---|---|---|
| `ownerId` | uuid | Quem anuncia (role PROVIDER ou ADMIN). |
| `title`, `description` | string | Mín. 3 / 20 caracteres. |
| `type` | `PropertyType` | `HOUSE` (casa), `APARTMENT` (apartamento/flat), `ROOM` (quarto), `ANNEX` (dependência). |
| `rentalMode` | `PropertyRentalMode` | `SHORT_STAY`, `LONG_TERM`, `BOTH`. |
| `bedrooms`, `bathrooms` | int | `bedrooms` 0 = estúdio/quarto único. |
| `areaM2` | int? | Opcional. |
| `furnished` | bool | Mobilado. |
| `maxGuests` | int? | Obrigatório para estadia curta. |
| `amenities` | `PropertyAmenity[]` | Lista fechada (abaixo). |
| `city`, `neighbourhood` | string | Públicos (ex.: Maputo, Sommerschield). |
| `address` | string | **Privado**: só aparece ao cliente com estadia confirmada, visita confirmada ou arrendamento aprovado. |
| `latitude`, `longitude` | decimal? | Públicos arredondados a 2 casas, como no equipamento. |
| `pricePerNight` | decimal? | Obrigatório se o modo inclui estadia curta. |
| `cleaningFee` | decimal? | Opcional, por estadia. |
| `stayDeposit` | decimal | Caução da estadia (pode ser 0). |
| `minNights` | int | Default 1. |
| `checkInTime`, `checkOutTime` | string `HH:mm` | Default `14:00` / `11:00`. |
| `monthlyRent` | decimal? | Obrigatório se o modo inclui arrendamento. |
| `depositMonths` | int | Caução em meses de renda. Default 1. |
| `advanceMonths` | int | Renda paga adiantada na entrada. **Sem default: o dono escolhe sempre** (1 a 6) ao publicar em modo arrendamento. |
| `minLeaseMonths` | int | Default 6. |
| `utilitiesIncluded` | bool | Água e luz incluídas na renda. |
| `availableFrom` | date? | Arrendamento: a partir de quando pode entrar. |
| `status` | `PropertyStatus` | `PENDING_REVIEW` → `ACTIVE`; `PAUSED`, `RENTED`, `REJECTED`, `DELETED`. |
| `rejectionReason`, `rejectedAt` | | Como no equipamento. |
| `totalRating`, `totalReviews`, `totalStays` | | Agregados. |

`PropertyAmenity`: `WATER_TANK` (tanque de água), `GENERATOR` (gerador),
`PARKING`, `WIFI`, `AIR_CONDITIONING`, `SECURITY` (guarda/segurança),
`POOL`, `GARDEN`, `KITCHEN` (cozinha equipada), `TV`, `WASHING_MACHINE`.

`PropertyPhoto`: igual a `EquipmentPhoto` (`url`, `publicId`, `isPrimary`, `order`).

Validação ao criar/editar: o modo `SHORT_STAY` exige `pricePerNight` e
`maxGuests`; `LONG_TERM` exige `monthlyRent` e `advanceMonths`; `BOTH` exige todos.

`RENTED`: posto pelo sistema quando o inquilino recebe as chaves
(`MOVED_IN`). Um imóvel `RENTED` não aparece em nenhuma pesquisa e não aceita
estadias. Como a Zuno não acompanha o contrato, é o **dono** que o volta a pôr
disponível (`PATCH /properties/:id/toggle`) quando a casa ficar livre.

### `Stay` (estadia curta)

| Campo | Tipo | Notas |
|---|---|---|
| `propertyId`, `clientId`, `ownerId` | uuid | |
| `checkIn`, `checkOut` | date | Datas sem hora; as horas vêm do imóvel. |
| `nights` | int | `checkOut − checkIn`, ≥ `minNights`. |
| `guests` | int | ≤ `maxGuests`. |
| `rentalAmount` | decimal | `nights × pricePerNight`. |
| `cleaningFee` | decimal | Cópia do imóvel (0 se não tiver). |
| `depositAmount` | decimal | Cópia de `stayDeposit`. |
| `platformFee` | decimal | 10% de `rentalAmount + cleaningFee` (`PLATFORM_FEE_PERCENT`), pago pelo cliente. O dono recebe noites + limpeza **por inteiro**. |
| `totalAmount` | decimal | rental + limpeza + caução + fee. |
| `status` | `BookingStatus` | Mesmo enum das reservas de equipamento. |
| `clientNote` | string? | |
| `expiresAt`, `confirmedAt`, `checkInConfirmedAt`, `checkOutConfirmedAt`, `cancelledAt`, `cancellationReason` | | |

Sobreposição: duas estadias do mesmo imóvel em `CONFIRMED`/`ACTIVE` (ou
`PENDING` com pagamento declarado) não podem partilhar noites. Mesmo
mecanismo do equipamento (transacção `Serializable`). O `checkOut` de uma pode
ser o `checkIn` da seguinte.

### `PropertyVisit` (visita)

| Campo | Tipo | Notas |
|---|---|---|
| `propertyId`, `clientId`, `ownerId` | uuid | |
| `proposedAt` | datetime | Proposta do cliente; o dono confirma ou propõe outra (`rescheduledAt`). |
| `message` | string? | |
| `status` | `VisitStatus` | `REQUESTED`, `CONFIRMED`, `DECLINED`, `CANCELLED`, `DONE`. |

Sem pagamento. A morada fica visível ao cliente quando a visita é confirmada.

### `Lease` (arrendamento)

| Campo | Tipo | Notas |
|---|---|---|
| `propertyId`, `tenantId`, `ownerId` | uuid | |
| `startDate` | date | Pedido pelo inquilino, ≥ `availableFrom`. O dono pode ajustar ao aprovar. |
| `months` | int | ≥ `minLeaseMonths`. |
| `monthlyRent`, `depositMonths`, `advanceMonths` | | Cópia dos termos do imóvel no momento da candidatura. |
| `advanceAmount` | decimal | `monthlyRent × advanceMonths`. |
| `depositAmount` | decimal | `monthlyRent × depositMonths`. |
| `platformFee` | decimal | 10% de `advanceAmount`, pago pelo inquilino. A caução não paga fee. O dono recebe renda adiantada + caução por inteiro. |
| `totalAmount` | decimal | advance + caução + fee (pagamento de entrada). |
| `occupants` | int | |
| `tenantNote` | string? | Quem é, onde trabalha, etc. |
| `status` | `LeaseStatus` | `APPLIED`, `APPROVED`, `MOVED_IN`, `REJECTED`, `CANCELLED`, `EXPIRED`, `DISPUTED`. `MOVED_IN` é final: a Zuno sai daqui. |
| `approvedAt`, `expiresAt`, `moveInConfirmedAt`, `cancelledAt`, `cancellationReason` | | |

Só um arrendamento `APPROVED` por imóvel. Aprovar um rejeita
automaticamente as outras candidaturas `APPLIED` desse imóvel (com aviso).

### Ligações polimórficas

`Payment`, `Dispute` e `Review` ganham `stayId` e `leaseId` (opcionais,
únicos no `Payment`). O CHECK passa de "um de dois" para **exactamente um** de
`bookingId`, `serviceBookingId`, `stayId`, `leaseId`. `Conversation` ganha
`propertyId` (único por `clientId + ownerId + propertyId`, como os outros).

`CategoryKind` não muda: os imóveis usam `PropertyType`, não categorias.

---

## Ciclos de vida

### Estadia curta

```
PENDING ──(dono confirma)──> CONFIRMED ──(pagamento HELD)──> [check-in] ACTIVE ──> COMPLETED
   │                             │                                  ↘ DISPUTED ↗
   └─(dono recusa / expira)──> CANCELLED / EXPIRED
```

1. Cliente pede (`POST /stays`). Dono tem 24h para confirmar; senão expira.
2. Confirmada, o cliente paga por M-Pesa e declara (fluxo já existente). A
   estadia expira se não for paga até 24h após a confirmação (ou até ao
   check-in, o que vier primeiro).
3. **No check-in**, o cliente confirma "recebi as chaves e a casa está como
   anunciada" (`PATCH /payments/:id/release`): estadia → `ACTIVE`; o valor das
   noites + limpeza − fee vai para o dono; a caução continua retida.
   Automático: sem confirmação nem disputa até **24h depois da hora de
   check-in**, liberta sozinho.
4. **Depois do check-out**, o dono confirma que a casa ficou em ordem
   (`PATCH /stays/:id/confirm-checkout`): `COMPLETED`, caução devolvida. Ou
   reclama a caução por dano em **48h** (`POST /disputes/deposit-claim` com
   `stayId`). Sem nenhum dos dois em 48h, a caução volta sozinha.

Cancelamento (igual à política D2):
- Cliente até **48h antes** do check-in → reembolso total.
- Cliente a menos de 48h → retém-se 30% do valor das noites (para o dono,
  menos fee); o resto + caução + fee voltam.
- Dono cancela uma estadia confirmada → reembolso total + strike.

### Arrendamento

```
(visita opcional) ─> APPLIED ──(dono aprova)──> APPROVED ──(pagamento de entrada)──> [chaves entregues] MOVED_IN  (fim para a Zuno)
                        │                          │                                         ↘ DISPUTED
                        └─> REJECTED / CANCELLED   └─(não pago em 72h)──> EXPIRED
```

1. A visita não é obrigatória, mas a app sugere-a antes de candidatar.
2. Inquilino candidata-se (`POST /leases`). O dono aprova (pode mudar a data
   de entrada) ou rejeita. Sem resposta em 5 dias, a candidatura expira.
3. Aprovado, o inquilino faz o **pagamento de entrada** (renda adiantada +
   caução + taxa) **pelo escrow da Zuno**, em **72h**; senão `EXPIRED` e o
   imóvel volta a aceitar candidaturas.
4. **No dia da entrada**, o inquilino confirma que recebeu as chaves e que a
   casa está como anunciada: `MOVED_IN`, imóvel `RENTED`. Nesse momento sai
   **tudo** para o dono (renda adiantada e caução, por inteiro); a Zuno fica
   só com a taxa paga pelo inquilino e não guarda a caução durante o contrato.
   Automático: sem confirmação nem disputa em **3 dias** após `startDate`,
   confirma-se sozinho.
5. A partir daqui a Zuno não faz mais nada: rendas mensais, caução e fim do
   contrato são entre o dono e o inquilino.

Disputa: só até à entrega das chaves (casa diferente do anunciado, chaves
não entregues). Depois de `MOVED_IN` não há disputas na Zuno.

Cancelamento:
- Antes do pagamento: qualquer um, sem custo.
- Depois do pagamento e antes da entrada: inquilino → reembolso total menos
  uma renda (fica para o dono); dono → reembolso total + strike.

---

## Endpoints

Todos sob `/api/v1`, mesmas regras de auth, paginação (`meta`) e erros.

### Imóveis

| Método | Rota | Quem | Notas |
|---|---|---|---|
| GET | `/properties` | público | Filtros: `mode`, `type`, `city`, `neighbourhood`, `search`, `bedrooms` (mín.), `minPrice`, `maxPrice` (por noite ou por mês, conforme `mode`), `furnished`, `amenities` (lista), `checkIn`+`checkOut`+`guests` (só livres nessas noites), `ownerId`, `page`, `limit`. Só `ACTIVE`. |
| GET | `/properties/:id` | público | Sem `address`; lat/long arredondados. Com o pedido autenticado de quem tem direito, inclui `address`. |
| GET | `/properties/:id/availability?from=&to=` | público | Noites ocupadas (para o calendário). |
| GET | `/properties/me` | dono | Todos os estados. |
| POST | `/properties` | PROVIDER/ADMIN | Nasce `PENDING_REVIEW`. Bloqueado com strikes (como equipamento). |
| PATCH | `/properties/:id` | dono | Editar termos não muda estadias/arrendamentos já criados. |
| PATCH | `/properties/:id/toggle` | dono | `ACTIVE` ↔ `PAUSED`. |
| DELETE | `/properties/:id` | dono | Recusado com estadias futuras ou arrendamento activo. |
| POST / DELETE | `/properties/:id/photos[/:photoId]` | dono | Como as fotos do equipamento. |
| GET | `/properties/admin/pending` | ADMIN | |
| PATCH | `/properties/:id/approve` · `/reject` | ADMIN | `reject` com `reason`. |

### Estadias

| Método | Rota | Quem | Notas |
|---|---|---|---|
| GET | `/stays/quote?propertyId=&checkIn=&checkOut=&guests=` | público | Preço sem criar nada: `{ nights, rentalAmount, cleaningFee, depositAmount, platformFee, totalAmount, available }`. |
| POST | `/stays` | cliente | `{ propertyId, checkIn, checkOut, guests, note? }`. |
| GET | `/stays/me` · `/stays/hosting` · `/stays/:id` | cliente / dono | |
| PATCH | `/stays/:id/confirm` · `/decline` | dono | |
| PATCH | `/stays/:id/cancel` | cliente ou dono | Aplica a política acima. |
| PATCH | `/stays/:id/confirm-checkout` | dono | Devolve a caução. |
| POST | `/payments/initiate` | cliente | `{ stayId }` (o resto do fluxo de pagamento não muda). |

### Visitas

| Método | Rota | Quem |
|---|---|---|
| POST | `/properties/:id/visits` | cliente — `{ proposedAt, message? }` |
| GET | `/visits/me` · `/visits/hosting` | cliente / dono |
| PATCH | `/visits/:id/confirm` · `/decline` · `/reschedule` (`{ proposedAt }`) · `/cancel` · `/done` | conforme o papel |

### Arrendamentos

| Método | Rota | Quem | Notas |
|---|---|---|---|
| GET | `/leases/quote?propertyId=&months=` | público | `{ monthlyRent, advanceAmount, depositAmount, platformFee, totalAmount }`. |
| POST | `/leases` | inquilino | `{ propertyId, startDate, months, occupants, note? }`. |
| GET | `/leases/me` · `/leases/hosting` · `/leases/:id` | inquilino / dono | |
| PATCH | `/leases/:id/approve` (`{ startDate? }`) · `/reject` | dono | |
| PATCH | `/leases/:id/cancel` | um dos dois | Política acima. |
| PATCH | `/leases/:id/move-in` | inquilino | Confirma as chaves (equivale ao release do pagamento de entrada). |
| POST | `/payments/initiate` | inquilino | `{ leaseId }`. |

Push novos: estadia pedida/confirmada/recusada/expirada; visita
pedida/confirmada/remarcada; candidatura recebida/aprovada/rejeitada;
lembrete de check-in e de entrada (véspera).

---

## App (ecrãs)

Seguem o design actual (cabeçalho Zuno, hexágonos, `FormField`, `HexButton`,
`BookingCard`/`ListingCard`, ícones Apple).

| Ecrã | O que tem |
|---|---|
| **Casas** (interruptor no Início) | No topo do Início, interruptor *Equipamentos / Casas*; em Casas, pesquisa e um segundo interruptor *Estadias / Arrendar*; filtros (tipo, quartos, preço); em estadias, escolha de datas e hóspedes; destaque + grelha de cartões (foto em hexágono, tipo, bairro, quartos/casas de banho, preço por noite ou por mês). |
| **Detalhe do imóvel** | Fotos, título, dono, etiquetas (tipo, quartos, casas de banho, área, mobilado), preço, comodidades com ícones, descrição, bairro (morada depois de confirmado), regras (horas de entrada/saída, mínimo de noites ou de meses), calendário de disponibilidade. Botões: *Reservar estadia* e/ou *Pedir visita* + *Candidatar-me*. |
| **Reservar estadia** | Calendário de datas, hóspedes, resumo do preço (noites × preço, limpeza, caução, taxa), nota. |
| **Pedir visita** | Data e hora, mensagem. |
| **Candidatura** | Data de entrada, duração (meses), ocupantes, sobre mim, resumo do pagamento de entrada. |
| **Estadia / Arrendamento (detalhe)** | Como o detalhe da reserva: estado, pagamento, confirmar chaves, saída (estadia), problema, avaliação. No arrendamento termina na entrega das chaves. |
| **Publicar casa** | Passos: Tipo e modo → Detalhes → Preços e regras → Fotos. |
| **Dono** | *As minhas casas* (lista com estado), e no separador *Pedidos* um grupo de casas: estadias, visitas, candidaturas. |
| **Perfil** | *As minhas estadias*, *Arrendamentos*, *Visitas*; para donos, *As minhas casas*. |

---

## Fases

1. **Imóveis + estadias curtas** (fecha o ciclo completo com dinheiro):
   modelo `Property` + fotos + aprovação do admin; pesquisa e detalhe; estadia
   de ponta a ponta (pedido, confirmação, pagamento, check-in, check-out,
   caução, cancelamento, disputa, avaliação, chat).
2. **Arrendamento**: visitas, candidatura, aprovação, pagamento de entrada,
   entrega das chaves. A Zuno termina aqui.

Fora do âmbito (decidido): rendas mensais, caução durante o contrato e fim do
contrato — ficam entre o dono e o inquilino.

## Decisões

Tomadas:
- **Menu**: interruptor *Equipamentos / Casas* no Início (o menu fica com 5 itens).
- **Renda adiantada**: o dono escolhe sempre (1 a 6 meses), sem valor por defeito.
- **Pagamento de entrada do arrendamento**: pelo escrow da Zuno; sai todo para
  o dono quando o inquilino confirma as chaves.
- **Depois da entrada**: a Zuno não acompanha o arrendamento.
- **Taxa — para toda a plataforma**: **10%, pagos só pelo cliente**. O
  fornecedor recebe o valor do aluguer/serviço por inteiro. Hoje o código
  também desconta 10% ao fornecedor (a Zuno ficava com 20%); isso deixa de
  acontecer em equipamento, serviços e casas (ver "Fase 0").

## Fase 0 — taxa só do lado do cliente

Antes das casas, mudar o cálculo existente:
- `ownerPayout` = `rentalAmount` (equipamento) e `serviceAmount` (serviço),
  sem descontar a fee.
- Cancelamento tardio do cliente: os 30% retidos vão por inteiro para o
  fornecedor; a fee do cliente fica com a plataforma (não reembolsável, como
  já decidido em D2).
- Resoluções de disputa: a mesma regra (o que cabe ao fornecedor não perde a fee).
- Invariante mantém-se: `refund_cliente + payout_fornecedor + fee_retida = totalCharged`.
- Pagamentos já criados mantêm o `ownerPayout` guardado.

---

## Estado da implementação — fase 1 (backend)

Feito: imóveis (publicação, fotos, revisão do admin, pesquisa, detalhe,
calendário, pausa, remoção) e estadias curtas de ponta a ponta (orçamento,
pedido, confirmação, pagamento, entrada, saída, caução, cancelamento,
disputa, avaliação, chat). A app ainda não tem os ecrãs.

Migrações: `20261129230000_imoveis_estadias` e
`20261130090000_stay_check_in_reminder`. `Payment`, `Dispute` e `Review`
ganharam `stayId` e `Conversation` ganhou `propertyId`; o CHECK de cada um
passou a «exactamente um» dos alvos. O `leaseId` entra na fase 2, com o
modelo `Lease`.

### Rotas, como ficaram

| Método | Rota | Notas |
|---|---|---|
| GET | `/properties` | Como acima. Preço sem `mode` → 400. Datas sem `mode` → procura estadias. `city` é igual (sem maiúsculas); `neighbourhood` e `search` são parciais. Ordem: mais recentes primeiro. |
| GET | `/properties/me` | Paginado, 50 por omissão. O ADMIN vê todos. |
| GET | `/properties/admin/pending` | ADMIN. |
| GET | `/properties/:id` | Com sessão opcional. O dono e o admin vêem também imóveis fora da pesquisa; para os outros é 404. |
| GET | `/properties/:id/availability?from=&to=` | `{ occupiedNights: ['YYYY-MM-DD', …], minNights, checkInTime, checkOutTime, acceptsStays }`. Máx. 366 dias; por omissão hoje + 90. |
| POST | `/properties` | Um CLIENT passa a PROVIDER, como no equipamento. 403 com a conta suspensa por strikes. |
| PATCH | `/properties/:id` · `/:id/toggle` · DELETE `/:id` | Ver regras abaixo. |
| PATCH | `/properties/:id/approve` · `/reject` | ADMIN. |
| GET / POST | `/properties/:propertyId/photos` | POST com o campo `photo`. Também `POST …/photos/upload-multiple` (campo `photos`, até 5). Máx. 15 fotos por imóvel. |
| PATCH / DELETE | `/properties/:propertyId/photos/:photoId[/set-primary]` | |
| GET | `/properties/:propertyId/reviews` | Público. |
| GET | `/stays/quote` | Público. Devolve também `checkInAt` e `checkOutAt`. |
| POST | `/stays` | **Exige o cabeçalho `Idempotency-Key`**, como `POST /bookings`. |
| GET | `/stays/me` · `/stays/hosting` · `/stays/:id` | |
| PATCH | `/stays/:id/confirm` · `/decline` · `/cancel` · `/confirm-checkout` | `decline` e `cancel` aceitam `{ reason? }`. |
| GET | `/stays/:stayId/can-review` | |
| POST | `/payments/initiate` | `{ stayId, method? }` (M-Pesa por omissão). |
| POST | `/payments/stay/:stayId/mock-pay` | Só fora de produção, como o do equipamento. |
| PATCH | `/payments/:id/release` | Na estadia é a confirmação das chaves. |
| POST | `/disputes` · `/disputes/deposit-claim` | Com `stayId` em vez de `bookingId`. |
| POST | `/chat/conversations` | Com `propertyId`. |
| POST | `/reviews` | Com `stayId`. |

As datas de uma estadia saem como `checkIn`/`checkOut` (`YYYY-MM-DD`, dias de
Moçambique) e `checkInAt`/`checkOutAt` (instantes, com as horas do imóvel no
momento do pedido).

### Regras que o documento não fixava

- **Revisão depois de editar:** mudar título, descrição ou tipo, ou juntar
  fotos, manda o imóvel rever, como no equipamento, mas aqui também um dono
  verificado e também um imóvel pausado ou arrendado. A aprovação devolve-o
  ao estado em que estava (pausado ou arrendado), ou activo.
- **Confirmar recusa os outros pedidos** para as mesmas noites, com aviso
  aos clientes. Um pedido por confirmar não ocupa noites.
- **Pedidos em aberto:** um cliente tem no máximo 5 (à espera do dono ou do
  pagamento), e não repete um pedido para o mesmo imóvel e noites.
- **Prazo do dono:** 24 horas, ou até à hora de entrada se chegar antes. O
  prazo de pagamento conta da confirmação, com o mesmo limite.
- **Pagamento declarado:** a estadia não expira durante as 48 horas que o
  admin tem para confirmar, como nas reservas.
- **Cancelamento tardio:** os 30% contam só sobre as noites; a limpeza e a
  caução voltam sempre ao cliente.
- **Morada:** o cliente vê-a com a estadia confirmada, a decorrer, em
  disputa ou concluída.
- **Suspensão por strikes:** pausa também os imóveis activos do dono.
- **Lembrete da véspera:** sai uma vez, com o pagamento retido.
- **`totalStays`** conta as estadias concluídas, em vez de um contador.
- **Taxa:** a estadia segue o equipamento. O cliente paga 10% e o dono
  recebe as noites e a limpeza menos 10%, por isso a plataforma fica com 20%
  (ver «Em aberto», ponto 1).

### Erros novos (`errorCode`)

`PROPERTY_NOT_AVAILABLE`, `STAY_NIGHTS_UNAVAILABLE`, `STAY_TOO_MANY_OPEN`,
`STAY_CHECK_IN_PASSED`.

### Avisos push (`data.type`)

`stay_request` ao dono; `stay` ao cliente e ao dono nas mudanças de estado
(confirmada, recusada, cancelada, expirada, concluída, lembrete da
véspera); `property_approved` e `property_rejected` ao dono. Os avisos de
pagamento e de disputa já existentes levam `type: 'stay'` e `stayId` quando
são de uma estadia.
