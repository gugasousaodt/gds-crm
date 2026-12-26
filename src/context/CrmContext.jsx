import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { WALLETS } from '../domain/constants.js';
import { getLocalDateString } from '../domain/dates.js';
import { formatMonthLabel, getMonthKey } from '../domain/finance.js';
import {
  buildStarterTemplatesRecords,
  createTemplateRecord,
  prepareTemplateImportPreview,
} from '../domain/templates.js';
import {
  createExtractedCityRecord,
  EXTRACTED_CITY_STATUS,
  findMatchingExtractedCity,
  getExtractedCityKey,
} from '../domain/extractedCities.js';
import { ConflictError, subscribeRemoteChanges } from '../persistence/db.js';
import { crmRepository } from '../persistence/repository.js';
import { supabaseRepository } from '../persistence/supabaseRepository.js';

const CrmContext = createContext(null);

const INITIAL_FILTERS = {
  hoje: { strategy: 'all' },
  triagem: { search: '', niche: '', origin: '', channel: '' },
  prospeccao: { search: '', stage: '', niche: '', channel: '', dateFilter: '', customDate: '' },
  clientes: { search: '', stage: '', niche: '', channel: '', dateFilter: '', customDate: '' },
  encerrados: {
    search: '',
    stage: '',
    niche: '',
    channel: '',
    closureType: '',
    dateFilter: '',
    customDate: '',
  },
  indicadores: {
    periodKey: '30d',
    customStart: '',
    customEnd: '',
    niche: '',
    channel: '',
    groupBy: 'niche',
  },
};

