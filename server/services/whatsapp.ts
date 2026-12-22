export interface WhatsAppDispatchResult {
  status: 'DISABLED' | 'SENT' | 'SKIPPED';
  detail: string;
}

function isAllowedExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === 'localhost' ||
      host === '127.0.0.1' ||
      host === '::1' ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      host.startsWith('169.254.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export class WhatsAppService {
  static isConfigured(): boolean {
    const url = process.env.WHATSAPP_API_URL?.trim();
    const token = process.env.WHATSAPP_API_TOKEN?.trim();
    return Boolean(url && token && isAllowedExternalHttpsUrl(url));
  }

  static async sendMessage(toPhone: string, message: string): Promise<WhatsAppDispatchResult> {
    if (!this.isConfigured()) {
      return {
        status: 'DISABLED',
        detail: 'WHATSAPP_API_URL dan WHATSAPP_API_TOKEN belum dikonfigurasi. Notifikasi internal tetap aktif.',
      };
    }

    const sanitizedPhone = toPhone.replace(/[^\d+]/g, '');
    if (sanitizedPhone.length < 9) {
      return {
        status: 'SKIPPED',
        detail: 'Nomor WhatsApp penerima tidak valid.',
      };
    }

    const url = process.env.WHATSAPP_API_URL!.trim();
    const token = process.env.WHATSAPP_API_TOKEN!.trim();

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          to: sanitizedPhone,
          message,
        }),
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (!response.ok) {
        return {
          status: 'SKIPPED',
          detail: `Provider WhatsApp mengembalikan status ${response.status}.`,
        };
      }

      return {
        status: 'SENT',
        detail: 'Pesan WhatsApp terkirim melalui provider resmi.',
      };
    } catch {
      return {
        status: 'SKIPPED',
        detail: 'Pengiriman WhatsApp dilewati karena jaringan provider tidak terjangkau.',
      };
    }
  }
}
