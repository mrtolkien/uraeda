//! The page of a pull request's report, its record: the same comments and script as a spec's
//! review, with one verdict, sending the comments. The comments go in `specs/pr-review.md`, and
//! nothing is saved once the pull request is not open.
//!
//! - `GET  /{repo}/{folder}/review/record`
//! - `POST .../review/record/comment`: `{ lines: [start, end] | null, text, version }` adds a
//!   comment, `{ number, text, previous, version }` replaces one, an empty text removes it.
//! - `POST .../review/record/verdict`: `{ verdict: "request-changes", summary, version }`.

use std::sync::Arc;

use axum::Json;
use axum::extract::{Path as Address, State};
use axum::http::StatusCode;
use axum::response::{Html, IntoResponse, Response};
use serde::Deserialize;
use serde_json::{Value, json};
use uraeda_core::actions::review::report;
use uraeda_core::files::review as file;
use uraeda_core::git::Git;
use uraeda_core::workspace::record_path;

use super::routes::version_of;
use super::view;
use crate::round::routes::{Failure, NEXT, on, place, write};
use crate::waiting::{self, Located};
use crate::{Shared, html};

type Feature = Address<(String, String)>;

/// The record's text on disk, for a finished feature only.
fn record_text(located: &Located) -> Result<String, Failure> {
    let gone = || {
        Failure(
            StatusCode::NOT_FOUND,
            "This feature has no report: its pull request was not made yet.".into(),
        )
    };
    if !located.feature.is_finished() {
        return Err(gone());
    }
    std::fs::read_to_string(located.root.join(record_path(&located.feature.folder)))
        .map_err(|_| gone())
}

/// The review file's comments, pending or sent.
fn comments(located: &Located) -> Vec<file::Comment> {
    located
        .feature
        .pr_review
        .as_deref()
        .and_then(|text| file::parse(text).ok())
        .map(|review| review.comments)
        .unwrap_or_default()
}

/// The comments on disk now, which the feature's read may predate by a write.
fn pending(located: &Located) -> Vec<file::Comment> {
    std::fs::read_to_string(located.root.join(report::PR_REVIEW_PATH))
        .ok()
        .and_then(|text| file::parse(&text).ok())
        .filter(|r| r.verdict == file::Verdict::Pending)
        .map(|r| r.comments)
        .unwrap_or_default()
}

/// Refuses a write on a pull request that is not open, or on a report that changed since the page
/// was drawn.
fn writable(located: &Located, version: &str) -> Result<(), Failure> {
    if !report::is_open(&located.feature) {
        return Err(Failure(
            StatusCode::CONFLICT,
            "This pull request is not open: nothing was saved.".into(),
        ));
    }
    if version_of(&record_text(located)?) != version {
        return Err(Failure(
            StatusCode::CONFLICT,
            "This report changed since you opened it: nothing was saved. Reload to see it.".into(),
        ));
    }
    Ok(())
}

/// `GET .../review/record`.
pub async fn page(State(shared): State<Arc<Shared>>, Address((repo, folder)): Feature) -> Response {
    let key = shared.files_key.clone();
    let drawn = on(&shared, repo, folder, move |located| {
        let text = record_text(&located)?;
        let path = record_path(&located.feature.folder);
        let name = waiting::readable(&located.feature.slug);
        let open = located.feature.pull_request.clone();
        let ready = report::is_open(&located.feature);
        let sent = located.feature.pr_review_asks_changes();
        let note = match (ready, sent) {
            (false, _) => Some("Nothing can be saved: this pull request is not open."),
            (true, true) => Some(
                "Your comments were sent. The agent carries them out, then this page takes \
                 comments again.",
            ),
            _ => None,
        };
        let draw = |markdown: &str| crate::render::draw(markdown, &path, "../", &key);
        let main = view::main(&view::Page {
            text: &text,
            name: &name,
            file: "record",
            waiting: note.is_none(),
            since: None,
            comments: &comments(&located),
            version: &version_of(&text),
            draw: &draw,
            pull_request: open.as_ref().map(|p| (p.number, p.url.as_str())),
            note,
        });
        Ok(html::page_at(
            "../../../",
            &format!("{name}: pull request"),
            &main,
        ))
    })
    .await;
    match drawn {
        Ok(page) => Html(page).into_response(),
        Err(failure) => failure.page("../../../"),
    }
}

#[derive(Deserialize)]
pub struct Commented {
    #[serde(default)]
    lines: Option<(usize, usize)>,
    #[serde(default)]
    number: Option<u32>,
    #[serde(default)]
    text: String,
    /// The comment's text as the page read it, for an edit or a removal.
    #[serde(default)]
    previous: String,
    version: String,
}

/// `POST .../review/record/comment`.
pub async fn comment(
    State(shared): State<Arc<Shared>>,
    Address((repo, folder)): Feature,
    Json(body): Json<Commented>,
) -> Result<Json<Value>, Failure> {
    write(&shared, repo, folder, move |located| {
        writable(&located, &body.version)?;
        let place = place(&located);
        let text = body.text.trim();
        if let Some(number) = body.number {
            let current = pending(&located)
                .into_iter()
                .find(|c| c.number == number)
                .map(|c| c.text);
            if current.as_deref().map(str::trim) != Some(body.previous.trim()) {
                return Err(Failure(
                    StatusCode::CONFLICT,
                    "This comment changed since you opened the page: nothing was saved. Reload \
                     to see it."
                        .into(),
                ));
            }
        }
        match body.number {
            Some(number) if text.is_empty() => report::remove(&place, number)?,
            Some(number) => report::edit(&place, number, text)?,
            None if text.is_empty() => {}
            None => {
                let git = Git::open(&located.root)
                    .map_err(|e| Failure(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
                report::comment(&git, &place, &located.feature, body.lines, text)?;
            }
        }
        Ok(Json(
            json!({ "comments": view::comments_json(&pending(&located)) }),
        ))
    })
    .await
}

#[derive(Deserialize)]
pub struct Verdict {
    verdict: String,
    #[serde(default)]
    summary: String,
    version: String,
}

/// `POST .../review/record/verdict`.
pub async fn verdict(
    State(shared): State<Arc<Shared>>,
    Address((repo, folder)): Feature,
    Json(body): Json<Verdict>,
) -> Result<Json<Value>, Failure> {
    write(&shared, repo, folder, move |located| {
        writable(&located, &body.version)?;
        if body.verdict != "request-changes" {
            return Err(Failure(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Send your comments: there is nothing to approve here.".into(),
            ));
        }
        if pending(&located).is_empty() {
            return Err(Failure(
                StatusCode::UNPROCESSABLE_ENTITY,
                "Say what to change first: add a comment on a passage, or on the whole report."
                    .into(),
            ));
        }
        let git = Git::open(&located.root)
            .map_err(|e| Failure(StatusCode::INTERNAL_SERVER_ERROR, e.to_string()))?;
        let summary = Some(body.summary.trim()).filter(|s| !s.is_empty());
        report::request_changes(&git, &place(&located), &located.feature, summary)?;
        Ok(())
    })
    .await?;
    Ok(Json(json!({ "next": NEXT })))
}