export function CrmProvider({
  children,
  storageMode = 'local',
  authUser = null,
  onSignOut = null,
  onRequestCloudLogin = null,
}) {
  const repo = storageMode === 'supabase' ? supabaseRepository : crmRepository;
  const [contacts, setContacts] = useState([]);
  const [events, setEvents] = useState([]);
  const [customStages, setCustomStages] = useState({
    [WALLETS.TRIAGE]: [],
    [WALLETS.PROSPECTION]: [],
    [WALLETS.CLIENTS]: [],
    [WALLETS.CLOSED]: [],
  });
  const [preferences, setPreferences] = useState({});
  const [meta, setMeta] = useState({ lastBackupAt: null });
  const [messageTemplates, setMessageTemplates] = useState([]);
  const [templatesSchemaMissing, setTemplatesSchemaMissing] = useState(false);
  const [extractedCities, setExtractedCities] = useState([]);
  const [extractedCitiesSchemaMissing, setExtractedCitiesSchemaMissing] = useState(false);
  const [finance, setFinance] = useState({
    products: [],
    productPrices: [],
    monthlyGoals: [],
    sales: [],
    receivables: [],
    expenses: [],
    recurrences: [],
    schemaMissing: false,
  });
  const [financeSubTab, setFinanceSubTab] = useState('painel');
  const [indicatorsSubTab, setIndicatorsSubTab] = useState('funil');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const [activeView, setActiveView] = useState('hoje');
  const [selectedContactId, setSelectedContactId] = useState(null);
  const [filtersByView, setFiltersByView] = useState(INITIAL_FILTERS);
  const [quickLeadOpen, setQuickLeadOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [remoteRevision, setRemoteRevision] = useState(0);

  // Referência do botão/linha que abriu a ficha lateral para restaurar foco ao fechar
  const drawerTriggerRef = useRef(null);
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message, tone = 'default') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ id: Date.now(), message, tone });
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 3600);
  }, []);

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast(null);
  }, []);

  const refreshAll = useCallback(async ({ silent = false } = {}) => {
    if (!silent) setLoading(true);
    try {
      const state = await repo.loadAll();
      setContacts(state.contacts);
      setEvents(state.events);
      setCustomStages(state.customStages);
      setPreferences(state.preferences);
      setMeta(state.meta || { lastBackupAt: null });
      setMessageTemplates(state.messageTemplates || []);
      setTemplatesSchemaMissing(Boolean(state.templatesSchemaMissing));
      setExtractedCities(state.extractedCities || []);
      setExtractedCitiesSchemaMissing(Boolean(state.extractedCitiesSchemaMissing));
      if (state.finance) {
        setFinance(state.finance);
      }
      setLoadError(null);
      return state;
    } catch (err) {
      setLoadError(err?.message || 'Não foi possível carregar os dados.');
      return null;
    } finally {
      if (!silent) setLoading(false);
    }
  }, [repo]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Sincronização entre abas abertas do mesmo navegador
  useEffect(() => {
    const unsubscribe = subscribeRemoteChanges(async () => {
      await refreshAll({ silent: true });
      setRemoteRevision((prev) => prev + 1);
    });
    return unsubscribe;
  }, [refreshAll]);

  const applyMutationResult = useCallback((result) => {
    if (!result) return;
    if (result.contact) {
      setContacts((prev) => {
        const exists = prev.some((c) => c.id === result.contact.id);
        if (exists) {
          return prev.map((c) => (c.id === result.contact.id ? result.contact : c));
        }
        return [result.contact, ...prev];
      });
    }
    if (Array.isArray(result.events) && result.events.length > 0) {
      setEvents((prev) => [...result.events, ...prev]);
    }
    if (result.customStages) {
      setCustomStages(result.customStages);
    }
  }, []);

  const openContact = useCallback((contactId, triggerElement = null) => {
    drawerTriggerRef.current = triggerElement || document.activeElement;
    setSelectedContactId(contactId);
  }, []);

  const closeContact = useCallback(() => {
    setSelectedContactId(null);
    const trigger = drawerTriggerRef.current;
    drawerTriggerRef.current = null;
    if (trigger && typeof trigger.focus === 'function' && document.contains(trigger)) {
      requestAnimationFrame(() => {
        trigger.focus();
      });
    }
  }, []);

  const updateViewFilter = useCallback((viewKey, patch) => {
    setFiltersByView((prev) => ({
      ...prev,
      [viewKey]: {
        ...prev[viewKey],
        ...patch,
      },
    }));
  }, []);

  const resetViewFilters = useCallback((viewKey) => {
    setFiltersByView((prev) => ({
      ...prev,
      [viewKey]: { ...INITIAL_FILTERS[viewKey] },
    }));
  }, []);

  const createLead = useCallback(
    async (input) => {
      const result = await repo.createLead(input);
      applyMutationResult(result);
      showToast('Lead cadastrado em Prospecção.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const updateContact = useCallback(
    async (contactId, patch, expectedVersion) => {
      const result = await repo.updateContact(contactId, patch, expectedVersion);
      applyMutationResult(result);
      showToast('Alterações salvas.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const changeStage = useCallback(
    async (contactId, newStage, expectedVersion) => {
      const result = await repo.changeStage(contactId, newStage, expectedVersion);
      applyMutationResult(result);
      if (result?.contact) {
        showToast(`Etapa atualizada para ${result.contact.stage}.`, 'success');
      }
      return result?.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const completeNextAction = useCallback(
    async (contactId, payload, expectedVersion) => {
      const result = await repo.completeNextAction(contactId, payload, expectedVersion);
      applyMutationResult(result);
      showToast('Ação concluída e registrada no histórico.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const rescheduleNextAction = useCallback(
    async (contactId, payload, expectedVersion) => {
      const result = await repo.rescheduleNextAction(contactId, payload, expectedVersion);
      applyMutationResult(result);
      showToast('Prazo reagendado.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const recordManualEvent = useCallback(
    async (contactId, payload, expectedVersion) => {
      const result = await repo.recordManualEvent(contactId, payload, expectedVersion);
      applyMutationResult(result);
      showToast('Registro adicionado à linha do tempo.', 'success');
      return result;
    },
    [repo, applyMutationResult, showToast]
  );

  const updateTimelineEvent = useCallback(
    async (eventId, patch) => {
      const updated = await repo.updateEvent(eventId, patch);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
      showToast('Registro da linha do tempo atualizado.', 'success');
      return updated;
    },
    [repo, showToast]
  );

  const deleteTimelineEvent = useCallback(
    async (eventId) => {
      await repo.deleteEvent(eventId);
      setEvents((prev) => prev.filter((ev) => ev.id !== eventId));
      showToast('Registro removido da linha do tempo.', 'success');
      return true;
    },
    [repo, showToast]
  );

  const registerSale = useCallback(
    async (contactId, payload, expectedVersion) => {
      const result = await repo.registerSale(contactId, payload, expectedVersion);
      applyMutationResult(result);
      showToast('Fechamento registrado. Ficha movida para Clientes.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const closeContactAction = useCallback(
    async (contactId, payload, expectedVersion) => {
      const result = await repo.closeContact(contactId, payload, expectedVersion);
      applyMutationResult(result);
      showToast('Contato movido para Encerrados e removido da agenda.', 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const reactivateContact = useCallback(
    async (contactId, targetGroup, expectedVersion) => {
      const result = await repo.reactivateContact(contactId, targetGroup, expectedVersion);
      applyMutationResult(result);
      showToast(`Contato reativado em ${result.contact.group}.`, 'success');
      return result.contact;
    },
    [repo, applyMutationResult, showToast]
  );

  const importSpreadsheetContacts = useCallback(
    async (records, targetWallet = WALLETS.TRIAGE) => {
      const saved = await repo.bulkCreateContacts(records);
      if (saved.length > 0) {
        setContacts((prev) => [...saved, ...prev]);
      }
      showToast(
        `${saved.length} ${saved.length === 1 ? 'lead importado' : 'leads importados'} em ${targetWallet}.`,
        'success'
      );
      return saved;
    },
    [repo, showToast]
  );

  const promoteContactsToProspection = useCallback(
    async (contactIds) => {
      const updated = await repo.promoteContactsToProspection(contactIds);
      if (updated.length > 0) {
        const map = new Map(updated.map((c) => [c.id, c]));
        setContacts((prev) => prev.map((c) => map.get(c.id) || c));
      }
      showToast(
        updated.length === 1
          ? 'Lead enviado para Prospecção (A abordar).'
          : `${updated.length} leads enviados para Prospecção (A abordar).`,
        'success'
      );
      return updated;
    },
    [repo, showToast]
  );

  const bulkDeleteContacts = useCallback(
    async (contactIds) => {
      await repo.bulkDeleteContacts(contactIds);
      const idSet = new Set(contactIds);
      setContacts((prev) => prev.filter((c) => !idSet.has(c.id)));
      setEvents((prev) => prev.filter((ev) => !idSet.has(ev.contactId)));
      setSelectedContactId((prev) => (prev && idSet.has(prev) ? null : prev));
      showToast(
        contactIds.length === 1
          ? 'Lead descartado da Triagem.'
          : `${contactIds.length} leads descartados da Triagem.`,
        'success'
      );
      return true;
    },
    [repo, showToast]
  );

  const deleteContact = useCallback(
    async (contactId) => {
      await repo.deleteContact(contactId);
      setContacts((prev) => prev.filter((c) => c.id !== contactId));
      setEvents((prev) => prev.filter((ev) => ev.contactId !== contactId));
      setSelectedContactId((prev) => (prev === contactId ? null : prev));
      showToast('Contato excluído permanentemente sem deixar histórico.', 'success');
      return true;
    },
    [repo, showToast]
  );

  const addCustomStage = useCallback(
    async (group, stageName) => {
      const nextStages = await repo.addCustomStage(group, stageName);
      setCustomStages(nextStages);
      showToast(`Etapa "${stageName.trim()}" adicionada em ${group}.`, 'success');
      return nextStages;
    },
    [repo, showToast]
  );

  const renameCustomStage = useCallback(
    async (group, oldName, newName) => {
      const result = await repo.renameCustomStage(group, oldName, newName);
      if (result?.customStages) {
        setCustomStages(result.customStages);
      }
      if (Array.isArray(result?.updatedContacts) && result.updatedContacts.length > 0) {
        const updatedMap = new Map(result.updatedContacts.map((c) => [c.id, c]));
        setContacts((prev) => prev.map((c) => updatedMap.get(c.id) || c));
      }
      // Atualiza filtro ativo caso estivesse filtrando pela etapa antiga
      setFiltersByView((prev) => {
        const next = { ...prev };
        for (const key of ['prospeccao', 'clientes', 'encerrados']) {
          if (next[key]?.stage === oldName) {
            next[key] = { ...next[key], stage: newName.trim() };
          }
        }
        return next;
      });
      showToast(`Etapa renomeada para "${newName.trim()}".`, 'success');
      return result;
    },
    [repo, showToast]
  );

  const deleteCustomStage = useCallback(
    async (group, stageName, replacementStage = '') => {
      const result = await repo.deleteCustomStage(group, stageName, replacementStage);
      if (result?.customStages) {
        setCustomStages(result.customStages);
      }
      if (Array.isArray(result?.updatedContacts) && result.updatedContacts.length > 0) {
        const updatedMap = new Map(result.updatedContacts.map((c) => [c.id, c]));
        setContacts((prev) => prev.map((c) => updatedMap.get(c.id) || c));
      }
      setFiltersByView((prev) => {
        const next = { ...prev };
        for (const key of ['prospeccao', 'clientes', 'encerrados']) {
          if (next[key]?.stage === stageName) {
            next[key] = { ...next[key], stage: '' };
          }
        }
        return next;
      });
      showToast(`Etapa "${stageName}" excluída.`, 'success');
      return result;
    },
    [repo, showToast]
  );

  const exportBackupJson = useCallback(async () => {
    const { payload, meta: nextMeta } = await repo.exportBackup();
    setMeta(nextMeta);
    const jsonString = JSON.stringify(payload, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `gds-crm-backup-${getLocalDateString()}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Backup JSON exportado com sucesso.', 'success');
    return payload;
  }, [repo, showToast]);

  const restoreBackupData = useCallback(
    async (validatedData) => {
      const nextState = await repo.restoreFromValidatedBackup(validatedData);
      setContacts(nextState.contacts);
      setEvents(nextState.events);
      setCustomStages(nextState.customStages);
      setPreferences(nextState.preferences);
      setMeta(nextState.meta || { lastBackupAt: null });
      setSelectedContactId(null);
      showToast('Backup restaurado com sucesso.', 'success');
      return nextState;
    },
    [repo, showToast]
  );

  const selectedContact = useMemo(
    () => contacts.find((c) => c.id === selectedContactId) || null,
    [contacts, selectedContactId]
  );

  const selectedContactEvents = useMemo(() => {
    if (!selectedContactId) return [];
    return events
      .filter((ev) => ev.contactId === selectedContactId)
      .sort((a, b) => {
        // Eventos com data comprovada mais recentes primeiro; legados sem data depois na ordem preservada
        if (a.dateProven && b.dateProven) {
          return (b.occurredAt || '').localeCompare(a.occurredAt || '');
        }
        if (a.dateProven !== b.dateProven) {
          return a.dateProven ? -1 : 1;
        }
        return (a.meta?.legacyOrder || 0) - (b.meta?.legacyOrder || 0);
      });
  }, [events, selectedContactId]);

  const openFinanceTab = useCallback((subTab = 'painel') => {
    setFinanceSubTab(subTab);
    setActiveView('financeiro');
  }, []);

  const openIndicatorsTab = useCallback((subTab = 'funil') => {
    setIndicatorsSubTab(subTab);
    setActiveView('indicadores');
  }, []);

  const updatePreferences = useCallback(
    async (patch, toastMessage = 'Preferências salvas.') => {
      const next = { ...(preferences || {}), ...(patch || {}) };
      const saved = await repo.savePreferences(next);
      setPreferences(saved);
      if (toastMessage) {
        showToast(toastMessage, 'success');
      }
      return saved;
    },
    [preferences, repo, showToast]
  );

  const saveProduct = useCallback(
    async (product, initialPrice = null) => {
      const res = await repo.saveProduct(product, initialPrice);
      setFinance((prev) => ({
        ...prev,
        products: prev.products.some((p) => p.id === res.product.id)
          ? prev.products.map((p) => (p.id === res.product.id ? res.product : p))
          : [...prev.products, res.product],
        productPrices: res.productPrice
          ? [res.productPrice, ...prev.productPrices]
          : prev.productPrices,
      }));
      showToast('Serviço salvo com sucesso.', 'success');
      return res;
    },
    [repo, showToast]
  );

  const deleteProduct = useCallback(
    async (productId) => {
      await repo.deleteProduct(productId);
      setFinance((prev) => ({
        ...prev,
        products: prev.products.filter((p) => p.id !== productId),
        productPrices: prev.productPrices.filter((pr) => pr.productId !== productId),
        monthlyGoals: prev.monthlyGoals.filter((g) => g.productId !== productId),
      }));
      showToast('Serviço excluído.', 'success');
    },
    [repo, showToast]
  );

  const saveProductPrice = useCallback(
    async (priceRecord, updatedPreviousPrice = null) => {
      const res = await repo.saveProductPrice(priceRecord, updatedPreviousPrice);
      setFinance((prev) => {
        let nextPrices = prev.productPrices.map((p) =>
          updatedPreviousPrice && p.id === updatedPreviousPrice.id ? updatedPreviousPrice : p
        );
        if (nextPrices.some((p) => p.id === res.productPrice.id)) {
          nextPrices = nextPrices.map((p) => (p.id === res.productPrice.id ? res.productPrice : p));
        } else {
          nextPrices = [res.productPrice, ...nextPrices];
        }
        return { ...prev, productPrices: nextPrices };
      });
      showToast('Vigência de preço salva.', 'success');
      return res;
    },
    [repo, showToast]
  );

  const deleteProductPrice = useCallback(
    async (priceId) => {
      await repo.deleteProductPrice(priceId);
      setFinance((prev) => ({
        ...prev,
        productPrices: prev.productPrices.filter((p) => p.id !== priceId),
      }));
      showToast('Vigência de preço removida.', 'success');
    },
    [repo, showToast]
  );

  const saveMonthlyGoal = useCallback(
    async (goal) => {
      const res = await repo.saveMonthlyGoal(goal);
      setFinance((prev) => {
        const exists = prev.monthlyGoals.some(
          (g) => g.id === res.goal.id || (g.monthKey === res.goal.monthKey && g.productId === res.goal.productId)
        );
        return {
          ...prev,
          monthlyGoals: exists
            ? prev.monthlyGoals.map((g) =>
                g.id === res.goal.id || (g.monthKey === res.goal.monthKey && g.productId === res.goal.productId)
                  ? res.goal
                  : g
              )
            : [res.goal, ...prev.monthlyGoals],
        };
      });
      showToast('Meta mensal salva.', 'success');
      return res.goal;
    },
    [repo, showToast]
  );

  const saveMonthlyGoalsBatch = useCallback(
    async (goals) => {
      const res = await repo.saveMonthlyGoalsBatch(goals);
      setFinance((prev) => {
        const next = [...prev.monthlyGoals];
        for (const g of res.goals) {
          const idx = next.findIndex((item) => item.monthKey === g.monthKey && item.productId === g.productId);
          if (idx >= 0) next[idx] = g;
          else next.unshift(g);
        }
        return { ...prev, monthlyGoals: next };
      });
      showToast(`${res.goals.length} metas copiadas para o mês.`, 'success');
      return res.goals;
    },
    [repo, showToast]
  );

  const deleteMonthlyGoal = useCallback(
    async (goalId) => {
      await repo.deleteMonthlyGoal(goalId);
      setFinance((prev) => ({
        ...prev,
        monthlyGoals: prev.monthlyGoals.filter((g) => g.id !== goalId),
      }));
      showToast('Meta removida.', 'success');
    },
    [repo, showToast]
  );

  const saveSaleWithReceivables = useCallback(
    async (sale, receivables = [], { silentToast = false } = {}) => {
      const res = await repo.saveSaleWithReceivables(sale, receivables);
      setFinance((prev) => ({
        ...prev,
        sales: prev.sales.some((s) => s.id === res.sale.id)
          ? prev.sales.map((s) => (s.id === res.sale.id ? res.sale : s))
          : [res.sale, ...prev.sales],
        receivables: [
          ...res.receivables,
          ...prev.receivables.filter((r) => !res.receivables.some((nr) => nr.id === r.id)),
        ],
      }));
      if (!silentToast) {
        const monthText = formatMonthLabel(getMonthKey(res.sale.saleDate));
        showToast(
          monthText
            ? `Venda ${res.sale.code} registrada no Financeiro (${monthText}).`
            : `Venda ${res.sale.code} registrada no Financeiro.`,
          'success'
        );
      }
      return res;
    },
    [repo, showToast]
  );

  const saveSale = useCallback(
    async (sale) => {
      const res = await repo.saveSale(sale);
      setFinance((prev) => ({
        ...prev,
        sales: prev.sales.some((s) => s.id === res.sale.id)
          ? prev.sales.map((s) => (s.id === res.sale.id ? res.sale : s))
          : [res.sale, ...prev.sales],
      }));
      showToast('Venda atualizada.', 'success');
      return res.sale;
    },
    [repo, showToast]
  );

  const deleteSale = useCallback(
    async (saleId) => {
      await repo.deleteSale(saleId);
      setFinance((prev) => ({
        ...prev,
        sales: prev.sales.filter((s) => s.id !== saleId),
        receivables: prev.receivables.filter((r) => r.saleId !== saleId),
      }));
      showToast('Venda removida.', 'success');
    },
    [repo, showToast]
  );

  const saveReceivable = useCallback(
    async (receivable) => {
      const res = await repo.saveReceivable(receivable);
      setFinance((prev) => ({
        ...prev,
        receivables: prev.receivables.some((r) => r.id === res.receivable.id)
          ? prev.receivables.map((r) => (r.id === res.receivable.id ? res.receivable : r))
          : [res.receivable, ...prev.receivables],
      }));
      showToast('Recebimento salvo.', 'success');
      return res.receivable;
    },
    [repo, showToast]
  );

  const deleteReceivable = useCallback(
    async (receivableId) => {
      await repo.deleteReceivable(receivableId);
      setFinance((prev) => ({
        ...prev,
        receivables: prev.receivables.filter((r) => r.id !== receivableId),
      }));
      showToast('Recebimento removido.', 'success');
    },
    [repo, showToast]
  );

  const saveExpense = useCallback(
    async (expense) => {
      const res = await repo.saveExpense(expense);
      setFinance((prev) => ({
        ...prev,
        expenses: prev.expenses.some((e) => e.id === res.expense.id)
          ? prev.expenses.map((e) => (e.id === res.expense.id ? res.expense : e))
          : [res.expense, ...prev.expenses],
      }));
      showToast('Despesa salva.', 'success');
      return res.expense;
    },
    [repo, showToast]
  );

  const deleteExpense = useCallback(
    async (expenseId) => {
      await repo.deleteExpense(expenseId);
      setFinance((prev) => ({
        ...prev,
        expenses: prev.expenses.filter((e) => e.id !== expenseId),
      }));
      showToast('Despesa removida.', 'success');
    },
    [repo, showToast]
  );

  const saveRecurrence = useCallback(
    async (recurrence) => {
      const res = await repo.saveRecurrence(recurrence);
      setFinance((prev) => ({
        ...prev,
        recurrences: prev.recurrences.some((r) => r.id === res.recurrence.id)
          ? prev.recurrences.map((r) => (r.id === res.recurrence.id ? res.recurrence : r))
          : [res.recurrence, ...prev.recurrences],
      }));
      showToast('Recorrência salva.', 'success');
      return res.recurrence;
    },
    [repo, showToast]
  );

  const deleteRecurrence = useCallback(
    async (recurrenceId) => {
      await repo.deleteRecurrence(recurrenceId);
      setFinance((prev) => ({
        ...prev,
        recurrences: prev.recurrences.filter((r) => r.id !== recurrenceId),
      }));
      showToast('Recorrência removida.', 'success');
    },
    [repo, showToast]
  );

  const saveReceivablesBatch = useCallback(
    async (receivables, label = '') => {
      const res = await repo.saveReceivablesBatch(receivables);
      setFinance((prev) => ({
        ...prev,
        receivables: [
          ...res.receivables,
          ...prev.receivables.filter((r) => !res.receivables.some((nr) => nr.id === r.id)),
        ],
      }));
      showToast(
        label ||
          `${res.receivables.length} ${res.receivables.length === 1 ? 'mensalidade gerada' : 'mensalidades geradas'} em Recebimentos.`,
        'success'
      );
      return res.receivables;
    },
    [repo, showToast]
  );

  const saveMessageTemplate = useCallback(
    async (input) => {
      const nowIso = new Date().toISOString();
      const isEdit = Boolean(input?.id && messageTemplates.some((t) => t.id === input.id));
      const existing = isEdit ? messageTemplates.find((t) => t.id === input.id) : null;
      const record = createTemplateRecord(
        {
          ...(existing || {}),
          ...input,
          createdAt: existing?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        nowIso
      );
      const res = await repo.saveMessageTemplate(record);
      setMessageTemplates((prev) =>
        prev.some((t) => t.id === res.template.id)
          ? prev.map((t) => (t.id === res.template.id ? res.template : t))
          : [res.template, ...prev]
      );
      showToast(isEdit ? 'Template atualizado.' : 'Template criado.', 'success');
      return res.template;
    },
    [messageTemplates, repo, showToast]
  );

  const deleteMessageTemplate = useCallback(
    async (templateId) => {
      await repo.deleteMessageTemplate(templateId);
      setMessageTemplates((prev) => prev.filter((t) => t.id !== templateId));
      showToast('Template excluído.', 'success');
      return templateId;
    },
    [repo, showToast]
  );

  const bulkDeleteMessageTemplates = useCallback(
    async (templateIds = []) => {
      if (!Array.isArray(templateIds) || templateIds.length === 0) return [];
      const idSet = new Set(templateIds);
      await repo.bulkDeleteMessageTemplates(templateIds);
      setMessageTemplates((prev) => prev.filter((t) => !idSet.has(t.id)));
      const count = templateIds.length;
      showToast(
        `${count} ${count === 1 ? 'template excluído' : 'templates excluídos'}.`,
        'success'
      );
      return templateIds;
    },
    [repo, showToast]
  );

  const bulkUpdateMessageTemplates = useCallback(
    async (templateIds = [], patch = {}) => {
      if (!Array.isArray(templateIds) || templateIds.length === 0) return [];
      const idSet = new Set(templateIds);
      const targets = messageTemplates.filter((t) => idSet.has(t.id));
      if (targets.length === 0) return [];
      const nowIso = new Date().toISOString();
      const updated = targets.map((tpl) =>
        createTemplateRecord(
          {
            ...tpl,
            ...patch,
            updatedAt: nowIso,
          },
          nowIso
        )
      );
      await repo.bulkUpdateMessageTemplates(updated);
      const updatedMap = new Map(updated.map((t) => [t.id, t]));
      setMessageTemplates((prev) => prev.map((t) => updatedMap.get(t.id) || t));
      showToast(
        `${updated.length} ${updated.length === 1 ? 'template atualizado' : 'templates atualizados'}.`,
        'success'
      );
      return updated;
    },
    [messageTemplates, repo, showToast]
  );

  const toggleTemplateFavorite = useCallback(
    async (template) => {
      if (!template?.id) return null;
      const nowIso = new Date().toISOString();
      const updated = createTemplateRecord(
        { ...template, isFavorite: !template.isFavorite, updatedAt: nowIso },
        nowIso
      );
      const res = await repo.saveMessageTemplate(updated);
      setMessageTemplates((prev) =>
        prev.map((t) => (t.id === res.template.id ? res.template : t))
      );
      return res.template;
    },
    [repo]
  );

  const importMessageTemplates = useCallback(
    async (previewPayload) => {
      const res = await repo.importMessageTemplatesBatch(previewPayload);
      await refreshAll({ silent: true });
      const created = res?.createdCount || 0;
      const updated = res?.updatedCount || 0;
      const parts = [];
      if (created > 0) parts.push(`${created} ${created === 1 ? 'adicionado' : 'adicionados'}`);
      if (updated > 0) parts.push(`${updated} ${updated === 1 ? 'atualizado' : 'atualizados'}`);
      showToast(
        parts.length > 0 ? `Templates importados: ${parts.join(', ')}.` : 'Nenhuma alteração aplicada.',
        'success'
      );
      return res;
    },
    [refreshAll, repo, showToast]
  );

  const loadStarterTemplates = useCallback(async () => {
    const starter = buildStarterTemplatesRecords();
    const mapping = {
      category: 0,
      title: 1,
      channel: 2,
      niche: 3,
      body: 4,
      notes: 5,
      isFavorite: 6,
    };
    const rows = starter.map((t) => [
      t.category,
      t.title,
      t.channel,
      t.niche,
      t.body,
      t.notes,
      t.isFavorite ? 'Sim' : 'Não',
    ]);
    const preview = prepareTemplateImportPreview({
      rows,
      mapping,
      existingTemplates: messageTemplates,
      conflictMode: 'skip',
    });
    if (preview.toCreate.length === 0) {
      showToast('Os modelos prontos já estão na sua biblioteca.', 'default');
      return { createdCount: 0, updatedCount: 0 };
    }
    const res = await repo.importMessageTemplatesBatch(preview);
    await refreshAll({ silent: true });
    showToast(`${preview.toCreate.length} modelos prontos carregados.`, 'success');
    return res;
  }, [messageTemplates, refreshAll, repo, showToast]);

  const saveExtractedCity = useCallback(
    async (input, { silent = false } = {}) => {
      const nowIso = new Date().toISOString();
      const targetKey = getExtractedCityKey(input?.niche, input?.city, input?.state);
      const existingById = input?.id
        ? extractedCities.find((item) => item.id === input.id)
        : null;
      const existingByKey =
        existingById ||
        extractedCities.find(
          (item) => getExtractedCityKey(item.niche, item.city, item.state) === targetKey
        ) ||
        null;

      const record = createExtractedCityRecord(
        {
          ...(existingByKey || {}),
          ...input,
          id: existingByKey?.id || input?.id,
          createdAt: existingByKey?.createdAt || nowIso,
          updatedAt: nowIso,
        },
        nowIso
      );

      const res = await repo.saveExtractedCity(record);
      setExtractedCities((prev) =>
        prev.some((item) => item.id === res.extractedCity.id)
          ? prev.map((item) => (item.id === res.extractedCity.id ? res.extractedCity : item))
          : [res.extractedCity, ...prev]
      );
      if (!silent) {
        showToast(existingByKey ? 'Cidade atualizada.' : 'Cidade registrada.', 'success');
      }
      return res.extractedCity;
    },
    [extractedCities, repo, showToast]
  );

  const recordExtractedCityFromImport = useCallback(
    async ({ niche, city, state = '', leadsCount = 0, source = '', fileName = '' }) => {
      const nowIso = new Date().toISOString();
      const existing = findMatchingExtractedCity(extractedCities, { niche, city, state });
      const cleanLeads = Math.max(0, Math.round(Number(leadsCount) || 0));

      const record = existing
        ? createExtractedCityRecord(
            {
              ...existing,
              state: existing.state || state,
              status: EXTRACTED_CITY_STATUS.EXTRACTED,
              extractedAt: getLocalDateString(),
              leadsCount: (existing.leadsCount || 0) + cleanLeads,
              source: existing.source || source,
              notes:
                existing.notes ||
                (fileName ? `Planilha: ${fileName}` : ''),
              updatedAt: nowIso,
            },
            nowIso
          )
        : createExtractedCityRecord(
            {
              niche,
              city,
              state,
              status: EXTRACTED_CITY_STATUS.EXTRACTED,
              extractedAt: getLocalDateString(),
              leadsCount: cleanLeads,
              source,
              notes: fileName ? `Planilha: ${fileName}` : '',
              createdAt: nowIso,
              updatedAt: nowIso,
            },
            nowIso
          );

      const res = await repo.saveExtractedCity(record);
      setExtractedCities((prev) =>
        prev.some((item) => item.id === res.extractedCity.id)
          ? prev.map((item) => (item.id === res.extractedCity.id ? res.extractedCity : item))
          : [res.extractedCity, ...prev]
      );
      return res.extractedCity;
    },
    [extractedCities, repo]
  );

  const deleteExtractedCity = useCallback(
    async (id) => {
      await repo.deleteExtractedCity(id);
      setExtractedCities((prev) => prev.filter((item) => item.id !== id));
      showToast('Cidade removida do controle.', 'success');
      return id;
    },
    [repo, showToast]
  );

  const bulkDeleteExtractedCities = useCallback(
    async (ids = []) => {
      if (!Array.isArray(ids) || ids.length === 0) return [];
      const idSet = new Set(ids);
      await repo.bulkDeleteExtractedCities(ids);
      setExtractedCities((prev) => prev.filter((item) => !idSet.has(item.id)));
      showToast(
        `${ids.length} ${ids.length === 1 ? 'cidade removida' : 'cidades removidas'}.`,
        'success'
      );
      return ids;
    },
    [repo, showToast]
  );

  const value = useMemo(
    () => ({
      storageMode,
      authUser,
      onSignOut,
      onRequestCloudLogin,
      contacts,
      events,
      customStages,
      preferences,
      meta,
      messageTemplates,
      templatesSchemaMissing,
      extractedCities,
      extractedCitiesSchemaMissing,
      finance,
      financeSubTab,
      setFinanceSubTab,
      openFinanceTab,
      indicatorsSubTab,
      setIndicatorsSubTab,
      openIndicatorsTab,
      loading,
      loadError,
      activeView,
      setActiveView,
      selectedContactId,
      selectedContact,
      selectedContactEvents,
      openContact,
      closeContact,
      filtersByView,
      updateViewFilter,
      resetViewFilters,
      quickLeadOpen,
      setQuickLeadOpen,
      toast,
      showToast,
      dismissToast,
      remoteRevision,
      refreshAll,
      createLead,
      updateContact,
      changeStage,
      completeNextAction,
      rescheduleNextAction,
      recordManualEvent,
      updateTimelineEvent,
      deleteTimelineEvent,
      registerSale,
      closeContactAction,
      reactivateContact,
      deleteContact,
      importSpreadsheetContacts,
      promoteContactsToProspection,
      bulkDeleteContacts,
      addCustomStage,
      renameCustomStage,
      deleteCustomStage,
      exportBackupJson,
      restoreBackupData,
      updatePreferences,
      saveProduct,
      deleteProduct,
      saveProductPrice,
      deleteProductPrice,
      saveMonthlyGoal,
      saveMonthlyGoalsBatch,
      deleteMonthlyGoal,
      saveSaleWithReceivables,
      saveSale,
      deleteSale,
      saveReceivable,
      deleteReceivable,
      saveExpense,
      deleteExpense,
      saveRecurrence,
      deleteRecurrence,
      saveReceivablesBatch,
      saveMessageTemplate,
      deleteMessageTemplate,
      bulkDeleteMessageTemplates,
      bulkUpdateMessageTemplates,
      toggleTemplateFavorite,
      importMessageTemplates,
      loadStarterTemplates,
      saveExtractedCity,
      recordExtractedCityFromImport,
      deleteExtractedCity,
      bulkDeleteExtractedCities,
      isConflictError: (err) => err instanceof ConflictError || err?.code === 'CONFLICT',
    }),
    [
      storageMode,
      authUser,
      onSignOut,
      onRequestCloudLogin,
      contacts,
      events,
      customStages,
      preferences,
      meta,
      messageTemplates,
      templatesSchemaMissing,
      extractedCities,
      extractedCitiesSchemaMissing,
      finance,
      financeSubTab,
      openFinanceTab,
      indicatorsSubTab,
      openIndicatorsTab,
      loading,
      loadError,
      activeView,
      selectedContactId,
      selectedContact,
      selectedContactEvents,
      openContact,
      closeContact,
      filtersByView,
      updateViewFilter,
      resetViewFilters,
      quickLeadOpen,
      toast,
      showToast,
      dismissToast,
      remoteRevision,
      refreshAll,
      createLead,
      updateContact,
      changeStage,
      completeNextAction,
      rescheduleNextAction,
      recordManualEvent,
      updateTimelineEvent,
      deleteTimelineEvent,
      registerSale,
      closeContactAction,
      reactivateContact,
      deleteContact,
      importSpreadsheetContacts,
      promoteContactsToProspection,
      bulkDeleteContacts,
      addCustomStage,
      renameCustomStage,
      deleteCustomStage,
      exportBackupJson,
      restoreBackupData,
      updatePreferences,
      saveProduct,
      deleteProduct,
      saveProductPrice,
      deleteProductPrice,
      saveMonthlyGoal,
      saveMonthlyGoalsBatch,
      deleteMonthlyGoal,
      saveSaleWithReceivables,
      saveSale,
      deleteSale,
      saveReceivable,
      deleteReceivable,
      saveExpense,
      deleteExpense,
      saveRecurrence,
      deleteRecurrence,
      saveReceivablesBatch,
      saveMessageTemplate,
      deleteMessageTemplate,
      bulkDeleteMessageTemplates,
      bulkUpdateMessageTemplates,
      toggleTemplateFavorite,
      importMessageTemplates,
      loadStarterTemplates,
      saveExtractedCity,
      recordExtractedCityFromImport,
      deleteExtractedCity,
      bulkDeleteExtractedCities,
    ]
  );

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm deve ser usado dentro de CrmProvider.');
  return ctx;
}
