# MessageModal Component Schema

## 📋 Component Overview

MessageModal displays messages with optional buttons and supports backtick-based text highlighting.

---

## 🔌 Props Interface

```typescript
interface MessageModalProps {
  message: string;                    // Message text (supports `backticks` for bold orange)
  buttons?: boolean;                  // If true, show 2 buttons; if false, message only
  onClicked?: (button: string) => void;  // Callback when button clicked
}
```

| Prop | Type | Required | Example |
|------|------|----------|---------|
| `message` | string | ✅ Yes | `"I reduced `$120` per month"` |
| `buttons` | boolean | ❌ No | `true` |
| `onClicked` | function | ❌ No | `(btn) => sendToServer(btn)` |

---

## 📊 Message Format

### Message String
Text wrapped in backticks renders as bold orange (#ea7a53).

```
"I reduced `$120` to `$60` per month. Save `$720` yearly."
                  ^^^^^       ^^^^              ^^^^^
                (orange bold text)
```

### Button Flag
```
buttons: true   → Show "Fix Now" & "Leave" buttons
buttons: false  → Show message text only (no buttons)
```

---

## 🎯 How App Should Receive Messages

### Message Object Structure
```json
{
  "id": 1,
  "message": "I reduced `$120` to `$60` per month...",
  "button": true,
  "timestamp": "2026-05-26T12:00:00.000Z"
}
```

| Field | Type | Purpose |
|-------|------|---------|
| `id` | number | Incremental ID (1, 2, 3...) - for duplicate checking |
| `message` | string | Full message with optional backticks |
| `button` | boolean | true = show buttons, false = message only |
| `timestamp` | string | ISO timestamp |

---

## 🗄️ Database Schema

### SQLite Table: messages
```sql
CREATE TABLE messages (
  id INTEGER PRIMARY KEY,              -- Incremental ID from server
  message TEXT,                        -- Full message with backticks
  button BOOLEAN,                      -- true/false
  timestamp TEXT,                      -- ISO 8601 timestamp
  clicked BOOLEAN DEFAULT 0,           -- 0 = not clicked, 1 = clicked
  clicked_button TEXT DEFAULT NULL,    -- "Fix Now" or "Leave"
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
)
```

---

## 🎨 MessageModal Visual States

### When buttons={false}
```
I reduced $120 to $60 per month...
($120, $60 in bold orange)
```

### When buttons={true} - Before Click
```
I reduced $120 to $60 per month...

┌──────────────┐  ┌──────────────┐
│   Fix Now    │  │    Leave     │
└──────────────┘  └──────────────┘
```

### When buttons={true} - After Click
```
I reduced $120 to $60 per month...

Fix Now (orange)     Leave (gray)
```

---

## 🔄 Message Parsing Algorithm

```typescript
const parseMessage = (text: string) => {
  const parts = text.split(/(`[^`]+`)/);
  
  return parts.map((part, index) => {
    if (part.startsWith('`') && part.endsWith('`')) {
      // Backtick content: bold orange
      return (
        <Text key={index} style={{ color: '#ea7a53', fontWeight: 'bold' }}>
          {part.slice(1, -1)}
        </Text>
      );
    }
    return <Text key={index}>{part}</Text>;
  });
};
```

## 🔘 Button Response Format

When user clicks button, send to server:
```json
{
  "id": 1,
  "button_clicked": "Fix Now",
  "timestamp": "2026-05-26T12:00:30.000Z"
}
```

---

## 💾 Storage Requirements

SQLite must store:
- `id` - Incremental ID (for duplicate checking)
- `message` - Full message text
- `button` - Boolean flag
- `timestamp` - Message timestamp
- `clicked` - Boolean (if user clicked try now-> true, leave-> false)   //use id or message timesatmp either just want record of messages


---



