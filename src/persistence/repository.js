import { createBackupPayload, validateAndParseBackup } from '../domain/backup.js';
import {
  buildCloseContact,
  buildCloseSale,
  buildCompleteAction,
  buildManualEvent,
  buildReactivateContact,
  buildRescheduleAction,
  buildStageTransition,
  createContactRecord,
  validateContactData,
  validateQuickLead,
} from '../domain/contacts.js';
import {
  atomicAddCustomStage,
  atomicBulkCreateContacts,
  atomicBulkDeleteContacts,
  atomicCreateContact,
  atomicDeleteContact,
  atomicDeleteCustomStage,
  atomicDeleteEvent,
  atomicMutateContact,
  atomicPromoteContactsToProspection,
  atomicRenameCustomStage,
  atomicRestoreDatabase,
  atomicUpdateEvent,
  DB_NAME,
  bulkDeleteExtractedCitiesLocal,
  bulkDeleteMessageTemplatesLocal,
  bulkUpdateMessageTemplatesLocal,
  deleteExtractedCityLocal,
  deleteMessageTemplateLocal,
  importMessageTemplatesLocal,
  putFinanceRecords,
  readAllState,
  saveExtractedCityLocal,
  saveMessageTemplateLocal,
  saveSetting,
} from './db.js';

