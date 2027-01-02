import { AlertRule } from '../models/AlertRule.js';
import { GmailToken } from '../models/GmailToken.js';
import { IgnoredEmail } from '../models/IgnoredEmail.js';
import { NotificationLog } from '../models/NotificationLog.js';
import { OAuthState } from '../models/OAuthState.js';
import { Subscription } from '../models/Subscription.js';
import { SubscriptionCandidate } from '../models/SubscriptionCandidate.js';

// Order matters: remove the ways to reconnect Gmail first, then the data.
const USER_COLLECTIONS = [
  ['oauthStates', OAuthState],
  ['gmailTokens', GmailToken],
  ['subscriptionCandidates', SubscriptionCandidate],
  ['ignoredEmails', IgnoredEmail],
  ['subscriptions', Subscription],
  ['alertRules', AlertRule],
  ['notificationLogs', NotificationLog],
];

export async function deleteAccountData(req, res) {
  if (req.body?.confirm !== 'DELETE') {
    return res.status(400).json({
      error: { code: 'CONFIRMATION_REQUIRED', message: 'Send { "confirm": "DELETE" } to delete your data.' },
    });
  }

  const userId = req.user?.id || req.auth?.userId;
  const deleted = {};
  for (const [key, Model] of USER_COLLECTIONS) {
    const { deletedCount } = await Model.deleteMany({ userId });
    deleted[key] = deletedCount;
  }

  return res.status(200).json({ success: true, deleted });
}
