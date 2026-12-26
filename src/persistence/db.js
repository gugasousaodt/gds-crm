import { DEFAULT_STAGES, WALLETS } from '../domain/constants.js';

export const DB_NAME = 'gds_crm_db';
export const DB_VERSION = 5;
const SYNC_CHANNEL_NAME = 'gds_crm_sync';
export const FINANCE_STORES = [
  'products',
  'productPrices',
  'monthlyGoals',
  'sales',
  'receivables',
  'expenses',
  'recurrences',
];

const TAB_ID =
  typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : `tab_${Date.now()}_${Math.random().toString(36).slice(2)}`;

export class ConflictError extends Error {
  constructor(currentRecord) {
    super(
      'Esta ficha foi alterada em outra aba antes de salvar. Recarregue a versão mais recente para evitar perda de dados.'
    );
    this.name = 'ConflictError';
    this.code = 'CONFLICT';
    this.currentRecord = currentRecord;
  }
}

export class NotFoundError extends Error {
  constructor(message = 'Contato não encontrado na base local.') {
    super(message);
    this.name = 'NotFoundError';
    this.code = 'NOT_FOUND';
  }
}

let dbPromise = null;
let syncChannel = null;

function getSyncChannel() {
  if (typeof BroadcastChannel === 'undefined') return null;
  if (!syncChannel) {
    syncChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
  }
  return syncChannel;
}

export function broadcastRemoteChange(detail) {
  const channel = getSyncChannel();
  if (!channel) return;
  try {
    channel.postMessage({
      senderId: TAB_ID,
      timestamp: Date.now(),
      ...detail,
    });
  } catch {
    // Ignora caso o canal esteja fechado em ambientes de teste
  }
}

export function subscribeRemoteChanges(listener) {
  const channel = getSyncChannel();
  if (!channel) return () => {};
  const handler = (event) => {
    const data = event.data;
    if (!data || data.senderId === TAB_ID) return;
    listener(data);
  };
  channel.addEventListener('message', handler);
  return () => {
    channel.removeEventListener('message', handler);
  };
}

