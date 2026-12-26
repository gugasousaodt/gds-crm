import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  MessageCircle,
  RotateCcw,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import { getContactDisplayName, getWhatsAppUrl } from '../../domain/formatters.js';
import {
  rankTemplatesForContact,
  renderTemplateForContact,
  TEMPLATE_CATEGORIES,
} from '../../domain/templates.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function UseTemplateModal({ open, onOpenChange, contact }) {
  const { messageTemplates, loadStarterTemplates, showToast } = useCrm();
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [draftText, setDraftText] = useState('');
  const [baseRenderedText, setBaseRenderedText] = useState('');
  const [missingVars, setMissingVars] = useState([]);
  const [copied, setCopied] = useState(false);
  const [loadingStarters, setLoadingStarters] = useState(false);

  const categoryOptions = useMemo(() => {
    const set = new Set(TEMPLATE_CATEGORIES);
    messageTemplates.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set);
  }, [messageTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return messageTemplates.filter((tpl) => {
      if (categoryFilter && tpl.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tpl.title.toLowerCase().includes(q) ||
        tpl.category.toLowerCase().includes(q) ||
        tpl.body.toLowerCase().includes(q) ||
        (tpl.niche || '').toLowerCase().includes(q)
      );
    });
  }, [messageTemplates, search, categoryFilter]);

  const ranked = useMemo(
    () => rankTemplatesForContact(filteredTemplates, contact),
    [filteredTemplates, contact]
  );

  const orderedVisible = useMemo(
    () => [...ranked.suggested, ...ranked.others],
    [ranked.suggested, ranked.others]
  );

  const selectedTemplate = useMemo(
    () => messageTemplates.find((t) => t.id === selectedId) || null,
    [messageTemplates, selectedId]
  );

  useEffect(() => {
    if (!open) return;
    setSearch('');
    setCategoryFilter('');
    setCopied(false);

    const initialRank = rankTemplatesForContact(messageTemplates, contact);
    const first = initialRank.suggested[0] || initialRank.others[0] || null;
    if (first) {
      setSelectedId(first.id);
      const rendered = renderTemplateForContact(first.body, contact);
      setBaseRenderedText(rendered.text);
      setDraftText(rendered.text);
      setMissingVars(rendered.missingVariables);
    } else {
      setSelectedId(null);
      setBaseRenderedText('');
      setDraftText('');
      setMissingVars([]);
    }
  }, [open, contact?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Se o usuário acabou de carregar os modelos prontos enquanto o modal estava aberto
  useEffect(() => {
    if (!open || selectedId || messageTemplates.length === 0) return;
    const initialRank = rankTemplatesForContact(messageTemplates, contact);
    const first = initialRank.suggested[0] || initialRank.others[0] || null;
    if (!first) return;
    setSelectedId(first.id);
    const rendered = renderTemplateForContact(first.body, contact);
    setBaseRenderedText(rendered.text);
    setDraftText(rendered.text);
    setMissingVars(rendered.missingVariables);
  }, [open, selectedId, messageTemplates, contact]);

  const handleSelectTemplate = (tpl) => {
    setSelectedId(tpl.id);
    setCopied(false);
    const rendered = renderTemplateForContact(tpl.body, contact);
    setBaseRenderedText(rendered.text);
    setDraftText(rendered.text);
    setMissingVars(rendered.missingVariables);
  };

  const handleRestoreOriginal = () => {
    setDraftText(baseRenderedText);
    setCopied(false);
  };

  const handleCopy = async () => {
    if (!draftText.trim()) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setCopied(true);
      showToast('Mensagem copiada para a área de transferência.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente. Selecione o texto e copie.', 'error');
    }
  };

  const handleLoadStarters = async () => {
    if (loadingStarters) return;
    setLoadingStarters(true);
    try {
      await loadStarterTemplates();
    } finally {
      setLoadingStarters(false);
    }
  };

  const displayName = contact ? getContactDisplayName(contact) : '';
  const whatsappUrl = contact ? getWhatsAppUrl(contact.whatsapp, draftText) : null;
  const isEdited = draftText !== baseRenderedText;

  const renderTemplateListItem = (tpl) => {
    const active = tpl.id === selectedId;
    return (
      <li key={tpl.id}>
        <button
          type="button"
          onClick={() => handleSelectTemplate(tpl)}
          className={`w-full rounded-[6px] border px-3 py-2.5 text-left transition-colors cursor-pointer ${
            active
              ? 'border-brand-accent bg-brand-ivory text-brand-black'
              : 'border-brand-stone bg-brand-white hover:bg-brand-ivory/50 text-brand-graphite'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <span className="text-[13px] font-semibold text-brand-black leading-snug break-words">
              {tpl.title}
            </span>
            {tpl.isFavorite ? (
              <Star
                className="h-3.5 w-3.5 shrink-0 text-brand-accent fill-brand-accent mt-0.5"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            ) : null}
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-brand-muted">
            <span className="rounded bg-brand-ivory border border-brand-stone/70 px-1.5 py-0.5 text-brand-graphite">
              {tpl.category}
            </span>
            {tpl.channel ? <span>{tpl.channel}</span> : null}
            {tpl.niche ? <span>· {tpl.niche}</span> : null}
          </div>
        </button>
      </li>
    );
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={displayName ? `Mensagens para ${displayName}` : 'Usar template de mensagem'}
      description={
        contact
          ? `${contact.stage || ''}${contact.nextAction ? ` · Próxima ação: ${contact.nextAction}` : ''}`
          : 'Escolha um modelo e adapte antes de copiar.'
      }
      maxWidthClass="max-w-[880px]"
    >
      {messageTemplates.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-brand-stone bg-brand-ivory/60 px-6 py-10 text-center space-y-3">
          <Sparkles className="mx-auto h-8 w-8 text-brand-muted" strokeWidth={1.5} />
          <div className="space-y-1">
            <p className="text-[14px] font-semibold text-brand-black">
              Nenhum template cadastrado ainda
            </p>
            <p className="mx-auto max-w-[46ch] text-[13px] text-brand-muted text-pretty">
              Carregue os 12 modelos prontos do funil ou cadastre suas próprias mensagens na tela
              Mensagens.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={handleLoadStarters}
            disabled={loadingStarters}
          >
            {loadingStarters ? 'Carregando...' : 'Carregar 12 modelos prontos'}
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-[310px_1fr] gap-4">
          {/* Coluna esquerda: lista */}
          <div className="space-y-2.5">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
                strokeWidth={1.75}
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar template..."
                aria-label="Buscar template"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white pl-8 pr-3 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filtrar por etapa"
              className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
            >
              <option value="">Todas as etapas</option>
              {categoryOptions.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="max-h-[360px] overflow-y-auto pr-1 space-y-3">
              {orderedVisible.length === 0 ? (
                <p className="py-6 text-center text-[12px] text-brand-muted">
                  Nenhum template encontrado para este filtro.
                </p>
              ) : null}

              {ranked.suggested.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-accent">
                    <Sparkles className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>Recomendados para este lead</span>
                  </div>
                  <ul className="space-y-1.5" role="list">
                    {ranked.suggested.map(renderTemplateListItem)}
                  </ul>
                </div>
              ) : null}

              {ranked.others.length > 0 ? (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-muted">
                    {ranked.suggested.length > 0 ? 'Outros templates' : 'Templates disponíveis'}
                  </div>
                  <ul className="space-y-1.5" role="list">
                    {ranked.others.map(renderTemplateListItem)}
                  </ul>
                </div>
              ) : null}
            </div>
          </div>

          {/* Coluna direita: adaptação e ações */}
          <div className="flex flex-col gap-3 rounded-[8px] border border-brand-stone bg-brand-ivory/40 p-4">
            {selectedTemplate ? (
              <>
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-heading text-[15px] font-bold text-brand-black text-balance">
                      {selectedTemplate.title}
                    </h3>
                    <span className="rounded-[4px] border border-brand-stone bg-brand-white px-2 py-0.5 text-[11px] font-medium text-brand-graphite">
                      {selectedTemplate.category}
                    </span>
                  </div>
                  {selectedTemplate.notes ? (
                    <p className="text-[12px] text-brand-muted text-pretty">
                      {selectedTemplate.notes}
                    </p>
                  ) : null}
                </div>

                {missingVars.length > 0 ? (
                  <div className="flex items-start gap-2 rounded-[6px] border border-[#E5C992] bg-[#FDF6E7] px-3 py-2 text-[12px] text-[#7A5412]">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                    <span className="text-pretty">
                      Dados ausentes neste lead:{' '}
                      <strong className="font-semibold">{missingVars.join(', ')}</strong>. Ajuste os
                      trechos entre colchetes antes de enviar.
                    </span>
                  </div>
                ) : null}

                <div className="space-y-1.5 flex-1 flex flex-col">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="use-tpl-editor"
                      className="text-[12px] font-medium text-brand-graphite"
                    >
                      Mensagem adaptada para este lead
                    </label>
                    {isEdited ? (
                      <button
                        type="button"
                        onClick={handleRestoreOriginal}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-muted hover:text-brand-black cursor-pointer"
                      >
                        <RotateCcw className="h-3 w-3" strokeWidth={1.75} />
                        <span>Restaurar original</span>
                      </button>
                    ) : null}
                  </div>
                  <textarea
                    id="use-tpl-editor"
                    rows={10}
                    value={draftText}
                    onChange={(e) => {
                      setDraftText(e.target.value);
                      setCopied(false);
                    }}
                    className="w-full flex-1 min-h-[210px] rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2.5 text-[14px] leading-relaxed text-brand-black focus:border-brand-accent focus:outline-none"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-stone pt-3">
                  <div className="text-[11px] text-brand-muted">
                    {whatsappUrl
                      ? 'Abrir no WhatsApp leva o texto já preenchido.'
                      : 'Lead sem WhatsApp válido cadastrado.'}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="primary"
                      onClick={handleCopy}
                      disabled={!draftText.trim()}
                    >
                      {copied ? (
                        <>
                          <Check className="h-4 w-4" strokeWidth={2} />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" strokeWidth={1.75} />
                          <span>Copiar mensagem</span>
                        </>
                      )}
                    </Button>
                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center justify-center gap-1.5 rounded-[6px] border border-[#237A4B] bg-[#237A4B] px-3.5 text-[13px] font-semibold text-white hover:bg-[#1D6A40] transition-colors"
                      >
                        <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                        <span>Abrir no WhatsApp</span>
                      </a>
                    ) : null}
                  </div>
                </div>
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center py-12 text-[13px] text-brand-muted">
                Selecione um template na lista ao lado para visualizar e adaptar.
              </div>
            )}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
