import { describe, expect, it } from 'vitest';
import { WALLETS } from '../domain/constants.js';
import { createBackupPayload, validateAndParseBackup } from '../domain/backup.js';
import { getWhatsAppUrl } from '../domain/formatters.js';
import { parseCsvText } from '../domain/spreadsheet.js';
import {
  autoDetectTemplateColumnMapping,
  buildStarterTemplatesRecords,
  buildTemplatesCsv,
  createTemplateRecord,
  prepareTemplateImportPreview,
  rankTemplatesForContact,
  renderTemplateForContact,
  STARTER_TEMPLATES,
  suggestTemplateCategoriesForContact,
  validateTemplateInput,
} from '../domain/templates.js';
import { crmRepository } from '../persistence/repository.js';

describe('Templates de mensagens (domínio)', () => {
  it('valida título e mensagem obrigatórios e preserva quebras de linha', () => {
    expect(validateTemplateInput({ title: '', body: '' }).valid).toBe(false);
    expect(validateTemplateInput({ title: 'Teste', body: '  ' }).valid).toBe(false);
    expect(validateTemplateInput({ title: 'Follow-up 1', body: 'Oi!' }).valid).toBe(true);

    const record = createTemplateRecord({
      title: '  Follow-up 1  ',
      category: '',
      body: 'Linha 1\r\n\r\nLinha 2',
      isFavorite: true,
    });
    expect(record.title).toBe('Follow-up 1');
    expect(record.category).toBe('Geral');
    expect(record.body).toBe('Linha 1\n\nLinha 2');
    expect(record.isFavorite).toBe(true);
    expect(record.id.startsWith('tpl_')).toBe(true);
  });

  it('garante que nenhum template inicial contém travessão (em-dash ou en-dash)', () => {
    for (const tpl of STARTER_TEMPLATES) {
      expect(tpl.title).not.toMatch(/[—–]/);
      expect(tpl.body).not.toMatch(/[—–]/);
      expect(tpl.notes).not.toMatch(/[—–]/);
    }
  });

  it('renderiza variáveis do lead, saudação por horário e sinaliza dados ausentes', () => {
    const contact = {
      businessName: 'Clínica Sorriso',
      contactName: 'Maria Silva',
      niche: 'Odontologia',
      solutionInterest: 'Site institucional',
      negotiatedValue: 2500,
      previewUrl: '',
      proposalUrl: 'https://exemplo.com/proposta',
      website: 'https://clinicasorriso.com.br',
    };

    const morning = new Date('2026-12-26T09:00:00');
    const afternoon = new Date('2026-12-26T15:00:00');
    const evening = new Date('2026-12-26T20:00:00');

    expect(renderTemplateForContact('{{saudacao}}', contact, { now: morning }).text).toBe('Bom dia');
    expect(renderTemplateForContact('{{saudacao}}', contact, { now: afternoon }).text).toBe('Boa tarde');
    expect(renderTemplateForContact('{{saudacao}}', contact, { now: evening }).text).toBe('Boa noite');

    const res = renderTemplateForContact(
      '{{saudacao}}, {{nome}} da {{negocio}} ({{nicho}})! Prévia: {{link_previa}} | Proposta: {{link_proposta}} | Valor: {{valor}} | {{desconhecida}}',
      contact,
      { now: morning }
    );

    expect(res.text).toContain('Bom dia, Maria da Clínica Sorriso (Odontologia)!');
    expect(res.text).toContain('Prévia: [link_previa]');
    expect(res.text).toContain('Proposta: https://exemplo.com/proposta');
    expect(res.text).toContain('R$');
    expect(res.text).toContain('2.500,00');
    expect(res.text).toContain('{{desconhecida}}');
    expect(res.missingVariables).toEqual(['link_previa']);

    // Fallback de {{nome}} para businessName quando contactName está vazio
    const businessOnly = { businessName: 'Estúdio Alpha', contactName: '' };
    expect(renderTemplateForContact('Oi, {{nome}}!', businessOnly).text).toBe('Oi, Estúdio Alpha!');
  });

  it('sugere categorias e ordena templates conforme etapa, próxima ação, canal, nicho e favorito', () => {
    const fu1Lead = {
      group: WALLETS.PROSPECTION,
      stage: 'Abordado',
      nextAction: 'Enviar Follow-up 1',
      approachChannel: 'WhatsApp',
      niche: 'Odontologia',
    };
    expect(suggestTemplateCategoriesForContact(fu1Lead)[0]).toBe('Follow-up 1');

    const breakUpLead = {
      group: WALLETS.PROSPECTION,
      stage: 'Abordado',
      nextAction: 'Break-up final',
    };
    expect(suggestTemplateCategoriesForContact(breakUpLead)[0]).toBe('Break-up');

    const deliveredClient = {
      group: WALLETS.CLIENTS,
      stage: 'Entregue',
      nextAction: 'Confirmar recebimento do PIX',
    };
    const cats = suggestTemplateCategoriesForContact(deliveredClient);
    expect(cats).toContain('Entrega de projeto');
    expect(cats).toContain('Confirmação de pagamento');

    const templates = [
      createTemplateRecord({ id: '1', title: 'Geral', category: 'Geral', channel: 'WhatsApp' }),
      createTemplateRecord({ id: '2', title: 'FU1 genérico', category: 'Follow-up 1', channel: 'E-mail' }),
      createTemplateRecord({
        id: '3',
        title: 'FU1 odonto WhatsApp',
        category: 'Follow-up 1',
        channel: 'WhatsApp',
        niche: 'Odontologia',
      }),
    ];
    const ranked = rankTemplatesForContact(templates, fu1Lead);
    expect(ranked.suggested.map((t) => t.id)).toEqual(['3', '2']);
    expect(ranked.others.map((t) => t.id)).toEqual(['1']);
  });

  it('monta URL do WhatsApp com e sem mensagem preenchida', () => {
    expect(getWhatsAppUrl('(11) 99999-8888')).toBe('https://wa.me/5511999998888');
    expect(getWhatsAppUrl('(11) 99999-8888', 'Olá, Maria!\nTudo bem?')).toBe(
      `https://wa.me/5511999998888?text=${encodeURIComponent('Olá, Maria!\nTudo bem?')}`
    );
    expect(getWhatsAppUrl('123')).toBeNull();
  });

  it('exporta e reimporta CSV preservando quebras de linha e aplicando regras de conflito', () => {
    const starter = buildStarterTemplatesRecords('2026-12-26T18:00:00.000Z');
    const csv = buildTemplatesCsv(starter);
    const parsed = parseCsvText(csv);

    expect(parsed.headers.length).toBe(7);
    expect(parsed.rows.length).toBe(starter.length);

    const mapping = autoDetectTemplateColumnMapping(parsed.headers);
    expect(mapping.category).toBe(0);
    expect(mapping.title).toBe(1);
    expect(mapping.channel).toBe(2);
    expect(mapping.niche).toBe(3);
    expect(mapping.body).toBe(4);
    expect(mapping.notes).toBe(5);
    expect(mapping.isFavorite).toBe(6);

    // Verifica que quebras de linha dentro do corpo sobreviveram ao CSV
    expect(parsed.rows[0][mapping.body]).toContain('\n\n');

    // Modo skip: todos já existem
    const skipPreview = prepareTemplateImportPreview({
      rows: parsed.rows,
      mapping,
      existingTemplates: starter,
      conflictMode: 'skip',
    });
    expect(skipPreview.toCreate).toHaveLength(0);
    expect(skipPreview.toUpdate).toHaveLength(0);
    expect(skipPreview.skipped).toHaveLength(starter.length);

    // Modo update: preserva ID existente
    const updatePreview = prepareTemplateImportPreview({
      rows: parsed.rows,
      mapping,
      existingTemplates: starter,
      conflictMode: 'update',
    });
    expect(updatePreview.toUpdate).toHaveLength(starter.length);
    expect(updatePreview.toUpdate[0].id).toBe(starter[0].id);

    // Modo replace: recria tudo
    const replacePreview = prepareTemplateImportPreview({
      rows: [
        ['Follow-up 1', 'Novo FU1', 'WhatsApp', '', 'Oi {{nome}}', '', 'Sim'],
        ['Follow-up 1', '', 'WhatsApp', '', 'Sem título', '', 'Não'],
      ],
      mapping,
      existingTemplates: starter,
      conflictMode: 'replace',
    });
    expect(replacePreview.replaceAll).toBe(true);
    expect(replacePreview.toCreate).toHaveLength(1);
    expect(replacePreview.invalid).toHaveLength(1);
  });

  it('detecta Template_WhatsApp como mensagem, infere canal e gera títulos quando não há coluna Título', () => {
    const headers = ['Etapa', 'Template_WhatsApp', 'Quando_Usar'];
    const rows = [
      ['Follow-up 1', 'Oi {{nome}}, tudo bem?', 'Enviar 2 dias depois'],
      ['Follow-up 1', 'Passando de novo por aqui, {{nome}}!', 'Segunda opção de FU1'],
      ['Break-up', 'Vou encerrar por aqui, {{nome}}.', 'Último contato'],
    ];

    const mapping = autoDetectTemplateColumnMapping(headers);
    expect(mapping.category).toBe(0);
    expect(mapping.body).toBe(1);
    expect(mapping.notes).toBe(2);
    expect(mapping.title).toBe(-1);
    expect(mapping.channel).toBe(-1);

    const preview = prepareTemplateImportPreview({
      rows,
      headers,
      mapping,
      existingTemplates: [],
      conflictMode: 'update',
    });

    expect(preview.invalid).toHaveLength(0);
    expect(preview.skipped).toHaveLength(0);
    expect(preview.toCreate).toHaveLength(3);
    expect(preview.toCreate.map((t) => t.title)).toEqual([
      'Follow-up 1',
      'Follow-up 1 (2)',
      'Break-up',
    ]);
    expect(preview.toCreate.every((t) => t.channel === 'WhatsApp')).toBe(true);
  });
});

