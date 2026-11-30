//! The page of an open pull request's report: listed while the pull request is open, comments and
//! a send that land in `specs/pr-review.md` and commit nothing, and nothing saved once it is not
//! open.

mod support;

use std::fs;

use support::Server;
use support::repo::{FOLDER, Fixture, fixture, git, settings};
use uraeda_core::pulls::{PullRequestState, PullRequestView, PullRequests};
use uraeda_serve::waiting::{self, Ask};

const RECORD: &str = "---\nkind: feature\nfinished: 2026-10-11\npull-request: https://github.com/o/r/pull/31\n---\n\n# Record: Recurring tasks\n\n> [!NOTE]\n>\n> The record of a merged feature, not instructions to follow.\n\n## What and why\n\nTasks repeat.\n\n## Behaviour\n\n- A weekly task comes back.\n";

/// A repository whose feature branch holds its record and no folder: a finished feature.
fn finished() -> Fixture {
    let f = fixture(&[]);
    git(
        &f.worktree,
        &["rm", "-r", "--quiet", &format!("specs/{FOLDER}")],
    );
    fs::create_dir_all(f.worktree.join("specs/done")).unwrap();
    fs::write(f.worktree.join(format!("specs/done/{FOLDER}.md")), RECORD).unwrap();
    git(&f.worktree, &["add", "."]);
    git(&f.worktree, &["commit", "--quiet", "-m", "finish: record"]);
    f
}

/// What `gh` says of the repository's pull requests: this feature's is open, or none is.
fn pull_request(f: &Fixture, state: Option<PullRequestState>) {
    let rows = state.map(|state| {
        (
            FOLDER.to_string(),
            PullRequestView {
                number: 31,
                url: "https://github.com/o/r/pull/31".to_string(),
                state,
                head: String::new(),
            },
        )
    });
    uraeda_core::pulls::remember(&f.main, PullRequests::open(rows));
}

fn head(f: &Fixture) -> String {
    let output = std::process::Command::new("git")
        .args(["rev-parse", "HEAD"])
        .current_dir(&f.worktree)
        .env("GIT_CONFIG_GLOBAL", "/dev/null")
        .output()
        .unwrap();
    String::from_utf8(output.stdout).unwrap().trim().to_string()
}

fn base() -> String {
    format!("/todo/{FOLDER}/review/record")
}

fn send(server: &Server, path: &str, body: &str) -> ureq::http::Response<ureq::Body> {
    send_on(server, RECORD, path, body)
}

/// A write of the page drawn on `record`.
fn send_on(
    server: &Server,
    record: &str,
    path: &str,
    body: &str,
) -> ureq::http::Response<ureq::Body> {
    let version = uraeda_serve::review::routes::version_of(record);
    let body = body.replacen('{', &format!("{{\"version\":\"{version}\","), 1);
    server.write(path, &body)
}

fn review(f: &Fixture) -> Option<String> {
    fs::read_to_string(f.worktree.join("specs/pr-review.md")).ok()
}

#[test]
fn an_open_pull_request_is_listed_to_review_and_a_closed_one_is_not() {
    let f = finished();
    let settings = settings(&f);
    pull_request(&f, Some(PullRequestState::Open));
    let waiting = waiting::read(&settings);
    let item = &waiting.repositories[0].items[0];
    assert_eq!(item.ask, Ask::PullRequest(31));
    assert_eq!(item.address, format!("todo/{FOLDER}/review/record"));

    pull_request(&f, None);
    assert!(waiting::read(&settings).repositories[0].items.is_empty());
}

