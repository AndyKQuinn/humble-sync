## ADDED Requirements

### Requirement: Redeem Steam keys in batches
The system SHALL redeem Humble Steam keys in batches of no more than 15 keys, and SHALL run each batch only after the user confirms it.

#### Scenario: User confirms a batch
- **WHEN** the user confirms a batch of 15 pending keys
- **THEN** the system redeems the keys in the logged-in Steam window one at a time and records each result

#### Scenario: Batch not confirmed
- **WHEN** the user does not confirm a batch
- **THEN** no keys are redeemed

### Requirement: Stop on Steam throttle
The system SHALL stop redeeming immediately when Steam shows a too-many-attempts or throttle message, SHALL mark the remaining keys in the batch as pending, and SHALL tell the user to wait before the next batch.

#### Scenario: Throttle message during batch
- **WHEN** Steam shows a throttle message after 9 keys in a batch of 15
- **THEN** redemption stops, the 6 remaining keys stay pending, and the page shows the cooldown message

### Requirement: No automatic retry loops
The system MUST NOT retry failed keys within the same run. Failed keys are retried only in a later batch the user confirms.

#### Scenario: Key fails with invalid code
- **WHEN** Steam rejects a key as invalid
- **THEN** the key is marked failed and is not retried in this run

### Requirement: List unredeemed keys
The system SHALL list all Humble Steam keys that are not yet redeemed on the Steam account, including duplicate copies, so that they can be shared.

#### Scenario: Duplicate keys listed separately
- **WHEN** two unredeemed copies of the same game exist
- **THEN** the list shows both copies
