import React, { useEffect, useState } from 'react';
import { AlertTriangle, ShieldAlert } from 'lucide-react';
import apiClient from '../../services/apiClient';
import { useAuth } from '../../context/AuthContext';

/**
 * Displays a confidential moderation / warning / review notice for the signed-in user or seller.
 * Never displays reporter identities, emails, or report counts.
 */
export const AccountStatusBanner = ({ className = '' }) => {
  const { isAuthenticated } = useAuth();
  const [status, setStatus] = useState(null);

  useEffect(() => {
    if (!isAuthenticated) {
      setStatus(null);
      return;
    }
    let active = true;
    apiClient
      .get('/reports/my-status')
      .then((res) => {
        if (active && res?.data) setStatus(res.data);
      })
      .catch(() => {
        // Ignore transient network errors so the page stays usable
      });
    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  if (!status) return null;

  const accountStatus = String(status.accountStatus || 'ACTIVE').toUpperCase();
  const hasIssue =
    accountStatus === 'SUSPENDED' ||
    accountStatus === 'BLOCKED' ||
    Boolean(status.hasReportUnderReview) ||
    Number(status.warningCount || 0) > 0 ||
    Boolean(status.notice);

  if (!hasIssue) return null;

  const isSevere = accountStatus === 'SUSPENDED' || accountStatus === 'BLOCKED';
  const suspendedText = status.suspendedUntil
    ? ` Suspended until ${new Date(status.suspendedUntil).toLocaleString()}.`
    : '';

  return (
    <div
      role="status"
      className={`rounded-2xl border px-4 py-3 text-xs flex items-start gap-3 ${
        isSevere
          ? 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-200'
          : 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200'
      } ${className}`}
    >
      {isSevere ? (
        <ShieldAlert className="w-4 h-4 flex-shrink-0 mt-0.5" />
      ) : (
        <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
      )}
      <div className="space-y-0.5">
        <p className="font-bold">
          {accountStatus === 'BLOCKED'
            ? 'Your account is blocked.'
            : accountStatus === 'SUSPENDED'
            ? `Your account is temporarily suspended.${suspendedText}`
            : status.notice || 'Your account has received a report and is under review.'}
        </p>
        {status.moderationReason && (
          <p className="opacity-90">Reason: {status.moderationReason}</p>
        )}
        {Number(status.warningCount || 0) > 0 && (
          <p className="opacity-80">Official warnings on record: {status.warningCount}</p>
        )}
      </div>
    </div>
  );
};