export function openDatabase(dbName = DB_NAME) {
  if (dbName === DB_NAME && dbPromise) return dbPromise;

  const promise = new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('contacts')) {
        const contactsStore = db.createObjectStore('contacts', { keyPath: 'id' });
        contactsStore.createIndex('by_group', 'group', { unique: false });
      }
      if (!db.objectStoreNames.contains('events')) {
        const eventsStore = db.createObjectStore('events', { keyPath: 'id' });
        eventsStore.createIndex('by_contactId', 'contactId', { unique: false });
        eventsStore.createIndex('by_type', 'type', { unique: false });
      }
      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
      for (const storeName of FINANCE_STORES) {
        if (!db.objectStoreNames.contains(storeName)) {
          db.createObjectStore(storeName, { keyPath: 'id' });
        }
      }
      if (!db.objectStoreNames.contains('messageTemplates')) {
        db.createObjectStore('messageTemplates', { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains('extractedCities')) {
        db.createObjectStore('extractedCities', { keyPath: 'id' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Não foi possível abrir o banco local (IndexedDB).'));
  });

  if (dbName === DB_NAME) {
    dbPromise = promise;
  }
  return promise;
}

export async function resetDatabaseConnection() {
  if (dbPromise) {
    try {
      const db = await dbPromise;
      db.close();
    } catch {
      // ignora
    }
    dbPromise = null;
  }
}

function reqToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function defaultCustomStages() {
  return {
    [WALLETS.TRIAGE]: [],
    [WALLETS.PROSPECTION]: [],
    [WALLETS.CLIENTS]: [],
    [WALLETS.CLOSED]: [],
  };
}

function maybeAddCustomStage(customStagesObj, group, stage) {
  if (!group || !stage) return { changed: false, value: customStagesObj };
  const defaults = (DEFAULT_STAGES[group] || []).map((s) => s.toLowerCase());
  if (defaults.includes(stage.toLowerCase())) {
    return { changed: false, value: customStagesObj };
  }
  const current = Array.isArray(customStagesObj[group]) ? customStagesObj[group] : [];
  if (current.some((s) => s.toLowerCase() === stage.toLowerCase())) {
    return { changed: false, value: customStagesObj };
  }
  return {
    changed: true,
    value: {
      ...customStagesObj,
      [group]: [...current, stage],
    },
  };
}

export async function readAllState(dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  const storeNames = [
    'contacts',
    'events',
    'settings',
    'messageTemplates',
    'extractedCities',
    ...FINANCE_STORES,
  ];
  const tx = db.transaction(storeNames, 'readonly');
  const [
    contacts,
    events,
    settingsRows,
    messageTemplates,
    extractedCities,
    products,
    productPrices,
    monthlyGoals,
    sales,
    receivables,
    expenses,
    recurrences,
  ] = await Promise.all(storeNames.map((name) => reqToPromise(tx.objectStore(name).getAll())));

  const settingsMap = new Map(settingsRows.map((row) => [row.key, row.value]));
  const customStages = {
    ...defaultCustomStages(),
    ...(settingsMap.get('customStages') || {}),
  };
  const preferences = settingsMap.get('preferences') || {};
  const meta = settingsMap.get('meta') || { lastBackupAt: null };

  return {
    contacts,
    events,
    customStages,
    preferences,
    meta,
    messageTemplates: messageTemplates || [],
    templatesSchemaMissing: false,
    extractedCities: extractedCities || [],
    extractedCitiesSchemaMissing: false,
    finance: {
      products: products || [],
      productPrices: productPrices || [],
      monthlyGoals: monthlyGoals || [],
      sales: sales || [],
      receivables: receivables || [],
      expenses: expenses || [],
      recurrences: recurrences || [],
      schemaMissing: false,
    },
  };
}

export async function atomicCreateContact(contact, eventsToAdd = [], dbName = DB_NAME) {
  const db = await openDatabase(dbName);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'events', 'settings'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const eventsStore = tx.objectStore('events');
    const settingsStore = tx.objectStore('settings');

    let finalCustomStages = null;

    const getSettingsReq = settingsStore.get('customStages');
    getSettingsReq.onsuccess = () => {
      try {
        const currentStages = {
          ...defaultCustomStages(),
          ...(getSettingsReq.result?.value || {}),
        };
        const stageCheck = maybeAddCustomStage(currentStages, contact.group, contact.stage);
        finalCustomStages = stageCheck.value;

        contactsStore.add(contact);
        for (const ev of eventsToAdd) {
          eventsStore.add(ev);
        }
        if (stageCheck.changed) {
          settingsStore.put({ key: 'customStages', value: stageCheck.value });
        }
      } catch (err) {
        tx.abort();
        reject(err);
      }
    };

    getSettingsReq.onerror = () => {
      tx.abort();
      reject(getSettingsReq.error);
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'contact_created', contactId: contact.id });
      resolve({ contact, events: eventsToAdd, customStages: finalCustomStages });
    };

    tx.onerror = () => reject(tx.error || new Error('Erro ao gravar contato na base local.'));
    tx.onabort = () => {
      if (tx.error) reject(tx.error);
    };
  });
}

/**
 * Grava alterações no contato e novos eventos de forma atômica,
 * verificando expectedVersion para bloquear sobrescrita silenciosa entre abas.
 */
