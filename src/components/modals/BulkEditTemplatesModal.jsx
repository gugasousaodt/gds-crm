import { useEffect, useMemo, useState } from 'react';
import { SUGGESTED_CHANNELS, SUGGESTED_NICHES } from '../../domain/constants.js';
import { TEMPLATE_CATEGORIES } from '../../domain/templates.js';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function BulkEditTemplatesModal({
  open,
  onOpenChange,
  selectedCount = 0,
  onApply,
}) {
  const [changeCategory, setChangeCategory] = useState(false);
  const [category, setCategory] = useState('Follow-up 1');
  const [channelMode, setChannelMode] = useState('keep'); // keep | set | clear
  const [channel, setChannel] = useState('WhatsApp');
  const [nicheMode, setNicheMode] = useState('keep'); // keep | set | clear
  const [niche, setNiche] = useState('');
  const [favoriteMode, setFavoriteMode] = useState('keep'); // keep | favorite | unfavorite
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setChangeCategory(false);
    setCategory('Follow-up 1');
    setChannelMode('keep');
    setChannel('WhatsApp');
    setNicheMode('keep');
    setNiche('');
    setFavoriteMode('keep');
    setError('');
  }, [open]);

  const patch = useMemo(() => {
    const next = {};
    if (changeCategory && category.trim()) {
      next.category = category.trim();
    }
    if (channelMode === 'set' && channel.trim()) {
      next.channel = channel.trim();
    } else if (channelMode === 'clear') {
      next.channel = '';
    }
    if (nicheMode === 'set' && niche.trim()) {
      next.niche = niche.trim();
    } else if (nicheMode === 'clear') {
      next.niche = '';
    }
    if (favoriteMode === 'favorite') {
      next.isFavorite = true;
    } else if (favoriteMode === 'unfavorite') {
      next.isFavorite = false;
    }
    return next;
  }, [changeCategory, category, channelMode, channel, nicheMode, niche, favoriteMode]);

  const hasChanges = Object.keys(patch).length > 0;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!hasChanges || saving) return;
    setSaving(true);
    setError('');
    try {
      await onApply(patch);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível atualizar os templates selecionados.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={`Editar ${selectedCount} ${selectedCount === 1 ? 'template selecionado' : 'templates selecionados'}`}
      description="Escolha apenas os campos que deseja alterar. O restante será preservado em cada template."
      maxWidthClass="max-w-[520px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {/* Etapa / Momento */}
        <div className="space-y-2 rounded-[6px] border border-brand-stone bg-brand-ivory/40 p-3">
          <label className="inline-flex items-center gap-2 text-[13px] font-medium text-brand-black cursor-pointer select-none">
            <input
              type="checkbox"
              checked={changeCategory}
              onChange={(e) => setChangeCategory(e.target.checked)}
              className="h-4 w-4 accent-brand-black"
            />
            <span>Alterar Etapa / Momento</span>
          </label>
          {changeCategory ? (
            <ComboInput
              id="bulk-tpl-category"
              value={category}
              onChange={setCategory}
              options={TEMPLATE_CATEGORIES}
              placeholder="Ex.: Follow-up 1"
            />
          ) : null}
        </div>

        {/* Canal */}
        <div className="space-y-2 rounded-[6px] border border-brand-stone bg-brand-ivory/40 p-3">
          <label
            htmlFor="bulk-tpl-channel-mode"
            className="block text-[13px] font-medium text-brand-black"
          >
            Canal
          </label>
          <select
            id="bulk-tpl-channel-mode"
            value={channelMode}
            onChange={(e) => setChannelMode(e.target.value)}
            className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
          >
            <option value="keep">Manter atual</option>
            <option value="set">Definir canal</option>
            <option value="clear">Limpar canal (qualquer canal)</option>
          </select>
          {channelMode === 'set' ? (
            <ComboInput
              id="bulk-tpl-channel"
              value={channel}
              onChange={setChannel}
              options={SUGGESTED_CHANNELS}
              placeholder="Ex.: WhatsApp"
            />
          ) : null}
        </div>

        {/* Nicho */}
        <div className="space-y-2 rounded-[6px] border border-brand-stone bg-brand-ivory/40 p-3">
          <label
            htmlFor="bulk-tpl-niche-mode"
            className="block text-[13px] font-medium text-brand-black"
          >
            Nicho
          </label>
          <select
            id="bulk-tpl-niche-mode"
            value={nicheMode}
            onChange={(e) => setNicheMode(e.target.value)}
            className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
          >
            <option value="keep">Manter atual</option>
            <option value="set">Definir nicho</option>
            <option value="clear">Limpar nicho (geral)</option>
          </select>
          {nicheMode === 'set' ? (
            <ComboInput
              id="bulk-tpl-niche"
              value={niche}
              onChange={setNiche}
              options={SUGGESTED_NICHES}
              placeholder="Ex.: Odontologia"
            />
          ) : null}
        </div>

        {/* Favorito */}
        <div className="space-y-2 rounded-[6px] border border-brand-stone bg-brand-ivory/40 p-3">
          <label
            htmlFor="bulk-tpl-fav-mode"
            className="block text-[13px] font-medium text-brand-black"
          >
            Favorito
          </label>
          <select
            id="bulk-tpl-fav-mode"
            value={favoriteMode}
            onChange={(e) => setFavoriteMode(e.target.value)}
            className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
          >
            <option value="keep">Manter atual</option>
            <option value="favorite">Marcar como favorito</option>
            <option value="unfavorite">Remover dos favoritos</option>
          </select>
        </div>

        {error ? (
          <p className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[12px] text-status-error">
            {error}
          </p>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-3">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button type="submit" variant="primary" disabled={!hasChanges || saving}>
            {saving
              ? 'Aplicando...'
              : `Aplicar em ${selectedCount} ${selectedCount === 1 ? 'template' : 'templates'}`}
          </Button>
        </div>
      </form>
    </ModalDialog>
  );
}
