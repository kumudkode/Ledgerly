import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export interface BiometricCapability {
  hasHardware: boolean;
  isEnrolled: boolean;
  supportedLabel: string;
}

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return { hasHardware: false, isEnrolled: false, supportedLabel: 'Unavailable on web' };
  }
  try {
    const [hasHardware, isEnrolled, types] = await Promise.all([
      LocalAuthentication.hasHardwareAsync(),
      LocalAuthentication.isEnrolledAsync(),
      LocalAuthentication.supportedAuthenticationTypesAsync(),
    ]);

    const hasFace = types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION);
    const hasFingerprint = types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT);
    const supportedLabel = hasFace
      ? Platform.OS === 'ios'
        ? 'Face ID'
        : 'Face unlock'
      : hasFingerprint
        ? 'Fingerprint'
        : 'Device biometrics';

    return { hasHardware, isEnrolled, supportedLabel };
  } catch {
    return { hasHardware: false, isEnrolled: false, supportedLabel: 'Device biometrics' };
  }
}

export async function authenticateWithBiometrics(
  promptMessage = 'Unlock Ledgerly',
): Promise<{ success: boolean; error?: string }> {
  if (Platform.OS === 'web') {
    return { success: false, error: 'Biometric lock is only available on Android and iOS devices.' };
  }
  try {
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Use passcode',
      disableDeviceFallback: false,
      cancelLabel: 'Cancel',
    });
    if (result.success) return { success: true };
    return {
      success: false,
      error: result.error === 'user_cancel' ? 'Unlock cancelled.' : 'Could not verify identity.',
    };
  } catch {
    return { success: false, error: 'Biometric prompt failed. Please try again.' };
  }
}
