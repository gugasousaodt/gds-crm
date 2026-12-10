// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import App from '../App.jsx';
import { addLocalDays, getLocalDateString } from '../domain/dates.js';
import { DB_NAME, resetDatabaseConnection } from '../persistence/db.js';

async function clearMainDatabase() {
  await resetDatabaseConnection();
  await new Promise((resolve) => {
    const req = indexedDB.deleteDatabase(DB_NAME);
    req.onsuccess = () => resolve();
    req.onerror = () => resolve();
    req.onblocked = () => resolve();
  });
}

async function fillField(user, element, value) {
  await user.click(element);
  await user.clear(element);
  await user.paste(value);
}

describe('GDS CRM: Fluxos completos de interface e acessibilidade', () => {
  beforeEach(async () => {
    await clearMainDatabase();
  });

  afterEach(async () => {
    cleanup();
    await clearMainDatabase();
  });

  it('Fluxos 1, 2 e 3: Estado vazio, Escape + retorno de foco, cadastro mínimo, edição, recarga, fila Hoje e preservação de filtro', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);

    // Estado inicial vazio prioriza "Cadastrar primeiro lead"
    const firstLeadBtn = await screen.findByRole('button', { name: /Cadastrar primeiro lead/i });
    expect(firstLeadBtn).toBeTruthy();

    // Abre diálogo Novo lead e fecha com Escape, devolvendo foco ao botão de origem
    await user.click(firstLeadBtn);
    expect(await screen.findByRole('dialog')).toBeTruthy();
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(document.activeElement).toBe(firstLeadBtn);

    // Cadastra lead apenas com nome longo
    const longName = 'Clínica Odontológica Sorriso Integrado & Estética Avançada Ltda';
    await user.click(firstLeadBtn);
    const dialog = await screen.findByRole('dialog');
    await fillField(user, within(dialog).getByLabelText(/Nome do negócio ou da pessoa/i), longName);
    await user.click(within(dialog).getByRole('button', { name: 'Cadastrar lead' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // Navega para Prospecção e confirma o lead cadastrado
    await user.click(screen.getByRole('button', { name: /^Prospecção/i }));
    const openRowButtons = await screen.findAllByRole('button', { name: new RegExp(longName, 'i') });
    await user.click(openRowButtons[0]);

    // Edita na ficha lateral (seções Contato e Próxima ação vencida de duas linhas)
    const drawer = await screen.findByLabelText(`Ficha de ${longName}`);
    await user.click(within(drawer).getByRole('button', { name: /Definir ação/i }));
    const twoLineAction =
      'Pedir opinião sobre a prévia enviada e alinhar próximos ajustes da página institucional';
    const overdueDate = addLocalDays(getLocalDateString(), -4);
    await fillField(user, within(drawer).getByLabelText(/Descrição da próxima ação/i), twoLineAction);
    await fillField(user, within(drawer).getByLabelText(/Data da próxima ação/i), overdueDate);
    await user.click(within(drawer).getByRole('button', { name: 'Salvar ação' }));

    await user.click(within(drawer).getByRole('button', { name: /^Contato/i }));
    await fillField(user, within(drawer).getByLabelText('Nicho'), 'Odontologia');
    await fillField(user, within(drawer).getByLabelText('WhatsApp'), '(11) 98765-4321');
    await user.click(within(drawer).getByRole('button', { name: /Salvar ficha/i }));

    await waitFor(() => {
      expect(within(drawer).queryByText('Alterações não salvas')).toBeNull();
    });

    // Simula recarga completa da aplicação (desmonta e remonta)
    unmount();
    render(<App />);

    // Na tela Hoje, o lead aparece em Atrasados com indicação textual explícita de atraso
    expect(await screen.findByText(/Atrasado há 4 dias/i)).toBeTruthy();
    expect(screen.getByText(twoLineAction)).toBeTruthy();

    // Cria segundo lead para hoje e testa Concluir na fila Hoje
    await user.click(screen.getAllByRole('button', { name: /Novo lead/i })[0]);
    const dialog2 = await screen.findByRole('dialog');
    await fillField(
      user,
      within(dialog2).getByLabelText(/Nome do negócio ou da pessoa/i),
      'Studio Forma'
    );
    await fillField(
      user,
      within(dialog2).getByLabelText('Próxima ação'),
      'Confirmar recebimento da proposta'
    );
    await user.click(within(dialog2).getByRole('button', { name: 'Marcar para hoje' }));
    await user.click(within(dialog2).getByRole('button', { name: 'Cadastrar lead' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(await screen.findByText('Studio Forma')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Concluir ação de Studio Forma' }));
    const completeDialog = await screen.findByRole('dialog');
    await fillField(
      user,
      within(completeDialog).getByLabelText(/Resumo do que aconteceu/i),
      'Cliente confirmou leitura.'
    );
    await user.click(within(completeDialog).getByRole('button', { name: 'Confirmar conclusão' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(screen.queryByRole('button', { name: 'Concluir ação de Studio Forma' })).toBeNull();

    // Fluxo 3: Filtra Prospecção, abre ficha, fecha com Escape e preserva busca + foco
    await user.click(screen.getByRole('button', { name: /^Prospecção/i }));
    const searchInput = await screen.findByLabelText(/Buscar por negócio/i);
    await fillField(user, searchInput, 'Sorriso');
    expect(screen.queryByText('Studio Forma')).toBeNull();

    const filteredBtn = screen.getAllByRole('button', { name: new RegExp(longName, 'i') })[0];
    await user.click(filteredBtn);
    expect(await screen.findByLabelText(`Ficha de ${longName}`)).toBeTruthy();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByLabelText(`Ficha de ${longName}`)).toBeNull();
    });
    expect(searchInput.value).toBe('Sorriso');
    expect(document.activeElement).toBe(filteredBtn);
  }, 15000);

  it('Fluxos 4, 5 e 6: Funil completo, venda direta sem proposta, indicadores com numerador/denominador e encerramento removendo agenda', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Indicadores vazios exibem "-" quando denominador é zero
    await user.click(screen.getByRole('button', { name: /^Indicadores/i }));
    expect(await screen.findByText('Taxas da coorte')).toBeTruthy();
    expect(screen.getAllByText('0 / 0').length).toBe(4);
    expect(screen.getAllByText('-').length).toBeGreaterThanOrEqual(4);

    // Lead A: abordagem -> resposta -> prévia -> proposta -> venda
    await user.click(screen.getAllByRole('button', { name: /Novo lead/i })[0]);
    let leadDialog = await screen.findByRole('dialog');
    await fillField(
      user,
      within(leadDialog).getByLabelText(/Nome do negócio ou da pessoa/i),
      'Clínica Lume'
    );
    await fillField(user, within(leadDialog).getByLabelText('Nicho'), 'Saúde');
    await user.click(within(leadDialog).getByRole('button', { name: 'Salvar e abrir ficha' }));

    let drawer = await screen.findByLabelText('Ficha de Clínica Lume');
    const stageSelectA = within(drawer).getByLabelText('Etapa atual');
    await user.selectOptions(stageSelectA, 'Abordado');
    await user.selectOptions(stageSelectA, 'Em conversa');
    await user.selectOptions(stageSelectA, 'Prévia enviada');
    await user.selectOptions(stageSelectA, 'Proposta enviada');

    await user.click(within(drawer).getByRole('button', { name: 'Registrar fechamento' }));
    const saleDialogA = await screen.findByRole('dialog');
    await fillField(
      user,
      within(saleDialogA).getByLabelText('Serviço contratado'),
      'Site institucional'
    );
    await fillField(user, within(saleDialogA).getByLabelText('Valor contratado (R$)'), '4800');
    await fillField(user, within(saleDialogA).getByLabelText('Valor já recebido (R$)'), '2400');
    await user.click(within(saleDialogA).getByRole('button', { name: 'Confirmar fechamento' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.keyboard('{Escape}');

    // Lead B: abordagem -> venda DIRETA sem proposta
    await user.click(screen.getAllByRole('button', { name: /Novo lead/i })[0]);
    leadDialog = await screen.findByRole('dialog');
    await fillField(
      user,
      within(leadDialog).getByLabelText(/Nome do negócio ou da pessoa/i),
      'Arquitetura Norte'
    );
    await fillField(user, within(leadDialog).getByLabelText('Nicho'), 'Arquitetura');
    await user.click(within(leadDialog).getByRole('button', { name: 'Salvar e abrir ficha' }));

    drawer = await screen.findByLabelText('Ficha de Arquitetura Norte');
    await user.selectOptions(within(drawer).getByLabelText('Etapa atual'), 'Abordado');
    await user.click(within(drawer).getByRole('button', { name: 'Registrar fechamento' }));
    const saleDialogB = await screen.findByRole('dialog');
    await fillField(user, within(saleDialogB).getByLabelText('Serviço contratado'), 'Landing page');
    await fillField(user, within(saleDialogB).getByLabelText('Valor contratado (R$)'), '2500');
    await user.click(within(saleDialogB).getByRole('button', { name: 'Confirmar fechamento' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.keyboard('{Escape}');

    // Lead C: abordagem -> proposta (sem venda) + retorno hoje -> encerrar com não contatar
    await user.click(screen.getAllByRole('button', { name: /Novo lead/i })[0]);
    leadDialog = await screen.findByRole('dialog');
    await fillField(
      user,
      within(leadDialog).getByLabelText(/Nome do negócio ou da pessoa/i),
      'Advocacia Vértice'
    );
    await fillField(user, within(leadDialog).getByLabelText('Próxima ação'), 'Retornar proposta');
    await user.click(within(leadDialog).getByRole('button', { name: 'Marcar para hoje' }));
    await user.click(within(leadDialog).getByRole('button', { name: 'Salvar e abrir ficha' }));

    drawer = await screen.findByLabelText('Ficha de Advocacia Vértice');
    await user.selectOptions(within(drawer).getByLabelText('Etapa atual'), 'Abordado');
    await user.selectOptions(within(drawer).getByLabelText('Etapa atual'), 'Proposta enviada');

    // Confere Indicadores: Fechamento de propostas = 1 / 2 (50,0%) e Conversão total = 2 / 3 (66,7%)
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: /^Indicadores/i }));
    expect(await screen.findByText('50,0%')).toBeTruthy();
    expect(screen.getByText('1 / 2')).toBeTruthy();
    expect(screen.getAllByText('66,7%').length).toBe(2);
    expect(screen.getAllByText('2 / 3').length).toBe(2);

    // Confere Hoje -> Advocacia Vértice está na fila -> Encerra com Não contatar -> sai de Hoje
    await user.click(screen.getByRole('button', { name: /^Hoje/i }));
    const todayBtn = await screen.findByRole('button', { name: /^Advocacia Vértice/i });
    await user.click(todayBtn);
    drawer = await screen.findByLabelText('Ficha de Advocacia Vértice');
    await user.click(within(drawer).getByRole('button', { name: 'Encerrar' }));
    const closeDialog = await screen.findByRole('dialog');
    await user.click(
      within(closeDialog).getByLabelText(/não receber novos contatos comerciais/i)
    );
    await user.click(within(closeDialog).getByRole('button', { name: 'Confirmar encerramento' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: /Advocacia Vértice/i })).toBeNull();

    // Confere em Encerrados
    await user.click(screen.getByRole('button', { name: /^Encerrados/i }));
    expect(await screen.findAllByText('Advocacia Vértice')).toBeTruthy();
    expect(screen.getAllByText('Não contatar').length).toBeGreaterThanOrEqual(1);
  }, 15000);

  it('Fluxo 7: Tela de Backup rejeita arquivo inválido preservando base e importa backup legado v1', async () => {
    const user = userEvent.setup();
    render(<App />);

    // Cria 1 lead inicial
    await user.click(await screen.findByRole('button', { name: /Cadastrar primeiro lead/i }));
    const leadDialog = await screen.findByRole('dialog');
    await fillField(
      user,
      within(leadDialog).getByLabelText(/Nome do negócio ou da pessoa/i),
      'Base Original'
    );
    await user.click(within(leadDialog).getByRole('button', { name: 'Cadastrar lead' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    await user.click(screen.getByRole('button', { name: /^Backup/i }));
    expect(await screen.findByText(/Armazenamento local neste navegador/i)).toBeTruthy();

    const fileInput = document.getElementById('backup-file-input');

    // Envia arquivo inválido
    const badFile = new File(['{ inválido'], 'quebrado.json', { type: 'application/json' });
    await user.upload(fileInput, badFile);
    expect(await screen.findByText(/Seus dados atuais foram preservados intactos/i)).toBeTruthy();

    // Envia backup legado v1 válido
    const legacyPayload = JSON.stringify({
      version: 1,
      contacts: [
        {
          id: 'leg-01',
          name: 'Instituto Solaris',
          niche: 'Odontologia',
          contact: '@institutosolaris',
          group: 'Prospecção',
          stage: 'Etapa Legada Especial',
          action: 'Retomar conversa',
          due: '2026-12-18',
          history: ['Primeiro contato feito antes da migração'],
        },
      ],
    });
    const goodFile = new File([legacyPayload], 'legado-v1.json', { type: 'application/json' });
    await user.upload(fileInput, goodFile);

    // Diálogo de confirmação exibe base atual vs arquivo a importar e oferece exportar base atual
    const confirmDialog = await screen.findByRole('dialog');
    expect(within(confirmDialog).getByText(/Exportar base atual/i)).toBeTruthy();
    expect(within(confirmDialog).getByText(/Backup legado detectado/i)).toBeTruthy();
    await user.click(
      within(confirmDialog).getByRole('button', { name: 'Substituir base e restaurar' })
    );

    expect(await screen.findByText(/Restauração concluída: 1 contatos e 1 registros/i)).toBeTruthy();

    // Confere em Prospecção o registro importado com etapa personalizada e histórico legado
    await user.click(screen.getByRole('button', { name: /^Prospecção/i }));
    const importedRow = (
      await screen.findAllByRole('button', { name: /Instituto Solaris/i })
    )[0];
    await user.click(importedRow);
    const drawer = await screen.findByLabelText('Ficha de Instituto Solaris');
    expect(
      within(drawer).getAllByText('Primeiro contato feito antes da migração').length
    ).toBeGreaterThanOrEqual(1);
    expect(within(drawer).getByLabelText('Etapa atual').value).toBe('Etapa Legada Especial');
  }, 15000);
});
