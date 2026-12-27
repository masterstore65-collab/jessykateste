const BASE_URL = import.meta.env.VITE_SUPABASE_URL || '';

export interface WhatsAppStatus {
  state: 'disconnected' | 'qr' | 'connecting' | 'connected';
  qrDataUrl: string | null;
  phone: string | null;
  waVersion: string | null;
  baileysVersion: string | null;
  lastError: string | null;
}

export async function getWhatsAppStatus(): Promise<WhatsAppStatus> {
  const res = await fetch(`${BASE_URL}/whatsapp/status`);
  if (!res.ok) throw new Error('Falha ao consultar status do WhatsApp');
  return res.json();
}

export async function sendWhatsAppMessage(phone: string, message: string): Promise<boolean> {
  try {
    const clean = String(phone || '').replace(/\D/g, '');
    if (clean.length < 10) return false;
    const res = await fetch(`${BASE_URL}/whatsapp/send`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: clean, message }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function reconnectWhatsApp() {
  const res = await fetch(`${BASE_URL}/whatsapp/reconnect`, { method: 'POST' });
  return res.json();
}

export async function logoutWhatsApp() {
  const res = await fetch(`${BASE_URL}/whatsapp/logout`, { method: 'POST' });
  return res.json();
}

export async function updateBaileysPackage() {
  const res = await fetch(`${BASE_URL}/whatsapp/update-baileys`, { method: 'POST' });
  return res.json();
}
