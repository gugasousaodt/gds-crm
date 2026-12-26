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

function rowToProduct(row) {
  return {
    id: row.id,
    code: row.code || '',
    name: row.name || '',
    category: row.category || 'Serviço digital',
    active: row.active !== false,
    referenceMargin: row.reference_margin !== null && row.reference_margin !== undefined ? Number(row.reference_margin) : 1,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function productToRow(p) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    category: p.category || 'Serviço digital',
    active: p.active !== false,
    reference_margin: p.referenceMargin ?? 1,
    notes: p.notes || '',
    created_at: p.createdAt,
    updated_at: p.updatedAt,
  };
}

function rowToProductPrice(row) {
  return {
    id: row.id,
    productId: row.product_id,
    startsOn: row.starts_on || '',
    endsOn: row.ends_on || '',
    listPrice: Number(row.list_price) || 0,
    notes: row.notes || '',
    createdAt: row.created_at,
  };
}

function productPriceToRow(pr) {
  return {
    id: pr.id,
    product_id: pr.productId,
    starts_on: pr.startsOn,
    ends_on: pr.endsOn || null,
    list_price: Number(pr.listPrice) || 0,
    notes: pr.notes || '',
    created_at: pr.createdAt,
  };
}

function rowToMonthlyGoal(row) {
  return {
    id: row.id,
    monthKey: row.month_key,
    productId: row.product_id,
    targetQuantity: Number(row.target_quantity) || 0,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function monthlyGoalToRow(g) {
  return {
    id: g.id,
    month_key: g.monthKey,
    product_id: g.productId,
    target_quantity: Number(g.targetQuantity) || 0,
    notes: g.notes || '',
    created_at: g.createdAt,
    updated_at: g.updatedAt,
  };
}

function rowToSale(row) {
  return {
    id: row.id,
    code: row.code || '',
    contactId: row.contact_id || null,
    clientName: row.client_name || '',
    productId: row.product_id || null,
    productName: row.product_name || '',
    saleDate: row.sale_date || '',
    quantity: Number(row.quantity) || 1,
    listPrice: Number(row.list_price) || 0,
    discount: Number(row.discount) || 0,
    surcharge: Number(row.surcharge) || 0,
    totalValue: Number(row.total_value) || 0,
    channel: row.channel || '',
    status: row.status || 'Fechada',
    expectedDeliveryDate: row.expected_delivery_date || '',
    deliveredAt: row.delivered_at || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function saleToRow(s) {
  return {
    id: s.id,
    code: s.code,
    contact_id: s.contactId || null,
    client_name: s.clientName || '',
    product_id: s.productId || null,
    product_name: s.productName || '',
    sale_date: s.saleDate,
    quantity: Number(s.quantity) || 1,
    list_price: Number(s.listPrice) || 0,
    discount: Number(s.discount) || 0,
    surcharge: Number(s.surcharge) || 0,
    total_value: Number(s.totalValue) || 0,
    channel: s.channel || '',
    status: s.status || 'Fechada',
    expected_delivery_date: s.expectedDeliveryDate || null,
    delivered_at: s.deliveredAt || null,
    notes: s.notes || '',
    created_at: s.createdAt,
    updated_at: s.updatedAt,
  };
}

function rowToReceivable(row) {
  return {
    id: row.id,
    saleId: row.sale_id || null,
    recurrenceId: row.recurrence_id || null,
    competenceMonth: row.competence_month || '',
    installmentLabel: row.installment_label || 'Integral',
    dueDate: row.due_date || '',
    expectedAmount: Number(row.expected_amount) || 0,
    receivedDate: row.received_date || '',
    receivedAmount: Number(row.received_amount) || 0,
    cardFee: Number(row.card_fee) || 0,
    paymentMethod: row.payment_method || 'PIX',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function receivableToRow(r) {
  return {
    id: r.id,
    sale_id: r.saleId || null,
    recurrence_id: r.recurrenceId || null,
    competence_month: r.competenceMonth || null,
    installment_label: r.installmentLabel || 'Integral',
    due_date: r.dueDate,
    expected_amount: Number(r.expectedAmount) || 0,
    received_date: r.receivedDate || null,
    received_amount: Number(r.receivedAmount) || 0,
    card_fee: Number(r.cardFee) || 0,
    payment_method: r.paymentMethod || 'PIX',
    notes: r.notes || '',
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

function rowToRecurrence(row) {
  return {
    id: row.id,
    contactId: row.contact_id || null,
    clientName: row.client_name || '',
    productId: row.product_id || null,
    productName: row.product_name || '',
    monthlyValue: Number(row.monthly_value) || 0,
    billingDay: Number(row.billing_day) || 10,
    paymentMethod: row.payment_method || 'PIX',
    startsOn: row.starts_on || '',
    endsOn: row.ends_on || '',
    status: row.status || 'Ativa',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function recurrenceToRow(r) {
  return {
    id: r.id,
    contact_id: r.contactId || null,
    client_name: r.clientName || '',
    product_id: r.productId || null,
    product_name: r.productName || '',
    monthly_value: Number(r.monthlyValue) || 0,
    billing_day: Number(r.billingDay) || 10,
    payment_method: r.paymentMethod || 'PIX',
    starts_on: r.startsOn,
    ends_on: r.endsOn || null,
    status: r.status || 'Ativa',
    notes: r.notes || '',
    created_at: r.createdAt,
    updated_at: r.updatedAt,
  };
}

function rowToExpense(row) {
  return {
    id: row.id,
    expenseDate: row.expense_date || '',
    dueDate: row.due_date || '',
    category: row.category || 'Outros',
    description: row.description || '',
    expenseType: row.expense_type || 'Operacional fixa',
    saleId: row.sale_id || null,
    amount: Number(row.amount) || 0,
    paidDate: row.paid_date || '',
    paidAmount: Number(row.paid_amount) || 0,
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function expenseToRow(e) {
  return {
    id: e.id,
    expense_date: e.expenseDate,
    due_date: e.dueDate || null,
    category: e.category || 'Outros',
    description: e.description || '',
    expense_type: e.expenseType || 'Operacional fixa',
    sale_id: e.saleId || null,
    amount: Number(e.amount) || 0,
    paid_date: e.paidDate || null,
    paid_amount: Number(e.paidAmount) || 0,
    notes: e.notes || '',
    created_at: e.createdAt,
    updated_at: e.updatedAt,
  };
}

function rowToMessageTemplate(row) {
  return {
    id: row.id,
    title: row.title || '',
    category: row.category || 'Geral',
    channel: row.channel || '',
    niche: row.niche || '',
    body: row.body || '',
    notes: row.notes || '',
    isFavorite: Boolean(row.is_favorite),
    sortOrder: Number(row.sort_order) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function messageTemplateToRow(t) {
  return {
    id: t.id,
    title: t.title || '',
    category: t.category || 'Geral',
    channel: t.channel || '',
    niche: t.niche || '',
    body: t.body || '',
    notes: t.notes || '',
    is_favorite: Boolean(t.isFavorite),
    sort_order: Number(t.sortOrder) || 0,
    created_at: t.createdAt,
    updated_at: t.updatedAt,
  };
}

function rowToExtractedCity(row) {
  return {
    id: row.id,
    niche: row.niche || '',
    city: row.city || '',
    state: row.state || '',
    status: row.status || 'extracted',
    extractedAt: row.extracted_at || '',
    leadsCount: Number(row.leads_count) || 0,
    source: row.source || '',
    notes: row.notes || '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function extractedCityToRow(item) {
  return {
    id: item.id,
    niche: item.niche || '',
    city: item.city || '',
    state: item.state || '',
    status: item.status || 'extracted',
    extracted_at: item.extractedAt || '',
    leads_count: Math.max(0, Math.round(Number(item.leadsCount) || 0)),
    source: item.source || '',
    notes: item.notes || '',
    created_at: item.createdAt,
    updated_at: item.updatedAt,
  };
}

function isMissingTableError(error) {
  if (!error) return false;
  const code = String(error.code || '');
  const msg = String(error.message || '');
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    msg.includes('Could not find the table') ||
    msg.includes('does not exist')
  );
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
  const [current, eventsRes] = await Promise.all([
    fetchSingleContact(contactId),
    client.from('crm_events').select('id, contact_id, type').eq('contact_id', contactId),
  ]);

  if (eventsRes.error) throw new Error(eventsRes.error.message);

  if (expectedVersion !== undefined && current.version !== expectedVersion) {
    throw new ConflictError(current);
  }

  const existingEvents = (eventsRes.data || []).map((row) => ({
    id: row.id,
    contactId: row.contact_id,
    type: row.type,
  }));

  const mutation = buildMutation(current, existingEvents);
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
    const [
      contactsRes,
      eventsRes,
      settingsRes,
      productsRes,
      pricesRes,
      goalsRes,
      salesRes,
      receivablesRes,
      expensesRes,
      recurrencesRes,
      templatesRes,
      citiesRes,
    ] = await Promise.all([
      client.from('crm_contacts').select('*').order('updated_at', { ascending: false }),
      client.from('crm_events').select('*').order('created_at', { ascending: false }),
      client.from('crm_user_settings').select('*').maybeSingle(),
      client.from('crm_products').select('*').order('code', { ascending: true }),
      client.from('crm_product_prices').select('*').order('starts_on', { ascending: false }),
      client.from('crm_monthly_goals').select('*').order('month_key', { ascending: false }),
      client.from('crm_sales').select('*').order('sale_date', { ascending: false }),
      client.from('crm_receivables').select('*').order('due_date', { ascending: true }),
      client.from('crm_expenses').select('*').order('expense_date', { ascending: false }),
      client.from('crm_recurrences').select('*').order('created_at', { ascending: false }),
      client
        .from('crm_message_templates')
        .select('*')
        .order('is_favorite', { ascending: false })
        .order('sort_order', { ascending: true })
        .order('title', { ascending: true }),
      client
        .from('crm_extracted_cities')
        .select('*')
        .order('updated_at', { ascending: false }),
    ]);

    if (contactsRes.error) throw new Error(contactsRes.error.message);
    if (eventsRes.error) throw new Error(eventsRes.error.message);
    if (settingsRes.error) throw new Error(settingsRes.error.message);

    const financeErrors = [
      productsRes.error,
      pricesRes.error,
      goalsRes.error,
      salesRes.error,
      receivablesRes.error,
      expensesRes.error,
    ].filter(Boolean);

    const financeSchemaMissing = financeErrors.some(isMissingTableError);
    if (financeErrors.length > 0 && !financeSchemaMissing) {
      throw new Error(financeErrors[0].message);
    }

    const recurrencesMissing = isMissingTableError(recurrencesRes.error);
    if (recurrencesRes.error && !recurrencesMissing) {
      throw new Error(recurrencesRes.error.message);
    }

    const templatesSchemaMissing = isMissingTableError(templatesRes.error);
    if (templatesRes.error && !templatesSchemaMissing) {
      throw new Error(templatesRes.error.message);
    }

    const extractedCitiesSchemaMissing = isMissingTableError(citiesRes.error);
    if (citiesRes.error && !extractedCitiesSchemaMissing) {
      throw new Error(citiesRes.error.message);
    }

    return {
      contacts: (contactsRes.data || []).map(rowToContact),
      events: (eventsRes.data || []).map(rowToEvent),
      customStages: {
        ...defaultCustomStages(),
        ...(settingsRes.data?.custom_stages || {}),
      },
      preferences: settingsRes.data?.preferences || {},
      meta: settingsRes.data?.meta || { lastBackupAt: null },
      messageTemplates: templatesSchemaMissing
        ? []
        : (templatesRes.data || []).map(rowToMessageTemplate),
      templatesSchemaMissing,
      extractedCities: extractedCitiesSchemaMissing
        ? []
        : (citiesRes.data || []).map(rowToExtractedCity),
      extractedCitiesSchemaMissing,
      finance: financeSchemaMissing
        ? {
            products: [],
            productPrices: [],
            monthlyGoals: [],
            sales: [],
            receivables: [],
            expenses: [],
            recurrences: [],
            schemaMissing: true,
          }
        : {
            products: (productsRes.data || []).map(rowToProduct),
            productPrices: (pricesRes.data || []).map(rowToProductPrice),
            monthlyGoals: (goalsRes.data || []).map(rowToMonthlyGoal),
            sales: (salesRes.data || []).map(rowToSale),
            receivables: (receivablesRes.data || []).map(rowToReceivable),
            expenses: (expensesRes.data || []).map(rowToExpense),
            recurrences: recurrencesMissing ? [] : (recurrencesRes.data || []).map(rowToRecurrence),
            schemaMissing: false,
          },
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
      buildMutation: (current, existingEvents) => {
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
            nowIso,
            existingEvents
          );
          if (transition) {
            return {
              updatedContact: transition.updatedContact,
              events: transition.event ? [transition.event] : [],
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
      buildMutation: (current, existingEvents) => {
        const transition = buildStageTransition(current, newStage, nowIso, existingEvents);
        if (!transition) return null;
        return {
          updatedContact: transition.updatedContact,
          events: transition.event ? [transition.event] : [],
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
        return {
          updatedContact: result.updatedContact,
          events: result.events || [result.event],
        };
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
        return {
          updatedContact: result.updatedContact,
          events: result.events || [result.event],
        };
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

  async savePreferences(nextPreferences) {
    const client = requireClient();
    const settings = await fetchSettings();
    const nowIso = new Date().toISOString();
    const merged = nextPreferences && typeof nextPreferences === 'object' ? nextPreferences : {};

    const { error } = await client.from('crm_user_settings').upsert(
      {
        custom_stages: settings.customStages,
        preferences: merged,
        meta: settings.meta,
        updated_at: nowIso,
      },
      { onConflict: 'user_id' }
    );
    if (error) throw new Error(error.message);

    broadcastRemoteChange({ type: 'settings_updated', key: 'preferences' });
    return merged;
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

    if (validatedData.finance && typeof validatedData.finance === 'object') {
      const fin = validatedData.finance;
      if (Array.isArray(fin.products) && fin.products.length > 0) {
        await client.from('crm_products').upsert(fin.products.map(productToRow));
      }
      if (Array.isArray(fin.productPrices) && fin.productPrices.length > 0) {
        await client.from('crm_product_prices').upsert(fin.productPrices.map(productPriceToRow));
      }
      if (Array.isArray(fin.monthlyGoals) && fin.monthlyGoals.length > 0) {
        await client.from('crm_monthly_goals').upsert(fin.monthlyGoals.map(monthlyGoalToRow));
      }
      if (Array.isArray(fin.sales) && fin.sales.length > 0) {
        await client.from('crm_sales').upsert(fin.sales.map(saleToRow));
      }
      if (Array.isArray(fin.receivables) && fin.receivables.length > 0) {
        await client.from('crm_receivables').upsert(fin.receivables.map(receivableToRow));
      }
      if (Array.isArray(fin.expenses) && fin.expenses.length > 0) {
        await client.from('crm_expenses').upsert(fin.expenses.map(expenseToRow));
      }
      if (Array.isArray(fin.recurrences) && fin.recurrences.length > 0) {
        await client.from('crm_recurrences').upsert(fin.recurrences.map(recurrenceToRow));
      }
    }

    if (Array.isArray(validatedData.messageTemplates) && validatedData.messageTemplates.length > 0) {
      const { error: tplErr } = await client
        .from('crm_message_templates')
        .upsert(validatedData.messageTemplates.map(messageTemplateToRow));
      if (tplErr && !isMissingTableError(tplErr)) {
        throw new Error(tplErr.message);
      }
    }

    if (Array.isArray(validatedData.extractedCities) && validatedData.extractedCities.length > 0) {
      const { error: cityErr } = await client
        .from('crm_extracted_cities')
        .upsert(validatedData.extractedCities.map(extractedCityToRow));
      if (cityErr && !isMissingTableError(cityErr)) {
        throw new Error(cityErr.message);
      }
    }

    broadcastRemoteChange({ type: 'database_restored' });
    return this.loadAll();
  },

  // --- Módulo Financeiro e Comercial ---

  async saveProduct(product, initialPrice = null) {
    const client = requireClient();
    const { error: prodErr } = await client.from('crm_products').upsert(productToRow(product));
    if (prodErr) throw new Error(prodErr.message);

    if (initialPrice) {
      const { error: priceErr } = await client
        .from('crm_product_prices')
        .upsert(productPriceToRow(initialPrice));
      if (priceErr) throw new Error(priceErr.message);
    }

    broadcastRemoteChange({ type: 'finance_updated' });
    return { product, productPrice: initialPrice || null };
  },

  async deleteProduct(productId) {
    const client = requireClient();
    const { error } = await client.from('crm_products').delete().eq('id', productId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { productId };
  },

  async saveProductPrice(priceRecord, updatedPreviousPrice = null) {
    const client = requireClient();
    const rows = [productPriceToRow(priceRecord)];
    if (updatedPreviousPrice) rows.push(productPriceToRow(updatedPreviousPrice));
    const { error } = await client.from('crm_product_prices').upsert(rows);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { productPrice: priceRecord, updatedPreviousPrice };
  },

  async deleteProductPrice(priceId) {
    const client = requireClient();
    const { error } = await client.from('crm_product_prices').delete().eq('id', priceId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { priceId };
  },

  async saveMonthlyGoal(goal) {
    const client = requireClient();
    const { error } = await client
      .from('crm_monthly_goals')
      .upsert(monthlyGoalToRow(goal), { onConflict: 'user_id,month_key,product_id' });
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { goal };
  },

  async saveMonthlyGoalsBatch(goals = []) {
    if (!goals.length) return { goals: [] };
    const client = requireClient();
    const { error } = await client
      .from('crm_monthly_goals')
      .upsert(goals.map(monthlyGoalToRow), { onConflict: 'user_id,month_key,product_id' });
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { goals };
  },

  async deleteMonthlyGoal(goalId) {
    const client = requireClient();
    const { error } = await client.from('crm_monthly_goals').delete().eq('id', goalId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { goalId };
  },

  async saveSaleWithReceivables(sale, receivables = []) {
    const client = requireClient();
    const { error: saleErr } = await client.from('crm_sales').upsert(saleToRow(sale));
    if (saleErr) throw new Error(saleErr.message);

    if (receivables.length > 0) {
      const { error: recErr } = await client
        .from('crm_receivables')
        .upsert(receivables.map(receivableToRow));
      if (recErr) throw new Error(recErr.message);
    }

    broadcastRemoteChange({ type: 'finance_updated' });
    return { sale, receivables };
  },

  async saveSale(sale) {
    const client = requireClient();
    const { error } = await client.from('crm_sales').upsert(saleToRow(sale));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { sale };
  },

  async deleteSale(saleId) {
    const client = requireClient();
    const { error } = await client.from('crm_sales').delete().eq('id', saleId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { saleId };
  },

  async saveReceivable(receivable) {
    const client = requireClient();
    const { error } = await client.from('crm_receivables').upsert(receivableToRow(receivable));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { receivable };
  },

  async deleteReceivable(receivableId) {
    const client = requireClient();
    const { error } = await client.from('crm_receivables').delete().eq('id', receivableId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { receivableId };
  },

  async saveExpense(expense) {
    const client = requireClient();
    const { error } = await client.from('crm_expenses').upsert(expenseToRow(expense));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { expense };
  },

  async deleteExpense(expenseId) {
    const client = requireClient();
    const { error } = await client.from('crm_expenses').delete().eq('id', expenseId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { expenseId };
  },

  async saveRecurrence(recurrence) {
    const client = requireClient();
    const { error } = await client.from('crm_recurrences').upsert(recurrenceToRow(recurrence));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { recurrence };
  },

  async deleteRecurrence(recurrenceId) {
    const client = requireClient();
    const { error } = await client.from('crm_recurrences').delete().eq('id', recurrenceId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { recurrenceId };
  },

  async saveReceivablesBatch(receivables = []) {
    if (!receivables.length) return { receivables: [] };
    const client = requireClient();
    const { error } = await client
      .from('crm_receivables')
      .upsert(receivables.map(receivableToRow));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'finance_updated' });
    return { receivables };
  },

  // --- Templates de Mensagens ---

  async saveMessageTemplate(template) {
    const client = requireClient();
    const { error } = await client
      .from('crm_message_templates')
      .upsert(messageTemplateToRow(template));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'templates_updated' });
    return { template };
  },

  async deleteMessageTemplate(templateId) {
    const client = requireClient();
    const { error } = await client
      .from('crm_message_templates')
      .delete()
      .eq('id', templateId);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'templates_updated' });
    return { templateId };
  },

  async bulkDeleteMessageTemplates(templateIds = []) {
    if (!Array.isArray(templateIds) || templateIds.length === 0) {
      return { deletedIds: [] };
    }
    const client = requireClient();
    const { error } = await client
      .from('crm_message_templates')
      .delete()
      .in('id', templateIds);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'templates_updated' });
    return { deletedIds: templateIds };
  },

  async bulkUpdateMessageTemplates(templates = []) {
    if (!Array.isArray(templates) || templates.length === 0) {
      return { templates: [] };
    }
    const client = requireClient();
    const { error } = await client
      .from('crm_message_templates')
      .upsert(templates.map(messageTemplateToRow));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'templates_updated' });
    return { templates };
  },

  async importMessageTemplatesBatch({ toCreate = [], toUpdate = [], replaceAll = false } = {}) {
    const client = requireClient();
    if (replaceAll) {
      const { error: delErr } = await client
        .from('crm_message_templates')
        .delete()
        .neq('id', '');
      if (delErr) throw new Error(delErr.message);
    }

    const rows = [...toCreate, ...toUpdate].map(messageTemplateToRow);
    if (rows.length > 0) {
      const { error } = await client.from('crm_message_templates').upsert(rows);
      if (error) throw new Error(error.message);
    }

    broadcastRemoteChange({ type: 'templates_updated' });
    return { createdCount: toCreate.length, updatedCount: toUpdate.length, replaceAll };
  },

  // --- Cidades Extraídas ---

  async saveExtractedCity(record) {
    const client = requireClient();
    const { error } = await client
      .from('crm_extracted_cities')
      .upsert(extractedCityToRow(record));
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'extracted_cities_updated' });
    return { extractedCity: record };
  },

  async deleteExtractedCity(id) {
    const client = requireClient();
    const { error } = await client
      .from('crm_extracted_cities')
      .delete()
      .eq('id', id);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'extracted_cities_updated' });
    return { id };
  },

  async bulkDeleteExtractedCities(ids = []) {
    if (!Array.isArray(ids) || ids.length === 0) return { deletedIds: [] };
    const client = requireClient();
    const { error } = await client
      .from('crm_extracted_cities')
      .delete()
      .in('id', ids);
    if (error) throw new Error(error.message);
    broadcastRemoteChange({ type: 'extracted_cities_updated' });
    return { deletedIds: ids };
  },
};
