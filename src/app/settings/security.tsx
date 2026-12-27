import React, { useEffect, useState } from 'react';
import { Alert, StyleSheet, Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { clearFinancialDataForUser, setPreference } from '@/database/repositories';
import {
  authenticateWithBiometrics,
  getBiometricCapability,
  type BiometricCapability,
} from '@/services/security/securityService';

export default function SecurityPrivacyScreen() {
  const { colors, typography } = useTheme();
  const user = useAppStore((s) => s.user);
  const biometricLockEnabled = useAppStore((s) => s.biometricLockEnabled);
  const setBiometricLockEnabled = useAppStore((s) => s.setBiometricLockEnabled);
  const privacyMaskAmounts = useAppStore((s) => s.privacyMaskAmounts);
  const togglePrivacyMask = useAppStore((s) => s.togglePrivacyMask);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [bio, setBio] = useState<BiometricCapability>({
    hasHardware: false,
    isEnrolled: false,
    supportedLabel: 'Device biometrics',
  });

  useEffect(() => {
    getBiometricCapability().then(setBio);
  }, []);

  const handleToggleBiometric = async (next: boolean) => {
    if (!user) return;
    if (next) {
      if (!bio.hasHardware || !bio.isEnrolled) {
        showToast('Set up fingerprint or Face ID in device settings first.', 'warning');
        return;
      }
      const auth = await authenticateWithBiometrics('Confirm biometric lock');
      if (!auth.success) {
        showToast(auth.error ?? 'Could not enable biometric lock.', 'error');
        return;
      }
    }
    setBiometricLockEnabled(next);
    await setPreference(user.id, 'biometric_lock_enabled', next ? 'true' : 'false');
    showToast(next ? 'Biometric app lock enabled' : 'Biometric app lock disabled', 'info');
  };

  const confirmClearData = () => {
    if (!user) return;
    Alert.alert(
      'Clear all financial data?',
      'This permanently deletes accounts, transactions, budgets, check-ins, and XP from this device. Make an encrypted backup first if you may want them back.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Clear data',
          style: 'destructive',
          onPress: async () => {
            await clearFinancialDataForUser(user.id);
            bumpDataVersion();
            showToast('Local financial data cleared', 'info');
          },
        },
      ],
    );
  };

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar title="Security & privacy" onBack={() => router.back()} />

      <Card style={{ borderColor: colors.income }}>
        <View style={styles.statusRow}>
          <Ionicons name="shield-checkmark" size={24} color={colors.income} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              Stored locally on this device
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              Ledgerly V1 never uploads transactions to Firestore or third-party servers.
            </Text>
          </View>
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              App lock ({bio.supportedLabel})
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              Require authentication whenever Ledgerly returns from the background
            </Text>
          </View>
          <Switch
            value={biometricLockEnabled}
            onValueChange={handleToggleBiometric}
            trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 12 }}>
        <View style={styles.switchRow}>
          <View style={{ flex: 1, marginRight: 12 }}>
            <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
              Mask amounts on screen
            </Text>
            <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
              Hide balances and transaction values when in public
            </Text>
          </View>
          <Switch
            value={privacyMaskAmounts}
            onValueChange={togglePrivacyMask}
            trackColor={{ false: colors.surfaceElevated, true: colors.accent }}
          />
        </View>
      </Card>

      <Card style={{ marginTop: 14 }}>
        <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
          Minimal permissions
        </Text>
        <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 6, lineHeight: 20 }]}>
          • No SMS reading{'\n'}
          • No contacts or location access{'\n'}
          • No banking passwords, PINs, OTPs, or full card numbers{'\n'}
          • OS cloud auto-backup disabled in app configuration (`allowBackup: false`){'\n'}
          • Uninstalling the app without a verified encrypted backup removes local records
        </Text>
      </Card>

      <View style={{ marginTop: 24 }}>
        <Button
          title="Clear local financial data"
          variant="danger"
          onPress={confirmClearData}
          leftIcon={<Ionicons name="trash-outline" size={18} color={colors.error} />}
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
