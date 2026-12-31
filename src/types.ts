export type Theme = "light" | "dark" | "system";

export interface Keyword {
  key: string;
  name: string;
  url: string;
}

export interface AiSettings {
  enabled: boolean;
  base_url: string;
  model: string;
  api_key: string;
  mode: string;
}

export interface AiPlan {
  mode: string;
  plan: string;
  review: string;
  authorized: boolean;
  rounds: number;
  choice: string;
}

export interface AiApplyResult {
  messages: string[];
  history_id: string;
}

export interface AiHistoryEntry {
  id: string;
  at: string;
  instruction: string;
  mode: string;
  plan: string;
  review: string;
  authorized: boolean;
  rounds: number;
  choice: string;
  messages: string[];
  undoable: boolean;
  undone: boolean;
  undo_note: string;
  undo_data: string;
}

export interface CustomCommand {
  name: string;
  command: string;
}

export interface Settings {
  version: number;
  theme: Theme;
  hotkey: string;
  autostart: boolean;
  file_search: boolean;
  search_dirs: string[];
  keywords: Keyword[];
  data_dir: string;
  backup_keep: number;
  last_backup: string | null;
  ai: AiSettings;
  launcher_width: number;
  custom_commands: CustomCommand[];
  pinned: string[];
}

export interface IndexEntry {
  name: string;
  path: string;
  kind: string;
  source: string;
  initials?: string;
}

export interface IndexFile {
  version: number;
  updated_at: string;
  entries: IndexEntry[];
}

export interface IndexInfo {
  count: number;
  updated_at: string;
  scanned_dirs: string[];
}

export interface FileHit {
  name: string;
  path: string;
  is_dir: boolean;
  parent: string;
  initials?: string;
}

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
}

export interface SummaryResult {
  query: string;
  summary: string;
  sources: SearchHit[];
  ai_builtin: boolean;
  model: string;
}

export interface WindowHit {
  title: string;
  hwnd: number;
}

export interface UsageItem {
  count: number;
  last: string;
}

export interface UsageFile {
  items: Record<string, UsageItem>;
}

export interface PathsInfo {
  root_dir: string;
  data_dir: string;
  backups_dir: string;
  program_dir: string;
  webview_dir: string;
}

export interface DataUsage {
  paths: PathsInfo;
  data_bytes: number;
  index_bytes: number;
  backups_bytes: number;
  backup_count: number;
  webview_bytes: number;
  program_bytes: number;
  app_count: number;
}

export interface Bootstrap {
  settings: Settings;
  index: IndexEntry[];
  index_updated_at: string;
  paths: PathsInfo;
  version: string;
  hotkey_errors: string[];
  usage: UsageFile;
}

export interface CalcResult {
  value: number;
  display: string;
}
