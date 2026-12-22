import crypto from 'crypto';
import { google } from 'googleapis';
import { Types } from 'mongoose';
import { env } from '../config/env';
import { EmailAccount } from '../models/EmailAccount';
import { decryptSecret, encryptSecret } from '../utils/encryption';
import { AppError } from '../utils/errors';

export const INSTITUTIONAL_EMAIL_DOMAIN = 'sece.ac.in';

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/calendar.events',
  'https://www.googleapis.com/auth/userinfo.email',
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(env.gmailClientId && env.gmailClientSecret && env.googleRedirectUri);
}

export function createOAuth2Client() {
  if (!isGoogleOAuthConfigured()) {
    throw new AppError(
      'Google OAuth is not configured. Set GMAIL_CLIENT_ID, GMAIL_CLIENT_SECRET, and GOOGLE_REDIRECT_URI.',
      503,
      'INTEGRATION_NOT_CONFIGURED'
    );
  }
  return new google.auth.OAuth2(
    env.gmailClientId,
    env.gmailClientSecret,
    env.googleRedirectUri
  );
}

function signOAuthState(payload: {
  mode?: 'connect' | 'login';
  teacherId: string;
  departmentId: string;
  exp: number;
}): string {
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyOAuthState(state: string): {
  mode: 'connect' | 'login';
  teacherId: string;
  departmentId: string;
} {
  const [encoded, sig] = state.split('.');
  if (!encoded || !sig) {
    throw new AppError('Invalid OAuth state parameter', 400, 'INVALID_OAUTH_STATE');
  }
  const expected = crypto
    .createHmac('sha256', env.jwtAccessSecret)
    .update(encoded)
    .digest('base64url');

  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
    throw new AppError('OAuth state signature mismatch', 400, 'INVALID_OAUTH_STATE');
  }

  const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as {
    mode?: 'connect' | 'login';
    teacherId: string;
    departmentId: string;
    exp: number;
  };
  if (Date.now() > parsed.exp) {
    throw new AppError('OAuth state expired', 400, 'EXPIRED_OAUTH_STATE');
  }
  return {
    mode: parsed.mode ?? 'connect',
    teacherId: parsed.teacherId,
    departmentId: parsed.departmentId,
  };
}

export function generateGoogleLoginUrl(): string {
  const client = createOAuth2Client();
  const state = signOAuthState({
    mode: 'login',
    teacherId: 'sso',
    departmentId: 'sso',
    exp: Date.now() + 10 * 60 * 1000,
  });

  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'select_account',
    scope: ['openid', 'https://www.googleapis.com/auth/userinfo.email'],
    state,
    hd: INSTITUTIONAL_EMAIL_DOMAIN,
  });
}

export async function verifyGoogleIdTokenPayload(idToken: string): Promise<string> {
  if (!idToken) {
    throw new AppError('Missing Google ID token', 401, 'INVALID_ID_TOKEN');
  }
  const client = createOAuth2Client();
  const ticket = await client.verifyIdToken({
    idToken,
    audience: env.gmailClientId,
  });
  const payload = ticket.getPayload();
  const emailAddress = payload?.email?.toLowerCase();

  if (!payload?.email_verified || !emailAddress) {
    throw new AppError('Google account email is not verified.', 401, 'UNVERIFIED_GOOGLE_EMAIL');
  }

  if (!emailAddress.endsWith(`@${INSTITUTIONAL_EMAIL_DOMAIN}`)) {
    throw new AppError(
      `Only verified @${INSTITUTIONAL_EMAIL_DOMAIN} accounts can sign in.`,
      403,
      'INVALID_INSTITUTIONAL_DOMAIN'
    );
  }
  return emailAddress;
}

export async function exchangeGoogleLoginEmail(code: string): Promise<string> {
  const client = createOAuth2Client();
  const { tokens } = await client.getToken(code);

  if (!tokens.id_token) {
    throw new AppError('Google OAuth did not return an ID token.', 401, 'MISSING_ID_TOKEN');
  }

  return verifyGoogleIdTokenPayload(tokens.id_token);
}

