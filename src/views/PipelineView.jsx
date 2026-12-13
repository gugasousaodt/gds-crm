import { useMemo, useRef, useState } from 'react';
import { Ban, Plus, Search, SlidersHorizontal, X } from 'lucide-react';
import { CLOSURE_TYPES, WALLETS } from '../domain/constants.js';
import { filterWalletContacts, getAvailableStagesForGroup } from '../domain/contacts.js';
import { describeDueDate, getLocalDateString } from '../domain/dates.js';
import { formatBRL, getContactDisplayName, getContactSecondaryName } from '../domain/formatters.js';
import { useCrm } from '../context/CrmContext.jsx';
import { ManageStagesModal } from '../components/modals/ActionModals.jsx';
import { Button } from '../components/ui/Button.jsx';

const VIEW_CONFIG = {
  prospeccao: {
    title: 'Prospecção',
    wallet: WALLETS.PROSPECTION,
    subtitle: 'Oportunidades em abordagem, conversa, prévia e proposta.',
    emptyTitle: 'Nenhum lead em prospecção.',
    emptyBody: 'Cadastre um novo negócio para começar o acompanhamento comercial.',
  },
  clientes: {
    title: 'Clientes',
    wallet: WALLETS.CLIENTS,
    subtitle: 'Projetos fechados em briefing, desenvolvimento, entrega e pós-venda.',
    emptyTitle: 'Nenhum cliente ativo nesta carteira.',
    emptyBody:
      'Ao usar "Registrar fechamento" em um lead de Prospecção, a mesma ficha é movida para cá com todo o histórico.',
  },
  encerrados: {
    title: 'Encerrados',
    wallet: WALLETS.CLOSED,
    subtitle: 'Negociações perdidas e relacionamentos encerrados após projeto concluído.',
    emptyTitle: 'Nenhum contato encerrado.',
    emptyBody:
      'Contatos encerrados ficam arquivados fora da agenda diária, mantendo histórico e preferências de contato.',
  },
};

