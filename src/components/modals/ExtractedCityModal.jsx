import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle } from 'lucide-react';
import { SUGGESTED_ORIGINS } from '../../domain/constants.js';
import { getLocalDateString } from '../../domain/dates.js';
import {
  BRAZILIAN_STATES,
  EXTRACTED_CITY_STATUS,
  EXTRACTED_CITY_STATUS_LABELS,
  findMatchingExtractedCity,
  validateExtractedCityInput,
} from '../../domain/extractedCities.js';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function ExtractedCityModal({
  open,
  onOpenChange,
  initialCity = null,
  nicheOptions = [],
  existingCities = [],
  onSave,
}) {
  const isEditing = Boolean(initialCity?.id);
  const [niche, setNiche] = useState('');
  const [city, setCity] = useState('');
  const [state, setState] = useState('');
  const [status, setStatus] = useState(EXTRACTED_CITY_STATUS.EXTRACTED);
  const [extractedAt, setExtractedAt] = useState('');
  const [leadsCount, setLeadsCount] = useState('');
  const [source, setSource] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setNiche(initialCity?.niche || '');
    setCity(initialCity?.city || '');
    setState(initialCity?.state || '');
    const initialStatus = initialCity?.status || EXTRACTED_CITY_STATUS.EXTRACTED;
    setStatus(initialStatus);
    setExtractedAt(
      initialCity?.extractedAt ||
        (initialStatus === EXTRACTED_CITY_STATUS.EXTRACTED ? getLocalDateString() : '')
    );
    setLeadsCount(
      initialCity?.leadsCount !== undefined && initialCity?.leadsCount > 0
        ? String(initialCity.leadsCount)
        : ''
    );
    setSource(initialCity?.source || '');
    setNotes(initialCity?.notes || '');
    setErrors({});
  }, [open, initialCity]);

  const duplicateMatch = useMemo(() => {
    if (isEditing) return null;
    if (!niche.trim() || !city.trim()) return null;
    return findMatchingExtractedCity(existingCities, { niche, city, state });
  }, [isEditing, existingCities, niche, city, state]);

  const handleStatusChange = (nextStatus) => {
    setStatus(nextStatus);
    if (nextStatus === EXTRACTED_CITY_STATUS.EXTRACTED && !extractedAt) {
      setExtractedAt(getLocalDateString());
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const validation = validateExtractedCityInput({ niche, city, state });
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setErrors({});
    try {
      await onSave({
        ...(isEditing ? { id: initialCity.id } : {}),
        niche: niche.trim(),
        city: city.trim(),
        state,
        status,
        extractedAt:
          status === EXTRACTED_CITY_STATUS.EXTRACTED
            ? extractedAt || getLocalDateString()
            : extractedAt,
        leadsCount: Math.max(0, Math.round(Number(leadsCount) || 0)),
        source: source.trim(),
        notes: notes.trim(),
      });
      onOpenChange(false);
    } catch (err) {
      setErrors({ submit: err?.message || 'Não foi possível salvar a cidade.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar cidade' : 'Registrar cidade'}
      description="Controle por combinação de nicho e cidade. Uma cidade extraída em um nicho continua livre para os demais."
      maxWidthClass="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label
              htmlFor="ec-niche"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Nicho <span className="text-status-error">*</span>
            </label>
            <ComboInput
              id="ec-niche"
              value={niche}
              onChange={(val) => {
                setNiche(val);
                if (errors.niche) setErrors((prev) => ({ ...prev, niche: undefined }));
              }}
              options={nicheOptions}
              placeholder="Ex.: Psicologia, Odontologia"
            />
            {errors.niche ? (
              <p className="mt-1 text-[12px] text-status-error">{errors.niche}</p>
            ) : null}
          </div>

          <div className="sm:col-span-2 grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-3">
            <div>
              <label
                htmlFor="ec-city"
                className="block text-[12px] font-medium text-brand-graphite mb-1"
              >
                Cidade <span className="text-status-error">*</span>
              </label>
              <input
                id="ec-city"
                type="text"
                value={city}
                onChange={(e) => {
                  setCity(e.target.value);
                  if (errors.city) setErrors((prev) => ({ ...prev, city: undefined }));
                }}
                placeholder="Ex.: Bauru"
                className={`h-10 w-full rounded-[6px] border bg-brand-white px-3 text-[14px] text-brand-black focus:outline-none ${
                  errors.city
                    ? 'border-status-error focus:border-status-error'
                    : 'border-brand-stone focus:border-brand-accent'
                }`}
              />
              {errors.city ? (
                <p className="mt-1 text-[12px] text-status-error">{errors.city}</p>
              ) : null}
            </div>

            <div>
              <label
                htmlFor="ec-state"
                className="block text-[12px] font-medium text-brand-graphite mb-1"
              >
                UF
              </label>
              <select
                id="ec-state"
                value={state}
                onChange={(e) => setState(e.target.value)}
                className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Sem UF</option>
                {BRAZILIAN_STATES.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {duplicateMatch ? (
            <div className="sm:col-span-2 flex items-start gap-2 rounded-[6px] border border-[#E5C992] bg-[#FDF6E7] px-3 py-2 text-[12px] text-[#7A5412]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
              <span className="text-pretty">
                Esta combinação de nicho e cidade já existe (
                <strong>{EXTRACTED_CITY_STATUS_LABELS[duplicateMatch.status]}</strong>). Ao salvar,
                o registro existente será atualizado.
              </span>
            </div>
          ) : null}

          <div>
            <label
              htmlFor="ec-status"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Status
            </label>
            <select
              id="ec-status"
              value={status}
              onChange={(e) => handleStatusChange(e.target.value)}
              className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none"
            >
              <option value={EXTRACTED_CITY_STATUS.PLANNED}>Planejada (na fila)</option>
              <option value={EXTRACTED_CITY_STATUS.IN_PROGRESS}>Em andamento</option>
              <option value={EXTRACTED_CITY_STATUS.EXTRACTED}>Extraída</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="ec-leads"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Quantidade de leads
            </label>
            <input
              id="ec-leads"
              type="number"
              min="0"
              step="1"
              value={leadsCount}
              onChange={(e) => setLeadsCount(e.target.value)}
              placeholder="Ex.: 45"
              className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
            />
          </div>

          {status === EXTRACTED_CITY_STATUS.EXTRACTED || extractedAt ? (
            <div>
              <label
                htmlFor="ec-date"
                className="block text-[12px] font-medium text-brand-graphite mb-1"
              >
                Data da extração
              </label>
              <input
                id="ec-date"
                type="date"
                value={extractedAt}
                onChange={(e) => setExtractedAt(e.target.value)}
                className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] tabular-nums text-brand-black focus:border-brand-accent focus:outline-none"
              />
            </div>
          ) : null}

          <div
            className={
              status === EXTRACTED_CITY_STATUS.EXTRACTED || extractedAt ? '' : 'sm:col-span-2'
            }
          >
            <label
              htmlFor="ec-source"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Origem (opcional)
            </label>
            <ComboInput
              id="ec-source"
              value={source}
              onChange={setSource}
              options={SUGGESTED_ORIGINS}
              placeholder="Ex.: Google Maps"
            />
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="ec-notes"
              className="block text-[12px] font-medium text-brand-graphite mb-1"
            >
              Observação (opcional)
            </label>
            <input
              id="ec-notes"
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ex.: Extraí apenas clínicas com WhatsApp verificado"
              className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none"
            />
          </div>
        </div>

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
            {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Salvar cidade'}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
