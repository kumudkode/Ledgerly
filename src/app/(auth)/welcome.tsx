import React, { useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import {
  AnimatedEntry,
  Button,
  Card,
  InputField,
  type InputFieldRef,
  KeyboardModalSheet,
  LedgerlyLogo,
  Screen,
} from '@/components';
import {
  createLocalOfflineSession,
  getFirebaseConfigStatus,
  signInWithGoogle,
} from '@/services/firebase/authService';
import { enterDemoMode } from '@/services/demo/demoMode';
import { openAccountDatabase } from '@/database/client';
import { ensureLocalUser, getPreference } from '@/database/repositories';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { getDeviceTimezone } from '@/utils/dates';

export default function WelcomeScreen() {
  const { colors, typography, radii } = useTheme();
  const showToast = useToastStore((s) => s.show);
  const setUser = useAppStore((s) => s.setUser);
  const setDemoMode = useAppStore((s) => s.setDemoMode);
  const setOnboardingCompleted = useAppStore((s) => s.setOnboardingCompleted);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);

  const [googleLoading, setGoogleLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showLocalModal, setShowLocalModal] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [localLoading, setLocalLoading] = useState(false);
  const [infoModal, setInfoModal] = useState<'privacy' | 'terms' | null>(null);

  const emailRef = useRef<InputFieldRef>(null);
  const firebaseStatus = getFirebaseConfigStatus();

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setGoogleLoading(true);
    try {
      const result = await signInWithGoogle();
      if (!result.ok) {
        setAuthError(result.message);
        if (result.code === 'not_configured') {
          setShowLocalModal(true);
        }
        return;
      }
      const db = await openAccountDatabase(result.session.firebaseUid);
      const user = await ensureLocalUser(
        {
          firebaseUid: result.session.firebaseUid,
          displayName: result.session.displayName,
          email: result.session.email,
          timezone: getDeviceTimezone(),
        },
        db,
      );
      setDemoMode(false);
      setUser(user);
      const onboarded = await getPreference(user.id, 'onboarding_completed', db);
      setOnboardingCompleted(onboarded === 'true');
      router.replace(onboarded === 'true' ? '/(tabs)/home' : '/(onboarding)/profile');
    } catch {
      setAuthError('Authentication failed. Please check your connection and try again.');
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleLocalStart = async () => {
    if (localLoading) return;
    setLocalLoading(true);
    setAuthError(null);
    try {
      const session = await createLocalOfflineSession({
        displayName: displayName.trim() || 'Ledgerly User',
        email: email.trim() || 'local@ledgerly.device',
      });
      const db = await openAccountDatabase(session.firebaseUid);
      const user = await ensureLocalUser(
        {
          firebaseUid: session.firebaseUid,
          displayName: session.displayName,
          email: session.email,
          timezone: getDeviceTimezone(),
        },
        db,
      );
      setDemoMode(false);
      setUser(user);
      const onboarded = await getPreference(user.id, 'onboarding_completed', db);
      setOnboardingCompleted(onboarded === 'true');
      setShowLocalModal(false);
      showToast('Private offline profile ready', 'success');
      router.replace(onboarded === 'true' ? '/(tabs)/home' : '/(onboarding)/profile');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not create local profile.');
    } finally {
      setLocalLoading(false);
    }
  };

  const handleEnterDemo = async () => {
    if (demoLoading) return;
    setDemoLoading(true);
    setAuthError(null);
    try {
      const demoUser = await enterDemoMode();
      setUser(demoUser);
      setDemoMode(true);
      setOnboardingCompleted(true);
      bumpDataVersion();
      showToast('Exploring isolated Demo Mode', 'info');
      router.replace('/(tabs)/home');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Could not start Demo Mode.');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <Screen scroll contentContainerStyle={styles.scrollContent}>
      <AnimatedEntry offsetY={8}>
        <View style={styles.brandRow}>
          <LedgerlyLogo size={42} />
          <Text style={[typography.sectionTitle, { color: colors.textPrimary, marginLeft: 12 }]}>
            Ledgerly
          </Text>
        </View>

        <Text
          style={[
            typography.amountHero,
            { color: colors.textPrimary, marginTop: 30, fontSize: 32, lineHeight: 38 },
          ]}
        >
          Your money.{'\n'}Your data.{'\n'}
          <Text style={{ color: colors.accent }}>Your control.</Text>
        </Text>

        <Text style={[typography.body, { color: colors.textSecondary, marginTop: 12 }]}>
          Offline-first personal finance with double-entry accuracy, calm insights, and habits that stick.
        </Text>
      </AnimatedEntry>

      <AnimatedEntry delay={70} offsetY={12}>
        <Card style={{ marginTop: 26 }}>
          <View style={styles.features}>
            <FeatureRow
              icon="lock-closed-outline"
              title="Private by default"
              text="Accounts and transactions live in an isolated SQLite database on your device."
            />
            <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
            <FeatureRow
              icon="analytics-outline"
              title="Verified double-entry ledger"
              text="Every expense, refund, and transfer balances automatically across reports."
            />
            <View style={[styles.divider, { backgroundColor: colors.borderSubtle }]} />
            <FeatureRow
              icon="flame-outline"
              title="Calm habit tracking"
              text="Streaks reward daily check-ins — never unnecessary spending."
            />
          </View>
        </Card>
      </AnimatedEntry>

      {authError ? (
        <View
          style={[
            styles.errorBanner,
            { backgroundColor: colors.warningBg, borderColor: colors.warning, borderRadius: radii.sm },
          ]}
        >
          <Ionicons name="information-circle-outline" size={18} color={colors.warning} />
          <Text style={[typography.caption, { color: colors.textPrimary, flex: 1, marginLeft: 8 }]}>
            {authError}
          </Text>
        </View>
      ) : null}

      <AnimatedEntry delay={120} offsetY={12} style={{ marginTop: 26, gap: 11 }}>
        <Button
          title="Start private offline profile"
          onPress={() => setShowLocalModal(true)}
          leftIcon={<Ionicons name="phone-portrait-outline" size={18} color={colors.accentText} />}
        />
        <Button
          title="Continue with Google"
          variant="secondary"
          onPress={handleGoogleSignIn}
          loading={googleLoading}
          leftIcon={<Ionicons name="logo-google" size={18} color={colors.textPrimary} />}
        />
        <Button
          title="Explore interactive Demo Mode"
          variant="ghost"
          onPress={handleEnterDemo}
          loading={demoLoading}
          leftIcon={<Ionicons name="flask-outline" size={17} color={colors.accent} />}
        />
        {!firebaseStatus.isConfigured ? (
          <Text style={[typography.caption, { color: colors.textTertiary, textAlign: 'center' }]}>
            No cloud account needed. Demo Mode uses a separate sample database and never touches your real data.
          </Text>
        ) : null}
      </AnimatedEntry>

      <View style={styles.legalRow}>
        <Pressable onPress={() => setInfoModal('privacy')} hitSlop={8}>
          <Text style={[typography.caption, { color: colors.textSecondary, textDecorationLine: 'underline' }]}>
            Privacy policy
          </Text>
        </Pressable>
        <Text style={[typography.caption, { color: colors.textTertiary }]}>  ·  </Text>
        <Pressable onPress={() => setInfoModal('terms')} hitSlop={8}>
          <Text style={[typography.caption, { color: colors.textSecondary, textDecorationLine: 'underline' }]}>
            Terms of service
          </Text>
        </Pressable>
      </View>

      {/* Keyboard-aware Local Offline Profile bottom sheet */}
      <KeyboardModalSheet
        visible={showLocalModal}
        onClose={() => setShowLocalModal(false)}
        title="Create private offline profile"
        subtitle="Your ledger is stored strictly on this device in an isolated SQLite database. You can encrypt and back it up anytime."
      >
        <View style={{ gap: 14 }}>
          <InputField
            label="Display name"
            placeholder="e.g. Aarav"
            value={displayName}
            onChangeText={setDisplayName}
            autoCapitalize="words"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            submitBehavior="submit"
          />
          <InputField
            ref={emailRef}
            label="Profile email label (optional)"
            placeholder="local@ledgerly.device"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={handleLocalStart}
          />
        </View>
        <View style={{ marginTop: 22, gap: 10 }}>
          <Button title="Continue to setup" onPress={handleLocalStart} loading={localLoading} />
          <Button title="Cancel" variant="ghost" onPress={() => setShowLocalModal(false)} />
        </View>
      </KeyboardModalSheet>

      {/* Privacy / Terms info sheet */}
      <KeyboardModalSheet
        visible={infoModal !== null}
        onClose={() => setInfoModal(null)}
        title={infoModal === 'privacy' ? 'Privacy Policy' : 'Terms of Service'}
      >
        <Text style={[typography.bodySmall, { color: colors.textSecondary, lineHeight: 21 }]}>
          {infoModal === 'privacy'
            ? 'Ledgerly V1 keeps all financial accounts, transactions, budgets, and habit records locally on your device. We do not read SMS, access contacts, request bank credentials, or upload transactions to any Ledgerly server. Optional backups are encrypted on-device before leaving the phone.'
            : 'Ledgerly is a manual personal finance tracking tool. Balances, reports, and projections reflect entries you record and are not banking advice or real-time bank statements. Always keep an encrypted backup before uninstalling or switching devices.'}
        </Text>
        <View style={{ marginTop: 20 }}>
          <Button title="Got it" size="sm" onPress={() => setInfoModal(null)} />
        </View>
      </KeyboardModalSheet>
    </Screen>
  );
}

function FeatureRow({
  icon,
  title,
  text,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  text: string;
}) {
  const { colors, typography } = useTheme();
  return (
    <View style={styles.featureRow}>
      <View style={[styles.featureIcon, { backgroundColor: colors.accentMuted }]}>
        <Ionicons name={icon} size={18} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>{title}</Text>
        <Text style={[typography.caption, { color: colors.textSecondary, marginTop: 2, lineHeight: 17 }]}>
          {text}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingTop: 22,
    paddingBottom: 38,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  features: {
    gap: 14,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 48,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  featureIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    marginTop: 1,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderWidth: 1,
    marginTop: 18,
  },
  legalRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 22,
  },
});
