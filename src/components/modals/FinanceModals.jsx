import { useEffect, useMemo, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  buildInstallmentsForSale,
  createExpenseRecord,
  createMonthlyGoalRecord,
  createProductPriceRecord,
  createProductRecord,
  createReceivableRecord,
  createRecurrenceRecord,
  createSaleRecord,
  EXPENSE_TYPES,
  getEffectiveProductPrice,
  getEffectiveProductPriceForMonth,
  PAYMENT_METHODS,
  RECURRENCE_STATUSES,
  roundMoney,
  SALE_STATUSES,
  SUGGESTED_EXPENSE_CATEGORIES,
  SUGGESTED_PRODUCT_CATEGORIES,
  SUGGESTED_SALE_CHANNELS,
} from '../../domain/finance.js';
import { addLocalDays, formatLocalDateShort, getLocalDateString } from '../../domain/dates.js';
import { formatBRL, getContactDisplayName, parseCurrencyInput } from '../../domain/formatters.js';
import { ModalDialog } from '../ui/Dialog.jsx';
import { Button } from '../ui/Button.jsx';
import { ComboInput } from '../ui/ComboInput.jsx';

const inputClass =
  'h-[38px] w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none';
const textareaClass =
  'w-full rounded-[6px] border border-brand-stone bg-brand-white px-3 py-2 text-[14px] text-brand-black focus:border-brand-accent focus:outline-none';
const comboInputClass = 'h-[38px] py-2 focus:border-brand-accent';
const labelClass = 'block text-[12px] font-medium text-brand-graphite mb-1';

