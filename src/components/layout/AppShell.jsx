import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  BarChart3,
  Bell,
  Briefcase,
  CalendarClock,
  Cloud,
  Compass,
  DatabaseBackup,
  Download,
  Inbox,
  LogOut,
  Menu,
  MessageSquareText,
  Plus,
  Wallet,
  X,
} from 'lucide-react';
import { NAV_ITEMS, WALLETS } from '../../domain/constants.js';
import { getTodayQueues } from '../../domain/contacts.js';
import { getPushStatus } from '../../persistence/pushNotifications.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { NotificationsModal } from '../modals/NotificationsModal.jsx';

const ICONS = {
  hoje: CalendarClock,
  triagem: Inbox,
  prospeccao: Compass,
  clientes: Briefcase,
  encerrados: Archive,
  indicadores: BarChart3,
  financeiro: Wallet,
  mensagens: MessageSquareText,
  backup: DatabaseBackup,
};

const VIEW_BREADCRUMBS = {
  hoje: { group: 'Operação', label: 'Hoje' },
  triagem: { group: 'Operação', label: 'Triagem' },
  prospeccao: { group: 'Operação', label: 'Prospecção' },
  clientes: { group: 'Operação', label: 'Clientes' },
  encerrados: { group: 'Operação', label: 'Encerrados' },
  indicadores: { group: 'Gestão', label: 'Indicadores' },
  financeiro: { group: 'Gestão', label: 'Financeiro' },
  mensagens: { group: 'Gestão', label: 'Mensagens' },
  backup: { group: 'Gestão', label: 'Backup' },
};

function formatCompactToday() {
  const formatted = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
  }).format(new Date());
  return formatted.charAt(0).toUpperCase() + formatted.slice(1);
}

function BrandHeader() {
  return (
    <div className="flex h-16 shrink-0 items-center justify-between gap-2 px-5 border-b border-brand-dark-border">
      <div className="flex items-baseline gap-1.5 select-none">
        <span className="font-heading text-[18px] font-extrabold tracking-[-0.04em] text-brand-ivory">
          GDS
        </span>
        <span
          aria-hidden="true"
          className="inline-block h-1.5 w-1.5 bg-brand-accent translate-y-[-1px]"
        />
        <span className="font-sans text-[14px] font-normal tracking-[-0.01em] text-brand-stone">
          Digital
        </span>
      </div>
      <span className="editorial-label text-[10px] text-brand-muted-dark border border-brand-dark-border rounded-[4px] px-1.5 py-0.5 leading-none">
        CRM
      </span>
    </div>
  );
}

