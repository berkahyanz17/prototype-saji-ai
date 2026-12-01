import { useState } from 'react';
import { View, Text, TextInput, Pressable, StyleSheet, Alert } from './ui';
import { Ionicons } from '@expo/vector-icons';
import { useFridge } from './FridgeContext';
import { useLists } from './ListsContext';
import { formatQty } from './ingredients';

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default function ShoppingCard() {
  const { shopping, addShopping, toggleShopping, removeShopping, removeShoppingMany } =
    useLists();
  const { addToFridge } = useFridge();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');

  if (shopping.length === 0 && !open) return null;

  const checked = shopping.filter((s) => s.checked);

  const submit = () => {
    const t = text.trim();
    if (!t) return;
    addShopping([{ name: t }]);
    setText('');
  };

  const moveChecked = () => {
    addToFridge(checked.map((s) => ({ name: s.name })));
    removeShoppingMany(checked.map((s) => s.id));
    Alert.alert(
      'Masuk ke lemari',
      `${checked.length} bahan dipindahkan ke lemari dengan jumlah perkiraan. Ubah jumlahnya lewat menu ... bila perlu.`
    );
  };

  const preview =
    shopping
      .slice(0, 3)
      .map((s) => cap(s.name))
      .join(', ') + (shopping.length > 3 ? ` +${shopping.length - 3}` : '');

  return (
    <View style={styles.card}>
      <Pressable style={styles.header} onPress={() => setOpen((v) => !v)}>
        <Text style={styles.cart}>🛒</Text>
        <View style={styles.headerText}>
          <Text style={styles.title}>
            Daftar belanja{shopping.length > 0 ? ` · ${shopping.length}` : ' · kosong'}
          </Text>
          {!open && shopping.length > 0 && (
            <Text style={styles.preview} numberOfLines={1}>
              {preview}
            </Text>
          )}
        </View>
        <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={20} color="#462b0e" />
      </Pressable>

      {open && (
        <View style={styles.body}>
          {shopping.map((s) => (
            <View key={s.id} style={styles.row}>
              <Pressable style={styles.rowMain} onPress={() => toggleShopping(s.id)}>
                <Ionicons
                  name={s.checked ? 'checkbox' : 'square-outline'}
                  size={24}
                  color={s.checked ? '#20392e' : '#8a7560'}
                />
                <View style={styles.rowText}>
                  <Text style={[styles.name, s.checked && styles.done]}>
                    {cap(s.name)}
                    {s.qty ? ` · ${formatQty(s.qty)} ${s.unit ?? ''}`.trimEnd() : ''}
                  </Text>
                  {s.recipe ? <Text style={styles.sub}>untuk {s.recipe}</Text> : null}
                </View>
              </Pressable>
              <Pressable onPress={() => removeShopping(s.id)} hitSlop={8}>
                <Ionicons name="close" size={20} color="#b91c1c" />
              </Pressable>
            </View>
          ))}

          <View style={styles.addRow}>
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              onSubmitEditing={submit}
              placeholder="Tambah bahan..."
              placeholderTextColor="#9a8c7c"
              returnKeyType="done"
            />
            <Pressable style={styles.addButton} onPress={submit}>
              <Ionicons name="add" size={22} color="#fff" />
            </Pressable>
          </View>

          {checked.length > 0 && (
            <Pressable style={styles.moveButton} onPress={moveChecked}>
              <Text style={styles.moveText}>
                Pindahkan {checked.length} yang dicentang ke lemari
              </Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: '#fbefc8',
    borderRadius: 16,
    padding: 12,
    marginBottom: 12,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cart: { fontSize: 24 },
  headerText: { flex: 1 },
  title: { fontSize: 16, fontWeight: '700', color: '#462b0e' },
  preview: { fontSize: 12, color: '#605c5a', marginTop: 2 },
  body: { marginTop: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  rowText: { flex: 1 },
  name: { fontSize: 14, fontWeight: '600', color: '#462b0e' },
  done: { textDecorationLine: 'line-through', color: '#8a7a68' },
  sub: { fontSize: 11, color: '#605c5a', marginTop: 1 },
  addRow: { flexDirection: 'row', gap: 8, marginTop: 8 },
  input: {
    flex: 1,
    backgroundColor: '#fffaf3',
    borderWidth: 1,
    borderColor: '#e8dcc6',
    borderRadius: 12,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 14,
    color: '#2b2118',
  },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#462b0e',
    alignItems: 'center',
    justifyContent: 'center',
  },
  moveButton: {
    backgroundColor: '#20392e',
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 10,
  },
  moveText: { color: '#d0e588', fontWeight: '700', fontSize: 14 },
});