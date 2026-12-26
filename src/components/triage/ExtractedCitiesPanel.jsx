import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  Clock,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { SUGGESTED_NICHES } from '../../domain/constants.js';
import { formatLocalDateShort, getLocalDateString } from '../../domain/dates.js';
import {
  BRAZILIAN_STATES,
  checkCityAvailability,
  EXTRACTED_CITY_STATUS,
  EXTRACTED_CITY_STATUS_LABELS,
  formatCityWithState,
  summarizeExtractedCities,
} from '../../domain/extractedCities.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';
import { ExtractedCityModal } from '../modals/ExtractedCityModal.jsx';

const STATUS_BADGE_STYLES = {
  [EXTRACTED_CITY_STATUS.EXTRACTED]: 'border-[#C5E3D1] bg-[#ECF6F0] text-[#1D6A40]',
  [EXTRACTED_CITY_STATUS.IN_PROGRESS]: 'border-[#C9DCF5] bg-[#EEF5FD] text-[#1D4F91]',
  [EXTRACTED_CITY_STATUS.PLANNED]: 'border-brand-stone bg-brand-ivory text-brand-graphite',
};

const STATUS_SORT_ORDER = {
  [EXTRACTED_CITY_STATUS.IN_PROGRESS]: 0,
  [EXTRACTED_CITY_STATUS.PLANNED]: 1,
  [EXTRACTED_CITY_STATUS.EXTRACTED]: 2,
};

