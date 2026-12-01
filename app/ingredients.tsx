import { useMemo, useState } from 'react';
import { View, Text, TextInput, Pressable, FlatList, ScrollView, StyleSheet } from '../lib/ui';
import { Modal } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { INGREDIENTS, type Ingredient } from '../lib/ingredients';
import { emojiFor } from '../lib/foodInfo';

const LOCATION_LABEL: Record<string, string> = {
  rak: 'Lemari (rak)',
  kulkas: 'Kulkas',
  freezer: 'Freezer',
};

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Cell = Ingredient | { id: string; pad: true };

export default function IngredientDatabase() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');
  const [selected, setSelected] = useState<Ingredient | null>(null);

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    INGREDIENTS.forEach((i) => counts.set(i.category, (counts.get(i.category) ?? 0) + 1));
    return Array.from(counts.entries());
  }, []);

  const q = query.trim().toLowerCase();
  const filtered = INGREDIENTS.filter(
    (i) =>
      (category === 'All' || i.category === category) &&
      (!q || i.name.includes(q) || i.aliases.some((a) => a.toLowerCase().includes(q)))
  );

  // Pad the last row so the grid keeps three equal columns
  const cells: Cell[] = [...filtered];
  while (cells.length % 3 !== 0) cells.push({ id: `pad-${cells.length}`, pad: true });

  const nutrients = selected
    ? [
        ['Kalori', `${selected.per100.kcal} kkal`],
        ['Protein', `${selected.per100.protein} g`],
        ['Karbohidrat', `${selected.per100.carbs} g`],
        ['Lemak', `${selected.per100.fat} g`],
        ['Serat', `${selected.per100.fiber} g`],
        ['Gula', `${selected.per100.sugar} g`],
        ['Natrium', `${selected.per100.sodium} mg`],
      ]
    : [];

  return (
    <View style={styles.container}>
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={34} color="#462b0e" />
          </Pressable>
          <View>
            <Text style={styles.title}>Database bahan</Text>
            <Text style={styles.subtitle}>{INGREDIENTS.length} bahan · gizi per 100 g</Text>
          </View>
        </View>

        <View style={styles.searchBox}>
          <Ionicons name="search-outline" size={22} color="#2f4a2a" />
          <TextInput
            style={styles.searchInput}
            value={query}
            onChangeText={setQuery}
            placeholder="Cari bahan..."
            placeholderTextColor="#7b8466"
          />
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.chipScroll}
          contentContainerStyle={styles.chipRow}
        >
          <Pressable
            style={[styles.chip, category === 'All' && styles.chipActive]}
            onPress={() => setCategory('All')}
          >
            <Text style={[styles.chipText, category === 'All' && styles.chipTextActive]}>
              All {INGREDIENTS.length}
            </Text>
          </Pressable>
          {categories.map(([name, count]) => (
            <Pressable
              key={name}
              style={[styles.chip, category === name && styles.chipActive]}
              onPress={() => setCategory(name)}
            >
              <Text style={[styles.chipText, category === name && styles.chipTextActive]}>
                {name} {count}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      <FlatList
        data={cells}
        keyExtractor={(c) => c.id}
        numColumns={3}
        columnWrapperStyle={styles.columns}
        contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={<Text style={styles.empty}>Tidak ada bahan yang cocok.</Text>}
        ListFooterComponent={
          <Text style={styles.footer}>
            Nilai gizi dan masa simpan adalah perkiraan (acuan USDA/TKPI), belum diverifikasi.
          </Text>
        }
        renderItem={({ item }) =>
          'pad' in item ? (
            <View style={styles.cell} />
          ) : (
            <Pressable style={[styles.cell, styles.cellCard]} onPress={() => setSelected(item)}>
              <Text style={styles.cellEmoji}>{emojiFor(item.name, item.category)}</Text>
              <Text style={styles.cellName} numberOfLines={2}>
                {cap(item.name)}
              </Text>
              <Text style={styles.cellKcal}>{item.per100.kcal} kkal</Text>
            </Pressable>
          )
        }
      />

      <Modal
        transparent
        animationType="fade"
        visible={selected !== null}
        onRequestClose={() => setSelected(null)}
      >
        <Pressable style={styles.overlay} onPress={() => setSelected(null)}>
          {selected && (
            <Pressable style={styles.sheet} onPress={() => {}}>
              <View style={styles.sheetHead}>
                <Text style={styles.sheetEmoji}>{emojiFor(selected.name, selected.category)}</Text>
                <View style={styles.sheetTitleBox}>
                  <Text style={styles.sheetTitle}>{cap(selected.name)}</Text>
                  <Text style={styles.sheetSub}>{selected.category}</Text>
                </View>
                <Pressable onPress={() => setSelected(null)} hitSlop={10}>
                  <Ionicons name="close" size={24} color="#462b0e" />
                </Pressable>
              </View>

              <Text style={styles.block}>Gizi per 100 g</Text>
              {nutrients.map(([label, value]) => (
                <View key={label} style={styles.row}>
                  <Text style={styles.rowLabel}>{label}</Text>
                  <Text style={styles.rowValue}>{value}</Text>
                </View>
              ))}

              <Text style={styles.block}>Perkiraan masa simpan</Text>
              {Object.entries(selected.shelf).map(([loc, days]) => (
                <View key={loc} style={styles.row}>
                  <Text style={styles.rowLabel}>{LOCATION_LABEL[loc] ?? loc}</Text>
                  <Text style={styles.rowValue}>{days} hari</Text>
                </View>
              ))}

              <Text style={styles.block}>Takaran</Text>
              <Text style={styles.rowLabel}>
                Satuan umum: {selected.unit}
                {Object.entries(selected.units).length > 0
                  ? ' · ' +
                    Object.entries(selected.units)
                      .map(([u, g]) => `1 ${u} ≈ ${g} g`)
                      .join(', ')
                  : ''}
              </Text>
            </Pressable>
          )}
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff7eb' },
  top: { paddingHorizontal: 16 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '700', color: '#462b0e' },
  subtitle: { fontSize: 12, color: '#7a6a58' },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#eef0d4',
    borderRadius: 14,
    paddingHorizontal: 12,
    height: 48,
    marginBottom: 12,
  },
  searchInput: { flex: 1, fontSize: 16, color: '#2b2118' },
  chipScroll: { flexGrow: 0, marginBottom: 12 },
  chipRow: { gap: 8 },
  chip: {
    backgroundColor: '#e7e7e7',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 18,
  },
  chipActive: { backgroundColor: '#8f9a6a' },
  chipText: { fontSize: 13, color: '#444', fontWeight: '500' },
  chipTextActive: { color: '#fff' },
  columns: { justifyContent: 'space-between' },
  cell: { width: '31%', marginBottom: 10 },
  cellCard: {
    backgroundColor: '#fbefc8',
    borderRadius: 16,
    paddingVertical: 12,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  cellEmoji: { fontSize: 34 },
  cellName: { fontSize: 13, fontWeight: '700', color: '#462b0e', textAlign: 'center', marginTop: 4 },
  cellKcal: { fontSize: 11, color: '#605c5a', marginTop: 2 },
  empty: { textAlign: 'center', color: '#8a7a68', marginTop: 24 },
  footer: { fontSize: 11, color: '#8a7a68', textAlign: 'center', marginTop: 8, lineHeight: 16 },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(70,43,14,0.5)',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  sheet: { backgroundColor: '#fff7eb', borderRadius: 22, padding: 18 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 6 },
  sheetEmoji: { fontSize: 40 },
  sheetTitleBox: { flex: 1 },
  sheetTitle: { fontSize: 22, fontWeight: '700', color: '#462b0e' },
  sheetSub: { fontSize: 12, color: '#7a6a58' },
  block: { fontSize: 14, fontWeight: '700', color: '#462b0e', marginTop: 12, marginBottom: 6 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
    borderBottomWidth: 1,
    borderBottomColor: '#eadfca',
  },
  rowLabel: { fontSize: 13, color: '#605c5a' },
  rowValue: { fontSize: 13, fontWeight: '600', color: '#1e1e1e' },
});