export function generateGoogleAuthUrl(teacherId: Types.ObjectId, departmentId: Types.ObjectId): string {
  const client = createOAuth2Client();
  const state = signOAuthState({
    teacherId: teacherId.toString(),
    departmentId: departmentId.toString(),
    exp: Date.now() + 10 * 60 * 1000,
  });

  return client.generateAuthUrl({
    access_type: 'offline',
    prompt: 'consent',
    scope: GOOGLE_SCOPES,
    state,
    hd: INSTITUTIONAL_EMAIL_DOMAIN,
  });
}

export async function handleGoogleOAuthCallback(code: string, state: string) {
  const { teacherId, departmentId } = verifyOAuthState(state);
  const client = createOAuth2Client();

  const { tokens } = await client.getToken(code);
  client.setCredentials(tokens);

  const oauth2 = google.oauth2({ version: 'v2', auth: client });
  const userInfo = await oauth2.userinfo.get();
  const emailAddress = userInfo.data.email?.toLowerCase();

  if (!emailAddress || !emailAddress.endsWith(`@${INSTITUTIONAL_EMAIL_DOMAIN}`)) {
    throw new AppError(
      `Only verified @${INSTITUTIONAL_EMAIL_DOMAIN} institutional accounts are permitted.`,
      403,
      'INVALID_INSTITUTIONAL_DOMAIN'
    );
  }

  const encryptedAccessToken = tokens.access_token ? encryptSecret(tokens.access_token) : null;
  const encryptedRefreshToken = tokens.refresh_token ? encryptSecret(tokens.refresh_token) : null;

  const account = await EmailAccount.findOneAndUpdate(
    { teacherId: new Types.ObjectId(teacherId), provider: 'GMAIL' },
    {
      teacherId: new Types.ObjectId(teacherId),
      departmentId: new Types.ObjectId(departmentId),
      provider: 'GMAIL',
      emailAddress,
      encryptedAccessToken,
      ...(encryptedRefreshToken ? { encryptedRefreshToken } : {}),
      tokenExpiry: tokens.expiry_date ? new Date(tokens.expiry_date) : null,
      scopes: GOOGLE_SCOPES,
      calendarSyncEnabled: true,
      connectionStatus: 'CONNECTED',
    },
    { upsert: true, new: true }
  );

  return account;
}

export async function getAuthorizedGoogleClientForTeacher(teacherId: Types.ObjectId) {
  const account = await EmailAccount.findOne({
    teacherId,
    provider: 'GMAIL',
    connectionStatus: 'CONNECTED',
  }).select('+encryptedAccessToken +encryptedRefreshToken');

  if (!account) {
    return null;
  }

  const client = createOAuth2Client();
  const accessToken = account.encryptedAccessToken
    ? decryptSecret(account.encryptedAccessToken)
    : undefined;
  const refreshToken = account.encryptedRefreshToken
    ? decryptSecret(account.encryptedRefreshToken)
    : undefined;

  client.setCredentials({
    access_token: accessToken,
    refresh_token: refreshToken,
    expiry_date: account.tokenExpiry ? account.tokenExpiry.getTime() : undefined,
  });

  client.on('tokens', async (newTokens) => {
    try {
      const update: Record<string, unknown> = {};
      if (newTokens.access_token) {
        update.encryptedAccessToken = encryptSecret(newTokens.access_token);
      }
      if (newTokens.refresh_token) {
        update.encryptedRefreshToken = encryptSecret(newTokens.refresh_token);
      }
      if (newTokens.expiry_date) {
        update.tokenExpiry = new Date(newTokens.expiry_date);
      }
      if (Object.keys(update).length > 0) {
        await EmailAccount.findByIdAndUpdate(account._id, update);
      }
    } catch {
      // Token persistence error should not crash active request
    }
  });

  return { client, account };
}