export function ExtractedCitiesPanel({
  modalOpen,
  onModalOpenChange,
  editingCity,
  onEditCity,
  onRequestCreate,
}) {
  const {
    contacts,
    extractedCities,
    extractedCitiesSchemaMissing,
    saveExtractedCity,
    deleteExtractedCity,
  } = useCrm();

  // Verificador rápido antes de extrair
  const [checkNiche, setCheckNiche] = useState('');
  const [checkCity, setCheckCity] = useState('');
  const [checkState, setCheckState] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  // Filtros da lista
  const [search, setSearch] = useState('');
  const [nicheFilter, setNicheFilter] = useState('');
  const [stateFilter, setStateFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [deletingCity, setDeletingCity] = useState(null);

  const nicheOptions = useMemo(() => {
    const set = new Set(SUGGESTED_NICHES);
    contacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    extractedCities.forEach((item) => {
      if (item.niche) set.add(item.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts, extractedCities]);

  const filterNiches = useMemo(() => {
    const set = new Set();
    extractedCities.forEach((item) => {
      if (item.niche) set.add(item.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [extractedCities]);

  const filterStates = useMemo(() => {
    const set = new Set();
    extractedCities.forEach((item) => {
      if (item.state) set.add(item.state);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [extractedCities]);

  const availability = useMemo(
    () =>
      checkCityAvailability(extractedCities, {
        niche: checkNiche,
        city: checkCity,
        state: checkState,
      }),
    [extractedCities, checkNiche, checkCity, checkState]
  );

  const summary = useMemo(() => summarizeExtractedCities(extractedCities), [extractedCities]);

  const filteredCities = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...extractedCities]
      .filter((item) => {
        if (nicheFilter && item.niche !== nicheFilter) return false;
        if (stateFilter && item.state !== stateFilter) return false;
        if (statusFilter && item.status !== statusFilter) return false;
        if (!q) return true;
        return (
          item.city.toLowerCase().includes(q) ||
          item.niche.toLowerCase().includes(q) ||
          (item.state || '').toLowerCase().includes(q) ||
          (item.source || '').toLowerCase().includes(q) ||
          (item.notes || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const orderA = STATUS_SORT_ORDER[a.status] ?? 9;
        const orderB = STATUS_SORT_ORDER[b.status] ?? 9;
        if (orderA !== orderB) return orderA - orderB;
        const dateA = a.extractedAt || '';
        const dateB = b.extractedAt || '';
        if (dateB !== dateA) return dateB.localeCompare(dateA);
        return a.city.localeCompare(b.city, 'pt-BR');
      });
  }, [extractedCities, search, nicheFilter, stateFilter, statusFilter]);

  const hasFilters = Boolean(search.trim() || nicheFilter || stateFilter || statusFilter);

  const handleQuickAdd = async (nextStatus) => {
    if (!checkNiche.trim() || !checkCity.trim() || quickBusy) return;
    setQuickBusy(true);
    try {
      await saveExtractedCity({
        niche: checkNiche.trim(),
        city: checkCity.trim(),
        state: checkState,
        status: nextStatus,
        extractedAt: nextStatus === EXTRACTED_CITY_STATUS.EXTRACTED ? getLocalDateString() : '',
      });
    } finally {
      setQuickBusy(false);
    }
  };

  const handleMarkAsExtracted = async (item) => {
    await saveExtractedCity({
      ...item,
      status: EXTRACTED_CITY_STATUS.EXTRACTED,
      extractedAt: item.extractedAt || getLocalDateString(),
    });
  };

  const handleConfirmDelete = async () => {
    if (!deletingCity) return;
    await deleteExtractedCity(deletingCity.id);
    setDeletingCity(null);
  };

  return (
    <div className="space-y-5">
      {extractedCitiesSchemaMissing ? (
        <div className="flex items-start gap-2.5 rounded-[8px] border border-[#E5C992] bg-[#FDF6E7] px-4 py-3 text-[13px] text-[#7A5412]">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
          <div className="space-y-0.5">
            <p className="font-semibold">
              Tabela de cidades extraídas ainda não criada no Supabase
            </p>
            <p className="text-[12px] text-pretty">
              Execute a migration{' '}
              <code className="rounded bg-white/70 px-1 py-0.5 font-mono text-[11px]">
                supabase/migrations/20261226_extracted_cities.sql
              </code>{' '}
              no seu projeto Supabase para habilitar o salvamento na nuvem.
            </p>
          </div>
        </div>
      ) : null}

      {/* Verificador rápido antes de extrair */}
      <section
        aria-label="Consultar disponibilidade antes de extrair"
        className="rounded-[8px] border border-brand-stone bg-brand-white p-4 sm:p-5 space-y-3.5"
      >
        <div className="space-y-0.5">
          <h2 className="font-heading text-[15px] font-bold text-brand-black text-balance">
            Consultar disponibilidade antes de extrair
          </h2>
          <p className="text-[12px] text-brand-muted text-pretty">
            Digite o nicho e a cidade para conferir na hora se ela já foi extraída, está na fila ou
            segue livre para prospecção.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_110px] gap-2.5">
          <div>
            <label
              htmlFor="check-ec-niche"
              className="block text-[11px] font-medium text-brand-graphite mb-1"
            >
              Nicho
            </label>
            <ComboInput
              id="check-ec-niche"
              value={checkNiche}
              onChange={setCheckNiche}
              options={nicheOptions}
              placeholder="Ex.: Psicologia"
              inputClassName="h-9"
            />
          </div>

          <div>
            <label
              htmlFor="check-ec-city"
              className="block text-[11px] font-medium text-brand-graphite mb-1"
            >
              Cidade
            </label>
            <input
              id="check-ec-city"
              type="text"
              value={checkCity}
              onChange={(e) => setCheckCity(e.target.value)}
              placeholder="Ex.: Bauru"
              className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="check-ec-state"
              className="block text-[11px] font-medium text-brand-graphite mb-1"
            >
              UF
            </label>
            <select
              id="check-ec-state"
              value={checkState}
              onChange={(e) => setCheckState(e.target.value)}
              className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
            >
              <option value="">Todas</option>
              {BRAZILIAN_STATES.map((uf) => (
                <option key={uf} value={uf}>
                  {uf}
                </option>
              ))}
            </select>
          </div>
        </div>

        {availability.ready ? (
          availability.match?.status === EXTRACTED_CITY_STATUS.EXTRACTED ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-[6px] border border-[#E5C992] bg-[#FDF6E7] px-3.5 py-3 text-[13px] text-[#7A5412]">
              <div className="flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.85} />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Já extraída: {availability.match.niche} em{' '}
                    {formatCityWithState(availability.match.city, availability.match.state)}
                  </p>
                  <p className="text-[12px] text-pretty">
                    {availability.match.extractedAt
                      ? `Em ${formatLocalDateShort(availability.match.extractedAt, true)}`
                      : 'Sem data informada'}
                    {availability.match.leadsCount > 0
                      ? ` · ${availability.match.leadsCount} leads`
                      : ''}
                    {availability.match.source ? ` · ${availability.match.source}` : ''}
                    {availability.match.notes ? ` · ${availability.match.notes}` : ''}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onEditCity(availability.match)}
                className="self-start sm:self-center shrink-0"
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Editar registro</span>
              </Button>
            </div>
          ) : availability.match ? (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-[6px] border border-[#C9DCF5] bg-[#EEF5FD] px-3.5 py-3 text-[13px] text-[#1D4F91]">
              <div className="flex items-start gap-2.5">
                <Clock className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.85} />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    {EXTRACTED_CITY_STATUS_LABELS[availability.match.status]}:{' '}
                    {availability.match.niche} em{' '}
                    {formatCityWithState(availability.match.city, availability.match.state)}
                  </p>
                  <p className="text-[12px] text-pretty">
                    Esta cidade já está na sua lista de controle para este nicho.
                    {availability.match.notes ? ` Observação: ${availability.match.notes}` : ''}
                  </p>
                </div>
              </div>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={quickBusy}
                onClick={() => handleMarkAsExtracted(availability.match)}
                className="self-start sm:self-center shrink-0"
              >
                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Marcar como extraída</span>
              </Button>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-[6px] border border-[#C5E3D1] bg-[#ECF6F0] px-3.5 py-3 text-[13px] text-[#1D6A40]">
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.85} />
                <div className="space-y-0.5">
                  <p className="font-semibold">
                    Disponível para extração: {checkNiche.trim()} em{' '}
                    {formatCityWithState(checkCity, checkState)}
                  </p>
                  {availability.otherNiches.length > 0 ? (
                    <p className="text-[12px] text-pretty">
                      Já registrada em outros nichos: {availability.otherNiches.join(', ')}.
                    </p>
                  ) : (
                    <p className="text-[12px] text-pretty">
                      Nenhum registro encontrado para essa combinação.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={quickBusy || extractedCitiesSchemaMissing}
                  onClick={() => handleQuickAdd(EXTRACTED_CITY_STATUS.PLANNED)}
                >
                  <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Adicionar à fila</span>
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  size="sm"
                  disabled={quickBusy || extractedCitiesSchemaMissing}
                  onClick={() => handleQuickAdd(EXTRACTED_CITY_STATUS.EXTRACTED)}
                >
                  <Check className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>Marcar como extraída</span>
                </Button>
              </div>
            </div>
          )
        ) : null}
      </section>

      {/* Resumo */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-[8px] border border-brand-stone bg-brand-white px-4 py-3">
          <span className="editorial-label text-[11px] text-brand-muted">Extraídas</span>
          <p className="mt-1 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
            {summary.extracted}
          </p>
        </div>
        <div className="rounded-[8px] border border-brand-stone bg-brand-white px-4 py-3">
          <span className="editorial-label text-[11px] text-brand-muted">
            Planejadas / Em andamento
          </span>
          <p className="mt-1 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
            {summary.planned + summary.inProgress}
          </p>
        </div>
        <div className="rounded-[8px] border border-brand-stone bg-brand-white px-4 py-3">
          <span className="editorial-label text-[11px] text-brand-muted">Leads registrados</span>
          <p className="mt-1 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
            {summary.totalLeads}
          </p>
        </div>
      </div>

      {/* Estado vazio ou lista com filtros */}
      {extractedCities.length === 0 ? (
        <div className="rounded-[8px] border border-dashed border-brand-stone bg-brand-white px-6 py-12 text-center space-y-3">
          <MapPin className="mx-auto h-9 w-9 text-brand-muted" strokeWidth={1.5} />
          <div className="space-y-1">
            <h3 className="font-heading text-[17px] font-bold text-brand-black text-balance">
              Nenhuma cidade registrada ainda
            </h3>
            <p className="mx-auto max-w-[52ch] text-[13px] text-brand-muted text-pretty">
              Cadastre manualmente as cidades que você já extraiu ou planeja extrair por nicho. Ao
              importar uma planilha, o CRM também registra automaticamente.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            onClick={onRequestCreate}
            disabled={extractedCitiesSchemaMissing}
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Registrar primeira cidade</span>
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          {/* Filtros */}
          <div className="rounded-[8px] border border-brand-stone bg-brand-white p-3.5 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_190px_110px_170px] gap-2.5">
              <div className="relative">
                <Search
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
                  strokeWidth={1.75}
                />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar cidade, nicho ou observação..."
                  aria-label="Buscar cidades extraídas"
                  className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white pl-9 pr-3 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
                />
              </div>

              <select
                value={nicheFilter}
                onChange={(e) => setNicheFilter(e.target.value)}
                aria-label="Filtrar cidades por nicho"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todos os nichos</option>
                {filterNiches.map((niche) => (
                  <option key={niche} value={niche}>
                    {niche}
                  </option>
                ))}
              </select>

              <select
                value={stateFilter}
                onChange={(e) => setStateFilter(e.target.value)}
                aria-label="Filtrar cidades por UF"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todas UFs</option>
                {filterStates.map((uf) => (
                  <option key={uf} value={uf}>
                    {uf}
                  </option>
                ))}
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filtrar cidades por status"
                className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="">Todos os status</option>
                <option value={EXTRACTED_CITY_STATUS.EXTRACTED}>Extraídas</option>
                <option value={EXTRACTED_CITY_STATUS.PLANNED}>Planejadas</option>
                <option value={EXTRACTED_CITY_STATUS.IN_PROGRESS}>Em andamento</option>
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 text-[12px] text-brand-muted">
              <span className="tabular-nums">
                Exibindo {filteredCities.length} de {extractedCities.length}{' '}
                {extractedCities.length === 1 ? 'registro' : 'registros'}
              </span>
              {hasFilters ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('');
                    setNicheFilter('');
                    setStateFilter('');
                    setStatusFilter('');
                  }}
                  className="font-medium text-brand-accent hover:underline cursor-pointer"
                >
                  Limpar filtros
                </button>
              ) : null}
            </div>
          </div>

          {filteredCities.length === 0 ? (
            <div className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-8 text-center text-[13px] text-brand-muted">
              Nenhuma cidade corresponde aos filtros atuais.
            </div>
          ) : (
            <div className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white">
              {/* Mobile: cards */}
              <ul className="divide-y divide-brand-stone md:hidden" role="list">
                {filteredCities.map((item) => (
                  <li key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-heading text-[15px] font-bold text-brand-black break-words">
                          {formatCityWithState(item.city, item.state)}
                        </p>
                        <p className="text-[12px] text-brand-muted">{item.niche}</p>
                      </div>
                      <span
                        className={`shrink-0 rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold ${
                          STATUS_BADGE_STYLES[item.status] || STATUS_BADGE_STYLES.planned
                        }`}
                      >
                        {EXTRACTED_CITY_STATUS_LABELS[item.status] || item.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[12px] text-brand-graphite tabular-nums">
                      <span>
                        {item.extractedAt
                          ? formatLocalDateShort(item.extractedAt, true)
                          : 'Sem data'}
                      </span>
                      <span>
                        {item.leadsCount} {item.leadsCount === 1 ? 'lead' : 'leads'}
                      </span>
                      {item.source ? <span className="text-brand-muted">{item.source}</span> : null}
                    </div>

                    {item.notes ? (
                      <p className="text-[12px] text-brand-muted text-pretty">{item.notes}</p>
                    ) : null}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {item.status !== EXTRACTED_CITY_STATUS.EXTRACTED ? (
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          onClick={() => handleMarkAsExtracted(item)}
                        >
                          <Check className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Marcar extraída</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => onEditCity(item)}
                      >
                        <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>Editar</span>
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeletingCity(item)}
                        aria-label={`Excluir ${formatCityWithState(item.city, item.state)}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>

              {/* Desktop: tabela */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="border-b border-brand-stone bg-brand-ivory/60 text-[11px] uppercase tracking-[0.06em] text-brand-muted">
                    <tr>
                      <th className="py-2.5 px-4 font-semibold">Cidade / UF</th>
                      <th className="py-2.5 px-3 font-semibold">Nicho</th>
                      <th className="py-2.5 px-3 font-semibold">Status</th>
                      <th className="py-2.5 px-3 font-semibold">Data</th>
                      <th className="py-2.5 px-3 font-semibold text-right">Leads</th>
                      <th className="py-2.5 px-3 font-semibold">Origem / Observação</th>
                      <th className="py-2.5 px-4 font-semibold text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-stone/70">
                    {filteredCities.map((item) => (
                      <tr key={item.id} className="hover:bg-brand-ivory/40 transition-colors">
                        <td className="py-3 px-4 font-semibold text-brand-black whitespace-nowrap">
                          {formatCityWithState(item.city, item.state)}
                        </td>
                        <td className="py-3 px-3 text-brand-graphite">{item.niche}</td>
                        <td className="py-3 px-3">
                          <span
                            className={`inline-flex rounded-[4px] border px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap ${
                              STATUS_BADGE_STYLES[item.status] || STATUS_BADGE_STYLES.planned
                            }`}
                          >
                            {EXTRACTED_CITY_STATUS_LABELS[item.status] || item.status}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-brand-graphite tabular-nums whitespace-nowrap">
                          {item.extractedAt ? formatLocalDateShort(item.extractedAt, true) : '-'}
                        </td>
                        <td className="py-3 px-3 text-right font-medium text-brand-black tabular-nums">
                          {item.leadsCount}
                        </td>
                        <td className="py-3 px-3 text-[12px] text-brand-muted max-w-[260px]">
                          <div className="truncate" title={[item.source, item.notes].filter(Boolean).join(' · ')}>
                            {[item.source, item.notes].filter(Boolean).join(' · ') || '-'}
                          </div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="flex items-center justify-end gap-1.5 whitespace-nowrap">
                            {item.status !== EXTRACTED_CITY_STATUS.EXTRACTED ? (
                              <Button
                                type="button"
                                variant="secondary"
                                size="sm"
                                onClick={() => handleMarkAsExtracted(item)}
                              >
                                <Check className="h-3.5 w-3.5" strokeWidth={2} />
                                <span>Marcar extraída</span>
                              </Button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => onEditCity(item)}
                              aria-label={`Editar ${formatCityWithState(item.city, item.state)}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-brand-muted hover:bg-brand-stone/40 hover:text-brand-black cursor-pointer"
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingCity(item)}
                              aria-label={`Excluir ${formatCityWithState(item.city, item.state)}`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-brand-muted hover:bg-[#FCECEB] hover:text-status-error cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      <ExtractedCityModal
        open={modalOpen}
        onOpenChange={onModalOpenChange}
        initialCity={editingCity}
        nicheOptions={nicheOptions}
        existingCities={extractedCities}
        onSave={saveExtractedCity}
      />

      <ModalDialog
        open={Boolean(deletingCity)}
        onOpenChange={(open) => !open && setDeletingCity(null)}
        title="Remover cidade do controle"
        description={
          deletingCity
            ? `Tem certeza que deseja remover "${deletingCity.niche} em ${formatCityWithState(deletingCity.city, deletingCity.state)}"? Os leads já importados não serão afetados.`
            : ''
        }
        maxWidthClass="max-w-[440px]"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={() => setDeletingCity(null)}>
            Cancelar
          </Button>
          <Button type="button" variant="danger" onClick={handleConfirmDelete}>
            Remover cidade
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}
