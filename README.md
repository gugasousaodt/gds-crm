# GDS CRM

Aplicação web interna da GDS Digital para prospecção ativa, acompanhamento comercial e gestão de retornos e projetos de clientes.

## Como rodar no Windows (PowerShell)

Pré-requisito: Node.js 20+ e npm.

```powershell
# 1. Instalar dependências (na primeira vez)
npm install

# 2. Iniciar o servidor local de desenvolvimento
npm run dev
```

Depois de iniciar, abra o endereço exibido no terminal (em geral `http://localhost:5173`).

### Comandos adicionais

```powershell
# Rodar testes automatizados
npm test

# Verificar qualidade de código (ESLint)
npm run lint

# Gerar versão de produção
npm run build

# Visualizar o build de produção localmente
npm run preview
```

## Armazenamento, Supabase e backup

- **Backend na nuvem (Supabase)**: quando `.env.local` contém `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` (veja `.env.example`), o CRM exige login e grava contatos, histórico e configurações no PostgreSQL do Supabase com isolamento por usuário (RLS) e funções atômicas.
- **Modo local (IndexedDB)**: sem variáveis do Supabase, ou escolhendo continuar localmente na tela de login, os dados ficam salvos localmente no navegador (`gds_crm_db`).
- **Migrar dados locais para a nuvem**: após fazer login na conta Supabase, abra **Backup** e clique em **Importar dados locais para a nuvem** (ou exporte/restaure via JSON).
- **Backup JSON**: em **Backup**, clique em **Exportar backup JSON** (`gds-crm-backup-AAAA-MM-DD.json`) ou **Selecionar arquivo JSON** para restaurar arquivos da versão 2 ou legados da versão 1 com validação prévia e confirmação.
