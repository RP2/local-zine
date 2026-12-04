# 0006 — AGPL-3.0-or-later

- Status: Accepted
- Date: 2026-12-03

## Context

The project is meant to stay open, including when someone hosts a modified version. MIT is open source but permits a closed fork, including a competing hosted service. The app is a web application, so the network-use case matters.

## Decision

License the code under the GNU Affero General Public License v3.0 or later. The full text is in `LICENSE`. The deployed app links to the source repository in the footer.

## Consequences

- A modified version offered to users over a network must offer them the corresponding source.
- Some companies ban AGPL, and some contributors avoid it. This may reduce adoption.
- Dual licensing later would require a contributor license agreement or ownership of all contributions.
- The license covers the software, not the zines or photos users make. Their content stays theirs.

## Alternatives considered

- MIT or Apache-2.0: maximum adoption, no protection against closed forks.
- GPL-3.0: covers distributed copies but leaves the hosted-service loophole.
- MPL-2.0: file-level copyleft, easier to mix with proprietary code, weaker for the whole app.
