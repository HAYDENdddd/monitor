import { createPublicClient, http, webSocket } from "viem";
import { sepolia } from "viem/chains";
import cron from "node-cron";
import { getDatabase, promisifyDb } from "../database/init.js";

// Configuration constants
const BLOCKS_PER_BATCH = 500n;
let client = null;
let wsClient = null;

class LogIndexer {
  constructor() {
    this.isRunning = false;
    this.db = null;
    this.dbOps = null;
    this.wsConnected = false;
    this.unsubscribe = null;
  }

  async initialize() {
    // Check environment variables
    const RPC_URL = process.env.RPC_URL;
    const CONTRACT_ADDRESS = process.env.CONTRACT_ADDRESS || process.env.ERC20_CONTRACT_ADDRESS;

    if (!RPC_URL) {
      throw new Error("RPC_URL environment variable is required");
    }

    if (!CONTRACT_ADDRESS) {
      throw new Error(
        "CONTRACT_ADDRESS or ERC20_CONTRACT_ADDRESS environment variable is required"
      );
    }

    // Store configuration
    this.RPC_URL = RPC_URL;
    this.CONTRACT_ADDRESS = CONTRACT_ADDRESS;
    this.START_BLOCK = BigInt(process.env.START_BLOCK);

    // Create HTTP client for batch operations
    client = createPublicClient({
      chain: sepolia,
      transport: http(RPC_URL),
    });

    // Create WebSocket client for real-time monitoring
    const wsUrl = RPC_URL.replace("https://", "wss://").replace(
      "http://",
      "ws://"
    );
    wsClient = createPublicClient({
      chain: sepolia,
      transport: webSocket(wsUrl),
    });

    this.db = getDatabase();
    this.dbOps = promisifyDb(this.db);
    console.log("🔍 Log Event Indexer initialized");
    console.log(`📡 HTTP RPC URL: ${RPC_URL}`);
    console.log(`🔌 WebSocket URL: ${wsUrl}`);
    console.log(`📄 Contract: ${CONTRACT_ADDRESS}`);
    console.log(`🏁 Start Block: ${this.START_BLOCK}`);
  }

  async getLastProcessedBlock() {
    try {
      const result = await this.dbOps.get(
        "SELECT last_processed_block FROM indexer_state WHERE id = 1"
      );
      return result ? BigInt(result.last_processed_block) : this.START_BLOCK;
    } catch (error) {
      console.log(
        "No previous state found, starting from block:",
        this.START_BLOCK.toString()
      );
      return this.START_BLOCK;
    }
  }

  async updateLastProcessedBlock(blockNumber) {
    await this.dbOps.run(
      `INSERT OR REPLACE INTO indexer_state (id, last_processed_block, updated_at) 
       VALUES (1, ?, datetime('now'))`,
      [blockNumber.toString()]
    );
  }

