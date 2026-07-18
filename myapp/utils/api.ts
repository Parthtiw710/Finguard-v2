import {
  saveMessageToDatabase,
  updateMessageClickInDatabase,
} from './database';

// Dynamically read the backend landing page URL from Expo environment variables
export const API_URL = process.env.EXPO_PUBLIC_BACKEND_URL || 'http://10.153.52.119:3000';

export interface ServerMessage {
  message: string;
  button: boolean;
  timestamp: string;
}

/**
 * Fetch the latest message from the server and store it atomically in the SQLite DB
 */
export const fetchLatestMessage = async (): Promise<ServerMessage | null> => {
  try {
    const response = await fetch(`${API_URL}/api/get-message?_t=${Date.now()}`, {
      method: 'GET',
      headers: {
        'Accept': 'application/json',
        'Content-Type': 'application/json',
        'Cache-Control': 'no-cache',
        'Pragma': 'no-cache',
      },
    });

    if (!response.ok) {
      if (response.status === 404) {
        console.log('[API] No active message on server.');
        return null;
      }
      throw new Error(`Server returned status: ${response.status}`);
    }

    const data: ServerMessage = await response.json();
    if (data) {
      console.log('[API] Fetched message from server:', data);

      // Save it to SQLite database (deduped by timestamp, ID auto-assigned)
      saveMessageToDatabase({
        message: data.message,
        button: data.button,
        timestamp: data.timestamp,
      });
      return data;
    }
    return null;
  } catch (error) {
    console.log('[API] Error fetching latest message:', error);
    return null;
  }
};

/**
 * Send user button click action to the server and update SQLite DB state
 */
export const sendUserAction = async (id: number, userClicked: boolean) => {
  try {
    // 1. Update SQLite DB locally first to ensure state is saved and button converts to text
    updateMessageClickInDatabase(id, userClicked);

    // 2. Post the action to the server
    const payload = {
      user_clicked: userClicked,
      timestamp: new Date().toISOString()
    };

    console.log('[API] Sending user action to server:', payload);

    const response = await fetch(`${API_URL}/api/action`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    if (!response.ok) {
      throw new Error(`Server action returned status: ${response.status}`);
    }

    const data = await response.json();
    console.log('[API] Server response for action:', data);
    return data;
  } catch (error) {
    console.log('[API] Error sending action to server:', error);
    // Note: The database state is already saved locally in step 1, so the state is safe.
    return null;
  }
};
