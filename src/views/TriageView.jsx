import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Globe,
  Instagram,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { WALLETS } from '../domain/constants.js';
import {
  formatInstagramDisplay,
  getContactDisplayName,
  getContactSecondaryName,
  getInstagramUrl,
  getWebsiteUrl,
  getWhatsAppUrl,
} from '../domain/formatters.js';
import { useCrm } from '../context/CrmContext.jsx';
import { ImportSpreadsheetModal } from '../components/modals/ImportSpreadsheetModal.jsx';
import { ExtractedCitiesPanel } from '../components/triage/ExtractedCitiesPanel.jsx';
import { Button } from '../components/ui/Button.jsx';

const DEFAULT_TRIAGE_FILTERS = { search: '', niche: '', origin: '', channel: '' };

function hasInstagram(c) {
  return Boolean(getInstagramUrl(c.instagram) || (c.instagram || '').trim());
}

function hasWebsite(c) {
  return Boolean(getWebsiteUrl(c.website) || (c.website || '').trim());
}

function hasWhatsApp(c) {
  return Boolean(getWhatsAppUrl(c.whatsapp) || (c.whatsapp || '').trim());
}

export function TriageView() {
  const {
    contacts,
    extractedCities,
    selectedContactId,
    openContact,
    filtersByView,
    updateViewFilter,
    resetViewFilters,
    promoteContactsToProspection,
    bulkDeleteContacts,
    showToast,
  } = useCrm();

  const [activeTab, setActiveTab] = useState('leads');
  const [importOpen, setImportOpen] = useState(false);
  const [cityModalOpen, setCityModalOpen] = useState(false);
  const [editingCity, setEditingCity] = useState(null);
  const [selectedIds, setSelectedIds] = useState(() => new Set());
  const [busyId, setBusyId] = useState('');
  const [batchBusy, setBatchBusy] = useState(false);

  const filters = filtersByView.triagem || DEFAULT_TRIAGE_FILTERS;

  const triageContacts = useMemo(
    () =>
      contacts
        .filter((c) => c.group === WALLETS.TRIAGE)
        .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || '')),
    [contacts]
  );

  const availableNiches = useMemo(() => {
    const set = new Set();
    triageContacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [triageContacts]);

  const availableOrigins = useMemo(() => {
    const set = new Set();
    triageContacts.forEach((c) => {
      if (c.leadOrigin) set.add(c.leadOrigin);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [triageContacts]);

  const channelCounts = useMemo(() => {
    let instagram = 0;
    let website = 0;
    let context = 0;
    let whatsapp = 0;
    let onlyWhatsapp = 0;
    for (const c of triageContacts) {
      const ig = hasInstagram(c);
      const site = hasWebsite(c);
      const wa = hasWhatsApp(c);
      if (ig) instagram += 1;
      if (site) website += 1;
      if (ig || site) context += 1;
      if (wa) whatsapp += 1;
      if (wa && !ig && !site) onlyWhatsapp += 1;
    }
    return { instagram, website, context, whatsapp, onlyWhatsapp };
  }, [triageContacts]);

  const filteredContacts = useMemo(() => {
    const q = (filters.search || '').trim().toLowerCase();
    const channelFilter = filters.channel || '';
    const list = triageContacts.filter((c) => {
      if (filters.niche && (c.niche || '') !== filters.niche) return false;
      if (filters.origin && (c.leadOrigin || '') !== filters.origin) return false;
      if (channelFilter === 'has_instagram' && !hasInstagram(c)) return false;
      if (channelFilter === 'has_website' && !hasWebsite(c)) return false;
      if (channelFilter === 'has_context' && !hasInstagram(c) && !hasWebsite(c)) return false;
      if (channelFilter === 'has_whatsapp' && !hasWhatsApp(c)) return false;
      if (channelFilter === 'only_whatsapp' && (!hasWhatsApp(c) || hasInstagram(c) || hasWebsite(c))) {
        return false;
      }
      if (q) {
        const hay = [
          c.businessName,
          c.contactName,
          c.whatsapp,
          c.instagram,
          c.email,
          c.niche,
          c.leadOrigin,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (channelFilter) {
      // Ordena colocando leads mais completos (mais canais disponíveis) no topo
      return [...list].sort((a, b) => {
        const scoreA = (hasInstagram(a) ? 1 : 0) + (hasWebsite(a) ? 1 : 0) + (hasWhatsApp(a) ? 1 : 0);
        const scoreB = (hasInstagram(b) ? 1 : 0) + (hasWebsite(b) ? 1 : 0) + (hasWhatsApp(b) ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return getContactDisplayName(a).localeCompare(getContactDisplayName(b), 'pt-BR');
      });
    }

    return list;
  }, [triageContacts, filters]);

  const hasActiveFilters = Boolean(
    filters.search || filters.niche || filters.origin || filters.channel
  );

  const visibleSelectedIds = useMemo(
    () => filteredContacts.filter((c) => selectedIds.has(c.id)).map((c) => c.id),
    [filteredContacts, selectedIds]
  );

  const allVisibleSelected =
    filteredContacts.length > 0 && visibleSelectedIds.length === filteredContacts.length;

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
      setSelectedIds(new Set(filteredContacts.map((c) => c.id)));
    }
  };

  const handlePromoteOne = async (contactId) => {
    if (busyId) return;
    setBusyId(contactId);
    try {
      await promoteContactsToProspection([contactId]);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(contactId);
        return next;
      });
    } catch (err) {
      showToast(err?.message || 'Não foi possível mover para Prospecção.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleDiscardOne = async (contactId) => {
    if (busyId) return;
    setBusyId(contactId);
    try {
      await bulkDeleteContacts([contactId]);
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(contactId);
        return next;
      });
    } catch (err) {
      showToast(err?.message || 'Não foi possível descartar o lead.', 'error');
    } finally {
      setBusyId('');
    }
  };

  const handleBatchPromote = async () => {
    if (visibleSelectedIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      await promoteContactsToProspection(visibleSelectedIds);
      setSelectedIds(new Set());
    } catch (err) {
      showToast(err?.message || 'Não foi possível mover os selecionados.', 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  const handleBatchDiscard = async () => {
    if (visibleSelectedIds.length === 0 || batchBusy) return;
    setBatchBusy(true);
    try {
      await bulkDeleteContacts(visibleSelectedIds);
      setSelectedIds(new Set());
    } catch (err) {
      showToast(err?.message || 'Não foi possível descartar os selecionados.', 'error');
    } finally {
      setBatchBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <header className="space-y-4 border-b border-brand-stone pb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="flex items-baseline gap-3">
              <h1 className="page-title">Triagem</h1>
              <span className="tabular-nums text-[14px] font-medium text-brand-muted">
                {activeTab === 'leads'
                  ? `${filteredContacts.length}${hasActiveFilters ? ` de ${triageContacts.length}` : ''}`
                  : `${extractedCities.length} ${extractedCities.length === 1 ? 'cidade' : 'cidades'}`}
              </span>
            </div>
            <p className="mt-1 text-[14px] text-brand-muted text-pretty">
              {activeTab === 'leads'
                ? 'Importe planilhas Excel ou CSV, avalie os contatos sem poluir sua agenda e envie para Prospecção em um clique.'
                : 'Controle quais cidades já foram extraídas ou estão na fila para cada nicho, evitando duplicar buscas e planilhas.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {activeTab === 'cidades' ? (
              <>
                <Button
                  variant="primary"
                  onClick={() => {
                    setEditingCity(null);
                    setCityModalOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" strokeWidth={2} />
                  <span>Registrar cidade</span>
                </Button>
                <Button variant="secondary" onClick={() => setImportOpen(true)}>
                  <Upload className="h-4 w-4" strokeWidth={1.75} />
                  <span>Importar planilha</span>
                </Button>
              </>
            ) : (
              <Button variant="primary" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" strokeWidth={1.75} />
                <span>Importar planilha</span>
              </Button>
            )}
          </div>
        </div>

        <div
          className="inline-flex rounded-[6px] border border-brand-stone bg-brand-white p-0.5"
          role="tablist"
          aria-label="Seções da Triagem"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'leads'}
            onClick={() => setActiveTab('leads')}
            className={`rounded-[4px] px-3 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors ${
              activeTab === 'leads'
                ? 'bg-brand-black text-brand-ivory'
                : 'text-brand-graphite hover:text-brand-black'
            }`}
          >
            Leads para avaliar ({triageContacts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cidades'}
            onClick={() => setActiveTab('cidades')}
            className={`rounded-[4px] px-3 py-1.5 text-[12px] font-semibold cursor-pointer transition-colors ${
              activeTab === 'cidades'
                ? 'bg-brand-black text-brand-ivory'
                : 'text-brand-graphite hover:text-brand-black'
            }`}
          >
            Cidades extraídas ({extractedCities.length})
          </button>
        </div>
      </header>

      {activeTab === 'cidades' ? (
        <ExtractedCitiesPanel
          modalOpen={cityModalOpen}
          onModalOpenChange={setCityModalOpen}
          editingCity={editingCity}
          onEditCity={(city) => {
            setEditingCity(city);
            setCityModalOpen(true);
          }}
          onRequestCreate={() => {
            setEditingCity(null);
            setCityModalOpen(true);
          }}
        />
      ) : (
        <>

      {/* Filtros + barra de ações em lote */}
      {triageContacts.length > 0 ? (
        <section
          aria-label="Filtros de Triagem"
          className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between"
        >
          <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center flex-1">
            <div className="relative min-w-0 flex-1 sm:min-w-[220px] sm:max-w-[320px]">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <label htmlFor="search-triagem" className="sr-only">
                Buscar na Triagem
              </label>
              <input
                id="search-triagem"
                type="search"
                value={filters.search}
                onChange={(e) => updateViewFilter('triagem', { search: e.target.value })}
                placeholder="Buscar negócio, telefone, @ ou e-mail"
                className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white pl-9 pr-3 text-[14px] text-brand-black placeholder:text-brand-muted/75 focus:border-brand-black focus:outline-none"
              />
            </div>

            <select
              aria-label="Filtrar por canal disponível"
              value={filters.channel || ''}
              onChange={(e) => updateViewFilter('triagem', { channel: e.target.value })}
              className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none cursor-pointer"
            >
              <option value="">Todos os canais</option>
              <option value="has_instagram">Com Instagram ({channelCounts.instagram})</option>
              <option value="has_website">Com Site ({channelCounts.website})</option>
              <option value="has_context">Instagram ou Site ({channelCounts.context})</option>
              <option value="has_whatsapp">Com WhatsApp ({channelCounts.whatsapp})</option>
              <option value="only_whatsapp">Apenas WhatsApp ({channelCounts.onlyWhatsapp})</option>
            </select>

            {availableNiches.length > 0 ? (
              <select
                aria-label="Filtrar por nicho"
                value={filters.niche}
                onChange={(e) => updateViewFilter('triagem', { niche: e.target.value })}
                className="h-10 sm:max-w-[200px] rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none cursor-pointer"
              >
                <option value="">Todos os nichos</option>
                {availableNiches.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            ) : null}

            {availableOrigins.length > 0 ? (
              <select
                aria-label="Filtrar por origem"
                value={filters.origin}
                onChange={(e) => updateViewFilter('triagem', { origin: e.target.value })}
                className="h-10 sm:max-w-[210px] rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none cursor-pointer"
              >
                <option value="">Todas as origens</option>
                {availableOrigins.map((o) => (
                  <option key={o} value={o}>
                    {o}
                  </option>
                ))}
              </select>
            ) : null}

            {hasActiveFilters ? (
              <Button size="sm" variant="ghost" onClick={() => resetViewFilters('triagem')}>
                <X className="h-3.5 w-3.5" />
                <span>Limpar</span>
              </Button>
            ) : null}
          </div>

          {visibleSelectedIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2 rounded-[6px] border border-brand-black bg-brand-white px-3 py-1.5">
              <span className="text-[12px] font-semibold text-brand-black tabular-nums">
                {visibleSelectedIds.length}{' '}
                {visibleSelectedIds.length === 1 ? 'selecionado' : 'selecionados'}
              </span>
              <Button
                size="sm"
                variant="primary"
                onClick={handleBatchPromote}
                disabled={batchBusy}
              >
                <ArrowRight className="h-3.5 w-3.5" />
                <span>Enviar para Prospecção</span>
              </Button>
              <Button
                size="sm"
                variant="danger"
                onClick={handleBatchDiscard}
                disabled={batchBusy}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Descartar</span>
              </Button>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Lista ou estado vazio */}
      {filteredContacts.length === 0 ? (
        <section className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-10">
          <h2 className="font-heading text-[18px] font-bold text-brand-black">
            {hasActiveFilters
              ? 'Nenhum lead na Triagem corresponde aos filtros.'
              : 'Sua fila de Triagem está vazia.'}
          </h2>
          <p className="mt-1.5 max-w-[58ch] text-[14px] text-brand-muted">
            {hasActiveFilters
              ? 'Ajuste a busca ou limpe os filtros para ver os leads importados.'
              : 'Suba uma planilha .xlsx (Excel / Google Sheets) ou .csv com nome, WhatsApp, Instagram ou e-mail. Os contatos ficam aqui para você avaliar e mover para Prospecção quando quiser.'}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {hasActiveFilters ? (
              <Button variant="secondary" onClick={() => resetViewFilters('triagem')}>
                Limpar filtros
              </Button>
            ) : (
              <Button variant="primary" onClick={() => setImportOpen(true)}>
                <Upload className="h-4 w-4" strokeWidth={1.75} />
                <span>Importar primeira planilha</span>
              </Button>
            )}
          </div>
        </section>
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white">
          {/* Layout Mobile */}
          <ul role="list" className="divide-y divide-brand-stone md:hidden">
            {filteredContacts.map((contact) => {
              const displayName = getContactDisplayName(contact);
              const isSelected = selectedContactId === contact.id;
              const checked = selectedIds.has(contact.id);
              const isBusy = busyId === contact.id;

              return (
                <li
                  key={contact.id}
                  className={`relative px-4 py-3.5 space-y-2.5 ${
                    isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white'
                  }`}
                >
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
                    />
                  ) : null}
                  <div className="flex items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleSelect(contact.id)}
                      aria-label={`Selecionar ${displayName}`}
                      className="mt-1 h-4 w-4 accent-brand-black shrink-0"
                    />
                    <button
                      type="button"
                      onClick={(e) => openContact(contact.id, e.currentTarget)}
                      className="min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <span className="block font-heading text-[15px] font-bold text-brand-black break-words">
                        {displayName}
                      </span>
                      <span className="mt-0.5 block text-[12px] text-brand-muted truncate">
                        {[contact.niche, contact.whatsapp, formatInstagramDisplay(contact.instagram)]
                          .filter(Boolean)
                          .join(' · ') || 'Sem detalhes adicionais'}
                      </span>
                    </button>
                  </div>

                  <div className="flex items-center justify-end gap-2 pl-6">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => handleDiscardOne(contact.id)}
                      disabled={isBusy}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>Descartar</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => handlePromoteOne(contact.id)}
                      disabled={isBusy}
                    >
                      <span>Prospecção</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>

          {/* Layout Desktop */}
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-brand-stone bg-brand-ivory/65 text-[11px] font-semibold uppercase tracking-[0.09em] text-brand-muted">
                  <th className="py-3 pl-4 pr-2 w-[40px]">
                    <input
                      type="checkbox"
                      checked={allVisibleSelected}
                      onChange={toggleSelectAll}
                      aria-label="Selecionar todos os leads visíveis"
                      className="h-4 w-4 accent-brand-black"
                    />
                  </th>
                  <th className="py-3 px-3 w-[26%]">Negócio</th>
                  <th className="py-3 px-3 w-[15%]">Nicho</th>
                  <th className="py-3 px-3">Canais</th>
                  <th className="py-3 pl-3 pr-5 w-[210px] text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-stone text-[14px]">
                {filteredContacts.map((contact) => {
                  const displayName = getContactDisplayName(contact);
                  const secondaryName = getContactSecondaryName(contact);
                  const isSelected = selectedContactId === contact.id;
                  const checked = selectedIds.has(contact.id);
                  const isBusy = busyId === contact.id;
                  const waUrl = getWhatsAppUrl(contact.whatsapp);
                  const igUrl = getInstagramUrl(contact.instagram);
                  const siteUrl = getWebsiteUrl(contact.website);

                  return (
                    <tr
                      key={contact.id}
                      className={`group relative transition-colors ${
                        isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <td className="relative py-3.5 pl-4 pr-2 align-top">
                        {isSelected ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
                          />
                        ) : null}
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleSelect(contact.id)}
                          aria-label={`Selecionar ${displayName}`}
                          className="mt-1 h-4 w-4 accent-brand-black"
                        />
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <button
                          type="button"
                          onClick={(e) => openContact(contact.id, e.currentTarget)}
                          className="block w-full text-left cursor-pointer rounded-[4px]"
                        >
                          <span className="block font-heading text-[14px] font-bold text-brand-black break-words group-hover:underline decoration-brand-stone underline-offset-2">
                            {displayName}
                          </span>
                          {secondaryName ? (
                            <span className="mt-0.5 block text-[12px] text-brand-muted truncate">
                              {secondaryName}
                            </span>
                          ) : null}
                          {contact.leadOrigin ? (
                            <span className="mt-0.5 block text-[11px] text-brand-muted truncate">
                              Origem: {contact.leadOrigin}
                            </span>
                          ) : null}
                        </button>
                      </td>

                      <td className="py-3.5 px-3 align-top text-[13px] text-brand-graphite truncate">
                        {contact.niche || '-'}
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <div className="flex flex-wrap items-center gap-2 text-[12px]">
                          {waUrl ? (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-[4px] border border-brand-stone bg-brand-ivory/50 px-2 py-0.5 text-brand-graphite hover:border-brand-black hover:text-brand-black tabular-nums"
                            >
                              <MessageCircle className="h-3 w-3" />
                              <span>{contact.whatsapp}</span>
                            </a>
                          ) : contact.whatsapp ? (
                            <span className="text-brand-muted tabular-nums">{contact.whatsapp}</span>
                          ) : null}
                          {igUrl ? (
                            <a
                              href={igUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-[4px] border border-brand-stone bg-brand-ivory/50 px-2 py-0.5 text-brand-graphite hover:border-brand-black hover:text-brand-black"
                            >
                              <Instagram className="h-3 w-3" />
                              <span>{formatInstagramDisplay(contact.instagram)}</span>
                            </a>
                          ) : null}
                          {siteUrl ? (
                            <a
                              href={siteUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-[4px] border border-brand-stone bg-brand-ivory/50 px-2 py-0.5 text-brand-graphite hover:border-brand-black hover:text-brand-black"
                            >
                              <Globe className="h-3 w-3" />
                              <span>Site</span>
                            </a>
                          ) : null}
                          {!contact.whatsapp && !igUrl && !siteUrl && contact.email ? (
                            <span className="text-brand-muted truncate">{contact.email}</span>
                          ) : null}
                          {!contact.whatsapp && !igUrl && !siteUrl && !contact.email ? (
                            <span className="text-brand-muted">-</span>
                          ) : null}
                        </div>
                      </td>

                      <td className="py-3.5 pl-3 pr-5 align-top text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handlePromoteOne(contact.id)}
                            disabled={isBusy}
                          >
                            <span>Prospecção</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Button>
                          <button
                            type="button"
                            onClick={() => handleDiscardOne(contact.id)}
                            disabled={isBusy}
                            aria-label={`Descartar ${displayName}`}
                            title="Descartar da Triagem"
                            className="inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-4 w-4" strokeWidth={1.75} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

        </>
      )}

      <ImportSpreadsheetModal open={importOpen} onOpenChange={setImportOpen} />
    </div>
  );
}
