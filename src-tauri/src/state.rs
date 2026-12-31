use crate::models::{FileHit, IndexFile};
use crate::store::Store;
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;

pub struct AppState {
    pub store: Mutex<Store>,
    pub index: Mutex<IndexFile>,
    pub files: Mutex<Vec<FileHit>>,
    pub files_ready: AtomicBool,
    pub scanning: AtomicBool,
    pub hotkey_errors: Mutex<Vec<String>>,
    pub quitting: AtomicBool,
}

impl AppState {
    pub fn new(store: Store, index: IndexFile, files: Vec<FileHit>) -> Self {
        let files_ready = !files.is_empty();
        Self {
            store: Mutex::new(store),
            index: Mutex::new(index),
            files: Mutex::new(files),
            files_ready: AtomicBool::new(files_ready),
            scanning: AtomicBool::new(false),
            hotkey_errors: Mutex::new(Vec::new()),
            quitting: AtomicBool::new(false),
        }
    }
}
