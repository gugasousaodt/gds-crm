import { describe, expect, it } from 'vitest';
import { CLOSURE_TYPES, EVENT_TYPES, WALLETS } from '../domain/constants.js';
import {
  classifyFollowupStrategy,
  filterTodayQueueByStrategy,
  filterWalletContacts,
  getAvailableStagesForGroup,
  getTodayQueues,
} from '../domain/contacts.js';
import { describeDueDate, getLocalDateString } from '../domain/dates.js';
import { getInstagramUrl, getWhatsAppUrl } from '../domain/formatters.js';
import { computeIndicators } from '../domain/indicators.js';
import {
  autoDetectColumnMapping,
  parseCsvText,
  prepareImportPreview,
} from '../domain/spreadsheet.js';
import { ConflictError } from '../persistence/db.js';
import { crmRepository } from '../persistence/repository.js';

function freshDbName(label) {
  return `gds_crm_test_${label}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

describe('GDS CRM: Domínio, Persistência IndexedDB, Indicadores e Backup', () => {
  it('1. Cadastra lead apenas com nome, edita ficha e persiste na recarga', async () => {
    const db = freshDbName('create_edit');
    const created = await crmRepository.createLead({ businessName: 'Clínica Aurora' }, db);
    expect(created.contact.businessName).toBe('Clínica Aurora');
    expect(created.contact.group).toBe(WALLETS.PROSPECTION);
    expect(created.contact.stage).toBe('A abordar');
    expect(created.contact.version).toBe(1);

    const updated = await crmRepository.updateContact(
      created.contact.id,
      {
        contactName: 'Dra. Camila',
        niche: 'Estética',
        instagram: '@clinicaaurora',
        whatsapp: '(11) 98765-4321',
        approachChannel: 'WhatsApp',
        leadOrigin: 'Indicação',
      },
      created.contact.version,
      db
    );
    expect(updated.contact.version).toBe(2);

    const reloaded = await crmRepository.loadAll(db);
    expect(reloaded.contacts).toHaveLength(1);
    expect(reloaded.contacts[0].contactName).toBe('Dra. Camila');
    expect(reloaded.contacts[0].approachChannel).toBe('WhatsApp');
    expect(reloaded.contacts[0].leadOrigin).toBe('Indicação');
  });

  it('2. Agenda retorno para hoje, conclui ou reagenda e atualiza fila corretamente (data local)', async () => {
    const db = freshDbName('today_queue');
    // Simula 23:30 no horário local sem deslocar para amanhã UTC
    const lateNightLocal = new Date(2026, 11, 9, 23, 30, 0);
    const todayYmd = getLocalDateString(lateNightLocal);
    expect(todayYmd).toBe('2026-12-09');

    const overdueLead = await crmRepository.createLead(
      {
        businessName: 'Escritório Vértice',
        nextAction: 'Pedir opinião sobre a prévia enviada',
        nextActionDue: '2026-12-05',
      },
      db
    );
    const todayLead = await crmRepository.createLead(
      {
        businessName: 'Studio Forma',
        nextAction: 'Confirmar recebimento da proposta',
        nextActionDue: todayYmd,
      },
      db
    );
    const noDateLead = await crmRepository.createLead(
      {
        businessName: 'Odonto Prime',
        nextAction: 'Preparar rascunho da Hero',
        nextActionDue: '',
      },
      db
    );

    let state = await crmRepository.loadAll(db);
    let queues = getTodayQueues(state.contacts, todayYmd);
    expect(queues.overdue.map((c) => c.id)).toEqual([overdueLead.contact.id]);
    expect(queues.dueToday.map((c) => c.id)).toEqual([todayLead.contact.id]);
    expect(queues.unplanned.map((c) => c.id)).toEqual([noDateLead.contact.id]);
    expect(queues.unplanned[0].hasActionWithoutDate).toBe(true);

    // Indicação textual de atraso além da cor
    const dueInfo = describeDueDate('2026-12-05', todayYmd);
    expect(dueInfo.status).toBe('overdue');
    expect(dueInfo.label).toContain('Atrasado há 4 dias');

    // Concluir ação do lead de hoje e definir próxima ação para amanhã
    await crmRepository.completeNextAction(
      todayLead.contact.id,
      {
        completionNote: 'Cliente visualizou e pediu retorno amanhã.',
        nextAction: 'Enviar link de pagamento',
        nextActionDue: '2026-12-10',
      },
      todayLead.contact.version,
      db
    );

    // Reagendar lead atrasado para depois de amanhã
    await crmRepository.rescheduleNextAction(
      overdueLead.contact.id,
      {
        newDue: '2026-12-11',
        reason: 'Sócio em viagem',
      },
      overdueLead.contact.version,
      db
    );

    state = await crmRepository.loadAll(db);
    queues = getTodayQueues(state.contacts, todayYmd);
    expect(queues.overdue).toHaveLength(0);
    expect(queues.dueToday).toHaveLength(0);
    expect(state.events.some((e) => e.type === EVENT_TYPES.ACTION_COMPLETED)).toBe(true);
    expect(state.events.some((e) => e.type === EVENT_TYPES.ACTION_RESCHEDULED)).toBe(true);
  });

  it('4 e 5. Funil completo vs venda direta sem proposta + proteção contra fechamento duplicado', async () => {
    const db = freshDbName('funnel_and_direct_sale');

    // Lead A: abordagem -> resposta -> prévia -> proposta -> venda
    const leadA = await crmRepository.createLead(
      { businessName: 'Clínica Lume', niche: 'Saúde', approachChannel: 'Instagram' },
      db
    );
    let currentA = leadA.contact;
    currentA = (await crmRepository.changeStage(currentA.id, 'Abordado', currentA.version, db)).contact;
    currentA = (await crmRepository.changeStage(currentA.id, 'Em conversa', currentA.version, db)).contact;
    currentA = (await crmRepository.changeStage(currentA.id, 'Prévia enviada', currentA.version, db)).contact;
    currentA = (await crmRepository.changeStage(currentA.id, 'Proposta enviada', currentA.version, db)).contact;

    const saleA = await crmRepository.registerSale(
      currentA.id,
      {
        contractedService: 'Site institucional',
        contractedValue: 4800,
        receivedValue: 2400,
        replaceFollowUp: true,
        firstProjectAction: 'Enviar briefing estruturado',
        firstProjectActionDue: getLocalDateString(),
      },
      currentA.version,
      db
    );
    expect(saleA.contact.group).toBe(WALLETS.CLIENTS);
    expect(saleA.contact.stage).toBe('Briefing');
    expect(saleA.contact.nextAction).toBe('Enviar briefing estruturado');

    // Tentar fechar novamente a mesma ficha deve ser bloqueado
    await expect(
      crmRepository.registerSale(
        saleA.contact.id,
        { contractedService: 'Outro', contractedValue: 1000 },
        saleA.contact.version,
        db
      )
    ).rejects.toThrow(/já possui fechamento/i);

    // Lead B: abordagem -> venda DIRETA sem proposta registrada
    const leadB = await crmRepository.createLead(
      { businessName: 'Arquitetura Norte', niche: 'Arquitetura', approachChannel: 'WhatsApp' },
      db
    );
    let currentB = (
      await crmRepository.changeStage(leadB.contact.id, 'Abordado', leadB.contact.version, db)
    ).contact;
    await crmRepository.registerSale(
      currentB.id,
      {
        contractedService: 'Landing page',
        contractedValue: 2500,
        receivedValue: 0,
      },
      currentB.version,
      db
    );

    // Lead C: abordagem -> proposta (sem venda)
    const leadC = await crmRepository.createLead(
      { businessName: 'Advocacia Silva', niche: 'Advocacia', approachChannel: 'WhatsApp' },
      db
    );
    let currentC = (
      await crmRepository.changeStage(leadC.contact.id, 'Abordado', leadC.contact.version, db)
    ).contact;
    await crmRepository.changeStage(currentC.id, 'Proposta enviada', currentC.version, db);

    const state = await crmRepository.loadAll(db);
    const indicators = computeIndicators(state.contacts, state.events, {
      periodKey: '30d',
    });

    expect(indicators.totals.approached).toBe(3);
    expect(indicators.totals.responded).toBe(1);
    expect(indicators.totals.previews).toBe(1);
    expect(indicators.totals.proposals).toBe(2);
    expect(indicators.totals.sales).toBe(2);
    // Fechamento de propostas: apenas Lead A tem proposta E venda (1 / 2), Lead B fica fora!
    expect(indicators.rates.proposalClose).toEqual({ numerator: 1, denominator: 2 });
    // Conversão total: Lead A e Lead B fecharam (2 / 3)
    expect(indicators.rates.totalConversion).toEqual({ numerator: 2, denominator: 3 });
    // Valor contratado (4800 + 2500 = 7300) separado de dinheiro recebido (2400)
    expect(indicators.totals.contractedValue).toBe(7300);
    expect(indicators.totals.receivedValue).toBe(2400);
  });

  it('6. Encerra contato com retorno pendente, remove da agenda e respeita não contatar', async () => {
    const db = freshDbName('close_contact');
    const today = getLocalDateString();
    const created = await crmRepository.createLead(
      {
        businessName: 'Consultoria Horizonte',
        nextAction: 'Retornar no WhatsApp',
        nextActionDue: today,
      },
      db
    );

    const closed = await crmRepository.closeContact(
      created.contact.id,
      {
        closureType: CLOSURE_TYPES.LOST,
        closureReason: 'Pediu para não receber novos contatos',
        closureNote: 'Solicitou remoção de novos contatos comerciais.',
        doNotContact: true,
      },
      created.contact.version,
      db
    );

    expect(closed.contact.group).toBe(WALLETS.CLOSED);
    expect(closed.contact.nextActionDue).toBe('');
    expect(closed.contact.nextAction).toBe('');
    expect(closed.contact.doNotContact).toBe(true);

    const state = await crmRepository.loadAll(db);
    const queues = getTodayQueues(state.contacts, today);
    expect(queues.dueToday).toHaveLength(0);
    expect(queues.overdue).toHaveLength(0);
    expect(queues.unplanned).toHaveLength(0);
  });

  it('7. Importa backup legado v1, preserva dados/etapas/histórico, exporta v2, restaura e rejeita arquivo inválido', async () => {
    const db = freshDbName('backup_roundtrip');
    // Cria um registro inicial para garantir que arquivo inválido preserva base original
    await crmRepository.createLead({ businessName: 'Registro Existente' }, db);

    // Arquivo inválido com IDs duplicados
    const invalidJson = JSON.stringify({
      version: 1,
      contacts: [
        { id: 'dup-1', name: 'A', group: 'Prospecção', stage: 'A abordar', history: [] },
        { id: 'dup-1', name: 'B', group: 'Prospecção', stage: 'A abordar', history: [] },
      ],
    });
    const invalidResult = crmRepository.validateBackupText(invalidJson);
    expect(invalidResult.ok).toBe(false);
    expect(invalidResult.errors.some((e) => e.includes('duplicado'))).toBe(true);

    // Confirma que base original continua intacta
    let state = await crmRepository.loadAll(db);
    expect(state.contacts).toHaveLength(1);
    expect(state.contacts[0].businessName).toBe('Registro Existente');

    // Importa backup legado válido
    const legacyBackup = JSON.stringify({
      version: 1,
      contacts: [
        {
          id: 'legacy-101',
          name: 'Instituto Solaris',
          niche: 'Odontologia',
          contact: '@institutosolaris / (11) 99999-8888',
          group: 'Prospecção',
          stage: 'Aguardando sócio',
          action: 'Retomar conversa na quarta',
          due: '2026-12-12',
          history: ['Abordado no Instagram em novembro', 'Mostrou interesse em redesign'],
        },
      ],
    });

    const parsedLegacy = crmRepository.validateBackupText(legacyBackup);
    expect(parsedLegacy.ok).toBe(true);
    expect(parsedLegacy.formatVersion).toBe(1);
    expect(parsedLegacy.summary.contactsCount).toBe(1);
    expect(parsedLegacy.summary.eventsCount).toBe(2);

    await crmRepository.restoreFromValidatedBackup(parsedLegacy.data, db);
    state = await crmRepository.loadAll(db);
    expect(state.contacts).toHaveLength(1);
    expect(state.contacts[0].id).toBe('legacy-101');
    expect(state.contacts[0].legacyContactRaw).toBe('@institutosolaris / (11) 99999-8888');
    expect(state.contacts[0].instagram).toBe('@institutosolaris');
    expect(state.contacts[0].stage).toBe('Aguardando sócio');
    expect(state.contacts[0].nextActionDue).toBe('2026-12-12');
    expect(state.events).toHaveLength(2);
    expect(state.events.every((e) => e.dateProven === false && e.occurredAt === null)).toBe(true);

    // Etapa personalizada preservada na lista de etapas disponíveis
    const stages = getAvailableStagesForGroup(WALLETS.PROSPECTION, state.customStages, state.contacts);
    expect(stages).toContain('Aguardando sócio');

    // Eventos legados sem data comprovada ficam fora dos indicadores por período
    const indicators = computeIndicators(state.contacts, state.events, { periodKey: 'all' });
    expect(indicators.totals.approached).toBe(0);
    expect(indicators.unprovenLegacyEventsCount).toBe(2);

    // Exportar no formato novo (v2) e restaurar em outra base sem perdas
    const { payload: exportedV2 } = await crmRepository.exportBackup(db);
    expect(exportedV2.version).toBe(2);
    const revalidated = crmRepository.validateBackupText(JSON.stringify(exportedV2));
    expect(revalidated.ok).toBe(true);
    expect(revalidated.formatVersion).toBe(2);

    const db2 = freshDbName('restore_v2');
    await crmRepository.restoreFromValidatedBackup(revalidated.data, db2);
    const restoredState = await crmRepository.loadAll(db2);
    expect(restoredState.contacts[0].id).toBe('legacy-101');
    expect(restoredState.contacts[0].stage).toBe('Aguardando sócio');
    expect(restoredState.events).toHaveLength(2);
  });

  it('Protege edições concorrentes contra sobrescrita silenciosa entre abas', async () => {
    const db = freshDbName('conflict');
    const created = await crmRepository.createLead({ businessName: 'Marca Alpha' }, db);

    // Aba 1 salva versão 1 -> 2
    await crmRepository.updateContact(
      created.contact.id,
      { niche: 'Consultoria' },
      1,
      db
    );

    // Aba 2 tenta salvar ainda com versão 1 -> deve lançar ConflictError sem sobrescrever!
    await expect(
      crmRepository.updateContact(created.contact.id, { niche: 'Outro' }, 1, db)
    ).rejects.toBeInstanceOf(ConflictError);

    const state = await crmRepository.loadAll(db);
    expect(state.contacts[0].niche).toBe('Consultoria');
    expect(state.contacts[0].version).toBe(2);
  });

  it('Exclui contato permanentemente removendo ficha e histórico sem impactar indicadores', async () => {
    const db = freshDbName('delete_permanent');
    const created = await crmRepository.createLead(
      {
        businessName: 'Lead Fictício Teste',
        nextAction: 'Testar exclusão',
        nextActionDue: getLocalDateString(),
      },
      db
    );
    const approached = await crmRepository.changeStage(
      created.contact.id,
      'Abordado',
      created.contact.version,
      db
    );
    expect(approached.events).toHaveLength(1);

    await crmRepository.deleteContact(created.contact.id, db);

    const state = await crmRepository.loadAll(db);
    expect(state.contacts).toHaveLength(0);
    expect(state.events).toHaveLength(0);
    const indicators = computeIndicators(state.contacts, state.events, { periodKey: 'all' });
    expect(indicators.totals.approached).toBe(0);
  });

  it('Renomeia e exclui etapa personalizada atualizando contatos vinculados', async () => {
    const db = freshDbName('custom_stages_crud');
    await crmRepository.addCustomStage(WALLETS.PROSPECTION, 'Folow Up 1', db);
    const created = await crmRepository.createLead(
      { businessName: 'Clínica Exemplo', stage: 'Folow Up 1' },
      db
    );

    // Renomeia etapa corrigindo digitação e atualiza o contato vinculado
    await crmRepository.renameCustomStage(WALLETS.PROSPECTION, 'Folow Up 1', 'Follow Up 1', db);
    let state = await crmRepository.loadAll(db);
    expect(state.customStages[WALLETS.PROSPECTION]).toEqual(['Follow Up 1']);
    expect(state.contacts[0].stage).toBe('Follow Up 1');

    // Exclui etapa com contato vinculado movendo para "Abordado"
    await crmRepository.deleteCustomStage(WALLETS.PROSPECTION, 'Follow Up 1', 'Abordado', db);
    state = await crmRepository.loadAll(db);
    expect(state.customStages[WALLETS.PROSPECTION]).toEqual([]);
    expect(state.contacts[0].id).toBe(created.contact.id);
    expect(state.contacts[0].stage).toBe('Abordado');
  });

  it('Edita texto/data e exclui registros da linha do tempo', async () => {
    const db = freshDbName('timeline_edit_delete');
    const created = await crmRepository.createLead({ businessName: 'Clínica Patrícia' }, db);
    const recorded = await crmRepository.recordManualEvent(
      created.contact.id,
      { type: EVENT_TYPES.NOTE, details: 'Texto inicial com erro' },
      created.contact.version,
      db
    );
    const evId = recorded.events[0].id;
    const correctedIso = new Date(2026, 8, 4, 15, 30, 0).toISOString();

    const updated = await crmRepository.updateEvent(
      evId,
      {
        summary: 'Texto corrigido completo',
        details: 'Texto corrigido completo',
        occurredAt: correctedIso,
        dateProven: true,
      },
      db
    );
    expect(updated.details).toBe('Texto corrigido completo');
    expect(updated.occurredAt).toBe(correctedIso);

    await crmRepository.deleteEvent(evId, db);
    const state = await crmRepository.loadAll(db);
    expect(state.events).toHaveLength(0);
  });

  it('Importa planilha CSV com deduplicação, bloqueio de Não contatar, mantém Triagem fora de Hoje e promove para Prospecção', async () => {
    const db = freshDbName('triage_import');

    // Contato já existente marcado como Não contatar em Encerrados
    const blocked = await crmRepository.createLead(
      { businessName: 'Clínica Bloqueada', whatsapp: '(11) 99999-0000' },
      db
    );
    await crmRepository.closeContact(
      blocked.contact.id,
      { closureType: CLOSURE_TYPES.LOST, doNotContact: true },
      blocked.contact.version,
      db
    );

    const csv = [
      'Empresa;WhatsApp;Instagram;E-mail;Nicho',
      'Clínica Bloqueada;(11) 99999-0000;@bloqueada;;Odontologia',
      'Studio Harmonia;(11) 98888-1111;@studioharmonia;contato@harmonia.com;Estética',
      'Studio Harmonia;(11) 98888-1111;@studioharmonia;;Estética',
      'Advocacia Atlas;(21) 97777-2222;@atlasadv;;Advocacia',
    ].join('\n');

    const table = parseCsvText(csv);
    expect(table.headers).toEqual(['Empresa', 'WhatsApp', 'Instagram', 'E-mail', 'Nicho']);
    const mapping = autoDetectColumnMapping(table.headers);
    expect(mapping.businessName).toBe(0);
    expect(mapping.whatsapp).toBe(1);
    expect(mapping.instagram).toBe(2);
    expect(mapping.email).toBe(3);
    expect(mapping.niche).toBe(4);

    // Valida mapeamento real com cabeçalhos contendo "Nível de Contato" (não deve virar Pessoa de contato)
    const realHeaders = [
      'Nome',
      'Telefone',
      'Instagram',
      'Site',
      'Link / Diretório',
      'Categoria',
      'Especialidade',
      'Endereço',
      'Cidade',
      'Estado',
      'Nível de Contato',
      'Observações',
    ];
    const realMapping = autoDetectColumnMapping(realHeaders);
    expect(realMapping.businessName).toBe(0);
    expect(realMapping.whatsapp).toBe(1);
    expect(realMapping.instagram).toBe(2);
    expect(realMapping.website).toBe(3);
    expect(realMapping.niche).toBe(5);
    expect(realMapping.notes).toBe(11);
    expect(realMapping.contactName).toBe(-1);

    let state = await crmRepository.loadAll(db);
    const preview = prepareImportPreview({
      rows: table.rows,
      mapping,
      existingContacts: state.contacts,
      defaultOrigin: 'Google Maps',
      targetWallet: WALLETS.TRIAGE,
    });

    expect(preview.toImport).toHaveLength(2);
    expect(preview.duplicates).toHaveLength(2);
    expect(preview.duplicates[0].reason).toContain('Não contatar');
    expect(preview.duplicates[1].reason).toContain('Duplicado na própria planilha');

    await crmRepository.bulkCreateContacts(preview.toImport, db);
    state = await crmRepository.loadAll(db);

    // Leads em Triagem ficam fora de Hoje (inclusive Sem próxima ação)
    const queues = getTodayQueues(state.contacts, getLocalDateString());
    expect(queues.overdue).toHaveLength(0);
    expect(queues.dueToday).toHaveLength(0);
    expect(queues.unplanned).toHaveLength(0);

    // Promove 1 lead da Triagem para Prospecção
    const targetId = preview.toImport[0].id;
    await crmRepository.promoteContactsToProspection([targetId], db);
    state = await crmRepository.loadAll(db);
    const promoted = state.contacts.find((c) => c.id === targetId);
    expect(promoted.group).toBe(WALLETS.PROSPECTION);
    expect(promoted.stage).toBe('A abordar');
    expect(promoted.leadOrigin).toBe('Google Maps');
  });

  it('Filtra carteiras por data de atividade (hoje, período, data específica) e prazo de retorno', () => {
    const todayYmd = '2026-12-13';
    const contacts = [
      {
        id: 'c1',
        businessName: 'Clínica Hoje',
        group: WALLETS.PROSPECTION,
        stage: 'Abordado',
        nextAction: 'Follow Up 1',
        nextActionDue: '2026-12-14',
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-13T14:00:00.000Z',
      },
      {
        id: 'c2',
        businessName: 'Clínica Ontem',
        group: WALLETS.PROSPECTION,
        stage: 'Abordado',
        nextAction: 'Follow Up 1',
        nextActionDue: '2026-12-12',
        createdAt: '2026-12-10T10:00:00.000Z',
        updatedAt: '2026-12-12T15:00:00.000Z',
      },
      {
        id: 'c3',
        businessName: 'Clínica Antiga',
        group: WALLETS.PROSPECTION,
        stage: 'Abordado',
        nextAction: 'Follow Up 2',
        nextActionDue: '',
        createdAt: '2026-11-01T10:00:00.000Z',
        updatedAt: '2026-11-02T10:00:00.000Z',
      },
      {
        id: 'c4',
        businessName: 'Perdido Semana',
        group: WALLETS.CLOSED,
        stage: 'Negociação perdida',
        closureType: CLOSURE_TYPES.LOST,
        nextAction: '',
        nextActionDue: '',
        createdAt: '2026-12-01T10:00:00.000Z',
        updatedAt: '2026-12-11T15:00:00.000Z',
      },
    ];

    const events = [
      {
        id: 'e1',
        contactId: 'c1',
        type: EVENT_TYPES.FIRST_APPROACH,
        occurredAt: new Date(2026, 11, 13, 11, 0, 0).toISOString(),
        dateProven: true,
        meta: { toStage: 'Abordado' },
      },
      {
        id: 'e2',
        contactId: 'c2',
        type: EVENT_TYPES.FIRST_APPROACH,
        occurredAt: new Date(2026, 11, 12, 15, 0, 0).toISOString(),
        dateProven: true,
        meta: { toStage: 'Abordado' },
      },
      {
        id: 'e3',
        contactId: 'c3',
        type: EVENT_TYPES.FIRST_APPROACH,
        occurredAt: new Date(2026, 10, 2, 10, 0, 0).toISOString(),
        dateProven: true,
        meta: { toStage: 'Abordado' },
      },
      {
        id: 'e4',
        contactId: 'c4',
        type: EVENT_TYPES.CLOSED_LOST,
        occurredAt: new Date(2026, 11, 11, 15, 0, 0).toISOString(),
        dateProven: true,
        meta: {},
      },
    ];

    // Abordado + Atividade hoje -> apenas c1
    const approachedToday = filterWalletContacts(contacts, {
      group: WALLETS.PROSPECTION,
      stage: 'Abordado',
      dateFilter: 'activity_today',
      events,
      todayYmd,
    });
    expect(approachedToday.map((c) => c.id)).toEqual(['c1']);

    // Abordado + Data específica (ontem) -> apenas c2
    const approachedCustom = filterWalletContacts(contacts, {
      group: WALLETS.PROSPECTION,
      stage: 'Abordado',
      dateFilter: 'activity_custom',
      customDate: '2026-12-12',
      events,
      todayYmd,
    });
    expect(approachedCustom.map((c) => c.id)).toEqual(['c2']);

    // Últimos 7 dias -> c1 (mais recente) e c2
    const approached7d = filterWalletContacts(contacts, {
      group: WALLETS.PROSPECTION,
      stage: 'Abordado',
      dateFilter: 'activity_7d',
      events,
      todayYmd,
    });
    expect(approached7d.map((c) => c.id)).toEqual(['c1', 'c2']);

    // Prazos de retorno
    expect(
      filterWalletContacts(contacts, {
        group: WALLETS.PROSPECTION,
        dateFilter: 'due_overdue',
        todayYmd,
      }).map((c) => c.id)
    ).toEqual(['c2']);

    expect(
      filterWalletContacts(contacts, {
        group: WALLETS.PROSPECTION,
        dateFilter: 'due_tomorrow',
        todayYmd,
      }).map((c) => c.id)
    ).toEqual(['c1']);

    expect(
      filterWalletContacts(contacts, {
        group: WALLETS.PROSPECTION,
        dateFilter: 'due_none',
        todayYmd,
      }).map((c) => c.id)
    ).toEqual(['c3']);

    // Encerrados nos últimos 7 dias -> c4
    expect(
      filterWalletContacts(contacts, {
        group: WALLETS.CLOSED,
        closureType: CLOSURE_TYPES.LOST,
        dateFilter: 'activity_7d',
        events,
        todayYmd,
      }).map((c) => c.id)
    ).toEqual(['c4']);
  });

  it('Valida URLs de WhatsApp e Instagram apenas quando destino é válido', () => {
    expect(getWhatsAppUrl('(11) 98888-7777')).toBe('https://wa.me/5511988887777');
    expect(getWhatsAppUrl('12345')).toBeNull();
    expect(getWhatsAppUrl('')).toBeNull();

    expect(getInstagramUrl('@gdsdigital')).toBe('https://instagram.com/gdsdigital');
    expect(getInstagramUrl('https://instagram.com/gdsdigital/')).toBe('https://instagram.com/gdsdigital');
    expect(getInstagramUrl('perfil invalido com espacos')).toBeNull();
  });

  it('Nao duplica marco comercial ao voltar para etapa ja registrada anteriormente', async () => {
    const db = freshDbName('stage_dedup');
    const created = await crmRepository.createLead(
      {
        businessName: 'Clinica Teste Dedup',
        group: WALLETS.PROSPECTION,
        stage: 'A abordar',
      },
      db
    );

    let current = (
      await crmRepository.changeStage(created.contact.id, 'Abordado', created.contact.version, db)
    ).contact;
    const previewFirst = await crmRepository.changeStage(
      current.id,
      'Prévia enviada',
      current.version,
      db
    );
    expect(previewFirst.events).toHaveLength(1);
    expect(previewFirst.events[0].type).toBe(EVENT_TYPES.PREVIEW_SENT);
    current = previewFirst.contact;

    // Move para Follow Up 1 e depois volta para Prévia enviada (ajuste de etapa)
    current = (await crmRepository.changeStage(current.id, 'Follow Up 1', current.version, db))
      .contact;
    const previewAgain = await crmRepository.changeStage(
      current.id,
      'Prévia enviada',
      current.version,
      db
    );
    expect(previewAgain.contact.stage).toBe('Prévia enviada');
    expect(previewAgain.events).toHaveLength(0);

    // Tambem nao duplica via updateContact ao alterar stage para marco ja registrado (Abordado)
    const approachedAgain = await crmRepository.updateContact(
      previewAgain.contact.id,
      { stage: 'Abordado' },
      previewAgain.contact.version,
      db
    );
    expect(approachedAgain.contact.stage).toBe('Abordado');
    expect(approachedAgain.events).toHaveLength(0);

    const state = await crmRepository.loadAll(db);
    const contactEvents = state.events.filter((e) => e.contactId === created.contact.id);
    expect(contactEvents.filter((e) => e.type === EVENT_TYPES.PREVIEW_SENT)).toHaveLength(1);
    expect(contactEvents.filter((e) => e.type === EVENT_TYPES.FIRST_APPROACH)).toHaveLength(1);
  });

  it('Registra Follow-up 2 manualmente e sincroniza etapa existente sem duplicar nome', async () => {
    const db = freshDbName('cadence_manual_event');
    const created = await crmRepository.createLead(
      {
        businessName: 'Clinica Cadencia',
        group: WALLETS.PROSPECTION,
        stage: 'Follow Up 1',
      },
      db
    );

    const res = await crmRepository.recordManualEvent(
      created.contact.id,
      {
        type: EVENT_TYPES.FOLLOWUP_2,
        details: 'Mensagem enviada no WhatsApp',
        syncStage: true,
        availableStages: ['A abordar', 'Abordado', 'Follow Up 1', 'Follow Up 2', 'Break Up'],
      },
      created.contact.version,
      db
    );

    expect(res.events).toHaveLength(1);
    expect(res.events[0].type).toBe(EVENT_TYPES.FOLLOWUP_2);
    expect(res.events[0].summary).toContain('Follow-up 2');
    expect(res.contact.stage).toBe('Follow Up 2');

    const resBreak = await crmRepository.recordManualEvent(
      res.contact.id,
      {
        type: EVENT_TYPES.BREAK_UP,
        details: 'Ultimo retorno',
        syncStage: true,
        availableStages: ['A abordar', 'Abordado', 'Follow Up 1', 'Follow Up 2', 'Break Up'],
      },
      res.contact.version,
      db
    );

    expect(resBreak.events).toHaveLength(1);
    expect(resBreak.events[0].type).toBe(EVENT_TYPES.BREAK_UP);
    expect(resBreak.events[0].summary).toContain('Break-up');
    expect(resBreak.contact.stage).toBe('Break Up');
  });

  it('Registra resposta automaticamente ao concluir ação ou encerrar contato com leadResponded', async () => {
    const db = freshDbName('lead_responded_flow');
    const created = await crmRepository.createLead(
      {
        businessName: 'Clinica Resposta Fluxo',
        group: WALLETS.PROSPECTION,
        stage: 'Abordado',
        nextAction: 'Follow Up 1',
        nextActionDue: '2026-12-21',
      },
      db
    );

    const approached = await crmRepository.recordManualEvent(
      created.contact.id,
      { type: EVENT_TYPES.FIRST_APPROACH, details: 'Abordagem inicial' },
      created.contact.version,
      db
    );

    const completed = await crmRepository.completeNextAction(
      approached.contact.id,
      {
        completionNote: 'Respondeu pedindo mais detalhes',
        nextAction: 'Enviar previa',
        nextActionDue: '2026-12-22',
        leadResponded: true,
      },
      approached.contact.version,
      db
    );

    expect(completed.events.map((e) => e.type)).toEqual([
      EVENT_TYPES.ACTION_COMPLETED,
      EVENT_TYPES.RESPONSE,
    ]);

    const stateAfterComplete = await crmRepository.loadAll(db);
    const indicators = computeIndicators(stateAfterComplete.contacts, stateAfterComplete.events, {
      periodKey: 'all',
    });
    expect(indicators.totals.responded).toBe(1);

    // Encerrar outro contato marcando que o lead respondeu
    const created2 = await crmRepository.createLead(
      {
        businessName: 'Clinica Recusa',
        group: WALLETS.PROSPECTION,
        stage: 'Abordado',
      },
      db
    );
    const closed = await crmRepository.closeContact(
      created2.contact.id,
      {
        closureType: CLOSURE_TYPES.LOST,
        closureReason: 'Sem orçamento no momento',
        closureNote: 'Agradeceu e disse que nao pode agora',
        leadResponded: true,
      },
      created2.contact.version,
      db
    );

    expect(closed.events.map((e) => e.type)).toEqual([
      EVENT_TYPES.RESPONSE,
      EVENT_TYPES.CLOSED_LOST,
    ]);
  });

  it('Classifica estratégias de follow-up pela próxima ação e preserva ordenação ao filtrar', () => {
    expect(classifyFollowupStrategy({ stage: 'Abordado', nextAction: 'Follow Up 1' })).toBe('followup_1');
    expect(classifyFollowupStrategy({ stage: 'Abordado', nextAction: 'Follow-up 1' })).toBe('followup_1');
    expect(classifyFollowupStrategy({ stage: 'Abordado', nextAction: 'FU1 enviado' })).toBe('followup_1');
    expect(classifyFollowupStrategy({ stage: 'Abordado', nextAction: 'FUP 1' })).toBe('followup_1');

    expect(classifyFollowupStrategy({ stage: 'Follow Up 1', nextAction: 'Follow Up 2' })).toBe('followup_2');
    expect(classifyFollowupStrategy({ stage: 'Follow Up 1', nextAction: 'Follow-up 2' })).toBe('followup_2');
    expect(classifyFollowupStrategy({ stage: 'Follow Up 1', nextAction: 'FU2' })).toBe('followup_2');

    expect(classifyFollowupStrategy({ stage: 'Follow Up 2', nextAction: 'Break Up' })).toBe('break_up');
    expect(classifyFollowupStrategy({ stage: 'Follow Up 2', nextAction: 'Break-up' })).toBe('break_up');
    expect(classifyFollowupStrategy({ stage: 'Follow Up 2', nextAction: 'Breakup final' })).toBe('break_up');
    expect(classifyFollowupStrategy({ stage: 'Follow Up 2', nextAction: 'Última tentativa' })).toBe('break_up');

    expect(classifyFollowupStrategy({ stage: 'Proposta enviada', nextAction: 'Enviar proposta' })).toBe('other');
    expect(classifyFollowupStrategy({ stage: 'Prévia enviada', nextAction: 'Retomada pós prévia' })).toBe('other');
    expect(classifyFollowupStrategy({ stage: 'Abordado', nextAction: '' })).toBe('other');

    const queue = [
      { id: '1', nextAction: 'Follow Up 1', nextActionDue: '2026-12-20' },
      { id: '2', nextAction: 'Break Up', nextActionDue: '2026-12-21' },
      { id: '3', nextAction: 'Follow Up 2', nextActionDue: '2026-12-22' },
      { id: '4', nextAction: 'Follow-up 1', nextActionDue: '2026-12-23' },
    ];

    expect(filterTodayQueueByStrategy(queue, 'all').map((c) => c.id)).toEqual(['1', '2', '3', '4']);
    expect(filterTodayQueueByStrategy(queue, 'followup_1').map((c) => c.id)).toEqual(['1', '4']);
    expect(filterTodayQueueByStrategy(queue, 'followup_2').map((c) => c.id)).toEqual(['3']);
    expect(filterTodayQueueByStrategy(queue, 'break_up').map((c) => c.id)).toEqual(['2']);
  });
});
