import { useEffect, useState } from 'react';
import { AlertCircle, Check, Pencil, Trash2, X } from 'lucide-react';
import {
  CLOSURE_TYPES,
  CLOSURE_TYPE_LABELS,
  DEFAULT_STAGES,
  SUGGESTED_CLOSURE_REASONS,
  SUGGESTED_SOLUTIONS,
  WALLETS,
} from '../../domain/constants.js';
import { getAvailableStagesForGroup } from '../../domain/contacts.js';
import { addLocalDays, getLocalDateString, getNextMonday } from '../../domain/dates.js';
import { buildInstallmentsForSale, createSaleRecord } from '../../domain/finance.js';
import { getContactDisplayName, parseCurrencyInput } from '../../domain/formatters.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function CompleteActionModal({
  contact,
  open,
  onOpenChange,
  onSuccess,
  onRequestCloseContact,
}) {
  const { completeNextAction } = useCrm();
  const [completionNote, setCompletionNote] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [nextActionDue, setNextActionDue] = useState('');
  const [leadResponded, setLeadResponded] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setCompletionNote('');
      setNextAction('');
      setNextActionDue('');
      setLeadResponded(false);
      setError('');
    }
  }, [open, contact?.id]);

  if (!contact) return null;

  const today = getLocalDateString();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const updated = await completeNextAction(
        contact.id,
        { completionNote, nextAction, nextActionDue, leadResponded },
        contact.version
      );
      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err) {
      setError(err?.message || 'Não foi possível concluir a ação.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Concluir ação"
      description={`${getContactDisplayName(contact)}: ${contact.nextAction || 'Retorno agendado'}`}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="complete-note"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Resumo do que aconteceu (opcional)
          </label>
          <textarea
            id="complete-note"
            rows={2}
            value={completionNote}
            onChange={(e) => setCompletionNote(e.target.value)}
            placeholder="Ex.: Enviou feedback positivo sobre a prévia e pediu proposta."
            className="mt-1.5 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-[6px] border border-brand-stone bg-brand-ivory/60 px-3 py-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={leadResponded}
            onChange={(e) => setLeadResponded(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand-black"
          />
          <span className="text-[13px] text-brand-black text-pretty">
            O lead respondeu{' '}
            <span className="text-brand-muted">
              (registra a resposta na linha do tempo e nos indicadores)
            </span>
          </span>
        </label>

        <div className="border-t border-brand-stone pt-4">
          <p className="text-[13px] font-semibold text-brand-black">
            Definir próxima ação agora (opcional)
          </p>
          <div className="mt-2.5 space-y-3">
            <div>
              <label
                htmlFor="complete-next-action"
                className="block text-[13px] font-medium text-brand-graphite"
              >
                Próxima ação
              </label>
              <input
                id="complete-next-action"
                type="text"
                value={nextAction}
                onChange={(e) => setNextAction(e.target.value)}
                placeholder="Ex.: Enviar proposta detalhada pelo WhatsApp"
                className="mt-1 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="complete-next-due"
                className="block text-[13px] font-medium text-brand-graphite"
              >
                Data do próximo retorno
              </label>
              <div className="mt-1 flex flex-wrap items-center gap-2">
                <input
                  id="complete-next-due"
                  type="date"
                  value={nextActionDue}
                  onChange={(e) => setNextActionDue(e.target.value)}
                  className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setNextActionDue(addLocalDays(today, 1))}
                >
                  Amanhã
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setNextActionDue(addLocalDays(today, 3))}
                >
                  Em 3 dias
                </Button>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setNextActionDue(getNextMonday(today))}
                >
                  Próx. segunda
                </Button>
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-stone pt-4">
          {onRequestCloseContact && contact.group !== WALLETS.CLOSED ? (
            <button
              type="button"
              disabled={submitting}
              onClick={() => {
                onOpenChange(false);
                onRequestCloseContact(contact, completionNote.trim(), leadResponded);
              }}
              className="rounded-[6px] px-2.5 py-1.5 text-[13px] font-medium text-status-error hover:bg-[#FCECEB] cursor-pointer transition-colors"
            >
              Encerrar contato
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Registrando...' : 'Confirmar conclusão'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function RescheduleModal({ contact, open, onOpenChange, onSuccess }) {
  const { rescheduleNextAction } = useCrm();
  const today = getLocalDateString();
  const [newDue, setNewDue] = useState(addLocalDays(today, 1));
  const [nextAction, setNextAction] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && contact) {
      setNewDue(addLocalDays(getLocalDateString(), 1));
      setNextAction(contact.nextAction || '');
      setReason('');
      setError('');
    }
  }, [open, contact]);

  if (!contact) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const updated = await rescheduleNextAction(
        contact.id,
        { newDue, nextAction, reason },
        contact.version
      );
      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err) {
      setError(err?.message || 'Não foi possível reagendar.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Reagendar retorno"
      description={getContactDisplayName(contact)}
      maxWidthClass="max-w-[460px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div>
          <span className="block text-[13px] font-medium text-brand-graphite">
            Atalhos rápidos
          </span>
          <div className="mt-1.5 flex flex-wrap gap-2">
            {[
              { label: 'Hoje', date: today },
              { label: 'Amanhã', date: addLocalDays(today, 1) },
              { label: 'Em 3 dias', date: addLocalDays(today, 3) },
              { label: 'Próx. segunda', date: getNextMonday(today) },
              { label: 'Em 7 dias', date: addLocalDays(today, 7) },
            ].map((preset) => (
              <button
                key={preset.label}
                type="button"
                onClick={() => setNewDue(preset.date)}
                className={`h-9 rounded-[6px] border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  newDue === preset.date
                    ? 'border-brand-black bg-brand-black text-brand-ivory'
                    : 'border-brand-stone bg-brand-white text-brand-graphite hover:bg-surface-subtle'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label
            htmlFor="reschedule-date"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Nova data
          </label>
          <input
            id="reschedule-date"
            type="date"
            required
            value={newDue}
            onChange={(e) => setNewDue(e.target.value)}
            className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="reschedule-action"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Próxima ação
          </label>
          <input
            id="reschedule-action"
            type="text"
            value={nextAction}
            onChange={(e) => setNextAction(e.target.value)}
            placeholder="Descreva a ação para a nova data"
            className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="reschedule-reason"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Observação (opcional)
          </label>
          <input
            id="reschedule-reason"
            type="text"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Ex.: Solicitou retomar na semana seguinte"
            className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Salvando...' : 'Salvar nova data'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function CloseSaleModal({ contact, open, onOpenChange, onSuccess }) {
  const { registerSale, customStages, contacts, finance, saveSaleWithReceivables } = useCrm();
  const [contractedService, setContractedService] = useState('');
  const [contractedValueText, setContractedValueText] = useState('');
  const [receivedValueText, setReceivedValueText] = useState('');
  const [closedDate, setClosedDate] = useState(getLocalDateString());
  const [clientStage, setClientStage] = useState(DEFAULT_STAGES[WALLETS.CLIENTS][0]);
  const [replaceFollowUp, setReplaceFollowUp] = useState(true);
  const [firstProjectAction, setFirstProjectAction] = useState('Enviar briefing e alinhar materiais');
  const [firstProjectActionDue, setFirstProjectActionDue] = useState(addLocalDays(getLocalDateString(), 1));
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const clientStages = getAvailableStagesForGroup(WALLETS.CLIENTS, customStages, contacts);

  useEffect(() => {
    if (open && contact) {
      setContractedService(contact.solutionInterest || '');
      setContractedValueText(
        contact.negotiatedValue !== null && contact.negotiatedValue !== undefined
          ? String(contact.negotiatedValue).replace('.', ',')
          : ''
      );
      setReceivedValueText('');
      setClosedDate(getLocalDateString());
      setClientStage(DEFAULT_STAGES[WALLETS.CLIENTS][0]);
      setReplaceFollowUp(true);
      setFirstProjectAction('Enviar briefing e alinhar materiais');
      setFirstProjectActionDue(addLocalDays(getLocalDateString(), 1));
      setNote('');
      setError('');
    }
  }, [open, contact]);

  if (!contact) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');

    const parsedContracted = parseCurrencyInput(contractedValueText);
    if (contractedValueText.trim() && parsedContracted === null) {
      setError('Informe um valor contratado válido (ex.: 3500 ou 3.500,00).');
      return;
    }

    const parsedReceived = parseCurrencyInput(receivedValueText);
    if (receivedValueText.trim() && parsedReceived === null) {
      setError('Informe um valor recebido válido.');
      return;
    }

    setSubmitting(true);
    try {
      const updated = await registerSale(
        contact.id,
        {
          contractedService,
          contractedValue: parsedContracted,
          receivedValue: parsedReceived,
          closedDate,
          clientStage,
          replaceFollowUp,
          firstProjectAction,
          firstProjectActionDue,
          note,
        },
        contact.version
      );

      // Espelha a venda no módulo Financeiro quando houver valor contratado e schema disponível
      if (parsedContracted && parsedContracted > 0 && !finance.schemaMissing) {
        try {
          const nowIso = new Date().toISOString();
          const matchedProduct = finance.products.find(
            (p) => p.name.toLowerCase() === contractedService.trim().toLowerCase()
          );
          const saleRecord = createSaleRecord(
            {
              contactId: contact.id,
              clientName: getContactDisplayName(contact),
              productId: matchedProduct?.id || null,
              productName: contractedService.trim() || 'Serviço contratado',
              saleDate: closedDate || getLocalDateString(),
              quantity: 1,
              listPrice: parsedContracted,
              totalValue: parsedContracted,
              channel: contact.approachChannel || contact.leadOrigin || 'Prospecção ativa',
              status: parsedReceived && parsedReceived > 0 ? 'Entrada recebida' : 'Fechada',
              notes: note,
            },
            finance.sales,
            nowIso
          );
          const hasPartialPayment =
            parsedReceived && parsedReceived > 0 && parsedReceived < parsedContracted;
          const receivables = hasPartialPayment
            ? [
                ...buildInstallmentsForSale({
                  sale: { ...saleRecord, totalValue: parsedReceived },
                  mode: 'integral',
                  firstDueDate: saleRecord.saleDate,
                  markFirstPaid: true,
                  firstReceivedAmount: parsedReceived,
                  nowIso,
                }).map((r) => ({ ...r, installmentLabel: 'Entrada' })),
                ...buildInstallmentsForSale({
                  sale: {
                    ...saleRecord,
                    totalValue: Math.max(0, parsedContracted - parsedReceived),
                  },
                  mode: 'integral',
                  firstDueDate: addLocalDays(saleRecord.saleDate, 15),
                  markFirstPaid: false,
                  nowIso,
                }).map((r) => ({ ...r, installmentLabel: 'Saldo' })),
              ]
            : buildInstallmentsForSale({
                sale: saleRecord,
                mode: 'integral',
                firstDueDate: saleRecord.saleDate,
                markFirstPaid: Boolean(parsedReceived && parsedReceived >= parsedContracted),
                firstReceivedAmount: parsedReceived || 0,
                nowIso,
              });
          await saveSaleWithReceivables(saleRecord, receivables, { silentToast: true });
        } catch {
          // Não bloqueia o fechamento comercial se o espelho financeiro falhar
        }
      }

      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err) {
      setError(err?.message || 'Não foi possível registrar o fechamento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar fechamento"
      description={`A ficha de ${getContactDisplayName(contact)} será movida para Clientes preservando todo o histórico.`}
      maxWidthClass="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="sale-service"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Serviço contratado
            </label>
            <ComboInput
              id="sale-service"
              value={contractedService}
              onChange={setContractedService}
              options={SUGGESTED_SOLUTIONS}
              placeholder="Ex.: Site institucional"
              className="mt-1.5"
              inputClassName="h-10"
            />
          </div>

          <div>
            <label
              htmlFor="sale-stage"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Etapa inicial em Clientes
            </label>
            <select
              id="sale-stage"
              value={clientStage}
              onChange={(e) => setClientStage(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
            >
              {clientStages.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label
              htmlFor="sale-contracted"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Valor contratado (R$)
            </label>
            <input
              id="sale-contracted"
              type="text"
              inputMode="decimal"
              value={contractedValueText}
              onChange={(e) => setContractedValueText(e.target.value)}
              placeholder="Opcional"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sale-received"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Valor já recebido (R$)
            </label>
            <input
              id="sale-received"
              type="text"
              inputMode="decimal"
              value={receivedValueText}
              onChange={(e) => setReceivedValueText(e.target.value)}
              placeholder="Opcional"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="sale-date"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Data do fechamento
            </label>
            <input
              id="sale-date"
              type="date"
              value={closedDate}
              onChange={(e) => setClosedDate(e.target.value)}
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/70 p-3.5 space-y-3">
          <label className="flex items-start gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={replaceFollowUp}
              onChange={(e) => setReplaceFollowUp(e.target.checked)}
              className="mt-1 h-4 w-4 accent-brand-black"
            />
            <span className="text-[13px] text-brand-black">
              Substituir o follow-up de negociação pela primeira ação do projeto
            </span>
          </label>

          {replaceFollowUp ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_150px]">
              <div>
                <label
                  htmlFor="sale-first-action"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Primeira ação do projeto
                </label>
                <input
                  id="sale-first-action"
                  type="text"
                  value={firstProjectAction}
                  onChange={(e) => setFirstProjectAction(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>
              <div>
                <label
                  htmlFor="sale-first-due"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Prazo
                </label>
                <input
                  id="sale-first-due"
                  type="date"
                  value={firstProjectActionDue}
                  onChange={(e) => setFirstProjectActionDue(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>
            </div>
          ) : null}
        </div>

        <div>
          <label htmlFor="sale-note" className="block text-[13px] font-medium text-brand-graphite">
            Observação do fechamento (opcional)
          </label>
          <input
            id="sale-note"
            type="text"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Ex.: Sinal de 50% combinado para sexta-feira"
            className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
          />
        </div>

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Registrando...' : 'Confirmar fechamento'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}

export function CloseContactModal({
  contact,
  open,
  onOpenChange,
  onSuccess,
  onRequestDelete,
  initialNote = '',
  initialLeadResponded = false,
}) {
  const { closeContactAction } = useCrm();
  const defaultType =
    contact?.group === WALLETS.CLIENTS ? CLOSURE_TYPES.COMPLETED_ENDED : CLOSURE_TYPES.LOST;
  const [closureType, setClosureType] = useState(defaultType);
  const [closureReason, setClosureReason] = useState('');
  const [closureNote, setClosureNote] = useState('');
  const [doNotContact, setDoNotContact] = useState(false);
  const [leadResponded, setLeadResponded] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && contact) {
      setClosureType(
        contact.group === WALLETS.CLIENTS ? CLOSURE_TYPES.COMPLETED_ENDED : CLOSURE_TYPES.LOST
      );
      setClosureReason('');
      setClosureNote(initialNote || '');
      setDoNotContact(Boolean(contact.doNotContact));
      setLeadResponded(Boolean(initialLeadResponded));
      setError('');
    }
  }, [open, contact, initialNote, initialLeadResponded]);

  if (!contact) return null;

  const reasonSuggestions = SUGGESTED_CLOSURE_REASONS[closureType] || [];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      const updated = await closeContactAction(
        contact.id,
        { closureType, closureReason, closureNote, doNotContact, leadResponded },
        contact.version
      );
      onOpenChange(false);
      onSuccess?.(updated);
    } catch (err) {
      setError(err?.message || 'Não foi possível encerrar o contato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Encerrar contato"
      description={`${getContactDisplayName(contact)}. Retornos pendentes serão removidos da agenda.`}
      maxWidthClass="max-w-[500px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <fieldset className="space-y-2">
          <legend className="text-[13px] font-medium text-brand-graphite">
            Tipo de encerramento
          </legend>
          <div className="grid grid-cols-1 gap-2">
            {[CLOSURE_TYPES.LOST, CLOSURE_TYPES.COMPLETED_ENDED].map((typeKey) => (
              <label
                key={typeKey}
                className={`flex items-center gap-2.5 rounded-[6px] border px-3 py-2.5 text-[14px] cursor-pointer ${
                  closureType === typeKey
                    ? 'border-brand-black bg-brand-ivory font-medium text-brand-black'
                    : 'border-brand-stone bg-brand-white text-brand-graphite hover:bg-surface-subtle/60'
                }`}
              >
                <input
                  type="radio"
                  name="closureType"
                  value={typeKey}
                  checked={closureType === typeKey}
                  onChange={() => setClosureType(typeKey)}
                  className="h-4 w-4 accent-brand-black"
                />
                <span>{CLOSURE_TYPE_LABELS[typeKey]}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label
            htmlFor="closure-reason"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Motivo
          </label>
          <ComboInput
            id="closure-reason"
            value={closureReason}
            onChange={setClosureReason}
            options={reasonSuggestions}
            placeholder="Selecione ou escreva o motivo"
            className="mt-1.5"
            inputClassName="h-10"
          />
        </div>

        <div>
          <label
            htmlFor="closure-note"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Observação (opcional)
          </label>
          <textarea
            id="closure-note"
            rows={2}
            value={closureNote}
            onChange={(e) => setClosureNote(e.target.value)}
            placeholder="Contexto útil para consulta futura"
            className="mt-1.5 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
          />
        </div>

        <label className="flex items-start gap-2.5 rounded-[6px] border border-brand-stone bg-brand-ivory/60 px-3 py-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={leadResponded}
            onChange={(e) => setLeadResponded(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand-black"
          />
          <span className="text-[13px] text-brand-black text-pretty">
            O lead respondeu{' '}
            <span className="text-brand-muted">
              (registra a resposta na linha do tempo e nos indicadores)
            </span>
          </span>
        </label>

        <label className="flex items-start gap-2.5 rounded-[6px] border border-brand-stone bg-brand-ivory/70 p-3 cursor-pointer">
          <input
            type="checkbox"
            checked={doNotContact}
            onChange={(e) => setDoNotContact(e.target.checked)}
            className="mt-0.5 h-4 w-4 accent-brand-accent"
          />
          <span className="text-[13px] text-brand-black">
            Registrar pedido para não receber novos contatos comerciais
          </span>
        </label>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-stone pt-4">
          {onRequestDelete ? (
            <button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onRequestDelete();
              }}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 text-[12px] font-medium text-status-error hover:underline cursor-pointer disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>Cadastro de teste? Excluir sem histórico</span>
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
              Cancelar
            </Button>
            <Button type="submit" variant="primary" disabled={submitting}>
              {submitting ? 'Encerrando...' : 'Confirmar encerramento'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function DeleteContactModal({ contact, open, onOpenChange, onDeleted }) {
  const { deleteContact } = useCrm();
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setError('');
    }
  }, [open, contact?.id]);

  if (!contact) return null;

  const displayName = getContactDisplayName(contact);

  const handleConfirmDelete = async () => {
    if (submitting) return;
    setError('');
    setSubmitting(true);
    try {
      await deleteContact(contact.id);
      onOpenChange(false);
      onDeleted?.();
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir o contato.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Excluir contato permanentemente"
      description={displayName}
      maxWidthClass="max-w-[460px]"
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB]/70 p-3.5 text-[13px] text-brand-black space-y-1.5">
          <p className="font-semibold text-status-error">
            Esta ação apaga o contato sem deixar nenhum registro.
          </p>
          <p className="text-brand-graphite">
            A ficha de <strong>{displayName}</strong> e todo o histórico vinculado serão removidos
            permanentemente da agenda, de Encerrados e dos Indicadores. Use esta opção para leads
            fictícios, testes ou cadastros duplicados.
          </p>
        </div>

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-4">
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={handleConfirmDelete} disabled={submitting}>
            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{submitting ? 'Excluindo...' : 'Excluir permanentemente'}</span>
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}

export function ManageStagesModal({ group, open, onOpenChange }) {
  const { customStages, contacts, addCustomStage, renameCustomStage, deleteCustomStage } = useCrm();
  const [newStageName, setNewStageName] = useState('');
  const [editingStage, setEditingStage] = useState(null);
  const [editingValue, setEditingValue] = useState('');
  const [deletingStage, setDeletingStage] = useState(null);
  const [replacementStage, setReplacementStage] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const allStages = getAvailableStagesForGroup(group, customStages, contacts);
  const defaultStagesForGroup = DEFAULT_STAGES[group] || [];
  const defaultSet = new Set(defaultStagesForGroup.map((s) => s.toLowerCase()));

  useEffect(() => {
    if (open) {
      setNewStageName('');
      setEditingStage(null);
      setEditingValue('');
      setDeletingStage(null);
      setReplacementStage(defaultStagesForGroup[0] || '');
      setError('');
    }
  }, [open, group]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleSubmit = async (e) => {
    e.preventDefault();
    const clean = newStageName.trim();
    if (!clean) {
      setError('Informe o nome da etapa.');
      return;
    }
    if (allStages.some((s) => s.toLowerCase() === clean.toLowerCase())) {
      setError('Essa etapa já existe nesta carteira.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await addCustomStage(group, clean);
      setNewStageName('');
    } catch (err) {
      setError(err?.message || 'Não foi possível adicionar a etapa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (stage) => {
    setDeletingStage(null);
    setEditingStage(stage);
    setEditingValue(stage);
    setError('');
  };

  const handleSaveRename = async (e, oldStage) => {
    e.preventDefault();
    const clean = editingValue.trim();
    if (!clean) {
      setError('Informe o novo nome da etapa.');
      return;
    }
    if (clean === oldStage) {
      setEditingStage(null);
      return;
    }
    if (
      allStages.some(
        (s) => s.toLowerCase() === clean.toLowerCase() && s.toLowerCase() !== oldStage.toLowerCase()
      )
    ) {
      setError('Já existe outra etapa com esse nome.');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await renameCustomStage(group, oldStage, clean);
      setEditingStage(null);
      setEditingValue('');
    } catch (err) {
      setError(err?.message || 'Não foi possível renomear a etapa.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartDelete = (stage) => {
    setEditingStage(null);
    setDeletingStage(stage);
    const alternatives = allStages.filter((s) => s !== stage);
    setReplacementStage(alternatives[0] || defaultStagesForGroup[0] || '');
    setError('');
  };

  const handleConfirmDelete = async (stage, usageCount) => {
    setSubmitting(true);
    setError('');
    try {
      await deleteCustomStage(group, stage, usageCount > 0 ? replacementStage : '');
      setDeletingStage(null);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir a etapa.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Etapas de ${group}`}
      description="Você pode adicionar, renomear ou excluir etapas personalizadas. Ao renomear, os contatos são atualizados automaticamente."
      maxWidthClass="max-w-[500px]"
    >
      <div className="space-y-4">
        {error ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : null}

        <ul className="divide-y divide-brand-stone rounded-[6px] border border-brand-stone bg-brand-ivory/40">
          {allStages.map((stage) => {
            const isDefault = defaultSet.has(stage.toLowerCase());
            const usageCount = contacts.filter(
              (c) => c.group === group && c.stage === stage
            ).length;
            const isEditing = editingStage === stage;
            const isDeleting = deletingStage === stage;
            const alternativeStages = allStages.filter((s) => s !== stage);

            return (
              <li key={stage} className="px-3.5 py-2.5 text-[14px]">
                {isEditing ? (
                  <form
                    onSubmit={(e) => handleSaveRename(e, stage)}
                    className="flex items-center gap-2"
                  >
                    <label htmlFor="rename-stage-input" className="sr-only">
                      Novo nome da etapa {stage}
                    </label>
                    <input
                      id="rename-stage-input"
                      type="text"
                      autoFocus
                      value={editingValue}
                      onChange={(e) => {
                        setEditingValue(e.target.value);
                        if (error) setError('');
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          e.stopPropagation();
                          setEditingStage(null);
                          setError('');
                        }
                      }}
                      className="h-8 flex-1 rounded-[5px] border border-brand-black bg-brand-white px-2.5 text-[13px] text-brand-black focus:outline-none"
                    />
                    <button
                      type="submit"
                      disabled={submitting}
                      aria-label="Salvar novo nome"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] bg-brand-black text-brand-ivory hover:bg-brand-graphite cursor-pointer disabled:opacity-50"
                    >
                      <Check className="h-3.5 w-3.5" strokeWidth={2} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingStage(null);
                        setError('');
                      }}
                      disabled={submitting}
                      aria-label="Cancelar edição"
                      className="inline-flex h-8 w-8 items-center justify-center rounded-[5px] border border-brand-stone bg-brand-white text-brand-graphite hover:bg-surface-subtle cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium text-brand-black break-words min-w-0">
                      {stage}
                    </span>
                    <div className="flex items-center gap-2 shrink-0 text-[12px] text-brand-muted tabular-nums">
                      <span>
                        {usageCount} {usageCount === 1 ? 'contato' : 'contatos'}
                      </span>
                      <span className="text-brand-stone">|</span>
                      <span>{isDefault ? 'Padrão' : 'Personalizada'}</span>
                      {!isDefault ? (
                        <div className="ml-1 flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleStartEdit(stage)}
                            disabled={submitting}
                            aria-label={`Renomear etapa ${stage}`}
                            title="Renomear etapa"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-brand-graphite hover:bg-surface-subtle hover:text-brand-black cursor-pointer"
                          >
                            <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartDelete(stage)}
                            disabled={submitting}
                            aria-label={`Excluir etapa ${stage}`}
                            title="Excluir etapa"
                            className="inline-flex h-7 w-7 items-center justify-center rounded-[4px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                          </button>
                        </div>
                      ) : null}
                    </div>
                  </div>
                )}

                {isDeleting ? (
                  <div className="mt-2.5 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB]/70 p-2.5 space-y-2 text-[12px]">
                    {usageCount > 0 ? (
                      <>
                        <p className="text-brand-black">
                          Esta etapa tem{' '}
                          <strong>
                            {usageCount} {usageCount === 1 ? 'contato' : 'contatos'}
                          </strong>
                          . Escolha para qual etapa movê-los antes de excluir:
                        </p>
                        <select
                          aria-label="Etapa de destino para os contatos"
                          value={replacementStage}
                          onChange={(e) => setReplacementStage(e.target.value)}
                          className="h-8 w-full rounded-[5px] border border-brand-stone bg-brand-white px-2 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                        >
                          {alternativeStages.map((alt) => (
                            <option key={alt} value={alt}>
                              {alt}
                            </option>
                          ))}
                        </select>
                      </>
                    ) : (
                      <p className="text-brand-black">
                        Excluir a etapa personalizada <strong>{stage}</strong>?
                      </p>
                    )}
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDeletingStage(null)}
                        disabled={submitting}
                      >
                        Cancelar
                      </Button>
                      <Button
                        size="sm"
                        variant="danger"
                        onClick={() => handleConfirmDelete(stage, usageCount)}
                        disabled={submitting}
                      >
                        {usageCount > 0 ? 'Mover e excluir' : 'Confirmar exclusão'}
                      </Button>
                    </div>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>

        <form onSubmit={handleSubmit} className="space-y-2.5 border-t border-brand-stone pt-4">
          <label
            htmlFor="new-custom-stage"
            className="block text-[13px] font-medium text-brand-graphite"
          >
            Adicionar etapa personalizada
          </label>
          <div className="flex gap-2">
            <input
              id="new-custom-stage"
              type="text"
              value={newStageName}
              onChange={(e) => {
                setNewStageName(e.target.value);
                if (error) setError('');
              }}
              placeholder="Ex.: Aguardando sócio"
              className="h-10 flex-1 rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-black focus:outline-none"
            />
            <Button type="submit" variant="primary" disabled={submitting}>
              Adicionar
            </Button>
          </div>
        </form>
      </div>
    </ModalDialog>
  );
}
