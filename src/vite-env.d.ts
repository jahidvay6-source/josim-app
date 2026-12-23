/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

declare const __STANDALONE_HTML__: boolean;

interface Window {
  __AMGMS_EMBEDDED_DATA__?: {
    exportedAt: string;
    theme?: 'light' | 'dark';
    lang?: 'bn' | 'en';
    user?: {
      uid: string;
      email: string;
      displayName: string;
      photoURL?: string;
    };
    data: Record<string, unknown[]>;
  };
}
