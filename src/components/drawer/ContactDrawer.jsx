import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowUpRight,
  Ban,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Globe,
  Instagram,
  Mail,
  MessageCircle,
  MessageSquareText,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import {
  CLOSURE_TYPE_LABELS,
  COMMERCIAL_EVENT_OPTIONS,
  EVENT_LABELS,
  EVENT_TYPES,
  SUGGESTED_CHANNELS,
  SUGGESTED_NICHES,
  SUGGESTED_ORIGINS,
  SUGGESTED_SOLUTIONS,
  WALLETS,
} from '../../domain/constants.js';
import { getAvailableStagesForGroup } from '../../domain/contacts.js';
import { describeDueDate, formatEventTimestamp, getLocalDateString } from '../../domain/dates.js';
import {
  formatBRL,
  formatInstagramDisplay,
  getContactDisplayName,
  getContactSecondaryName,
  getInstagramUrl,
  getMailtoUrl,
  getWebsiteUrl,
  getWhatsAppUrl,
  parseCurrencyInput,
} from '../../domain/formatters.js';
import { useCrm } from '../../context/CrmContext.jsx';
import {
  CloseContactModal,
  CloseSaleModal,
  CompleteActionModal,
  DeleteContactModal,
  RescheduleModal,
} from '../modals/ActionModals.jsx';
import { SaleModal } from '../modals/FinanceModals.jsx';
import { UseTemplateModal } from '../modals/UseTemplateModal.jsx';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';

