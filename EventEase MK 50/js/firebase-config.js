/**
 * EventEase - Firebase Phone Authentication Config (Real SMS OTP)
 * Paste your Firebase Web App config below OR save it directly via the "SMS Setup" button in the UI.
 */
(function (global) {
  'use strict';

  const CFG_STORAGE_KEY = 'eventease_firebase_cfg_v1';

  // Optional: hardcode your Firebase project config here so it works on any device automatically
  const DEFAULT_FIREBASE_CONFIG = {
    apiKey: '',
    authDomain: '',
    projectId: '',
    appId: '',
  };

  function getFirebaseConfig() {
    if (
      DEFAULT_FIREBASE_CONFIG.apiKey &&
      DEFAULT_FIREBASE_CONFIG.authDomain &&
      DEFAULT_FIREBASE_CONFIG.projectId &&
      DEFAULT_FIREBASE_CONFIG.appId
    ) {
      return { ...DEFAULT_FIREBASE_CONFIG };
    }
    try {
      const raw = localStorage.getItem(CFG_STORAGE_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (parsed && parsed.apiKey && parsed.authDomain && parsed.projectId && parsed.appId) {
        return parsed;
      }
      return null;
    } catch (_) {
      return null;
    }
  }

  function saveFirebaseConfig(cfg) {
    localStorage.setItem(CFG_STORAGE_KEY, JSON.stringify(cfg));
  }

  function clearFirebaseConfig() {
    localStorage.removeItem(CFG_STORAGE_KEY);
  }

  function hasFirebaseConfig() {
    return getFirebaseConfig() !== null;
  }

  global.EVENTEASE_FIREBASE = {
    getFirebaseConfig,
    saveFirebaseConfig,
    clearFirebaseConfig,
    hasFirebaseConfig,
  };
})(window);
