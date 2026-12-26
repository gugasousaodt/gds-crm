import { useMemo, useRef, useState } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { SUGGESTED_NICHES, SUGGESTED_ORIGINS, WALLETS } from '../../domain/constants.js';
import { formatLocalDateShort } from '../../domain/dates.js';
import {
  BRAZILIAN_STATES,
  EXTRACTED_CITY_STATUS,
  EXTRACTED_CITY_STATUS_LABELS,
  findMatchingExtractedCity,
  formatCityWithState,
} from '../../domain/extractedCities.js';
import {
  autoDetectColumnMapping,
  IMPORT_FIELDS,
  normalizeMatrixToTable,
  parseCsvText,
  prepareImportPreview,
} from '../../domain/spreadsheet.js';
import { useCrm } from '../../context/CrmContext.jsx';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';
import { ModalDialog } from '../ui/Dialog.jsx';

export function ImportSpreadsheetModal({ open, onOpenChange }) {
  const {
    contacts,
    extractedCities,
    extractedCitiesSchemaMissing,
    importSpreadsheetContacts,
    recordExtractedCityFromImport,
  } = useCrm();
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState([]);
  const [rows, setRows] = useState([]);
  const [mapping, setMapping] = useState({});
  const [defaultNiche, setDefaultNiche] = useState('');
  const [defaultOrigin, setDefaultOrigin] = useState('');
  const [targetWallet, setTargetWallet] = useState(WALLETS.TRIAGE);
  const [extractCity, setExtractCity] = useState('');
  const [extractState, setExtractState] = useState('');
  const [registerCity, setRegisterCity] = useState(true);
  const [parseError, setParseError] = useState('');
  const [importing, setImporting] = useState(false);
  const fileInputRef = useRef(null);

  const nicheOptions = useMemo(() => {
    const set = new Set(SUGGESTED_NICHES);
    contacts.forEach((c) => {
      if (c.niche) set.add(c.niche);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }, [contacts]);

  const resetState = () => {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setMapping({});
    setDefaultNiche('');
    setDefaultOrigin('');
    setTargetWallet(WALLETS.TRIAGE);
    setExtractCity('');
    setExtractState('');
    setRegisterCity(true);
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
        setParseError('Formato não suportado. Envie uma planilha .xlsx (Excel/Google Sheets) ou .csv.');
        return;
      }

      if (!table.headers.length || !table.rows.length) {
        setParseError('A planilha não contém linhas de dados após o cabeçalho.');
        return;
      }

      setFileName(file.name);
      setHeaders(table.headers);
      setRows(table.rows);
      setMapping(autoDetectColumnMapping(table.headers));
    } catch {
      setParseError(
        'Não foi possível ler o arquivo. Se estiver em .xls antigo, salve como .xlsx ou .csv no Excel ou Google Sheets.'
      );
    }
  };

  const preview = useMemo(() => {
    if (rows.length === 0) return null;
    return prepareImportPreview({
      rows,
      mapping,
      existingContacts: contacts,
      defaultNiche,
      defaultOrigin,
      targetWallet,
    });
  }, [rows, mapping, contacts, defaultNiche, defaultOrigin, targetWallet]);

  const hasNameMapped = mapping.businessName >= 0 || mapping.contactName >= 0;

  const effectiveNiche = useMemo(() => {
    const cleanDefault = defaultNiche.trim();
    if (cleanDefault) return cleanDefault;
    const items = preview?.toImport || [];
    if (items.length === 0) return '';
    const freq = new Map();
    for (const item of items) {
      const niche = String(item.niche || '').trim();
      if (!niche) continue;
      freq.set(niche, (freq.get(niche) || 0) + 1);
    }
    let best = '';
    let bestCount = 0;
    for (const [niche, count] of freq.entries()) {
      if (count > bestCount) {
        best = niche;
        bestCount = count;
      }
    }
    return best;
  }, [defaultNiche, preview]);

  const cityMatch = useMemo(() => {
    if (!extractCity.trim() || !effectiveNiche) return null;
    return findMatchingExtractedCity(extractedCities, {
      niche: effectiveNiche,
      city: extractCity,
      state: extractState,
    });
  }, [extractedCities, effectiveNiche, extractCity, extractState]);

  const handleConfirmImport = async () => {
    if (!preview || preview.toImport.length === 0 || importing) return;
    setImporting(true);
    setParseError('');
    try {
      await importSpreadsheetContacts(preview.toImport, targetWallet);
      if (
        registerCity &&
        extractCity.trim() &&
        effectiveNiche &&
        !extractedCitiesSchemaMissing
      ) {
        await recordExtractedCityFromImport({
          niche: effectiveNiche,
          city: extractCity.trim(),
          state: extractState,
          leadsCount: preview.toImport.length,
          source: defaultOrigin.trim(),
          fileName,
        });
      }
      resetState();
      onOpenChange(false);
    } catch (err) {
      setParseError(err?.message || 'Não foi possível concluir a importação.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={handleOpenChange}
      title="Importar planilha de leads"
      description="Aceita arquivos Excel (.xlsx) e CSV do Google Sheets. Duplicados e contatos marcados como Não contatar são pulados automaticamente."
      maxWidthClass="max-w-[680px]"
    >
      <div className="space-y-4">
        {/* Seleção de arquivo */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[6px] border border-brand-stone bg-brand-ivory/55 px-4 py-3.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileSpreadsheet className="h-5 w-5 shrink-0 text-brand-accent" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="text-[14px] font-semibold text-brand-black truncate">
                {fileName || 'Nenhum arquivo selecionado'}
              </p>
              <p className="text-[12px] text-brand-muted">
                {rows.length > 0
                  ? `${rows.length} ${rows.length === 1 ? 'linha lida' : 'linhas lidas'} · ${headers.length} colunas`
                  : 'Formatos aceitos: .xlsx e .csv (a 1ª linha deve conter os títulos das colunas)'}
              </p>
            </div>
          </div>

          <input
            ref={fileInputRef}
            id="triage-spreadsheet-input"
            type="file"
            accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={handleFileChange}
            className="sr-only"
          />
          <Button
            size="sm"
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            disabled={importing}
          >
            <Upload className="h-3.5 w-3.5" strokeWidth={1.75} />
            <span>{fileName ? 'Trocar arquivo' : 'Selecionar planilha'}</span>
          </Button>
        </div>

        {parseError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2.5 text-[13px] text-status-error"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{parseError}</span>
          </div>
        ) : null}

        {rows.length > 0 && preview ? (
          <>
            {/* Mapeamento de colunas */}
            <div className="space-y-2.5">
              <h3 className="font-heading text-[14px] font-bold text-brand-black">
                Mapeamento das colunas
              </h3>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                {IMPORT_FIELDS.map((field) => (
                  <div key={field.key}>
                    <label
                      htmlFor={`map-${field.key}`}
                      className="block text-[12px] font-medium text-brand-graphite"
                    >
                      {field.label}{' '}
                      {field.required ? <span className="text-brand-accent">*</span> : null}
                    </label>
                    <select
                      id={`map-${field.key}`}
                      value={mapping[field.key] ?? -1}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: Number(e.target.value),
                        }))
                      }
                      className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                    >
                      <option value={-1}>Não importar</option>
                      {headers.map((h, idx) => (
                        <option key={`${h}-${idx}`} value={idx}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
              {!hasNameMapped ? (
                <p className="text-[12px] text-status-error">
                  Selecione ao menos uma coluna para Nome do negócio/profissional ou Pessoa de
                  contato.
                </p>
              ) : null}
            </div>

            {/* Valores padrão opcionais + Destino */}
            <div className="grid grid-cols-1 gap-3 border-t border-brand-stone pt-4 sm:grid-cols-3">
              <div>
                <label
                  htmlFor="import-default-niche"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Nicho padrão (se vazio)
                </label>
                <ComboInput
                  id="import-default-niche"
                  value={defaultNiche}
                  onChange={setDefaultNiche}
                  options={nicheOptions}
                  placeholder="Opcional"
                  className="mt-1"
                  inputClassName="h-9"
                />
              </div>

              <div>
                <label
                  htmlFor="import-default-origin"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Origem padrão (se vazio)
                </label>
                <ComboInput
                  id="import-default-origin"
                  value={defaultOrigin}
                  onChange={setDefaultOrigin}
                  options={SUGGESTED_ORIGINS}
                  placeholder="Ex.: Google Maps"
                  className="mt-1"
                  inputClassName="h-9"
                />
              </div>

              <div>
                <label
                  htmlFor="import-target-wallet"
                  className="block text-[12px] font-medium text-brand-graphite"
                >
                  Destino inicial
                </label>
                <select
                  id="import-target-wallet"
                  value={targetWallet}
                  onChange={(e) => setTargetWallet(e.target.value)}
                  className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] font-medium text-brand-black focus:border-brand-black focus:outline-none"
                >
                  <option value={WALLETS.TRIAGE}>Triagem (Recomendado)</option>
                  <option value={WALLETS.PROSPECTION}>Direto em Prospecção (A abordar)</option>
                </select>
              </div>
            </div>

            {/* Controle opcional de cidade extraída */}
            <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/45 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-brand-black">
                  Controle de cidade extraída (opcional)
                </span>
                <label className="inline-flex items-center gap-1.5 text-[12px] text-brand-graphite cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={registerCity}
                    onChange={(e) => setRegisterCity(e.target.checked)}
                    className="h-3.5 w-3.5 accent-brand-black"
                  />
                  <span>Marcar cidade como extraída para este nicho</span>
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-[1fr_110px] gap-2.5">
                <div>
                  <label
                    htmlFor="import-extract-city"
                    className="block text-[11px] font-medium text-brand-graphite"
                  >
                    Cidade da extração
                  </label>
                  <input
                    id="import-extract-city"
                    type="text"
                    value={extractCity}
                    onChange={(e) => setExtractCity(e.target.value)}
                    placeholder="Ex.: Bauru"
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="import-extract-state"
                    className="block text-[11px] font-medium text-brand-graphite"
                  >
                    UF
                  </label>
                  <select
                    id="import-extract-state"
                    value={extractState}
                    onChange={(e) => setExtractState(e.target.value)}
                    className="mt-1 h-9 w-full rounded-[6px] border border-brand-stone bg-brand-white px-2.5 text-[13px] text-brand-black focus:border-brand-black focus:outline-none"
                  >
                    <option value="">Sem UF</option>
                    {BRAZILIAN_STATES.map((uf) => (
                      <option key={uf} value={uf}>
                        {uf}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {extractCity.trim() && !effectiveNiche ? (
                <p className="text-[12px] text-brand-muted text-pretty">
                  Informe um Nicho padrão acima ou mapeie a coluna Nicho para registrar esta cidade.
                </p>
              ) : null}

              {cityMatch?.status === EXTRACTED_CITY_STATUS.EXTRACTED ? (
                <div className="flex items-start gap-2 rounded-[6px] border border-[#E5C992] bg-[#FDF6E7] px-3 py-2 text-[12px] text-[#7A5412]">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" strokeWidth={1.75} />
                  <span className="text-pretty">
                    Atenção: <strong>{cityMatch.niche}</strong> em{' '}
                    <strong>{formatCityWithState(cityMatch.city, cityMatch.state)}</strong> já foi
                    extraída
                    {cityMatch.extractedAt
                      ? ` em ${formatLocalDateShort(cityMatch.extractedAt, true)}`
                      : ''}
                    {cityMatch.leadsCount > 0 ? ` (${cityMatch.leadsCount} leads)` : ''}. Os leads
                    duplicados da planilha serão ignorados automaticamente.
                  </span>
                </div>
              ) : cityMatch ? (
                <p className="text-[12px] text-[#1D4F91] text-pretty">
                  Esta cidade está como{' '}
                  <strong>{EXTRACTED_CITY_STATUS_LABELS[cityMatch.status]}</strong> na sua fila e
                  será marcada como Extraída após importar.
                </p>
              ) : null}
            </div>

            {/* Resumo da validação */}
            <div className="rounded-[6px] border border-brand-stone bg-brand-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] tabular-nums">
                <span className="inline-flex items-center gap-1.5 font-semibold text-status-success">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>
                    {preview.toImport.length}{' '}
                    {preview.toImport.length === 1 ? 'novo lead pronto' : 'novos leads prontos'}
                  </span>
                </span>
                {preview.duplicates.length > 0 ? (
                  <span className="text-brand-muted">
                    {preview.duplicates.length}{' '}
                    {preview.duplicates.length === 1
                      ? 'duplicado/bloqueado ignorado'
                      : 'duplicados/bloqueados ignorados'}
                  </span>
                ) : null}
                {preview.invalid.length > 0 ? (
                  <span className="text-brand-muted">
                    {preview.invalid.length}{' '}
                    {preview.invalid.length === 1 ? 'linha sem nome' : 'linhas sem nome'}
                  </span>
                ) : null}
              </div>

              {preview.toImport.length > 0 ? (
                <div className="overflow-x-auto border-t border-brand-stone pt-2">
                  <table className="w-full text-left text-[12px]">
                    <thead>
                      <tr className="text-brand-muted">
                        <th className="py-1 pr-3 font-medium">Negócio</th>
                        <th className="py-1 px-2 font-medium">WhatsApp</th>
                        <th className="py-1 px-2 font-medium">Instagram</th>
                        <th className="py-1 pl-2 font-medium">Nicho</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-brand-stone/60">
                      {preview.toImport.slice(0, 5).map((item) => (
                        <tr key={item.id}>
                          <td className="py-1.5 pr-3 font-medium text-brand-black">
                            {item.businessName}
                          </td>
                          <td className="py-1.5 px-2 text-brand-graphite tabular-nums">
                            {item.whatsapp || '-'}
                          </td>
                          <td className="py-1.5 px-2 text-brand-graphite">
                            {item.instagram || '-'}
                          </td>
                          <td className="py-1.5 pl-2 text-brand-muted">{item.niche || '-'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.toImport.length > 5 ? (
                    <p className="mt-1 text-[11px] text-brand-muted">
                      Mostrando 5 de {preview.toImport.length} leads novos.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </>
        ) : null}

        <div className="flex justify-end gap-2 border-t border-brand-stone pt-4">
          <Button variant="ghost" onClick={() => handleOpenChange(false)} disabled={importing}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            onClick={handleConfirmImport}
            disabled={importing || !preview || preview.toImport.length === 0 || !hasNameMapped}
          >
            {importing
              ? 'Importando...'
              : preview && preview.toImport.length > 0
                ? `Importar ${preview.toImport.length} ${
                    preview.toImport.length === 1 ? 'lead' : 'leads'
                  }`
                : 'Importar leads'}
          </Button>
        </div>
      </div>
    </ModalDialog>
  );
}
