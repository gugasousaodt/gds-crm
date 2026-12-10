import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, BellOff, CheckCircle2, Send } from 'lucide-react';
import {
  getPushStatus,
  sendTestPushNotification,
  subscribeCurrentDevice,
  unsubscribeCurrentDevice,
} from '../../persistence/pushNotifications.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function NotificationsModal({ open, onOpenChange, onStatusChange }) {
  const { storageMode, showToast } = useCrm();
  const [status, setStatus] = useState({
    supported: true,
    permission: 'default',
    subscribed: false,
    devicesCount: 0,
  });
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState('');
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const loadStatus = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const next = await getPushStatus();
      setStatus(next);
      onStatusChange?.(next);
    } finally {
      setLoading(false);
    }
  }, [onStatusChange]);

  useEffect(() => {
    if (open) {
      setSuccessMsg('');
      setError('');
      loadStatus();
    }
  }, [open, loadStatus]);

  const handleEnable = async () => {
    setBusyAction('enable');
    setError('');
    setSuccessMsg('');
    try {
      const next = await subscribeCurrentDevice();
      setStatus(next);
      onStatusChange?.(next);
      setSuccessMsg('Notificações ativadas neste dispositivo.');
      showToast('Notificações ativadas neste dispositivo.', 'success');
    } catch (err) {
      setError(err?.message || 'Não foi possível ativar as notificações.');
    } finally {
      setBusyAction('');
    }
  };

  const handleDisable = async () => {
    setBusyAction('disable');
    setError('');
    setSuccessMsg('');
    try {
      const next = await unsubscribeCurrentDevice();
      setStatus(next);
      onStatusChange?.(next);
      setSuccessMsg('Notificações desativadas neste dispositivo.');
    } catch (err) {
      setError(err?.message || 'Não foi possível desativar as notificações.');
    } finally {
      setBusyAction('');
    }
  };

  const handleTest = async () => {
    setBusyAction('test');
    setError('');
    setSuccessMsg('');
    try {
      const res = await sendTestPushNotification();
      if (res.sent > 0) {
        setSuccessMsg(
          `Notificação de teste enviada para ${res.sent} ${
            res.sent === 1 ? 'dispositivo' : 'dispositivos'
          }.`
        );
      } else {
        setError('Nenhum dispositivo respondeu ao envio. Reative as notificações neste aparelho.');
      }
    } catch (err) {
      setError(err?.message || 'Não foi possível enviar a notificação de teste.');
    } finally {
      setBusyAction('');
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Notificações de follow-up"
      description="Receba lembretes automáticos no computador e no celular Android mesmo com o aplicativo fechado."
      maxWidthClass="max-w-[480px]"
    >
      <div className="space-y-4">
        {storageMode !== 'supabase' ? (
          <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/70 p-3.5 text-[13px] text-brand-graphite">
            As notificações automáticas em segundo plano exigem login na nuvem (Supabase).
          </div>
        ) : !status.supported ? (
          <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/70 p-3.5 text-[13px] text-brand-graphite">
            Este navegador não oferece suporte a notificações Web Push. Use Chrome ou Edge no
            computador ou no Android.
          </div>
        ) : (
          <>
            {/* Resumo do estado atual */}
            <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/55 p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] font-semibold text-brand-black">
                  Status neste dispositivo
                </span>
                <span
                  className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${
                    status.subscribed
                      ? 'text-status-success'
                      : status.permission === 'denied'
                        ? 'text-status-error'
                        : 'text-brand-muted'
                  }`}
                >
                  {status.subscribed ? (
                    <>
                      <Bell className="h-3.5 w-3.5" />
                      <span>Ativadas</span>
                    </>
                  ) : status.permission === 'denied' ? (
                    <>
                      <BellOff className="h-3.5 w-3.5" />
                      <span>Bloqueadas no navegador</span>
                    </>
                  ) : (
                    <>
                      <BellOff className="h-3.5 w-3.5" />
                      <span>Desativadas</span>
                    </>
                  )}
                </span>
              </div>

              <p className="text-[13px] text-brand-graphite">
                Disparo automático diário às <strong>09:00</strong> e às <strong>14:00</strong>{' '}
                (horário de Brasília) sempre que houver retornos atrasados ou agendados para hoje.
                Contatos encerrados ou marcados como &ldquo;Não contatar&rdquo; ficam de fora.
              </p>

              {status.devicesCount > 0 ? (
                <p className="text-[12px] text-brand-muted tabular-nums">
                  {status.devicesCount}{' '}
                  {status.devicesCount === 1
                    ? 'dispositivo conectado nesta conta'
                    : 'dispositivos conectados nesta conta'}{' '}
                  (ative separadamente no computador e no celular).
                </p>
              ) : null}
            </div>

            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
              >
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {successMsg ? (
              <div
                role="status"
                className="flex items-start gap-2 rounded-[6px] border border-[#B7DFC7] bg-[#ECF6F0] px-3 py-2.5 text-[13px] text-status-success"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-brand-stone pt-4">
              {status.subscribed ? (
                <>
                  <Button
                    variant="secondary"
                    onClick={handleTest}
                    disabled={loading || Boolean(busyAction)}
                  >
                    <Send className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>
                      {busyAction === 'test' ? 'Enviando...' : 'Enviar notificação de teste'}
                    </span>
                  </Button>
                  <Button
                    variant="ghost"
                    onClick={handleDisable}
                    disabled={loading || Boolean(busyAction)}
                  >
                    {busyAction === 'disable' ? 'Desativando...' : 'Desativar neste aparelho'}
                  </Button>
                </>
              ) : (
                <Button
                  variant="primary"
                  onClick={handleEnable}
                  disabled={loading || Boolean(busyAction) || status.permission === 'denied'}
                  className="w-full sm:w-auto"
                >
                  <Bell className="h-4 w-4" strokeWidth={1.75} />
                  <span>
                    {busyAction === 'enable'
                      ? 'Ativando...'
                      : 'Ativar notificações neste dispositivo'}
                  </span>
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </ModalDialog>
  );
}
