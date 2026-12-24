import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ShieldAlert } from 'lucide-react-native';
import { useTheme } from '../theme/ThemeContext';
import { useAuthStore } from '../store/useAuthStore';
import { reportService } from '../services/aiService';

/**
 * Confidential moderation / warning / under-review banner for the signed-in account.
 * Never reveals reporter identities, emails, or report counts.
 */
export const AccountStatusBanner: React.FC = () => {
  const { colors } = useTheme();
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);

  const { data: status } = useQuery({
    queryKey: ['reports', 'my-status'],
    queryFn: () => reportService.getMyStatus(),
    enabled: isAuthenticated,
    staleTime: 30000,
  });

  if (!status) return null;

  const accountStatus = String(status.accountStatus || 'ACTIVE').toUpperCase();
  const warningCount = Number(status.warningCount || 0);
  const hasIssue =
    accountStatus === 'SUSPENDED' ||
    accountStatus === 'BLOCKED' ||
    Boolean(status.hasReportUnderReview) ||
    warningCount > 0 ||
    Boolean(status.notice);

  if (!hasIssue) return null;

  const isSevere = accountStatus === 'SUSPENDED' || accountStatus === 'BLOCKED';
  const suspendedText = status.suspendedUntil
    ? ` Suspended until ${new Date(status.suspendedUntil).toLocaleString()}.`
    : '';
  const tint = isSevere ? colors.danger : colors.warning;
  const bg = isSevere ? 'rgba(239,68,68,0.12)' : 'rgba(245,158,11,0.14)';

  return (
    <View style={[styles.container, { backgroundColor: bg, borderColor: tint }]}>
      {isSevere ? <ShieldAlert size={18} color={tint} /> : <AlertTriangle size={18} color={tint} />}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={[styles.title, { color: tint }]}>
          {accountStatus === 'BLOCKED'
            ? 'Your account is blocked.'
            : accountStatus === 'SUSPENDED'
            ? `Your account is temporarily suspended.${suspendedText}`
            : status.notice || 'Your account has received a report and is under review.'}
        </Text>
        {status.moderationReason ? (
          <Text style={[styles.sub, { color: colors.textMuted }]}>Reason: {status.moderationReason}</Text>
        ) : null}
        {warningCount > 0 ? (
          <Text style={[styles.sub, { color: colors.textSubtle }]}>
            Official warnings on record: {warningCount}
          </Text>
        ) : null}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
  },
  title: { fontSize: 12, fontWeight: '800', lineHeight: 16 },
  sub: { fontSize: 11, lineHeight: 15 },
});
