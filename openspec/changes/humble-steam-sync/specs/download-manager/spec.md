## ADDED Requirements

### Requirement: Offer downloads by file type
The system SHALL offer for download only catalog items whose file type is PDF, EPUB, CBZ, CBR, MP3, FLAC, MP4, or MKV, unless the user overrides the choice for a specific item.

#### Scenario: Comic book offered
- **WHEN** a catalog item has a CBZ file
- **THEN** the item is offered for download by default

#### Scenario: Game not offered by default
- **WHEN** a catalog item is a game installer
- **THEN** the item is not offered by default and is shown with a manual "Download" option

#### Scenario: User override
- **WHEN** the user chooses to download an item that is not offered by default
- **THEN** the item is downloaded

### Requirement: Sorted download folders
The system SHALL save each download into the user's chosen download folder, in a subfolder named Games, Audio, Video, or Comics according to its type.

#### Scenario: Audio file saved
- **WHEN** an MP3 is downloaded
- **THEN** it is saved to the chosen folder under Audio

### Requirement: Limited concurrency and retries
The system SHALL run downloads with a fixed limit on parallel transfers and SHALL retry a failed transfer a limited number of times before marking it failed.

#### Scenario: Transfer fails
- **WHEN** a download fails three times in a row
- **THEN** the item is marked failed and the queue continues with the next item

### Requirement: Skip completed files
The system SHALL skip an item whose file already exists in the download folder with the expected size.

#### Scenario: Re-run after completion
- **WHEN** the user runs the download pass again and the file is already complete
- **THEN** the file is not downloaded again
