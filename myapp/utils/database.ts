import * as SQLite from 'expo-sqlite';

export interface DBMessage {
  id: number;
  message: string;
  button: boolean; // stored as 0 or 1
  userclicked: number | null; // NULL = not clicked, 1 = Fix Now, 0 = Leave
  timestamp: string;
}

// Open database synchronously
const db = SQLite.openDatabaseSync('messages.db');

/**
 * Initialize the SQLite database.
 */
export const initDatabase = () => {
  try {
    db.execSync(`
      CREATE TABLE IF NOT EXISTS messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        message TEXT,
        button INTEGER,
        userclicked INTEGER DEFAULT NULL,
        timestamp TEXT
      );
    `);
    console.log('🔑 SQLite Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
  }
};

/**
 * Get the single latest message from the database (highest ID)
 */
export const getLatestMessageFromDatabase = (): DBMessage | null => {
  try {
    const row = db.getFirstSync<any>('SELECT * FROM messages ORDER BY id DESC LIMIT 1');
    if (row) {
      return {
        ...row,
        button: row.button === 1,
      };
    }
    return null;
  } catch (error) {
    console.error('Error getting latest message:', error);
    return null;
  }
};

/**
 * Save a message from the server to the local SQLite database.
 * 
 * Deduplication: We compare by TIMESTAMP. Each time the server creates a new alert
 * (default or via trigger-message), it has a fresh timestamp. If the timestamp
 * already exists in the DB, we skip. Otherwise we insert a new row.
 * 
 * userclicked is managed ONLY locally - never synced from server.
 */
export const saveMessageToDatabase = (messageData: {
  message: string;
  button: boolean;
  timestamp: string;
}): DBMessage | null => {
  try {
    // Check if this exact timestamp already exists in DB
    const existing = db.getFirstSync<any>(
      'SELECT * FROM messages WHERE timestamp = ?',
      [messageData.timestamp]
    );

    if (existing) {
      console.log('[SQLite] Timestamp already exists in DB. Skipping insert.');
      return {
        ...existing,
        button: existing.button === 1,
      };
    }

    // New message - insert it with userclicked = NULL (fresh, not yet clicked)
    db.runSync(
      'INSERT INTO messages (message, button, timestamp, userclicked) VALUES (?, ?, ?, NULL)',
      [
        messageData.message,
        messageData.button ? 1 : 0,
        messageData.timestamp,
      ]
    );

    const newlyAdded = getLatestMessageFromDatabase();
    if (newlyAdded) {
      console.log(`[SQLite] New message stored. Auto ID: ${newlyAdded.id}`);
    }
    return newlyAdded;
  } catch (error) {
    console.error('[SQLite] Error saving message:', error);
    throw error;
  }
};

/**
 * Update the userclicked state of a message locally when user presses a button.
 * userclicked: 1 = Fix Now, 0 = Leave
 * This is the ONLY place userclicked is written. Server is not involved.
 */
export const updateMessageClickInDatabase = (id: number, choice: boolean) => {
  try {
    const choiceValue = choice ? 1 : 0;
    db.runSync(
      'UPDATE messages SET userclicked = ? WHERE id = ?',
      [choiceValue, id]
    );
    console.log(`[SQLite] Updated message ID ${id} to userclicked: ${choiceValue}`);
  } catch (error) {
    console.error('[SQLite] Error updating message click:', error);
    throw error;
  }
};

/**
 * Retrieve all stored messages in descending order (newest first)
 */
export const getAllMessagesFromDatabase = (): DBMessage[] => {
  try {
    const rows = db.getAllSync<any>('SELECT * FROM messages ORDER BY id DESC');
    return rows.map(row => ({
      ...row,
      button: row.button === 1,
    }));
  } catch (error) {
    console.error('[SQLite] Error retrieving all messages:', error);
    return [];
  }
};

/**
 * Reset/Clear local messages
 */
export const clearAllMessagesFromDatabase = () => {
  try {
    db.runSync('DELETE FROM messages');
    db.runSync("DELETE FROM sqlite_sequence WHERE name='messages'");
    console.log('🧹 [SQLite] Cleared all messages and reset ID counter');
  } catch (error) {
    console.error('[SQLite] Error clearing messages:', error);
  }
};
