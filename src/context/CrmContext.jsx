import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { WALLETS } from '../domain/constants.js';
import { getLocalDateString } from '../domain/dates.js';
import { ConflictError, subscribeRemoteChanges } from '../persistence/db.js';
import { crmRepository } from '../persistence/repository.js';
import { supabaseRepository } from '../persistence/supabaseRepository.js';

const CrmContext = createContext(null);

const INITIAL_FILTERS = {
  triagem: { search: '', niche: '', origin: '' },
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
    ]
  );

  return <CrmContext.Provider value={value}>{children}</CrmContext.Provider>;
}

export function useCrm() {
  const ctx = useContext(CrmContext);
  if (!ctx) throw new Error('useCrm deve ser usado dentro de CrmProvider.');
  return ctx;
}