function SidebarNav({ activeView, onSelectView, counts }) {
  const renderGroup = (items, label) => (
    <div className="px-3">
      {label ? (
        <div className="px-2.5 pb-1.5 pt-4 editorial-label text-[11px] text-brand-muted-dark">
          {label}
        </div>
      ) : null}
      <ul className="space-y-0.5" role="list">
        {items.map((item) => {
          const Icon = ICONS[item.id];
          const isActive = activeView === item.id;
          const badgeCount = counts[item.id];

          return (
            <li key={item.id}>
              <button
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={isActive ? 'page' : undefined}
                className={`group relative flex w-full items-center justify-between gap-2.5 rounded-[6px] px-3 py-2.5 text-[14px] transition-colors duration-150 cursor-pointer ${
                  isActive
                    ? 'bg-brand-graphite text-brand-ivory font-semibold'
                    : 'text-brand-stone/85 hover:bg-brand-graphite/60 hover:text-brand-ivory font-normal'
                }`}
              >
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r-[2px] bg-brand-accent"
                  />
                ) : null}
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-[17px] w-[17px] shrink-0 ${
                      isActive
                        ? 'text-brand-ivory'
                        : 'text-brand-muted-dark group-hover:text-brand-ivory'
                    }`}
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {typeof badgeCount === 'number' && badgeCount > 0 ? (
                  <span
                    className={`tabular-nums text-[12px] ${
                      isActive ? 'text-brand-ivory/90' : 'text-brand-muted-dark'
                    }`}
                  >
                    {badgeCount}
                  </span>
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );

  return (
    <nav aria-label="Navegação principal" className="flex-1 overflow-y-auto py-3">
      {renderGroup(NAV_ITEMS.PRIMARY, '')}
      <div className="my-3 mx-5 border-t border-brand-dark-border" />
      {renderGroup(NAV_ITEMS.SECONDARY, 'Gestão')}
    </nav>
  );
}

export function AppShell({ children }) {
  const {
    activeView,
    setActiveView,
    contacts,
    setQuickLeadOpen,
    selectedContactId,
    storageMode,
    authUser,
    onSignOut,
    onRequestCloudLogin,
  } = useCrm();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [installPromptEvent, setInstallPromptEvent] = useState(null);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [pushSubscribed, setPushSubscribed] = useState(false);

  useEffect(() => {
    if (storageMode !== 'supabase') {
      setPushSubscribed(false);
      return;
    }
    getPushStatus()
      .then((st) => setPushSubscribed(Boolean(st.subscribed)))
      .catch(() => {});
  }, [storageMode]);

  useEffect(() => {
    const handleBeforeInstall = (event) => {
      event.preventDefault();
      setInstallPromptEvent(event);
    };
    const handleInstalled = () => {
      setInstallPromptEvent(null);
    };
    window.addEventListener('beforeinstallprompt', handleBeforeInstall);
    window.addEventListener('appinstalled', handleInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstall);
      window.removeEventListener('appinstalled', handleInstalled);
    };
  }, []);

  const handleInstallApp = async () => {
    if (!installPromptEvent) return;
    await installPromptEvent.prompt();
    try {
      const choice = await installPromptEvent.userChoice;
      if (choice?.outcome === 'accepted') {
        setInstallPromptEvent(null);
      }
    } catch {
      // ignora se o navegador fechar o prompt
    }
  };

  const counts = useMemo(() => {
    const queues = getTodayQueues(contacts);
    return {
      hoje: queues.overdue.length + queues.dueToday.length,
      triagem: contacts.filter((c) => c.group === WALLETS.TRIAGE).length,
      prospeccao: contacts.filter((c) => c.group === WALLETS.PROSPECTION).length,
      clientes: contacts.filter((c) => c.group === WALLETS.CLIENTS).length,
      encerrados: contacts.filter((c) => c.group === WALLETS.CLOSED).length,
    };
  }, [contacts]);

  // Atalhos de teclado previsíveis (apenas fora de campos de texto e modais)
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      // Se um modal Radix está aberto, não disparar atalhos globais
      if (document.querySelector('[role="dialog"]')) return;

      const navMap = {
        1: 'hoje',
        2: 'triagem',
        3: 'prospeccao',
        4: 'clientes',
        5: 'encerrados',
        6: 'indicadores',
        7: 'financeiro',
        8: 'mensagens',
        9: 'backup',
      };
      if (navMap[event.key]) {
        event.preventDefault();
        setActiveView(navMap[event.key]);
        return;
      }
      if (event.key === 'n' || event.key === 'N') {
        event.preventDefault();
        setQuickLeadOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [setActiveView, setQuickLeadOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onEsc = (e) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [mobileMenuOpen]);

  const handleSelectView = (viewId) => {
    setActiveView(viewId);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-dvh bg-brand-ivory text-brand-black flex flex-col lg:flex-row">
      {/* Barra superior compacta no mobile e tablet estreito */}
      <header className="dark-surface sticky top-0 z-[40] flex h-14 items-center justify-between border-b border-brand-dark-border bg-brand-black px-4 text-brand-ivory lg:hidden">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Abrir menu de navegação"
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] text-brand-ivory hover:bg-brand-graphite cursor-pointer"
          >
            <Menu className="h-5 w-5" strokeWidth={1.75} />
          </button>
          <div className="flex items-baseline gap-1.5 min-w-0">
            <span className="font-heading text-[16px] font-extrabold tracking-[-0.04em] text-brand-ivory">
              GDS
            </span>
            <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-brand-accent" />
            <span className="text-[13px] text-brand-stone truncate">Digital</span>
            <span className="ml-1 text-[10px] uppercase tracking-[0.1em] text-brand-muted-dark">
              CRM
            </span>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {storageMode === 'supabase' ? (
            <button
              type="button"
              onClick={() => setNotificationsOpen(true)}
              aria-label="Notificações de follow-up"
              title="Notificações de follow-up"
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-[6px] text-brand-stone hover:bg-brand-graphite hover:text-brand-ivory cursor-pointer"
            >
              <Bell className="h-[18px] w-[18px]" strokeWidth={1.75} />
              {pushSubscribed ? (
                <span
                  aria-hidden="true"
                  className="absolute right-2 top-2 h-1.5 w-1.5 rounded-full bg-[#5CC28B]"
                />
              ) : null}
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setQuickLeadOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-[6px] bg-brand-ivory px-3 text-[13px] font-semibold text-brand-black hover:bg-brand-stone cursor-pointer"
          >
            <Plus className="h-4 w-4" strokeWidth={2} />
            <span>Novo lead</span>
          </button>
        </div>
      </header>

      {/* Menu móvel */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-[90] flex lg:hidden">
          <div
            className="fixed inset-0 bg-brand-black/55 animate-gds-fade"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="dark-surface relative z-[95] flex w-[264px] max-w-[82vw] flex-col bg-brand-black text-brand-ivory shadow-[0_12px_36px_rgba(0,0,0,0.3)]">
            <div className="flex items-center justify-between border-b border-brand-dark-border px-4 py-3.5">
              <div className="flex items-baseline gap-1.5">
                <span className="font-heading text-[17px] font-extrabold tracking-[-0.04em] text-brand-ivory">
                  GDS
                </span>
                <span aria-hidden="true" className="inline-block h-1.5 w-1.5 bg-brand-accent" />
                <span className="text-[13px] text-brand-stone">Digital CRM</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Fechar menu"
                className="inline-flex h-10 w-10 items-center justify-center rounded-[6px] text-brand-muted-dark hover:bg-brand-graphite hover:text-brand-ivory cursor-pointer"
              >
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <SidebarNav
              activeView={activeView}
              onSelectView={handleSelectView}
              counts={counts}
            />
            {installPromptEvent ? (
              <div className="border-t border-brand-dark-border px-4 py-3 text-[13px]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleInstallApp();
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-[6px] border border-brand-dark-border bg-brand-graphite px-3 py-2 text-brand-ivory font-medium hover:bg-brand-accent hover:border-brand-accent transition-colors cursor-pointer"
                >
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  <span>Instalar aplicativo</span>
                </button>
              </div>
            ) : null}
            {storageMode === 'supabase' && authUser ? (
              <div className="border-t border-brand-dark-border px-4 py-3 text-[12px] text-brand-muted-dark space-y-2">
                <div className="flex items-center gap-1.5 text-brand-stone truncate">
                  <Cloud className="h-3.5 w-3.5 shrink-0 text-[#5CC28B]" strokeWidth={1.75} />
                  <span className="truncate">{authUser.email}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onSignOut?.();
                  }}
                  className="inline-flex items-center gap-1.5 text-brand-stone hover:text-brand-ivory cursor-pointer"
                >
                  <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Sair da conta</span>
                </button>
              </div>
            ) : onRequestCloudLogin ? (
              <div className="border-t border-brand-dark-border px-4 py-3 text-[12px]">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onRequestCloudLogin();
                  }}
                  className="inline-flex items-center gap-1.5 text-brand-stone hover:text-brand-ivory cursor-pointer"
                >
                  <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Entrar na nuvem (Supabase)</span>
                </button>
              </div>
            ) : null}
          </aside>
        </div>
      ) : null}

      {/* Barra lateral fixa desktop (228px) */}
      <aside className="dark-surface hidden lg:flex lg:fixed lg:inset-y-0 lg:left-0 lg:w-[228px] lg:flex-col bg-brand-black text-brand-ivory border-r border-brand-dark-border">
        <BrandHeader />
        <SidebarNav activeView={activeView} onSelectView={handleSelectView} counts={counts} />
        <div className="border-t border-brand-dark-border px-5 py-3.5 text-[12px] text-brand-muted-dark space-y-2.5">
          {installPromptEvent ? (
            <div className="border-b border-brand-dark-border pb-2.5">
              <button
                type="button"
                onClick={handleInstallApp}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-[6px] border border-brand-dark-border bg-brand-graphite px-2.5 py-2 text-[12px] font-medium text-brand-ivory hover:bg-brand-accent hover:border-brand-accent transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Instalar aplicativo</span>
              </button>
            </div>
          ) : null}
          {storageMode === 'supabase' && authUser ? (
            <div className="border-b border-brand-dark-border pb-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-brand-stone" title={authUser.email}>
                <Cloud className="h-3.5 w-3.5 shrink-0 text-[#5CC28B]" strokeWidth={1.75} />
                <span className="truncate">{authUser.email}</span>
              </div>
              <button
                type="button"
                onClick={() => onSignOut?.()}
                className="inline-flex items-center gap-1.5 text-[12px] text-brand-muted-dark hover:text-brand-ivory cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Sair</span>
              </button>
            </div>
          ) : onRequestCloudLogin ? (
            <div className="border-b border-brand-dark-border pb-2.5">
              <button
                type="button"
                onClick={onRequestCloudLogin}
                className="inline-flex items-center gap-1.5 text-[12px] text-brand-stone hover:text-brand-ivory cursor-pointer"
              >
                <Cloud className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>Entrar na nuvem</span>
              </button>
            </div>
          ) : null}
          <div>
            <div className="flex items-center justify-between">
              <span>Novo lead</span>
              <kbd className="rounded-[4px] border border-brand-dark-border px-1.5 py-0.5 text-[11px] font-medium text-brand-stone">
                N
              </kbd>
            </div>
            <div className="mt-1.5 flex items-center justify-between">
              <span>Navegar telas</span>
              <kbd className="rounded-[4px] border border-brand-dark-border px-1.5 py-0.5 text-[11px] font-medium text-brand-stone">
                1 a 7
              </kbd>
            </div>
          </div>
        </div>
      </aside>

      {/* Área principal */}
      <main
        className={`flex-1 min-w-0 lg:pl-[228px] transition-[padding] duration-200 ${
          selectedContactId ? 'min-[1360px]:pr-[488px]' : ''
        }`}
      >
        {/* Barra superior editorial desktop (64px) alinhada à divisória de GDS Digital */}
        <div className="hidden lg:flex sticky top-0 z-[30] h-16 items-center justify-between border-b border-brand-stone bg-brand-ivory px-8">
          <div className="flex items-center gap-2 editorial-label text-[11px] min-w-0">
            <span className="text-brand-muted">
              {(VIEW_BREADCRUMBS[activeView] || VIEW_BREADCRUMBS.hoje).group}
            </span>
            <span className="text-brand-stone" aria-hidden="true">
              /
            </span>
            <span className="text-brand-black font-semibold">
              {(VIEW_BREADCRUMBS[activeView] || VIEW_BREADCRUMBS.hoje).label}
            </span>
          </div>

          <div className="flex items-center gap-4 text-[12px] text-brand-muted tabular-nums">
            <span>{formatCompactToday()}</span>
            <span className="h-3.5 w-px bg-brand-stone" aria-hidden="true" />
            <span className="inline-flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className={`h-1.5 w-1.5 rounded-full ${
                  storageMode === 'supabase' ? 'bg-status-success' : 'bg-brand-muted'
                }`}
              />
              <span>{storageMode === 'supabase' ? 'Sincronizado' : 'Modo local'}</span>
            </span>
            {storageMode === 'supabase' ? (
              <>
                <span className="h-3.5 w-px bg-brand-stone" aria-hidden="true" />
                <button
                  type="button"
                  onClick={() => setNotificationsOpen(true)}
                  aria-label="Notificações de follow-up"
                  title="Configurar notificações de follow-up"
                  className="relative inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[12px] font-medium text-brand-graphite hover:border-brand-black hover:text-brand-black transition-colors cursor-pointer"
                >
                  <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>Lembretes</span>
                  {pushSubscribed ? (
                    <span
                      aria-hidden="true"
                      className="h-1.5 w-1.5 rounded-full bg-status-success"
                    />
                  ) : null}
                </button>
              </>
            ) : null}
          </div>
        </div>

        <div className="mx-auto w-full max-w-[1160px] px-4 py-6 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </div>
      </main>

      <NotificationsModal
        open={notificationsOpen}
        onOpenChange={setNotificationsOpen}
        onStatusChange={(next) => setPushSubscribed(Boolean(next?.subscribed))}
      />
    </div>
  );
}
