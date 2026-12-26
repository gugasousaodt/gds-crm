import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  buildStarterTemplateCsv,
  buildTemplatesCsv,
  downloadCsvFile,
  TEMPLATE_CATEGORIES,
  TEMPLATE_VARIABLES,
} from '../domain/templates.js';
import { useCrm } from '../context/CrmContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ModalDialog } from '../components/ui/Dialog.jsx';
import { ImportTemplatesModal } from '../components/modals/ImportTemplatesModal.jsx';
import { BulkEditTemplatesModal } from '../components/modals/BulkEditTemplatesModal.jsx';
import { TemplateFormModal } from '../components/modals/TemplateFormModal.jsx';

export function MessagesView() {
  const {
    messageTemplates,
    templatesSchemaMissing,
    saveMessageTemplate,
    deleteMessageTemplate,
    bulkDeleteMessageTemplates,
    bulkUpdateMessageTemplates,
    toggleTemplateFavorite,
    loadStarterTemplates,
    showToast,
  } = useCrm();

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [nicheFilter, setNicheFilter] = useState('');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [formOpen, setFormOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState(null);
  const [importOpen, setImportOpen] = useState(false);
  const [deletingTemplate, setDeletingTemplate] = useState(null);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [copiedId, setCopiedId] = useState(null);
  const [loadingStarters, setLoadingStarters] = useState(false);
  const [showVariablesHelp, setShowVariablesHelp] = useState(false);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [bulkEditOpen, setBulkEditOpen] = useState(false);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);

  const availableCategories = useMemo(() => {
    const set = new Set(TEMPLATE_CATEGORIES);
    messageTemplates.forEach((t) => {
      if (t.category) set.add(t.category);
    });
    return Array.from(set);
  }, [messageTemplates]);

  const availableChannels = useMemo(() => {
    const set = new Set();
    messageTemplates.forEach((t) => {
      if (t.channel) set.add(t.channel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [messageTemplates]);

  const availableNiches = useMemo(() => {
    const set = new Set();
    messageTemplates.forEach((t) => {
      if (t.niche) set.add(t.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [messageTemplates]);

  const filteredTemplates = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...messageTemplates]
      .filter((tpl) => {
        if (favoritesOnly && !tpl.isFavorite) return false;
        if (categoryFilter && tpl.category !== categoryFilter) return false;
        if (channelFilter && tpl.channel !== channelFilter) return false;
        if (nicheFilter && tpl.niche !== nicheFilter) return false;
        if (!q) return true;
        return (
          tpl.title.toLowerCase().includes(q) ||
          tpl.category.toLowerCase().includes(q) ||
          tpl.body.toLowerCase().includes(q) ||
          (tpl.notes || '').toLowerCase().includes(q) ||
          (tpl.niche || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (Boolean(a.isFavorite) !== Boolean(b.isFavorite)) return a.isFavorite ? -1 : 1;
        if ((a.sortOrder || 0) !== (b.sortOrder || 0)) return (a.sortOrder || 0) - (b.sortOrder || 0);
        return String(a.title || '').localeCompare(String(b.title || ''), 'pt-BR');
      });
  }, [messageTemplates, search, categoryFilter, channelFilter, nicheFilter, favoritesOnly]);

  const handleOpenCreate = () => {
    setEditingTemplate(null);
    setFormOpen(true);
  };

  const handleOpenEdit = (tpl) => {
    setEditingTemplate(tpl);
    setFormOpen(true);
  };

  const handleDuplicate = (tpl) => {
    setEditingTemplate({
      title: `${tpl.title} (cópia)`,
      category: tpl.category,
      channel: tpl.channel,
      niche: tpl.niche,
      body: tpl.body,
      notes: tpl.notes,
      isFavorite: false,
    });
    setFormOpen(true);
  };

  const handleCopyBody = async (tpl) => {
    try {
      await navigator.clipboard.writeText(tpl.body);
      setCopiedId(tpl.id);
      showToast('Texto do template copiado.', 'success');
      setTimeout(() => setCopiedId((prev) => (prev === tpl.id ? null : prev)), 2000);
    } catch {
      showToast('Não foi possível copiar automaticamente.', 'error');
    }
  };

  const handleToggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleDownloadModel = () => {
    downloadCsvFile('modelo-templates-gds-crm.csv', buildStarterTemplateCsv());
    showToast('Planilha modelo baixada.', 'success');
  };

  const handleExportCsv = () => {
    downloadCsvFile('templates-gds-crm.csv', buildTemplatesCsv(messageTemplates));
    showToast('Templates exportados em CSV.', 'success');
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

  const visibleSelectedTemplates = useMemo(
    () => filteredTemplates.filter((tpl) => selectedIds.has(tpl.id)),
    [filteredTemplates, selectedIds]
  );

  const visibleSelectedIds = useMemo(
    () => visibleSelectedTemplates.map((tpl) => tpl.id),
    [visibleSelectedTemplates]
  );

  const allVisibleSelected =
    filteredTemplates.length > 0 && visibleSelectedIds.length === filteredTemplates.length;

  const toggleSelect = (id) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allVisibleSelected) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(filteredTemplates.map((tpl) => tpl.id)));
    }
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  const handleConfirmDelete = async () => {
    if (!deletingTemplate) return;
    const deletedId = deletingTemplate.id;
    await deleteMessageTemplate(deletedId);
    setSelectedIds((prev) => {
      if (!prev.has(deletedId)) return prev;
      const next = new Set(prev);
      next.delete(deletedId);
      return next;
    });
    setDeletingTemplate(null);
  };

  const handleExportSelected = () => {
    if (visibleSelectedTemplates.length === 0) return;
    downloadCsvFile(
      'templates-selecionados-gds-crm.csv',
      buildTemplatesCsv(visibleSelectedTemplates)
    );
    showToast(
      `${visibleSelectedTemplates.length} ${
        visibleSelectedTemplates.length === 1 ? 'template exportado' : 'templates exportados'
      } em CSV.`,
      'success'
    );
  };

  const handleConfirmBulkDelete = async () => {
    if (visibleSelectedIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      await bulkDeleteMessageTemplates(visibleSelectedIds);
      setSelectedIds(new Set());
      setBulkDeleteOpen(false);
    } catch (err) {
      showToast(err?.message || 'Não foi possível excluir os templates selecionados.', 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleApplyBulkEdit = async (patch) => {
    if (visibleSelectedIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      await bulkUpdateMessageTemplates(visibleSelectedIds, patch);
      setSelectedIds(new Set());
    } finally {
      setBatchBusy(false);
    }
  };

  const hasActiveFilters = Boolean(
    search.trim() || categoryFilter || channelFilter || nicheFilter || favoritesOnly
  );

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-heading text-[24px] font-extrabold tracking-[-0.03em] text-brand-black text-balance">
            Templates de mensagens
          </h1>
          <p className="max-w-[68ch] text-[14px] text-brand-muted text-pretty">
            Organize mensagens padrão por etapa do funil, importe via planilha (.xlsx ou .csv) e
            adapte rápido para cada lead antes de copiar.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button type="button" variant="primary" size="sm" onClick={handleOpenCreate}>
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Novo template</span>
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={() => setImportOpen(true)}>
            <Upload className="h-4 w-4" strokeWidth={1.75} />
            <span>Importar planilha</span>
          </Button>
          <Button type="button" variant="secondary" size="sm" onClick={handleDownloadModel}>
            <Download className="h-4 w-4" strokeWidth={1.75} />
            <span>Baixar modelo (.csv)</span>
          </Button>
          {messageTemplates.length > 0 ? (
            <Button type="button" variant="ghost" size="sm" onClick={handleExportCsv}>
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>Exportar (.csv)</span>
            </Button>
          ) : null}
        </div>
      </div>

      {/* Aviso de schema pendente no Supabase */}
      {templatesSchemaMissing ? (
        <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5C992] bg-[#FDF6E7] px-4 py-3 text-[13px] text-[#7A5412]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="space-y-0.5">
            <p className="font-semibold">Tabela de templates ainda não criada no Supabase</p>
            <p className="text-[12px] text-pretty">
              Execute a migration{' '}
              <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">
                supabase/migrations/20261226_message_templates.sql
              </code>{' '}
              no seu projeto Supabase para habilitar o salvamento na nuvem.
            </p>
          </div>
        </div>
      ) : null}

      {/* Estado vazio */}
      {messageTemplates.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-brand-stone bg-brand-white px-6 py-12 text-center space-y-4">
          <Sparkles
            className="mx-auto h-9 w-9 text-brand-muted"
            strokeWidth={1.5}
            aria-hidden="true"
          />
          <div className="space-y-1">
            <h2 className="font-heading text-[18px] font-bold text-brand-black text-balance">
              Sua biblioteca de mensagens está vazia
            </h2>
            <p className="mx-auto max-w-[54ch] text-[13px] text-brand-muted text-pretty">
              Comece carregando os 12 modelos prontos do funil da GDS Digital, importe sua própria
              planilha ou crie o primeiro template manualmente.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <Button
              type="button"
              variant="primary"
              onClick={handleLoadStarters}
              disabled={loadingStarters || templatesSchemaMissing}
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.75} />
              <span>{loadingStarters ? 'Carregando...' : 'Carregar 12 modelos prontos'}</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={() => setImportOpen(true)}
              disabled={templatesSchemaMissing}
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              <span>Importar planilha</span>
            </Button>
            <Button
              type="button"
              variant="secondary"
              onClick={handleOpenCreate}
              disabled={templatesSchemaMissing}
            >
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>Criar manualmente</span>
            </Button>
          </div>
        </div>
      ) : (
        <>
          {/* Barra de filtros */}
          <div className="rounded-[8px] border border-brand-stone bg-brand-white p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_200px_160px_160px_auto] gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por título, etapa ou texto..."
                  aria-label="Buscar templates"
                  className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white pl-9 pr-3 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
                />
              </div>

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filtrar por etapa"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todas as etapas</option>
                {availableCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>

              <select
                value={channelFilter}
                onChange={(e) => setChannelFilter(e.target.value)}
                aria-label="Filtrar por canal"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todos os canais</option>
                {availableChannels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>

              <select
                value={nicheFilter}
                onChange={(e) => setNicheFilter(e.target.value)}
                aria-label="Filtrar por nicho"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todos os nichos</option>
                {availableNiches.map((niche) => (
                  <option key={niche} value={niche}>
                    {niche}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() => setFavoritesOnly((prev) => !prev)}
                aria-pressed={favoritesOnly}
                className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-[6px] border px-3 text-[13px] font-medium transition-colors cursor-pointer ${
                  favoritesOnly
                    ? 'border-brand-accent bg-brand-ivory text-brand-black'
                    : 'border-brand-stone bg-brand-white text-brand-graphite hover:bg-brand-ivory/60'
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    favoritesOnly ? 'text-brand-accent fill-brand-accent' : 'text-brand-muted'
                  }`}
                  strokeWidth={1.75}
                />
                <span>Favoritos</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-brand-muted">
              <div className="flex flex-wrap items-center gap-3">
                {filteredTemplates.length > 0 ? (
                  <label className="inline-flex items-center gap-2 font-medium text-brand-black cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label={
                        allVisibleSelected
                          ? 'Desmarcar todos os templates visíveis'
                          : 'Selecionar todos os templates visíveis'
                      }
                      className="h-4 w-4 accent-brand-black cursor-pointer"
                    />
                    <span>{allVisibleSelected ? 'Desmarcar todos' : 'Selecionar todos'}</span>
                  </label>
                ) : null}
                <span className="tabular-nums">
                  Exibindo {filteredTemplates.length} de {messageTemplates.length}{' '}
                  {messageTemplates.length === 1 ? 'template' : 'templates'}
                </span>
              </div>
              <div className="flex items-center gap-3">
                {hasActiveFilters ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setCategoryFilter('');
                      setChannelFilter('');
                      setNicheFilter('');
                      setFavoritesOnly(false);
                    }}
                    className="font-medium text-brand-accent hover:underline cursor-pointer"
                  >
                    Limpar filtros
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setShowVariablesHelp((prev) => !prev)}
                  className="font-medium text-brand-graphite hover:text-brand-black hover:underline cursor-pointer"
                >
                  {showVariablesHelp ? 'Ocultar variáveis' : 'Ver variáveis automáticas'}
                </button>
              </div>
            </div>

            {showVariablesHelp ? (
              <div className="rounded-[6px] border border-brand-stone/80 bg-brand-ivory/50 px-3 py-2.5 flex flex-wrap gap-x-4 gap-y-1.5 text-[12px]">
                {TEMPLATE_VARIABLES.map((v) => (
                  <span key={v.key} className="inline-flex items-baseline gap-1.5">
                    <code className="rounded bg-brand-white border border-brand-stone px-1.5 py-0.5 font-mono text-[11px] text-brand-black">
                      {v.token}
                    </code>
                    <span className="text-brand-muted">{v.description}</span>
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          {/* Barra de ações em lote */}
          {visibleSelectedIds.length > 0 ? (
            <div
              role="region"
              aria-label="Ações para templates selecionados"
              className="flex flex-wrap items-center justify-between gap-2.5 rounded-[8px] border border-brand-black bg-brand-white px-3.5 py-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[13px] font-semibold text-brand-black tabular-nums">
                  {visibleSelectedIds.length}{' '}
                  {visibleSelectedIds.length === 1 ? 'selecionado' : 'selecionados'}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearSelection}
                  disabled={batchBusy}
                >
                  Limpar seleção
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={() => setBulkEditOpen(true)}
                  disabled={batchBusy}
                >
                  <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Editar</span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleExportSelected}
                  disabled={batchBusy}
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Exportar (.csv)</span>
                </Button>
                <Button
                  type="button"
                  variant="danger"
                  size="sm"
                  onClick={() => setBulkDeleteOpen(true)}
                  disabled={batchBusy}
                >
                  <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Excluir</span>
                </Button>
              </div>
            </div>
          ) : null}

          {/* Lista de cards */}
          {filteredTemplates.length === 0 ? (
            <div className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-10 text-center text-[13px] text-brand-muted">
              Nenhum template corresponde aos filtros atuais.
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredTemplates.map((tpl) => {
                const isExpanded = expandedIds.has(tpl.id);
                const isLong = tpl.body.length > 220 || tpl.body.split('\n').length > 4;
                const isCopied = copiedId === tpl.id;
                const isSelected = selectedIds.has(tpl.id);

                return (
                  <article
                    key={tpl.id}
                    className={`flex flex-col rounded-[8px] border p-4 space-y-3 transition-colors ${
                      isSelected
                        ? 'border-brand-black bg-brand-ivory/40'
                        : 'border-brand-stone bg-brand-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelect(tpl.id)}
                          aria-label={`Selecionar ${tpl.title}`}
                          className="mt-1 h-4 w-4 accent-brand-black shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 space-y-1">
                          <h2 className="font-heading text-[15px] font-bold text-brand-black leading-snug break-words text-balance">
                            {tpl.title}
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="rounded-[4px] border border-brand-stone bg-brand-ivory px-2 py-0.5 font-medium text-brand-graphite">
                              {tpl.category}
                            </span>
                            {tpl.channel ? (
                              <span className="rounded-[4px] border border-brand-stone/70 bg-brand-white px-2 py-0.5 text-brand-muted">
                                {tpl.channel}
                              </span>
                            ) : null}
                            {tpl.niche ? (
                              <span className="rounded-[4px] border border-brand-stone/70 bg-brand-white px-2 py-0.5 text-brand-muted">
                                {tpl.niche}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleTemplateFavorite(tpl)}
                        aria-label={
                          tpl.isFavorite
                            ? `Remover ${tpl.title} dos favoritos`
                            : `Marcar ${tpl.title} como favorito`
                        }
                        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-brand-muted hover:bg-brand-ivory cursor-pointer"
                      >
                        <Star
                          className={`h-4 w-4 ${
                            tpl.isFavorite
                              ? 'text-brand-accent fill-brand-accent'
                              : 'text-brand-muted'
                          }`}
                          strokeWidth={1.75}
                        />
                      </button>
                    </div>

                    <div className="space-y-1 flex-1">
                      <p
                        className={`rounded-[6px] bg-brand-ivory/50 border border-brand-stone/60 px-3 py-2.5 text-[13px] leading-relaxed text-brand-graphite whitespace-pre-line break-words ${
                          isExpanded ? '' : 'line-clamp-4'
                        }`}
                      >
                        {tpl.body}
                      </p>
                      {isLong ? (
                        <button
                          type="button"
                          onClick={() => handleToggleExpand(tpl.id)}
                          className="text-[11px] font-medium text-brand-accent hover:underline cursor-pointer"
                        >
                          {isExpanded ? 'Mostrar menos' : 'Ver completo'}
                        </button>
                      ) : null}
                    </div>

                    {tpl.notes ? (
                      <p className="text-[12px] text-brand-muted text-pretty">{tpl.notes}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-stone/60 pt-2.5">
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => handleCopyBody(tpl)}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" strokeWidth={2} />
                            <span>Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>Copiar</span>
                          </>
                        )}
                      </Button>

                      <div className="flex items-center gap-1">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleOpenEdit(tpl)}
                        >
                          <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>Editar</span>
                        </Button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDuplicate(tpl)}
                        >
                          Duplicar
                        </Button>
                        <button
                          type="button"
                          onClick={() => setDeletingTemplate(tpl)}
                          aria-label={`Excluir ${tpl.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}

      <TemplateFormModal
        open={formOpen}
        onOpenChange={setFormOpen}
        initialTemplate={editingTemplate}
        onSave={saveMessageTemplate}
      />

      <ImportTemplatesModal open={importOpen} onOpenChange={setImportOpen} />

      <BulkEditTemplatesModal
        open={bulkEditOpen}
        onOpenChange={setBulkEditOpen}
        selectedCount={visibleSelectedIds.length}
        onApply={handleApplyBulkEdit}
      />

      <ModalDialog
        open={bulkDeleteOpen}
        onOpenChange={setBulkDeleteOpen}
        title="Excluir templates selecionados"
        description={`Tem certeza que deseja excluir ${visibleSelectedIds.length} ${
          visibleSelectedIds.length === 1 ? 'template selecionado' : 'templates selecionados'
        }? Essa ação não pode ser desfeita.`}
        maxWidthClass="max-w-[440px]"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            type="button"
            variant="secondary"
            onClick={() => setBulkDeleteOpen(false)}
            disabled={batchBusy}
          >
            Cancelar
          </Button>
          <Button
            type="button"
            variant="danger"
            onClick={handleConfirmBulkDelete}
            disabled={batchBusy}
          >
            {batchBusy ? 'Excluindo...' : `Excluir ${visibleSelectedIds.length}`}
          </Button>
        </div>
      </ModalDialog>

      <ModalDialog
        open={Boolean(deletingTemplate)}
        onOpenChange={(open) => !open && setDeletingTemplate(null)}
        title="Excluir template"
        description={
          deletingTemplate
            ? `Tem certeza que deseja excluir "${deletingTemplate.title}"? Essa ação não pode ser desfeita.`
            : ''
        }
        maxWidthClass="max-w-[420px]"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => setDeletingTemplate(null)}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" onClick={handleConfirmDelete}>
            Excluir template
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
