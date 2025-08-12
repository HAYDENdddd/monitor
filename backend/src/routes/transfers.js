import express from "express";
import { getDatabase, promisifyDb } from "../database/init.js";

const router = express.Router();

// Get transfers for a specific address
router.get("/transfers/:address", async (req, res) => {
  try {
    const { address } = req.params;
    const { page = 1, limit = 50, type } = req.query;

    if (!address) {
      return res.status(400).json({ error: "Address parameter is required" });
    }

    // Validate address format (basic check)
    if (!/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return res.status(400).json({ error: "Invalid Ethereum address format" });
    }

    const db = getDatabase();
    const dbOps = promisifyDb(db);

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const lowerAddress = address.toLowerCase();

    // For logs table, we check topic1 and topic2 for any events involving this address
    // Format address to match database format: 0x000000000000000000000000 + address (without 0x)
    const paddedAddress = '0x000000000000000000000000' + lowerAddress.slice(2);
    let whereClause = "(LOWER(topic1) = ? OR LOWER(topic2) = ?)";
    let params = [paddedAddress, paddedAddress];

    // Filter by transfer type if specified
    if (type === "incoming") {
      whereClause = "LOWER(topic2) = ?";
      params = [paddedAddress];
    } else if (type === "outgoing") {
      whereClause = "LOWER(topic1) = ?";
      params = [paddedAddress];
    }

    // Get total count
    const countQuery = `SELECT COUNT(*) as total FROM logs WHERE ${whereClause}`;
    const countResult = await dbOps.get(countQuery, params);
    const total = countResult.total;

    // Get logs with pagination and transform to transfer format
    const query = `
      SELECT 
        transaction_hash,
        block_number,
        log_index,
        topic1 as from_address_raw,
        topic2 as to_address_raw,
        data as amount_raw,
        timestamp,
        contract_address
      FROM logs 
      WHERE ${whereClause}
      ORDER BY block_number DESC, log_index DESC
      LIMIT ? OFFSET ?
    `;

    const rawTransfers = await dbOps.all(query, [
      ...params,
      parseInt(limit),
      offset,
    ]);

    // Transform raw log data to transfer format
    const transfers = rawTransfers.map(transfer => ({
      transaction_hash: transfer.transaction_hash,
      block_number: transfer.block_number,
      log_index: transfer.log_index,
      from_address: transfer.from_address_raw ? '0x' + transfer.from_address_raw.slice(-40) : null,
      to_address: transfer.to_address_raw ? '0x' + transfer.to_address_raw.slice(-40) : null,
      amount: transfer.amount_raw || '0',
      timestamp: transfer.timestamp,
      contract_address: transfer.contract_address
    }));

    // Calculate pagination info
    const totalPages = Math.ceil(total / parseInt(limit));
    const hasNext = parseInt(page) < totalPages;
    const hasPrev = parseInt(page) > 1;

    res.json({
      transfers,
      pagination: {
        page: parseInt(page),
        limit: parseInt(limit),
        total,
        totalPages,
        hasNext,
        hasPrev,
      },
    });
  } catch (error) {
    console.error("Error fetching transfers:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

// Get transfer statistics for an address
router.get("/transfers/:address/stats", async (req, res) => {
  try {
    const { address } = req.params;

    if (!address || !/^0x[a-fA-F0-9]{40}$/.test(address)) {
      return res.status(400).json({ error: "Invalid Ethereum address format" });
    }

    const db = getDatabase();
    const dbOps = promisifyDb(db);
    const lowerAddress = address.toLowerCase();
    const paddedAddress = '0x000000000000000000000000' + lowerAddress.slice(2);

    // Get incoming logs stats (topic2 contains this address)
    const incomingStats = await dbOps.get(
      `
      SELECT 
        COUNT(*) as count,
        0 as total_amount
      FROM logs 
      WHERE LOWER(topic2) = ?
    `,
      [paddedAddress]
    );

    // Get outgoing logs stats (topic1 contains this address)
    const outgoingStats = await dbOps.get(
      `
      SELECT 
        COUNT(*) as count,
        0 as total_amount
      FROM logs 
      WHERE LOWER(topic1) = ?
    `,
      [paddedAddress]
    );

    // Get first and last log dates
    const dateStats = await dbOps.get(
      `
      SELECT 
        MIN(timestamp) as first_transfer,
        MAX(timestamp) as last_transfer
      FROM logs 
      WHERE (LOWER(topic1) = ? OR LOWER(topic2) = ?)
    `,
      [paddedAddress, paddedAddress]
    );

    res.json({
      address,
      incoming: {
        count: incomingStats.count,
        total_amount: incomingStats.total_amount.toString(),
      },
      outgoing: {
        count: outgoingStats.count,
        total_amount: outgoingStats.total_amount.toString(),
      },
      first_transfer: dateStats.first_transfer,
      last_transfer: dateStats.last_transfer,
    });
  } catch (error) {
    console.error("Error fetching transfer stats:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

// Get indexer status
router.get("/indexer/status", async (req, res) => {
  try {
    const db = getDatabase();
    const dbOps = promisifyDb(db);

    // Get indexer state
    const state = await dbOps.get(
      "SELECT last_processed_block, updated_at FROM indexer_state WHERE id = 1"
    );

    // Get total logs count
    const totalLogs = await dbOps.get(
      "SELECT COUNT(*) as count FROM logs"
    );

    // Get latest log
    const latestLog = await dbOps.get(
      "SELECT block_number, timestamp FROM logs ORDER BY block_number DESC LIMIT 1"
    );

    res.json({
      last_processed_block: state?.last_processed_block || null,
      last_updated: state?.updated_at || null,
      total_transfers: totalLogs.count,
      latest_transfer_block: latestLog?.block_number || null,
      latest_transfer_time: latestLog?.timestamp || null,
    });
  } catch (error) {
    console.error("Error fetching indexer status:", error);
    res.status(500).json({
      error: "Internal server error",
      message: error.message,
    });
  }
});

export default router;
