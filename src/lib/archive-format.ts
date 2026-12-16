// Identity of the JSON export archive. The app is called NITOR now, but the
// archive id keeps its original value on purpose: restore checks it, and
// renaming it would orphan every backup already written. Only the download
// filenames carry the new name.
export const ARCHIVE_APP_ID = "workout-tracker";
export const ARCHIVE_FORMAT = 1;

/** True when `meta` is the header of an archive this version can restore. */
export function isSupportedArchiveMeta(meta: unknown): boolean {
  if (typeof meta !== "object" || meta === null) return false;
  const { app, format } = meta as { app?: unknown; format?: unknown };
  return app === ARCHIVE_APP_ID && format === ARCHIVE_FORMAT;
}
