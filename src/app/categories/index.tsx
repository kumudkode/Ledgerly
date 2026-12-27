import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '@/theme';
import { CATEGORY_COLOR_PALETTE } from '@/theme/colors';
import { Button, Card, CategoryIcon, HeaderBar, InputField, KeyboardModalSheet, Screen } from '@/components';
import { useAppStore } from '@/store/appStore';
import { useToastStore } from '@/store/toastStore';
import { createCategory, listCategories, updateCategory } from '@/database/repositories';
import { createCategorySchema } from '@/domain/validation/schemas';
import type { Category } from '@/types/models';

const CATEGORY_ICONS = [
  'restaurant-outline', 'basket-outline', 'car-outline', 'home-outline',
  'bag-handle-outline', 'flash-outline', 'medkit-outline', 'school-outline',
  'film-outline', 'airplane-outline', 'repeat-outline', 'cafe-outline',
  'fitness-outline', 'paw-outline', 'gift-outline', 'briefcase-outline',
];

export default function CategoriesScreen() {
  const { colors, typography, radii } = useTheme();
  const user = useAppStore((s) => s.user);
  const bumpDataVersion = useAppStore((s) => s.bumpDataVersion);
  const showToast = useToastStore((s) => s.show);

  const [categories, setCategories] = useState<Category[]>([]);
  const [tab, setTab] = useState<'expense' | 'income'>('expense');
  const [modalVisible, setModalVisible] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string>(CATEGORY_COLOR_PALETTE[0]);
  const [icon, setIcon] = useState<string>(CATEGORY_ICONS[0]!);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!user) return;
    const rows = await listCategories(user.id, true);
    setCategories(rows);
  }, [user]);

  useEffect(() => {
    let active = true;
    if (!user) return;
    listCategories(user.id, true).then((rows) => {
      if (active) setCategories(rows);
    });
    return () => {
      active = false;
    };
  }, [user]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setColor(CATEGORY_COLOR_PALETTE[0]);
    setIcon(CATEGORY_ICONS[0]!);
    setError(null);
    setModalVisible(true);
  };

  const openEdit = (cat: Category) => {
    setEditing(cat);
    setName(cat.name);
    setColor(cat.color);
    setIcon(cat.icon);
    setError(null);
    setModalVisible(true);
  };

  const handleSave = async () => {
    if (!user) return;
    const res = createCategorySchema.safeParse({
      name,
      transactionType: editing?.transactionType ?? tab,
      icon,
      color,
    });
    if (!res.success) {
      setError(res.error.issues[0]?.message ?? 'Invalid category.');
      return;
    }

    if (editing) {
      await updateCategory({ id: editing.id, userId: user.id, name: res.data.name, icon, color });
      showToast('Category updated', 'success');
    } else {
      await createCategory({ userId: user.id, ...res.data });
      showToast('Category created', 'success');
    }
    setModalVisible(false);
    bumpDataVersion();
    load();
  };

  const toggleArchive = (cat: Category) => {
    if (!user) return;
    const action = cat.isArchived ? 'Restore' : 'Archive';
    Alert.alert(
      `${action} "${cat.name}"?`,
      cat.isArchived
        ? 'It will appear in transaction pickers again.'
        : 'Historical transactions keep this category so reports stay intact.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: action,
          onPress: async () => {
            await updateCategory({
              id: cat.id,
              userId: user.id,
              isArchived: !cat.isArchived,
            });
            bumpDataVersion();
            load();
          },
        },
      ],
    );
  };

  const visible = categories.filter((c) => c.transactionType === tab);

  return (
    <Screen scroll contentContainerStyle={{ paddingBottom: 40 }}>
      <HeaderBar
        title="Categories"
        subtitle="Archive safely without losing history"
        onBack={() => router.back()}
        right={
          <Pressable
            onPress={openCreate}
            style={[styles.addBtn, { backgroundColor: colors.accentMuted, borderRadius: radii.md }]}
          >
            <Ionicons name="add" size={22} color={colors.accent} />
          </Pressable>
        }
      />

      <View style={[styles.tabBar, { backgroundColor: colors.surface, borderColor: colors.borderSubtle, borderRadius: radii.md }]}>
        {(['expense', 'income'] as const).map((t) => {
          const active = tab === t;
          return (
            <Pressable
              key={t}
              onPress={() => setTab(t)}
              style={[
                styles.tabBtn,
                { backgroundColor: active ? colors.accentMuted : 'transparent', borderRadius: radii.sm },
              ]}
            >
              <Text style={[typography.label, { color: active ? colors.accent : colors.textSecondary, textTransform: 'capitalize' }]}>
                {t}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <View style={{ marginTop: 14, gap: 10 }}>
        {visible.map((cat) => (
          <Card key={cat.id} padding={12} style={{ opacity: cat.isArchived ? 0.55 : 1 }}>
            <View style={styles.catRow}>
              <CategoryIcon icon={cat.icon} color={cat.color} size={40} />
              <View style={{ flex: 1, marginLeft: 12 }}>
                <Text style={[typography.cardTitle, { color: colors.textPrimary }]}>
                  {cat.name}
                </Text>
                {cat.isArchived ? (
                  <Text style={[typography.caption, { color: colors.textTertiary }]}>Archived</Text>
                ) : null}
              </View>
              <Pressable onPress={() => openEdit(cat)} hitSlop={8} style={{ padding: 8 }}>
                <Ionicons name="pencil-outline" size={18} color={colors.textSecondary} />
              </Pressable>
              <Pressable onPress={() => toggleArchive(cat)} hitSlop={8} style={{ padding: 8 }}>
                <Ionicons
                  name={cat.isArchived ? 'refresh-outline' : 'archive-outline'}
                  size={18}
                  color={colors.textSecondary}
                />
              </Pressable>
            </View>
          </Card>
        ))}
      </View>

      <KeyboardModalSheet
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        title={editing ? 'Edit category' : `New ${tab} category`}
      >
        <InputField
          label="Name"
          placeholder="e.g. Pets, Coffee, Side Hustle"
          value={name}
          onChangeText={setName}
          errorText={error ?? undefined}
          returnKeyType="done"
          onSubmitEditing={handleSave}
        />

        <Text style={[typography.label, { color: colors.textSecondary, marginTop: 16, marginBottom: 8 }]}>
          Color
        </Text>
        <View style={styles.swatches}>
          {CATEGORY_COLOR_PALETTE.map((c) => (
            <Pressable
              key={c}
              onPress={() => setColor(c)}
              accessibilityRole="button"
              accessibilityLabel={`Select color ${c}`}
              style={[
                styles.swatch,
                {
                  backgroundColor: c,
                  borderColor: color === c ? colors.textPrimary : 'transparent',
                },
              ]}
            />
          ))}
        </View>

        <Text style={[typography.label, { color: colors.textSecondary, marginTop: 16, marginBottom: 8 }]}>
          Icon
        </Text>
        <View style={styles.iconGrid}>
          {CATEGORY_ICONS.map((ic) => (
            <Pressable
              key={ic}
              onPress={() => setIcon(ic)}
              accessibilityRole="button"
              accessibilityLabel={`Select icon ${ic}`}
              style={[
                styles.iconChoice,
                {
                  backgroundColor: icon === ic ? `${color}28` : colors.surfaceElevated,
                  borderColor: icon === ic ? color : 'transparent',
                },
              ]}
            >
              <Ionicons name={ic as keyof typeof Ionicons.glyphMap} size={18} color={icon === ic ? color : colors.textSecondary} />
            </Pressable>
          ))}
        </View>

        <View style={{ marginTop: 22, gap: 10 }}>
          <Button title="Save category" onPress={handleSave} />
          <Button title="Cancel" variant="ghost" onPress={() => setModalVisible(false)} />
        </View>
      </KeyboardModalSheet>
    </Screen>
  );
}

const styles = StyleSheet.create({
  addBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabBar: {
    flexDirection: 'row',
    padding: 4,
    borderWidth: 1,
    gap: 4,
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
  },
  catRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    padding: 16,
  },
  sheet: {
    borderRadius: 24,
    padding: 20,
    borderWidth: 1,
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  swatch: {
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2.5,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconChoice: {
    width: 38,
    height: 38,
    borderRadius: 10,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
