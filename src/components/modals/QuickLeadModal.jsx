import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import { SUGGESTED_NICHES } from '../../domain/constants.js';
import { getLocalDateString } from '../../domain/dates.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

const INITIAL_FORM = {
  businessName: '',
  contactName: '',
  niche: '',
  instagram: '',
  whatsapp: '',
  nextAction: '',
  nextActionDue: '',
};

export function QuickLeadModal() {
  const { quickLeadOpen, setQuickLeadOpen, createLead, contacts, openContact } = useCrm();
  const [form, setForm] = useState(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState({});
  const [submitError, setSubmitError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const nameInputRef = useRef(null);

  const nicheOptions = useMemo(() => {
    const set = new Set(SUGGESTED_NICHES);
    contacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts]);

  useEffect(() => {
    if (quickLeadOpen) {
      setFieldErrors({});
      setSubmitError('');
    }
  }, [quickLeadOpen]);

  const handleOpenChange = (open) => {
    setQuickLeadOpen(open);
    if (!open) {
      setForm(INITIAL_FORM);
      setFieldErrors({});
      setSubmitError('');
    }
  };

  const handleChange = (field) => (event) => {
    const value = event.target.value;
    setForm((prev) => ({ ...prev, [field]: value }));
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }));
    }
  };

  const handleSubmit = async (event, openAfterSave = false) => {
    if (event) event.preventDefault();
    if (submitting) return;

    setFieldErrors({});
    setSubmitError('');
    setSubmitting(true);

    try {
      const created = await createLead(form);
      setForm(INITIAL_FORM);
      setQuickLeadOpen(false);
      if (openAfterSave && created?.id) {
        openContact(created.id);
      }
    } catch (err) {
      // Preserva o formulário e o texto digitado em caso de falha
      if (err?.fieldErrors) {
        setFieldErrors(err.fieldErrors);
      } else {
        setSubmitError(err?.message || 'Não foi possível salvar o lead na base local.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ModalDialog
      open={quickLeadOpen}
      onOpenChange={handleOpenChange}
      title="Novo lead"
      description="Padrão: carteira Prospecção, etapa A abordar. Apenas o nome é obrigatório."
      initialFocusRef={nameInputRef}
    >
      <form onSubmit={(e) => handleSubmit(e, false)} noValidate className="space-y-4">
        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        ) : null}

        <div>
          <label
            htmlFor="quick-business-name"
            className="block text-[13px] font-medium text-brand-black"
          >
            Nome do negócio ou da pessoa <span className="text-brand-accent">*</span>
          </label>
          <input
            ref={nameInputRef}
            id="quick-business-name"
            type="text"
            value={form.businessName}
            onChange={handleChange('businessName')}
            placeholder="Ex.: Clínica Aurora ou Dra. Camila Mendes"
            aria-invalid={Boolean(fieldErrors.businessName)}
            aria-describedby={fieldErrors.businessName ? 'quick-business-name-error' : undefined}
            className="mt-1.5 h-11 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[15px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
          />
          {fieldErrors.businessName ? (
            <p id="quick-business-name-error" className="mt-1 text-[13px] text-status-error">
              {fieldErrors.businessName}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="quick-contact-name"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Pessoa de contato (opcional)
            </label>
            <input
              id="quick-contact-name"
              type="text"
              value={form.contactName}
              onChange={handleChange('contactName')}
              placeholder="Ex.: Mariana"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="quick-niche"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Nicho
            </label>
            <input
              id="quick-niche"
              type="text"
              list="quick-niche-options"
              value={form.niche}
              onChange={handleChange('niche')}
              placeholder="Ex.: Odontologia"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
            />
            <datalist id="quick-niche-options">
              {nicheOptions.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="quick-instagram"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              Instagram
            </label>
            <input
              id="quick-instagram"
              type="text"
              value={form.instagram}
              onChange={handleChange('instagram')}
              placeholder="@perfil"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="quick-whatsapp"
              className="block text-[13px] font-medium text-brand-graphite"
            >
              WhatsApp
            </label>
            <input
              id="quick-whatsapp"
              type="tel"
              value={form.whatsapp}
              onChange={handleChange('whatsapp')}
              placeholder="(11) 99999-9999"
              className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
            />
          </div>
        </div>

        <div className="border-t border-brand-stone pt-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_156px]">
            <div>
              <label
                htmlFor="quick-next-action"
                className="block text-[13px] font-medium text-brand-graphite"
              >
                Próxima ação
              </label>
              <input
                id="quick-next-action"
                type="text"
                value={form.nextAction}
                onChange={handleChange('nextAction')}
                placeholder="Ex.: Enviar primeira mensagem no Instagram"
                className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black placeholder:text-brand-muted/70 focus:border-brand-black focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="quick-due"
                className="block text-[13px] font-medium text-brand-graphite"
              >
                Data do retorno
              </label>
              <input
                id="quick-due"
                type="date"
                value={form.nextActionDue}
                onChange={handleChange('nextActionDue')}
                aria-invalid={Boolean(fieldErrors.nextActionDue)}
                className="mt-1.5 h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[14px] tabular-nums text-brand-black focus:border-brand-black focus:outline-none"
              />
              {fieldErrors.nextActionDue ? (
                <p className="mt-1 text-[12px] text-status-error">{fieldErrors.nextActionDue}</p>
              ) : null}
            </div>
          </div>
          <div className="mt-2 flex items-center gap-2 text-[12px] text-brand-muted">
            <button
              type="button"
              onClick={() =>
                setForm((prev) => ({ ...prev, nextActionDue: getLocalDateString() }))
              }
              className="underline decoration-brand-stone underline-offset-2 hover:text-brand-black cursor-pointer"
            >
              Marcar para hoje
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-brand-stone pt-4">
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button
            variant="secondary"
            onClick={(e) => handleSubmit(e, true)}
            disabled={submitting}
          >
            Salvar e abrir ficha
          </Button>
          <Button type="submit" variant="primary" disabled={submitting}>
            {submitting ? 'Salvando...' : 'Cadastrar lead'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
