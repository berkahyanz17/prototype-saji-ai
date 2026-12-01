import { useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import * as Notifications from 'expo-notifications';
import { Alert } from './AlertHost';
import { useFridge } from './FridgeContext';
import { scheduleExpiryReminders, setupNotifications } from './notifications';
import { TRIAL_DAYS } from './plan';

const WELCOME_KEY = 'saji-trial-welcome-v1';
const ENDED_KEY = 'saji-trial-ended-v1';

export default function Reminders() {
  const router = useRouter();
  const { fridge, prefs, streak, cookedToday, trialEnded } = useFridge();

  useEffect(() => {
    setupNotifications();
  }, []);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener(() => {
      router.navigate('/fridge');
    });
    return () => sub.remove();
  }, [router]);

  useEffect(() => {
    scheduleExpiryReminders(fridge, prefs, { days: streak, cookedToday }).catch(() => {});
  }, [fridge, prefs, streak, cookedToday]);

  // One-time trial messages (delayed so the dialog host is ready)
  useEffect(() => {
    const t = setTimeout(async () => {
      try {
        if (trialEnded) {
          if (await AsyncStorage.getItem(ENDED_KEY)) return;
          await AsyncStorage.setItem(ENDED_KEY, '1');
          await AsyncStorage.setItem(WELCOME_KEY, '1');
          Alert.alert(
            'Uji coba selesai',
            `Masa uji coba Saji Plus ${TRIAL_DAYS} hari sudah berakhir. Kamu kembali ke paket gratis.`,
            [
              { text: 'Nanti', style: 'cancel' },
              { text: 'Lihat Toko', onPress: () => router.push('/shop') },
            ],
            { mascot: 'cemas' }
          );
        } else {
          if (await AsyncStorage.getItem(WELCOME_KEY)) return;
          await AsyncStorage.setItem(WELCOME_KEY, '1');
          Alert.alert(
            'Selamat datang di Saji AI!',
            `Kamu mendapat ${TRIAL_DAYS} hari Saji Plus gratis: scan dan resep AI tanpa batas, tanpa iklan, dan semua fitur terbuka.`,
            [{ text: 'Mulai' }],
            { mascot: 'senang' }
          );
        }
      } catch {
        // ignore storage errors
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [trialEnded, router]);

  return null;
}