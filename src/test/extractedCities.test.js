import { describe, expect, it } from 'vitest';
import { createBackupPayload, validateAndParseBackup } from '../domain/backup.js';
import {
  checkCityAvailability,
  createExtractedCityRecord,
  EXTRACTED_CITY_STATUS,
  findMatchingExtractedCity,
  formatCityWithState,
  normalizeStateUf,
  summarizeExtractedCities,
  validateExtractedCityInput,
} from '../domain/extractedCities.js';
import { crmRepository } from '../persistence/repository.js';

describe('Cidades extraídas por nicho (domínio)', () => {
  it('valida nicho, cidade e UF e normaliza campos', () => {
    expect(validateExtractedCityInput({ niche: '', city: 'Bauru' }).valid).toBe(false);
    expect(validateExtractedCityInput({ niche: 'Psicologia', city: '' }).valid).toBe(false);
    expect(validateExtractedCityInput({ niche: 'Psicologia', city: 'Bauru', state: 'XX' }).valid).toBe(false);
    expect(validateExtractedCityInput({ niche: 'Psicologia', city: 'Bauru', state: 'sp' }).valid).toBe(true);
    expect(normalizeStateUf(' sp ')).toBe('SP');
    expect(formatCityWithState('Bauru', 'sp')).toBe('Bauru (SP)');
    expect(formatCityWithState('Bauru', '')).toBe('Bauru');

    const record = createExtractedCityRecord({
      niche: '  Psicologia  ',
      city: '  Bauru ',
      state: 'sp',
      status: 'extracted',
      leadsCount: 42,
    });
    expect(record.id.startsWith('ec_')).toBe(true);
    expect(record.niche).toBe('Psicologia');
    expect(record.city).toBe('Bauru');
    expect(record.state).toBe('SP');
    expect(record.leadsCount).toBe(42);
    expect(record.extractedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('isola por nicho, ignora acentos/caixa, diferencia UFs e prioriza extraída sobre planejada', () => {
    const records = [
      createExtractedCityRecord({
        id: 'ec_1',
        niche: 'Psicologia',
        city: 'São Paulo',
        state: 'SP',
        status: EXTRACTED_CITY_STATUS.PLANNED,
        extractedAt: '',
      }),
      createExtractedCityRecord({
        id: 'ec_2',
        niche: 'Psicologia',
        city: 'Sao Paulo',
        state: 'SP',
        status: EXTRACTED_CITY_STATUS.EXTRACTED,
        extractedAt: '2026-12-20',
        leadsCount: 50,
      }),
      createExtractedCityRecord({
        id: 'ec_3',
        niche: 'Odontologia',
        city: 'Campo Grande',
        state: 'MS',
        status: EXTRACTED_CITY_STATUS.EXTRACTED,
        extractedAt: '2026-12-18',
        leadsCount: 30,
      }),
    ];

    // Ignora acentos e prioriza extraída sobre planejada
    const matchSp = findMatchingExtractedCity(records, {
      niche: 'psicologia',
      city: 'sao paulo',
      state: 'sp',
    });
    expect(matchSp?.id).toBe('ec_2');

    // Mesmo município em outro nicho está livre e lista Psicologia em otherNiches
    const availOdontoSp = checkCityAvailability(records, {
      niche: 'Odontologia',
      city: 'São Paulo',
      state: 'SP',
    });
    expect(availOdontoSp.ready).toBe(true);
    expect(availOdontoSp.match).toBeNull();
    expect(availOdontoSp.otherNiches).toEqual(['Psicologia']);

    // Diferencia Campo Grande/AL de Campo Grande/MS
    const matchAl = findMatchingExtractedCity(records, {
      niche: 'Odontologia',
      city: 'Campo Grande',
      state: 'AL',
    });
    expect(matchAl).toBeNull();

    const summary = summarizeExtractedCities(records);
    expect(summary).toEqual({
      total: 3,
      extracted: 2,
      inProgress: 0,
      planned: 1,
      totalLeads: 80,
    });
  });
});

describe('Cidades extraídas (IndexedDB e Backup v2)', () => {
  it('salva, exclui em lote, exporta no Backup v2 e restaura corretamente', async () => {
    const dbName = `test_cities_${Date.now()}_${Math.random().toString(36).slice(2)}`;
    const c1 = createExtractedCityRecord({
      id: 'ec_a',
      niche: 'Psicologia',
      city: 'Bauru',
      state: 'SP',
      status: EXTRACTED_CITY_STATUS.EXTRACTED,
      leadsCount: 35,
    });
    const c2 = createExtractedCityRecord({
      id: 'ec_b',
      niche: 'Psicologia',
      city: 'Marília',
      state: 'SP',
      status: EXTRACTED_CITY_STATUS.PLANNED,
      leadsCount: 0,
    });

    await crmRepository.saveExtractedCity(c1, dbName);
    await crmRepository.saveExtractedCity(c2, dbName);

    let state = await crmRepository.loadAll(dbName);
    expect(state.extractedCities).toHaveLength(2);

    const backupPayload = createBackupPayload(state, '2026-12-26T20:40:00.000Z');
    const validated = validateAndParseBackup(JSON.stringify(backupPayload));
    expect(validated.ok).toBe(true);
    expect(validated.summary.extractedCitiesCount).toBe(2);

    await crmRepository.bulkDeleteExtractedCities(['ec_a', 'ec_b'], dbName);
    state = await crmRepository.loadAll(dbName);
    expect(state.extractedCities).toHaveLength(0);

    const restored = await crmRepository.restoreFromValidatedBackup(validated.data, dbName);
    expect(restored.extractedCities).toHaveLength(2);
    expect(restored.extractedCities.map((i) => i.city).sort()).toEqual(['Bauru', 'Marília']);
  });
});
