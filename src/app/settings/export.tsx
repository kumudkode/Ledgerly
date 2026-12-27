import React, { useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { Button, Card, HeaderBar, InputField, PeriodSelector, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { queryTransactions } from '@/database/repositories';
import { exportTransactionsCsv, exportTransactionsPdf } from '@/services/export/exportService';
import { formatPeriodLabel, shiftPeriod } from '@/utils/dates';

type ExportScope = 'month' | 'year' | 'custom';

export default function ReportsExportScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const selectedPeriod = useAppStore((s) => s.selectedPeriod);
  const setSelectedPeriod = useAppStore((s) => s.setSelectedPeriod);
  const selectedYear = useAppStore((s) => s.selectedYear);
  const showToast = useToastStore((s) => s.show);

  const [scope, setScope] = useState<ExportScope>('month');
  const [startDate, setStartDate] = useState(`${selectedYear}-01-01`);
  const [endDate, setEndDate] = useState(`${selectedYear}-12-31`);
  const [exporting, setExporting] = useState<'csv' | 'pdf' | null>(null);

  const runExport = async (format: 'csv' | 'pdf') => {
    if (!user) return;
    Alert.alert(
      'Privacy notice',
      'Exported CSV and PDF files contain unencrypted financial details. Only save or share them with apps you trust.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Export ${format.toUpperCase()}`,
          onPress: async () => {
            setExporting(format);
            try {
              const filters =
                scope === 'month'
                  ? { period: selectedPeriod, includeVoided: false }
                  : scope === 'year'
                    ? { startDate: `${selectedYear}-01-01`, endDate: `${selectedYear}-12-31` }
                    : { startDate: startDate.trim(), endDate: endDate.trim() };

              const label =
                scope === 'month'
                  ? formatPeriodLabel(selectedPeriod)
                  : scope === 'year'
                    ? `${selectedYear} Annual Report`
                    : `${startDate} to ${endDate}`;

              const rows = await queryTransactions(user.id, filters);
              if (format === 'csv') {
                await exportTransactionsCsv(rows, label);
              } else {
                await exportTransactionsPdf({
                  transactions: rows,
                  title: label,
                  subtitle: user.displayName,
                  currency: user.currency,
                });
              }
              showToast(`${format.toUpperCase()} generated (${rows.length} entries)`, 'success');
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
            } finally {
              setExporting(null);
            }
          },
        },
      ],
    );
  };

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar title="Reports & export" onBack={() => router.back()} />

      <Card>
        <Text style={[typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
          Date range
        </Text>
        <View style={styles.scopeRow}>
          {(['month', 'year', 'custom'] as ExportScope[]).map((s) => {
            const active = scope === s;
            return (
              <Pressable
                key={s}
                onPress={() => setScope(s)}
                style={[
                  styles.scopeBtn,
                  {
                    backgroundColor: active ? colors.accentMuted : colors.surfaceElevated,
                    borderColor: active ? colors.accent : 'transparent',
                    borderRadius: radii.md,
                  },
                ]}
              >
                <Text
                  style={[
                    typography.label,
                    { color: active ? colors.accent : colors.textSecondary, textTransform: 'capitalize' },
                  ]}
                >
                  {s}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {scope === 'month' ? (
          <View style={{ marginTop: 16 }}>
            <PeriodSelector
              period={selectedPeriod}
              onPrev={() => setSelectedPeriod(shiftPeriod(selectedPeriod, -1))}
              onNext={() => setSelectedPeriod(shiftPeriod(selectedPeriod, 1))}
            />
          </View>
        ) : scope === 'year' ? (
          <Text style={[typography.bodySmall, { color: colors.textSecondary, marginTop: 14 }]}>
            Full calendar year {selectedYear} (Jan 1 – Dec 31).
          </Text>
        ) : (
          <View style={{ marginTop: 14, gap: 10 }}>
            <InputField label="Start date (YYYY-MM-DD)" value={startDate} onChangeText={setStartDate} />
            <InputField label="End date (YYYY-MM-DD)" value={endDate} onChangeText={setEndDate} />
          </View>
        )}
      </Card>

      <View style={{ marginTop: 20, gap: 12 }}>
        <Button
          title="Export CSV spreadsheet"
          onPress={() => runExport('csv')}
          loading={exporting === 'csv'}
          leftIcon={<Ionicons name="grid-outline" size={18} color={colors.accentText} />}
        />
        <Button
          title="Export PDF statement"
          variant="secondary"
          onPress={() => runExport('pdf')}
          loading={exporting === 'pdf'}
          leftIcon={<Ionicons name="document-text-outline" size={18} color={colors.textPrimary} />}
        />
      </View>

      <Card style={{ marginTop: 16 }}>
        <View style={styles.warnRow}>
          <Ionicons name="warning-outline" size={20} color={colors.warning} />
          <Text style={[typography.caption, { color: colors.textSecondary, flex: 1, marginLeft: 10, lineHeight: 18 }]}>
            Exports are generated locally on your device. Unlike encrypted Ledgerly backups, CSV and PDF files are readable by anyone with access to the file.
          </Text>
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scopeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  scopeBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderWidth: 1,
  },
  warnRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
});