  async saveLog(log) {
    try {
      // Extract event signature from topics[0] if available
      const eventSignature = log.topics && log.topics[0] ? log.topics[0] : null;
      
      await this.dbOps.run(
        `INSERT OR IGNORE INTO logs 
         (transaction_hash, block_number, log_index, contract_address, event_signature, topic0, topic1, topic2, topic3, data, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          log.transactionHash,
          log.blockNumber.toString(),
          log.logIndex,
          log.address,
          eventSignature,
          log.topics ? log.topics[0] : null,
          log.topics ? log.topics[1] : null,
          log.topics ? log.topics[2] : null,
          log.topics ? log.topics[3] : null,
          log.data,
          log.timestamp,
        ]
      );
    } catch (error) {
      console.error("Error saving log:", error);
    }
  }

  async indexLogs(fromBlock, toBlock) {
    try {
      console.log(`🔍 Indexing blocks ${fromBlock} to ${toBlock}...`);

      // Get all logs from the contract
      const logs = await client.getLogs({
        address: this.CONTRACT_ADDRESS,
        fromBlock,
        toBlock,
      });

      if (logs.length === 0) {
        console.log(
          `📭 No logs found in blocks ${fromBlock} to ${toBlock}`
        );
        return;
      }

      console.log(
        `📦 Found ${logs.length} logs in blocks ${fromBlock} to ${toBlock}`
      );

      // Get block timestamps for each unique block
      const uniqueBlocks = [...new Set(logs.map((log) => log.blockNumber))];
      const blockTimestamps = {};

      for (const blockNumber of uniqueBlocks) {
        const block = await client.getBlock({ blockNumber });
        blockTimestamps[blockNumber] = Number(block.timestamp);
      }

      // Save logs to database
      for (const log of logs) {
        const logWithTimestamp = {
          ...log,
          timestamp: blockTimestamps[log.blockNumber],
        };
        await this.saveLog(logWithTimestamp);
      }

      console.log(`✅ Saved ${logs.length} logs to database`);
    } catch (error) {
      console.error("Error indexing logs:", error);
      throw error;
    }
  }

  async runIndexing() {
    if (this.isRunning) {
      console.log("⏳ Indexing already in progress, skipping...");
      return;
    }

    this.isRunning = true;

    try {
      const lastProcessedBlock = await this.getLastProcessedBlock();
      const latestBlock = await client.getBlockNumber();

      console.log(
        `📊 Last processed: ${lastProcessedBlock}, Latest: ${latestBlock}`
      );

      if (lastProcessedBlock >= latestBlock) {
        console.log("✅ Already up to date");
        return;
      }

      let currentBlock = lastProcessedBlock + 1n;

      while (currentBlock <= latestBlock) {
        const toBlock =
          currentBlock + BLOCKS_PER_BATCH - 1n > latestBlock
            ? latestBlock
            : currentBlock + BLOCKS_PER_BATCH - 1n;

        await this.indexLogs(currentBlock, toBlock);
        await this.updateLastProcessedBlock(toBlock);

        currentBlock = toBlock + 1n;

        // Small delay to avoid rate limiting
        await new Promise((resolve) => setTimeout(resolve, 100));
      }

      console.log("🎉 Indexing completed successfully");
    } catch (error) {
      console.error("❌ Error during indexing:", error);
    } finally {
      this.isRunning = false;
    }
  }

  async startRealtimeMonitoring() {
    try {
      console.log("🔌 Starting WebSocket real-time monitoring...");

      // Subscribe to new blocks
      this.unsubscribe = await wsClient.watchBlocks({
        onBlock: async (block) => {
          console.log(`🆕 New block detected: ${block.number}`);
          await this.processNewBlock(block.number);
        },
        onError: (error) => {
          console.error("❌ WebSocket error:", error);
          this.wsConnected = false;
          // Attempt to reconnect after 5 seconds
          setTimeout(() => this.startRealtimeMonitoring(), 5000);
        },
      });

      this.wsConnected = true;
      console.log("✅ WebSocket real-time monitoring started");
    } catch (error) {
      console.error("❌ Failed to start WebSocket monitoring:", error);
      console.log("🔄 Falling back to scheduled indexing...");
      this.startScheduler();
    }
  }

  async processNewBlock(blockNumber) {
    try {
      const lastProcessedBlock = await this.getLastProcessedBlock();

      // Only process if this is a new block
      if (blockNumber <= lastProcessedBlock) {
        return;
      }

      console.log(`🔍 Processing new block: ${blockNumber}`);

      // Process any missed blocks first
      if (blockNumber > lastProcessedBlock + 1n) {
        const missedBlocks = blockNumber - lastProcessedBlock - 1n;
        console.log(
          `📦 Processing missed blocks: ${lastProcessedBlock + 1n} to ${
            blockNumber - 1n
          } (${missedBlocks} blocks)`
        );
        
        // If there are too many missed blocks, use batch processing
        if (missedBlocks > 10000n) {
          console.log(`⚠️  Large gap detected (${missedBlocks} blocks), using batch processing...`);
          await this.runIndexing(); // Use the existing batch logic
        } else {
          // For smaller gaps, process directly
          await this.indexLogs(lastProcessedBlock + 1n, blockNumber - 1n);
          await this.updateLastProcessedBlock(blockNumber - 1n);
        }
      }

      // Process the new block
      await this.indexLogs(blockNumber, blockNumber);
      await this.updateLastProcessedBlock(blockNumber);
    } catch (error) {
      console.error(`❌ Error processing block ${blockNumber}:`, error);
      // Don't crash the monitoring, just log the error
    }
  }

  startScheduler() {
    // Run every 5 minutes as fallback
    cron.schedule("*/5 * * * *", () => {
      if (!this.wsConnected) {
        console.log(
          "⏰ Running scheduled indexing (WebSocket not connected)..."
        );
        this.runIndexing();
      }
    });

    console.log(
      "📅 Fallback scheduler started (runs every 5 minutes when WebSocket is disconnected)"
    );
  }

  async stopRealtimeMonitoring() {
    if (this.unsubscribe) {
      this.unsubscribe();
      this.unsubscribe = null;
      this.wsConnected = false;
      console.log("🔌 WebSocket monitoring stopped");
    }
  }
}

const indexer = new LogIndexer();

export async function startIndexer() {
  await indexer.initialize();

  // Run initial indexing to catch up
  console.log("🚀 Running initial indexing...");
  await indexer.runIndexing();

  // Start real-time monitoring with WebSocket
  await indexer.startRealtimeMonitoring();

  // Start fallback scheduler
  indexer.startScheduler();

  return indexer;
}

export { indexer };