export async function atomicMutateContact(
  { contactId, expectedVersion, buildMutation },
  dbName = DB_NAME
) {
  const db = await openDatabase(dbName);

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'events', 'settings'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const eventsStore = tx.objectStore('events');
    const settingsStore = tx.objectStore('settings');

    let savedContact = null;
    let savedEvents = [];
    let finalCustomStages = null;
    let customError = null;

    const getContactReq = contactsStore.get(contactId);
    getContactReq.onsuccess = () => {
      const current = getContactReq.result;
      if (!current) {
        customError = new NotFoundError();
        tx.abort();
        return;
      }

      if (expectedVersion !== undefined && current.version !== expectedVersion) {
        customError = new ConflictError(current);
        tx.abort();
        return;
      }

      const eventsReq = eventsStore.index('by_contactId').getAll(contactId);
      eventsReq.onsuccess = () => {
        let mutationResult;
        try {
          mutationResult = buildMutation(current, eventsReq.result || []);
        } catch (err) {
          customError = err;
          tx.abort();
          return;
        }

        if (!mutationResult || !mutationResult.updatedContact) {
          savedContact = current;
          savedEvents = [];
          return;
        }

        savedContact = {
          ...mutationResult.updatedContact,
          version: (current.version || 1) + 1,
        };
        savedEvents = Array.isArray(mutationResult.events) ? mutationResult.events : [];

        const getStagesReq = settingsStore.get('customStages');
        getStagesReq.onsuccess = () => {
          try {
            const currentStages = {
              ...defaultCustomStages(),
              ...(getStagesReq.result?.value || {}),
            };
            const stageCheck = maybeAddCustomStage(
              currentStages,
              savedContact.group,
              savedContact.stage
            );
            finalCustomStages = stageCheck.value;

            contactsStore.put(savedContact);
            for (const ev of savedEvents) {
              eventsStore.put(ev);
            }
            if (stageCheck.changed) {
              settingsStore.put({ key: 'customStages', value: stageCheck.value });
            }
          } catch (err) {
            customError = err;
            tx.abort();
          }
        };

        getStagesReq.onerror = () => {
          customError = getStagesReq.error;
          tx.abort();
        };
      };

      eventsReq.onerror = () => {
        customError = eventsReq.error;
        tx.abort();
      };
    };

    getContactReq.onerror = () => {
      customError = getContactReq.error;
      tx.abort();
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({
        type: 'contact_updated',
        contactId,
        version: savedContact?.version,
      });
      resolve({
        contact: savedContact,
        events: savedEvents,
        customStages: finalCustomStages,
      });
    };

    tx.onabort = () => {
      reject(customError || tx.error || new Error('Transação abortada ao salvar alterações.'));
    };

    tx.onerror = () => {
      reject(customError || tx.error || new Error('Erro ao gravar alterações na base local.'));
    };
  });
}

export async function atomicBulkCreateContacts(contacts = [], dbName = DB_NAME) {
  if (!Array.isArray(contacts) || contacts.length === 0) return [];
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts'], 'readwrite');
    const store = tx.objectStore('contacts');
    for (const contact of contacts) {
      store.put(contact);
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'contacts_bulk_created', count: contacts.length });
      resolve(contacts);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao importar contatos na base local.'));
  });
}

export async function atomicPromoteContactsToProspection(contactIds = [], dbName = DB_NAME) {
  if (!Array.isArray(contactIds) || contactIds.length === 0) return [];
  const db = await openDatabase(dbName);
  const nowIso = new Date().toISOString();
  const targetStage = DEFAULT_STAGES[WALLETS.PROSPECTION][0];

  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts'], 'readwrite');
    const store = tx.objectStore('contacts');
    const updatedContacts = [];

    for (const id of contactIds) {
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const current = getReq.result;
        if (!current) return;
        const updated = {
          ...current,
          group: WALLETS.PROSPECTION,
          stage: targetStage,
          version: (current.version || 1) + 1,
          updatedAt: nowIso,
        };
        store.put(updated);
        updatedContacts.push(updated);
      };
    }

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'contacts_promoted', count: updatedContacts.length });
      resolve(updatedContacts);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao mover contatos para Prospecção.'));
  });
}

export async function atomicBulkDeleteContacts(contactIds = [], dbName = DB_NAME) {
  if (!Array.isArray(contactIds) || contactIds.length === 0) return true;
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'events'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const eventsStore = tx.objectStore('events');
    const index = eventsStore.index('by_contactId');

    for (const id of contactIds) {
      contactsStore.delete(id);
      const keysReq = index.getAllKeys(id);
      keysReq.onsuccess = () => {
        for (const key of keysReq.result || []) {
          eventsStore.delete(key);
        }
      };
    }

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'contacts_bulk_deleted', count: contactIds.length });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao descartar contatos.'));
  });
}

export async function atomicDeleteContact(contactId, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'events'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const eventsStore = tx.objectStore('events');
    const index = eventsStore.index('by_contactId');

    contactsStore.delete(contactId);

    const keysReq = index.getAllKeys(contactId);
    keysReq.onsuccess = () => {
      const eventKeys = keysReq.result || [];
      for (const key of eventKeys) {
        eventsStore.delete(key);
      }
    };
    keysReq.onerror = () => {
      tx.abort();
      reject(keysReq.error);
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'contact_deleted', contactId });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error || new Error('Não foi possível excluir o contato.'));
    tx.onabort = () => {
      if (tx.error) reject(tx.error);
    };
  });
}