#[test]
fn the_page_sends_comments_and_commits_nothing() {
    let f = finished();
    pull_request(&f, Some(PullRequestState::Open));
    let before = head(&f);
    let server = Server::with(settings(&f));
    let page = server.get(&base()).into_body().read_to_string().unwrap();
    assert!(page.contains("Send the comments to the agent"), "{page}");
    assert!(!page.contains("Approve"), "{page}");

    let line = RECORD
        .lines()
        .position(|l| l.starts_with("- A weekly task"))
        .unwrap()
        + 1;
    let none = send(
        &server,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":""}"#,
    );
    assert_eq!(none.status(), 200);
    let refused = send(
        &server,
        &format!("{}/verdict", base()),
        r#"{"verdict":"request-changes"}"#,
    );
    assert_eq!(refused.status(), 422);
    assert_eq!(review(&f), None);

    let body = format!(r#"{{"lines":[{line},{line}],"text":"Say which day."}}"#);
    let commented = send(&server, &format!("{}/comment", base()), &body);
    assert_eq!(commented.status(), 200);
    let text = review(&f).unwrap();
    assert!(text.contains("verdict: pending"), "{text}");
    assert!(text.contains("A weekly task comes back."), "{text}");
    assert!(text.contains("Say which day."), "{text}");

    let sent = send(
        &server,
        &format!("{}/verdict", base()),
        r#"{"verdict":"request-changes"}"#,
    );
    assert_eq!(sent.status(), 200);
    assert!(review(&f).unwrap().contains("verdict: changes-requested"));
    assert_eq!(head(&f), before, "nothing is committed");
    // The sent review is the comments pass's, which commits it first.
    let git = uraeda_core::git::Git::open(&f.main).unwrap();
    let workspace = uraeda_core::workspace::Workspace::read(&git).unwrap();
    let step = &workspace.feature(FOLDER).unwrap().step;
    assert_eq!(step.name, uraeda_core::steps::StepName::PullRequestChanges);
    assert!(step.commit_first);
    // The comments are the agent's turn now: the card is gone, and the page takes no more.
    assert!(
        waiting::read(&settings(&f)).repositories[0]
            .items
            .is_empty()
    );
    let more = send(
        &server,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"More."}"#,
    );
    assert_eq!(more.status(), 422);
}

#[test]
fn nothing_is_saved_once_the_pull_request_is_not_open() {
    let f = finished();
    pull_request(&f, None);
    let server = Server::with(settings(&f));
    let page = server.get(&base()).into_body().read_to_string().unwrap();
    assert!(page.contains("Nothing can be saved"), "{page}");
    assert!(!page.contains("Send the comments"), "{page}");
    let refused = send(
        &server,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"Hi."}"#,
    );
    assert_eq!(refused.status(), 409);
    assert_eq!(review(&f), None);
}

#[test]
fn comments_on_an_older_report_are_kept_and_the_new_one_is_refused() {
    let f = finished();
    pull_request(&f, Some(PullRequestState::Open));
    let server = Server::with(settings(&f));
    let first = send(
        &server,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"First."}"#,
    );
    assert_eq!(first.status(), 200);

    // The comments pass changes the report while the review waits.
    let changed = RECORD.replace("A weekly task comes back.", "A weekly task returns.");
    fs::write(f.worktree.join(format!("specs/done/{FOLDER}.md")), &changed).unwrap();
    git(&f.worktree, &["commit", "--quiet", "-am", "fix: wording"]);

    let second = send_on(
        &server,
        &changed,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"Second."}"#,
    );
    assert_eq!(second.status(), 422);
    let text = review(&f).unwrap();
    assert!(
        text.contains("First.") && !text.contains("Second."),
        "{text}"
    );
    let sent = send_on(
        &server,
        &changed,
        &format!("{}/verdict", base()),
        r#"{"verdict":"request-changes"}"#,
    );
    assert_eq!(sent.status(), 422);
}

#[test]
fn a_page_drawn_on_another_report_or_a_draft_pull_request_saves_nothing() {
    let f = finished();
    pull_request(&f, Some(PullRequestState::Open));
    let server = Server::with(settings(&f));
    let stale = send_on(
        &server,
        "an older report",
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"Hi."}"#,
    );
    assert_eq!(stale.status(), 409);

    pull_request(&f, Some(PullRequestState::Draft));
    let draft = send(
        &server,
        &format!("{}/comment", base()),
        r#"{"lines":null,"text":"Hi."}"#,
    );
    assert_eq!(draft.status(), 409);
    assert_eq!(review(&f), None);
}

#[test]
fn a_comment_is_edited_and_removed_on_its_page() {
    let f = finished();
    pull_request(&f, Some(PullRequestState::Open));
    let server = Server::with(settings(&f));
    let path = format!("{}/comment", base());
    send(&server, &path, r#"{"lines":null,"text":"First."}"#);
    let edited = send(
        &server,
        &path,
        r#"{"number":1,"previous":"First.","text":"Better."}"#,
    );
    assert_eq!(edited.status(), 200);
    assert!(review(&f).unwrap().contains("Better."));
    let removed = send(
        &server,
        &path,
        r#"{"number":1,"previous":"Better.","text":""}"#,
    );
    assert_eq!(removed.status(), 200);
    assert_eq!(review(&f), None, "the file goes with its last comment");
}
