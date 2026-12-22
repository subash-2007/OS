import { Response } from 'express';
import { Email } from '../models/Email';
import { EmailAccount, EmailProvider } from '../models/EmailAccount';
import {
  connectEmailAccount,
  isProviderOAuthConfigured,
  syncEmailAccount,
} from '../services/emailService';
import { AuthenticatedRequest } from '../types';
import { AppError, asyncHandler } from '../utils/errors';

export const listMyEmailAccounts = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const accounts = await EmailAccount.find({ teacherId: req.user!._id }).sort({
      provider: 1,
    });
    res.json({
      success: true,
      data: {
        accounts,
        providerStatus: {
          gmailConfigured: isProviderOAuthConfigured('GMAIL'),
          outlookConfigured: isProviderOAuthConfigured('OUTLOOK'),
        },
      },
    });
  }
);

export const connectMyEmailAccount = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const { provider, emailAddress } = req.body as {
      provider: EmailProvider;
      emailAddress?: string;
    };

    if (!['GMAIL', 'OUTLOOK'].includes(provider)) {
      throw new AppError('Unsupported email provider', 400, 'INVALID_PROVIDER');
    }

    const account = await connectEmailAccount({
      teacherId: req.user!._id,
      departmentId: req.user!.departmentId!,
      provider,
      emailAddress: emailAddress || req.user!.email,
    });

    res.status(201).json({ success: true, data: account });
  }
);

export const syncMyEmailAccount = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const result = await syncEmailAccount(String(req.params.id), req.user!._id);
    if (!result) {
      throw new AppError('Email account not found or disconnected', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: result });
  }
);

export const disconnectMyEmailAccount = asyncHandler<AuthenticatedRequest>(
  async (req, res: Response) => {
    const account = await EmailAccount.findOneAndUpdate(
      { _id: req.params.id, teacherId: req.user!._id },
      {
        connectionStatus: 'DISCONNECTED',
        encryptedAccessToken: null,
        encryptedRefreshToken: null,
      },
      { new: true }
    );
    if (!account) {
      throw new AppError('Email account not found', 404, 'NOT_FOUND');
    }
    res.json({ success: true, data: account });
  }
);

export const listMyEmails = asyncHandler<AuthenticatedRequest>(async (req, res: Response) => {
  const category = req.query.category as string | undefined;
  const search = (req.query.search as string | undefined)?.trim();

  const filter: Record<string, unknown> = { teacherId: req.user!._id };
  if (category) filter.category = category;
  if (search) {
    filter.$or = [
      { subject: { $regex: search, $options: 'i' } },
      { senderName: { $regex: search, $options: 'i' } },
      { senderEmail: { $regex: search, $options: 'i' } },
    ];
  }

  const emails = await Email.find(filter)
    .populate('linkedTaskId', 'title deadline priority overallStatus')
    .sort({ receivedAt: -1 })
    .limit(50);

  res.json({ success: true, data: emails });
});
