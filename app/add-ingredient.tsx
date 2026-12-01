import { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, StyleSheet, Alert } from '../lib/ui';
import { KeyboardAvoidingView } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFridge } from '../lib/FridgeContext';
import { emojiFor, guessCategory, type Category, type Location } from '../lib/foodInfo';
import { INGREDIENTS, UNIT_OPTIONS, findIngredient, type Ingredient } from '../lib/ingredients';

const CATEGORIES: Category[] = [
  'Sayur',
  'Buah',
  'Bumbu',
  'Produk susu',
  'Protein',
  'Karbo',
  'Lainnya',
];
const UNITS = UNIT_OPTIONS;
const LOCATIONS: { label: string; value: Location }[] = [
  { label: 'Lemari', value: 'rak' },
  { label: 'Kulkas', value: 'kulkas' },
  { label: 'Freezer', value: 'freezer' },
];

const POPULAR_IDS = [
  'telur', 'bawang-merah', 'bawang-putih', 'tomat', 'cabai', 'nasi',
  'ayam', 'tahu', 'tempe', 'wortel', 'kecap-manis', 'minyak',
];
const POPULAR = POPULAR_IDS.map((id) => INGREDIENTS.find((i) => i.id === id)).filter(
  (i): i is Ingredient => !!i
);

// Accepts DD-MM-YYYY, DD/MM/YYYY or DD.MM.YYYY
const parseDate = (text: string): number | null => {
  const m = text.trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (!m) return null;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const date = new Date(year, month - 1, day, 23, 59, 59);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.getTime();
};

