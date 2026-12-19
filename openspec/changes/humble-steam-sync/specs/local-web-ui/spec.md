## ADDED Requirements

### Requirement: Local-only web page
The system SHALL serve its page only on the local loopback address and MUST NOT accept connections from other computers.

#### Scenario: Other computer connects
- **WHEN** a request arrives from another computer on the network
- **THEN** the connection is refused

### Requirement: Launcher
The system SHALL provide a launcher the user can start by double-clicking, which starts the local server and opens the page in the default browser.

#### Scenario: Launch
- **WHEN** the user double-clicks the launcher
- **THEN** the local server starts and the page opens in the browser

### Requirement: Plain-language controls
The page SHALL present actions as "Connect Humble", "Connect Steam", "Sync library", "Redeem next batch", and "Download", and SHALL show the status of each in plain language.

#### Scenario: Status shown
- **WHEN** the Steam redemption is paused by a throttle
- **THEN** the page shows that Steam asked for a short wait and when the next batch can be started
