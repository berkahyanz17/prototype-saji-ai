import { View, Text, Pressable, ScrollView, StyleSheet } from '../lib/ui';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFridge } from '../lib/FridgeContext';
import { useLists } from '../lib/ListsContext';
import { AppMascot } from '../lib/AppMascot';

export default function HiddenRecipes() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { recipes } = useFridge();
  const { hidden, unhideRecipe } = useLists();

  return (
    <View style={styles.container}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingHorizontal: 16,
          paddingBottom: insets.bottom + 24,
        }}
      >
        <View style={styles.topRow}>
          <Pressable onPress={() => router.back()} hitSlop={10}>
            <Ionicons name="arrow-back" size={34} color="#462b0e" />
          </Pressable>
          <Text style={styles.title}>Resep disembunyikan</Text>
        </View>

        <Text style={styles.hint}>
          Resep di sini tidak muncul di daftar, dan AI diminta menghindari resep serupa saat
          membuat resep baru.
        </Text>

        {hidden.length === 0 ? (
          <View style={styles.empty}>
            <AppMascot mood="biasa" size={110} />
            <Text style={styles.emptyText}>Belum ada resep yang disembunyikan.</Text>
          </View>
        ) : (
          hidden.map((h) => (
            <View key={h.id} style={styles.row}>
              <Text style={styles.emoji}>
                {recipes.find((r) => r.id === h.id)?.emoji ?? '🍽️'}
              </Text>
              <Text style={styles.name} numberOfLines={2}>
                {h.name}
              </Text>
              <Pressable style={styles.button} onPress={() => unhideRecipe(h.id)}>
                <Text style={styles.buttonText}>Tampilkan lagi</Text>
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff7eb' },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 16, marginBottom: 10 },
  title: { flex: 1, fontSize: 22, fontWeight: '700', color: '#462b0e' },
  hint: { fontSize: 13, color: '#605c5a', lineHeight: 19, marginBottom: 14 },
  empty: { alignItems: 'center', marginTop: 40 },
  emptyText: { color: '#8a7a68', marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#fbefc8',
    borderRadius: 16,
    padding: 12,
    marginBottom: 8,
  },
  emoji: { fontSize: 28 },
  name: { flex: 1, fontSize: 15, fontWeight: '600', color: '#462b0e' },
  button: {
    borderWidth: 1.5,
    borderColor: '#462b0e',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  buttonText: { fontSize: 12, fontWeight: '700', color: '#462b0e' },
});