export const crmRepository = {
  async loadAll(dbName = DB_NAME) {
    return readAllState(dbName);
  },

  async createLead(input, dbName = DB_NAME) {
    const check = validateQuickLead(input);
    if (!check.valid) {
      const firstError = Object.values(check.errors)[0];
      const err = new Error(firstError);
      err.fieldErrors = check.errors;
      throw err;
    }

    const nowIso = new Date().toISOString();
    const record = createContactRecord(input, nowIso);
    return atomicCreateContact(record, [], dbName);
  },

  async updateContact(contactId, patch, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current, existingEvents) => {
          const merged = {
            ...current,
            ...patch,
            qualification: patch.qualification
              ? { ...current.qualification, ...patch.qualification }
              : current.qualification,
            updatedAt: nowIso,
          };
          const check = validateContactData(merged);
          if (!check.valid) {
            const err = new Error(Object.values(check.errors)[0]);
            err.fieldErrors = check.errors;
            throw err;
          }

          // Se a etapa mudou na edição da ficha, registra evento correspondente de forma atômica
          if (patch.stage && patch.stage !== current.stage) {
            const transition = buildStageTransition(
              { ...merged, stage: current.stage },
              patch.stage,
              nowIso,
              existingEvents
            );
            if (transition) {
              return {
                updatedContact: transition.updatedContact,
                events: transition.event ? [transition.event] : [],
              };
            }
          }

          return {
            updatedContact: merged,
            events: [],
          };
        },
      },
      dbName
    );
  },

  async changeStage(contactId, newStage, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current, existingEvents) => {
          const transition = buildStageTransition(current, newStage, nowIso, existingEvents);
          if (!transition) return null;
          return {
            updatedContact: transition.updatedContact,
            events: transition.event ? [transition.event] : [],
          };
        },
      },
      dbName
    );
  },

  async completeNextAction(contactId, payload, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildCompleteAction(current, payload, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: result.events || [result.event],
          };
        },
      },
      dbName
    );
  },

  async rescheduleNextAction(contactId, payload, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildRescheduleAction(current, payload, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: [result.event],
          };
        },
      },
      dbName
    );
  },

  async recordManualEvent(contactId, payload, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildManualEvent(current, payload, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: [result.event],
          };
        },
      },
      dbName
    );
  },

  async registerSale(contactId, payload, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildCloseSale(current, payload, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: [result.event],
          };
        },
      },
      dbName
    );
  },

  async closeContact(contactId, payload, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildCloseContact(current, payload, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: result.events || [result.event],
          };
        },
      },
      dbName
    );
  },

  async reactivateContact(contactId, targetGroup, expectedVersion, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    return atomicMutateContact(
      {
        contactId,
        expectedVersion,
        buildMutation: (current) => {
          const result = buildReactivateContact(current, targetGroup, nowIso);
          return {
            updatedContact: result.updatedContact,
            events: [result.event],
          };
        },
      },
      dbName
    );
  },

  async bulkCreateContacts(contacts, dbName = DB_NAME) {
    return atomicBulkCreateContacts(contacts, dbName);
  },

  async promoteContactsToProspection(contactIds, dbName = DB_NAME) {
    return atomicPromoteContactsToProspection(contactIds, dbName);
  },

  async bulkDeleteContacts(contactIds, dbName = DB_NAME) {
    return atomicBulkDeleteContacts(contactIds, dbName);
  },

  async deleteContact(contactId, dbName = DB_NAME) {
    return atomicDeleteContact(contactId, dbName);
  },

  async updateEvent(eventId, patch, dbName = DB_NAME) {
    return atomicUpdateEvent(eventId, patch, dbName);
  },

  async deleteEvent(eventId, dbName = DB_NAME) {
    return atomicDeleteEvent(eventId, dbName);
  },

  async addCustomStage(group, stageName, dbName = DB_NAME) {
    return atomicAddCustomStage(group, stageName, dbName);
  },

  async renameCustomStage(group, oldName, newName, dbName = DB_NAME) {
    return atomicRenameCustomStage(group, oldName, newName, dbName);
  },

  async deleteCustomStage(group, stageName, replacementStage = '', dbName = DB_NAME) {
    return atomicDeleteCustomStage(group, stageName, replacementStage, dbName);
  },

  async savePreferences(preferences, dbName = DB_NAME) {
    return saveSetting('preferences', preferences, dbName);
  },

  async exportBackup(dbName = DB_NAME) {
    const state = await readAllState(dbName);
    const nowIso = new Date().toISOString();
    const payload = createBackupPayload(state, nowIso);
    const nextMeta = { ...(state.meta || {}), lastBackupAt: nowIso };
    await saveSetting('meta', nextMeta, dbName);
    return { payload, meta: nextMeta };
  },

  validateBackupText(rawText) {
    return validateAndParseBackup(rawText);
  },

  async restoreFromValidatedBackup(validatedData, dbName = DB_NAME) {
    const nowIso = new Date().toISOString();
    await atomicRestoreDatabase(validatedData, nowIso, dbName);
    return readAllState(dbName);
  },

  // --- Módulo Financeiro e Comercial ---

  async saveProduct(product, initialPrice = null, dbName = DB_NAME) {
    const ops = [{ store: 'products', type: 'put', record: product }];
    if (initialPrice) {
      ops.push({ store: 'productPrices', type: 'put', record: initialPrice });
    }
    await putFinanceRecords(ops, dbName);
    return { product, productPrice: initialPrice || null };
  },

  async deleteProduct(productId, dbName = DB_NAME) {
    const state = await readAllState(dbName);
    const ops = [{ store: 'products', type: 'delete', id: productId }];
    for (const pr of state.finance.productPrices) {
      if (pr.productId === productId) {
        ops.push({ store: 'productPrices', type: 'delete', id: pr.id });
      }
    }
    for (const g of state.finance.monthlyGoals) {
      if (g.productId === productId) {
        ops.push({ store: 'monthlyGoals', type: 'delete', id: g.id });
      }
    }
    await putFinanceRecords(ops, dbName);
    return { productId };
  },

  async saveProductPrice(priceRecord, updatedPreviousPrice = null, dbName = DB_NAME) {
    const ops = [{ store: 'productPrices', type: 'put', record: priceRecord }];
    if (updatedPreviousPrice) {
      ops.push({ store: 'productPrices', type: 'put', record: updatedPreviousPrice });
    }
    await putFinanceRecords(ops, dbName);
    return { productPrice: priceRecord, updatedPreviousPrice };
  },

  async deleteProductPrice(priceId, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'productPrices', type: 'delete', id: priceId }], dbName);
    return { priceId };
  },

  async saveMonthlyGoal(goal, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'monthlyGoals', type: 'put', record: goal }], dbName);
    return { goal };
  },

  async saveMonthlyGoalsBatch(goals = [], dbName = DB_NAME) {
    const ops = goals.map((g) => ({ store: 'monthlyGoals', type: 'put', record: g }));
    await putFinanceRecords(ops, dbName);
    return { goals };
  },

  async deleteMonthlyGoal(goalId, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'monthlyGoals', type: 'delete', id: goalId }], dbName);
    return { goalId };
  },

  async saveSaleWithReceivables(sale, receivables = [], dbName = DB_NAME) {
    const ops = [{ store: 'sales', type: 'put', record: sale }];
    for (const rec of receivables) {
      ops.push({ store: 'receivables', type: 'put', record: rec });
    }
    await putFinanceRecords(ops, dbName);
    return { sale, receivables };
  },

  async saveSale(sale, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'sales', type: 'put', record: sale }], dbName);
    return { sale };
  },

  async deleteSale(saleId, dbName = DB_NAME) {
    const state = await readAllState(dbName);
    const ops = [{ store: 'sales', type: 'delete', id: saleId }];
    for (const rec of state.finance.receivables) {
      if (rec.saleId === saleId) {
        ops.push({ store: 'receivables', type: 'delete', id: rec.id });
      }
    }
    await putFinanceRecords(ops, dbName);
    return { saleId };
  },

  async saveReceivable(receivable, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'receivables', type: 'put', record: receivable }], dbName);
    return { receivable };
  },

  async deleteReceivable(receivableId, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'receivables', type: 'delete', id: receivableId }], dbName);
    return { receivableId };
  },

  async saveExpense(expense, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'expenses', type: 'put', record: expense }], dbName);
    return { expense };
  },

  async deleteExpense(expenseId, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'expenses', type: 'delete', id: expenseId }], dbName);
    return { expenseId };
  },

  async saveRecurrence(recurrence, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'recurrences', type: 'put', record: recurrence }], dbName);
    return { recurrence };
  },

  async deleteRecurrence(recurrenceId, dbName = DB_NAME) {
    await putFinanceRecords([{ store: 'recurrences', type: 'delete', id: recurrenceId }], dbName);
    return { recurrenceId };
  },

  async saveReceivablesBatch(receivables = [], dbName = DB_NAME) {
    const ops = receivables.map((r) => ({ store: 'receivables', type: 'put', record: r }));
    await putFinanceRecords(ops, dbName);
    return { receivables };
  },

  // --- Templates de Mensagens ---

  async saveMessageTemplate(template, dbName = DB_NAME) {
    return saveMessageTemplateLocal(template, dbName);
  },

  async deleteMessageTemplate(templateId, dbName = DB_NAME) {
    return deleteMessageTemplateLocal(templateId, dbName);
  },

  async bulkDeleteMessageTemplates(templateIds = [], dbName = DB_NAME) {
    return bulkDeleteMessageTemplatesLocal(templateIds, dbName);
  },

  async bulkUpdateMessageTemplates(templates = [], dbName = DB_NAME) {
    return bulkUpdateMessageTemplatesLocal(templates, dbName);
  },

  async importMessageTemplatesBatch(payload = {}, dbName = DB_NAME) {
    return importMessageTemplatesLocal(payload, dbName);
  },

  // --- Cidades Extraídas ---

  async saveExtractedCity(record, dbName = DB_NAME) {
    return saveExtractedCityLocal(record, dbName);
  },

  async deleteExtractedCity(id, dbName = DB_NAME) {
    return deleteExtractedCityLocal(id, dbName);
  },

  async bulkDeleteExtractedCities(ids = [], dbName = DB_NAME) {
    return bulkDeleteExtractedCitiesLocal(ids, dbName);
  },
};
