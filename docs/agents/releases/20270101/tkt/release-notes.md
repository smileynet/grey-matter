### Added
- Releases include a Qwen Code extension archive, `tkt-<version>-qwen.tar.gz`, with the same skills, hooks and ticket rule as the GitHub install.

### Changed
- Versions 0.6.1 and 0.7.0 were not published on GitHub or crates.io, so this release also brings their changes, listed below.
- Upgrade everyone on a project together if you use `batch --input`. If someone on 0.6.0 edits the criteria of a ticket made that way, 0.7.1 refuses to close it until the ticket file is corrected by hand.
- Kiro and OpenCode are no longer actively tested. Setup for them is still included.

### Fixed
- `--blocked-by 1` is stored as the real ticket ID, such as `01`, so the ticket becomes ready when that one closes. Links saved the old way are not repaired: run `tkt edit ID --blocked-by 1` once on each stuck ticket.
- On Windows, the Qwen Code extension's ticket summary and its guard against closing tickets by hand now work from cmd and PowerShell, not only Git Bash.
- The Qwen Code extension no longer loads tkt's contributor guide into every session. It loads a short note on skill names instead.

## Also new since 0.6.0: changes from 0.7.0

### Added
- Create linked tickets from a JSON plan with batch --input. Preview local references and recover assigned IDs on retry.
- Generate checklists and validation from stable criterion IDs. Preview migration and resolve divergent text before applying.
- Review coordinated edits against a specific commit and apply with the returned digest. Invalid dependency graphs stop the batch.
- Pass pending ticket links to feat 0.10.0 for separate review. Existing ticket formats and ordinary batch commands remain supported.

## Also new since 0.6.0: changes from 0.6.1

### Fixed
- The tkt-work skill keeps planning references separate from filed ticket IDs and distinguishes suggested features from required evidence.
- Plugin refresh checks the configured tkt marketplace so unrelated marketplaces cannot interfere with discovery.
- Maintainer release tools use the updated archive dependency. Ticket formats and CLI commands are unchanged.
