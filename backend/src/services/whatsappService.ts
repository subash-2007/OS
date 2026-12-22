import { ReminderType } from '../models/NotificationJob';

export function formatWhatsAppReminderText(params: {
  teacherName: string;
  taskTitle: string;
  deadline: Date;
  priority: string;
  reminderType: ReminderType;
}): string {
  const formattedDeadline = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(params.deadline);

  if (params.reminderType === '5_DAY') {
    return `Academic Task Reminder\n\nHello ${params.teacherName},\n\nYou have an upcoming academic task.\nTask: ${params.taskTitle}\nDeadline: ${formattedDeadline}\nRemaining Time: 5 Days\nPriority: ${params.priority}\n\nPlease complete the task before the deadline.\nDepartment Academic Workflow System.`;
  }
  if (params.reminderType === '3_DAY') {
    return `Deadline Approaching!\n\nHello ${params.teacherName},\n\nYour academic task is approaching its deadline.\nTask: ${params.taskTitle}\nDeadline: ${formattedDeadline}\nRemaining Time: 3 Days.\n\nPlease ensure timely completion.`;
  }
  return `Urgent Academic Reminder!\n\nHello ${params.teacherName},\n\nYour task deadline is tomorrow.\nTask: ${params.taskTitle}\nDeadline: ${formattedDeadline}\n\nPlease complete the task as soon as possible.`;
}

function normalizeWhatsAppNumber(raw?: string): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length >= 11 && digits.length <= 15) return digits;
  return null;
}

export function isWhatsAppConfigured(): boolean {
  return Boolean(process.env.WHATSAPP_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID);
}

export async function sendWhatsAppReminder(params: {
  whatsappNumber?: string;
  whatsappConsent: boolean;
  messageBody: string;
}): Promise<{
  ok: boolean;
  providerMessageId?: string;
  errorMessage?: string;
}> {
  if (!isWhatsAppConfigured()) {
    return {
      ok: false,
      errorMessage: 'WhatsApp integration is not configured.',
    };
  }

  if (!params.whatsappConsent) {
    return {
      ok: false,
      errorMessage: 'Teacher has not opted in to WhatsApp notifications.',
    };
  }

  const normalizedPhone = normalizeWhatsAppNumber(params.whatsappNumber);
  if (!normalizedPhone) {
    return {
      ok: false,
      errorMessage: 'Invalid or missing WhatsApp phone number.',
    };
  }

  const token = process.env.WHATSAPP_API_TOKEN!;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID!;

  try {
    const response = await fetch(
      `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: normalizedPhone,
          type: 'text',
          text: { body: params.messageBody },
        }),
      }
    );

    const payload = (await response.json()) as {
      messages?: Array<{ id: string }>;
      error?: { message?: string };
    };

    if (!response.ok) {
      return {
        ok: false,
        errorMessage: payload.error?.message || `WhatsApp API HTTP ${response.status}`,
      };
    }

    return {
      ok: true,
      providerMessageId: payload.messages?.[0]?.id,
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: err instanceof Error ? err.message : 'WhatsApp network error',
    };
  }
}
