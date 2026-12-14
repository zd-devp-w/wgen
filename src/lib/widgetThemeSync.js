import { Preferences } from '@capacitor/preferences';
import { Capacitor } from '@capacitor/core';

export async function syncWidgetSettings({ darkMode, theme, mainCurrency, language }) {
  if (!Capacitor.isNativePlatform()) return;
  try {
    if (typeof darkMode === 'boolean') {
      await Preferences.set({ key: 'wgen_widget_dark_mode', value: String(darkMode) });
    }
    if (theme) {
      await Preferences.set({ key: 'wgen_widget_theme', value: theme });
    }
    if (mainCurrency) {
      await Preferences.set({ key: 'wgen_widget_main_curr', value: mainCurrency });
    }
    if (language) {
      await Preferences.set({ key: 'wgen_widget_lang', value: language });
    }
  } catch (e) {
    console.warn('Widget sync skipped:', e);
  }
}