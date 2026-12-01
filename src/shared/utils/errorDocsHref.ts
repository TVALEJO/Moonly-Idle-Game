// Portions derived from Steam Game Idler (c) zevnda, Elastic License 2.0 - modified for Moonly Idle.
//
// Maps a stable AppError code (src-tauri/src/error.rs::AppError::code) to a docs page worth a
// toast's "Learn more" link. Empty until Moonly Idle has its own troubleshooting docs: callers
// already treat a missing entry as "no link", so codes can be added here one at a time.
const ERROR_DOCS_HREFS: Partial<Record<string, string>> = {}

export const errorDocsHref = (code: string) => ERROR_DOCS_HREFS[code]