describe('Templates de mensagens (IndexedDB e Backup v2)', () => {
  it('salva, importa, exporta no Backup v2 e restaura templates no repositório local', async () => {
    const dbName = `test_templates_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const tpl1 = createTemplateRecord({
      id: 'tpl_1',
      title: 'Follow-up 1 teste',
      category: 'Follow-up 1',
      body: 'Olá {{nome}}\nTudo certo?',
      isFavorite: true,
    });

    await crmRepository.saveMessageTemplate(tpl1, dbName);
    let state = await crmRepository.loadAll(dbName);
    expect(state.messageTemplates).toHaveLength(1);
    expect(state.messageTemplates[0].body).toBe('Olá {{nome}}\nTudo certo?');

    const backupPayload = createBackupPayload(state, '2026-12-26T18:00:00.000Z');
    const validated = validateAndParseBackup(JSON.stringify(backupPayload));
    expect(validated.ok).toBe(true);
    expect(validated.summary.templatesCount).toBe(1);
    expect(validated.data.messageTemplates).toHaveLength(1);

    await crmRepository.deleteMessageTemplate('tpl_1', dbName);
    state = await crmRepository.loadAll(dbName);
    expect(state.messageTemplates).toHaveLength(0);

    const restored = await crmRepository.restoreFromValidatedBackup(validated.data, dbName);
    expect(restored.messageTemplates).toHaveLength(1);
    expect(restored.messageTemplates[0].title).toBe('Follow-up 1 teste');
  });

  it('atualiza e exclui múltiplos templates em lote no repositório local', async () => {
    const dbName = `test_templates_bulk_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const t1 = createTemplateRecord({ id: 't1', title: 'Um', category: 'Follow-up 1', body: 'Msg 1' });
    const t2 = createTemplateRecord({ id: 't2', title: 'Dois', category: 'Follow-up 1', body: 'Msg 2' });
    const t3 = createTemplateRecord({ id: 't3', title: 'Três', category: 'Break-up', body: 'Msg 3' });

    await crmRepository.importMessageTemplatesBatch({ toCreate: [t1, t2, t3] }, dbName);

    const updated = [
      createTemplateRecord({ ...t1, category: 'Follow-up 2', isFavorite: true }),
      createTemplateRecord({ ...t2, category: 'Follow-up 2', isFavorite: true }),
    ];
    await crmRepository.bulkUpdateMessageTemplates(updated, dbName);

    let state = await crmRepository.loadAll(dbName);
    const byId = new Map(state.messageTemplates.map((t) => [t.id, t]));
    expect(byId.get('t1').category).toBe('Follow-up 2');
    expect(byId.get('t1').isFavorite).toBe(true);
    expect(byId.get('t2').category).toBe('Follow-up 2');
    expect(byId.get('t3').category).toBe('Break-up');
    expect(byId.get('t3').isFavorite).toBe(false);

    await crmRepository.bulkDeleteMessageTemplates(['t1', 't2'], dbName);
    state = await crmRepository.loadAll(dbName);
    expect(state.messageTemplates.map((t) => t.id)).toEqual(['t3']);
  });
});