export async function atomicUpdateEvent(eventId, patch, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['events'], 'readwrite');
    const store = tx.objectStore('events');
    let savedEvent = null;

    const getReq = store.get(eventId);
    getReq.onsuccess = () => {
      const current = getReq.result;
      if (!current) {
        tx.abort();
        reject(new NotFoundError('Registro da linha do tempo não encontrado.'));
        return;
      }

      const nextOccurredAt =
        patch.occurredAt !== undefined ? patch.occurredAt : current.occurredAt;
      const nextDateProven =
        patch.dateProven !== undefined
          ? Boolean(patch.dateProven && nextOccurredAt)
          : Boolean(nextOccurredAt);

      savedEvent = {
        ...current,
        summary: patch.summary !== undefined ? String(patch.summary).trim() : current.summary,
        details: patch.details !== undefined ? String(patch.details).trim() : current.details,
        occurredAt: nextDateProven ? nextOccurredAt : null,
        dateProven: nextDateProven,
      };
      store.put(savedEvent);
    };
    getReq.onerror = () => {
      tx.abort();
      reject(getReq.error);
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'event_updated', eventId });
      resolve(savedEvent);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao atualizar registro.'));
  });
}

export async function atomicDeleteEvent(eventId, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['events'], 'readwrite');
    tx.objectStore('events').delete(eventId);
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'event_deleted', eventId });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir registro.'));
  });
}

export async function atomicAddCustomStage(group, stageName, dbName = DB_NAME) {
  const clean = (stageName || '').trim();
  if (!clean) throw new Error('Informe o nome da nova etapa.');

  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['settings'], 'readwrite');
    const settingsStore = tx.objectStore('settings');
    let nextStages = null;

    const req = settingsStore.get('customStages');
    req.onsuccess = () => {
      const current = {
        ...defaultCustomStages(),
        ...(req.result?.value || {}),
      };
      const check = maybeAddCustomStage(current, group, clean);
      nextStages = check.value;
      if (check.changed) {
        settingsStore.put({ key: 'customStages', value: nextStages });
      }
    };
    req.onerror = () => reject(req.error);

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'settings_updated' });
      resolve(nextStages);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar etapa personalizada.'));
  });
}

export async function atomicRenameCustomStage(group, oldName, newName, dbName = DB_NAME) {
  const fromStage = (oldName || '').trim();
  const toStage = (newName || '').trim();
  if (!fromStage || !toStage) throw new Error('Informe o novo nome da etapa.');

  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'settings'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const settingsStore = tx.objectStore('settings');

    let nextStages = null;
    const updatedContacts = [];
    const nowIso = new Date().toISOString();

    const stagesReq = settingsStore.get('customStages');
    stagesReq.onsuccess = () => {
      const current = {
        ...defaultCustomStages(),
        ...(stagesReq.result?.value || {}),
      };
      const list = Array.isArray(current[group]) ? current[group] : [];
      const defaults = (DEFAULT_STAGES[group] || []).map((s) => s.toLowerCase());

      if (defaults.includes(toStage.toLowerCase())) {
        tx.abort();
        reject(new Error('Já existe uma etapa padrão com esse nome.'));
        return;
      }

      const duplicate = list.some(
        (s) => s.toLowerCase() === toStage.toLowerCase() && s.toLowerCase() !== fromStage.toLowerCase()
      );
      if (duplicate) {
        tx.abort();
        reject(new Error('Já existe outra etapa personalizada com esse nome.'));
        return;
      }

      const replaced = list.some((s) => s.toLowerCase() === fromStage.toLowerCase())
        ? list.map((s) => (s.toLowerCase() === fromStage.toLowerCase() ? toStage : s))
        : [...list, toStage];

      nextStages = { ...current, [group]: replaced };
      settingsStore.put({ key: 'customStages', value: nextStages });

      const allContactsReq = contactsStore.getAll();
      allContactsReq.onsuccess = () => {
        const all = allContactsReq.result || [];
        for (const contact of all) {
          if (contact.group === group && contact.stage === fromStage) {
            const updated = {
              ...contact,
              stage: toStage,
              version: (contact.version || 1) + 1,
              updatedAt: nowIso,
            };
            contactsStore.put(updated);
            updatedContacts.push(updated);
          }
        }
      };
      allContactsReq.onerror = () => {
        tx.abort();
        reject(allContactsReq.error);
      };
    };
    stagesReq.onerror = () => {
      tx.abort();
      reject(stagesReq.error);
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'settings_updated' });
      resolve({ customStages: nextStages, updatedContacts });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao renomear etapa.'));
  });
}

