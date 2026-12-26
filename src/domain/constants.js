export const WALLETS = {
  TRIAGE: 'Triagem',
  PROSPECTION: 'Prospecção',
  CLIENTS: 'Clientes',
  CLOSED: 'Encerrados',
};

export const VALID_WALLETS = [
  WALLETS.TRIAGE,
  WALLETS.PROSPECTION,
  WALLETS.CLIENTS,
  WALLETS.CLOSED,
];

export const DEFAULT_STAGES = {
  [WALLETS.TRIAGE]: ['Para avaliar'],
  [WALLETS.PROSPECTION]: [
    'A abordar',
    'Abordado',
    'Em conversa',
    'Prévia enviada',
    'Proposta enviada',
  ],
  [WALLETS.CLIENTS]: [
    'Briefing',
    'Desenvolvimento',
    'Aprovação',
    'Entregue',
    'Pós-venda',
  ],
  [WALLETS.CLOSED]: [
    'Negociação perdida',
    'Relacionamento encerrado',
  ],
};

export const STAGE_TO_MILESTONE_EVENT = {
  'Abordado': 'first_approach',
  'Em conversa': 'response',
  'Prévia enviada': 'preview_sent',
  'Proposta enviada': 'proposal_sent',
};

export const EVENT_TYPES = {
  FIRST_APPROACH: 'first_approach',
  FOLLOWUP_1: 'followup_1',
  FOLLOWUP_2: 'followup_2',
  BREAK_UP: 'break_up',
  RESPONSE: 'response',
  INTEREST: 'interest',
  PREVIEW_SENT: 'preview_sent',
  PROPOSAL_SENT: 'proposal_sent',
  SALE: 'sale',
  STAGE_CHANGE: 'stage_change',
  NOTE: 'note',
  ACTION_COMPLETED: 'action_completed',
  ACTION_RESCHEDULED: 'action_rescheduled',
  CLOSED_LOST: 'closed_lost',
  CLOSED_ENDED: 'closed_ended',
  LEGACY_NOTE: 'legacy_note',
};

export const EVENT_LABELS = {
  [EVENT_TYPES.FIRST_APPROACH]: 'Primeira abordagem',
  [EVENT_TYPES.FOLLOWUP_1]: 'Follow-up 1',
  [EVENT_TYPES.FOLLOWUP_2]: 'Follow-up 2',
  [EVENT_TYPES.BREAK_UP]: 'Break-up',
  [EVENT_TYPES.RESPONSE]: 'Resposta recebida',
  [EVENT_TYPES.INTEREST]: 'Interesse confirmado',
  [EVENT_TYPES.PREVIEW_SENT]: 'Prévia enviada',
  [EVENT_TYPES.PROPOSAL_SENT]: 'Proposta enviada',
  [EVENT_TYPES.SALE]: 'Venda registrada',
  [EVENT_TYPES.STAGE_CHANGE]: 'Mudança de etapa',
  [EVENT_TYPES.NOTE]: 'Nota',
  [EVENT_TYPES.ACTION_COMPLETED]: 'Ação concluída',
  [EVENT_TYPES.ACTION_RESCHEDULED]: 'Ação reagendada',
  [EVENT_TYPES.CLOSED_LOST]: 'Negociação perdida',
  [EVENT_TYPES.CLOSED_ENDED]: 'Relacionamento encerrado',
  [EVENT_TYPES.LEGACY_NOTE]: 'Histórico importado',
};

export const COMMERCIAL_EVENT_OPTIONS = [
  { type: EVENT_TYPES.NOTE, label: 'Nota' },
  { type: EVENT_TYPES.FIRST_APPROACH, label: 'Primeira abordagem' },
  { type: EVENT_TYPES.FOLLOWUP_1, label: 'Follow-up 1' },
  { type: EVENT_TYPES.FOLLOWUP_2, label: 'Follow-up 2' },
  { type: EVENT_TYPES.BREAK_UP, label: 'Break-up' },
  { type: EVENT_TYPES.RESPONSE, label: 'Resposta' },
  { type: EVENT_TYPES.INTEREST, label: 'Interesse' },
  { type: EVENT_TYPES.PREVIEW_SENT, label: 'Prévia enviada' },
  { type: EVENT_TYPES.PROPOSAL_SENT, label: 'Proposta enviada' },
];

export const CLOSURE_TYPES = {
  LOST: 'lost',
  COMPLETED_ENDED: 'completed_ended',
};

export const CLOSURE_TYPE_LABELS = {
  [CLOSURE_TYPES.LOST]: 'Negociação perdida',
  [CLOSURE_TYPES.COMPLETED_ENDED]: 'Relacionamento encerrado (projeto concluído)',
};

export const SUGGESTED_SOLUTIONS = [
  'Site institucional',
  'Landing page',
  'Minisite',
  'Redesign de site',
  'Página de apresentação',
];

export const SUGGESTED_ORIGINS = [
  'Prospecção ativa',
  'Indicação',
  'Instagram',
  'Google Maps',
  'Site GDS',
  'Contato anterior',
  'Evento ou rede local',
];

export const SUGGESTED_CHANNELS = [
  'WhatsApp',
  'Instagram',
  'E-mail',
  'Ligação',
  'Presencial',
];

export const SUGGESTED_NICHES = [
  'Saúde',
  'Estética',
  'Odontologia',
  'Advocacia',
  'Consultoria',
  'Mercado imobiliário',
  'Arquitetura',
  'Engenharia',
  'Contabilidade',
  'Psicologia',
];

export const SUGGESTED_CLOSURE_REASONS = {
  [CLOSURE_TYPES.LOST]: [
    'Sem resposta após retornos',
    'Sem orçamento no momento',
    'Priorizou outro projeto',
    'Fechou com outro fornecedor',
    'Sem fit com a solução',
    'Pediu para não receber novos contatos',
  ],
  [CLOSURE_TYPES.COMPLETED_ENDED]: [
    'Projeto entregue e encerrado',
    'Ciclo concluído sem demanda atual',
    'Cliente assumiu manutenção interna',
    'Pediu para não receber novos contatos',
  ],
};

export const NAV_ITEMS = {
  PRIMARY: [
    { id: 'hoje', label: 'Hoje', shortcut: '1' },
    { id: 'triagem', label: 'Triagem', shortcut: '2' },
    { id: 'prospeccao', label: 'Prospecção', shortcut: '3' },
    { id: 'clientes', label: 'Clientes', shortcut: '4' },
    { id: 'encerrados', label: 'Encerrados', shortcut: '5' },
  ],
  SECONDARY: [
    { id: 'indicadores', label: 'Indicadores', shortcut: '6' },
    { id: 'financeiro', label: 'Financeiro', shortcut: '7' },
    { id: 'mensagens', label: 'Mensagens', shortcut: '8' },
    { id: 'backup', label: 'Backup', shortcut: '9' },
  ],
};

export const BACKUP_SCHEMA_VERSION = 2;
