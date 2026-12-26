import { useEffect, useState } from 'react';
import { CrmProvider, useCrm } from './context/CrmContext.jsx';
import { isSupabaseConfigured, supabase } from './persistence/supabaseClient.js';
import { AuthGate } from './components/auth/AuthGate.jsx';
import { AppShell } from './components/layout/AppShell.jsx';
import { ContactDrawer } from './components/drawer/ContactDrawer.jsx';
import { QuickLeadModal } from './components/modals/QuickLeadModal.jsx';
import { ToastBanner } from './components/ui/Toast.jsx';
import { Button } from './components/ui/Button.jsx';
import { TodayView } from './views/TodayView.jsx';
import { TriageView } from './views/TriageView.jsx';
import { PipelineView } from './views/PipelineView.jsx';
import { IndicatorsView } from './views/IndicatorsView.jsx';
import { FinanceView } from './views/FinanceView.jsx';
import { MessagesView } from './views/MessagesView.jsx';
import { BackupView } from './views/BackupView.jsx';

function CrmContent() {
  const { activeView, loading, loadError, refreshAll, storageMode } = useCrm();

  if (loading) {
    return (
      <div className="py-16 text-center text-[14px] text-brand-muted">
        {storageMode === 'supabase'
          ? 'Carregando dados do GDS CRM na nuvem...'
          : 'Carregando base local do GDS CRM...'}
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-[8px] border border-[#E6B8B4] bg-[#FCECEB] p-6 text-status-error space-y-3">
        <h1 className="font-heading text-[20px] font-bold">
          Não foi possível abrir os dados do CRM
        </h1>
        <p className="text-[14px]">{loadError}</p>
        <Button variant="secondary" onClick={() => refreshAll()}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  switch (activeView) {
    case 'triagem':
      return <TriageView />;
    case 'prospeccao':
      return <PipelineView viewKey="prospeccao" />;
    case 'clientes':
      return <PipelineView viewKey="clientes" />;
    case 'encerrados':
      return <PipelineView viewKey="encerrados" />;
    case 'indicadores':
      return <IndicatorsView />;
    case 'financeiro':
      return <FinanceView />;
    case 'mensagens':
      return <MessagesView />;
    case 'backup':
      return <BackupView />;
    case 'hoje':
    default:
      return <TodayView />;
  }
}

export function App() {
  const [session, setSession] = useState(null);
  const [authChecked, setAuthChecked] = useState(!isSupabaseConfigured);
  const [useLocalFallback, setUseLocalFallback] = useState(false);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) return;

    let mounted = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session || null);
      setAuthChecked(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession || null);
      if (nextSession) {
        setUseLocalFallback(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
  };

  if (isSupabaseConfigured && !authChecked) {
    return (
      <div className="min-h-dvh bg-brand-ivory flex items-center justify-center text-[14px] text-brand-muted">
        Verificando sessão...
      </div>
    );
  }

  if (isSupabaseConfigured && !session && !useLocalFallback) {
    return <AuthGate onUseLocalOnly={() => setUseLocalFallback(true)} />;
  }

  const storageMode = isSupabaseConfigured && session ? 'supabase' : 'local';

  return (
    <CrmProvider
      key={`${storageMode}_${session?.user?.id || 'local'}`}
      storageMode={storageMode}
      authUser={session?.user || null}
      onSignOut={storageMode === 'supabase' ? handleSignOut : null}
      onRequestCloudLogin={
        isSupabaseConfigured && !session ? () => setUseLocalFallback(false) : null
      }
    >
      <AppShell>
        <CrmContent />
      </AppShell>
      <ContactDrawer />
      <QuickLeadModal />
      <ToastBanner />
    </CrmProvider>
  );
}

export default App;
