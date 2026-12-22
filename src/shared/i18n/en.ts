/**
 * English for every text the server shows people, keyed by the Portuguese
 * text itself. In a key, {0}, {1}… stand for the ${…} parts of the template
 * that builds the message, in order; the translation uses the same ones.
 *
 * `npm run i18n:check` lists the texts still missing here.
 */
export const EN: Record<string, string> = {
  'Pelo menos {0} caracteres.': 'At least {0} characters.',
  'Pedido recusado pelo dono.': 'Request declined by the owner.',
  'Visita recusada pelo dono.': 'Visit declined by the owner.',
  'Visita cancelada pelo dono.': 'Visit cancelled by the owner.',
  'Erro interno do servidor.': 'Internal server error.',
  'Cabeçalho Idempotency-Key é obrigatório para este endpoint.':
    'The Idempotency-Key header is required for this endpoint.',
  'Autenticação necessária para usar Idempotency-Key.':
    'You need to be signed in to use an Idempotency-Key.',
  'Esta Idempotency-Key já foi usada com um corpo diferente.':
    'This Idempotency-Key was already used with a different body.',
  'Pedido com esta Idempotency-Key ainda está a ser processado. Tente novamente em instantes.':
    'A request with this Idempotency-Key is still being processed. Please try again in a moment.',
  'Verificação concluída.': 'Verification complete.',
  'Indique um número de telemóvel moçambicano válido, por exemplo 841234567.':
    'Enter a valid Mozambican mobile number, for example 841234567.',
  'A palavra-passe é demasiado longa.': 'The password is too long.',
  'Essa palavra-passe é demasiado comum. Escolha outra.':
    'That password is too common. Choose another one.',
  'A palavra-passe tem de ter pelo menos {0} caracteres.':
    'The password must have at least {0} characters.',
  'Utilizador autenticado não encontrado.': 'Signed-in user not found.',
  'Perfil do utilizador não encontrado.': 'User role not found.',
  'Não tem permissão para fazer isto.': "You don't have permission to do this.",
  'Esta conta recebe pagamentos. Confirme o número onde os recebe.':
    'This account receives payments. Confirm the number it receives them on.',
  'Esta conta recebe pagamentos. Confirme o email da conta.':
    "This account receives payments. Confirm the account's email.",
  'Esta conta recebe pagamentos. Confirme o nome de utilizador da conta.':
    "This account receives payments. Confirm the account's username.",
  'Se a conta existir, foi enviado um código.':
    'If the account exists, a code has been sent.',
  'Conta já verificada.': 'Account already verified.',
  'Conta verificada com sucesso.': 'Account verified.',
  'Se a conta existir, foi enviado um código para redefinir a palavra-passe.':
    'If the account exists, a code has been sent to reset the password.',
  'Palavra-passe redefinida. As sessões activas foram terminadas.':
    'Password reset. Active sessions have been signed out.',
  'Esse dado não corresponde ao que está na conta.':
    "That doesn't match what's on the account.",
  'Palavra-passe alterada': 'Password changed',
  'A palavra-passe da sua conta Zuno foi recuperada por SMS. Se não foi você, contacte-nos já.':
    "Your Zuno account's password was recovered by SMS. If this wasn't you, contact us now.",
  'Palavra-passe alterada.': 'Password changed.',
  'Este número de telefone já está em uso.':
    'This phone number is already in use.',
  'Este email já está em uso.': 'This email is already in use.',
  'Conta criada com sucesso.': 'Account created.',
  'Credenciais inválidas.': 'Invalid credentials.',
  'Conta desativada.': 'Account disabled.',
  'Sessão iniciada.': 'Signed in.',
  'Sessão renovada.': 'Session renewed.',
  'Sessão terminada.': 'Signed out.',
  'Utilizador não encontrado.': 'User not found.',
  'Indique o telemóvel ou o nome de utilizador, só um dos dois.':
    'Enter the phone number or the username, not both.',
  'A palavra-passe não pode ser o seu número de telefone.':
    "The password can't be your phone number.",
  'Demasiadas tentativas falhadas. Tente novamente dentro de {0} min.':
    'Too many failed attempts. Try again in {0} min.',
  'Sessão inválida.': 'Invalid session.',
  'Palavra-passe actual incorrecta.': 'Current password is incorrect.',
  'Sessão inválida ou terminada.': 'Invalid or ended session.',
  'A sessão expirou.': 'The session expired.',
  'Sessão inválida ou já terminada.': 'Invalid or already ended session.',
  'Refresh token é obrigatório.': 'A refresh token is required.',
  'Refresh token inválido ou expirado.': 'Invalid or expired refresh token.',
  '@{0} está livre.': '@{0} is available.',
  'Código inválido ou expirado.': 'Invalid or expired code.',
  'Demasiados códigos errados. Tente novamente dentro de {0} min.':
    'Too many wrong codes. Try again in {0} min.',
  'Token inválido.': 'Invalid token.',
  'Este nome de utilizador já existe.': 'This username already exists.',
  'Este nome está reservado.': 'This name is reserved.',
  'Use {0} a {1} caracteres: letras, números, ponto e sublinhado, a começar por uma letra.':
    'Use {0} to {1} characters: letters, numbers, dot and underscore, starting with a letter.',
  'A reserva mudou de estado enquanto o pedido era tratado. Actualize e tente de novo.':
    'The booking changed while the request was being handled. Refresh and try again.',
  'Este equipamento não está disponível para reserva.':
    "This equipment isn't available to book.",
  'Já existe uma reserva para este equipamento nesse período.':
    "There's already a booking for this equipment in that period.",
  '📋 Nova reserva': '📋 New booking',
  '{0} quer alugar "{1}"': '{0} wants to rent "{1}"',
  'Reserva criada com sucesso.': 'Booking created.',
  'Reservas obtidas com sucesso.': 'Bookings loaded.',
  'Reservas do proprietário obtidas com sucesso.': "Owner's bookings loaded.",
  'Reserva não encontrada.': 'Booking not found.',
  'Não tem permissão para ver esta reserva.':
    "You don't have permission to see this booking.",
  'Reserva obtida com sucesso.': 'Booking loaded.',
  'Não tem permissão para confirmar esta reserva.':
    "You don't have permission to confirm this booking.",
  'Outra confirmação está em curso para este equipamento. Tente novamente.':
    'Another confirmation is under way for this equipment. Try again.',
  '✅ Reserva confirmada': '✅ Booking confirmed',
  '{0} confirmou a sua reserva de "{1}"': '{0} confirmed your booking of "{1}"',
  'Reserva confirmada com sucesso.': 'Booking confirmed.',
  'Não tem permissão para cancelar esta reserva.':
    "You don't have permission to cancel this booking.",
  'Reserva cancelada com sucesso.': 'Booking cancelled.',
  'Não tem permissão para concluir esta reserva.':
    "You don't have permission to complete this booking.",
  'Devolução confirmada e reserva concluída com sucesso.':
    'Return confirmed and booking completed.',
  'Reserva expirada': 'Booking expired',
  'Não foi possível confirmar o pagamento de "{0}" e a reserva expirou. Se pagou, contacte o suporte com a referência M-Pesa.':
    'The payment for "{0}" couldn\'t be confirmed and the booking expired. If you paid, contact support with the M-Pesa reference.',
  'A sua reserva de "{0}" expirou porque o pagamento não foi feito a tempo.':
    'Your booking of "{0}" expired because it wasn\'t paid in time.',
  '🎉 Aluguer concluído': '🎉 Rental completed',
  'O aluguer de "{0}" foi concluído e o seu depósito será devolvido. Deixe a sua avaliação!':
    'The rental of "{0}" is complete and your deposit will be returned. Leave your review!',
  'Equipamento não encontrado.': 'Equipment not found.',
  'Este equipamento não está a aceitar reservas.':
    "This equipment isn't taking bookings.",
  'Não pode reservar o seu próprio equipamento.':
    "You can't book your own equipment.",
  'Datas inválidas.': 'Invalid dates.',
  'A data inicial não pode ser no passado.':
    "The start date can't be in the past.",
  'A data final tem de ser depois da data inicial.':
    'The end date must be after the start date.',
  'A reserva tem de ter pelo menos 1 dia.':
    'A booking must last at least 1 day.',
  'Uma reserva não pode ter mais de {0} dias.':
    "A booking can't be longer than {0} days.",
  'Não há unidades disponíveis para este equipamento nesse período.':
    'There are no units available for this equipment in that period.',
  'Já tem {0} dias reservados e por pagar neste equipamento. Pague ou cancele antes de reservar mais.':
    'You already have {0} days booked and unpaid on this equipment. Pay or cancel before booking more.',
  'Tem {0} reservas por pagar. Pague ou cancele alguma antes de fazer outra.':
    'You have {0} unpaid bookings. Pay or cancel one before making another.',
  'Só reservas pendentes podem ser confirmadas.':
    'Only pending bookings can be confirmed.',
  'Não é possível confirmar uma reserva de equipamento inativo.':
    "A booking for inactive equipment can't be confirmed.",
  'Todas as unidades já estão reservadas para este período.':
    'All units are already booked for this period.',
  'Só reservas activas (entrega confirmada) podem ser concluídas.':
    'Only active bookings (delivery confirmed) can be completed.',
  'Depósito devolvido ao cliente após devolução confirmada.':
    'Deposit returned to the client after the confirmed return.',
  'Só reservas pendentes ou confirmadas podem ser canceladas.':
    'Only pending or confirmed bookings can be cancelled.',
  'Cancelamento de reserva confirmada.': 'Confirmed booking cancelled.',
  'O aluguer já começou e a reserva já não pode ser cancelada. Se houve um problema com a entrega, abra uma disputa.':
    'The rental has started and the booking can no longer be cancelled. If there was a problem with the delivery, open a dispute.',
  'Reembolso total por cancelamento da reserva.':
    'Full refund for the cancelled booking.',
  'Reembolso de cancelamento tardio (retenção de {0}% do aluguer).':
    'Refund for a late cancellation ({0}% of the rental kept).',
  'Compensação ao fornecedor por cancelamento tardio do cliente.':
    "Compensation to the supplier for the client's late cancellation.",
  'Comissão da Zuno sobre a retenção de cancelamento tardio.':
    "Zuno's commission on the late-cancellation amount kept.",
  '{0} cancelou a reserva de "{1}"': '{0} cancelled the booking of "{1}"',
  '{0} cancelou a sua reserva de "{1}"': '{0} cancelled your booking of "{1}"',
  '❌ Reserva cancelada': '❌ Booking cancelled',
  'kind tem de ser EQUIPMENT, SERVICE ou BOTH.':
    'kind must be EQUIPMENT, SERVICE or BOTH.',
  'Escolha se a categoria é de equipamentos ou de serviços (não pode ser das duas).':
    "Choose whether the category is for equipment or for services (it can't be both).",
  'Categoria não encontrada.': 'Category not found.',
  'Nome de categoria inválido.': 'Invalid category name.',
  'Categoria criada com sucesso.': 'Category created.',
  'Categorias obtidas com sucesso.': 'Categories loaded.',
  'Categoria obtida com sucesso.': 'Category loaded.',
  'Categoria actualizada com sucesso.': 'Category updated.',
  'Categoria removida com sucesso.': 'Category removed.',
  'Já existe uma categoria com esse nome.':
    'A category with that name already exists.',
  'Já existe uma categoria desactivada com esse nome. Reactive-a em vez de criar outra.':
    'A disabled category with that name already exists. Re-enable it instead of creating another one.',
  'Categoria pai não encontrada.': 'Parent category not found.',
  'Não é permitido ligar a uma categoria pai inactiva.':
    "You can't link to an inactive parent category.",
  'Uma subcategoria tem de ser do mesmo tipo da categoria pai, salvo se o pai servir para equipamentos e serviços.':
    'A subcategory must be of the same type as its parent, unless the parent is for both equipment and services.',
  'Uma categoria não pode ser pai dela mesma.':
    "A category can't be its own parent.",
  'Uma categoria não pode ficar debaixo de uma das suas subcategorias.':
    "A category can't go under one of its own subcategories.",
  'Esta categoria tem subcategorias de outro tipo. Mude primeiro o tipo delas.':
    'This category has subcategories of another type. Change their type first.',
  'Esta categoria tem equipamentos. Não pode passar a ser só de serviços.':
    "This category has equipment. It can't become services only.",
  'Esta categoria tem serviços. Não pode passar a ser só de equipamentos.':
    "This category has services. It can't become equipment only.",
  'Não é possível remover uma categoria que tem subcategorias activas.':
    "A category with active subcategories can't be removed.",
  'Não é possível remover uma categoria que tem equipamentos ligados.':
    "A category with equipment in it can't be removed.",
  'Não é possível remover uma categoria que tem serviços ligados.':
    "A category with services in it can't be removed.",
  'A categoria pai está desactivada. Reactive-a primeiro, ou tire esta categoria de debaixo dela.':
    'The parent category is disabled. Re-enable it first, or move this category out from under it.',
  'Está a enviar mensagens depressa de mais. Espere um pouco e tente de novo.':
    "You're sending messages too fast. Wait a moment and try again.",
  'Abriu muitas conversas novas hoje. O limite são {0} por dia.':
    "You've opened a lot of new conversations today. The limit is {0} a day.",
  'Mensagem enviada com sucesso.': 'Message sent.',
  'Explique o motivo em pelo menos 10 caracteres.':
    'Explain the reason in at least 10 characters.',
  'O chat em tempo real está desligado.': 'Real-time chat is turned off.',
  'Não foi possível enviar a mensagem.': "The message couldn't be sent.",
  'conversationId inválido.': 'Invalid conversationId.',
  'content tem de ser texto.': 'content must be text.',
  'Não autenticado.': 'Not signed in.',
  'Não tem acesso a esta conversa.':
    "You don't have access to this conversation.",
  'Token inválido. Ligação recusada.': 'Invalid token. Connection refused.',
  'Token não fornecido.': 'Token not provided.',
  'Token inválido ou expirado.': 'Invalid or expired token.',
  'Pede pagamento fora da Zuno': 'Asks for payment outside Zuno',
  'Suspeita de burla': 'Suspected scam',
  'Linguagem ofensiva ou ameaças': 'Offensive language or threats',
  'Já recebemos a sua denúncia. A equipa Zuno está a analisá-la.':
    "We've already received your report. The Zuno team is looking into it.",
  'Denúncia enviada. A equipa Zuno vai analisar a conversa.':
    'Report sent. The Zuno team will review the conversation.',
  'Conversas com casos em aberto.': 'Conversations with open cases.',
  'Conversa não encontrada.': 'Conversation not found.',
  'Esta conversa não tem nenhuma denúncia, disputa ou emergência em aberto, por isso não pode ser lida.':
    "This conversation has no open report, dispute or emergency, so it can't be read.",
  'Conversa aberta. O acesso ficou registado.':
    'Conversation opened. The access has been recorded.',
  'Denúncia não encontrada.': 'Report not found.',
  'Denúncia resolvida.': 'Report resolved.',
  'Disputa em aberto': 'Open dispute',
  'Emergência em aberto': 'Open emergency',
  '🚩 Conversa denunciada': '🚩 Conversation reported',
  'Indique exactamente um de equipmentId, serviceId ou propertyId.':
    'Give exactly one of equipmentId, serviceId or propertyId.',
  'Conversa iniciada com sucesso.': 'Conversation started.',
  'Conversas obtidas com sucesso.': 'Conversations loaded.',
  'Conversa obtida com sucesso.': 'Conversation loaded.',
  'Contagem obtida com sucesso.': 'Count loaded.',
  'Imóvel não encontrado ou indisponível.':
    'Property not found or unavailable.',
  'Não pode iniciar uma conversa sobre o seu próprio imóvel.':
    "You can't start a conversation about your own property.",
  'Equipamento não encontrado ou indisponível.':
    'Equipment not found or unavailable.',
  'Não pode iniciar uma conversa sobre o seu próprio equipamento.':
    "You can't start a conversation about your own equipment.",
  'Serviço não encontrado ou indisponível.':
    'Service not found or unavailable.',
  'Não pode iniciar uma conversa sobre o seu próprio serviço.':
    "You can't start a conversation about your own service.",
  'Não pode iniciar uma conversa consigo próprio.':
    "You can't start a conversation with yourself.",
  'Anúncio não encontrado.': 'Listing not found.',
  'Só o dono do anúncio pode iniciar a conversa com um cliente.':
    "Only the listing's owner can start a conversation with a client.",
  'Só pode escrever a um cliente que tenha uma reserva, um pedido ou uma estadia neste anúncio.':
    'You can only write to a client who has a booking, a request or a stay on this listing.',
  'Mensagem enviada na conversa existente.':
    'Message sent in the existing conversation.',
  'Mensagem inválida. Tem de ter entre 1 e 1000 caracteres.':
    'Invalid message. It must have between 1 and 1000 characters.',
  'Foto carregada com sucesso.': 'Photo uploaded.',
  'A descrição tem de ter pelo menos 20 caracteres.':
    'The description must have at least 20 characters.',
  'Uma disputa leva no máximo {0} fotos de prova.':
    'A dispute takes at most {0} evidence photos.',
  'Cada prova tem de ser o endereço de uma foto carregada em /disputes/upload-evidence.':
    'Each piece of evidence must be the address of a photo uploaded to /disputes/upload-evidence.',
  'a favor do cliente': "in the client's favour",
  'a favor do fornecedor': "in the supplier's favour",
  'com uma divisão do valor': 'with the amount split',
  'Reclamação do depósito': 'Deposit claim',
  'Disputa aberta': 'Dispute opened',
  '{0} abriu uma disputa sobre "{1}". Tem {2} dias para responder com a sua versão e as suas provas.':
    '{0} opened a dispute about "{1}". You have {2} days to reply with your side and your evidence.',
  'Resposta à disputa': 'Reply to the dispute',
  '{0} respondeu à disputa sobre "{1}". Um administrador vai analisar.':
    '{0} replied to the dispute about "{1}". An administrator will review it.',
  'Disputa em análise': 'Dispute under review',
  'O prazo de resposta da disputa sobre "{0}" terminou. Um administrador vai decidir com o que tem.':
    'The time to reply to the dispute about "{0}" is over. An administrator will decide with what there is.',
  'Prazo de resposta terminado': 'Time to reply is over',
  'Não respondeu à disputa sobre "{0}" dentro do prazo. Um administrador vai decidir sem a sua versão.':
    'You didn\'t reply to the dispute about "{0}" in time. An administrator will decide without your side.',
  'Disputa resolvida': 'Dispute resolved',
  'A disputa sobre "{0}" foi resolvida {1}. Veja os detalhes na reserva.':
    'The dispute about "{0}" was resolved {1}. See the details in the booking.',
  'Disputa retirada': 'Dispute withdrawn',
  'A disputa sobre "{0}" foi retirada. A reserva segue o caminho normal.':
    'The dispute about "{0}" was withdrawn. The booking carries on as normal.',
  'Disputa arquivada': 'Dispute closed',
  'Um administrador arquivou a sua disputa sobre "{0}". A reserva segue o caminho normal.':
    'An administrator closed your dispute about "{0}". The booking carries on as normal.',
  'Outro pedido mexeu nesta disputa ou no pagamento dela ao mesmo tempo. Actualize e tente de novo.':
    'Another request changed this dispute or its payment at the same time. Refresh and try again.',
  'Já existe uma disputa aberta nesta reserva.':
    "There's already an open dispute on this booking.",
  'Já abriu o máximo de disputas deste tipo nesta reserva.':
    "You've already opened the most disputes of this kind allowed on this booking.",
  'Esta disputa já não aceita resposta.':
    'This dispute no longer takes replies.',
  'A reserva mudou de estado enquanto abria a disputa. Actualize e tente de novo.':
    'The booking changed while you were opening the dispute. Refresh and try again.',
  'Indique exactamente um de bookingId, serviceBookingId ou stayId.':
    'Give exactly one of bookingId, serviceBookingId or stayId.',
  'Esta reserva ainda não tem pagamento.': 'This booking has no payment yet.',
  'O pagamento indicado não corresponde à reserva.':
    "The payment given doesn't match the booking.",
  'Não tem permissão para abrir uma disputa nesta reserva.':
    "You don't have permission to open a dispute on this booking.",
  'O estado actual do pagamento não permite abrir uma disputa.':
    "The payment's current state doesn't allow a dispute.",
  'Disputa criada com sucesso.': 'Dispute created.',
  'Estadia não encontrada.': 'Stay not found.',
  'Esta estadia ainda não tem pagamento.': 'This stay has no payment yet.',
  'O pagamento indicado não corresponde à estadia.':
    "The payment given doesn't match the stay.",
  'Não tem permissão para abrir uma disputa nesta estadia.':
    "You don't have permission to open a dispute on this stay.",
  'Reserva de serviço não encontrada.': 'Service booking not found.',
  'Indique exactamente um de bookingId ou stayId.':
    'Give exactly one of bookingId or stayId.',
  'Só o proprietário do equipamento pode reclamar o depósito.':
    "Only the equipment's owner can claim the deposit.",
  'O depósito só pode ser reclamado enquanto a reserva está activa (antes de confirmar a devolução).':
    'The deposit can only be claimed while the booking is active (before the return is confirmed).',
  'O estado actual do pagamento não permite reclamar o depósito.':
    "The payment's current state doesn't allow claiming the deposit.",
  'Esta reserva não tem depósito retido para reclamar.':
    'This booking has no deposit held to claim.',
  'A janela de reclamação do depósito já expirou.':
    'The time to claim the deposit is over.',
  'Reclamação do depósito registada. O cliente pode responder antes de um administrador decidir.':
    'Deposit claim recorded. The client can reply before an administrator decides.',
  'Só o dono do imóvel pode reclamar a caução.':
    "Only the property's owner can claim the deposit.",
  'A caução só pode ser reclamada enquanto a estadia está a decorrer (antes de confirmar a saída).':
    'The deposit can only be claimed during the stay (before the check-out is confirmed).',
  'O estado actual do pagamento não permite reclamar a caução.':
    "The payment's current state doesn't allow claiming the deposit.",
  'Esta estadia não tem caução retida para reclamar.':
    'This stay has no deposit held to claim.',
  'A janela de reclamação da caução já expirou.':
    'The time to claim the deposit is over.',
  'Reclamação da caução registada. O cliente pode responder antes de um administrador decidir.':
    'Deposit claim recorded. The client can reply before an administrator decides.',
  'Disputas obtidas com sucesso.': 'Disputes loaded.',
  'Disputa não encontrada.': 'Dispute not found.',
  'Não tem permissão para ver esta disputa.':
    "You don't have permission to see this dispute.",
  'Disputa obtida com sucesso.': 'Dispute loaded.',
  'Não tem permissão para responder a esta disputa.':
    "You don't have permission to reply to this dispute.",
  'Resposta registada. A disputa segue para análise.':
    'Reply recorded. The dispute goes to review.',
  'Só quem abriu a disputa a pode retirar.':
    'Only the person who opened the dispute can withdraw it.',
  'Disputa retirada por quem a abriu.':
    'Dispute withdrawn by the person who opened it.',
  'Disputa arquivada por um administrador.':
    'Dispute closed by an administrator.',
  'Disputa retirada. A reserva volta ao estado em que estava.':
    'Dispute withdrawn. The booking goes back to the state it was in.',
  'Só se retira uma disputa que ainda está por decidir.':
    'Only a dispute still to be decided can be withdrawn.',
  'A reserva já não está em disputa.': 'The booking is no longer in dispute.',
  'Resolvido a favor do cliente.': "Resolved in the client's favour.",
  'Disputa resolvida a favor do cliente.':
    "Dispute resolved in the client's favour.",
  'Resolvido a favor do fornecedor.': "Resolved in the supplier's favour.",
  'Disputa resolvida a favor do fornecedor.':
    "Dispute resolved in the supplier's favour.",
  'Resolvido parcialmente com reembolso de {0}%.':
    'Partly resolved, with a {0}% refund.',
  'Disputa resolvida em parte.': 'Dispute partly resolved.',
  'A reserva mudou de estado e o depósito já não pode ser reclamado.':
    'The booking changed and the deposit can no longer be claimed.',
  'A estadia mudou de estado e a caução já não pode ser reclamada.':
    'The stay changed and the deposit can no longer be claimed.',
  'O pagamento desta disputa não está num estado válido para resolução.':
    "This dispute's payment isn't in a state that allows a decision.",
  'O depósito desta disputa não está num estado válido para resolução.':
    "This dispute's deposit isn't in a state that allows a decision.",
  'Disputa sem reserva associada.': 'Dispute with no booking.',
  'Cancelada por resolução de disputa a favor do cliente.':
    "Cancelled by a dispute decision in the client's favour.",
  'Reembolso total por disputa resolvida a favor do cliente.':
    "Full refund for a dispute resolved in the client's favour.",
  'Depósito devolvido ao cliente por disputa resolvida a seu favor.':
    'Deposit returned to the client for a dispute resolved in their favour.',
  'Aluguer libertado ao fornecedor por disputa resolvida a seu favor.':
    'Rental released to the supplier for a dispute resolved in their favour.',
  'Comissão da Zuno retida na resolução da disputa.':
    "Zuno's commission kept in the dispute decision.",
  'Depósito atribuído ao fornecedor por disputa de dano resolvida a seu favor.':
    'Deposit given to the supplier for a damage dispute resolved in their favour.',
  'Reembolso parcial de {0}% do aluguer por disputa.':
    'Partial refund of {0}% of the rental for a dispute.',
  'Resto do aluguer libertado ao fornecedor na resolução parcial.':
    'Rest of the rental released to the supplier in the partial decision.',
  'Comissão da Zuno retida na resolução parcial.':
    "Zuno's commission kept in the partial decision.",
  'Parte do depósito ({0}%) devolvida ao cliente.':
    'Part of the deposit ({0}%) returned to the client.',
  'Parte do depósito atribuída ao fornecedor por dano.':
    'Part of the deposit given to the supplier for damage.',
  'A outra parte ainda pode responder a esta disputa. Só se resolve depois da resposta ou do fim do prazo.':
    "The other side can still reply to this dispute. It's decided only after the reply or once the time is over.",
  'Esta disputa foi retirada.': 'This dispute was withdrawn.',
  'Esta disputa já foi resolvida.': 'This dispute has already been resolved.',
  'As provas têm de ser fotos que carregou em /disputes/upload-evidence.':
    'The evidence must be photos you uploaded to /disputes/upload-evidence.',
  'Não tem permissão para fazer esta operação.':
    "You don't have permission to do this.",
  ' Como as fotos mudaram, o anúncio volta à revisão antes de ficar público.':
    " Since the photos changed, the listing goes back to review before it's public.",
  'Não tem permissão para adicionar fotos a este equipamento.':
    "You don't have permission to add photos to this equipment.",
  'Limite máximo de {0} fotos por equipamento atingido.':
    'This equipment already has the most photos allowed ({0}).',
  'Foto adicionada com sucesso.{0}': 'Photo added.{0}',
  'Nenhum ficheiro enviado.': 'No file sent.',
  'Máximo de 5 fotos por envio. Faça envios separados para mais.':
    'At most 5 photos per upload. Upload more separately.',
  'Só pode adicionar mais {0} foto(s). O equipamento já tem {1}.':
    'You can add only {0} more photo(s). The equipment already has {1}.',
  '{0} foto(s) adicionada(s) com sucesso.{1}': '{0} photo(s) added.{1}',
  'Foto não encontrada.': 'Photo not found.',
  'Não tem permissão para esta operação.':
    "You don't have permission to do this.",
  'Foto principal definida com sucesso.': 'Main photo set.',
  'Não tem permissão para apagar esta foto.':
    "You don't have permission to delete this photo.",
  'Foto removida. O anúncio foi enviado de novo para revisão.':
    'Photo removed. The listing was sent back for review.',
  'Foto removida com sucesso.': 'Photo removed.',
  'Fotos obtidas com sucesso.': 'Photos loaded.',
  'Equipamento actualizado com sucesso.': 'Equipment updated.',
  'Alterações guardadas. Como mudou o que tinha sido aprovado, o anúncio volta à revisão antes de ficar público.':
    "Changes saved. Since you changed what had been approved, the listing goes back to review before it's public.",
  'Alterações guardadas. O anúncio foi enviado de novo para revisão.':
    'Changes saved. The listing was sent back for review.',
  'Este equipamento tem reservas em curso. Pause o anúncio para não receber mais e remova-o quando elas terminarem.':
    "This equipment has bookings under way. Pause the listing to stop new ones and remove it when they're over.",
  'A sua conta está temporariamente impedida de publicar anúncios por causa de cancelamentos de reservas confirmadas.':
    'Your account is temporarily blocked from publishing listings because of cancelled confirmed bookings.',
  'Equipamento criado e publicado com sucesso.':
    'Equipment created and published.',
  'Equipamento criado. Aguarda a aprovação do administrador.':
    "Equipment created. It's waiting for an administrator's approval.",
  'O preço mínimo não pode ser maior que o preço máximo.':
    "The minimum price can't be higher than the maximum price.",
  'Equipamentos obtidos com sucesso.': 'Equipment loaded.',
  'Equipamento obtido com sucesso.': 'Equipment loaded.',
  'Não tem permissão para ver este anúncio.':
    "You don't have permission to see this listing.",
  'Analytics obtidos com sucesso.': 'Analytics loaded.',
  'Este equipamento já está activo.': 'This equipment is already active.',
  'Não é possível aprovar um equipamento removido.':
    "Removed equipment can't be approved.",
  '✅ Equipamento aprovado': '✅ Equipment approved',
  '"{0}" já está visível no catálogo público.':
    '"{0}" is now visible in the public catalogue.',
  'Equipamento aprovado com sucesso.': 'Equipment approved.',
  'Este equipamento já foi rejeitado.': 'This equipment was already rejected.',
  'Não é possível rejeitar um equipamento removido.':
    "Removed equipment can't be rejected.",
  'Anúncio rejeitado': 'Listing rejected',
  '"{0}" não foi aprovado. Motivo: {1}. Corrija o anúncio e guarde para pedir nova revisão.':
    '"{0}" wasn\'t approved. Reason: {1}. Fix the listing and save it to ask for a new review.',
  '"{0}" não foi aprovado. Corrija o anúncio e guarde para pedir nova revisão.':
    '"{0}" wasn\'t approved. Fix the listing and save it to ask for a new review.',
  'Equipamento rejeitado. Motivo: {0}': 'Equipment rejected. Reason: {0}',
  'Equipamento rejeitado.': 'Equipment rejected.',
  'Não tem permissão para alterar este equipamento.':
    "You don't have permission to change this equipment.",
  'Só equipamentos activos podem ter a disponibilidade alterada.':
    'Only active equipment can have its availability changed.',
  'Equipamento marcado como disponível.': 'Equipment marked as available.',
  'Equipamento marcado como indisponível.': 'Equipment marked as unavailable.',
  'Não tem permissão para editar este equipamento.':
    "You don't have permission to edit this equipment.",
  'Não tem permissão para remover este equipamento.':
    "You don't have permission to remove this equipment.",
  'Entrou uma reserva enquanto removia o equipamento. Actualize e tente de novo.':
    'A booking came in while you were removing the equipment. Refresh and try again.',
  'Equipamento removido com sucesso.': 'Equipment removed.',
  'Equipamentos pendentes de revisão obtidos com sucesso.':
    'Equipment waiting for review loaded.',
  'availableFrom e availableTo têm de ser enviados juntos.':
    'availableFrom and availableTo must be sent together.',
  'availableFrom/availableTo têm de ser datas ISO válidas.':
    'availableFrom/availableTo must be valid ISO dates.',
  'availableTo tem de ser depois de availableFrom.':
    'availableTo must be after availableFrom.',
  'Os seus anúncios estão suspensos por cancelamentos de reservas confirmadas e ainda não podem voltar a aceitar reservas.':
    "Your listings are suspended because of cancelled confirmed bookings and can't take bookings again yet.",
  'Categoria não encontrada ou inactiva.': 'Category not found or inactive.',
  'Esta categoria é de serviços. Escolha uma categoria de equipamentos.':
    'This category is for services. Choose an equipment category.',
  'Este equipamento tem reservas para {0} {1} ao mesmo tempo. A quantidade não pode ficar abaixo disso.':
    "This equipment has bookings for {0} {1} at the same time. The quantity can't go below that.",
  'Entrou uma reserva enquanto alterava a quantidade. Actualize e tente de novo.':
    'A booking came in while you were changing the quantity. Refresh and try again.',
  'Reconciliação concluída.': 'Reconciliation complete.',
  'Instruções de pagamento.': 'Payment instructions.',
  'O motivo da falha é obrigatório.': 'The reason for the failure is required.',
  'A referência M-Pesa tem de ter entre 6 e 40 letras ou algarismos.':
    'The M-Pesa reference must have between 6 and 40 letters or digits.',
  'Um admin não decide sobre o dinheiro de uma reserva em que é cliente ou dono. Peça a outro admin.':
    "An admin doesn't decide on the money of a booking where they are the client or owner. Ask another admin.",
  'Quem recebe este pagamento não o pode libertar, mesmo sendo admin.':
    "Whoever receives this payment can't release it, even as an admin.",
  'Um admin não aprova nem regista um envio para si próprio.':
    "An admin doesn't approve or record a payout to themselves.",
  'Quem confirmou a entrada deste dinheiro não pode aprovar nem registar a saída dele. Peça a outro admin.':
    "Whoever confirmed this money coming in can't approve or record it going out. Ask another admin.",
  'Outro pedido mexeu neste pagamento ao mesmo tempo. Actualize e tente de novo.':
    'Another request changed this payment at the same time. Refresh and try again.',
  'Esta referência M-Pesa já está registada noutro pagamento ou como dinheiro por atribuir.':
    'This M-Pesa reference is already recorded on another payment or as unassigned money.',
  'A cobrança no telemóvel ainda não está ligada. Pague para o número indicado nas instruções e declare a referência.':
    "Charging on the phone isn't switched on yet. Pay to the number in the instructions and enter the reference.",
  'Pagamento não encontrado.': 'Payment not found.',
  'Só o cliente da reserva pode pagar este pagamento.':
    "Only the booking's client can pay this payment.",
  'Este pagamento já não está por pagar.':
    'This payment is no longer waiting to be paid.',
  'A reserva deste pagamento já não está à espera de pagamento.':
    "This payment's booking is no longer waiting for payment.",
  'Já há uma cobrança em curso para este pagamento. Confirme no telemóvel ou espere pelo resultado.':
    'A charge is already under way for this payment. Confirm on your phone or wait for the result.',
  'Pedido de pagamento enviado. Confirme no telemóvel.':
    'Payment request sent. Confirm on your phone.',
  'O valor recebido ({0} MZN) é menor do que o total do pagamento ({1} MZN). Não entra no escrow: registe-o como dinheiro por atribuir, para ser devolvido.':
    "The amount received ({0} MZN) is less than the payment's total ({1} MZN). It doesn't go into escrow: record it as unassigned money, to be returned.",
  'Pagamento confirmado pelo fornecedor e retido no escrow.':
    'Payment confirmed by the provider and held in escrow.',
  'Pagamento confirmado e retido no escrow.':
    'Payment confirmed and held in escrow.',
  'Só pagamentos pendentes podem ser marcados como retidos.':
    'Only pending payments can be marked as held.',
  'Não é possível reter um pagamento com disputa.':
    "A payment with a dispute can't be held.",
  'Comissão da Zuno sobre a retenção do cancelamento.':
    "Zuno's commission on the cancellation amount kept.",
  'Confirmação anulada. O pagamento voltou a estar por pagar e a referência ficou livre.':
    'Confirmation undone. The payment is waiting to be paid again and the reference is free.',
  'Esta confirmação deixou dinheiro em excesso por atribuir. Resolva-o primeiro em dinheiro por atribuir.':
    'This confirmation left extra money unassigned. Sort it out first under unassigned money.',
  'Estorno da entrada confirmada por engano: {0}':
    'Reversal of money confirmed by mistake: {0}',
  'Só se anula a confirmação de um pagamento que ainda está retido.':
    'Only a payment that is still held can have its confirmation undone.',
  'Só se anula uma confirmação feita à mão. Dinheiro confirmado pelo fornecedor devolve-se com um reembolso.':
    'Only a confirmation made by hand can be undone. Money confirmed by the provider is returned with a refund.',
  'Quem confirmou a entrada não a anula. Peça a outro admin.':
    "Whoever confirmed the money coming in can't undo it. Ask another admin.",
  'Este pagamento tem uma disputa aberta. Decide-se na resolução da disputa.':
    "This payment has an open dispute. It's decided when the dispute is resolved.",
  'A reserva deste pagamento já avançou ou foi fechada. A confirmação já não se anula.':
    "This payment's booking has moved on or closed. The confirmation can no longer be undone.",
  'Movimento contabilístico inválido: o valor tem de ser positivo.':
    'Invalid accounting entry: the amount must be positive.',
  'Invariante do ledger violada: a saída excede o valor disponível no escrow deste pagamento.':
    'Ledger rule broken: the outgoing amount is more than this payment has in escrow.',
  'Só quem fez a reserva pode declarar este pagamento.':
    'Only the person who made the booking can declare this payment.',
  'Pagamento declarado. A reserva fica à espera de ser confirmada no extracto.':
    'Payment declared. The booking waits to be confirmed against the statement.',
  'Pagamentos por confirmar obtidos com sucesso.':
    'Payments to confirm loaded.',
  'Só se declara um pagamento que ainda não foi confirmado.':
    "Only a payment that hasn't been confirmed yet can be declared.",
  'Já pode entregar o equipamento.': 'You can hand over the equipment now.',
  'Não entregue o equipamento até o pagamento ser confirmado.':
    "Don't hand over the equipment until the payment is confirmed.",
  'Já pode começar o serviço.': 'You can start the service now.',
  'Não comece o serviço até o pagamento ser confirmado.':
    "Don't start the service until the payment is confirmed.",
  'A estadia está garantida: prepare a casa para a entrada.':
    'The stay is secured: get the house ready for check-in.',
  'Não entregue as chaves até o pagamento ser confirmado.':
    "Don't hand over the keys until the payment is confirmed.",
  'Confirme ou recuse a visita na app.':
    'Confirm or decline the visit in the app.',
  'A visita ainda não está paga: não a confirme por agora.':
    "The visit isn't paid yet: don't confirm it for now.",
  'o depósito': 'the deposit',
  'o valor do depósito': 'the deposit amount',
  'Taxa de visita paga': 'Visit fee paid',
  'A taxa da visita a "{0}" foi paga. O dono vai confirmar o dia e a hora.':
    'The fee for the visit to "{0}" is paid. The owner will confirm the day and time.',
  '🏠 Pedido de visita': '🏠 Visit request',
  'Tem um pedido de visita pago para "{0}". {1}':
    'You have a paid visit request for "{0}". {1}',
  'Pagamento confirmado': 'Payment confirmed',
  'O seu pagamento de "{0}" foi confirmado e fica guardado até confirmar que correu tudo bem.':
    'Your payment for "{0}" is confirmed and is held until you confirm everything went well.',
  'O pagamento de "{0}" foi confirmado. {1}':
    'The payment for "{0}" is confirmed. {1}',
  'Pagamento por confirmar': 'Payment to be confirmed',
  'A confirmação do pagamento de "{0}" foi anulada. A reserva volta a estar por pagar.':
    'The confirmation of the payment for "{0}" was undone. The booking is waiting to be paid again.',
  'A confirmação do pagamento de "{0}" foi anulada. {1}':
    'The confirmation of the payment for "{0}" was undone. {1}',
  'Pagamento libertado': 'Payment released',
  'O pagamento de "{0}" foi libertado. O envio para o seu M-Pesa está a ser processado.':
    'The payment for "{0}" was released. The transfer to your M-Pesa is being processed.',
  'O prazo para confirmar ou reportar um problema em "{0}" terminou, e o pagamento foi libertado ao dono.':
    'The time to confirm or report a problem with "{0}" is over, and the payment was released to the owner.',
  'Pagamento não concluído': 'Payment not completed',
  'O pagamento de "{0}" não foi concluído: {1} Pode tentar outra vez na reserva.':
    'The payment for "{0}" wasn\'t completed: {1} You can try again in the booking.',
  'Confirme ou reporte um problema': 'Confirm or report a problem',
  'Se não confirmar a recepção nem reportar um problema em "{0}" até {1}, o pagamento é libertado ao dono.':
    'If you don\'t confirm receipt or report a problem with "{0}" by {1}, the payment is released to the owner.',
  '💰 Pagamento por confirmar': '💰 Payment to confirm',
  'Um cliente diz que enviou {0} para o M-Pesa da Zuno (código {1}). Confirme no extracto.':
    "A client says they sent {0} to Zuno's M-Pesa (code {1}). Check it on the statement.",
  'Dinheiro enviado': 'Money sent',
  'Enviámos {0} de {1} para o seu M-Pesa{2}.':
    'We sent {0} of {1} to your M-Pesa{2}.',
  ' (referência {0})': ' (reference {0})',
  'Não conseguimos enviar o seu dinheiro': "We couldn't send your money",
  'O envio de {0} de {1} falhou. Confirme o seu número de recebimento M-Pesa no perfil.':
    'Sending {0} of {1} failed. Check your M-Pesa payout number in your profile.',
  'Não tem permissão para iniciar o pagamento desta reserva.':
    "You don't have permission to start the payment for this booking.",
  'Pagamento iniciado com sucesso.': 'Payment started.',
  'Não tem permissão para iniciar o pagamento desta estadia.':
    "You don't have permission to start the payment for this stay.",
  'Só estadias confirmadas pelo dono podem ter o pagamento iniciado.':
    'Only stays the owner confirmed can have their payment started.',
  'Não é possível iniciar o pagamento de uma estadia com disputa.':
    "The payment of a stay with a dispute can't be started.",
  'Já existe um pagamento para esta estadia.':
    'This stay already has a payment.',
  'Pagamentos obtidos com sucesso.': 'Payments loaded.',
  'Não tem permissão para ver este pagamento.':
    "You don't have permission to see this payment.",
  'Pagamento obtido com sucesso.': 'Payment loaded.',
  'Não tem permissão para marcar este pagamento como retido.':
    "You don't have permission to mark this payment as held.",
  'Pagamento marcado como retido com sucesso.': 'Payment marked as held.',
  'Só o cliente que fez a reserva ou um administrador pode libertar o pagamento.':
    'Only the client who made the booking or an administrator can release the payment.',
  'Pagamento libertado com sucesso.': 'Payment released.',
  'Não tem permissão para reembolsar este pagamento.':
    "You don't have permission to refund this payment.",
  'Pagamento sem reserva associada.': 'Payment with no booking.',
  'Pagamento reembolsado com sucesso.': 'Payment refunded.',
  'Pagamento anulado. O dinheiro não chegou a entrar, por isso não há nada a devolver.':
    "Payment voided. The money never came in, so there's nothing to return.",
  'Só reservas confirmadas podem ter o pagamento iniciado.':
    'Only confirmed bookings can have their payment started.',
  'Não é possível iniciar o pagamento de uma reserva com disputa.':
    "The payment of a booking with a dispute can't be started.",
  'Já existe um pagamento para esta reserva.':
    'This booking already has a payment.',
  'Não é possível reter o pagamento de uma reserva cancelada.':
    "The payment of a cancelled booking can't be held.",
  'Só pagamentos retidos podem ser libertados.':
    'Only held payments can be released.',
  'Não é possível libertar um pagamento com disputa.':
    "A payment with a dispute can't be released.",
  'A taxa de uma visita não se liberta ao dono. Fica para a Zuno quando a visita acontece.':
    "A visit's fee isn't released to the owner. It stays with Zuno when the visit happens.",
  'O estado actual da estadia não permite libertar o pagamento.':
    "The stay's current state doesn't allow releasing the payment.",
  'O estado actual da reserva não permite libertar o pagamento.':
    "The booking's current state doesn't allow releasing the payment.",
  'O estado actual da reserva de serviço não permite libertar o pagamento.':
    "The service booking's current state doesn't allow releasing the payment.",
  'Aluguer libertado ao fornecedor após a confirmação da entrega.':
    'Rental released to the supplier after the delivery was confirmed.',
  'Comissão da Zuno retida na libertação do pagamento.':
    "Zuno's commission kept when the payment was released.",
  'Só pagamentos pendentes ou retidos podem ser reembolsados.':
    'Only pending or held payments can be refunded.',
  'Este pagamento tem uma disputa aberta. O reembolso decide-se na resolução da disputa.':
    'This payment has an open dispute. The refund is decided when the dispute is resolved.',
  'Reembolso total ao cliente.': 'Full refund to the client.',
  'Reserva cancelada por reembolso do pagamento.':
    'Booking cancelled because the payment was refunded.',
  'Visita cancelada por reembolso da taxa.':
    'Visit cancelled because the fee was refunded.',
  'Não foi possível gerar um número de recibo único.':
    "A unique receipt number couldn't be generated.",
  'Pagamentos simulados não estão disponíveis neste ambiente.':
    "Simulated payments aren't available in this environment.",
  'Só o cliente pode pagar esta reserva.':
    'Only the client can pay for this booking.',
  'Esta reserva já não está por pagar.':
    'This booking is no longer waiting to be paid.',
  'Visita não encontrada.': 'Visit not found.',
  'Só o cliente pode pagar esta visita.':
    'Only the client can pay for this visit.',
  'Esta visita já não está por pagar.':
    'This visit is no longer waiting to be paid.',
  'Só a taxa retida de uma visita pode ficar para a Zuno.':
    "Only a visit's held fee can stay with Zuno.",
  'Pagamento M-Pesa simulado com sucesso. Valor retido no cofre.':
    'Simulated M-Pesa payment done. Amount held in the vault.',
  'Outro pedido mexeu neste envio ao mesmo tempo. Actualize e tente de novo.':
    'Another request changed this payout at the same time. Refresh and try again.',
  'Envio não encontrado.': 'Payout not found.',
  'Só envios pendentes podem ser aprovados.':
    'Only pending payouts can be approved.',
  'Este envio já foi aprovado.': 'This payout has already been approved.',
  'Envio aprovado e entregue ao fornecedor de pagamentos.':
    'Payout approved and handed to the payment provider.',
  'Envio aprovado. Registe-o depois de fazer a transferência.':
    'Payout approved. Record it after you make the transfer.',
  'O fornecedor de pagamentos confirma agora o envio que tinha falhado. O envio ficou registado e não precisa de ser repetido.':
    "The payment provider now confirms the transfer that had failed. The payout is recorded and doesn't need to be repeated.",
  'Esta referência M-Pesa já está registada noutro envio.':
    'This M-Pesa reference is already recorded on another payout.',
  'Este envio está a ser feito pelo fornecedor de pagamentos. Espere pelo resultado antes de mexer nele.':
    'The payment provider is sending this payout. Wait for the result before changing it.',
  'Envios obtidos com sucesso.': 'Payouts loaded.',
  'Envio registado como feito.': 'Payout recorded as sent.',
  'Só envios pendentes podem ser registados como feitos.':
    'Only pending payouts can be recorded as sent.',
  'O destinatário não tem número de recebimento. Indique o número para onde enviou.':
    'The recipient has no payout number. Enter the number you sent to.',
  'Só envios pendentes podem ser marcados como falhados.':
    'Only pending payouts can be marked as failed.',
  'Envio marcado como falhado.': 'Payout marked as failed.',
  'Só envios falhados podem voltar para a fila.':
    'Only failed payouts can go back in the queue.',
  'O envio voltou para a fila.': 'The payout is back in the queue.',
  'Este fornecedor de pagamentos não está ligado.':
    "This payment provider isn't connected.",
  'Aviso recusado.': 'Notice refused.',
  'Aviso inválido: {0}': 'Invalid notice: {0}',
  'Aviso já recebido.': 'Notice already received.',
  'Aviso recebido.': 'Notice received.',
  'Outro pedido registou este dinheiro ao mesmo tempo.':
    'Another request recorded this money at the same time.',
  'Registo de dinheiro por atribuir não encontrado.':
    'Unassigned money record not found.',
  'Outro pedido mexeu neste dinheiro ao mesmo tempo. Actualize e tente de novo.':
    'Another request changed this money at the same time. Refresh and try again.',
  'Esta referência M-Pesa já está registada, num pagamento ou como dinheiro por atribuir.':
    'This M-Pesa reference is already recorded, on a payment or as unassigned money.',
  'Dinheiro registado como por atribuir. Tem de ser devolvido a quem pagou.':
    'Money recorded as unassigned. It must be returned to whoever paid.',
  'Dinheiro por atribuir obtido com sucesso.': 'Unassigned money loaded.',
  'Devolução registada.': 'Return recorded.',
  'Esta referência M-Pesa já está registada noutra transferência de saída.':
    'This M-Pesa reference is already recorded on another outgoing transfer.',
  'O envio automático ainda não está ligado. Devolva por M-Pesa e registe a referência.':
    "Automatic sending isn't switched on yet. Return it by M-Pesa and record the reference.",
  'Não se sabe de que número veio este dinheiro. Devolva à mão e registe a referência.':
    "It's not known which number this money came from. Return it by hand and record the reference.",
  'Dinheiro devolvido.': 'Money returned.',
  'Devolução pedida ao fornecedor de pagamentos. O resultado chega em breve.':
    'Return requested from the payment provider. The result will arrive shortly.',
  'Este dinheiro já foi devolvido.': 'This money has already been returned.',
  'A devolução deste dinheiro já está em curso no fornecedor de pagamentos.':
    "This money's return is already under way at the payment provider.",
  'A reserva expirou porque não foi paga dentro do prazo.':
    "The booking expired because it wasn't paid in time.",
  'A reserva expirou porque o pagamento declarado não foi confirmado a tempo.':
    "The booking expired because the declared payment wasn't confirmed in time.",
  'A hora tem de estar no formato HH:mm (ex.: 14:00).':
    'The time must be in HH:mm format (e.g. 14:00).',
  'O modo {0} exige {1}.': 'The {0} mode requires {1}.',
  'Imóvel não encontrado.': 'Property not found.',
  'Alterações guardadas. Como mudou o que tinha sido aprovado, o imóvel volta à revisão antes de ficar público.':
    "Changes saved. Since you changed what had been approved, the property goes back to review before it's public.",
  'Alterações guardadas. O imóvel foi enviado de novo para revisão.':
    'Changes saved. The property was sent back for review.',
  'Imóvel criado. Aguarda a aprovação do administrador.':
    "Property created. It's waiting for an administrator's approval.",
  'Imóveis obtidos com sucesso.': 'Properties loaded.',
  'Imóvel obtido com sucesso.': 'Property loaded.',
  'Disponibilidade obtida com sucesso.': 'Availability loaded.',
  'Imóveis pendentes de revisão obtidos com sucesso.':
    'Properties waiting for review loaded.',
  'Não tem permissão para editar este imóvel.':
    "You don't have permission to edit this property.",
  'Imóvel actualizado com sucesso.': 'Property updated.',
  'Não tem permissão para alterar este imóvel.':
    "You don't have permission to change this property.",
  'Só um imóvel activo, pausado ou arrendado muda de disponibilidade.':
    'Only an active, paused or rented property can change its availability.',
  'Imóvel disponível na pesquisa.': 'Property is showing in search.',
  'Imóvel pausado. Deixa de aparecer na pesquisa.':
    'Property paused. It no longer shows in search.',
  'Não tem permissão para remover este imóvel.':
    "You don't have permission to remove this property.",
  'Este imóvel tem estadias pedidas ou por terminar. Pause-o para não receber mais pedidos e remova-o quando elas acabarem.':
    "This property has stays requested or not yet finished. Pause it to stop new requests and remove it when they're over.",
  'Entrou um pedido de estadia enquanto removia o imóvel. Actualize e tente de novo.':
    'A stay request came in while you were removing the property. Refresh and try again.',
  'Imóvel removido com sucesso.': 'Property removed.',
  'Só se aprova um imóvel em revisão ou rejeitado.':
    'Only a property under review or rejected can be approved.',
  '✅ Imóvel aprovado': '✅ Property approved',
  '"{0}" foi aprovado.': '"{0}" was approved.',
  'Imóvel aprovado com sucesso.': 'Property approved.',
  'Este imóvel já foi rejeitado.': 'This property was already rejected.',
  'Imóvel rejeitado': 'Property rejected',
  'Imóvel rejeitado. Motivo: {0}': 'Property rejected. Reason: {0}',
  'Imóvel rejeitado.': 'Property rejected.',
  'Para filtrar por preço indique mode=SHORT_STAY (preço por noite) ou mode=LONG_TERM (renda mensal).':
    'To filter by price, give mode=SHORT_STAY (price per night) or mode=LONG_TERM (monthly rent).',
  'As datas de entrada e saída só servem para procurar estadias (mode=SHORT_STAY).':
    'Check-in and check-out dates only work when looking for stays (mode=SHORT_STAY).',
  'checkIn e checkOut têm de ser enviados juntos.':
    'checkIn and checkOut must be sent together.',
  '`to` tem de ser depois de `from`.': '`to` must be after `from`.',
  'O calendário mostra no máximo {0} dias de cada vez.':
    'The calendar shows at most {0} days at a time.',
  ' Como as fotos mudaram, o imóvel volta à revisão antes de ficar público.':
    " Since the photos changed, the property goes back to review before it's public.",
  'Máximo de {0} fotos por envio. Faça envios separados para mais.':
    'At most {0} photos per upload. Upload more separately.',
  'Não tem permissão para adicionar fotos a este imóvel.':
    "You don't have permission to add photos to this property.",
  'Só pode adicionar mais {0} foto(s). O imóvel já tem {1}.':
    'You can add only {0} more photo(s). The property already has {1}.',
  'Limite máximo de {0} fotos por imóvel atingido.':
    'This property already has the most photos allowed ({0}).',
  'Foto removida. O imóvel foi enviado de novo para revisão.':
    'Photo removed. The property was sent back for review.',
  'Já enviou uma avaliação para esta reserva.':
    "You've already sent a review for this booking.",
  'Esta reserva foi cancelada e o valor foi todo devolvido, por isso não há o que avaliar.':
    "This booking was cancelled and fully refunded, so there's nothing to review.",
  'Avaliação não encontrada.': 'Review not found.',
  'Só quem foi avaliado pode responder a esta avaliação.':
    'Only the person reviewed can reply to this review.',
  '💬 Responderam à sua avaliação': '💬 Someone replied to your review',
  'Resposta publicada.': 'Reply posted.',
  'Nova avaliação recebida': 'New review received',
  '{0} {1} estrelas.': '{0} {1} stars.',
  'Só é possível avaliar reservas concluídas ou canceladas.':
    'Only completed or cancelled bookings can be reviewed.',
  'Avaliação enviada.': 'Review sent.',
  'Só é possível avaliar estadias concluídas ou canceladas.':
    'Only completed or cancelled stays can be reviewed.',
  'Serviço não encontrado.': 'Service not found.',
  'As suas avaliações obtidas com sucesso.': 'Your reviews loaded.',
  'Só é possível avaliar uma reserva que chegou a ser paga.':
    'Only a booking that was paid can be reviewed.',
  'Não tem permissão para avaliar esta reserva.':
    "You don't have permission to review this booking.",
  'Só o cliente pode submeter uma avaliação com o papel CLIENT.':
    'Only the client can send a review with the CLIENT role.',
  'Só o proprietário pode submeter uma avaliação com o papel OWNER.':
    'Only the owner can send a review with the OWNER role.',
  'Não participa nesta reserva.': "You're not part of this booking.",
  'A reserva ainda não está concluída ou cancelada.':
    "The booking isn't completed or cancelled yet.",
  'A reserva não chegou a ser paga.': 'The booking was never paid.',
  'Já avaliou esta reserva.': "You've already reviewed this booking.",
  'Avaliações obtidas com sucesso.': 'Reviews loaded.',
  '⚡ Pedido de serviço urgente': '⚡ Urgent service request',
  'Novo pedido de serviço': 'New service request',
  '{0} pediu "{1}". Envie um orçamento.': '{0} asked for "{1}". Send a quote.',
  'Recebeu um orçamento': 'You received a quote',
  '{0} pede MZN {1} por "{2}".': '{0} asks MZN {1} for "{2}".',
  'Orçamento aceite': 'Quote accepted',
  '{0} aceitou o seu orçamento de "{1}". Pode começar assim que o pagamento for confirmado.':
    '{0} accepted your quote for "{1}". You can start as soon as the payment is confirmed.',
  'Serviço iniciado': 'Service started',
  '{0} começou "{1}".': '{0} started "{1}".',
  'Serviço concluído': 'Service completed',
  '{0} deu "{1}" por concluído. Confirme e liberte o pagamento, ou abra uma disputa se algo correu mal. Sem resposta em {2} dias, o pagamento é libertado.':
    '{0} marked "{1}" as done. Confirm and release the payment, or open a dispute if something went wrong. With no answer in {2} days, the payment is released.',
  'Reserva cancelada': 'Booking cancelled',
  '{0} cancelou "{1}". Se já tinha pago, o valor vai ser devolvido.':
    '{0} cancelled "{1}". If you had already paid, the amount will be refunded.',
  'A reserva de "{0}" foi cancelada. Se já tinha pago, o valor vai ser devolvido.':
    'The booking of "{0}" was cancelled. If you had already paid, the amount will be refunded.',
  '{0} cancelou a reserva de "{1}".': '{0} cancelled the booking of "{1}".',
  'A reserva de "{0}" foi cancelada.': 'The booking of "{0}" was cancelled.',
  'A reserva de "{0}" expirou porque o pagamento não foi feito a tempo.':
    'The booking of "{0}" expired because it wasn\'t paid in time.',
  'A reserva de "{0}" de {1} expirou sem pagamento confirmado.':
    'The booking of "{0}" by {1} expired without a confirmed payment.',
  'Só o fornecedor da reserva a pode iniciar.':
    "Only the booking's supplier can start it.",
  'Execução iniciada com sucesso.': 'Work started.',
  'Só o fornecedor da reserva a pode concluir.':
    "Only the booking's supplier can complete it.",
  'Trabalho concluído. O cliente tem agora de confirmar e libertar o pagamento.':
    'Work completed. The client now has to confirm and release the payment.',
  'Reserva cancelada. O valor pago vai ser devolvido ao cliente.':
    'Booking cancelled. The amount paid will be refunded to the client.',
  'Só reservas pendentes podem ser iniciadas.':
    'Only pending bookings can be started.',
  'Só pode começar com o pagamento confirmado.':
    'You can only start once the payment is confirmed.',
  'Só reservas em curso podem ser concluídas.':
    'Only bookings under way can be completed.',
  'Reembolso total por cancelamento do serviço.':
    'Full refund for the cancelled service.',
  'Cancelamento de serviço já pago.': 'Cancellation of a service already paid.',
  'Só se cancela uma reserva por iniciar ou em execução. Depois de concluída, o caminho é a disputa.':
    'Only a booking not started or under way can be cancelled. Once completed, the way is a dispute.',
  'O pagamento desta reserva já foi libertado ou devolvido, por isso já não há nada a cancelar.':
    "This booking's payment was already released or refunded, so there's nothing left to cancel.",
  'O serviço já começou e a reserva já não pode ser cancelada. Se houve um problema, abra uma disputa.':
    'The service has started and the booking can no longer be cancelled. If there was a problem, open a dispute.',
  'Não tem permissão para adicionar fotos a este serviço.':
    "You don't have permission to add photos to this service.",
  'Limite máximo de {0} fotos por serviço atingido.':
    'This service already has the most photos allowed ({0}).',
  'Só pode adicionar mais {0} foto(s). O serviço já tem {1}.':
    'You can add only {0} more photo(s). The service already has {1}.',
  'O pedido ou o orçamento mudou enquanto o pedido era tratado. Actualize e tente de novo.':
    'The request or the quote changed while the request was being handled. Refresh and try again.',
  'Pedido não encontrado.': 'Request not found.',
  'Só o fornecedor do serviço pode enviar orçamento para este pedido.':
    "Only the service's supplier can quote for this request.",
  'Só pedidos abertos ou com orçamentos aceitam novos orçamentos.':
    'Only open or quoted requests take new quotes.',
  'Este pedido já expirou.': 'This request has expired.',
  'A data de expiração tem de estar no futuro.':
    'The expiry date must be in the future.',
  'Orçamento enviado com sucesso.': 'Quote sent.',
  'Orçamentos recebidos obtidos com sucesso.': 'Received quotes loaded.',
  'Orçamentos enviados obtidos com sucesso.': 'Sent quotes loaded.',
  'Orçamento não encontrado.': 'Quote not found.',
  'Só o cliente do pedido pode aceitar este orçamento.':
    "Only the request's client can accept this quote.",
  'Orçamento aceite. A reserva fica à espera do pagamento por M-Pesa.':
    'Quote accepted. The booking waits for payment by M-Pesa.',
  'Só o cliente do pedido pode recusar este orçamento.':
    "Only the request's client can decline this quote.",
  'Só orçamentos pendentes podem ser recusados.':
    'Only pending quotes can be declined.',
  'Orçamento recusado.': 'Quote declined.',
  'Só o fornecedor que enviou este orçamento o pode retirar.':
    'Only the supplier who sent this quote can withdraw it.',
  'Só orçamentos pendentes podem ser retirados.':
    'Only pending quotes can be withdrawn.',
  'Orçamento retirado.': 'Quote withdrawn.',
  'Já tem um orçamento pendente para este pedido.':
    'You already have a pending quote for this request.',
  'Só orçamentos pendentes podem ser aceites.':
    'Only pending quotes can be accepted.',
  'Este orçamento já expirou.': 'This quote has expired.',
  'Só pedidos abertos ou com orçamentos podem ter orçamentos aceites.':
    'Only open or quoted requests can have quotes accepted.',
  'O orçamento já não está disponível para aceitação.':
    'The quote can no longer be accepted.',
  'O pedido já não está disponível para aceitar orçamentos.':
    'The request no longer takes quotes.',
  'Este serviço já não está a aceitar trabalhos.':
    'This service is no longer taking work.',
  'O serviço não aceita pedidos urgentes: não envie o acréscimo.':
    "The service doesn't take urgent requests: don't send the surcharge.",
  'O serviço não tem percentagem de urgência definida.':
    'The service has no urgency percentage set.',
  'urgentSurcharge é obrigatório quando o pedido é urgente.':
    'urgentSurcharge is required when the request is urgent.',
  'urgentSurcharge inválido. Esperado: {0}, recebido: {1}.':
    'Invalid urgentSurcharge. Expected: {0}, received: {1}.',
  'totalAmount inválido. Esperado: {0}, recebido: {1}.':
    'Invalid totalAmount. Expected: {0}, received: {1}.',
  'urgentSurcharge só pode ser definido se o pedido for urgente.':
    'urgentSurcharge can only be set if the request is urgent.',
  'Pedido não urgente: totalAmount tem de ser igual a amount.':
    "Request isn't urgent: totalAmount must equal amount.",
  'Este serviço não está disponível para pedidos.':
    "This service isn't available for requests.",
  'Não pode pedir o seu próprio serviço.':
    "You can't request your own service.",
  'Este serviço não aceita pedidos urgentes.':
    "This service doesn't take urgent requests.",
  'Pedido de serviço criado com sucesso.': 'Service request created.',
  'Pedidos obtidos com sucesso.': 'Requests loaded.',
  'Pedidos recebidos obtidos com sucesso.': 'Received requests loaded.',
  'Não tem permissão para ver este pedido.':
    "You don't have permission to see this request.",
  'Pedido obtido com sucesso.': 'Request loaded.',
  'Só o cliente do pedido o pode cancelar.':
    "Only the request's client can cancel it.",
  'Só pedidos abertos ou com orçamentos podem ser cancelados.':
    'Only open or quoted requests can be cancelled.',
  'O pedido mudou de estado enquanto era cancelado. Actualize e tente de novo.':
    'The request changed while it was being cancelled. Refresh and try again.',
  'Pedido cancelado com sucesso.': 'Request cancelled.',
  'Serviço actualizado com sucesso.': 'Service updated.',
  'Este serviço tem reservas em curso. Pause o anúncio para não receber mais pedidos e remova-o quando elas terminarem.':
    "This service has bookings under way. Pause the listing to stop new requests and remove it when they're over.",
  'Esta categoria não está marcada para serviços.':
    "This category isn't set up for services.",
  'O preço por hora requer estimatedHours.':
    'Hourly pricing requires estimatedHours.',
  'urgentSurcharge é obrigatório se acceptsUrgent=true.':
    'urgentSurcharge is required if acceptsUrgent=true.',
  'urgentSurcharge só pode ser definido se acceptsUrgent=true.':
    'urgentSurcharge can only be set if acceptsUrgent=true.',
  'Serviço criado e publicado com sucesso.': 'Service created and published.',
  'Serviço criado. Aguarda a aprovação do administrador.':
    "Service created. It's waiting for an administrator's approval.",
  'Serviços obtidos com sucesso.': 'Services loaded.',
  'Serviço obtido com sucesso.': 'Service loaded.',
  'Serviços pendentes de revisão obtidos com sucesso.':
    'Services waiting for review loaded.',
  'Este serviço já está activo.': 'This service is already active.',
  'Não é possível aprovar um serviço removido.':
    "A removed service can't be approved.",
  'Serviço aprovado': 'Service approved',
  'Serviço aprovado com sucesso.': 'Service approved.',
  'Este serviço já foi rejeitado.': 'This service was already rejected.',
  'Não é possível rejeitar um serviço removido.':
    "A removed service can't be rejected.",
  'Serviço rejeitado. Motivo: {0}': 'Service rejected. Reason: {0}',
  'Serviço rejeitado.': 'Service rejected.',
  'Não tem permissão para alterar este serviço.':
    "You don't have permission to change this service.",
  'Só serviços activos podem ter a disponibilidade alterada.':
    'Only active services can have their availability changed.',
  'Serviço marcado como disponível.': 'Service marked as available.',
  'Serviço marcado como indisponível.': 'Service marked as unavailable.',
  'Não tem permissão para editar este serviço.':
    "You don't have permission to edit this service.",
  'Não tem permissão para remover este serviço.':
    "You don't have permission to remove this service.",
  'Entrou uma reserva enquanto removia o serviço. Actualize e tente de novo.':
    'A booking came in while you were removing the service. Refresh and try again.',
  'Serviço removido com sucesso.': 'Service removed.',
  'Os seus anúncios estão suspensos por cancelamentos de reservas e ainda não podem voltar a aceitar pedidos.':
    "Your listings are suspended because of cancelled bookings and can't take requests again yet.",
  'Não consigo entrar na casa': "I can't get into the house",
  'Sem água ou fuga de água': 'No water, or a water leak',
  'Sem luz': 'No electricity',
  'Problema de segurança': 'Safety problem',
  'Avaria na casa': 'Something broken in the house',
  'Problema de saúde': 'Health problem',
  'Outra emergência': 'Other emergency',
  'Só o hóspede pode enviar uma emergência desta estadia.':
    'Only the guest can send an emergency for this stay.',
  'O botão de emergência só funciona durante a estadia.':
    'The emergency button only works during the stay.',
  'Esta emergência já foi enviada.': 'This emergency was already sent.',
  '🚨 Emergência na sua casa': '🚨 Emergency at your house',
  '{0} em "{1}": {2}.{3}': '{0} at "{1}": {2}.{3}',
  '🚨 Emergência numa estadia': '🚨 Emergency during a stay',
  '{0} em "{1}": {2}.': '{0} at "{1}": {2}.',
  'Emergência enviada ao dono e à equipa Zuno.':
    'Emergency sent to the owner and the Zuno team.',
  'Emergências por resolver.': 'Unresolved emergencies.',
  'Emergência não encontrada.': 'Emergency not found.',
  'Só o dono da casa ou a equipa Zuno podem resolver esta emergência.':
    "Only the house's owner or the Zuno team can resolve this emergency.",
  'Emergência marcada como resolvida.': 'Emergency marked as resolved.',
  'A estadia mudou de estado enquanto o pedido era tratado. Actualize e tente de novo.':
    'The stay changed while the request was being handled. Refresh and try again.',
  'Algumas dessas noites já estão reservadas.':
    'Some of those nights are already booked.',
  'O dono confirmou outro pedido para estas noites.':
    'The owner confirmed another request for these nights.',
  'O dono não respondeu ao pedido a tempo.':
    "The owner didn't answer the request in time.",
  'Orçamento calculado com sucesso.': 'Quote worked out.',
  'Outro pedido para este imóvel entrou ao mesmo tempo. Tente de novo.':
    'Another request for this property came in at the same time. Try again.',
  '🏠 Novo pedido de estadia': '🏠 New stay request',
  '{0} quer ficar em "{1}" {2} noite(s). Tem até {3} para responder.':
    '{0} wants to stay at "{1}" for {2} night(s). You have until {3} to answer.',
  'Pedido de estadia enviado. O dono tem 24 horas para responder.':
    'Stay request sent. The owner has 24 hours to answer.',
  'Estadias obtidas com sucesso.': 'Stays loaded.',
  'Estadias dos seus imóveis obtidas com sucesso.':
    'Stays at your properties loaded.',
  'Não tem permissão para ver esta estadia.':
    "You don't have permission to see this stay.",
  'Estadia obtida com sucesso.': 'Stay loaded.',
  'Só pedidos pendentes podem ser confirmados.':
    'Only pending requests can be confirmed.',
  '✅ Estadia confirmada': '✅ Stay confirmed',
  '{0} confirmou a sua estadia em "{1}". Pague até {2} para a garantir.':
    '{0} confirmed your stay at "{1}". Pay by {2} to secure it.',
  'Pedido de estadia recusado': 'Stay request declined',
  'As noites que pediu em "{0}" já foram reservadas.':
    'The nights you asked for at "{0}" have already been booked.',
  'Estadia confirmada. O cliente já pode pagar.':
    'Stay confirmed. The client can pay now.',
  'Só pedidos pendentes podem ser recusados.':
    'Only pending requests can be declined.',
  '{0} recusou o seu pedido para "{1}".':
    '{0} declined your request for "{1}".',
  'Pedido recusado.': 'Request declined.',
  'Não tem permissão para cancelar esta estadia.':
    "You don't have permission to cancel this stay.",
  '❌ Estadia cancelada': '❌ Stay cancelled',
  '{0} cancelou a estadia em "{1}".': '{0} cancelled the stay at "{1}".',
  'A sua estadia em "{0}" foi cancelada.': 'Your stay at "{0}" was cancelled.',
  'Estadia cancelada com sucesso.': 'Stay cancelled.',
  'Só se conclui uma estadia a decorrer (com as chaves entregues).':
    'Only a stay under way (keys handed over) can be completed.',
  'Saída confirmada e estadia concluída.':
    'Check-out confirmed and stay completed.',
  'Só o hóspede pode terminar a estadia mais cedo.':
    'Only the guest can end the stay early.',
  'Só se sai mais cedo de uma estadia a decorrer (com as chaves entregues).':
    'Only a stay under way (keys handed over) can be left early.',
  'A estadia já chegou ao fim: falta o dono confirmar a saída.':
    'The stay has already ended: the owner still has to confirm the check-out.',
  '🚪 Saída antecipada': '🚪 Early check-out',
  '{0} saiu mais cedo de "{1}". Confirme que a casa ficou em ordem para devolver a caução.':
    '{0} left "{1}" early. Confirm the house is in order so the deposit can be returned.',
  'Saída registada. O dono vai confirmar que a casa ficou em ordem.':
    'Check-out recorded. The owner will confirm the house is in order.',
  'Este imóvel não está disponível para estadias.':
    "This property isn't available for stays.",
  'Este imóvel não aceita estadias curtas.':
    "This property doesn't take short stays.",
  'Não pode reservar uma estadia no seu próprio imóvel.':
    "You can't book a stay at your own property.",
  'Este imóvel exige pelo menos {0} noite(s).':
    'This property requires at least {0} night(s).',
  'Este imóvel recebe no máximo {0} hóspede(s).':
    'This property takes at most {0} guest(s).',
  'A hora de entrada desse dia ({0}) já passou.':
    "That day's check-in time ({0}) has already passed.",
  'Tem {0} pedidos de estadia em aberto. Espere pela resposta, pague ou cancele algum antes de fazer outro.':
    'You have {0} open stay requests. Wait for an answer, pay or cancel one before making another.',
  'Já tem um pedido para este imóvel nessas noites.':
    'You already have a request for this property on those nights.',
  'Não é possível confirmar uma estadia num imóvel que já não está disponível.':
    "A stay at a property that's no longer available can't be confirmed.",
  'Só estadias pendentes ou confirmadas podem ser canceladas.':
    'Only pending or confirmed stays can be cancelled.',
  'Cancelamento de estadia confirmada.': 'Confirmed stay cancelled.',
  'A hora de entrada já passou e a estadia já não pode ser cancelada. Se houve um problema com a casa ou as chaves, abra uma disputa.':
    'The check-in time has passed and the stay can no longer be cancelled. If there was a problem with the house or the keys, open a dispute.',
  'Compensação ao dono por cancelamento tardio do cliente.':
    "Compensation to the owner for the client's late cancellation.",
  'Reembolso de cancelamento tardio (retenção de {0}% das noites).':
    'Refund for a late cancellation ({0}% of the nights kept).',
  'Reembolso total por cancelamento da estadia.':
    'Full refund for the cancelled stay.',
  'Caução devolvida ao cliente depois de o dono confirmar a saída.':
    'Deposit returned to the client after the owner confirmed the check-out.',
  'Caução devolvida ao cliente: a janela de reclamação fechou.':
    'Deposit returned to the client: the time to claim it is over.',
  'Estadia expirada': 'Stay expired',
  'O dono de "{0}" não respondeu a tempo e o pedido expirou.':
    'The owner of "{0}" didn\'t answer in time and the request expired.',
  'Não foi possível confirmar o pagamento da estadia em "{0}" e ela expirou. Se pagou, contacte o suporte com a referência M-Pesa.':
    'The payment for the stay at "{0}" couldn\'t be confirmed and the stay expired. If you paid, contact support with the M-Pesa reference.',
  'A sua estadia em "{0}" expirou porque o pagamento não foi feito a tempo.':
    'Your stay at "{0}" expired because it wasn\'t paid in time.',
  '🏠 A sua estadia é amanhã': '🏠 Your stay is tomorrow',
  'A entrada em "{0}" é {1}. Quando receber as chaves, confirme na app.':
    'Check-in at "{0}" is {1}. When you get the keys, confirm it in the app.',
  '🏠 Hóspede amanhã': '🏠 Guest arriving tomorrow',
  'A entrada em "{0}" é {1}. Prepare a casa e as chaves.':
    'Check-in at "{0}" is {1}. Get the house and the keys ready.',
  'A hora de entrada já passou. Este pedido já não pode ser confirmado.':
    'The check-in time has passed. This request can no longer be confirmed.',
  'Só o dono do imóvel pode {0} esta estadia.':
    "Only the property's owner can {0} this stay.",
  '🎉 Estadia concluída': '🎉 Stay completed',
  'A sua estadia em "{0}" foi concluída e a caução, se houver, vai ser devolvida. Deixe a sua avaliação!':
    'Your stay at "{0}" is complete and the deposit, if any, will be returned. Leave your review!',
  'O dia de entrada não pode ser no passado.':
    "The check-in day can't be in the past.",
  'O dia de saída tem de ser depois do dia de entrada.':
    'The check-out day must be after the check-in day.',
  'Uma estadia não pode ter mais de {0} noites.':
    "A stay can't be longer than {0} nights.",
  'Conta não encontrada.': 'Account not found.',
  'Uma conta de administrador é removida pela equipa da Zuno, não pela app.':
    'An administrator account is removed by the Zuno team, not through the app.',
  'Ainda tem coisas em curso. Termine-as antes de eliminar a conta.':
    'You still have things under way. Finish them before deleting the account.',
  'Entrou um pedido enquanto eliminava a conta. Tente de novo.':
    'A request came in while the account was being deleted. Try again.',
  'A sua conta foi eliminada.': 'Your account was deleted.',
  '{0} aluguer de equipamento em curso': '{0} equipment rental under way',
  '{0} alugueres de equipamento em curso': '{0} equipment rentals under way',
  '{0} estadia em curso': '{0} stay under way',
  '{0} estadias em curso': '{0} stays under way',
  '{0} serviço em curso': '{0} service under way',
  '{0} serviços em curso': '{0} services under way',
  '{0} visita a uma casa por terminar': '{0} house visit not finished',
  '{0} visitas a casas por terminar': '{0} house visits not finished',
  '{0} pagamento por receber': '{0} payment to receive',
  '{0} pagamentos por receber': '{0} payments to receive',
  '{0} pagamento retido pela Zuno': '{0} payment held by Zuno',
  '{0} pagamentos retidos pela Zuno': '{0} payments held by Zuno',
  'Perfil obtido com sucesso.': 'Profile loaded.',
  'Desconto de boas-vindas obtido com sucesso.': 'Welcome discount loaded.',
  'Perfil actualizado com sucesso.': 'Profile updated.',
  'Foto de perfil actualizada com sucesso.': 'Profile photo updated.',
  'Número de recebimento actualizado.': 'Payout number updated.',
  'o número de recebimento muda': 'the payout number changes',
  'Perfil público obtido com sucesso.': 'Public profile loaded.',
  'Token push guardado com sucesso.': 'Push token saved.',
  'Número de recebimento alterado': 'Payout number changed',
  'Os seus pagamentos passam a ir para o número terminado em {0}. Se não foi você, mude já a palavra-passe.':
    "Your payments will now go to the number ending in {0}. If this wasn't you, change your password now.",
  'Não pode suspender a sua própria conta.':
    "You can't suspend your own account.",
  'Utilizador já está suspenso.': 'The user is already suspended.',
  'Não é possível suspender contas de administrador por esta via.':
    "Administrator accounts can't be suspended this way.",
  'Utilizador suspenso com sucesso.': 'User suspended.',
  'Esta conta foi eliminada pelo dono e não pode ser reactivada.':
    "This account was deleted by its owner and can't be re-enabled.",
  'Utilizador já está activo.': 'The user is already active.',
  'Utilizador reactivado com sucesso.': 'User re-enabled.',
  'Documento carregado com sucesso.': 'Document uploaded.',
  'Documentos enviados. Aguarde a revisão (até 48h).':
    'Documents sent. Wait for the review (up to 48h).',
  'Ainda sem documentos de verificação enviados.':
    'No verification documents sent yet.',
  'Estado de verificação obtido com sucesso.': 'Verification status loaded.',
  'Verificações pendentes obtidas com sucesso.':
    'Pending verifications loaded.',
  'Verificação não encontrada.': 'Verification not found.',
  'Já aprovada anteriormente.': 'Already approved.',
  'Verificação aprovada. O utilizador fica verificado.':
    'Verification approved. The user is now verified.',
  'Já rejeitada anteriormente.': 'Already rejected.',
  'Verificação rejeitada. O utilizador pode enviar de novo.':
    'Verification rejected. The user can send again.',
  'Documentos obtidos com sucesso.': 'Documents loaded.',
  'A sua conta já está verificada. Não precisa de enviar de novo.':
    'Your account is already verified. No need to send again.',
  'Já tem um envio pendente em revisão.':
    'You already have a submission under review.',
  'Carregue primeiro cada foto em /users/me/verification/documents e envie os identificadores que recebeu.':
    'First upload each photo to /users/me/verification/documents and send the identifiers you received.',
  'Cada foto tem de ser um carregamento diferente.':
    'Each photo must be a different upload.',
  'A visita mudou entretanto. Actualize e tente de novo.':
    'The visit changed in the meantime. Refresh and try again.',
  'Esta casa não está a receber visitas para arrendamento.':
    "This house isn't taking rental visits.",
  'Não pode pedir uma visita à sua própria casa.':
    "You can't ask for a visit to your own house.",
  'Já tem uma visita em aberto a esta casa.':
    'You already have an open visit to this house.',
  'Visita pedida. Pague a taxa para o dono a receber.':
    'Visit requested. Pay the fee so the owner receives it.',
  'Visita obtida com sucesso.': 'Visit loaded.',
  'A hora desta visita já passou.': "This visit's time has already passed.",
  '✅ Visita confirmada': '✅ Visit confirmed',
  'O dono confirmou a visita a "{0}" ({1}). Já pode ver a morada e o telefone.':
    'The owner confirmed the visit to "{0}" ({1}). You can now see the address and phone number.',
  'Visita confirmada.': 'Visit confirmed.',
  'Visita recusada': 'Visit declined',
  'O dono não pode receber a visita a "{0}". A taxa de {1} MZN vai ser devolvida.':
    'The owner can\'t receive the visit to "{0}". The {1} MZN fee will be refunded.',
  'Visita recusada. A taxa vai ser devolvida ao cliente.':
    'Visit declined. The fee will be refunded to the client.',
  'Esta visita não é sua.': "This visit isn't yours.",
  'A hora da visita já passou. Confirme que a visita aconteceu, ou diga que o dono não apareceu.':
    "The visit time has passed. Confirm the visit happened, or say the owner didn't show up.",
  'A hora da visita já passou e já não pode ser cancelada.':
    'The visit time has passed and it can no longer be cancelled.',
  'Taxa de visita: o cliente cancelou uma visita já confirmada.':
    'Visit fee: the client cancelled a visit already confirmed.',
  'Visita cancelada pelo cliente antes de o dono confirmar.':
    'Visit cancelled by the client before the owner confirmed.',
  'Cancelou a visita {0} depois de a confirmar.':
    'Cancelled visit {0} after confirming it.',
  'Visita cancelada': 'Visit cancelled',
  'O cliente cancelou a visita a "{0}" ({1}).':
    'The client cancelled the visit to "{0}" ({1}).',
  'O dono cancelou a visita a "{0}". A taxa de {1} MZN vai ser devolvida.':
    'The owner cancelled the visit to "{0}". The {1} MZN fee will be refunded.',
  'Visita cancelada. Como o dono já a tinha confirmado, a taxa não é devolvida.':
    "Visit cancelled. Since the owner had already confirmed it, the fee isn't refunded.",
  'Visita cancelada.': 'Visit cancelled.',
  'Visita cancelada. A taxa vai ser devolvida ao cliente.':
    'Visit cancelled. The fee will be refunded to the client.',
  'A visita ainda não aconteceu.': "The visit hasn't happened yet.",
  'Obrigado! Fale com o dono para combinar o arrendamento.':
    'Thank you! Talk to the owner to agree the rental.',
  'Uma falta reporta-se até {0} horas depois da visita.':
    'A no-show must be reported within {0} hours after the visit.',
  'Falta na visita': 'Visit no-show',
  'O cliente disse que não estava ninguém na visita a "{0}". A equipa Zuno vai analisar.':
    'The client said nobody was there for the visit to "{0}". The Zuno team will look into it.',
  'Recebemos a sua indicação. A equipa Zuno vai analisar e, se o dono faltou, a taxa é devolvida.':
    "We got your report. The Zuno team will look into it and, if the owner didn't show up, the fee will be refunded.",
  'Não pode decidir uma visita sua.':
    "You can't decide on a visit of your own.",
  'O dono faltou à visita.': 'The owner missed the visit.',
  'Faltou à visita {0}.': 'Missed visit {0}.',
  'Taxa de visita: a falta reportada não se confirmou.':
    "Visit fee: the reported no-show wasn't confirmed.",
  'Taxa devolvida': 'Fee refunded',
  'Falta não confirmada': 'No-show not confirmed',
  'Confirmámos que o dono faltou à visita a "{0}". A taxa de {1} MZN vai ser devolvida.':
    'We confirmed the owner missed the visit to "{0}". The {1} MZN fee will be refunded.',
  'Analisámos a visita a "{0}" e não confirmámos a falta do dono. A taxa não é devolvida.':
    "We looked into the visit to \"{0}\" and didn't confirm the owner's no-show. The fee isn't refunded.",
  'Falta registada': 'No-show recorded',
  'A equipa Zuno confirmou que faltou à visita a "{0}". Ficou registada uma falta na sua conta.':
    'The Zuno team confirmed you missed the visit to "{0}". A no-show was recorded on your account.',
  'A equipa Zuno não confirmou a falta na visita a "{0}".':
    'The Zuno team didn\'t confirm the no-show for the visit to "{0}".',
  'Decidido: o dono faltou. A taxa vai ser devolvida.':
    "Decided: the owner didn't show up. The fee will be refunded.",
  'Decidido: a visita aconteceu. A taxa fica para a Zuno.':
    'Decided: the visit happened. The fee stays with Zuno.',
  'O dono não respondeu ao pedido de visita a tempo.':
    "The owner didn't answer the visit request in time.",
  'O dono não respondeu': "The owner didn't answer",
  'O dono não confirmou a visita a "{0}" a tempo. A taxa de {1} MZN vai ser devolvida.':
    'The owner didn\'t confirm the visit to "{0}" in time. The {1} MZN fee will be refunded.',
  'Pedido de visita expirado': 'Visit request expired',
  'Não respondeu ao pedido de visita a "{0}" antes da hora. A taxa foi devolvida ao cliente.':
    'You didn\'t answer the visit request for "{0}" before the time. The fee was refunded to the client.',
  'Taxa de visita: a visita aconteceu.': 'Visit fee: the visit happened.',
  'Reembolso da taxa de visita. {0}': 'Visit fee refund. {0}',
  'Visitas obtidas com sucesso.': 'Visits loaded.',
  'Só o dono da casa pode fazer isto.': "Only the house's owner can do this.",
  'Só quem pediu a visita pode fazer isto.':
    'Only the person who asked for the visit can do this.',
  'O estado desta visita já não permite isto.':
    "This visit's state no longer allows this.",
  'Só um administrador pode fazer isto.': 'Only an administrator can do this.',
  'A data da visita não é válida.': "The visit date isn't valid.",
  'A visita tem de ser marcada com pelo menos {0} horas de antecedência.':
    'The visit must be booked at least {0} hours ahead.',
  'A visita tem de ser nos próximos {0} dias.':
    'The visit must be within the next {0} days.',
  'As visitas começam entre as {0}h e as {1}h.':
    'Visits start between {0}:00 and {1}:00.',
  'Erro ao carregar a foto. Tente novamente.':
    'Error uploading the photo. Try again.',
  'Tipo de ficheiro inválido. Aceites: JPEG, PNG, WEBP.':
    'Invalid file type. Accepted: JPEG, PNG, WEBP.',
  'Ficheiro demasiado grande. Tamanho máximo: 5MB.':
    'File too large. Maximum size: 5MB.',
  'A imagem tem de estar no armazenamento da plataforma.':
    "The image must be in the platform's storage.",
  'Token de métricas em falta ou inválido.':
    'Metrics token missing or invalid.',
  'A palavra-passe desta conta foi recuperada há pouco tempo. Por segurança, {0} só a partir de {1} às {2}.':
    "This account's password was recovered recently. For security, {0} only from {1} at {2}.",
};

