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
  readAllState,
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
        buildMutation: (current) => {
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
              nowIso
            );
            if (transition) {
              return {
                updatedContact: transition.updatedContact,
                events: [transition.event],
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
        buildMutation: (current) => {
          const transition = buildStageTransition(current, newStage, nowIso);
          if (!transition) return null;
          return {
            updatedContact: transition.updatedContact,
            events: [transition.event],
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
            events: [result.event],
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
            events: [result.event],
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
};
