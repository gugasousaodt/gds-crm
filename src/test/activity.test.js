import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '../domain/constants.js';
import {
  computeApproachGoalProgress,
  computeDailyActivity,
  computeTodayActivitySummary,
  getWeekRangeMondayToSunday,
} from '../domain/indicators.js';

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

  it('contabiliza mudanças de etapa para Follow Up 1/2 e reagendamentos na atividade do dia', () => {
    const customStageEvents = [
      {
        id: 'sc1',
        contactId: 'c1',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T18:10:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Abordado para Follow Up 1',
        meta: { toStage: 'Follow Up 1' },
      },
      {
        id: 'sc2',
        contactId: 'c1',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T18:20:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Follow Up 1 para Follow Up 2',
        meta: { toStage: 'Follow Up 2' },
      },
      {
        id: 'rs1',
        contactId: 'c1',
        type: EVENT_TYPES.ACTION_RESCHEDULED,
        occurredAt: '2026-12-17T18:30:00.000Z',
        dateProven: true,
        summary: 'Retorno reagendado para 21/12/2026',
      },
    ];

    const today = computeTodayActivitySummary(contacts, customStageEvents, '2026-12-17');
    expect(today.followups).toBe(2);
    expect(today.totalActions).toBe(3);
  });

  it('calcula semana de segunda a domingo e progresso de meta diária e semanal de abordagens', () => {
    // 2026-12-17 é quinta-feira -> segunda 2026-12-14 a domingo 2026-12-20
    expect(getWeekRangeMondayToSunday('2026-12-17')).toEqual({
      start: '2026-12-14',
      end: '2026-12-20',
    });
    // 2026-12-20 é domingo -> ainda mesma semana
    expect(getWeekRangeMondayToSunday('2026-12-20')).toEqual({
      start: '2026-12-14',
      end: '2026-12-20',
    });

    const weekEvents = [
      { id: 'w1', contactId: 'c1', type: EVENT_TYPES.FIRST_APPROACH, occurredAt: '2026-12-14T13:00:00.000Z', dateProven: true },
      { id: 'w2', contactId: 'c2', type: EVENT_TYPES.FIRST_APPROACH, occurredAt: '2026-12-15T13:00:00.000Z', dateProven: true },
      { id: 'w3', contactId: 'c1', type: EVENT_TYPES.FIRST_APPROACH, occurredAt: '2026-12-17T13:00:00.000Z', dateProven: true },
      { id: 'prev_week', contactId: 'c1', type: EVENT_TYPES.FIRST_APPROACH, occurredAt: '2026-12-13T13:00:00.000Z', dateProven: true },
    ];

    const progress = computeApproachGoalProgress(contacts, weekEvents, {
      dailyGoal: 5,
      weeklyGoal: 20,
      todayYmd: '2026-12-17',
    });

    expect(progress.todayCount).toBe(1);
    expect(progress.dailyRemaining).toBe(4);
    expect(progress.dailyMet).toBe(false);
    expect(progress.weekCount).toBe(3);
    expect(progress.weeklyRemaining).toBe(17);
  });
});
