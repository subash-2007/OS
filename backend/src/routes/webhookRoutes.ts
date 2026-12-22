import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { env } from '../config/env';
import { NotificationJob } from '../models/NotificationJob';
import { NotificationLog, NotificationDeliveryStatus } from '../models/NotificationLog';

const router = Router();

router.get('/whatsapp', (req: Request, res: Response) => {
  const mode = req.query['hub.mode'];
  const token = req.query['hub.verify_token'];
  const challenge = req.query['hub.challenge'];

  if (
    mode === 'subscribe' &&
    env.whatsappWebhookVerifyToken &&
    token === env.whatsappWebhookVerifyToken
  ) {
    res.status(200).send(challenge);
    return;
  }
  res.sendStatus(403);
});

router.post('/whatsapp', async (req: Request, res: Response) => {
  const appSecret = process.env.WHATSAPP_APP_SECRET;
  const sigHeader = req.headers['x-hub-signature-256'] as string | undefined;

  if (appSecret && sigHeader) {
    const expected =
      'sha256=' +
      crypto
        .createHmac('sha256', appSecret)
        .update(JSON.stringify(req.body))
        .digest('hex');

    if (
      sigHeader.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sigHeader), Buffer.from(expected))
    ) {
      res.sendStatus(403);
      return;
    }
  }

  const body = req.body as {
    entry?: Array<{
      changes?: Array<{
        value?: {
          statuses?: Array<{ id?: string; status?: string }>;
        };
      }>;
    }>;
  };

  for (const entry of body.entry ?? []) {
    for (const change of entry.changes ?? []) {
      for (const st of change.value?.statuses ?? []) {
        if (!st.id || !st.status) continue;
        const mapped: NotificationDeliveryStatus =
          st.status === 'delivered'
            ? 'DELIVERED'
            : st.status === 'read'
            ? 'READ'
            : st.status === 'failed'
            ? 'FAILED'
            : 'SENT';

        await NotificationLog.updateMany(
          { providerMessageId: st.id },
          { $set: { status: mapped } }
        );
        if (mapped === 'DELIVERED' || mapped === 'FAILED') {
          await NotificationJob.updateMany(
            { providerMessageId: st.id },
            { $set: { status: mapped } }
          );
        }
      }
    }
  }

  res.sendStatus(200);
});

export default router;