export function SaleModal({
  open,
  onOpenChange,
  editingSale = null,
  prefillContact = null,
  contacts = [],
  products = [],
  productPrices = [],
  existingSales = [],
  onSaveSaleWithReceivables,
  onSaveSale,
  onDeleteSale,
}) {
  const isEditing = Boolean(editingSale);
  const today = getLocalDateString();

  const [contactId, setContactId] = useState('');
  const [clientName, setClientName] = useState('');
  const [productId, setProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [saleDate, setSaleDate] = useState(today);
  const [quantity, setQuantity] = useState('1');
  const [listPriceInput, setListPriceInput] = useState('');
  const [discountInput, setDiscountInput] = useState('0');
  const [surchargeInput, setSurchargeInput] = useState('0');
  const [channel, setChannel] = useState('Prospecção ativa');
  const [status, setStatus] = useState('Fechada');
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [deliveredAt, setDeliveredAt] = useState('');
  const [notes, setNotes] = useState('');

  // Geração automática de parcelas (somente na criação)
  const [installmentMode, setInstallmentMode] = useState('integral');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [firstDueDate, setFirstDueDate] = useState(today);
  const [secondDueDate, setSecondDueDate] = useState(addLocalDays(today, 15));
  const [markFirstPaid, setMarkFirstPaid] = useState(false);
  const [firstCardFeeInput, setFirstCardFeeInput] = useState('0');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => p.active || p.id === productId),
    [products, productId]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editingSale) {
      setContactId(editingSale.contactId || '');
      setClientName(editingSale.clientName || '');
      setProductId(editingSale.productId || '');
      setProductName(editingSale.productName || '');
      setSaleDate(editingSale.saleDate || today);
      setQuantity(String(editingSale.quantity || 1));
      setListPriceInput(String(editingSale.listPrice ?? ''));
      setDiscountInput(String(editingSale.discount ?? 0));
      setSurchargeInput(String(editingSale.surcharge ?? 0));
      setChannel(editingSale.channel || '');
      setStatus(editingSale.status || 'Fechada');
      setExpectedDeliveryDate(editingSale.expectedDeliveryDate || '');
      setDeliveredAt(editingSale.deliveredAt || '');
      setNotes(editingSale.notes || '');
      return;
    }

    const defaultContact = prefillContact || null;
    const defaultProduct = products.find((p) => p.active) || null;
    const initialPrice = defaultProduct
      ? getEffectiveProductPrice(productPrices, defaultProduct.id, today)
      : null;

    setContactId(defaultContact?.id || '');
    setClientName(defaultContact ? getContactDisplayName(defaultContact) : '');
    setProductId(defaultProduct?.id || '');
    setProductName(defaultProduct?.name || '');
    setSaleDate(today);
    setQuantity('1');
    setListPriceInput(initialPrice ? String(initialPrice.listPrice) : '');
    setDiscountInput('0');
    setSurchargeInput('0');
    setChannel(defaultContact?.approachChannel || 'Prospecção ativa');
    setStatus('Fechada');
    setExpectedDeliveryDate('');
    setDeliveredAt('');
    setNotes('');
    setInstallmentMode('integral');
    setPaymentMethod('PIX');
    setFirstDueDate(today);
    setSecondDueDate(addLocalDays(today, 15));
    setMarkFirstPaid(false);
    setFirstCardFeeInput('0');
  }, [open, editingSale, prefillContact, products, productPrices, today]);

  const handleSelectContact = (nextId) => {
    setContactId(nextId);
    const found = contacts.find((c) => c.id === nextId);
    if (found) {
      setClientName(getContactDisplayName(found));
      if (found.approachChannel && !channel) setChannel(found.approachChannel);
    }
  };

  const handleSelectProduct = (nextId) => {
    setProductId(nextId);
    const found = products.find((p) => p.id === nextId);
    if (found) {
      setProductName(found.name);
      const eff = getEffectiveProductPrice(productPrices, found.id, saleDate || today);
      if (eff) setListPriceInput(String(eff.listPrice));
    }
  };

  const handleSaleDateChange = (nextDate) => {
    setSaleDate(nextDate);
    if (!isEditing && nextDate) {
      setFirstDueDate(nextDate);
      if (productId) {
        const eff = getEffectiveProductPrice(productPrices, productId, nextDate);
        if (eff) setListPriceInput(String(eff.listPrice));
      }
    }
  };

  const qtyNum = Math.max(1, Number(quantity) || 1);
  const priceNum = parseCurrencyInput(listPriceInput) || 0;
  const discountNum = parseCurrencyInput(discountInput) || 0;
  const surchargeNum = parseCurrencyInput(surchargeInput) || 0;
  const computedTotal = Math.max(0, roundMoney(qtyNum * priceNum - discountNum + surchargeNum));

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!clientName.trim()) {
      setError('Informe o nome do cliente.');
      return;
    }
    if (!productName.trim()) {
      setError('Informe ou selecione o serviço vendido.');
      return;
    }
    if (computedTotal <= 0) {
      setError('O valor total da venda deve ser maior que zero.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      if (isEditing) {
        const updated = createSaleRecord(
          {
            ...editingSale,
            contactId: contactId || null,
            clientName,
            productId: productId || null,
            productName,
            saleDate,
            quantity: qtyNum,
            listPrice: priceNum,
            discount: discountNum,
            surcharge: surchargeNum,
            totalValue: computedTotal,
            channel,
            status,
            expectedDeliveryDate,
            deliveredAt,
            notes,
            updatedAt: nowIso,
          },
          existingSales,
          nowIso
        );
        await onSaveSale(updated);
      } else {
        const sale = createSaleRecord(
          {
            contactId: contactId || null,
            clientName,
            productId: productId || null,
            productName,
            saleDate,
            quantity: qtyNum,
            listPrice: priceNum,
            discount: discountNum,
            surcharge: surchargeNum,
            totalValue: computedTotal,
            channel,
            status,
            expectedDeliveryDate,
            deliveredAt,
            notes,
          },
          existingSales,
          nowIso
        );
        const receivables = buildInstallmentsForSale({
          sale,
          mode: installmentMode,
          firstDueDate,
          secondDueDate,
          paymentMethod,
          markFirstPaid,
          firstCardFee: parseCurrencyInput(firstCardFeeInput) || 0,
          nowIso,
        });
        await onSaveSaleWithReceivables(sale, receivables);
      }
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a venda.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingSale || !onDeleteSale) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteSale(editingSale.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir a venda.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? `Editar venda ${editingSale.code}` : 'Registrar venda'}
      description="Os valores alimentam automaticamente faturamento, metas e fluxo de caixa."
      maxWidthClass="max-w-[580px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Vincular a contato do CRM (opcional)</label>
            <select
              className={inputClass}
              value={contactId}
              onChange={(e) => handleSelectContact(e.target.value)}
            >
              <option value="">Cliente avulso (sem vínculo)</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {getContactDisplayName(c)} ({c.group})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nome do cliente *</label>
            <input
              type="text"
              className={inputClass}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Ex.: Clínica Exemplo"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Serviço do catálogo</label>
            <select
              className={inputClass}
              value={productId}
              onChange={(e) => handleSelectProduct(e.target.value)}
            >
              <option value="">Personalizado (digitar abaixo)</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nome do serviço *</label>
            <input
              type="text"
              className={inputClass}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Ex.: Landing Page"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={labelClass}>Data da venda</label>
            <input
              type="date"
              className={inputClass}
              value={saleDate}
              onChange={(e) => handleSaleDateChange(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Qtd.</label>
            <input
              type="number"
              min="1"
              step="1"
              className={inputClass}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Preço unitário (R$)</label>
            <input
              type="text"
              className={inputClass}
              value={listPriceInput}
              onChange={(e) => setListPriceInput(e.target.value)}
              placeholder="497,00"
            />
          </div>
          <div>
            <label className={labelClass}>Total líquido</label>
            <div className="flex h-[38px] items-center rounded-[6px] border border-brand-stone bg-brand-ivory px-3 text-[14px] font-semibold tabular-nums text-brand-black">
              {formatBRL(computedTotal)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={labelClass}>Desconto (R$)</label>
            <input
              type="text"
              className={inputClass}
              value={discountInput}
              onChange={(e) => setDiscountInput(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Acréscimo (R$)</label>
            <input
              type="text"
              className={inputClass}
              value={surchargeInput}
              onChange={(e) => setSurchargeInput(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Canal</label>
            <ComboInput
              value={channel}
              onChange={setChannel}
              options={SUGGESTED_SALE_CHANNELS}
              placeholder="Selecione ou digite"
              inputClassName={comboInputClass}
            />
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select
              className={inputClass}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {SALE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Previsão de entrega</label>
            <input
              type="date"
              className={inputClass}
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Data de entrega real</label>
            <input
              type="date"
              className={inputClass}
              value={deliveredAt}
              onChange={(e) => setDeliveredAt(e.target.value)}
            />
          </div>
        </div>

        {!isEditing ? (
          <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3.5 space-y-3">
            <div className="editorial-label text-[11px] text-brand-muted">
              Parcelas de recebimento
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className={labelClass}>Condição de pagamento</label>
                <select
                  className={inputClass}
                  value={installmentMode}
                  onChange={(e) => setInstallmentMode(e.target.value)}
                >
                  <option value="integral">À vista (1 parcela de 100%)</option>
                  <option value="split_50_50">50% entrada + 50% entrega</option>
                  <option value="none">Cadastrar parcelas manualmente depois</option>
                </select>
              </div>
              <div>
                <label className={labelClass}>Forma de pagamento</label>
                <select
                  className={inputClass}
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                >
                  {PAYMENT_METHODS.map((pm) => (
                    <option key={pm} value={pm}>
                      {pm}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {installmentMode !== 'none' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={labelClass}>
                    {installmentMode === 'split_50_50' ? 'Vencimento entrada (50%)' : 'Vencimento'}
                  </label>
                  <input
                    type="date"
                    className={inputClass}
                    value={firstDueDate}
                    onChange={(e) => setFirstDueDate(e.target.value)}
                  />
                </div>
                {installmentMode === 'split_50_50' ? (
                  <div>
                    <label className={labelClass}>Vencimento entrega (50%)</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={secondDueDate}
                      onChange={(e) => setSecondDueDate(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}

            {installmentMode !== 'none' ? (
              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-[13px] text-brand-black cursor-pointer">
                  <input
                    type="checkbox"
                    checked={markFirstPaid}
                    onChange={(e) => setMarkFirstPaid(e.target.checked)}
                    className="h-4 w-4 accent-brand-black"
                  />
                  <span>
                    {installmentMode === 'split_50_50'
                      ? 'Entrada de 50% já recebida'
                      : 'Pagamento já recebido'}
                  </span>
                </label>
                {markFirstPaid && paymentMethod === 'Cartão' ? (
                  <div className="flex items-center gap-2">
                    <label className="text-[12px] text-brand-muted">Taxa cartão (R$):</label>
                    <input
                      type="text"
                      className="w-24 rounded-[6px] border border-brand-stone bg-brand-white px-2 py-1 text-[13px]"
                      value={firstCardFeeInput}
                      onChange={(e) => setFirstCardFeeInput(e.target.value)}
                    />
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}

        <div>
          <label className={labelClass}>Observações</label>
          <textarea
            rows={2}
            className={textareaClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Detalhes comerciais ou de entrega..."
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {isEditing && onDeleteSale ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir venda'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : isEditing ? 'Salvar alterações' : 'Registrar venda'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function ReceivableModal({
  open,
  onOpenChange,
  editingReceivable = null,
  sales = [],
  onSave,
  onDeleteReceivable,
}) {
  const isEditing = Boolean(editingReceivable);
  const today = getLocalDateString();

  const [saleId, setSaleId] = useState('');
  const [installmentLabel, setInstallmentLabel] = useState('Integral');
  const [dueDate, setDueDate] = useState(today);
  const [expectedInput, setExpectedInput] = useState('');
  const [receivedDate, setReceivedDate] = useState('');
  const [receivedInput, setReceivedInput] = useState('');
  const [cardFeeInput, setCardFeeInput] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editingReceivable) {
      setSaleId(editingReceivable.saleId || '');
      setInstallmentLabel(editingReceivable.installmentLabel || 'Integral');
      setDueDate(editingReceivable.dueDate || today);
      setExpectedInput(String(editingReceivable.expectedAmount ?? ''));
      setReceivedDate(editingReceivable.receivedDate || '');
      setReceivedInput(
        editingReceivable.receivedAmount > 0 ? String(editingReceivable.receivedAmount) : ''
      );
      setCardFeeInput(String(editingReceivable.cardFee ?? 0));
      setPaymentMethod(editingReceivable.paymentMethod || 'PIX');
      setNotes(editingReceivable.notes || '');
      return;
    }

    setSaleId(sales[0]?.id || '');
    setInstallmentLabel('Parcela');
    setDueDate(today);
    setExpectedInput('');
    setReceivedDate('');
    setReceivedInput('');
    setCardFeeInput('0');
    setPaymentMethod('PIX');
    setNotes('');
  }, [open, editingReceivable, sales, today]);

  const handleMarkFullReceived = () => {
    const expected = parseCurrencyInput(expectedInput) || 0;
    const fee = parseCurrencyInput(cardFeeInput) || 0;
    setReceivedDate(receivedDate || today);
    setReceivedInput(String(Math.max(0, roundMoney(expected - fee))));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const expectedAmount = parseCurrencyInput(expectedInput);
    if (!expectedAmount || expectedAmount <= 0) {
      setError('Informe um valor previsto válido.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const record = createReceivableRecord(
        {
          ...(editingReceivable || {}),
          saleId: editingReceivable?.recurrenceId ? null : saleId || null,
          installmentLabel,
          dueDate,
          expectedAmount,
          receivedDate,
          receivedAmount: parseCurrencyInput(receivedInput) || 0,
          cardFee: parseCurrencyInput(cardFeeInput) || 0,
          paymentMethod,
          notes,
          updatedAt: nowIso,
        },
        nowIso
      );
      await onSave(record);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar o recebimento.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingReceivable || !onDeleteReceivable) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteReceivable(editingReceivable.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir o recebimento.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar ou baixar recebimento' : 'Novo recebimento'}
      description="Informe a data e o valor líquido recebido para atualizar o caixa."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {editingReceivable?.recurrenceId ? (
            <div>
              <label className={labelClass}>Origem</label>
              <div className="flex h-[38px] items-center rounded-[6px] border border-brand-stone bg-brand-ivory px-3 text-[13px] font-medium text-brand-graphite">
                Contrato recorrente (mensalidade)
              </div>
            </div>
          ) : (
            <div>
              <label className={labelClass}>Venda vinculada</label>
              <select
                className={inputClass}
                value={saleId}
                onChange={(e) => setSaleId(e.target.value)}
              >
                <option value="">Sem vínculo</option>
                {sales.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.code} ({s.clientName} - {s.productName})
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className={labelClass}>Descrição da parcela</label>
            <input
              type="text"
              className={inputClass}
              value={installmentLabel}
              onChange={(e) => setInstallmentLabel(e.target.value)}
              placeholder="Ex.: Entrada 50%"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>Vencimento</label>
            <input
              type="date"
              className={inputClass}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Valor previsto (R$) *</label>
            <input
              type="text"
              className={inputClass}
              value={expectedInput}
              onChange={(e) => setExpectedInput(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Forma</label>
            <select
              className={inputClass}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="editorial-label text-[11px] text-brand-muted">Baixa do recebimento</span>
            <button
              type="button"
              onClick={handleMarkFullReceived}
              className="text-[12px] font-medium text-brand-accent hover:underline cursor-pointer"
            >
              Preencher quitação total hoje
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass}>Data recebimento</label>
              <input
                type="date"
                className={inputClass}
                value={receivedDate}
                onChange={(e) => setReceivedDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass}>Valor líquido recebido (R$)</label>
              <input
                type="text"
                className={inputClass}
                value={receivedInput}
                onChange={(e) => setReceivedInput(e.target.value)}
                placeholder="0,00"
              />
            </div>
            <div>
              <label className={labelClass}>Taxa do cartão (R$)</label>
              <input
                type="text"
                className={inputClass}
                value={cardFeeInput}
                onChange={(e) => setCardFeeInput(e.target.value)}
                placeholder="0,00"
              />
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass}>Observações</label>
          <input
            type="text"
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {isEditing && onDeleteReceivable ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir recebimento'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar recebimento'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function ExpenseModal({
  open,
  onOpenChange,
  editingExpense = null,
  sales = [],
  onSave,
  onDeleteExpense,
}) {
  const isEditing = Boolean(editingExpense);
  const today = getLocalDateString();

  const [expenseDate, setExpenseDate] = useState(today);
  const [dueDate, setDueDate] = useState(today);
  const [category, setCategory] = useState('Ferramentas');
  const [description, setDescription] = useState('');
  const [expenseType, setExpenseType] = useState('Operacional fixa');
  const [saleId, setSaleId] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [paidDate, setPaidDate] = useState('');
  const [paidAmountInput, setPaidAmountInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editingExpense) {
      setExpenseDate(editingExpense.expenseDate || today);
      setDueDate(editingExpense.dueDate || '');
      setCategory(editingExpense.category || 'Ferramentas');
      setDescription(editingExpense.description || '');
      setExpenseType(editingExpense.expenseType || 'Operacional fixa');
      setSaleId(editingExpense.saleId || '');
      setAmountInput(String(editingExpense.amount ?? ''));
      setPaidDate(editingExpense.paidDate || '');
      setPaidAmountInput(editingExpense.paidAmount > 0 ? String(editingExpense.paidAmount) : '');
      setNotes(editingExpense.notes || '');
      return;
    }

    setExpenseDate(today);
    setDueDate(today);
    setCategory('Ferramentas');
    setDescription('');
    setExpenseType('Operacional fixa');
    setSaleId('');
    setAmountInput('');
    setPaidDate('');
    setPaidAmountInput('');
    setNotes('');
  }, [open, editingExpense, today]);

  const handleMarkPaid = () => {
    setPaidDate(paidDate || today);
    setPaidAmountInput(amountInput);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const amount = parseCurrencyInput(amountInput);
    if (!description.trim()) {
      setError('Informe a descrição da despesa.');
      return;
    }
    if (!amount || amount <= 0) {
      setError('Informe um valor válido.');
      return;
    }
    if (expenseType === 'Custo direto' && !saleId) {
      setError('Para custo direto, selecione a venda vinculada.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const record = createExpenseRecord(
        {
          ...(editingExpense || {}),
          expenseDate,
          dueDate,
          category,
          description,
          expenseType,
          saleId: expenseType === 'Custo direto' ? saleId : null,
          amount,
          paidDate,
          paidAmount: parseCurrencyInput(paidAmountInput) || 0,
          notes,
          updatedAt: nowIso,
        },
        nowIso
      );
      await onSave(record);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a despesa.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingExpense || !onDeleteExpense) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteExpense(editingExpense.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir a despesa.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar despesa' : 'Nova despesa'}
      description="Custos diretos abatem o lucro bruto da venda; despesas operacionais entram no resultado mensal."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Tipo</label>
            <select
              className={inputClass}
              value={expenseType}
              onChange={(e) => setExpenseType(e.target.value)}
            >
              {EXPENSE_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Categoria</label>
            <ComboInput
              value={category}
              onChange={setCategory}
              options={SUGGESTED_EXPENSE_CATEGORIES}
              placeholder="Selecione ou digite"
              inputClassName={comboInputClass}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Descrição *</label>
          <input
            type="text"
            className={inputClass}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Ex.: Assinatura Canva Pro"
            required
          />
        </div>

        {expenseType === 'Custo direto' ? (
          <div>
            <label className={labelClass}>Venda vinculada *</label>
            <select
              className={inputClass}
              value={saleId}
              onChange={(e) => setSaleId(e.target.value)}
              required
            >
              <option value="">Selecione a venda...</option>
              {sales.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.code} ({s.clientName} - {s.productName})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>Data lançamento</label>
            <input
              type="date"
              className={inputClass}
              value={expenseDate}
              onChange={(e) => setExpenseDate(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Vencimento</label>
            <input
              type="date"
              className={inputClass}
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
            />
          </div>
          <div>
            <label className={labelClass}>Valor (R$) *</label>
            <input
              type="text"
              className={inputClass}
              value={amountInput}
              onChange={(e) => setAmountInput(e.target.value)}
              required
            />
          </div>
        </div>

        <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3.5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="editorial-label text-[11px] text-brand-muted">Pagamento</span>
            <button
              type="button"
              onClick={handleMarkPaid}
              className="text-[12px] font-medium text-brand-accent hover:underline cursor-pointer"
            >
              Marcar como paga hoje
            </button>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Data do pagamento</label>
              <input
                type="date"
                className={inputClass}
                value={paidDate}
                onChange={(e) => setPaidDate(e.target.value)}
              />
            </div>
            <div>
              <label className={labelClass}>Valor pago (R$)</label>
              <input
                type="text"
                className={inputClass}
                value={paidAmountInput}
                onChange={(e) => setPaidAmountInput(e.target.value)}
                placeholder="0,00"
              />
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass}>Observações</label>
          <input
            type="text"
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {isEditing && onDeleteExpense ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir despesa'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar despesa'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function ProductModal({
  open,
  onOpenChange,
  editingProduct = null,
  existingProducts = [],
  existingPrices = [],
  onSave,
  onSavePrice,
  onDeletePrice,
  onDeleteProduct,
}) {
  const isEditing = Boolean(editingProduct);
  const today = getLocalDateString();

  const [name, setName] = useState('');
  const [category, setCategory] = useState('Serviço digital');
  const [active, setActive] = useState(true);
  const [initialPriceInput, setInitialPriceInput] = useState('');
  const [priceStartDate, setPriceStartDate] = useState(today.slice(0, 7) + '-01');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Nova vigência de preço dentro do modal de edição
  const [showNewPriceForm, setShowNewPriceForm] = useState(false);
  const [newPriceInput, setNewPriceInput] = useState('');
  const [newPriceStartsOn, setNewPriceStartsOn] = useState(today);
  const [newPriceNotes, setNewPriceNotes] = useState('');
  const [savingPrice, setSavingPrice] = useState(false);

  // Confirmação em 2 cliques para excluir serviço
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const productPrices = useMemo(() => {
    if (!editingProduct) return [];
    return existingPrices
      .filter((p) => p.productId === editingProduct.id)
      .sort((a, b) => String(b.startsOn).localeCompare(String(a.startsOn)));
  }, [editingProduct, existingPrices]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setShowNewPriceForm(false);
    setNewPriceInput('');
    setNewPriceStartsOn(today);
    setNewPriceNotes('');
    setConfirmDelete(false);
    if (editingProduct) {
      setName(editingProduct.name || '');
      setCategory(editingProduct.category || 'Serviço digital');
      setActive(editingProduct.active !== false);
      setNotes(editingProduct.notes || '');
      return;
    }
    setName('');
    setCategory('Serviço digital');
    setActive(true);
    setInitialPriceInput('');
    setPriceStartDate(today.slice(0, 7) + '-01');
    setNotes('');
  }, [open, editingProduct, today]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('Informe o nome do serviço.');
      return;
    }

    const parsedInitialPrice = parseCurrencyInput(initialPriceInput);
    if (!isEditing && (!parsedInitialPrice || parsedInitialPrice <= 0)) {
      setError('Informe o preço inicial de tabela.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const product = createProductRecord(
        {
          ...(editingProduct || {}),
          name,
          category,
          active,
          notes,
          updatedAt: nowIso,
        },
        existingProducts,
        nowIso
      );
      const initialPrice = !isEditing
        ? createProductPriceRecord(
            {
              productId: product.id,
              startsOn: priceStartDate || today,
              endsOn: '',
              listPrice: parsedInitialPrice,
              notes: 'Preço inicial',
            },
            nowIso
          )
        : null;
      await onSave(product, initialPrice);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar o serviço.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddPrice = async () => {
    if (!editingProduct || !onSavePrice) return;
    setError('');
    const price = parseCurrencyInput(newPriceInput);
    if (!price || price <= 0) {
      setError('Informe um novo preço válido.');
      return;
    }

    setSavingPrice(true);
    try {
      const nowIso = new Date().toISOString();
      const openPrevious = existingPrices
        .filter(
          (p) =>
            p.productId === editingProduct.id &&
            (!p.endsOn || p.endsOn >= newPriceStartsOn) &&
            p.startsOn < newPriceStartsOn
        )
        .sort((a, b) => b.startsOn.localeCompare(a.startsOn))[0];

      const updatedPrevious = openPrevious
        ? { ...openPrevious, endsOn: addLocalDays(newPriceStartsOn, -1) }
        : null;

      const record = createProductPriceRecord(
        {
          productId: editingProduct.id,
          startsOn: newPriceStartsOn,
          endsOn: '',
          listPrice: price,
          notes: newPriceNotes,
        },
        nowIso
      );

      await onSavePrice(record, updatedPrevious);
      setNewPriceInput('');
      setNewPriceNotes('');
      setShowNewPriceForm(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a nova vigência.');
    } finally {
      setSavingPrice(false);
    }
  };

  const handleDelete = async () => {
    if (!editingProduct || !onDeleteProduct) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteProduct(editingProduct.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir o serviço.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? `Editar serviço (${editingProduct.code})` : 'Novo serviço'}
      description="Serviços cadastrados ficam disponíveis nas metas, vendas e fechamento de leads."
      maxWidthClass="max-w-[540px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Nome do serviço *</label>
            <input
              type="text"
              className={inputClass}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Landing Page"
              required
            />
          </div>
          <div>
            <label className={labelClass}>Categoria</label>
            <ComboInput
              value={category}
              onChange={setCategory}
              options={SUGGESTED_PRODUCT_CATEGORIES}
              placeholder="Selecione ou digite"
              inputClassName={comboInputClass}
            />
          </div>
        </div>

        {!isEditing ? (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className={labelClass}>Preço de tabela inicial (R$) *</label>
              <input
                type="text"
                className={inputClass}
                value={initialPriceInput}
                onChange={(e) => setInitialPriceInput(e.target.value)}
                placeholder="497,00"
                required
              />
            </div>
            <div>
              <label className={labelClass}>Vigente a partir de</label>
              <input
                type="date"
                className={inputClass}
                value={priceStartDate}
                onChange={(e) => setPriceStartDate(e.target.value)}
                required
              />
            </div>
          </div>
        ) : null}

        <label className="inline-flex items-center gap-2 text-[13px] text-brand-black cursor-pointer">
          <input
            type="checkbox"
            checked={active}
            onChange={(e) => setActive(e.target.checked)}
            className="h-4 w-4 accent-brand-black"
          />
          <span>Serviço ativo para novas vendas e metas</span>
        </label>

        <div>
          <label className={labelClass}>Observações</label>
          <input
            type="text"
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        {isEditing ? (
          <div className="rounded-[6px] border border-brand-stone bg-brand-ivory/60 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="editorial-label text-[11px] text-brand-muted">
                Preços e vigências
              </span>
              <button
                type="button"
                onClick={() => setShowNewPriceForm((v) => !v)}
                className="inline-flex items-center gap-1 text-[12px] font-semibold text-brand-accent hover:underline cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                {showNewPriceForm ? 'Fechar novo preço' : 'Novo preço'}
              </button>
            </div>

            {showNewPriceForm ? (
              <div className="rounded-[6px] border border-brand-stone bg-brand-white p-3 space-y-3">
                <p className="text-[12px] text-brand-muted">
                  O preço anterior é encerrado automaticamente no dia anterior, preservando o
                  histórico de meses passados.
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className={labelClass}>Novo preço (R$) *</label>
                    <input
                      type="text"
                      className={inputClass}
                      value={newPriceInput}
                      onChange={(e) => setNewPriceInput(e.target.value)}
                      placeholder="697,00"
                    />
                  </div>
                  <div>
                    <label className={labelClass}>Vigente a partir de *</label>
                    <input
                      type="date"
                      className={inputClass}
                      value={newPriceStartsOn}
                      onChange={(e) => setNewPriceStartsOn(e.target.value)}
                    />
                  </div>
                </div>
                <div>
                  <label className={labelClass}>Motivo ou observação</label>
                  <input
                    type="text"
                    className={inputClass}
                    value={newPriceNotes}
                    onChange={(e) => setNewPriceNotes(e.target.value)}
                    placeholder="Ex.: Reajuste após promoção"
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleAddPrice}
                    disabled={savingPrice}
                  >
                    {savingPrice ? 'Adicionando...' : 'Adicionar vigência'}
                  </Button>
                </div>
              </div>
            ) : null}

            {productPrices.length > 0 ? (
              <div className="space-y-1.5">
                {productPrices.map((pr) => (
                  <div
                    key={pr.id}
                    className="flex items-center justify-between gap-2 text-[12px] text-brand-muted"
                  >
                    <span className="tabular-nums">
                      <strong className="text-brand-black">{formatBRL(pr.listPrice)}</strong> de{' '}
                      {formatLocalDateShort(pr.startsOn, false)} até{' '}
                      {pr.endsOn ? formatLocalDateShort(pr.endsOn, false) : 'vigente'}
                      {pr.notes ? ` (${pr.notes})` : ''}
                    </span>
                    {productPrices.length > 1 && onDeletePrice ? (
                      <button
                        type="button"
                        onClick={() => onDeletePrice(pr.id)}
                        className="text-brand-muted hover:text-status-error cursor-pointer"
                        title="Remover vigência"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                ))}
              </div>
            ) : (
              <div className="text-[12px] text-brand-muted">Nenhuma vigência cadastrada.</div>
            )}
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {isEditing && onDeleteProduct ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir serviço'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar serviço'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function GoalModal({
  open,
  onOpenChange,
  monthKey,
  editingGoal = null,
  products = [],
  productPrices = [],
  onSave,
  onDeleteGoal,
}) {
  const [productId, setProductId] = useState('');
  const [targetQuantity, setTargetQuantity] = useState('1');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editingGoal) {
      setProductId(editingGoal.productId);
      setTargetQuantity(String(editingGoal.targetQuantity));
      setNotes(editingGoal.notes || '');
      return;
    }
    const firstActive = products.find((p) => p.active);
    setProductId(firstActive?.id || '');
    setTargetQuantity('1');
    setNotes('');
  }, [open, editingGoal, products]);

  const refPrice = useMemo(() => {
    if (!productId || !monthKey) return 0;
    const eff = getEffectiveProductPriceForMonth(productPrices, productId, monthKey);
    return eff ? eff.listPrice : 0;
  }, [productId, monthKey, productPrices]);

  const qty = Math.max(0, Number(targetQuantity) || 0);
  const projectedRevenue = roundMoney(qty * refPrice);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!productId) {
      setError('Selecione um serviço.');
      return;
    }
    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const record = createMonthlyGoalRecord(
        {
          ...(editingGoal || {}),
          monthKey,
          productId,
          targetQuantity: qty,
          notes,
          updatedAt: nowIso,
        },
        nowIso
      );
      await onSave(record);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a meta.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingGoal || !onDeleteGoal) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteGoal(editingGoal.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir a meta.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={editingGoal ? 'Editar meta mensal' : 'Nova meta mensal'}
      description="O faturamento alvo é calculado automaticamente pelo preço vigente no mês."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div>
          <label className={labelClass}>Serviço *</label>
          <select
            className={inputClass}
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            disabled={Boolean(editingGoal)}
            required
          >
            <option value="">Selecione...</option>
            {products
              .filter((p) => p.active || p.id === productId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div>
            <label className={labelClass}>Meta de vendas *</label>
            <input
              type="number"
              min="0"
              step="1"
              className={inputClass}
              value={targetQuantity}
              onChange={(e) => setTargetQuantity(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Preço vigente</label>
            <div className="flex h-[38px] items-center rounded-[6px] border border-brand-stone bg-brand-ivory px-3 text-[13px] tabular-nums text-brand-graphite">
              {refPrice > 0 ? formatBRL(refPrice) : 'Sem preço'}
            </div>
          </div>
          <div>
            <label className={labelClass}>Meta faturamento</label>
            <div className="flex h-[38px] items-center rounded-[6px] border border-brand-stone bg-brand-ivory px-3 text-[13px] font-semibold tabular-nums text-brand-black">
              {formatBRL(projectedRevenue)}
            </div>
          </div>
        </div>

        <div>
          <label className={labelClass}>Observações</label>
          <input
            type="text"
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {editingGoal && onDeleteGoal ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir meta'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar meta'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}

export function RecurrenceModal({
  open,
  onOpenChange,
  editingRecurrence = null,
  contacts = [],
  products = [],
  productPrices = [],
  onSave,
  onDeleteRecurrence,
}) {
  const isEditing = Boolean(editingRecurrence);
  const today = getLocalDateString();

  const [contactId, setContactId] = useState('');
  const [clientName, setClientName] = useState('');
  const [productId, setProductId] = useState('');
  const [productName, setProductName] = useState('');
  const [monthlyValueInput, setMonthlyValueInput] = useState('');
  const [billingDay, setBillingDay] = useState('10');
  const [paymentMethod, setPaymentMethod] = useState('PIX');
  const [startsOn, setStartsOn] = useState(today);
  const [endsOn, setEndsOn] = useState('');
  const [status, setStatus] = useState('Ativa');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');

  const activeProducts = useMemo(
    () => products.filter((p) => p.active || p.id === productId),
    [products, productId]
  );

  useEffect(() => {
    if (!open) return;
    setError('');
    setConfirmDelete(false);
    if (editingRecurrence) {
      setContactId(editingRecurrence.contactId || '');
      setClientName(editingRecurrence.clientName || '');
      setProductId(editingRecurrence.productId || '');
      setProductName(editingRecurrence.productName || '');
      setMonthlyValueInput(String(editingRecurrence.monthlyValue ?? ''));
      setBillingDay(String(editingRecurrence.billingDay ?? 10));
      setPaymentMethod(editingRecurrence.paymentMethod || 'PIX');
      setStartsOn(editingRecurrence.startsOn || today);
      setEndsOn(editingRecurrence.endsOn || '');
      setStatus(editingRecurrence.status || 'Ativa');
      setNotes(editingRecurrence.notes || '');
      return;
    }

    setContactId('');
    setClientName('');
    setProductId('');
    setProductName('');
    setMonthlyValueInput('');
    setBillingDay('10');
    setPaymentMethod('PIX');
    setStartsOn(today);
    setEndsOn('');
    setStatus('Ativa');
    setNotes('');
  }, [open, editingRecurrence, today]);

  const handleSelectContact = (nextId) => {
    setContactId(nextId);
    const found = contacts.find((c) => c.id === nextId);
    if (found) setClientName(getContactDisplayName(found));
  };

  const handleSelectProduct = (nextId) => {
    setProductId(nextId);
    const found = products.find((p) => p.id === nextId);
    if (found) {
      setProductName(found.name);
      const eff = getEffectiveProductPrice(productPrices, found.id, startsOn || today);
      if (eff) setMonthlyValueInput(String(eff.listPrice));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const value = parseCurrencyInput(monthlyValueInput);
    if (!clientName.trim()) {
      setError('Informe o nome do cliente.');
      return;
    }
    if (!productName.trim()) {
      setError('Informe ou selecione o serviço recorrente.');
      return;
    }
    if (!value || value <= 0) {
      setError('Informe um valor mensal válido.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const record = createRecurrenceRecord(
        {
          ...(editingRecurrence || {}),
          contactId: contactId || null,
          clientName,
          productId: productId || null,
          productName,
          monthlyValue: value,
          billingDay: Number(billingDay) || 10,
          paymentMethod,
          startsOn,
          endsOn,
          status,
          notes,
          updatedAt: nowIso,
        },
        nowIso
      );
      await onSave(record);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível salvar a recorrência.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!editingRecurrence || !onDeleteRecurrence) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setDeleting(true);
    try {
      await onDeleteRecurrence(editingRecurrence.id);
      onOpenChange(false);
    } catch (err) {
      setError(err?.message || 'Não foi possível excluir a recorrência.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <ModalDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEditing ? 'Editar recorrência' : 'Nova recorrência'}
      description="Contratos recorrentes geram mensalidades em Recebimentos sem duplicar novas vendas."
      maxWidthClass="max-w-[560px]"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error ? (
          <div className="rounded-[6px] border border-[#E6B8B4] bg-[#FCECEB] px-3 py-2 text-[13px] text-status-error">
            {error}
          </div>
        ) : null}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Vincular a contato do CRM (opcional)</label>
            <select
              className={inputClass}
              value={contactId}
              onChange={(e) => handleSelectContact(e.target.value)}
            >
              <option value="">Cliente avulso (sem vínculo)</option>
              {contacts.map((c) => (
                <option key={c.id} value={c.id}>
                  {getContactDisplayName(c)} ({c.group})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nome do cliente *</label>
            <input
              type="text"
              className={inputClass}
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="Ex.: Letícia Trevisan"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Serviço do catálogo</label>
            <select
              className={inputClass}
              value={productId}
              onChange={(e) => handleSelectProduct(e.target.value)}
            >
              <option value="">Personalizado (digitar abaixo)</option>
              {activeProducts.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Nome do serviço *</label>
            <input
              type="text"
              className={inputClass}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Ex.: Gestão Instagram"
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className={labelClass}>Valor mensal (R$) *</label>
            <input
              type="text"
              className={inputClass}
              value={monthlyValueInput}
              onChange={(e) => setMonthlyValueInput(e.target.value)}
              placeholder="600,00"
              required
            />
          </div>
          <div>
            <label className={labelClass}>Dia vencimento</label>
            <input
              type="number"
              min="1"
              max="31"
              className={inputClass}
              value={billingDay}
              onChange={(e) => setBillingDay(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Forma</label>
            <select
              className={inputClass}
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value)}
            >
              {PAYMENT_METHODS.map((pm) => (
                <option key={pm} value={pm}>
                  {pm}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass}>Status</label>
            <select
              className={inputClass}
              value={status}
              onChange={(e) => setStatus(e.target.value)}
            >
              {RECURRENCE_STATUSES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Início do contrato *</label>
            <input
              type="date"
              className={inputClass}
              value={startsOn}
              onChange={(e) => setStartsOn(e.target.value)}
              required
            />
          </div>
          <div>
            <label className={labelClass}>Término (opcional)</label>
            <input
              type="date"
              className={inputClass}
              value={endsOn}
              onChange={(e) => setEndsOn(e.target.value)}
            />
          </div>
        </div>

        <div>
          <label className={labelClass}>Observações</label>
          <input
            type="text"
            className={inputClass}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Ex.: Reajuste combinado em janeiro"
          />
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-brand-stone">
          {isEditing && onDeleteRecurrence ? (
            <button
              type="button"
              onClick={handleDelete}
              disabled={deleting}
              className={`inline-flex items-center gap-1.5 rounded-[6px] px-2.5 py-1.5 text-[12px] font-medium cursor-pointer transition-colors ${
                confirmDelete
                  ? 'bg-status-error text-brand-white'
                  : 'text-status-error hover:bg-[#FCECEB]'
              }`}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {deleting
                ? 'Excluindo...'
                : confirmDelete
                  ? 'Confirmar exclusão'
                  : 'Excluir recorrência'}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Salvando...' : 'Salvar recorrência'}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
