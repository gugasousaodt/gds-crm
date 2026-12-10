import { supabase } from './supabaseClient.js';

export function isPushSupported() {
  return (
    typeof window !== 'undefined' &&
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

function detectDeviceLabel() {
  const ua = navigator.userAgent || '';
  if (/android/i.test(ua)) return 'Android';
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS';
  if (/windows/i.test(ua)) return 'Windows';
  if (/macintosh|mac os/i.test(ua)) return 'Mac';
  if (/linux/i.test(ua)) return 'Linux';
  return 'Navegador';
}

async function getAccessToken() {
  if (!supabase) throw new Error('Supabase não configurado.');
  const { data, error } = await supabase.auth.getSession();
  if (error || !data?.session?.access_token) {
    throw new Error('Faça login para configurar as notificações.');
  }
  return data.session.access_token;
}

async function callPushFunction(action) {
  const token = await getAccessToken();
  const baseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const publishableKey = (
    import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    import.meta.env.VITE_SUPABASE_ANON_KEY ||
    ''
  ).trim();

  const response = await fetch(`${baseUrl}/functions/v1/send-followup-push`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      apikey: publishableKey,
    },
    body: JSON.stringify({ action }),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data?.error || 'Falha ao comunicar com o serviço de notificações.');
  }
  return data;
}

async function getServiceWorkerRegistration() {
  let reg = await navigator.serviceWorker.getRegistration('/sw.js');
  if (!reg) {
    reg = await navigator.serviceWorker.register('/sw.js');
  }
  await navigator.serviceWorker.ready;
  return reg;
}

export async function getPushStatus() {
  if (!isPushSupported()) {
    return { supported: false, permission: 'unsupported', subscribed: false, devicesCount: 0 };
  }

  const permission = Notification.permission;
  let subscribed = false;
  let devicesCount = 0;

  try {
    const reg = await navigator.serviceWorker.getRegistration('/sw.js');
    const currentSub = reg ? await reg.pushManager.getSubscription() : null;
    subscribed = Boolean(currentSub);

    if (supabase) {
      const { count } = await supabase
        .from('crm_push_subscriptions')
        .select('id', { count: 'exact', head: true });
      devicesCount = count || 0;
    }
  } catch {
    // Mantém estado seguro caso o navegador restrinja acesso
  }

  return {
    supported: true,
    permission,
    subscribed,
    devicesCount,
  };
}

export async function subscribeCurrentDevice() {
  if (!isPushSupported()) {
    throw new Error('Este navegador não suporta notificações Web Push.');
  }
  if (!supabase) {
    throw new Error('Conecte sua conta na nuvem para ativar notificações.');
  }

  const permission = await Notification.requestPermission();
  if (permission !== 'granted') {
    throw new Error(
      'Permissão negada. Libere notificações nas configurações do navegador para este site.'
    );
  }

  const { vapidPublicKey } = await callPushFunction('get_config');
  if (!vapidPublicKey) {
    throw new Error('Chave pública de notificação indisponível.');
  }

  const reg = await getServiceWorkerRegistration();
  let subscription = await reg.pushManager.getSubscription();

  if (!subscription) {
    subscription = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
    });
  }

  const subJson = subscription.toJSON();
  const endpoint = subJson.endpoint;
  const p256dh = subJson.keys?.p256dh;
  const auth = subJson.keys?.auth;

  if (!endpoint || !p256dh || !auth) {
    throw new Error('Não foi possível obter as chaves de inscrição deste dispositivo.');
  }

  const { error } = await supabase.from('crm_push_subscriptions').upsert(
    {
      endpoint,
      p256dh,
      auth,
      device_label: detectDeviceLabel(),
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,endpoint' }
  );

  if (error) {
    throw new Error(error.message || 'Erro ao salvar a inscrição deste dispositivo.');
  }

  return getPushStatus();
}

export async function unsubscribeCurrentDevice() {
  if (!isPushSupported()) return getPushStatus();

  const reg = await navigator.serviceWorker.getRegistration('/sw.js');
  const subscription = reg ? await reg.pushManager.getSubscription() : null;

  if (subscription) {
    const endpoint = subscription.endpoint;
    await subscription.unsubscribe().catch(() => {});
    if (supabase && endpoint) {
      await supabase.from('crm_push_subscriptions').delete().eq('endpoint', endpoint);
    }
  }

  return getPushStatus();
}

export async function sendTestPushNotification() {
  return callPushFunction('test');
}
