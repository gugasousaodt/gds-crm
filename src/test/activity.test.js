import { describe, expect, it } from 'vitest';
import { EVENT_TYPES } from '../domain/constants.js';
import {
  computeApproachChallenge,
  computeApproachGoalProgress,
  computeDailyActivity,
  computeTodayActivitySummary,
  getWeekRangeMondayToSunday,
  normalizeApproachGoalPlan,
} from '../domain/indicators.js';
import { addLocalDays, parseLocalDate } from '../domain/dates.js';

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
    // c1 teve abordagem + follow-up no mesmo dia e c2 teve prévia -> 2 contatos no total
    expect(today.totalActions).toBe(2);
    expect(today.rawEventsCount).toBe(3);
    expect(today.items).toHaveLength(3);
  });

  it('agrupa atividade dia a dia e respeita filtros de nicho e período', () => {
    const all7d = computeDailyActivity(contacts, events, {
      periodKey: '7d',
      todayYmd: '2026-12-17',
    });
    expect(all7d.activeDays).toBe(2);
    // dia 17: 2 contatos (c1, c2); dia 16: 1 contato (c1) -> total 3, média 1.5
    expect(all7d.totals.totalActions).toBe(3);
    expect(all7d.totals.rawEventsCount).toBe(4);
    expect(all7d.avgActionsPerActiveDay).toBe(1.5);
    expect(all7d.days[0].date).toBe('2026-12-17');
    expect(all7d.days[1].date).toBe('2026-12-16');

    const onlyPsic = computeDailyActivity(contacts, events, {
      periodKey: '7d',
      niche: 'Psicologia',
      todayYmd: '2026-12-17',
    });
    expect(onlyPsic.totals.totalActions).toBe(2);
    expect(onlyPsic.totals.previews).toBe(0);
  });

  it('deduplica follow-up e mantém prévia e follow-up sem dobrar o total no mesmo contato/dia', () => {
    const dedupEvents = [
      {
        id: 'ac1',
        contactId: 'c1',
        type: EVENT_TYPES.ACTION_COMPLETED,
        occurredAt: '2026-12-17T18:05:00.000Z',
        dateProven: true,
        summary: 'Ação concluída: Follow Up 1',
      },
      {
        id: 'sc1',
        contactId: 'c1',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T18:10:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Prévia enviada para Follow Up 1',
        meta: { toStage: 'Follow Up 1' },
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

    const sameContactDedup = computeTodayActivitySummary(contacts, dedupEvents, '2026-12-17');
    expect(sameContactDedup.followups).toBe(1);
    expect(sameContactDedup.totalActions).toBe(1);
    // ACTION_RESCHEDULED fica fora dos itens de atividade realizada
    expect(sameContactDedup.items).toHaveLength(2);

    // Mesmo contato com follow-up + prévia no mesmo dia (Opção B)
    const followupWithPreviewEvents = [
      {
        id: 'fp1',
        contactId: 'c1',
        type: EVENT_TYPES.ACTION_COMPLETED,
        occurredAt: '2026-12-17T13:00:00.000Z',
        dateProven: true,
        summary: 'Ação concluída: Follow Up 1',
      },
      {
        id: 'fp2',
        contactId: 'c1',
        type: EVENT_TYPES.PREVIEW_SENT,
        occurredAt: '2026-12-17T13:05:00.000Z',
        dateProven: true,
        summary: 'Prévia enviada',
      },
    ];

    const followupWithPreview = computeTodayActivitySummary(
      contacts,
      followupWithPreviewEvents,
      '2026-12-17'
    );
    expect(followupWithPreview.followups).toBe(1);
    expect(followupWithPreview.previews).toBe(1);
    expect(followupWithPreview.totalActions).toBe(1);
    expect(followupWithPreview.items).toHaveLength(2);

    // Dois contatos distintos com mudanças para Follow Up 1 e Follow Up 2
    const twoContactsEvents = [
      {
        id: 'tc1',
        contactId: 'c1',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T14:00:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Abordado para Follow Up 1',
        meta: { toStage: 'Follow Up 1' },
      },
      {
        id: 'tc2',
        contactId: 'c2',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T14:10:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Follow Up 1 para Follow Up 2',
        meta: { toStage: 'Follow Up 2' },
      },
    ];

    const twoContacts = computeTodayActivitySummary(contacts, twoContactsEvents, '2026-12-17');
    expect(twoContacts.followups).toBe(2);
    expect(twoContacts.totalActions).toBe(2);
  });

  it('contabiliza eventos manuais de cadência (Follow-up 1, Follow-up 2 e Break-up) em follow-ups com deduplicação', () => {
    const cadenceEvents = [
      {
        id: 'cf1',
        contactId: 'c1',
        type: EVENT_TYPES.FOLLOWUP_1,
        occurredAt: '2026-12-17T10:00:00.000Z',
        dateProven: true,
        summary: 'Follow-up 1',
      },
      {
        id: 'cf1_dup',
        contactId: 'c1',
        type: EVENT_TYPES.ACTION_COMPLETED,
        occurredAt: '2026-12-17T10:05:00.000Z',
        dateProven: true,
        summary: 'Ação concluída: Follow Up 1',
      },
      {
        id: 'cf2',
        contactId: 'c2',
        type: EVENT_TYPES.FOLLOWUP_2,
        occurredAt: '2026-12-17T11:00:00.000Z',
        dateProven: true,
        summary: 'Follow-up 2',
      },
      {
        id: 'cb1',
        contactId: 'c3',
        type: EVENT_TYPES.BREAK_UP,
        occurredAt: '2026-12-17T12:00:00.000Z',
        dateProven: true,
        summary: 'Break-up',
      },
    ];

    const extendedContacts = [
      ...contacts,
      { id: 'c3', businessName: 'Clínica C', niche: 'Estética', approachChannel: 'WhatsApp' },
    ];

    const summary = computeTodayActivitySummary(extendedContacts, cadenceEvents, '2026-12-17');
    expect(summary.followups).toBe(3);
    expect(summary.totalActions).toBe(3);
    expect(summary.items).toHaveLength(4);
  });

  it('contabiliza resposta junto com ação concluída sem dobrar total e reconhece etapa Respondeu', () => {
    const responseEvents = [
      {
        id: 'ar1',
        contactId: 'c1',
        type: EVENT_TYPES.ACTION_COMPLETED,
        occurredAt: '2026-12-17T15:00:00.000Z',
        dateProven: true,
        summary: 'Ação concluída: Follow Up 1',
      },
      {
        id: 'ar2',
        contactId: 'c1',
        type: EVENT_TYPES.RESPONSE,
        occurredAt: '2026-12-17T15:00:00.000Z',
        dateProven: true,
        summary: 'Resposta recebida',
      },
      {
        id: 'ar3',
        contactId: 'c2',
        type: EVENT_TYPES.STAGE_CHANGE,
        occurredAt: '2026-12-17T16:00:00.000Z',
        dateProven: true,
        summary: 'Etapa alterada de Abordado para Respondeu',
        meta: { toStage: 'Respondeu' },
      },
    ];

    const summary = computeTodayActivitySummary(contacts, responseEvents, '2026-12-17');
    expect(summary.followups).toBe(1);
    expect(summary.responses).toBe(2);
    expect(summary.totalActions).toBe(2);
    expect(summary.items).toHaveLength(3);
  });

  it('exclui reagendamentos, mudanças administrativas e encerramentos do total de ações válidas para venda', () => {
    const onlyRescheduled = computeTodayActivitySummary(
      contacts,
      [
        {
          id: 'r1',
          contactId: 'c1',
          type: EVENT_TYPES.ACTION_RESCHEDULED,
          occurredAt: '2026-12-21T12:00:00.000Z',
          dateProven: true,
          summary: 'Retorno reagendado',
        },
        {
          id: 'adm1',
          contactId: 'c2',
          type: EVENT_TYPES.STAGE_CHANGE,
          occurredAt: '2026-12-21T12:05:00.000Z',
          dateProven: true,
          summary: 'Etapa alterada de A abordar para Etapa interna',
          meta: { toStage: 'Etapa interna' },
        },
      ],
      '2026-12-21'
    );
    expect(onlyRescheduled.totalActions).toBe(0);
    expect(onlyRescheduled.items).toHaveLength(0);

    const onlyClosed = computeTodayActivitySummary(
      contacts,
      [
        {
          id: 'cl1',
          contactId: 'c1',
          type: EVENT_TYPES.CLOSED_LOST,
          occurredAt: '2026-12-21T13:00:00.000Z',
          dateProven: true,
          summary: 'Negociação perdida',
        },
      ],
      '2026-12-21'
    );
    expect(onlyClosed.closures).toBe(1);
    expect(onlyClosed.totalActions).toBe(0);
    expect(onlyClosed.items).toHaveLength(1);

    const combinedEvents = [
      { id: 'x1', contactId: 'c1', type: EVENT_TYPES.FIRST_APPROACH, occurredAt: '2026-12-21T10:00:00.000Z', dateProven: true },
      { id: 'x2', contactId: 'c2', type: EVENT_TYPES.ACTION_COMPLETED, occurredAt: '2026-12-21T10:10:00.000Z', dateProven: true },
      { id: 'x3', contactId: 'c3', type: EVENT_TYPES.SALE, occurredAt: '2026-12-21T10:20:00.000Z', dateProven: true },
      { id: 'x4', contactId: 'c4', type: EVENT_TYPES.CLOSED_LOST, occurredAt: '2026-12-21T10:30:00.000Z', dateProven: true },
      { id: 'x5', contactId: 'c5', type: EVENT_TYPES.CLOSED_ENDED, occurredAt: '2026-12-21T10:40:00.000Z', dateProven: true },
      { id: 'x6', contactId: 'c6', type: EVENT_TYPES.ACTION_RESCHEDULED, occurredAt: '2026-12-21T11:00:00.000Z', dateProven: true },
      { id: 'x7', contactId: 'c7', type: EVENT_TYPES.ACTION_RESCHEDULED, occurredAt: '2026-12-21T11:10:00.000Z', dateProven: true },
      { id: 'x8', contactId: 'c8', type: EVENT_TYPES.ACTION_RESCHEDULED, occurredAt: '2026-12-21T11:20:00.000Z', dateProven: true },
    ];
    const combined = computeDailyActivity(contacts, combinedEvents, {
      periodKey: 'today',
      todayYmd: '2026-12-21',
    });
    expect(combined.totals.approaches).toBe(1);
    expect(combined.totals.followups).toBe(1);
    expect(combined.totals.sales).toBe(1);
    expect(combined.totals.closures).toBe(2);
    expect(combined.totals.totalActions).toBe(3);
    expect(combined.activeDays).toBe(1);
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

describe('Desafio progressivo de abordagens', () => {
  function buildDayEvents(dateCounts) {
    const contacts = [];
    const events = [];
    let idx = 1;
    for (const [ymd, count] of Object.entries(dateCounts)) {
      for (let i = 0; i < count; i += 1) {
        const contactId = `dc-${idx}`;
        contacts.push({
          id: contactId,
          businessName: `Lead ${idx}`,
          niche: i % 2 === 0 ? 'Psicologia' : 'Odontologia',
          approachChannel: i % 2 === 0 ? 'WhatsApp' : 'Instagram',
        });
        events.push({
          id: `de-${idx}`,
          contactId,
          type: EVENT_TYPES.FIRST_APPROACH,
          occurredAt: `${ymd}T15:00:00.000Z`,
          dateProven: true,
          summary: 'Primeira abordagem',
        });
        idx += 1;
      }
    }
    return { contacts, events };
  }

  function makeRangeCounts(startDate, counts) {
    const map = {};
    counts.forEach((c, offset) => {
      map[addLocalDays(startDate, offset)] = c;
    });
    return map;
  }

  it('normaliza plano válido com defaults e rejeita inválido', () => {
    expect(normalizeApproachGoalPlan(null)).toBeNull();
    expect(normalizeApproachGoalPlan({})).toBeNull();
    expect(normalizeApproachGoalPlan({ startDate: '2026-13-40' })).toBeNull();

    expect(normalizeApproachGoalPlan({ startDate: '2026-12-01' })).toEqual({
      startDate: '2026-12-01',
      baseGoal: 10,
      step: 5,
      maxGoal: 50,
      demoteAfterFailures: 4,
      roundDays: 7,
      pauses: [],
    });

    expect(
      normalizeApproachGoalPlan({
        startDate: '2026-12-01',
        pauses: [
          { start: '2027-01-03', end: '2026-12-23' },
          { start: '2026-13-01', end: '2026-12-10' },
          { start: '2026-12-10', end: '2026-12-12' },
          null,
        ],
      }).pauses
    ).toEqual([
      { start: '2026-12-10', end: '2026-12-12' },
      { start: '2026-12-23', end: '2027-01-03' },
    ]);

    expect(
      normalizeApproachGoalPlan({ startDate: '2026-12-01', baseGoal: 80, maxGoal: 50 })
    ).toMatchObject({ baseGoal: 50, maxGoal: 50 });
  });

  it('sobe a meta para 15 após 7 dias perfeitos de 10', () => {
    const startDate = '2026-12-10';
    const todayYmd = '2026-12-17'; // dia 8
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [10, 10, 10, 10, 10, 10, 10])
    );

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.active).toBe(true);
    expect(res.todayGoal).toBe(15);
    expect(res.currentStreak).toBe(7);
    expect(res.bestStreak).toBe(7);
    expect(res.rounds[0].outcome).toBe('up');
    expect(res.currentRound.index).toBe(2);
    expect(res.currentRound.dayInRound).toBe(1);
  });

  it('repete a mesma meta quando há 1 falha na rodada', () => {
    const startDate = '2026-12-10';
    const todayYmd = '2026-12-17'; // dia 8
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [10, 10, 9, 10, 10, 10, 10])
    );

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.todayGoal).toBe(10);
    expect(res.rounds[0].outcome).toBe('repeat');
    expect(res.currentStreak).toBe(4);
    expect(res.bestStreak).toBe(4);

    const breakDay = res.weeks
      .flatMap((w) => w.days)
      .find((d) => d.date === addLocalDays(startDate, 2));
    expect(breakDay.status).toBe('missed');
    expect(breakDay.streakBreak).toBe(true);
  });

  it('reduz a meta após 4 falhas na rodada seguinte a uma promoção', () => {
    const startDate = '2026-12-03';
    const todayYmd = '2026-12-17'; // dia 15 (início da rodada 3)
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [
        10, 10, 10, 10, 10, 10, 10, // rodada 1 perfeita -> sobe para 15
        5, 5, 5, 5, 15, 15, 15, // rodada 2 com 4 falhas -> volta para 10
      ])
    );

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.rounds[0].outcome).toBe('up');
    expect(res.rounds[1].goal).toBe(15);
    expect(res.rounds[1].failedDays).toBe(4);
    expect(res.rounds[1].outcome).toBe('down');
    expect(res.todayGoal).toBe(10);
  });

  it('mantém o piso de 10 mesmo com 5 falhas', () => {
    const startDate = '2026-12-10';
    const todayYmd = '2026-12-17';
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [0, 2, 3, 4, 5, 10, 10])
    );

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.rounds[0].failedDays).toBe(5);
    expect(res.rounds[0].outcome).toBe('down');
    expect(res.todayGoal).toBe(10);
  });

  it('respeita o teto de 50 mesmo após rodadas perfeitas', () => {
    const startDate = '2026-12-03';
    const todayYmd = '2026-12-17';
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [
        45, 45, 45, 45, 45, 45, 45, // sobe para 50
        50, 50, 50, 50, 50, 50, 50, // permanece em 50
      ])
    );

    const res = computeApproachChallenge(
      contacts,
      events,
      { startDate, baseGoal: 45 },
      { todayYmd }
    );
    expect(res.rounds[0].outcome).toBe('up');
    expect(res.rounds[1].goal).toBe(50);
    expect(res.rounds[1].outcome).toBe('up');
    expect(res.todayGoal).toBe(50);
    expect(res.nextGoalIfPerfect).toBe(50);
  });

  it('trata hoje pendente sem quebrar a sequência nem avaliar rodada em curso', () => {
    const startDate = '2026-12-14';
    const todayYmd = '2026-12-17'; // dia 4 da rodada 1
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [10, 10, 10, 3])
    );

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.currentStreak).toBe(3);
    expect(res.bestStreak).toBe(3);
    expect(res.todayCount).toBe(3);
    expect(res.todayRemaining).toBe(7);
    expect(res.todayMet).toBe(false);
    expect(res.currentRound.outcome).toBeUndefined();
    expect(res.rounds[0].outcome).toBe('in-progress');
    expect(res.rounds[0].failedDays).toBe(0);
    expect(res.rounds[0].metDays).toBe(3);

    const todayCell = res.weeks.flatMap((w) => w.days).find((d) => d.date === todayYmd);
    expect(todayCell.status).toBe('today-pending');
  });

  it('marca dias anteriores ao startDate como before-start e fora da sequência', () => {
    const startDate = '2026-12-15';
    const todayYmd = '2026-12-17';
    const { contacts, events } = buildDayEvents({
      '2026-12-13': 12,
      '2026-12-14': 12,
      '2026-12-15': 10,
      '2026-12-16': 10,
      '2026-12-17': 10,
    });

    const res = computeApproachChallenge(contacts, events, { startDate }, { todayYmd });
    expect(res.currentStreak).toBe(3);
    expect(res.bestStreak).toBe(3);

    const dayBefore = res.weeks.flatMap((w) => w.days).find((d) => d.date === '2026-12-14');
    expect(dayBefore.status).toBe('before-start');
    expect(dayBefore.goal).toBeNull();
    expect(dayBefore.count).toBe(12);
  });

  it('gera grade com 20 semanas de 7 dias começando na segunda e terminando na semana de hoje', () => {
    const todayYmd = '2026-12-18';
    const res = computeApproachChallenge([], [], null, { todayYmd });

    expect(res.active).toBe(false);
    expect(res.weeks).toHaveLength(20);
    expect(res.weeks.every((w) => w.days.length === 7)).toBe(true);
    expect(parseLocalDate(res.weeks[0].days[0].date).getDay()).toBe(1); // segunda-feira
    const lastWeekDates = res.weeks[res.weeks.length - 1].days.map((d) => d.date);
    expect(lastWeekDates).toContain(todayYmd);
    const futureDay = res.weeks[res.weeks.length - 1].days.find((d) => d.date > todayYmd);
    expect(futureDay.status).toBe('future');
  });

  it('congela rodada e preserva sequência durante período de pausa', () => {
    const startDate = '2026-12-18';
    const todayYmd = '2026-12-26';
    const pauses = [{ start: '2026-12-23', end: '2027-01-03' }];
    const { contacts, events } = buildDayEvents(
      makeRangeCounts(startDate, [10, 10, 10, 10, 10, 0, 0, 0, 0])
    );

    const res = computeApproachChallenge(
      contacts,
      events,
      { startDate, pauses },
      { todayYmd }
    );

    expect(res.todayPaused).toBe(true);
    expect(res.activePause).toEqual({ start: '2026-12-23', end: '2027-01-03' });
    expect(res.resumeDate).toBe('2027-01-04');
    expect(res.currentStreak).toBe(5);
    expect(res.bestStreak).toBe(5);
    expect(res.rounds[0].failedDays).toBe(0);
    expect(res.rounds[0].metDays).toBe(5);
    expect(res.currentRound.dayInRound).toBe(5);
    expect(res.currentRound.dates[res.currentRound.dates.length - 1]).toBe('2027-01-05');

    const pausedDay = res.weeks.flatMap((w) => w.days).find((d) => d.date === '2026-12-23');
    expect(pausedDay.status).toBe('paused');
    expect(pausedDay.streakBreak).toBe(false);
    expect(pausedDay.goal).toBeNull();
  });

  it('retoma a mesma rodada após a pausa e sobe de meta ao completar 7 dias ativos', () => {
    const startDate = '2026-12-18';
    const todayYmd = '2027-01-06';
    const pauses = [{ start: '2026-12-23', end: '2027-01-03' }];
    const { contacts, events } = buildDayEvents({
      '2026-12-18': 10,
      '2026-12-19': 10,
      '2026-12-20': 10,
      '2026-12-21': 10,
      '2026-12-22': 10,
      '2027-01-04': 10,
      '2027-01-05': 10,
    });

    const res = computeApproachChallenge(
      contacts,
      events,
      { startDate, pauses },
      { todayYmd }
    );

    expect(res.todayPaused).toBe(false);
    expect(res.rounds[0].outcome).toBe('up');
    expect(res.rounds[0].end).toBe('2027-01-05');
    expect(res.todayGoal).toBe(15);
    expect(res.currentRound.index).toBe(2);
    expect(res.currentRound.dayInRound).toBe(1);
    expect(res.currentStreak).toBe(7);
  });
});
