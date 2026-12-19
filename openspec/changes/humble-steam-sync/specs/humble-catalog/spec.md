## ADDED Requirements

### Requirement: Catalog all Humble orders
The system SHALL read all of the user's Humble orders and store each item with its title, publisher, item type, and download availability in the local catalog.

#### Scenario: Full catalog on first sync
- **WHEN** the user runs a sync for the first time with a valid Humble session
- **THEN** every order and item is stored in the catalog

#### Scenario: Incremental sync
- **WHEN** the user runs a sync and the catalog already contains some orders
- **THEN** only new or changed orders are fetched, and existing items are not duplicated

### Requirement: Resumable sync
The system SHALL save progress after each order so that an interrupted sync can resume without refetching completed orders.

#### Scenario: Sync interrupted
- **WHEN** a sync stops after 50 of 200 orders
- **THEN** the next sync starts from order 51, not from order 1
