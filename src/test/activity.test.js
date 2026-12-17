import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '../domain/constants.js';
import { computeDailyActivity, computeTodayActivitySummary } from '../domain/indicators.js';

describe('Atividade Diária Comercial', () => {
  const contacts = [
    { id: 'c1', businessName: 'Clínica A', niche: 'Psicologia', approachChannel: 'WhatsApp' },
    { id: 'c2', businessName: 'Clínica B', niche: 'Odontologia', approachChannel: 'Instagram' },
  ];

  const events = [
    {
      id: 'e1',
      contactId: 'c1',
      type: EVENT_TYPES.FIRST_APPROACH,
      occurredAt: '2026-12-17T12:00:00.000Z',
      dateProven: true,
      summary: 'Primeira abordagem',
    },
    {
      id: 'e2',
      contactId: 'c1',
      type: EVENT_TYPES.ACTION_COMPLETED,
      occurredAt: '2026-12-17T14:00:00.000Z',
      dateProven: true,
      summary: 'Follow-up 1 concluído',
    },
    {
      id: 'e3',
      contactId: 'c2',
      type: EVENT_TYPES.PREVIEW_SENT,
      occurredAt: '2026-12-17T15:00:00.000Z',
      dateProven: true,
      summary: 'Prévia enviada',
    },
    {
      id: 'e4',
      contactId: 'c1',
      type: EVENT_TYPES.ACTION_COMPLETED,
      occurredAt: '2026-12-16T13:00:00.000Z',
      dateProven: true,
      summary: 'Follow-up anterior',
    },
    {
      id: 'e_legacy',
      contactId: 'c1',
      type: EVENT_TYPES.FIRST_APPROACH,
      occurredAt: null,
      dateProven: false,
      summary: 'Histórico sem data',
    },
  ];

  it('resume corretamente o realizado hoje ignorando dias anteriores e legados sem data', () => {
    const today = computeTodayActivitySummary(contacts, events, '2026-12-17');
    expect(today.approaches).toBe(1);
    expect(today.followups).toBe(1);
    expect(today.previews).toBe(1);
    expect(today.totalActions).toBe(3);
    expect(today.items).toHaveLength(3);
  });

  it('agrupa atividade dia a dia e respeita filtros de nicho e período', () => {
    const all7d = computeDailyActivity(contacts, events, {
      periodKey: '7d',
      todayYmd: '2026-12-17',
    });
    expect(all7d.activeDays).toBe(2);
    expect(all7d.totals.totalActions).toBe(4);
    expect(all7d.avgActionsPerActiveDay).toBe(2);
    expect(all7d.days[0].date).toBe('2026-12-17');
    expect(all7d.days[1].date).toBe('2026-12-16');

    const onlyPsic = computeDailyActivity(contacts, events, {
      periodKey: '7d',
      niche: 'Psicologia',
      todayYmd: '2026-12-17',
    });
    expect(onlyPsic.totals.totalActions).toBe(3);
    expect(onlyPsic.totals.previews).toBe(0);
  });
});
