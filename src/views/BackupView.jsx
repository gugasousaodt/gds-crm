import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, Download, HardDrive, Upload } from 'lucide-react';
import { createBackupPayload } from '../domain/backup.js';
import { formatEventTimestamp } from '../domain/dates.js';
import { crmRepository } from '../persistence/repository.js';
import { useCrm } from '../context/CrmContext.jsx';
import { Button } from '../components/ui/Button.jsx';
import { ModalDialog } from '../components/ui/Dialog.jsx';

export function BackupView() {
  const {
    storageMode,
    authUser,
    contacts,
    events,
    customStages,
    meta,
    exportBackupJson,
    restoreBackupData,
  } = useCrm();
  const [exporting, setExporting] = useState(false);
  const [restoring, setRestoring] = useState(false);
  const [validationErrors, setValidationErrors] = useState([]);
  const [pendingRestore, setPendingRestore] = useState(null);
  const [pendingFileName, setPendingFileName] = useState('');
  const [restoreDoneMessage, setRestoreDoneMessage] = useState('');
  const [localSnapshotCount, setLocalSnapshotCount] = useState(0);
  const fileInputRef = useRef(null);

  useEffect(() => {
    if (storageMode !== 'supabase') {
      setLocalSnapshotCount(0);
      return;
    }
    crmRepository
      .loadAll()
      .then((localState) => {
        setLocalSnapshotCount(localState?.contacts?.length || 0);
      })
      .catch(() => {
        setLocalSnapshotCount(0);
      });
  }, [storageMode]);

  const handleImportFromLocalBrowser = async () => {
    setValidationErrors([]);
    setRestoreDoneMessage('');
    try {
      const localState = await crmRepository.loadAll();
      const payload = createBackupPayload(localState);
      const result = crmRepository.validateBackupText(JSON.stringify(payload));
      if (!result.ok) {
        setValidationErrors(result.errors);
        return;
      }
      setPendingFileName('Dados locais deste navegador (IndexedDB)');
      setPendingRestore(result);
    } catch {
      setValidationErrors(['Não foi possível ler os dados locais do navegador.']);
    }
  };

  const customStagesCount = Object.values(customStages || {}).reduce(
    (sum, arr) => sum + (Array.isArray(arr) ? arr.length : 0),
    0
  );

  const handleExport = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      await exportBackupJson();
    } finally {
      setExporting(false);
    }
  };

  const handleFileSelected = async (event) => {
    const file = event.target.files?.[0];
    // Permite reenviar o mesmo arquivo se o usuário corrigir ou tentar de novo
    event.target.value = '';
    if (!file) return;

    setValidationErrors([]);
    setRestoreDoneMessage('');

    try {
      const rawText = await file.text();
      const result = crmRepository.validateBackupText(rawText);
      if (!result.ok) {
        setPendingRestore(null);
        setValidationErrors(result.errors);
        return;
      }
      setPendingFileName(file.name);
      setPendingRestore(result);
    } catch {
      setPendingRestore(null);
      setValidationErrors(['Não foi possível ler o arquivo selecionado.']);
    }
  };

  const handleConfirmRestore = async () => {
    if (!pendingRestore || restoring) return;
    setRestoring(true);
    setValidationErrors([]);
    try {
      await restoreBackupData(pendingRestore.data);
      setRestoreDoneMessage(
        `Restauração concluída: ${pendingRestore.summary.contactsCount} contatos e ${pendingRestore.summary.eventsCount} registros de histórico importados.`
      );
      setPendingRestore(null);
      setPendingFileName('');
    } catch (err) {
      setValidationErrors([
        err?.message || 'Erro ao restaurar backup. A base original foi preservada.',
      ]);
      setPendingRestore(null);
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabeçalho */}
      <header className="border-b border-brand-stone pb-5">
        <h1 className="page-title">Backup</h1>
        <p className="mt-1.5 max-w-[66ch] text-[14px] text-brand-muted">
          Exporte seus dados em JSON versionado ou restaure um arquivo anterior, incluindo backups
          do formato legado (versão 1).
        </p>
      </header>

      {/* Aviso sobre persistência (Supabase ou local) */}
      <section className="rounded-[8px] border border-brand-stone bg-brand-white p-5">
        <div className="flex items-start gap-3">
          {storageMode === 'supabase' ? (
            <Cloud
              className="mt-0.5 h-5 w-5 shrink-0 text-status-success"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : (
            <HardDrive
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-accent"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          )}
          <div className="space-y-1">
            <h2 className="font-heading text-[16px] font-bold text-brand-black">
              {storageMode === 'supabase'
                ? 'Sincronizado na nuvem (Supabase / PostgreSQL)'
                : 'Armazenamento local neste navegador'}
            </h2>
            <p className="text-[14px] text-brand-graphite">
              {storageMode === 'supabase'
                ? `Os dados desta conta (${authUser?.email || 'autenticada'}) são salvos no banco PostgreSQL do Supabase com isolamento por usuário (RLS). Você continua podendo exportar e restaurar backups em JSON a qualquer momento.`
                : 'Os dados do GDS CRM ficam salvos exclusivamente neste navegador e neste perfil de usuário (IndexedDB), sem servidor externo ou login. Limpar os dados do navegador ou trocar de dispositivo exige um arquivo de backup para manter o histórico.'}
            </p>
            {storageMode === 'supabase' && localSnapshotCount > 0 ? (
              <div className="pt-2 flex flex-wrap items-center gap-3">
                <span className="text-[13px] text-brand-muted">
                  Encontramos {localSnapshotCount}{' '}
                  {localSnapshotCount === 1 ? 'contato salvo' : 'contatos salvos'} localmente neste
                  navegador.
                </span>
                <Button size="sm" variant="secondary" onClick={handleImportFromLocalBrowser}>
                  <Upload className="h-3.5 w-3.5" />
                  <span>Importar dados locais para a nuvem</span>
                </Button>
              </div>
            ) : null}
          </div>
        </div>

        {/* Resumo da base atual */}
        <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-brand-stone pt-4 sm:grid-cols-4">
          <div>
            <dt className="text-[12px] text-brand-muted">Contatos</dt>
            <dd className="mt-0.5 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
              {contacts.length}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-brand-muted">Eventos no histórico</dt>
            <dd className="mt-0.5 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
              {events.length}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-brand-muted">Etapas personalizadas</dt>
            <dd className="mt-0.5 font-heading text-[22px] font-extrabold text-brand-black tabular-nums">
              {customStagesCount}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-brand-muted">Última exportação</dt>
            <dd className="mt-1 text-[13px] font-medium text-brand-black tabular-nums">
              {meta?.lastBackupAt ? formatEventTimestamp(meta.lastBackupAt) : 'Ainda não exportado'}
            </dd>
          </div>
        </dl>
      </section>

      {/* Ações de exportar e restaurar */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="flex flex-col justify-between rounded-[8px] border border-brand-stone bg-brand-white p-5">
          <div>
            <span className="editorial-label text-[11px] text-brand-muted">Exportação</span>
            <h2 className="mt-1.5 font-heading text-[18px] font-bold text-brand-black">
              Exportar base completa (JSON)
            </h2>
            <p className="mt-1.5 text-[14px] text-brand-graphite">
              Gera um arquivo JSON versão 2 contendo todos os contatos, eventos comerciais,
              histórico legado, etapas personalizadas e preferências.
            </p>
          </div>
          <div className="mt-5">
            <Button variant="primary" onClick={handleExport} disabled={exporting}>
              <Download className="h-4 w-4" strokeWidth={1.75} />
              <span>{exporting ? 'Gerando arquivo...' : 'Exportar backup JSON'}</span>
            </Button>
          </div>
        </section>

        <section className="flex flex-col justify-between rounded-[8px] border border-brand-stone bg-brand-white p-5">
          <div>
            <span className="editorial-label text-[11px] text-brand-muted">Restauração</span>
            <h2 className="mt-1.5 font-heading text-[18px] font-bold text-brand-black">
              Restaurar de um arquivo JSON
            </h2>
            <p className="mt-1.5 text-[14px] text-brand-graphite">
              Aceita backups atuais (versão 2) e do GDS CRM anterior (versão 1). O arquivo inteiro é
              validado antes de qualquer alteração na base atual.
            </p>
          </div>
          <div className="mt-5">
            <input
              ref={fileInputRef}
              id="backup-file-input"
              type="file"
              accept=".json,application/json"
              onChange={handleFileSelected}
              className="sr-only"
            />
            <Button
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
              disabled={restoring}
            >
              <Upload className="h-4 w-4" strokeWidth={1.75} />
              <span>Selecionar arquivo JSON</span>
            </Button>
          </div>
        </section>
      </div>

      {/* Feedback de sucesso */}
      {restoreDoneMessage ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-[6px] border border-[#B7DFC7] bg-[#ECF6F0] px-4 py-3 text-[14px] text-status-success"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{restoreDoneMessage}</span>
        </div>
      ) : null}

      {/* Erros de validação (base preservada) */}
      {validationErrors.length > 0 ? (
        <div
          role="alert"
          className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] p-4 text-[13px] text-status-error"
        >
          <div className="flex items-start gap-2 font-semibold">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>O backup não pôde ser aplicado. Seus dados atuais foram preservados intactos.</span>
          </div>
          <ul className="mt-2 list-disc space-y-1 pl-6">
            {validationErrors.slice(0, 8).map((err, i) => (
              <li key={i}>{err}</li>
            ))}
            {validationErrors.length > 8 ? (
              <li>E mais {validationErrors.length - 8} erros de validação encontrados.</li>
            ) : null}
          </ul>
        </div>
      ) : null}

      {/* Diálogo de confirmação antes de restaurar */}
      <ModalDialog
        open={Boolean(pendingRestore)}
        onOpenChange={(open) => {
          if (!open && !restoring) {
            setPendingRestore(null);
            setPendingFileName('');
          }
        }}
        title="Confirmar restauração de backup"
        description={
          pendingFileName
            ? `Arquivo validado: ${pendingFileName} (formato versão ${pendingRestore?.formatVersion}).`
            : 'Revise os quantitativos antes de substituir a base atual.'
        }
        maxWidthClass="max-w-[540px]"
      >
        {pendingRestore ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3.5">
                <span className="editorial-label text-[11px] text-brand-muted">Base atual</span>
                <p className="mt-1.5 text-[15px] font-bold text-brand-black tabular-nums">
                  {contacts.length} {contacts.length === 1 ? 'contato' : 'contatos'}
                </p>
                <p className="text-[13px] text-brand-muted tabular-nums">
                  {events.length} {events.length === 1 ? 'evento' : 'eventos'} no histórico
                </p>
              </div>

              <div className="rounded-[6px] border border-brand-black bg-brand-white p-3.5">
                <span className="editorial-label text-[11px] text-brand-accent">
                  Arquivo a importar (v{pendingRestore.formatVersion})
                </span>
                <p className="mt-1.5 text-[15px] font-bold text-brand-black tabular-nums">
                  {pendingRestore.summary.contactsCount}{' '}
                  {pendingRestore.summary.contactsCount === 1 ? 'contato' : 'contatos'}
                </p>
                <p className="text-[13px] text-brand-muted tabular-nums">
                  {pendingRestore.summary.eventsCount}{' '}
                  {pendingRestore.summary.eventsCount === 1 ? 'evento' : 'eventos'}
                  {pendingRestore.summary.customStagesCount > 0
                    ? ` · ${pendingRestore.summary.customStagesCount} etapas personalizadas`
                    : ''}
                </p>
              </div>
            </div>

            {pendingRestore.formatVersion === 1 ? (
              <p className="rounded-[6px] border border-brand-stone bg-brand-ivory/50 px-3.5 py-2.5 text-[13px] text-brand-graphite">
                Backup legado detectado: IDs, texto original do contato, etapas personalizadas,
                datas e linhas de histórico serão preservados. Linhas de histórico sem data comprovada
                aparecerão como texto na ficha e ficarão fora dos indicadores por período.
              </p>
            ) : null}

            {contacts.length > 0 ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-brand-stone px-3.5 py-2.5 text-[13px]">
                <span className="text-brand-graphite">
                  Recomendado: salve uma cópia da base atual antes de substituir.
                </span>
                <Button size="sm" variant="secondary" onClick={handleExport} disabled={exporting}>
                  <Download className="h-3.5 w-3.5" />
                  <span>Exportar base atual</span>
                </Button>
              </div>
            ) : null}

            <div className="flex flex-wrap justify-end gap-2 border-t border-brand-stone pt-4">
              <Button
                variant="ghost"
                onClick={() => {
                  setPendingRestore(null);
                  setPendingFileName('');
                }}
                disabled={restoring}
              >
                Cancelar
              </Button>
              <Button variant="accent" onClick={handleConfirmRestore} disabled={restoring}>
                {restoring ? 'Restaurando...' : 'Substituir base e restaurar'}
              </Button>
            </div>
          </div>
        ) : null}
      </ModalDialog>
    </div>
  );
}