export async function atomicDeleteCustomStage(
  group,
  stageName,
  replacementStage = '',
  dbName = DB_NAME
) {
  const targetStage = (stageName || '').trim();
  const fallbackStage = (replacementStage || '').trim() || (DEFAULT_STAGES[group] || [])[0] || '';
  if (!targetStage) throw new Error('Etapa inválida.');

  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['contacts', 'settings'], 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const settingsStore = tx.objectStore('settings');

    let nextStages = null;
    const updatedContacts = [];
    const nowIso = new Date().toISOString();

    const stagesReq = settingsStore.get('customStages');
    stagesReq.onsuccess = () => {
      const current = {
        ...defaultCustomStages(),
        ...(stagesReq.result?.value || {}),
      };
      const list = Array.isArray(current[group]) ? current[group] : [];
      nextStages = {
        ...current,
        [group]: list.filter((s) => s.toLowerCase() !== targetStage.toLowerCase()),
      };
      settingsStore.put({ key: 'customStages', value: nextStages });

      const allContactsReq = contactsStore.getAll();
      allContactsReq.onsuccess = () => {
        const all = allContactsReq.result || [];
        for (const contact of all) {
          if (contact.group === group && contact.stage === targetStage) {
            const updated = {
              ...contact,
              stage: fallbackStage,
              version: (contact.version || 1) + 1,
              updatedAt: nowIso,
            };
            contactsStore.put(updated);
            updatedContacts.push(updated);
          }
        }
      };
      allContactsReq.onerror = () => {
        tx.abort();
        reject(allContactsReq.error);
      };
    };
    stagesReq.onerror = () => {
      tx.abort();
      reject(stagesReq.error);
    };

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'settings_updated' });
      resolve({ customStages: nextStages, updatedContacts });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir etapa.'));
  });
}

export async function saveSetting(key, value, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['settings'], 'readwrite');
    tx.objectStore('settings').put({ key, value });
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'settings_updated', key });
      resolve(value);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar configuração.'));
  });
}

export async function putFinanceRecords(operations = [], dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  const storeNames = [...new Set(operations.map((op) => op.store))];
  if (storeNames.length === 0) return true;

  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeNames, 'readwrite');
    for (const op of operations) {
      const store = tx.objectStore(op.store);
      if (op.type === 'delete') {
        store.delete(op.id);
      } else {
        store.put(op.record);
      }
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'finance_updated' });
      resolve(true);
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar dados financeiros localmente.'));
  });
}

export async function saveMessageTemplateLocal(template, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['messageTemplates'], 'readwrite');
    tx.objectStore('messageTemplates').put(template);
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'templates_updated' });
      resolve({ template });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar template localmente.'));
  });
}

export async function deleteMessageTemplateLocal(templateId, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['messageTemplates'], 'readwrite');
    tx.objectStore('messageTemplates').delete(templateId);
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'templates_updated' });
      resolve({ templateId });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir template localmente.'));
  });
}

export async function bulkDeleteMessageTemplatesLocal(templateIds = [], dbName = DB_NAME) {
  if (!Array.isArray(templateIds) || templateIds.length === 0) {
    return { deletedIds: [] };
  }
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['messageTemplates'], 'readwrite');
    const store = tx.objectStore('messageTemplates');
    for (const id of templateIds) {
      store.delete(id);
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'templates_updated' });
      resolve({ deletedIds: templateIds });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir templates localmente.'));
  });
}

export async function bulkUpdateMessageTemplatesLocal(templates = [], dbName = DB_NAME) {
  if (!Array.isArray(templates) || templates.length === 0) {
    return { templates: [] };
  }
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['messageTemplates'], 'readwrite');
    const store = tx.objectStore('messageTemplates');
    for (const tpl of templates) {
      store.put(tpl);
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'templates_updated' });
      resolve({ templates });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao atualizar templates localmente.'));
  });
}

