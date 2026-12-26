import { useEffect, useRef, useState } from 'react';
import { SUGGESTED_CHANNELS, SUGGESTED_NICHES } from '../../domain/constants.js';
import {
  TEMPLATE_CATEGORIES,
  TEMPLATE_VARIABLES,
  validateTemplateInput,
} from '../../domain/templates.js';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function TemplateFormModal({
  open,
  onOpenChange,
  initialTemplate = null,
  onSave,
}) {
  const isEditing = Boolean(initialTemplate?.id);
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Follow-up 1');
  const [channel, setChannel] = useState('');
  const [niche, setNiche] = useState('');
  const [body, setBody] = useState('');
  const [notes, setNotes] = useState('');
  const [isFavorite, setIsFavorite] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const bodyRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    setTitle(initialTemplate?.title || '');
    setCategory(initialTemplate?.category || 'Follow-up 1');
    setChannel(initialTemplate?.channel || '');
    setNiche(initialTemplate?.niche || '');
    setBody(initialTemplate?.body || '');
    setNotes(initialTemplate?.notes || '');
    setIsFavorite(Boolean(initialTemplate?.isFavorite));
    setErrors({});
  }, [open, initialTemplate]);

  const handleInsertVariable = (token) => {
    const textarea = bodyRef.current;
    if (!textarea) {
      setBody((prev) => `${prev}${prev ? ' ' : ''}${token}`);
      return;
    }
    const start = textarea.selectionStart ?? body.length;
    const end = textarea.selectionEnd ?? body.length;
    const next = `${body.slice(0, start)}${token}${body.slice(end)}`;
    setBody(next);
    if (errors.body) {
      setErrors((prev) => ({ ...prev, body: undefined }));
    }
    requestAnimationFrame(() => {
      textarea.focus();
      const cursorPos = start + token.length;
      textarea.setSelectionRange(cursorPos, cursorPos);
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validateTemplateInput({ title, body });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      await onSave({
        ...(isEditing ? { id: initialTemplate.id } : {}),
        title: title.trim(),
        category: category.trim() || 'Geral',
        channel: channel.trim(),
        niche: niche.trim(),
        body,
        notes: notes.trim(),
        isFavorite,
      });
      onOpenChange(false);
    } catch (err) {
      setErrors({ submit: err?.message || 'Não foi possível salvar o template.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar template de mensagem' : 'Novo template de mensagem'}
      description="Use variáveis como {{nome}} e {{negocio}} para preencher os dados do lead automaticamente antes de copiar."
      maxWidthClass="max-w-[620px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="tpl-title"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Título <span className="text-status-error">*</span>
            </label>
            <input
              id="tpl-title"
              type="text"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                if (errors.title) setErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="Ex.: Follow-up 1 curto e consultivo"
              className={`h-10 w-full rounded-[6px] border bg-brand-white px-3 text-[14px] text-brand-black focus:outline-none ${
                errors.title
                  ? 'border-status-error focus:border-status-error'
                  : 'border-brand-stone focus:border-brand-accent'
              }`}
            />
            {errors.title ? (
              <p className="mt-1 text-[12px] text-status-error">{errors.title}</p>
            ) : null}
          </div>

          <div>
            <label
              htmlFor="tpl-category"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Etapa / Momento
            </label>
            <ComboInput
              id="tpl-category"
              value={category}
              onChange={setCategory}
              options={TEMPLATE_CATEGORIES}
              placeholder="Ex.: Follow-up 1"
            />
          </div>

          <div>
            <label
              htmlFor="tpl-channel"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Canal (opcional)
            </label>
            <ComboInput
              id="tpl-channel"
              value={channel}
              onChange={setChannel}
              options={SUGGESTED_CHANNELS}
              placeholder="Qualquer canal"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="tpl-niche"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Nicho (opcional)
            </label>
            <ComboInput
              id="tpl-niche"
              value={niche}
              onChange={setNiche}
              options={SUGGESTED_NICHES}
              placeholder="Geral (todos os nichos)"
            />
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label
              htmlFor="tpl-body"
              className="block text-[12px] font-medium text-brand-graphite"
            >
              Mensagem <span className="text-status-error">*</span>
            </label>
            <span className="text-[11px] text-brand-muted">
              Clique em uma variável para inserir
            </span>
          </div>

          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Variáveis disponíveis">
            {TEMPLATE_VARIABLES.map((v) => (
              <button
                key={v.key}
                type="button"
                onClick={() => handleInsertVariable(v.token)}
                title={v.description}
                className="rounded-[5px] border border-brand-stone bg-brand-ivory/80 px-2 py-1 text-[11px] font-medium text-brand-graphite hover:border-brand-accent hover:text-brand-black transition-colors cursor-pointer"
              >
                {v.token}
              </button>
            ))}
          </div>

          <textarea
            ref={bodyRef}
            id="tpl-body"
            rows={7}
            value={body}
            onChange={(e) => {
              setBody(e.target.value);
              if (errors.body) setErrors((prev) => ({ ...prev, body: undefined }));
            }}
            placeholder="{{saudacao}}, {{nome}}! Tudo bem?"
            className={`w-full rounded-[6px] border bg-brand-white px-3 py-2.5 text-[14px] leading-relaxed text-brand-black focus:outline-none ${
              errors.body
                ? 'border-status-error focus:border-status-error'
                : 'border-brand-stone focus:border-brand-accent'
            }`}
          />
          {errors.body ? (
            <p className="text-[12px] text-status-error">{errors.body}</p>
          ) : null}
        </div>

        <div>
          <label
            htmlFor="tpl-notes"
            className="block text-[12px] font-medium text-brand-graphite mb-1"
          >
            Observação / Quando usar (opcional)
          </label>
          <input
            id="tpl-notes"
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Enviar de 2 a 4 dias após a primeira abordagem."
            className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none"
          />
        </div>

        <label className="inline-flex items-center gap-2 text-[13px] text-brand-graphite cursor-pointer select-none">
          <input
            type="checkbox"
            checked={isFavorite}
            onChange={(e) => setIsFavorite(e.target.checked)}
            className="h-4 w-4 rounded border-brand-stone text-brand-accent focus:ring-brand-accent"
          />
          <span>Marcar como favorito</span>
        </label>

        {errors.submit ? (
          <p className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[12px] text-status-error">
            {errors.submit}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={saving}>
            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Criar template'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
