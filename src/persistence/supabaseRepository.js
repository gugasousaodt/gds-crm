import { createBackupPayload, validateAndParseBackup } from '../domain/backup.js';
import { DEFAULT_STAGES, WALLETS } from '../domain/constants.js';
import {
  buildCloseContact,
  buildCloseSale,
  buildCompleteAction,
  buildManualEvent,
  buildReactivateContact,
  buildRescheduleAction,
  buildStageTransition,
  createContactRecord,
  normalizeQualification,
  validateContactData,
  validateQuickLead,
} from '../domain/contacts.js';
import { broadcastRemoteChange, ConflictError, NotFoundError } from './db.js';
import { supabase } from './supabaseClient.js';

function defaultCustomStages() {
  return {
    [WALLETS.TRIAGE]: [],
    [WALLETS.PROSPECTION]: [],
    [WALLETS.CLIENTS]: [],
    [WALLETS.CLOSED]: [],
  };
}

function rowToContact(row) {
  return {
    id: row.id,
    version: Number(row.version) || 1,
    businessName: row.business_name || '',
    contactName: row.contact_name || '',
    niche: row.niche || '',
    group: row.wallet_group || WALLETS.PROSPECTION,
    stage: row.stage || DEFAULT_STAGES[WALLETS.PROSPECTION][0],
    instagram: row.instagram || '',
    whatsapp: row.whatsapp || '',
    email: row.email || '',
    website: row.website || '',
    legacyContactRaw: row.legacy_contact_raw || '',
    nextAction: row.next_action || '',
    nextActionDue: row.next_action_due || '',
    solutionInterest: row.solution_interest || '',
    leadOrigin: row.lead_origin || '',
    approachChannel: row.approach_channel || '',
    previewUrl: row.preview_url || '',
    proposalUrl: row.proposal_url || '',
    negotiatedValue:
      row.negotiated_value !== null && row.negotiated_value !== undefined
        ? Number(row.negotiated_value)
        : null,
    contractedService: row.contracted_service || '',
    contractedValue:
      row.contracted_value !== null && row.contracted_value !== undefined
        ? Number(row.contracted_value)
        : null,
    receivedValue:
      row.received_value !== null && row.received_value !== undefined
        ? Number(row.received_value)
        : null,
    closedWonAt: row.closed_won_at || null,
    closureType: row.closure_type || '',
    closureReason: row.closure_reason || '',
    closureNote: row.closure_note || '',
    doNotContact: Boolean(row.do_not_contact),
    qualification: normalizeQualification(row.qualification),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToEvent(row) {
  return {
    id: row.id,
    contactId: row.contact_id,
    type: row.type,
    occurredAt: row.occurred_at || null,
    dateProven: row.date_proven !== false && Boolean(row.occurred_at),
    summary: row.summary || '',
    details: row.details || '',
    meta: row.meta && typeof row.meta === 'object' ? row.meta : {},
  };
}

function requireClient() {
  if (!supabase) {
    throw new Error('Cliente Supabase não configurado.');
  }
  return supabase;
}

function maybeMergeCustomStage(currentStages, group, stage) {
  const base = { ...defaultCustomStages(), ...(currentStages || {}) };
  if (!group || !stage) return { changed: false, value: base };
  const defaults = (DEFAULT_STAGES[group] || []).map((s) => s.toLowerCase());
  if (defaults.includes(stage.toLowerCase())) return { changed: false, value: base };
  const existing = Array.isArray(base[group]) ? base[group] : [];
  if (existing.some((s) => s.toLowerCase() === stage.toLowerCase())) {
    return { changed: false, value: base };
  }
  return {
    changed: true,
    value: {
      ...base,
      [group]: [...existing, stage],
    },
  };
}

function handleRpcError(error) {
  if (!error) return;
  const msg = String(error.message || '');
  if (error.code === '40001' || msg.includes('CONFLICT')) {
    throw new ConflictError(null);
  }
  if (error.code === 'P0002') {
    throw new NotFoundError();
  }
  throw new Error(msg || 'Não foi possível salvar os dados no servidor.');
}

async function fetchSingleContact(contactId) {
  const client = requireClient();
  const { data, error } = await client
    .from('crm_contacts')
    .select('*')
    .eq('id', contactId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new NotFoundError();
  return rowToContact(data);
}

async function fetchSettings() {
  const client = requireClient();
  const { data, error } = await client.from('crm_user_settings').select('*').maybeSingle();
  if (error) throw new Error(error.message);
  return {
    customStages: { ...defaultCustomStages(), ...(data?.custom_stages || {}) },
    preferences: data?.preferences || {},
    meta: data?.meta || { lastBackupAt: null },
  };
}

async function saveAtomicMutation({ contactId, expectedVersion, buildMutation }) {
  const client = requireClient();
  const current = await fetchSingleContact(contactId);

  if (expectedVersion !== undefined && current.version !== expectedVersion) {
    throw new ConflictError(current);
  }

  const mutation = buildMutation(current);
  if (!mutation || !mutation.updatedContact) {
    return { contact: current, events: [], customStages: null };
  }

  const settings = await fetchSettings();
  const stageCheck = maybeMergeCustomStage(
    settings.customStages,
    mutation.updatedContact.group,
    mutation.updatedContact.stage
  );

  const eventsToAdd = Array.isArray(mutation.events) ? mutation.events : [];

  const { data, error } = await client.rpc('crm_save_contact_with_events', {
    p_contact: mutation.updatedContact,
    p_events: eventsToAdd,
    p_expected_version: expectedVersion ?? current.version,
    p_custom_stages: stageCheck.changed ? stageCheck.value : null,
  });

  if (error) handleRpcError(error);

  const savedContact = {
    ...mutation.updatedContact,
    version: Number(data?.version) || current.version + 1,
  };

  broadcastRemoteChange({
    type: 'contact_updated',
    contactId,
    version: savedContact.version,
  });

  return {
    contact: savedContact,
    events: eventsToAdd,
    customStages: stageCheck.changed ? stageCheck.value : null,
  };
}

export const supabaseRepository = {
  async loadAll() {
    const client = requireClient();
    const [contactsRes, eventsRes, settingsRes] = await Promise.all([
      client.from('crm_contacts').select('*').order('updated_at', { ascending: false }),
      client.from('crm_events').select('*').order('created_at', { ascending: false }),
      client.from('crm_user_settings').select('*').maybeSingle(),
    ]);

    if (contactsRes.error) throw new Error(contactsRes.error.message);
    if (eventsRes.error) throw new Error(eventsRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    return {
      contacts: (contactsRes.data || []).map(rowToContact),
      events: (eventsRes.data || []).map(rowToEvent),
      customStages: {
        ...defaultCustomStages(),
        ...(settingsRes.data?.custom_stages || {}),
      },
      preferences: settingsRes.data?.preferences || {},
      meta: settingsRes.data?.meta || { lastBackupAt: null },
    };
  },

  async createLead(input) {
    const check = validateQuickLead(input);
    if (!check.valid) {
      const err = new Error(Object.values(check.errors)[0]);
      err.fieldErrors = check.errors;
      throw err;
    }

    const client = requireClient();
    const nowIso = new Date().toISOString();
    const record = createContactRecord(input, nowIso);
    const settings = await fetchSettings();
    const stageCheck = maybeMergeCustomStage(settings.customStages, record.group, record.stage);

    const { data, error } = await client.rpc('crm_save_contact_with_events', {
      p_contact: record,
      p_events: [],
      p_expected_version: null,
      p_custom_stages: stageCheck.changed ? stageCheck.value : null,
    });

    if (error) handleRpcError(error);

    const saved = { ...record, version: Number(data?.version) || 1 };
    broadcastRemoteChange({ type: 'contact_created', contactId: saved.id });
    return {
      contact: saved,
      events: [],
      customStages: stageCheck.changed ? stageCheck.value : null,
    };
  },

  async updateContact(contactId, patch, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const merged = {
          ...current,
          ...patch,
          qualification: patch.qualification
            ? { ...current.qualification, ...patch.qualification }
            : current.qualification,
          updatedAt: nowIso,
        };
        const check = validateContactData(merged);
        if (!check.valid) {
          const err = new Error(Object.values(check.errors)[0]);
          err.fieldErrors = check.errors;
          throw err;
        }
        if (patch.stage && patch.stage !== current.stage) {
          const transition = buildStageTransition(
            { ...merged, stage: current.stage },
            patch.stage,
            nowIso
          );
          if (transition) {
            return {
              updatedContact: transition.updatedContact,
              events: [transition.event],
            };
          }
        }
        return { updatedContact: merged, events: [] };
      },
    });
  },

  async changeStage(contactId, newStage, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const transition = buildStageTransition(current, newStage, nowIso);
        if (!transition) return null;
        return {
          updatedContact: transition.updatedContact,
          events: [transition.event],
        };
      },
    });
  },

  async completeNextAction(contactId, payload, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildCompleteAction(current, payload, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async rescheduleNextAction(contactId, payload, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildRescheduleAction(current, payload, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async recordManualEvent(contactId, payload, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildManualEvent(current, payload, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async registerSale(contactId, payload, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildCloseSale(current, payload, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async closeContact(contactId, payload, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildCloseContact(current, payload, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async reactivateContact(contactId, targetGroup, expectedVersion) {
    const nowIso = new Date().toISOString();
    return saveAtomicMutation({
      contactId,
      expectedVersion,
      buildMutation: (current) => {
        const result = buildReactivateContact(current, targetGroup, nowIso);
        return { updatedContact: result.updatedContact, events: [result.event] };
      },
    });
  },

  async bulkCreateContacts(contacts = []) {
    if (!Array.isArray(contacts) || contacts.length === 0) return [];
    const client = requireClient();
    const rows = contacts.map((c) => ({
      id: c.id,
      version: c.version || 1,
      business_name: c.businessName || '',
      contact_name: c.contactName || '',
      niche: c.niche || '',
      wallet_group: c.group || WALLETS.TRIAGE,
      stage: c.stage || DEFAULT_STAGES[WALLETS.TRIAGE][0],
      instagram: c.instagram || '',
      whatsapp: c.whatsapp || '',
      email: c.email || '',
      website: c.website || '',
      legacy_contact_raw: c.legacyContactRaw || '',
      next_action: c.nextAction || '',
      next_action_due: c.nextActionDue || '',
      solution_interest: c.solutionInterest || '',
      lead_origin: c.leadOrigin || '',
      approach_channel: c.approachChannel || '',
      preview_url: c.previewUrl || '',
      proposal_url: c.proposalUrl || '',
      negotiated_value: c.negotiatedValue ?? null,
      contracted_service: c.contractedService || '',
      contracted_value: c.contractedValue ?? null,
      received_value: c.receivedValue ?? null,
      closed_won_at: c.closedWonAt || null,
      closure_type: c.closureType || '',
      closure_reason: c.closureReason || '',
      closure_note: c.closureNote || '',
      do_not_contact: Boolean(c.doNotContact),
      qualification: c.qualification || {},
      created_at: c.createdAt,
      updated_at: c.updatedAt,
    }));

    // Insere em blocos de 100 para planilhas grandes
    const inserted = [];
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100);
      const { data, error } = await client.from('crm_contacts').insert(chunk).select('*');
      if (error) throw new Error(error.message || 'Erro ao importar contatos no servidor.');
      inserted.push(...(data || []).map(rowToContact));
    }

    broadcastRemoteChange({ type: 'contacts_bulk_created', count: inserted.length });
    return inserted;
  },

  async promoteContactsToProspection(contactIds = []) {
    if (!Array.isArray(contactIds) || contactIds.length === 0) return [];
    const client = requireClient();
    const nowIso = new Date().toISOString();
    const targetStage = DEFAULT_STAGES[WALLETS.PROSPECTION][0];

    const { data, error } = await client
      .from('crm_contacts')
      .update({
        wallet_group: WALLETS.PROSPECTION,
        stage: targetStage,
        updated_at: nowIso,
      })
      .in('id', contactIds)
      .select('*');

    if (error) throw new Error(error.message || 'Erro ao mover contatos para Prospecção.');
    const updated = (data || []).map(rowToContact);
    broadcastRemoteChange({ type: 'contacts_promoted', count: updated.length });
    return updated;
  },

  async bulkDeleteContacts(contactIds = []) {
    if (!Array.isArray(contactIds) || contactIds.length === 0) return true;
    const client = requireClient();
    const { error } = await client.from('crm_contacts').delete().in('id', contactIds);
    if (error) throw new Error(error.message || 'Erro ao descartar contatos.');
    broadcastRemoteChange({ type: 'contacts_bulk_deleted', count: contactIds.length });
    return true;
  },

  async deleteContact(contactId) {
    const client = requireClient();
    // Foreign key em crm_events usa ON DELETE CASCADE, removendo todo o histórico vinculado
    const { error } = await client.from('crm_contacts').delete().eq('id', contactId);
    if (error) {
      throw new Error(error.message || 'Não foi possível excluir o contato.');
    }
    broadcastRemoteChange({ type: 'contact_deleted', contactId });
    return true;
  },

  async updateEvent(eventId, patch) {
    const client = requireClient();
    const updateBody = {};
    if (patch.summary !== undefined) updateBody.summary = String(patch.summary).trim();
    if (patch.details !== undefined) updateBody.details = String(patch.details).trim();
    if (patch.occurredAt !== undefined) {
      updateBody.occurred_at = patch.occurredAt || null;
      updateBody.date_proven = Boolean(patch.occurredAt);
    }

    const { data, error } = await client
      .from('crm_events')
      .update(updateBody)
      .eq('id', eventId)
      .select('*')
      .single();

    if (error) throw new Error(error.message || 'Não foi possível atualizar o registro.');
    broadcastRemoteChange({ type: 'event_updated', eventId });
    return rowToEvent(data);
  },

  async deleteEvent(eventId) {
    const client = requireClient();
    const { error } = await client.from('crm_events').delete().eq('id', eventId);
    if (error) throw new Error(error.message || 'Não foi possível excluir o registro.');
    broadcastRemoteChange({ type: 'event_deleted', eventId });
    return true;
  },

  async addCustomStage(group, stageName) {
    const clean = (stageName || '').trim();
    if (!clean) throw new Error('Informe o nome da nova etapa.');

    const client = requireClient();
    const settings = await fetchSettings();
    const check = maybeMergeCustomStage(settings.customStages, group, clean);
    if (check.changed) {
      const { error } = await client
        .from('crm_user_settings')
        .upsert(
          {
            custom_stages: check.value,
            preferences: settings.preferences,
            meta: settings.meta,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'user_id' }
        );
      if (error) throw new Error(error.message);
      broadcastRemoteChange({ type: 'settings_updated' });
    }
    return check.value;
  },

  async renameCustomStage(group, oldName, newName) {
    const fromStage = (oldName || '').trim();
    const toStage = (newName || '').trim();
    if (!fromStage || !toStage) throw new Error('Informe o novo nome da etapa.');

    const client = requireClient();
    const settings = await fetchSettings();
    const list = Array.isArray(settings.customStages[group]) ? settings.customStages[group] : [];
    const defaults = (DEFAULT_STAGES[group] || []).map((s) => s.toLowerCase());

    if (defaults.includes(toStage.toLowerCase())) {
      throw new Error('Já existe uma etapa padrão com esse nome.');
    }
    const duplicate = list.some(
      (s) => s.toLowerCase() === toStage.toLowerCase() && s.toLowerCase() !== fromStage.toLowerCase()
    );
    if (duplicate) {
      throw new Error('Já existe outra etapa personalizada com esse nome.');
    }

    const nowIso = new Date().toISOString();
    const nextList = list.some((s) => s.toLowerCase() === fromStage.toLowerCase())
      ? list.map((s) => (s.toLowerCase() === fromStage.toLowerCase() ? toStage : s))
      : [...list, toStage];
    const nextStages = { ...settings.customStages, [group]: nextList };

    const { data: updatedRows, error: contactsErr } = await client
      .from('crm_contacts')
      .update({ stage: toStage, updated_at: nowIso })
      .eq('wallet_group', group)
      .eq('stage', fromStage)
      .select('*');

    if (contactsErr) throw new Error(contactsErr.message);

    const { error: settingsErr } = await client.from('crm_user_settings').upsert(
      {
        custom_stages: nextStages,
        preferences: settings.preferences,
        meta: settings.meta,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    if (settingsErr) throw new Error(settingsErr.message);

    broadcastRemoteChange({ type: 'settings_updated' });
    return {
      customStages: nextStages,
      updatedContacts: (updatedRows || []).map(rowToContact),
    };
  },

  async deleteCustomStage(group, stageName, replacementStage = '') {
    const targetStage = (stageName || '').trim();
    const fallbackStage = (replacementStage || '').trim() || (DEFAULT_STAGES[group] || [])[0] || '';
    if (!targetStage) throw new Error('Etapa inválida.');

    const client = requireClient();
    const settings = await fetchSettings();
    const list = Array.isArray(settings.customStages[group]) ? settings.customStages[group] : [];
    const nowIso = new Date().toISOString();
    const nextStages = {
      ...settings.customStages,
      [group]: list.filter((s) => s.toLowerCase() !== targetStage.toLowerCase()),
    };

    const { data: updatedRows, error: contactsErr } = await client
      .from('crm_contacts')
      .update({ stage: fallbackStage, updated_at: nowIso })
      .eq('wallet_group', group)
      .eq('stage', targetStage)
      .select('*');

    if (contactsErr) throw new Error(contactsErr.message);

    const { error: settingsErr } = await client.from('crm_user_settings').upsert(
      {
        custom_stages: nextStages,
        preferences: settings.preferences,
        meta: settings.meta,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    if (settingsErr) throw new Error(settingsErr.message);

    broadcastRemoteChange({ type: 'settings_updated' });
    return {
      customStages: nextStages,
      updatedContacts: (updatedRows || []).map(rowToContact),
    };
  },

  async exportBackup() {
    const state = await this.loadAll();
    const nowIso = new Date().toISOString();
    const payload = createBackupPayload(state, nowIso);
    const nextMeta = { ...(state.meta || {}), lastBackupAt: nowIso };

    const client = requireClient();
    await client.from('crm_user_settings').upsert(
      {
        custom_stages: state.customStages,
        preferences: state.preferences,
        meta: nextMeta,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );

    return { payload, meta: nextMeta };
  },

  validateBackupText(rawText) {
    return validateAndParseBackup(rawText);
  },

  async restoreFromValidatedBackup(validatedData) {
    const client = requireClient();
    const { error } = await client.rpc('crm_restore_backup', {
      p_contacts: validatedData.contacts || [],
      p_events: validatedData.events || [],
      p_custom_stages: validatedData.customStages || defaultCustomStages(),
      p_preferences: validatedData.preferences || {},
    });
    if (error) handleRpcError(error);
    broadcastRemoteChange({ type: 'database_restored' });
    return this.loadAll();
  },
};