export async function importMessageTemplatesLocal(
  { toCreate = [], toUpdate = [], replaceAll = false } = {},
  dbName = DB_NAME
) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['messageTemplates'], 'readwrite');
    const store = tx.objectStore('messageTemplates');
    if (replaceAll) {
      store.clear();
    }
    for (const tpl of toCreate) {
      store.put(tpl);
    }
    for (const tpl of toUpdate) {
      store.put(tpl);
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'templates_updated' });
      resolve({ createdCount: toCreate.length, updatedCount: toUpdate.length, replaceAll });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao importar templates localmente.'));
  });
}

export async function saveExtractedCityLocal(record, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['extractedCities'], 'readwrite');
    tx.objectStore('extractedCities').put(record);
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'extracted_cities_updated' });
      resolve({ extractedCity: record });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao salvar cidade extraída localmente.'));
  });
}

export async function deleteExtractedCityLocal(id, dbName = DB_NAME) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['extractedCities'], 'readwrite');
    tx.objectStore('extractedCities').delete(id);
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'extracted_cities_updated' });
      resolve({ id });
    };
    tx.onerror = () => reject(tx.error || new Error('Erro ao excluir cidade extraída localmente.'));
  });
}

export async function bulkDeleteExtractedCitiesLocal(ids = [], dbName = DB_NAME) {
  if (!Array.isArray(ids) || ids.length === 0) return { deletedIds: [] };
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['extractedCities'], 'readwrite');
    const store = tx.objectStore('extractedCities');
    for (const id of ids) {
      store.delete(id);
    }
    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'extracted_cities_updated' });
      resolve({ deletedIds: ids });
    };
    tx.onerror = () =>
      reject(tx.error || new Error('Erro ao excluir cidades extraídas localmente.'));
  });
}

export async function atomicRestoreDatabase(
  { contacts, events, customStages, preferences, finance, messageTemplates, extractedCities },
  nowIso = new Date().toISOString(),
  dbName = DB_NAME
) {
  const db = await openDatabase(dbName);
  return new Promise((resolve, reject) => {
    const storeNames = [
      'contacts',
      'events',
      'settings',
      'messageTemplates',
      'extractedCities',
      ...FINANCE_STORES,
    ];
    const tx = db.transaction(storeNames, 'readwrite');
    const contactsStore = tx.objectStore('contacts');
    const eventsStore = tx.objectStore('events');
    const settingsStore = tx.objectStore('settings');

    let customError = null;
    try {
      contactsStore.clear();
      eventsStore.clear();

      for (const contact of contacts) {
        contactsStore.put(contact);
      }
      for (const ev of events) {
        eventsStore.put(ev);
      }

      if (Array.isArray(messageTemplates)) {
        const tplStore = tx.objectStore('messageTemplates');
        tplStore.clear();
        for (const tpl of messageTemplates) {
          tplStore.put(tpl);
        }
      }

      if (Array.isArray(extractedCities)) {
        const cityStore = tx.objectStore('extractedCities');
        cityStore.clear();
        for (const item of extractedCities) {
          cityStore.put(item);
        }
      }

      if (finance && typeof finance === 'object') {
        for (const storeName of FINANCE_STORES) {
          const st = tx.objectStore(storeName);
          st.clear();
          const list = Array.isArray(finance[storeName]) ? finance[storeName] : [];
          for (const item of list) {
            st.put(item);
          }
        }
      }

      settingsStore.put({
        key: 'customStages',
        value: {
          ...defaultCustomStages(),
          ...(customStages || {}),
        },
      });
      settingsStore.put({
        key: 'preferences',
        value: preferences && typeof preferences === 'object' ? preferences : {},
      });
      settingsStore.put({
        key: 'meta',
        value: { lastRestoredAt: nowIso },
      });
    } catch (err) {
      customError = err;
      tx.abort();
    }

    tx.oncomplete = () => {
      broadcastRemoteChange({ type: 'database_restored' });
      resolve(true);
    };
    tx.onabort = () => {
      reject(customError || tx.error || new Error('Falha ao restaurar backup; base preservada.'));
    };
    tx.onerror = () => {
      reject(customError || tx.error || new Error('Falha ao restaurar backup; base preservada.'));
    };
  });
}
