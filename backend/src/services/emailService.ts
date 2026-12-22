import { Types } from 'mongoose';
import { syncInstitutionalEmailsForTeacher } from '../agents/emailAgent';
import { EmailAccount, EmailProvider } from '../models/EmailAccount';
import { isGoogleOAuthConfigured } from './googleOAuthService';
import { recordAuditLog } from '../utils/audit';
import { AppError } from '../utils/errors';
import { encryptSecret } from '../utils/encryption';

export function isProviderOAuthConfigured(provider: EmailProvider): boolean {
  if (provider === 'GMAIL') {
    return isGoogleOAuthConfigured();
  }
  return Boolean(process.env.MICROSOFT_CLIENT_ID && process.env.MICROSOFT_CLIENT_SECRET);
}

export async function connectEmailAccount(params: {
  teacherId: Types.ObjectId;
  departmentId: Types.ObjectId;
  provider: EmailProvider;
  emailAddress: string;
}) {
  if (!isProviderOAuthConfigured(params.provider)) {
    const label = params.provider === 'GMAIL' ? 'Gmail' : 'Microsoft Outlook';
    throw new AppError(
      `${label} integration is not configured. Please ask your Super Admin to configure OAuth credentials.`,
      503,
      'INTEGRATION_NOT_CONFIGURED'
    );
  }

  const account = await EmailAccount.findOneAndUpdate(
    { teacherId: params.teacherId, provider: params.provider },
    {
      teacherId: params.teacherId,
      departmentId: params.departmentId,
      provider: params.provider,
      emailAddress: params.emailAddress.toLowerCase(),
      encryptedAccessToken: encryptSecret('oauth_pending'),
      encryptedRefreshToken: null,
      connectionStatus: 'CONNECTED',
      lastSyncAt: null,
    },
    { upsert: true, new: true }
  );

  await recordAuditLog({
    userId: params.teacherId,
    action: 'EMAIL_ACCOUNT_CONNECTED',
    entityType: 'EmailAccount',
    entityId: account._id,
    departmentId: params.departmentId,
    newValue: { provider: params.provider },
  });

  return account;
}

export async function syncEmailAccount(accountId: string, teacherId: Types.ObjectId) {
  const account = await EmailAccount.findOne({ _id: accountId, teacherId });
  if (!account || account.connectionStatus === 'DISCONNECTED') {
    return null;
  }

  if (!isProviderOAuthConfigured(account.provider)) {
    const label = account.provider === 'GMAIL' ? 'Gmail' : 'Microsoft Outlook';
    throw new AppError(
      `${label} integration is not configured.`,
      503,
      'INTEGRATION_NOT_CONFIGURED'
    );
  }

  if (account.provider === 'GMAIL') {
    return syncInstitutionalEmailsForTeacher(teacherId);
  }

  account.lastSyncAt = new Date();
  await account.save();

  return { account, newProcessedCount: 0 };
}
