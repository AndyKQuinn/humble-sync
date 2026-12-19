## ADDED Requirements

### Requirement: Record every event in a CSV audit log
The system SHALL append one row to the audit log CSV for each catalog, login, key redemption, and download event. Each row MUST include a timestamp, event type, item ID, title, publisher, item type, masked key (where applicable), batch ID (where applicable), and result or message.

#### Scenario: Key redeemed
- **WHEN** a Steam key is redeemed successfully
- **THEN** a row is appended with event type "key redeemed", the masked key, the batch ID, and result "success"

#### Scenario: Download completed
- **WHEN** a file finishes downloading
- **THEN** a row is appended with event type "download completed", the item ID, title, item type, and the saved path

### Requirement: Mask Steam keys in the audit log
The system MUST NOT write full Steam keys to the audit log. Keys MUST be written with only their last 4 characters visible.

#### Scenario: Key masked
- **WHEN** a key with value ABCDE-FGHIJ-KLMNO-PQRST is recorded
- **THEN** the log shows "XXXXX-XXXXX-XXXXX-XQRST" with only the last 4 characters visible

### Requirement: Append-only log
The system MUST only append to the audit log. Earlier rows MUST NOT be rewritten or deleted by the tool.

#### Scenario: Second run
- **WHEN** a second sync runs after a first sync wrote 300 rows
- **THEN** the first 300 rows are unchanged and new rows follow them

### Requirement: Pluggable audit writer
The system SHALL write audit events through a single writer interface. The CSV writer is the only writer in this change. A Google Sheets writer MAY be added later without changes to the code that records events.

#### Scenario: Writer swapped
- **WHEN** a Google Sheets writer is added later
- **THEN** events are sent to it through the same interface and the CSV writer continues to work

### Requirement: Spreadsheet-ready format
The audit log SHALL be a UTF-8 CSV with a header row, comma-separated, with values quoted where needed, so it imports into Google Sheets without editing.

#### Scenario: Import into Google Sheets
- **WHEN** the user imports the audit log CSV into Google Sheets
- **THEN** the columns align with the header row and titles containing commas remain in one cell
