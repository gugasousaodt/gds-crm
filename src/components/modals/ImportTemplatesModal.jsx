import { useMemo, useRef, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { normalizeMatrixToTable, parseCsvText } from '../../domain/spreadsheet.js';
import {
  autoDetectTemplateColumnMapping,
  buildStarterTemplateCsv,
  downloadCsvFile,
  inferChannelFromHeader,
  prepareTemplateImportPreview,
  TEMPLATE_IMPORT_FIELDS,
} from '../../domain/templates.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function ImportTemplatesModal({ open, onOpenChange }) {
  const { messageTemplates, importMessageTemplates } = useCrm();
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [conflictMode, setConflictMode] = useState('update');
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  const resetState = () => {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setMapping({});
    setConflictMode('update');
    setParseError('');
  };

  const handleOpenChange = (nextOpen) => {
    onOpenChange(nextOpen);
    if (!nextOpen && !importing) {
      resetState();
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setParseError('');
    const lowerName = file.name.toLowerCase();

    try {
      let table;
      if (lowerName.endsWith('.xlsx')) {
        const sheets = await readXlsxFile(file);
        const targetSheet =
          Array.isArray(sheets) && sheets.length > 0
            ? sheets.find((s) => Array.isArray(s?.data) && s.data.length > 1) || sheets[0]
            : null;
        const matrix = Array.isArray(targetSheet?.data) ? targetSheet.data : [];
        table = normalizeMatrixToTable(matrix);
      } else if (lowerName.endsWith('.csv') || lowerName.endsWith('.txt')) {
        const text = await file.text();
        table = parseCsvText(text);
      } else {
        setParseError(
          'Formato não suportado. Envie uma planilha .xlsx (Excel ou Google Sheets) ou .csv.'
        );
        return;
      }

      if (!table.headers.length || !table.rows.length) {
        setParseError('A planilha não contém linhas de dados após o cabeçalho.');
        return;
      }

      setFileName(file.name);
      setHeaders(table.headers);
      setRows(table.rows);
      setMapping(autoDetectTemplateColumnMapping(table.headers));
    } catch {
      setParseError(
        'Não foi possível ler o arquivo. Se estiver em .xls antigo, salve como .xlsx ou .csv no Excel ou Google Sheets.'
      );
    }
  };

  const preview = useMemo(() => {
    if (rows.length === 0) return null;
    return prepareTemplateImportPreview({
      rows,
      headers,
      mapping,
      existingTemplates: messageTemplates,
      conflictMode,
    });
  }, [rows, headers, mapping, messageTemplates, conflictMode]);

  const hasRequiredMapped = mapping.body >= 0;
  const inferredChannel =
    mapping.channel < 0 && mapping.body >= 0
      ? inferChannelFromHeader(headers[mapping.body] || '')
      : '';
  const totalChanges = preview ? preview.toCreate.length + preview.toUpdate.length : 0;

  const handleConfirm = async () => {
    if (!preview || importing) return;
    if (!preview.replaceAll && totalChanges === 0) return;

    setImporting(true);
    setParseError('');
    try {
      await importMessageTemplates(preview);
      resetState();
      onOpenChange(false);
    } catch (err) {
      setParseError(err?.message || 'Não foi possível importar os templates.');
    } finally {
      setImporting(false);
    }
  };

  const handleDownloadModel = () => {
    downloadCsvFile('modelo-templates-gds-crm.csv', buildStarterTemplateCsv());
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Importar templates de planilha"
      description="Envie um arquivo .xlsx ou .csv com suas mensagens. Quebras de linha dentro das células são preservadas automaticamente."
      maxWidthClass="max-w-[740px]"
    >
      <div className="space-y-5">
        {headers.length === 0 ? (
          <div className="space-y-4">
            <div className="rounded-[8px] border border-dashed border-brand-stone bg-brand-ivory/60 px-6 py-8 text-center space-y-3">
              <FileSpreadsheet
                className="mx-auto h-9 w-9 text-brand-muted"
                strokeWidth={1.5}
                aria-hidden="true"
              />
              <div className="space-y-1">
                <p className="text-[14px] font-semibold text-brand-black">
                  Selecione sua planilha de mensagens
                </p>
                <p className="text-[12px] text-brand-muted text-pretty">
                  Colunas recomendadas: Etapa, Título, Canal, Nicho, Mensagem, Observação e
                  Favorito.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.csv,.txt"
                  onChange={handleFileChange}
                  className="sr-only"
                />
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-4 w-4" strokeWidth={1.75} />
                  <span>Escolher arquivo (.xlsx ou .csv)</span>
                </Button>
                <Button type="button" variant="secondary" onClick={handleDownloadModel}>
                  <Download className="h-4 w-4" strokeWidth={1.75} />
                  <span>Baixar planilha modelo (.csv)</span>
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[6px] border border-brand-stone bg-brand-ivory/60 px-3 py-2 text-[13px]">
              <span className="font-medium text-brand-black truncate">
                Arquivo: {fileName} ({rows.length} {rows.length === 1 ? 'linha' : 'linhas'})
              </span>
              <Button type="button" variant="ghost" size="sm" onClick={resetState}>
                Trocar arquivo
              </Button>
            </div>

            {/* Mapeamento de colunas */}
            <div className="space-y-2">
              <h3 className="font-heading text-[13px] font-bold text-brand-black text-balance">
                Mapeamento das colunas
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {TEMPLATE_IMPORT_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`tpl-map-${field.key}`}
                      className="block text-[11px] font-medium text-brand-graphite mb-1"
                    >
                      {field.label}
                      {field.required ? <span className="text-status-error"> *</span> : null}
                    </label>
                    <select
                      id={`tpl-map-${field.key}`}
                      value={mapping[field.key] ?? -1}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: Number(e.target.value),
                        }))
                      }
                      className="h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
                    >
                      <option value={-1}>Não importar</option>
                      {headers.map((header, idx) => (
                        <option key={`${header}-${idx}`} value={idx}>
                          {header}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {!hasRequiredMapped ? (
                <p className="text-[12px] text-status-error">
                  Mapeie pelo menos a coluna Mensagem para continuar.
                </p>
              ) : (
                <div className="space-y-0.5 text-[12px] text-brand-muted">
                  {mapping.title < 0 ? (
                    <p className="text-pretty">
                      Sem coluna de Título mapeada: o título será gerado automaticamente a partir da
                      Etapa.
                    </p>
                  ) : null}
                  {inferredChannel ? (
                    <p className="text-pretty">
                      Canal detectado automaticamente pelo cabeçalho: {inferredChannel}.
                    </p>
                  ) : null}
                </div>
              )}
            </div>

            {/* Regra de conflito */}
            <div className="space-y-1.5">
              <label
                htmlFor="tpl-conflict-mode"
                className="block font-heading text-[13px] font-bold text-brand-black"
              >
                Se já existir template com a mesma Etapa e Título
              </label>
              <select
                id="tpl-conflict-mode"
                value={conflictMode}
                onChange={(e) => setConflictMode(e.target.value)}
                className="h-10 w-full sm:max-w-[380px] rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] text-brand-black focus:border-brand-accent focus:outline-none"
              >
                <option value="update">Atualizar existentes e adicionar novos</option>
                <option value="skip">Ignorar duplicados e adicionar só os novos</option>
                <option value="replace">Substituir toda a biblioteca atual</option>
              </select>
              {conflictMode === 'replace' ? (
                <p className="text-[12px] text-status-error text-pretty">
                  Atenção: todos os {messageTemplates.length} templates atuais serão substituídos
                  pelas linhas válidas desta planilha.
                </p>
              ) : null}
            </div>

            {/* Resumo da prévia */}
            {preview ? (
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[12px]">
                  <div className="rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2">
                    <span className="block text-brand-muted">Novos</span>
                    <strong className="text-[16px] font-bold text-brand-black tabular-nums">
                      {preview.toCreate.length}
                    </strong>
                  </div>
                  <div className="rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2">
                    <span className="block text-brand-muted">Atualizados</span>
                    <strong className="text-[16px] font-bold text-brand-black tabular-nums">
                      {preview.toUpdate.length}
                    </strong>
                  </div>
                  <div className="rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2">
                    <span className="block text-brand-muted">Ignorados</span>
                    <strong className="text-[16px] font-bold text-brand-graphite tabular-nums">
                      {preview.skipped.length}
                    </strong>
                  </div>
                  <div className="rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2">
                    <span className="block text-brand-muted">Inválidos</span>
                    <strong
                      className={`text-[16px] font-bold tabular-nums ${
                        preview.invalid.length > 0 ? 'text-status-error' : 'text-brand-graphite'
                      }`}
                    >
                      {preview.invalid.length}
                    </strong>
                  </div>
                </div>

                {preview.toCreate.length + preview.toUpdate.length > 0 ? (
                  <div className="rounded-[6px] border border-brand-stone overflow-hidden">
                    <div className="border-b border-brand-stone bg-brand-ivory/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-brand-muted">
                      Prévia (primeiros 8 itens)
                    </div>
                    <ul className="divide-y divide-brand-stone max-h-[210px] overflow-y-auto">
                      {[...preview.toCreate, ...preview.toUpdate].slice(0, 8).map((tpl, idx) => (
                        <li
                          key={`${tpl.category}-${tpl.title}-${idx}`}
                          className="px-3 py-2 text-[12px] space-y-0.5 bg-brand-white"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <CheckCircle2
                              className="h-3.5 w-3.5 text-[#237A4B] shrink-0"
                              strokeWidth={2}
                            />
                            <span className="font-semibold text-brand-black">{tpl.title}</span>
                            <span className="rounded bg-brand-ivory px-1.5 py-0.5 text-[11px] text-brand-graphite">
                              {tpl.category}
                            </span>
                            {tpl.channel ? (
                              <span className="text-[11px] text-brand-muted">{tpl.channel}</span>
                            ) : null}
                          </div>
                          <p className="pl-5 text-brand-muted line-clamp-2 whitespace-pre-line">
                            {tpl.body}
                          </p>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {preview.invalid.length > 0 ? (
                  <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[12px] text-status-error space-y-1">
                    <p className="font-semibold">
                      Linhas ignoradas por falta de título ou mensagem:
                    </p>
                    <ul className="list-disc pl-5 space-y-0.5">
                      {preview.invalid.slice(0, 4).map((item) => (
                        <li key={`${item.rowNumber}-${item.title}`}>
                          Linha {item.rowNumber}: {item.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        )}

        {parseError ? (
          <div className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[12px] text-status-error">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
            <span>{parseError}</span>
          </div>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-3">
          <Button type="button" variant="secondary" onClick={() => handleOpenChange(false)}>
            Cancelar
          </Button>
          {headers.length > 0 ? (
            <Button
              type="button"
              variant="primary"
              disabled={
                importing ||
                !hasRequiredMapped ||
                !preview ||
                (!preview.replaceAll && totalChanges === 0)
              }
              onClick={handleConfirm}
            >
              {importing ? 'Importando...' : `Importar templates (${totalChanges})`}
            </Button>
          ) : null}
        </div>
      </div>
    </ModalDialog>
  );
}
