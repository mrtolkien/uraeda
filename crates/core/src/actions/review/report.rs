//! Reviewing the report of an open pull request: its record, `specs/done/<folder>.md`. The human's
//! comments go in one review file of the branch, `specs/pr-review.md`, which the comments pass
//! reads, carries out, and deletes, so it never merges. Nothing here commits.

use std::fs;

use crate::files::review::{self, Anchor, Comment, Review, Verdict};
use crate::pulls::PullRequestState;
use crate::workspace::{Feature, record_path};

use super::super::place::Place;
use super::super::{ActionError, Change};
use super::{Commented, fresh, plain, quoted, title};

/// The review file of a pull request's report, from the top level.
pub const PR_REVIEW_PATH: &str = "specs/pr-review.md";

/// Whether the feature's pull request is open and ready: a draft is still being finished, and
/// one with changes requested on the forge waits for the agent.
pub fn is_open(feature: &Feature) -> bool {
    feature
        .pull_request
        .as_ref()
        .is_some_and(|pull| pull.state == PullRequestState::Open)
}

/// The record the review is of, from the top level, when the feature has an open pull request.
pub fn reviewed_record(feature: &Feature) -> Result<String, ActionError> {
    if !feature.is_finished() || !is_open(feature) {
        return Err(ActionError::Refused(format!(
            "{} has no open pull request with its record",
            feature.folder
        )));
    }
    Ok(record_path(&feature.folder))
}

/// The review file, when there is one. One that does not parse is refused, never overwritten: it
/// may hold the human's comments.
fn existing(place: &Place) -> Result<Option<Review>, ActionError> {
    let Ok(text) = fs::read_to_string(place.root.join(PR_REVIEW_PATH)) else {
        return Ok(None);
    };
    review::parse(&text).map(Some).map_err(|error| {
        ActionError::Refused(format!(
            "{PR_REVIEW_PATH} does not parse: {error}: fix it, or delete it"
        ))
    })
}

/// The review file's text when its review is pending, read for an edit.
fn pending_text(place: &Place) -> Result<String, ActionError> {
    let text = fs::read_to_string(place.root.join(PR_REVIEW_PATH))
        .map_err(|_| ActionError::Refused("the report has no pending review".to_string()))?;
    match review::parse(&text) {
        Ok(parsed) if parsed.verdict == Verdict::Pending => Ok(text),
        Ok(_) => Err(sent()),
        Err(error) => Err(ActionError::Refused(format!(
            "{PR_REVIEW_PATH} does not parse: {error}"
        ))),
    }
}

fn sent() -> ActionError {
    ActionError::Refused(
        "your comments were sent: the agent has not carried them out yet".to_string(),
    )
}

/// Adds a comment to the pending review of the report, on lines of its committed record or on the
/// whole of it. A pending review of an older record is refused. Commits nothing.
pub fn comment(
    git: &crate::git::Git,
    place: &Place,
    feature: &Feature,
    lines: Option<(usize, usize)>,
    text: &str,
) -> Result<Commented, ActionError> {
    plain(text)?;
    let record = reviewed_record(feature)?;
    let branch = feature.branch.as_deref().unwrap_or_default();
    let tip = git
        .tip(branch)
        .ok_or_else(|| ActionError::Refused(format!("{branch} has no commit")))?;
    let committed = git
        .read_file(tip, &record)?
        .and_then(|bytes| String::from_utf8(bytes).ok())
        .ok_or_else(|| ActionError::Refused(format!("{record} is not committed")))?;
    let (anchor, quote) = match lines {
        None => (Anchor::General, Vec::new()),
        Some((start, end)) => {
            let (heading, quote) = quoted(&committed, &record, start, end)?;
            (Anchor::Lines(start, end, heading), quote)
        }
    };
    let existing = existing(place)?;
    if existing
        .as_ref()
        .is_some_and(|r| r.verdict == Verdict::ChangesRequested)
    {
        return Err(sent());
    }
    // Comments on an older report keep their place: they are refused a neighbour, never replaced
    // without a word. The human removes them, or sends them, which is refused the same way.
    if existing
        .as_ref()
        .is_some_and(|r| !fresh(git, r, &record, tip, committed.as_bytes()))
    {
        return Err(ActionError::Refused(format!(
            "{PR_REVIEW_PATH} comments on an older report: remove those comments, then comment again"
        )));
    }
    let mut review = existing.unwrap_or_else(|| Review {
        verdict: Verdict::Pending,
        commit: tip.to_hex_with_len(7).to_string(),
        summary: None,
        comments: Vec::new(),
    });
    let number = review.comments.len() as u32 + 1;
    review.comments.push(Comment {
        number,
        anchor: anchor.clone(),
        quote,
        text: text.trim().to_string(),
        line: 0,
    });
    fs::write(
        place.root.join(PR_REVIEW_PATH),
        review::render(&review, &title(&committed)),
    )?;
    Ok(Commented {
        number,
        review: PR_REVIEW_PATH.to_string(),
        anchor,
        replaced: false,
    })
}

/// Replaces the text of a pending comment. Commits nothing.
pub fn edit(place: &Place, number: u32, text: &str) -> Result<(), ActionError> {
    plain(text)?;
    let edited = review::edit_comment(&pending_text(place)?, number, text)
        .map_err(|error| ActionError::Refused(error.to_string()))?;
    fs::write(place.root.join(PR_REVIEW_PATH), edited)?;
    Ok(())
}

/// Removes a pending comment; the review file goes with its last comment. Commits nothing.
pub fn remove(place: &Place, number: u32) -> Result<(), ActionError> {
    let path = place.root.join(PR_REVIEW_PATH);
    match review::remove_comment(&pending_text(place)?, number)
        .map_err(|error| ActionError::Refused(error.to_string()))?
    {
        Some(edited) => fs::write(path, edited)?,
        None => fs::remove_file(path)?,
    }
    Ok(())
}

/// Sends the pending review: its verdict becomes changes requested, which names the comments pass
/// as the next step. It needs a comment, on the report as it is committed.
pub fn request_changes(
    git: &crate::git::Git,
    place: &Place,
    feature: &Feature,
    summary: Option<&str>,
) -> Result<Change, ActionError> {
    let record = reviewed_record(feature)?;
    let Some(mut review) =
        existing(place)?.filter(|r| r.verdict == Verdict::Pending && !r.comments.is_empty())
    else {
        return Err(ActionError::Refused(
            "a request for changes needs at least one comment".to_string(),
        ));
    };
    let current = git.head().is_some_and(|head| {
        git.read_file(head, &record)
            .ok()
            .flatten()
            .is_some_and(|committed| fresh(git, &review, &record, head, &committed))
    });
    if !current {
        return Err(ActionError::Refused(format!(
            "{PR_REVIEW_PATH} comments on an older report: remove those comments, then comment again"
        )));
    }
    review.verdict = Verdict::ChangesRequested;
    review.summary = summary.map(String::from).or(review.summary);
    let heading = fs::read_to_string(place.root.join(&record)).unwrap_or_default();
    fs::write(
        place.root.join(PR_REVIEW_PATH),
        review::render(&review, &title(&heading)),
    )?;
    Ok(Change {
        paths: vec![PR_REVIEW_PATH.to_string()],
        subject: format!("review({}): request changes", feature.slug),
        body: summary.map(String::from),
    })
}
