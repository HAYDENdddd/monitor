import sqlite3 from 'sqlite3'
import { promisify } from 'util'
import { dirname, join } from 'path'
import { fileURLToPath } from 'url'
import { mkdir } from 'fs/promises'

const __filename = fileURLToPath(import.meta.url)
const __dirname = dirname(__filename)

// Database path from environment or default
const DB_PATH = process.env.DB_PATH || join(__dirname, '../../data/transfers.db')

let db = null

export async function initDatabase() {
  try {
    // Ensure data directory exists
    const dataDir = dirname(DB_PATH)
    await mkdir(dataDir, { recursive: true })
    
    // Create database connection
    db = new sqlite3.Database(DB_PATH)
    
    // Promisify database methods
    const dbRun = promisify(db.run.bind(db))
    const dbGet = promisify(db.get.bind(db))
    const dbAll = promisify(db.all.bind(db))
    
    // Create logs table for general event logs
    await dbRun(`
      CREATE TABLE IF NOT EXISTS logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_hash TEXT NOT NULL,
        block_number INTEGER NOT NULL,
        log_index INTEGER NOT NULL,
        contract_address TEXT NOT NULL,
        event_signature TEXT,
        topic0 TEXT,
        topic1 TEXT,
        topic2 TEXT,
        topic3 TEXT,
        data TEXT,
        timestamp INTEGER NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(transaction_hash, log_index)
      )
    `)
    
    // Create indexes for better query performance
    await dbRun('CREATE INDEX IF NOT EXISTS idx_contract_address ON logs(contract_address)')
    await dbRun('CREATE INDEX IF NOT EXISTS idx_event_signature ON logs(event_signature)')
    await dbRun('CREATE INDEX IF NOT EXISTS idx_topic0 ON logs(topic0)')
    await dbRun('CREATE INDEX IF NOT EXISTS idx_block_number ON logs(block_number)')
    await dbRun('CREATE INDEX IF NOT EXISTS idx_timestamp ON logs(timestamp)')
    
    // Create indexer state table to track progress
    await dbRun(`
      CREATE TABLE IF NOT EXISTS indexer_state (
        id INTEGER PRIMARY KEY,
        last_processed_block INTEGER NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `)
    
    console.log('✅ Database initialized successfully')
    console.log(`📁 Database location: ${DB_PATH}`)
    
    return db
  } catch (error) {
    console.error('❌ Failed to initialize database:', error)
    throw error
  }
}

export function getDatabase() {
  if (!db) {
    throw new Error('Database not initialized. Call initDatabase() first.')
  }
  return db
}

export function promisifyDb(db) {
  return {
    run: promisify(db.run.bind(db)),
    get: promisify(db.get.bind(db)),
    all: promisify(db.all.bind(db))
  }
}