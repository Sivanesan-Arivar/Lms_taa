// Small helpers for showing uploaded files.

/** A file size as people read it: "820 KB", "4.2 MB". */
export const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
