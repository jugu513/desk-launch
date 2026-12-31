use crate::models::IndexFile;
use crate::store::Store;
use std::sync::atomic::AtomicBool;
use std::sync::Mutex;

pub struct AppState {
    pub store: Mutex<Store>,
    pub index: Mutex<IndexFile>,
    pub scanning: AtomicBool,
    pub hotkey_errors: Mutex<Vec<String>>,
    pub quitting: AtomicBool,
}

impl AppState {
    pub fn new(store: Store, index: IndexFile) -> Self {
        Self {
            store: Mutex::new(store),
            index: Mutex::new(index),
            scanning: AtomicBool::new(false),
            hotkey_errors: Mutex::new(Vec::new()),
            quitting: AtomicBool::new(false),
        }
    }
}
