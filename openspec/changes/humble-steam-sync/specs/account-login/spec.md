## ADDED Requirements

### Requirement: Login through a browser window
The system SHALL open a browser window for the user to log in to Humble Bundle and to Steam. The system MUST NOT ask for, store, or transmit the user's password.

#### Scenario: Successful Humble login
- **WHEN** the user chooses "Connect Humble"
- **THEN** a browser window opens at the Humble login page and the system captures the session cookies after login completes

#### Scenario: User closes the login window early
- **WHEN** the user closes the login window before logging in
- **THEN** no cookies are stored and the page shows that the connection was not completed

### Requirement: Local cookie storage
The system SHALL store captured session cookies only in the per-user data folder, with file permissions restricted to the current user. Cookies MUST NOT be stored inside the project folder.

#### Scenario: Cookies stored outside project
- **WHEN** cookies are captured
- **THEN** they are written to the per-user data folder and not to any path inside the project

### Requirement: Expired session detection
The system SHALL detect when a stored session is no longer valid and SHALL prompt the user to log in again.

#### Scenario: Session expired during sync
- **WHEN** a Humble request is rejected as unauthenticated during a sync
- **THEN** the sync stops, the catalog keeps what was already saved, and the page asks the user to reconnect Humble
