/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Public address of the API: website content and sign-in. */
  readonly VITE_API_URL?: string;
  /** Public addresses of the three portals. */
  readonly VITE_ADMIN_URL?: string;
  readonly VITE_STUDENT_URL?: string;
  readonly VITE_GUARDIAN_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