function toLocalDateTimeInput(isoString) {
  if (!isoString) return '';
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function fromLocalDateTimeInput(value) {
  const trimmed = (value || '').trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function buildEditableDraft(contact) {
  return {
    businessName: contact.businessName || '',
    contactName: contact.contactName || '',
    niche: contact.niche || '',
    instagram: contact.instagram || '',
    whatsapp: contact.whatsapp || '',
    email: contact.email || '',
    website: contact.website || '',
    solutionInterest: contact.solutionInterest || '',
    leadOrigin: contact.leadOrigin || '',
    approachChannel: contact.approachChannel || '',
    previewUrl: contact.previewUrl || '',
    proposalUrl: contact.proposalUrl || '',
    negotiatedValueText:
      contact.negotiatedValue !== null && contact.negotiatedValue !== undefined
        ? String(contact.negotiatedValue).replace('.', ',')
        : '',
    contractedService: contact.contractedService || '',
    contractedValueText:
      contact.contractedValue !== null && contact.contractedValue !== undefined
        ? String(contact.contractedValue).replace('.', ',')
        : '',
    receivedValueText:
      contact.receivedValue !== null && contact.receivedValue !== undefined
        ? String(contact.receivedValue).replace('.', ',')
        : '',
    doNotContact: Boolean(contact.doNotContact),
    closureReason: contact.closureReason || '',
    closureNote: contact.closureNote || '',
    qualification: {
      businessSummary: contact.qualification?.businessSummary || '',
      targetAudience: contact.qualification?.targetAudience || '',
      observedProblem: contact.qualification?.observedProblem || '',
      pageGoal: contact.qualification?.pageGoal || '',
      expectedVisitorAction: contact.qualification?.expectedVisitorAction || '',
      visualDirection: contact.qualification?.visualDirection || '',
      verifiableProofs: contact.qualification?.verifiableProofs || '',
      materialLinks: contact.qualification?.materialLinks || '',
    },
  };
}

function CollapsibleSection({ id, title, subtitle, isOpen, onToggle, children }) {
  return (
    <section className="border-b border-brand-stone">
      <button
        type="button"
        id={`section-btn-${id}`}
        aria-expanded={isOpen}
        aria-controls={`section-panel-${id}`}
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-2 px-5 py-3.5 text-left hover:bg-brand-ivory/60 transition-colors cursor-pointer"
      >
        <div className="min-w-0">
          <span className="font-heading text-[14px] font-bold text-brand-black">{title}</span>
          {subtitle ? (
            <span className="ml-2 text-[12px] text-brand-muted">{subtitle}</span>
          ) : null}
        </div>
        {isOpen ? (
          <ChevronDown className="h-4 w-4 shrink-0 text-brand-muted" strokeWidth={1.75} />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0 text-brand-muted" strokeWidth={1.75} />
        )}
      </button>
      {isOpen ? (
        <div id={`section-panel-${id}`} className="px-5 pb-4 pt-1 space-y-3">
          {children}
        </div>
      ) : null}
    </section>
  );
}

export function ContactDrawer() {
  const {
    selectedContact,
    selectedContactEvents,
    closeContact,
    customStages,
    contacts,
    changeStage,
    updateContact,
    recordManualEvent,
    updateTimelineEvent,
    deleteTimelineEvent,
    promoteContactsToProspection,
    reactivateContact,
    isConflictError,
    finance,
    saveSaleWithReceivables,
    saveSale,
  } = useCrm();

  const [draft, setDraft] = useState(null);
  const [loadedVersion, setLoadedVersion] = useState(null);
  const [isDirty, setIsDirty] = useState(false);
  const [hasExternalConflict, setHasExternalConflict] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);

  // Edição inline do bloco Próxima ação
  const [editingAction, setEditingAction] = useState(false);
  const [actionTextDraft, setActionTextDraft] = useState('');
  const [actionDueDraft, setActionDueDraft] = useState('');
  const [actionSaving, setActionSaving] = useState(false);

  // Composer de eventos/notas
  const [eventType, setEventType] = useState(EVENT_TYPES.NOTE);
  const [eventText, setEventText] = useState('');
  const [syncStageOnEvent, setSyncStageOnEvent] = useState(true);
  const [eventSubmitting, setEventSubmitting] = useState(false);
  const [eventError, setEventError] = useState('');

  // Edição/exclusão inline de itens da linha do tempo (sob demanda)
  const [timelineEditMode, setTimelineEditMode] = useState(false);
  const [editingEventId, setEditingEventId] = useState(null);
  const [editEventSummary, setEditEventSummary] = useState('');
  const [editEventDetails, setEditEventDetails] = useState('');
  const [editEventDateTime, setEditEventDateTime] = useState('');
  const [editEventSaving, setEditEventSaving] = useState(false);
  const [editEventError, setEditEventError] = useState('');
  const [deletingEventId, setDeletingEventId] = useState(null);

  // Seções recolhíveis
  const [openSections, setOpenSections] = useState({
    contato: false,
    oportunidade: false,
    qualificacao: false,
    encerramento: false,
  });

  // Modais de ação
  const [completeModalOpen, setCompleteModalOpen] = useState(false);
  const [rescheduleModalOpen, setRescheduleModalOpen] = useState(false);
  const [saleModalOpen, setSaleModalOpen] = useState(false);
  const [templateModalOpen, setTemplateModalOpen] = useState(false);
  const [upsellModalOpen, setUpsellModalOpen] = useState(false);
  const [closeModalOpen, setCloseModalOpen] = useState(false);
  const [closeInitialNote, setCloseInitialNote] = useState('');
  const [closeInitialResponded, setCloseInitialResponded] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);

  const drawerRef = useRef(null);
  const activeContactIdRef = useRef(null);

  // Sincroniza draft ao abrir um contato ou quando muda externamente
  useEffect(() => {
    if (!selectedContact) {
      activeContactIdRef.current = null;
      setDraft(null);
      setLoadedVersion(null);
      setIsDirty(false);
      setHasExternalConflict(false);
      setEditingAction(false);
      setSaveError('');
      return;
    }

    const switchedContact = activeContactIdRef.current !== selectedContact.id;
    if (switchedContact) {
      activeContactIdRef.current = selectedContact.id;
      setDraft(buildEditableDraft(selectedContact));
      setLoadedVersion(selectedContact.version);
      setIsDirty(false);
      setHasExternalConflict(false);
      setEditingAction(false);
      setSaveError('');
      setEventType(EVENT_TYPES.NOTE);
      setEventText('');
      setEventError('');
      setTimelineEditMode(false);
      setEditingEventId(null);
      setDeletingEventId(null);
      setEditEventError('');
      setOpenSections({
        contato: false,
        oportunidade: false,
        qualificacao: false,
        encerramento: selectedContact.group === WALLETS.CLOSED || Boolean(selectedContact.doNotContact),
      });
      requestAnimationFrame(() => {
        drawerRef.current?.focus();
      });
      return;
    }

    // Mesmo contato atualizado em outra aba ou por ação rápida
    if (selectedContact.version !== loadedVersion) {
      if (isDirty) {
        setHasExternalConflict(true);
      } else {
        setDraft(buildEditableDraft(selectedContact));
        setLoadedVersion(selectedContact.version);
        setHasExternalConflict(false);
      }
    }
  }, [selectedContact, loadedVersion, isDirty]);

  // Escape fecha a ficha (apenas se nenhum modal filho estiver aberto)
  useEffect(() => {
    if (!selectedContact) return;
    const handleKeyDown = (event) => {
      if (event.key !== 'Escape') return;
      if (
        completeModalOpen ||
        rescheduleModalOpen ||
        saleModalOpen ||
        closeModalOpen ||
        deleteModalOpen ||
        templateModalOpen
      ) {
        return;
      }
      if (document.querySelector('[role="dialog"]')) return;
      event.preventDefault();
      closeContact();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    selectedContact,
    completeModalOpen,
    rescheduleModalOpen,
    saleModalOpen,
    closeModalOpen,
    deleteModalOpen,
    templateModalOpen,
    closeContact,
  ]);

  const stagesForWallet = useMemo(() => {
    if (!selectedContact) return [];
    return getAvailableStagesForGroup(selectedContact.group, customStages, contacts);
  }, [selectedContact, customStages, contacts]);

  const nicheSuggestions = useMemo(() => {
    const set = new Set(SUGGESTED_NICHES);
    contacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts]);

  const activeClientRecurrences = useMemo(() => {
    if (!selectedContact) return [];
    return (finance.recurrences || []).filter(
      (r) => r.contactId === selectedContact.id && r.status === 'Ativa'
    );
  }, [finance.recurrences, selectedContact]);

  const activeClientMrr = useMemo(
    () => activeClientRecurrences.reduce((sum, r) => sum + (Number(r.monthlyValue) || 0), 0),
    [activeClientRecurrences]
  );

  if (!selectedContact || !draft) return null;

  const displayName = getContactDisplayName(selectedContact);
  const secondaryName = getContactSecondaryName(selectedContact);
  const dueInfo = describeDueDate(selectedContact.nextActionDue);
  const latestEvent = selectedContactEvents[0] || null;

  const whatsappUrl = getWhatsAppUrl(selectedContact.whatsapp);
  const instagramUrl = getInstagramUrl(selectedContact.instagram);
  const websiteUrl = getWebsiteUrl(selectedContact.website);
  const mailtoUrl = getMailtoUrl(selectedContact.email);
  const previewHref = getWebsiteUrl(selectedContact.previewUrl);
  const proposalHref = getWebsiteUrl(selectedContact.proposalUrl);

  const toggleSection = (key) => {
    setOpenSections((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const updateDraftField = (field, value) => {
    setDraft((prev) => ({ ...prev, [field]: value }));
    setIsDirty(true);
    setSaveError('');
  };

  const updateQualificationField = (field, value) => {
    setDraft((prev) => ({
      ...prev,
      qualification: { ...prev.qualification, [field]: value },
    }));
    setIsDirty(true);
    setSaveError('');
  };

  const handleReloadLatest = () => {
    setDraft(buildEditableDraft(selectedContact));
    setLoadedVersion(selectedContact.version);
    setIsDirty(false);
    setHasExternalConflict(false);
    setSaveError('');
  };

  const handleStageChange = async (event) => {
    const nextStage = event.target.value;
    if (nextStage === selectedContact.stage) return;
    setSaveError('');
    try {
      const updated = await changeStage(selectedContact.id, nextStage, selectedContact.version);
      if (updated && !isDirty) {
        setLoadedVersion(updated.version);
      }
    } catch (err) {
      if (isConflictError(err)) {
        setHasExternalConflict(true);
      }
      setSaveError(err?.message || 'Não foi possível alterar a etapa.');
    }
  };

  const handleSaveActionInline = async (e) => {
    e.preventDefault();
    if (actionSaving) return;
    setActionSaving(true);
    setSaveError('');
    try {
      const updated = await updateContact(
        selectedContact.id,
        {
          nextAction: actionTextDraft.trim(),
          nextActionDue: actionDueDraft.trim(),
        },
        selectedContact.version
      );
      setEditingAction(false);
      if (!isDirty && updated) {
        setLoadedVersion(updated.version);
      }
    } catch (err) {
      if (isConflictError(err)) setHasExternalConflict(true);
      setSaveError(err?.message || 'Não foi possível atualizar a próxima ação.');
    } finally {
      setActionSaving(false);
    }
  };

  const handleStartEditEvent = (ev) => {
    setDeletingEventId(null);
    setEditingEventId(ev.id);
    setEditEventSummary(ev.summary || '');
    setEditEventDetails(ev.details || ev.summary || '');
    setEditEventDateTime(ev.dateProven ? toLocalDateTimeInput(ev.occurredAt) : '');
    setEditEventError('');
  };

  const handleSaveEditEvent = async (e, ev) => {
    e.preventDefault();
    if (editEventSaving) return;
    setEditEventError('');

    const isNoteLike = ev.type === EVENT_TYPES.NOTE || ev.type === EVENT_TYPES.LEGACY_NOTE;
    const cleanedDetails = editEventDetails.trim();
    const cleanedSummary = isNoteLike
      ? cleanedDetails.slice(0, 120)
      : editEventSummary.trim();

    if (isNoteLike && !cleanedDetails) {
      setEditEventError('O texto da nota não pode ficar vazio.');
      return;
    }
    if (!isNoteLike && !cleanedSummary) {
      setEditEventError('O resumo do registro não pode ficar vazio.');
      return;
    }

    let nextOccurredAt = ev.occurredAt;
    if (editEventDateTime.trim()) {
      const parsedIso = fromLocalDateTimeInput(editEventDateTime);
      if (!parsedIso) {
        setEditEventError('Data ou hora inválida.');
        return;
      }
      nextOccurredAt = parsedIso;
    } else if (ev.type === EVENT_TYPES.LEGACY_NOTE) {
      nextOccurredAt = null;
    }

    setEditEventSaving(true);
    try {
      await updateTimelineEvent(ev.id, {
        summary: cleanedSummary,
        details: isNoteLike ? cleanedDetails : editEventDetails.trim(),
        occurredAt: nextOccurredAt,
        dateProven: Boolean(nextOccurredAt),
      });
      setEditingEventId(null);
    } catch (err) {
      setEditEventError(err?.message || 'Não foi possível salvar a edição.');
    } finally {
      setEditEventSaving(false);
    }
  };

  const handleConfirmDeleteEvent = async (eventId) => {
    if (editEventSaving) return;
    setEditEventSaving(true);
    try {
      await deleteTimelineEvent(eventId);
      setDeletingEventId(null);
    } catch (err) {
      setSaveError(err?.message || 'Não foi possível excluir o registro.');
    } finally {
      setEditEventSaving(false);
    }
  };

  const handleRecordEvent = async (e) => {
    e.preventDefault();
    if (eventSubmitting) return;
    setEventError('');

    if (eventType === EVENT_TYPES.NOTE && !eventText.trim()) {
      setEventError('Escreva o texto da nota antes de registrar.');
      return;
    }

    setEventSubmitting(true);
    try {
      const res = await recordManualEvent(
        selectedContact.id,
        {
          type: eventType,
          details: eventText.trim(),
          syncStage: syncStageOnEvent,
          availableStages: stagesForWallet,
        },
        selectedContact.version
      );
      setEventText('');
      setEventType(EVENT_TYPES.NOTE);
      if (!isDirty && res?.contact) {
        setLoadedVersion(res.contact.version);
      }
    } catch (err) {
      if (isConflictError(err)) setHasExternalConflict(true);
      setEventError(err?.message || 'Não foi possível registrar o evento.');
    } finally {
      setEventSubmitting(false);
    }
  };

  const handleSaveDetails = async (e) => {
    if (e) e.preventDefault();
    if (saving) return;
    setSaveError('');

    const negotiatedValue = parseCurrencyInput(draft.negotiatedValueText);
    if (draft.negotiatedValueText.trim() && negotiatedValue === null) {
      setSaveError('Valor negociado inválido. Use números (ex.: 3500 ou 3.500,00).');
      return;
    }

    const contractedValue = parseCurrencyInput(draft.contractedValueText);
    if (draft.contractedValueText.trim() && contractedValue === null) {
      setSaveError('Valor contratado inválido.');
      return;
    }

    const receivedValue = parseCurrencyInput(draft.receivedValueText);
    if (draft.receivedValueText.trim() && receivedValue === null) {
      setSaveError('Valor recebido inválido.');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateContact(
        selectedContact.id,
        {
          businessName: draft.businessName.trim(),
          contactName: draft.contactName.trim(),
          niche: draft.niche.trim(),
          instagram: draft.instagram.trim(),
          whatsapp: draft.whatsapp.trim(),
          email: draft.email.trim(),
          website: draft.website.trim(),
          solutionInterest: draft.solutionInterest.trim(),
          leadOrigin: draft.leadOrigin.trim(),
          approachChannel: draft.approachChannel.trim(),
          previewUrl: draft.previewUrl.trim(),
          proposalUrl: draft.proposalUrl.trim(),
          negotiatedValue,
          contractedService: draft.contractedService.trim(),
          contractedValue,
          receivedValue,
          doNotContact: draft.doNotContact,
          closureReason: draft.closureReason.trim(),
          closureNote: draft.closureNote.trim(),
          qualification: draft.qualification,
        },
        loadedVersion
      );
      setLoadedVersion(updated.version);
      setIsDirty(false);
      setHasExternalConflict(false);
    } catch (err) {
      if (isConflictError(err)) {
        setHasExternalConflict(true);
      }
      setSaveError(err?.message || 'Não foi possível salvar os dados da ficha.');
    } finally {
      setSaving(false);
    }
  };

  const handleReactivate = async () => {
    try {
      await reactivateContact(
        selectedContact.id,
        WALLETS.PROSPECTION,
        selectedContact.version
      );
    } catch (err) {
      setSaveError(err?.message || 'Não foi possível reativar o contato.');
    }
  };

  const canSyncStage =
    selectedContact.group === WALLETS.PROSPECTION &&
    [
      EVENT_TYPES.FIRST_APPROACH,
      EVENT_TYPES.FOLLOWUP_1,
      EVENT_TYPES.FOLLOWUP_2,
      EVENT_TYPES.BREAK_UP,
      EVENT_TYPES.RESPONSE,
      EVENT_TYPES.PREVIEW_SENT,
      EVENT_TYPES.PROPOSAL_SENT,
    ].includes(eventType);

  return (
    <>
      {/* Backdrop sutil quando a ficha sobrepõe a lista (abaixo de 1360px) */}
      <div
        className="fixed inset-0 z-[55] bg-brand-black/25 min-[1360px]:hidden animate-gds-fade"
        onClick={closeContact}
        aria-hidden="true"
      />

      <aside
        ref={drawerRef}
        tabIndex={-1}
        aria-label={`Ficha de ${displayName}`}
        className="fixed inset-0 z-[60] flex flex-col bg-brand-white border-l border-brand-stone shadow-[0_10px_32px_rgba(13,13,13,0.12)] md:left-auto md:w-[min(460px,calc(100vw-48px))] lg:w-[440px] min-[1360px]:w-[488px] animate-gds-drawer focus:outline-none"
      >
        {/* Barra superior fixa da ficha */}
        <header className="shrink-0 border-b border-brand-stone bg-brand-white px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <button
                type="button"
                onClick={closeContact}
                aria-label="Voltar para a lista"
                className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-brand-stone text-brand-black hover:bg-surface-subtle md:hidden cursor-pointer"
              >
                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
              </button>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="editorial-label text-[11px] text-brand-muted">
                    {selectedContact.group}
                  </span>
                  {selectedContact.niche ? (
                    <>
                      <span className="text-brand-stone" aria-hidden="true">
                        /
                      </span>
                      <span className="text-[12px] text-brand-muted truncate max-w-[200px]">
                        {selectedContact.niche}
                      </span>
                    </>
                  ) : null}
                  {activeClientRecurrences.length > 0 ? (
                    <span className="inline-flex items-center rounded-[4px] border border-[#C5E3D1] bg-[#E8F4ED] px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-[#1D6A40]">
                      Recorrente · {formatBRL(activeClientMrr)}/mês
                    </span>
                  ) : null}
                </div>
                <h2 className="mt-1 font-heading text-[20px] font-extrabold leading-tight tracking-[-0.025em] text-brand-black break-words">
                  {displayName}
                </h2>
                {secondaryName ? (
                  <p className="mt-0.5 text-[13px] text-brand-muted break-words">
                    Contato: {secondaryName}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isDirty ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={handleSaveDetails}
                  disabled={saving}
                  className="md:hidden"
                >
                  {saving ? 'Salvando...' : 'Salvar'}
                </Button>
              ) : null}
              <button
                type="button"
                onClick={closeContact}
                aria-label="Fechar ficha"
                className="hidden md:inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-brand-muted hover:bg-surface-subtle hover:text-brand-black cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
          </div>

          {/* Etapa e ações da carteira */}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <label htmlFor="drawer-stage-select" className="sr-only">
              Etapa atual
            </label>
            <select
              id="drawer-stage-select"
              value={selectedContact.stage}
              onChange={handleStageChange}
              className="h-9 min-w-[170px] flex-1 rounded-[6px] border border-brand-stone bg-brand-ivory px-2.5 text-[13px] font-medium text-brand-black focus:border-brand-black focus:outline-none"
            >
              {stagesForWallet.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>

            {selectedContact.group === WALLETS.TRIAGE ? (
              <>
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => promoteContactsToProspection([selectedContact.id])}
                >
                  Enviar para Prospecção
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  onClick={() => setDeleteModalOpen(true)}
                >
                  Descartar
                </Button>
              </>
            ) : selectedContact.group === WALLETS.PROSPECTION ? (
              <>
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => setSaleModalOpen(true)}
                >
                  Registrar fechamento
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCloseModalOpen(true)}
                >
                  Encerrar
                </Button>
              </>
            ) : selectedContact.group === WALLETS.CLIENTS ? (
              <>
                <Button
                  size="sm"
                  variant="accent"
                  onClick={() => setUpsellModalOpen(true)}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Nova venda</span>
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setCloseModalOpen(true)}
                >
                  Encerrar
                </Button>
              </>
            ) : (
              <Button size="sm" variant="secondary" onClick={handleReactivate}>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Reativar</span>
              </Button>
            )}
          </div>

          {/* Atalhos externos válidos (nunca registram abordagem automaticamente) e templates */}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setTemplateModalOpen(true)}
              className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-brand-accent/60 bg-brand-ivory px-2.5 text-[12px] font-medium text-brand-black hover:border-brand-accent hover:bg-brand-stone/30 cursor-pointer"
            >
              <MessageSquareText className="h-3.5 w-3.5 text-brand-accent" strokeWidth={1.75} />
              <span>Mensagens</span>
            </button>
            {whatsappUrl ? (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir WhatsApp em nova aba (não registra abordagem automaticamente)"
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-graphite hover:border-brand-black hover:text-brand-black"
              >
                <MessageCircle className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>WhatsApp</span>
                <ArrowUpRight className="h-3 w-3 text-brand-muted" />
              </a>
            ) : null}
            {instagramUrl ? (
              <a
                href={instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Abrir Instagram em nova aba (não registra abordagem automaticamente)"
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-graphite hover:border-brand-black hover:text-brand-black"
              >
                <Instagram className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>{formatInstagramDisplay(selectedContact.instagram) || 'Instagram'}</span>
                <ArrowUpRight className="h-3 w-3 text-brand-muted" />
              </a>
            ) : null}
            {websiteUrl ? (
              <a
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-graphite hover:border-brand-black hover:text-brand-black"
              >
                <Globe className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Site</span>
                <ArrowUpRight className="h-3 w-3 text-brand-muted" />
              </a>
            ) : null}
            {mailtoUrl ? (
              <a
                href={mailtoUrl}
                className="inline-flex h-8 items-center gap-1.5 rounded-[5px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-graphite hover:border-brand-black hover:text-brand-black"
              >
                <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>E-mail</span>
              </a>
            ) : null}
          </div>
        </header>

        {/* Corpo rolável */}
        <div className="flex-1 overflow-y-auto overflow-x-hidden">
          {/* Alerta de conflito entre abas */}
          {hasExternalConflict ? (
            <div
              role="alert"
              className="mx-5 mt-4 flex flex-col gap-2 rounded-[6px] border border-[#D4A74A] bg-[#FBF4E4] p-3 text-[13px] text-[#6E4900]"
            >
              <div className="flex items-start gap-2">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  Esta ficha foi atualizada em outra aba. Recarregue os dados mais recentes para não
                  sobrescrever alterações.
                </span>
              </div>
              <div>
                <Button size="sm" variant="secondary" onClick={handleReloadLatest}>
                  Recarregar versão atual
                </Button>
              </div>
            </div>
          ) : null}

          {saveError ? (
            <div
              role="alert"
              className="mx-5 mt-4 flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] p-3 text-[13px] text-status-error"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{saveError}</span>
            </div>
          ) : null}

          {selectedContact.doNotContact ? (
            <div className="mx-5 mt-4 flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error">
              <Ban className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Este contato pediu para não receber novos contatos comerciais. Ele fica fora dos
                lembretes da agenda.
              </span>
            </div>
          ) : null}

          {/* Bloco Próxima ação */}
          <section
            aria-label="Próxima ação"
            className="border-b border-brand-stone bg-brand-ivory/55 px-5 py-4"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="editorial-label text-[11px] text-brand-muted">Próxima ação</span>
              {!editingAction && selectedContact.group !== WALLETS.CLOSED ? (
                <button
                  type="button"
                  onClick={() => {
                    setActionTextDraft(selectedContact.nextAction || '');
                    setActionDueDraft(selectedContact.nextActionDue || '');
                    setEditingAction(true);
                  }}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-brand-graphite hover:text-brand-black cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Editar</span>
                </button>
              ) : null}
            </div>

            {editingAction ? (
              <form onSubmit={handleSaveActionInline} className="mt-2.5 space-y-2.5">
                <div>
                  <label htmlFor="inline-next-action" className="sr-only">
                    Descrição da próxima ação
                  </label>
                  <input
                    id="inline-next-action"
                    type="text"
                    value={actionTextDraft}
                    onChange={(e) => setActionTextDraft(e.target.value)}
                    placeholder="Ex.: Pedir opinião sobre a prévia enviada"
                    className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="inline-next-due" className="sr-only">
                    Data da próxima ação
                  </label>
                  <input
                    id="inline-next-due"
                    type="date"
                    value={actionDueDraft}
                    onChange={(e) => setActionDueDraft(e.target.value)}
                    className="h-9 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setActionDueDraft(getLocalDateString())}
                    className="text-[12px] text-brand-muted underline underline-offset-2 hover:text-brand-black cursor-pointer"
                  >
                    Hoje
                  </button>
                  {actionDueDraft ? (
                    <button
                      type="button"
                      onClick={() => setActionDueDraft('')}
                      className="text-[12px] text-brand-muted underline underline-offset-2 hover:text-brand-black cursor-pointer"
                    >
                      Deixar sem data
                    </button>
                  ) : null}
                </div>
                <div className="flex justify-end gap-2 pt-1">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() => setEditingAction(false)}
                    disabled={actionSaving}
                  >
                    Cancelar
                  </Button>
                  <Button size="sm" type="submit" variant="primary" disabled={actionSaving}>
                    {actionSaving ? 'Salvando...' : 'Salvar ação'}
                  </Button>
                </div>
              </form>
            ) : (
              <div className="mt-2">
                {selectedContact.group === WALLETS.CLOSED ? (
                  <p className="text-[14px] text-brand-muted">
                    Contato encerrado. Retornos operacionais removidos da agenda.
                  </p>
                ) : selectedContact.nextAction || selectedContact.nextActionDue ? (
                  <>
                    <p className="text-[15px] font-medium text-brand-black break-words">
                      {selectedContact.nextAction || 'Retorno sem descrição definida'}
                    </p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[13px] tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          dueInfo.status === 'overdue'
                            ? 'text-status-error'
                            : dueInfo.status === 'today'
                              ? 'text-brand-accent'
                              : dueInfo.status === 'none'
                                ? 'text-status-warning'
                                : 'text-brand-muted'
                        }`}
                      >
                        <Calendar className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                        <span>
                          {dueInfo.status === 'none'
                            ? 'Ação sem prazo definido (para planejar)'
                            : dueInfo.label}
                        </span>
                      </span>
                    </div>
                    <div className="mt-3 flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="primary"
                        onClick={() => setCompleteModalOpen(true)}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>Concluir</span>
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setRescheduleModalOpen(true)}
                      >
                        <Clock className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Reagendar</span>
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[14px] text-brand-muted">
                      Nenhuma próxima ação definida para este contato.
                    </p>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setActionTextDraft('');
                        setActionDueDraft(getLocalDateString());
                        setEditingAction(true);
                      }}
                    >
                      Definir ação
                    </Button>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Resumo de fechamento quando cliente */}
          {selectedContact.group === WALLETS.CLIENTS ? (
            <section className="border-b border-brand-stone px-5 py-3.5 bg-brand-white">
              <div className="grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <span className="block text-[11px] uppercase tracking-[0.08em] text-brand-muted">
                    Serviço contratado
                  </span>
                  <span className="mt-0.5 block font-medium text-brand-black">
                    {selectedContact.contractedService || 'Não informado'}
                  </span>
                </div>
                <div>
                  <span className="block text-[11px] uppercase tracking-[0.08em] text-brand-muted">
                    Contratado / Recebido
                  </span>
                  <span className="mt-0.5 block font-medium tabular-nums text-brand-black">
                    {formatBRL(selectedContact.contractedValue)} /{' '}
                    {formatBRL(selectedContact.receivedValue)}
                  </span>
                </div>
              </div>
            </section>
          ) : null}

          {/* Última interação em destaque + Linha do tempo */}
          <section aria-label="Interações e histórico" className="border-b border-brand-stone px-5 py-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-heading text-[14px] font-bold text-brand-black">
                Última interação e linha do tempo
              </h3>
              <div className="flex items-center gap-3">
                <span className="text-[12px] text-brand-muted tabular-nums">
                  {selectedContactEvents.length}{' '}
                  {selectedContactEvents.length === 1 ? 'registro' : 'registros'}
                </span>
                {selectedContactEvents.length > 0 ? (
                  <button
                    type="button"
                    onClick={() => {
                      setTimelineEditMode((prev) => {
                        const next = !prev;
                        if (!next) {
                          setEditingEventId(null);
                          setDeletingEventId(null);
                          setEditEventError('');
                        }
                        return next;
                      });
                    }}
                    className={`inline-flex items-center gap-1 text-[12px] font-medium cursor-pointer ${
                      timelineEditMode
                        ? 'text-brand-accent hover:text-brand-accent-hover'
                        : 'text-brand-graphite hover:text-brand-black'
                    }`}
                  >
                    {timelineEditMode ? (
                      <>
                        <Check className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>Concluir</span>
                      </>
                    ) : (
                      <>
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Editar</span>
                      </>
                    )}
                  </button>
                ) : null}
              </div>
            </div>

            {/* Destaque da última interação */}
            {latestEvent ? (
              <div className="mt-3 rounded-[6px] border border-brand-stone bg-brand-ivory/45 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[12px] text-brand-muted">
                  <span className="font-semibold text-brand-black">
                    {EVENT_LABELS[latestEvent.type] || 'Atualização'}
                  </span>
                  <span className="tabular-nums">
                    {latestEvent.dateProven
                      ? formatEventTimestamp(latestEvent.occurredAt)
                      : 'Histórico legado'}
                  </span>
                </div>
                <p className="mt-1 text-[14px] text-brand-graphite break-words">
                  {latestEvent.details || latestEvent.summary}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-[13px] text-brand-muted">
                Nenhuma interação registrada ainda. Use o campo abaixo para registrar nota ou marco
                comercial.
              </p>
            )}

            {/* Composer simples para nota ou evento comercial */}
            <form onSubmit={handleRecordEvent} className="mt-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center gap-2">
                <label htmlFor="event-type-select" className="sr-only">
                  Tipo de registro
                </label>
                <select
                  id="event-type-select"
                  value={eventType}
                  onChange={(e) => {
                    setEventType(e.target.value);
                    setEventError('');
                  }}
                  className="h-9 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] font-medium text-brand-black focus:border-brand-black focus:outline-none"
                >
                  {COMMERCIAL_EVENT_OPTIONS.map((opt) => (
                    <option key={opt.type} value={opt.type}>
                      {opt.label}
                    </option>
                  ))}
                </select>
                {canSyncStage ? (
                  <label className="inline-flex items-center gap-1.5 text-[12px] text-brand-graphite cursor-pointer">
                    <input
                      type="checkbox"
                      checked={syncStageOnEvent}
                      onChange={(e) => setSyncStageOnEvent(e.target.checked)}
                      className="h-3.5 w-3.5 accent-brand-black"
                    />
                    <span>Atualizar etapa</span>
                  </label>
                ) : null}
              </div>

              <div>
                <label htmlFor="event-details-input" className="sr-only">
                  Detalhes do registro
                </label>
                <textarea
                  id="event-details-input"
                  rows={2}
                  value={eventText}
                  onChange={(e) => {
                    setEventText(e.target.value);
                    if (eventError) setEventError('');
                  }}
                  placeholder={
                    eventType === EVENT_TYPES.NOTE
                      ? 'Escreva uma nota sobre a conversa ou observação relevante...'
                      : 'Contexto opcional para este marco comercial...'
                  }
                  className="w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
                />
                {eventError ? (
                  <p className="mt-1 text-[12px] text-status-error">{eventError}</p>
                ) : null}
              </div>

              <div className="flex justify-end">
                <Button size="sm" type="submit" variant="secondary" disabled={eventSubmitting}>
                  {eventSubmitting ? 'Registrando...' : 'Registrar na linha do tempo'}
                </Button>
              </div>
            </form>

            {/* Lista cronológica */}
            {selectedContactEvents.length > 0 ? (
              <ol className="mt-4 space-y-3 border-l border-brand-stone pl-4">
                {selectedContactEvents.map((ev) => {
                  const isNoteLike =
                    ev.type === EVENT_TYPES.NOTE || ev.type === EVENT_TYPES.LEGACY_NOTE;
                  const isEditingThis = editingEventId === ev.id;
                  const isDeletingThis = deletingEventId === ev.id;

                  return (
                    <li key={ev.id} className="relative text-[13px]">
                      <span
                        aria-hidden="true"
                        className={`absolute -left-[21px] top-1.5 h-2 w-2 rounded-full ${
                          ev.type === EVENT_TYPES.SALE
                            ? 'bg-status-success'
                            : ev.type === EVENT_TYPES.FIRST_APPROACH ||
                                ev.type === EVENT_TYPES.PROPOSAL_SENT ||
                                ev.type === EVENT_TYPES.PREVIEW_SENT
                              ? 'bg-brand-accent'
                              : 'bg-brand-stone'
                        }`}
                      />

                      {isEditingThis ? (
                        <form
                          onSubmit={(e) => handleSaveEditEvent(e, ev)}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              e.stopPropagation();
                              setEditingEventId(null);
                              setEditEventError('');
                            }
                          }}
                          className="rounded-[6px] border border-brand-black bg-brand-ivory/50 p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-brand-black">
                              Editar: {EVENT_LABELS[ev.type] || 'Evento'}
                            </span>
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-ev-dt-${ev.id}`}
                              className="block text-[11px] font-medium text-brand-graphite"
                            >
                              Data e hora
                            </label>
                            <input
                              id={`edit-ev-dt-${ev.id}`}
                              type="datetime-local"
                              value={editEventDateTime}
                              onChange={(e) => setEditEventDateTime(e.target.value)}
                              className="mt-1 h-8 w-full rounded-[5px] border border-brand-stone bg-brand-white px-2 text-[12px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                            />
                          </div>

                          {!isNoteLike ? (
                            <div>
                              <label
                                htmlFor={`edit-ev-sum-${ev.id}`}
                                className="block text-[11px] font-medium text-brand-graphite"
                              >
                                Resumo
                              </label>
                              <input
                                id={`edit-ev-sum-${ev.id}`}
                                type="text"
                                value={editEventSummary}
                                onChange={(e) => setEditEventSummary(e.target.value)}
                                className="mt-1 h-8 w-full rounded-[5px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                              />
                            </div>
                          ) : null}

                          <div>
                            <label
                              htmlFor={`edit-ev-det-${ev.id}`}
                              className="block text-[11px] font-medium text-brand-graphite"
                            >
                              {isNoteLike ? 'Texto da nota' : 'Observação (opcional)'}
                            </label>
                            <textarea
                              id={`edit-ev-det-${ev.id}`}
                              rows={3}
                              value={editEventDetails}
                              onChange={(e) => setEditEventDetails(e.target.value)}
                              className="mt-1 w-full rounded-[5px] border border-brand-stone bg-brand-white px-2.5 py-1.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                            />
                          </div>

                          {editEventError ? (
                            <p className="text-[12px] text-status-error">{editEventError}</p>
                          ) : null}

                          <div className="flex justify-end gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setEditingEventId(null);
                                setEditEventError('');
                              }}
                              disabled={editEventSaving}
                            >
                              Cancelar
                            </Button>
                            <Button
                              size="sm"
                              type="submit"
                              variant="primary"
                              disabled={editEventSaving}
                            >
                              {editEventSaving ? 'Salvando...' : 'Salvar'}
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5">
                            <span className="font-semibold text-brand-black">
                              {EVENT_LABELS[ev.type] || 'Evento'}
                            </span>
                            <div className="flex items-center gap-1.5">
                              <span className="text-[12px] text-brand-muted tabular-nums">
                                {ev.dateProven
                                  ? formatEventTimestamp(ev.occurredAt)
                                  : 'Data não informada (legado)'}
                              </span>
                              {timelineEditMode ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleStartEditEvent(ev)}
                                    aria-label="Editar registro da linha do tempo"
                                    title="Editar texto ou data"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-brand-muted hover:bg-surface-subtle hover:text-brand-black cursor-pointer"
                                  >
                                    <Pencil className="h-3 w-3" strokeWidth={1.75} />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingEventId(null);
                                      setDeletingEventId(ev.id);
                                    }}
                                    aria-label="Excluir registro da linha do tempo"
                                    title="Excluir registro"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded-[4px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer"
                                  >
                                    <Trash2 className="h-3 w-3" strokeWidth={1.75} />
                                  </button>
                                </>
                              ) : null}
                            </div>
                          </div>

                          {isNoteLike ? (
                            <p className="mt-0.5 text-brand-graphite break-words whitespace-pre-line">
                              {ev.details || ev.summary}
                            </p>
                          ) : (
                            <>
                              <p className="mt-0.5 text-brand-graphite break-words">{ev.summary}</p>
                              {ev.details && ev.details !== ev.summary ? (
                                <p className="mt-0.5 text-brand-muted break-words whitespace-pre-line">
                                  {ev.details}
                                </p>
                              ) : null}
                            </>
                          )}

                          {isDeletingThis ? (
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-[5px] border border-[#E6B8B4] bg-[#FCECEB]/75 px-2.5 py-2 text-[12px]">
                              <span className="text-brand-black">Excluir este registro?</span>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => setDeletingEventId(null)}
                                  disabled={editEventSaving}
                                >
                                  Cancelar
                                </Button>
                                <Button
                                  size="sm"
                                  variant="danger"
                                  onClick={() => handleConfirmDeleteEvent(ev.id)}
                                  disabled={editEventSaving}
                                >
                                  Excluir
                                </Button>
                              </div>
                            </div>
                          ) : null}
                        </>
                      )}
                    </li>
                  );
                })}
              </ol>
            ) : null}
          </section>

          {/* Seções recolhíveis de cadastro */}
          <form onSubmit={handleSaveDetails}>
            <CollapsibleSection
              id="contato"
              title="Contato"
              subtitle="Dados da empresa e canais"
              isOpen={openSections.contato}
              onToggle={() => toggleSection('contato')}
            >
              <div>
                <label
                  htmlFor="edit-business-name"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Negócio
                </label>
                <input
                  id="edit-business-name"
                  type="text"
                  value={draft.businessName}
                  onChange={(e) => updateDraftField('businessName', e.target.value)}
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-contact-name"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Pessoa de contato
                  </label>
                  <input
                    id="edit-contact-name"
                    type="text"
                    value={draft.contactName}
                    onChange={(e) => updateDraftField('contactName', e.target.value)}
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-niche"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Nicho
                  </label>
                  <ComboInput
                    id="edit-niche"
                    value={draft.niche}
                    onChange={(val) => updateDraftField('niche', val)}
                    options={nicheSuggestions}
                    placeholder="Selecione ou digite o nicho"
                    className="mt-1"
                    inputClassName="h-9"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-instagram"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Instagram
                  </label>
                  <input
                    id="edit-instagram"
                    type="text"
                    value={draft.instagram}
                    onChange={(e) => updateDraftField('instagram', e.target.value)}
                    placeholder="@perfil"
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-whatsapp"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    WhatsApp
                  </label>
                  <input
                    id="edit-whatsapp"
                    type="tel"
                    value={draft.whatsapp}
                    onChange={(e) => updateDraftField('whatsapp', e.target.value)}
                    placeholder="(11) 99999-9999"
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-email"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    E-mail
                  </label>
                  <input
                    id="edit-email"
                    type="email"
                    value={draft.email}
                    onChange={(e) => updateDraftField('email', e.target.value)}
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-website"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Site atual
                  </label>
                  <input
                    id="edit-website"
                    type="text"
                    value={draft.website}
                    onChange={(e) => updateDraftField('website', e.target.value)}
                    placeholder="https://..."
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>
              </div>

              {selectedContact.legacyContactRaw ? (
                <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/50 px-3 py-2 text-[12px] text-brand-muted">
                  <span className="font-medium text-brand-graphite">
                    Texto original do contato (backup legado):
                  </span>{' '}
                  <span className="break-words">{selectedContact.legacyContactRaw}</span>
                </div>
              ) : null}
            </CollapsibleSection>

            <CollapsibleSection
              id="oportunidade"
              title="Oportunidade"
              subtitle="Origem, canal, links e valores"
              isOpen={openSections.oportunidade}
              onToggle={() => toggleSection('oportunidade')}
            >
              <div>
                <label
                  htmlFor="edit-solution"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Solução de interesse
                </label>
                <ComboInput
                  id="edit-solution"
                  value={draft.solutionInterest}
                  onChange={(val) => updateDraftField('solutionInterest', val)}
                  options={SUGGESTED_SOLUTIONS}
                  placeholder="Ex.: Site institucional, Landing page"
                  className="mt-1"
                  inputClassName="h-9"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-origin"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Origem do lead
                  </label>
                  <ComboInput
                    id="edit-origin"
                    value={draft.leadOrigin}
                    onChange={(val) => updateDraftField('leadOrigin', val)}
                    options={SUGGESTED_ORIGINS}
                    placeholder="Ex.: Indicação, Google Maps"
                    className="mt-1"
                    inputClassName="h-9"
                  />
                </div>

                <div>
                  <label
                    htmlFor="edit-channel"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Canal da abordagem
                  </label>
                  <ComboInput
                    id="edit-channel"
                    value={draft.approachChannel}
                    onChange={(val) => updateDraftField('approachChannel', val)}
                    options={SUGGESTED_CHANNELS}
                    placeholder="Ex.: WhatsApp, Instagram"
                    className="mt-1"
                    inputClassName="h-9"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="edit-preview-url"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Link da prévia
                  </label>
                  {previewHref ? (
                    <a
                      href={previewHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[12px] text-brand-accent hover:underline"
                    >
                      <span>Abrir</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
                <input
                  id="edit-preview-url"
                  type="text"
                  value={draft.previewUrl}
                  onChange={(e) => updateDraftField('previewUrl', e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="edit-proposal-url"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Link da proposta
                  </label>
                  {proposalHref ? (
                    <a
                      href={proposalHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-0.5 text-[12px] text-brand-accent hover:underline"
                    >
                      <span>Abrir</span>
                      <ArrowUpRight className="h-3 w-3" />
                    </a>
                  ) : null}
                </div>
                <input
                  id="edit-proposal-url"
                  type="text"
                  value={draft.proposalUrl}
                  onChange={(e) => updateDraftField('proposalUrl', e.target.value)}
                  placeholder="https://..."
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="edit-negotiated-value"
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    Valor negociado (R$, opcional)
                  </label>
                  <input
                    id="edit-negotiated-value"
                    type="text"
                    inputMode="decimal"
                    value={draft.negotiatedValueText}
                    onChange={(e) => updateDraftField('negotiatedValueText', e.target.value)}
                    placeholder="Ex.: 3.500,00"
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>

                {selectedContact.group === WALLETS.CLIENTS ? (
                  <div>
                    <label
                      htmlFor="edit-contracted-service"
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      Serviço contratado
                    </label>
                    <input
                      id="edit-contracted-service"
                      type="text"
                      value={draft.contractedService}
                      onChange={(e) => updateDraftField('contractedService', e.target.value)}
                      className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                    />
                  </div>
                ) : null}
              </div>

              {selectedContact.group === WALLETS.CLIENTS ? (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="edit-contracted-value"
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      Valor contratado (R$)
                    </label>
                    <input
                      id="edit-contracted-value"
                      type="text"
                      inputMode="decimal"
                      value={draft.contractedValueText}
                      onChange={(e) => updateDraftField('contractedValueText', e.target.value)}
                      className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-received-value"
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      Dinheiro recebido (R$)
                    </label>
                    <input
                      id="edit-received-value"
                      type="text"
                      inputMode="decimal"
                      value={draft.receivedValueText}
                      onChange={(e) => updateDraftField('receivedValueText', e.target.value)}
                      className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}
            </CollapsibleSection>

            <CollapsibleSection
              id="qualificacao"
              title="Qualificação"
              subtitle="Diagnóstico, objetivo e materiais"
              isOpen={openSections.qualificacao}
              onToggle={() => toggleSection('qualificacao')}
            >
              {[
                {
                  key: 'businessSummary',
                  label: 'O que o negócio faz',
                  placeholder: 'Serviços principais, diferencial e posicionamento',
                },
                {
                  key: 'targetAudience',
                  label: 'Público',
                  placeholder: 'Perfil do cliente atendido pelo negócio',
                },
                {
                  key: 'observedProblem',
                  label: 'Problema observado',
                  placeholder: 'Gargalo atual na presença digital ou conversão',
                },
                {
                  key: 'pageGoal',
                  label: 'Objetivo da página',
                  placeholder: 'Ex.: Apresentar serviços com clareza e qualificar contatos',
                },
                {
                  key: 'expectedVisitorAction',
                  label: 'Ação esperada do visitante',
                  placeholder: 'Ex.: Agendar avaliação pelo WhatsApp',
                },
                {
                  key: 'visualDirection',
                  label: 'Direção visual',
                  placeholder: 'Tom editorial, referências e restrições visuais',
                },
                {
                  key: 'verifiableProofs',
                  label: 'Provas verificáveis',
                  placeholder: 'Cases reais, anos de atuação, registros ou depoimentos autorizados',
                },
                {
                  key: 'materialLinks',
                  label: 'Links de materiais',
                  placeholder: 'Pastas de fotos, identidade visual, briefing ou documentos',
                },
              ].map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`qual-${field.key}`}
                    className="block text-[12px] font-medium text-brand-graphite"
                  >
                    {field.label}
                  </label>
                  <textarea
                    id={`qual-${field.key}`}
                    rows={2}
                    value={draft.qualification[field.key]}
                    onChange={(e) => updateQualificationField(field.key, e.target.value)}
                    placeholder={field.placeholder}
                    className="mt-1 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
                  />
                </div>
              ))}
            </CollapsibleSection>

            <CollapsibleSection
              id="encerramento"
              title="Preferências e encerramento"
              subtitle={selectedContact.doNotContact ? 'Não contatar ativo' : 'Controle de contato'}
              isOpen={openSections.encerramento}
              onToggle={() => toggleSection('encerramento')}
            >
              {selectedContact.group === WALLETS.CLOSED ? (
                <div className="space-y-3">
                  <div className="text-[13px] text-brand-graphite">
                    <span className="font-medium text-brand-black">Classificação: </span>
                    {CLOSURE_TYPE_LABELS[selectedContact.closureType] || selectedContact.stage}
                  </div>
                  <div>
                    <label
                      htmlFor="edit-closure-reason"
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      Motivo
                    </label>
                    <input
                      id="edit-closure-reason"
                      type="text"
                      value={draft.closureReason}
                      onChange={(e) => updateDraftField('closureReason', e.target.value)}
                      className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="edit-closure-note"
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      Observação
                    </label>
                    <textarea
                      id="edit-closure-note"
                      rows={2}
                      value={draft.closureNote}
                      onChange={(e) => updateDraftField('closureNote', e.target.value)}
                      className="mt-1 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                    />
                  </div>
                </div>
              ) : null}

              <label className="flex items-start gap-2.5 rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={draft.doNotContact}
                  onChange={(e) => updateDraftField('doNotContact', e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-brand-accent"
                />
                <span className="text-[13px] text-brand-black">
                  Não receber novos contatos comerciais (bloqueia lembretes na agenda)
                </span>
              </label>

              <div className="border-t border-brand-stone pt-3">
                <p className="text-[12px] text-brand-muted">
                  Lead fictício, teste ou cadastro duplicado? Remova definitivamente sem deixar
                  registro no histórico ou nos indicadores.
                </p>
                <div className="mt-2">
                  <Button
                    size="sm"
                    variant="danger"
                    onClick={() => setDeleteModalOpen(true)}
                  >
                    <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Excluir permanentemente</span>
                  </Button>
                </div>
              </div>
            </CollapsibleSection>
          </form>
        </div>

        {/* Barra de salvamento quando há alterações pendentes */}
        {isDirty ? (
          <footer className="shrink-0 flex items-center justify-between gap-3 border-t border-brand-stone bg-brand-ivory px-5 py-3">
            <span className="text-[13px] text-brand-graphite">Alterações não salvas</span>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={handleReloadLatest} disabled={saving}>
                Descartar
              </Button>
              <Button size="sm" variant="primary" onClick={handleSaveDetails} disabled={saving}>
                <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{saving ? 'Salvando...' : 'Salvar ficha'}</span>
              </Button>
            </div>
          </footer>
        ) : null}
      </aside>

      {/* Modais acionados pela ficha */}
      <CompleteActionModal
        contact={selectedContact}
        open={completeModalOpen}
        onOpenChange={setCompleteModalOpen}
        onRequestCloseContact={(_, noteText, responded) => {
          setCompleteModalOpen(false);
          setCloseInitialNote(noteText || '');
          setCloseInitialResponded(Boolean(responded));
          setCloseModalOpen(true);
        }}
      />
      <RescheduleModal
        contact={selectedContact}
        open={rescheduleModalOpen}
        onOpenChange={setRescheduleModalOpen}
      />
      <CloseSaleModal
        contact={selectedContact}
        open={saleModalOpen}
        onOpenChange={setSaleModalOpen}
      />
      <CloseContactModal
        contact={selectedContact}
        open={closeModalOpen}
        initialNote={closeInitialNote}
        initialLeadResponded={closeInitialResponded}
        onOpenChange={(open) => {
          setCloseModalOpen(open);
          if (!open) {
            setCloseInitialNote('');
            setCloseInitialResponded(false);
          }
        }}
        onRequestDelete={() => setDeleteModalOpen(true)}
      />
      <DeleteContactModal
        contact={selectedContact}
        open={deleteModalOpen}
        onOpenChange={setDeleteModalOpen}
      />
      <SaleModal
        open={upsellModalOpen}
        onOpenChange={setUpsellModalOpen}
        prefillContact={selectedContact}
        contacts={contacts}
        products={finance.products}
        productPrices={finance.productPrices}
        existingSales={finance.sales}
        onSaveSaleWithReceivables={saveSaleWithReceivables}
        onSaveSale={saveSale}
      />
      <UseTemplateModal
        open={templateModalOpen}
        onOpenChange={setTemplateModalOpen}
        contact={selectedContact}
      />
    </>
  );
}