function Dropdown({
  value,
  placeholder,
  options,
  open,
  onToggle,
  onSelect,
}: {
  value: string | null;
  placeholder: string;
  options: string[];
  open: boolean;
  onToggle: () => void;
  onSelect: (option: string) => void;
}) {
  return (
    <View>
      <Pressable style={styles.input} onPress={onToggle}>
        <Text style={value ? styles.inputText : styles.placeholder}>
          {value ?? placeholder}
        </Text>
        <Ionicons name={open ? 'caret-up' : 'caret-down'} size={14} color="#462b0e" />
      </Pressable>
      {open && (
        <View style={styles.options}>
          {options.map((option) => (
            <Pressable key={option} style={styles.option} onPress={() => onSelect(option)}>
              <Text style={[styles.optionText, option === value && styles.optionActive]}>
                {option}
              </Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export default function AddIngredient() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { addItem } = useFridge();

  const [name, setName] = useState('');
  const [category, setCategory] = useState<Category | null>(null);
  const [quantity, setQuantity] = useState('');
  const [unit, setUnit] = useState('g');
  const [dateText, setDateText] = useState('');
  const [location, setLocation] = useState<Location>('rak');
  const [open, setOpen] = useState<'category' | 'unit' | null>(null);

  const q = name.trim().toLowerCase();
  const db = q ? findIngredient(q) : undefined;

  // Chips: matches while typing, popular ingredients while the field is empty
  const chips = q
    ? INGREDIENTS.filter(
        (i) => i.name.includes(q) || i.aliases.some((a) => a.toLowerCase().startsWith(q))
      ).slice(0, 10)
    : POPULAR;

  const shownCategory = category ?? (db ? db.category : q ? guessCategory(q) : null);

  const pick = (i: Ingredient) => {
    setName(i.name);
    setCategory(i.category);
    setUnit(i.unit);
    setLocation(i.location);
    setOpen(null);
  };

  const save = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      Alert.alert('Nama bahan kosong', 'Isi atau pilih nama bahan dulu.');
      return;
    }

    let qty: number | undefined;
    if (quantity.trim()) {
      qty = Number(quantity.replace(',', '.'));
      if (!isFinite(qty) || qty <= 0) {
        Alert.alert('Jumlah tidak valid', 'Isi jumlah dengan angka lebih dari 0.');
        return;
      }
    }

    let expiresAt: number | undefined;
    if (dateText.trim()) {
      const parsed = parseDate(dateText);
      if (parsed === null) {
        Alert.alert('Tanggal tidak valid', 'Gunakan format DD-MM-YYYY, contoh 25-12-2026.');
        return;
      }
      expiresAt = parsed;
    }

    const outcome = addItem({
      name: trimmed,
      category: category ?? db?.category ?? guessCategory(trimmed),
      location,
      quantity: qty,
      unit: qty ? unit : undefined,
      expiresAt,
    });

    if (outcome === 'unchanged') {
      Alert.alert(
        'Sudah ada',
        `${trimmed} sudah ada di lemarimu. Isi jumlah untuk menambah stok.`
      );
      return;
    }
    if (outcome === 'merged') {
      Alert.alert('Stok ditambahkan', `Jumlah ${trimmed} di lemarimu bertambah.`);
    }
    router.back();
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior="padding">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: 24,
        }}
      >
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={34} color="#462b0e" />
          </Pressable>
          <Text style={styles.title}>Tambah Bahan</Text>
        </View>

        <Text style={styles.label}>Nama bahan</Text>
        <TextInput
          style={[styles.input, styles.inputText]}
          value={name}
          onChangeText={setName}
          placeholder="Contoh: Wortel"
          placeholderTextColor="#9a8c7c"
        />

        <Text style={styles.chipsLabel}>
          {q ? 'Cocok di database' : 'Bahan umum di database'}
        </Text>
        <View style={styles.chips}>
          {chips.map((i) => (
            <Pressable
              key={i.id}
              style={[styles.chip, q === i.name && styles.chipActive]}
              onPress={() => pick(i)}
            >
              <Text style={styles.chipEmoji}>{emojiFor(i.name, i.category)}</Text>
              <Text style={[styles.chipText, q === i.name && styles.chipTextActive]}>
                {i.name}
              </Text>
            </Pressable>
          ))}
          {chips.length === 0 && (
            <Text style={styles.noMatch}>Tidak ada yang cocok di database.</Text>
          )}
        </View>
        {q !== '' && !db && (
          <Text style={styles.warn}>
            Bahan ini belum ada di database. Tetap bisa disimpan, tanpa data nutrisi.
          </Text>
        )}

        <Text style={styles.label}>Kategori</Text>
        <Dropdown
          value={shownCategory}
          placeholder="Pilih kategori bahan"
          options={CATEGORIES}
          open={open === 'category'}
          onToggle={() => setOpen(open === 'category' ? null : 'category')}
          onSelect={(option) => {
            setCategory(option as Category);
            setOpen(null);
          }}
        />

        <View style={styles.row}>
          <View style={styles.half}>
            <Text style={styles.label}>Jumlah</Text>
            <TextInput
              style={[styles.input, styles.inputText]}
              value={quantity}
              onChangeText={setQuantity}
              placeholder="0"
              placeholderTextColor="#9a8c7c"
              keyboardType="decimal-pad"
            />
          </View>
          <View style={styles.half}>
            <Text style={styles.label}>Satuan</Text>
            <Dropdown
              value={unit}
              placeholder="Satuan"
              options={UNITS}
              open={open === 'unit'}
              onToggle={() => setOpen(open === 'unit' ? null : 'unit')}
              onSelect={(option) => {
                setUnit(option);
                setOpen(null);
              }}
            />
          </View>
        </View>

        <View style={styles.labelRow}>
          <Text style={styles.label}>Tanggal kedaluwarsa</Text>
          <Text style={styles.optional}>Opsional</Text>
        </View>
        <TextInput
          style={[styles.input, styles.inputText]}
          value={dateText}
          onChangeText={setDateText}
          placeholder="DD-MM-YYYY"
          placeholderTextColor="#9a8c7c"
          keyboardType="numbers-and-punctuation"
        />

        <Text style={styles.label}>Simpan di</Text>
        <View style={styles.segments}>
          {LOCATIONS.map((loc) => (
            <Pressable
              key={loc.value}
              style={[styles.segment, location === loc.value && styles.segmentActive]}
              onPress={() => setLocation(loc.value)}
            >
              <Text
                style={[styles.segmentText, location === loc.value && styles.segmentTextActive]}
              >
                {loc.label}
              </Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
        <Pressable style={styles.saveButton} onPress={save}>
          <Text style={styles.saveText}>Simpan Bahan</Text>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff7eb' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 12 },
  title: { fontSize: 24, fontWeight: '700', color: '#462b0e' },
  label: { fontSize: 14, fontWeight: '700', color: '#462b0e', marginTop: 16, marginBottom: 6 },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
  },
  optional: { fontSize: 11, color: '#8a7a68', marginBottom: 6 },
  input: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#fffaf3',
    borderWidth: 1,
    borderColor: '#e8dcc6',
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 48,
  },
  inputText: { fontSize: 15, color: '#2b2118' },
  placeholder: { fontSize: 15, color: '#9a8c7c' },
  chipsLabel: { fontSize: 12, color: '#7a6a58', marginTop: 10, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#d4e8a2',
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipActive: { backgroundColor: '#20392e' },
  chipEmoji: { fontSize: 15 },
  chipText: { fontSize: 13, fontWeight: '600', color: '#0c361d' },
  chipTextActive: { color: '#d0e588' },
  noMatch: { fontSize: 12, color: '#8a7a68' },
  warn: { fontSize: 12, color: '#b4541a', marginTop: 8 },
  options: {
    backgroundColor: '#fffaf3',
    borderWidth: 1,
    borderColor: '#e8dcc6',
    borderRadius: 12,
    marginTop: 4,
    overflow: 'hidden',
  },
  option: { paddingHorizontal: 14, paddingVertical: 12 },
  optionText: { fontSize: 15, color: '#2b2118' },
  optionActive: { fontWeight: '700', color: '#20392e' },
  row: { flexDirection: 'row', gap: 12 },
  half: { flex: 1 },
  segments: { flexDirection: 'row', gap: 10 },
  segment: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e8dcc6',
    backgroundColor: '#fffaf3',
  },
  segmentActive: { backgroundColor: '#e3efdc', borderColor: '#7fa58a' },
  segmentText: { fontSize: 14, color: '#462b0e' },
  segmentTextActive: { fontWeight: '700', color: '#20392e' },
  bottom: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: '#fff7eb' },
  saveButton: {
    backgroundColor: '#462b0e',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
  },
  saveText: { color: '#fff', fontSize: 16, fontWeight: '600' },
});