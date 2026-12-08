/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base URL of the backend API, without the /api/v1 suffix. */
  readonly VITE_API_URL?: string;
  /** Public addresses of the three portals, used to point a user at the right one. */
  readonly VITE_ADMIN_URL?: string;
  readonly VITE_STUDENT_URL?: string;
  readonly VITE_GUARDIAN_URL?: string;
  /** Public address of the welcome website, whose login page signs users in to this portal. */
  readonly VITE_WELCOME_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