/**
 * Pieces put into a message by code (a verb, a noun phrase), too short for
 * the check to find on its own.
 */
export const EN_VALUES: Record<string, string> = {
  confirmar: 'confirm',
  recusar: 'decline',
  concluir: 'complete',
  'este pagamento sai': 'this payment goes out',
  'o pagamento': 'the payment',
  'o reembolso': 'the refund',
  unidade: 'unit',
  unidades: 'units',
};

/** Texts the check finds that only developers or other systems read. */
export const NOT_SHOWN: string[] = [
  'moçambique',
  'JWT_REFRESH_EXPIRES_IN tem de ser uma duração válida, como "7d".',
  'SELECT 1 FROM "User" WHERE "id" = {0} FOR NO KEY UPDATE',
  'cobranças',
  'consultas de estado',
  'O adaptador M-Pesa ainda não está implementado: falta a documentação da API e as credenciais de sandbox. Ver docs/MPESA-INTEGRACAO.md.',
  'O fornecedor {0} não faz {1}.',
  'ZUNO: pagamento de aluguer ou servico',
  'ZUNO: devolucao do deposito',
  'O payout {0} saiu duas vezes: o fornecedor confirmou um envio que tinha dado como falhado, depois de o payout ser repetido.',
  'Aviso com a referência {0}, que não existe.',
  'Aviso sem referência nossa.',
  'Reconciliação com {0} divergência(s) em {1} pagamento(s): {2}',
  'ZUNO: devolução de um pagamento',
  '{0} Avaliação ({1}/5)\n{2}',
  'Aviso do pedido de serviço {0}',
  'Aviso do orçamento {0}',
  'Aviso da reserva de serviço {0}',
  '🚨 EMERGÊNCIA: {0}{1}\n\n(Enviado pelo botão de emergência da Zuno)',
  'Identificador devolvido por `POST /users/me/verification/documents`',
  ':id/report-no-show',
  ':id/resolve-no-show',
  'res.cloudinary.com',
  'DATABASE_URL não está definida no ambiente.',
  'Money received that closes no payment and has not been returned yet, in MZN.',
  '{0}, item {1}',
];