export function PipelineView({ viewKey }) {
  const {
    contacts,
    events,
    customStages,
    selectedContactId,
    openContact,
    filtersByView,
    updateViewFilter,
    resetViewFilters,
    setQuickLeadOpen,
    changeStage,
    showToast,
  } = useCrm();

  const [stagesModalOpen, setStagesModalOpen] = useState(false);
  const searchRef = useRef(null);

  const config = VIEW_CONFIG[viewKey];
  const filters = filtersByView[viewKey];
  const todayYmd = getLocalDateString();

  const walletContacts = useMemo(
    () => contacts.filter((c) => c.group === config.wallet),
    [contacts, config.wallet]
  );

  const availableStages = useMemo(
    () => getAvailableStagesForGroup(config.wallet, customStages, contacts),
    [config.wallet, customStages, contacts]
  );

  const availableNiches = useMemo(() => {
    const set = new Set();
    walletContacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [walletContacts]);

  const availableChannels = useMemo(() => {
    const set = new Set();
    walletContacts.forEach((c) => {
      if (c.approachChannel) set.add(c.approachChannel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [walletContacts]);

  const filteredContacts = useMemo(
    () =>
      filterWalletContacts(contacts, {
        group: config.wallet,
        search: filters.search,
        stage: filters.stage,
        niche: filters.niche,
        channel: filters.channel,
        closureType: filters.closureType,
        dateFilter: filters.dateFilter,
        customDate: filters.customDate,
        events,
        todayYmd,
      }),
    [contacts, events, config.wallet, filters, todayYmd]
  );

  const hasActiveFilters = Boolean(
    filters.search ||
      filters.stage ||
      filters.niche ||
      filters.channel ||
      filters.closureType ||
      filters.dateFilter
  );

  const handleQuickStageChange = async (contact, newStage) => {
    try {
      await changeStage(contact.id, newStage, contact.version);
    } catch (err) {
      showToast(err?.message || 'Não foi possível atualizar a etapa.', 'error');
    }
  };

  const isProspection = config.wallet === WALLETS.PROSPECTION;
  const isClients = config.wallet === WALLETS.CLIENTS;
  const isClosed = config.wallet === WALLETS.CLOSED;

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-stone pb-5">
        <div className="min-w-0">
          <div className="flex items-baseline gap-3">
            <h1 className="page-title">{config.title}</h1>
            <span className="tabular-nums text-[14px] font-medium text-brand-muted">
              {filteredContacts.length}
              {hasActiveFilters ? ` de ${walletContacts.length}` : ''}
            </span>
          </div>
          <p className="mt-1 text-[14px] text-brand-muted">{config.subtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {!isClosed ? (
            <Button variant="secondary" onClick={() => setStagesModalOpen(true)}>
              <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
              <span>Etapas</span>
            </Button>
          ) : null}
          {isProspection ? (
            <div className="hidden lg:block">
              <Button variant="primary" onClick={() => setQuickLeadOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2} />
                <span>Novo lead</span>
              </Button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Barra de busca e filtros junto à lista */}
      <section
        aria-label={`Filtros de ${config.title}`}
        className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center"
      >
        <div className="relative min-w-0 flex-1 sm:min-w-[220px] sm:max-w-[340px]">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <label htmlFor={`search-${viewKey}`} className="sr-only">
            Buscar por negócio, pessoa, Instagram ou telefone
          </label>
          <input
            ref={searchRef}
            id={`search-${viewKey}`}
            type="search"
            value={filters.search}
            onChange={(e) => updateViewFilter(viewKey, { search: e.target.value })}
            placeholder="Buscar negócio, pessoa, @ ou telefone"
            className="h-10 w-full rounded-[6px] border border-brand-stone bg-brand-white pl-9 pr-3 text-[14px] text-brand-black placeholder:text-brand-muted/75 focus:border-brand-black focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!isClosed ? (
            <div>
              <label htmlFor={`filter-stage-${viewKey}`} className="sr-only">
                Filtrar por etapa
              </label>
              <select
                id={`filter-stage-${viewKey}`}
                value={filters.stage}
                onChange={(e) => updateViewFilter(viewKey, { stage: e.target.value })}
                className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
              >
                <option value="">Todas as etapas</option>
                {availableStages.map((st) => (
                  <option key={st} value={st}>
                    {st}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label htmlFor={`filter-closure-${viewKey}`} className="sr-only">
                Filtrar por tipo de encerramento
              </label>
              <select
                id={`filter-closure-${viewKey}`}
                value={filters.closureType || ''}
                onChange={(e) => updateViewFilter(viewKey, { closureType: e.target.value })}
                className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
              >
                <option value="">Todos os tipos</option>
                <option value={CLOSURE_TYPES.LOST}>Negociação perdida</option>
                <option value={CLOSURE_TYPES.COMPLETED_ENDED}>Relacionamento encerrado</option>
              </select>
            </div>
          )}

          {availableNiches.length > 0 ? (
            <div>
              <label htmlFor={`filter-niche-${viewKey}`} className="sr-only">
                Filtrar por nicho
              </label>
              <select
                id={`filter-niche-${viewKey}`}
                value={filters.niche}
                onChange={(e) => updateViewFilter(viewKey, { niche: e.target.value })}
                className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
              >
                <option value="">Todos os nichos</option>
                {availableNiches.map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {isProspection && availableChannels.length > 0 ? (
            <div>
              <label htmlFor={`filter-channel-${viewKey}`} className="sr-only">
                Filtrar por canal
              </label>
              <select
                id={`filter-channel-${viewKey}`}
                value={filters.channel}
                onChange={(e) => updateViewFilter(viewKey, { channel: e.target.value })}
                className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
              >
                <option value="">Todos os canais</option>
                {availableChannels.map((ch) => (
                  <option key={ch} value={ch}>
                    {ch}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          <div className="flex items-center gap-2">
            <div>
              <label htmlFor={`filter-date-${viewKey}`} className="sr-only">
                Filtrar por data de atividade ou prazo de retorno
              </label>
              <select
                id={`filter-date-${viewKey}`}
                value={filters.dateFilter || ''}
                onChange={(e) => {
                  const next = e.target.value;
                  updateViewFilter(viewKey, {
                    dateFilter: next,
                    customDate:
                      next === 'activity_custom' ? filters.customDate || todayYmd : '',
                  });
                }}
                className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
              >
                <option value="">Qualquer data</option>
                <optgroup label="Quando aconteceu">
                  <option value="activity_today">Atividade hoje</option>
                  <option value="activity_yesterday">Atividade ontem</option>
                  <option value="activity_7d">Últimos 7 dias</option>
                  <option value="activity_30d">Últimos 30 dias</option>
                  <option value="activity_custom">Escolher data...</option>
                </optgroup>
                {!isClosed ? (
                  <optgroup label="Prazo de retorno">
                    <option value="due_overdue">Atrasados</option>
                    <option value="due_today">Retorno hoje</option>
                    <option value="due_tomorrow">Retorno amanhã</option>
                    <option value="due_7d">Próximos 7 dias</option>
                    <option value="due_none">Sem data definida</option>
                  </optgroup>
                ) : null}
              </select>
            </div>

            {filters.dateFilter === 'activity_custom' ? (
              <div>
                <label htmlFor={`filter-custom-date-${viewKey}`} className="sr-only">
                  Selecionar data específica
                </label>
                <input
                  id={`filter-custom-date-${viewKey}`}
                  type="date"
                  value={filters.customDate || todayYmd}
                  onChange={(e) => updateViewFilter(viewKey, { customDate: e.target.value })}
                  className="h-10 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 tabular-nums text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                />
              </div>
            ) : null}
          </div>

          {hasActiveFilters ? (
            <Button size="sm" variant="ghost" onClick={() => resetViewFilters(viewKey)}>
              <X className="h-3.5 w-3.5" />
              <span>Limpar</span>
            </Button>
          ) : null}
        </div>
      </section>

      {/* Lista de contatos */}
      {filteredContacts.length === 0 ? (
        <section className="rounded-[8px] border border-brand-stone bg-brand-white px-6 py-9">
          <h2 className="font-heading text-[18px] font-bold text-brand-black">
            {hasActiveFilters ? 'Nenhum contato corresponde aos filtros.' : config.emptyTitle}
          </h2>
          <p className="mt-1.5 max-w-[54ch] text-[14px] text-brand-muted">
            {hasActiveFilters
              ? 'Ajuste a busca ou limpe os filtros para visualizar os contatos desta carteira.'
              : config.emptyBody}
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            {hasActiveFilters ? (
              <Button variant="secondary" onClick={() => resetViewFilters(viewKey)}>
                Limpar filtros
              </Button>
            ) : isProspection ? (
              <Button variant="primary" onClick={() => setQuickLeadOpen(true)}>
                <Plus className="h-4 w-4" strokeWidth={2} />
                <span>Cadastrar lead</span>
              </Button>
            ) : null}
          </div>
        </section>
      ) : (
        <div className="overflow-hidden rounded-[8px] border border-brand-stone bg-brand-white">
          {/* Layout Mobile: 2 linhas essenciais por item, sem rolagem horizontal */}
          <ul role="list" className="divide-y divide-brand-stone md:hidden">
            {filteredContacts.map((contact) => {
              const displayName = getContactDisplayName(contact);
              const dueInfo = describeDueDate(contact.nextActionDue, todayYmd);
              const isSelected = selectedContactId === contact.id;

              return (
                <li
                  key={contact.id}
                  className={`relative ${
                    isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white active:bg-[#FAF7F2]'
                  }`}
                >
                  {isSelected ? (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
                    />
                  ) : null}
                  <button
                    type="button"
                    onClick={(e) => openContact(contact.id, e.currentTarget)}
                    className="block w-full px-4 py-3.5 text-left cursor-pointer"
                  >
                    {isProspection ? (
                      <>
                        {/* Prospecção mobile: esquerda = nome + etapa atual; direita = data + próxima ação */}
                        <div className="flex items-baseline justify-between gap-3">
                          <span className="font-heading text-[15px] font-bold text-brand-black break-words min-w-0">
                            {displayName}
                          </span>
                          <span
                            className={`shrink-0 text-[12px] font-semibold tabular-nums ${
                              dueInfo.status === 'overdue'
                                ? 'text-status-error'
                                : dueInfo.status === 'today'
                                  ? 'text-brand-accent'
                                  : 'text-brand-muted'
                            }`}
                          >
                            {dueInfo.shortLabel}
                          </span>
                        </div>
                        <div className="mt-1 flex items-baseline justify-between gap-3">
                          <span className="shrink-0 text-[12px] font-medium text-brand-muted">
                            {contact.stage}
                          </span>
                          <span
                            className={`min-w-0 flex-1 text-right text-[13px] break-words line-clamp-2 ${
                              contact.nextAction ? 'text-brand-graphite' : 'text-brand-muted'
                            }`}
                          >
                            {contact.nextAction || 'Sem próxima ação'}
                          </span>
                        </div>
                      </>
                    ) : (
                      <>
                        {/* Linha 1: Negócio + etapa */}
                        <div className="flex items-baseline justify-between gap-2">
                          <span className="font-heading text-[15px] font-bold text-brand-black break-words min-w-0">
                            {displayName}
                          </span>
                          <span className="shrink-0 text-[12px] font-medium text-brand-muted">
                            {contact.stage}
                          </span>
                        </div>

                        {/* Linha 2: Próxima ação e prazo (ou motivo em encerrados) */}
                        {isClosed ? (
                          <div className="mt-1 flex items-baseline justify-between gap-2 text-[13px] text-brand-graphite">
                            <span className="min-w-0 break-words line-clamp-2">
                              {contact.closureReason || contact.closureNote || 'Sem motivo informado'}
                            </span>
                            {contact.doNotContact ? (
                              <span className="shrink-0 text-[11px] font-semibold text-status-error">
                                Não contatar
                              </span>
                            ) : null}
                          </div>
                        ) : (
                          <div className="mt-1 flex items-baseline justify-between gap-3 text-[13px]">
                            <span className="min-w-0 flex-1 text-brand-graphite break-words line-clamp-2">
                              {contact.nextAction ||
                                (isClients && contact.contractedService
                                  ? contact.contractedService
                                  : 'Sem próxima ação')}
                            </span>
                            <span
                              className={`shrink-0 text-[12px] font-medium tabular-nums ${
                                dueInfo.status === 'overdue'
                                  ? 'text-status-error'
                                  : dueInfo.status === 'today'
                                    ? 'text-brand-accent'
                                    : 'text-brand-muted'
                              }`}
                            >
                              {dueInfo.shortLabel}
                            </span>
                          </div>
                        )}
                      </>
                    )}
                  </button>
                </li>
              );
            })}
          </ul>

          {/* Layout Desktop: tabela limpa com colunas prioritárias */}
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left">
              <thead>
                <tr className="border-b border-brand-stone bg-brand-ivory/65 text-[11px] font-semibold uppercase tracking-[0.09em] text-brand-muted">
                  <th
                    className={`py-3 pl-5 pr-3 ${
                      isProspection && !selectedContactId ? 'w-[26%] xl:w-[23%]' : 'w-[27%]'
                    }`}
                  >
                    Negócio
                  </th>
                  {isClients ? (
                    <th className="py-3 px-3 w-[18%]">Serviço</th>
                  ) : null}
                  <th
                    className={`py-3 px-3 ${
                      isProspection && !selectedContactId ? 'w-[19%] xl:w-[16%]' : 'w-[19%]'
                    }`}
                  >
                    {isClosed ? 'Classificação' : 'Etapa'}
                  </th>
                  <th className="py-3 px-3">
                    {isClosed ? 'Motivo e observação' : 'Próxima ação'}
                  </th>
                  {!isClosed ? (
                    <th
                      className={`py-3 px-3 text-right pr-5 ${
                        isProspection && !selectedContactId ? 'w-[16%] xl:w-[12%]' : 'w-[16%]'
                      }`}
                    >
                      {isClients ? 'Prazo' : 'Retorno'}
                    </th>
                  ) : null}
                  {isProspection && !selectedContactId ? (
                    <>
                      <th className="hidden xl:table-cell py-3 px-3 w-[11%]">Nicho</th>
                      <th className="hidden xl:table-cell py-3 pl-3 pr-5 w-[9%]">Canal</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-stone text-[14px]">
                {filteredContacts.map((contact) => {
                  const displayName = getContactDisplayName(contact);
                  const secondaryName = getContactSecondaryName(contact);
                  const dueInfo = describeDueDate(contact.nextActionDue, todayYmd);
                  const isSelected = selectedContactId === contact.id;

                  return (
                    <tr
                      key={contact.id}
                      className={`group relative transition-colors ${
                        isSelected ? 'bg-[#EFE9DF]' : 'bg-brand-white hover:bg-[#FAF7F2]'
                      }`}
                    >
                      <td className="relative py-3.5 pl-5 pr-3 align-top">
                        {isSelected ? (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-[3px] bg-brand-accent"
                          />
                        ) : null}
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
                          {contact.doNotContact ? (
                            <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-semibold text-status-error">
                              <Ban className="h-3 w-3" />
                              <span>Não contatar</span>
                            </span>
                          ) : null}
                        </button>
                      </td>

                      {isClients ? (
                        <td className="py-3.5 px-3 align-top">
                          <span className="block text-[13px] font-medium text-brand-black break-words">
                            {contact.contractedService || 'Não informado'}
                          </span>
                          {contact.contractedValue !== null ? (
                            <span className="mt-0.5 block text-[12px] text-brand-muted tabular-nums">
                              {formatBRL(contact.contractedValue)}
                            </span>
                          ) : null}
                        </td>
                      ) : null}

                      <td className="py-3.5 px-3 align-top">
                        {isClosed ? (
                          <span className="text-[13px] font-medium text-brand-graphite">
                            {contact.closureType === CLOSURE_TYPES.COMPLETED_ENDED
                              ? 'Relacionamento encerrado'
                              : 'Negociação perdida'}
                          </span>
                        ) : (
                          <>
                            <label
                              htmlFor={`row-stage-${contact.id}`}
                              className="sr-only"
                            >
                              Etapa de {displayName}
                            </label>
                            <select
                              id={`row-stage-${contact.id}`}
                              value={contact.stage}
                              onChange={(e) => handleQuickStageChange(contact, e.target.value)}
                              className="h-8 w-full max-w-[168px] rounded-[5px] border border-brand-stone bg-brand-ivory/60 px-2 text-[13px] font-medium text-brand-black hover:border-brand-graphite focus:border-brand-black focus:outline-none"
                            >
                              {availableStages.map((st) => (
                                <option key={st} value={st}>
                                  {st}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </td>

                      <td className="py-3.5 px-3 align-top">
                        <button
                          type="button"
                          onClick={(e) => openContact(contact.id, e.currentTarget)}
                          className="block w-full text-left cursor-pointer rounded-[4px]"
                        >
                          {isClosed ? (
                            <>
                              <span className="block text-[13px] text-brand-black break-words">
                                {contact.closureReason || 'Motivo não informado'}
                              </span>
                              {contact.closureNote ? (
                                <span className="mt-0.5 block text-[12px] text-brand-muted line-clamp-2 break-words">
                                  {contact.closureNote}
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span
                              className={`block text-[13px] leading-snug break-words line-clamp-2 ${
                                contact.nextAction ? 'text-brand-graphite' : 'text-brand-muted'
                              }`}
                            >
                              {contact.nextAction || 'Sem próxima ação definida'}
                            </span>
                          )}
                        </button>
                      </td>

                      {!isClosed ? (
                        <td className="py-3.5 pl-3 pr-5 align-top text-right tabular-nums">
                          <span
                            className={`text-[12px] font-medium ${
                              dueInfo.status === 'overdue'
                                ? 'text-status-error'
                                : dueInfo.status === 'today'
                                  ? 'text-brand-accent'
                                  : dueInfo.status === 'none' && contact.nextAction
                                    ? 'text-status-warning'
                                    : 'text-brand-muted'
                            }`}
                          >
                            {dueInfo.status === 'none' && contact.nextAction
                              ? 'Sem prazo'
                              : dueInfo.shortLabel}
                          </span>
                        </td>
                      ) : null}

                      {isProspection && !selectedContactId ? (
                        <>
                          <td className="hidden xl:table-cell py-3.5 px-3 align-top text-[13px] text-brand-muted truncate">
                            {contact.niche || '-'}
                          </td>
                          <td className="hidden xl:table-cell py-3.5 pl-3 pr-5 align-top text-[13px] text-brand-muted truncate">
                            {contact.approachChannel || '-'}
                          </td>
                        </>
                      ) : null}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {!isClosed ? (
        <ManageStagesModal
          group={config.wallet}
          open={stagesModalOpen}
          onOpenChange={setStagesModalOpen}
        />
      ) : null}
    </div>
  );
}
