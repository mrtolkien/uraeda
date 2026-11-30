//! What waits on the human: the latest round of questions, the views, the spec, and the plan whose
//! status is `awaiting-human`, in the checked-out worktrees of every served repository. It reads files with
//! gix and never runs git.

use std::path::{Path, PathBuf};

use uraeda_core::git::Git;
use uraeda_core::steps::StepName;
use uraeda_core::workspace::{Feature, FileKind, Kind, Workspace};

use crate::config::Settings;
use crate::html::escape;

/// What a human is asked for.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Ask {
    /// Questions to answer, round `N`.
    Round(u32),
    /// The views of a UI iteration, to look at: the page only shows them.
    Views,
    Spec,
    Plan,
    /// The report of this open pull request, to review.
    PullRequest(u32),
}

impl Ask {
    /// In plain words, as the home page says it.
    pub fn words(self) -> String {
        match self {
            Ask::Round(n) => format!("Questions, round {n}"),
            Ask::Views => "Views to look at".into(),
            Ask::Spec => "Spec to review".into(),
            Ask::Plan => "Plan to review".into(),
            Ask::PullRequest(_) => "Pull request to review".into(),
        }
    }
}

/// One thing that waits.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Item {
    /// `2026-10-10-recurring-tasks`.
    pub folder: String,
    /// `recurring-tasks`.
    pub slug: String,
    pub kind: Kind,
    /// The absolute path of the worktree the feature is checked out in.
    pub worktree: PathBuf,
    /// The file's name, `clarifications-01.md`.
    pub file: String,
    pub ask: Ask,
    /// What is asked, the first line of the file's `> [!IMPORTANT]` block.
    pub waiting_line: Option<String>,
    /// The page's address from the home page: `{repo}/{folder}/round`, or
    /// `{repo}/{folder}/review/spec.md`, or `.../review/views.md` for the views.
    pub address: String,
}

/// What waits in one repository.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Repository {
    /// The main checkout's folder name, made unique and safe for an address.
    pub name: String,
    pub path: PathBuf,
    pub items: Vec<Item>,
    /// Why this repository could not be read, in one line.
    pub problem: Option<String>,
}

/// What waits, across the settings' repositories, in their order.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Waiting {
    pub repositories: Vec<Repository>,
}

impl Waiting {
    pub fn is_empty(&self) -> bool {
        self.repositories.iter().all(|r| r.items.is_empty())
    }
}

/// The repositories with their names: a folder's name, kept to letters, digits, `-`, `_`, and `.`,
/// and numbered when two share one.
pub fn repository_names(settings: &Settings) -> Vec<(String, PathBuf)> {
    let mut out: Vec<(String, PathBuf)> = Vec::new();
    for path in &settings.repositories {
        let base: String = path
            .file_name()
            .and_then(|n| n.to_str())
            .unwrap_or("repository")
            .chars()
            .map(|c| {
                if c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.') {
                    c
                } else {
                    '-'
                }
            })
            .collect();
        let base = if base.is_empty() || base.starts_with('.') {
            "repository".to_string()
        } else {
            base
        };
        let mut name = base.clone();
        let mut n = 2;
        while out.iter().any(|(taken, _)| *taken == name) {
            name = format!("{base}-{n}");
            n += 1;
        }
        out.push((name, path.clone()));
    }
    out
}

/// What waits now. Blocks on disk: call it from a blocking thread.
pub fn read(settings: &Settings) -> Waiting {
    let repositories = repository_names(settings)
        .into_iter()
        .map(|(name, path)| match read_repository(&name, &path) {
            Ok(items) => Repository {
                name,
                path,
                items,
                problem: None,
            },
            Err(problem) => Repository {
                name,
                path,
                items: Vec::new(),
                problem: Some(problem),
            },
        })
        .collect();
    Waiting { repositories }
}

/// How long the pull requests read from `gh` stay as they were.
const PULL_REQUESTS_KEPT: std::time::Duration = std::time::Duration::from_secs(30);

/// Reads the repository's pull requests again with `gh` when the last read is older than 30
/// seconds: every read of a feature applies the latest ones.
fn refresh_pull_requests(main: &Path) {
    static LAST: std::sync::OnceLock<
        std::sync::Mutex<std::collections::HashMap<PathBuf, std::time::Instant>>,
    > = std::sync::OnceLock::new();
    let mut last = LAST
        .get_or_init(Default::default)
        .lock()
        .unwrap_or_else(std::sync::PoisonError::into_inner);
    if last
        .get(main)
        .is_some_and(|at| at.elapsed() < PULL_REQUESTS_KEPT)
    {
        return;
    }
    last.insert(main.to_path_buf(), std::time::Instant::now());
    drop(last);
    uraeda_core::pulls::refresh(main);
}

fn read_repository(name: &str, path: &Path) -> Result<Vec<Item>, String> {
    let git = Git::open(path).map_err(|e| e.to_string())?;
    refresh_pull_requests(&git.main_root());
    let workspace = Workspace::read(&git).map_err(|e| e.to_string())?;
    let main = git.main_root();
    let mut items: Vec<Item> = workspace
        .features
        .iter()
        .flat_map(|feature| items_of(name, &main, feature))
        .collect();
    items.sort_by(|a, b| a.folder.cmp(&b.folder));
    Ok(items)
}

fn items_of(repo: &str, main: &Path, feature: &Feature) -> Vec<Item> {
    let Some(worktree) = feature.worktree.as_deref() else {
        return Vec::new();
    };
    let worktree = main.join(worktree);
    let latest_round = feature
        .files
        .iter()
        .filter(|f| f.kind == FileKind::Clarifications)
        .filter_map(|f| f.round)
        .max();
    if let Some(item) = pull_request_item(repo, feature, &worktree) {
        return vec![item];
    }
    // The core decides whose turn it is: a file marked as waiting before its agent's commit is
    // still the agent's.
    if feature.step.name != StepName::HumanGate {
        return Vec::new();
    }
    let mut items = Vec::new();
    for file in &feature.files {
        if file.status.as_deref() != Some("awaiting-human") {
            continue;
        }
        let (ask, address) = match file.kind {
            FileKind::Clarifications => match file.round {
                Some(n) if Some(n) == latest_round => {
                    (Ask::Round(n), format!("{repo}/{}/round", feature.folder))
                }
                _ => continue,
            },
            FileKind::Views => (
                Ask::Views,
                format!("{repo}/{}/review/{}", feature.folder, file.name),
            ),
            FileKind::Spec => (
                Ask::Spec,
                format!("{repo}/{}/review/{}", feature.folder, file.name),
            ),
            FileKind::Plan => (
                Ask::Plan,
                format!("{repo}/{}/review/{}", feature.folder, file.name),
            ),
            _ => continue,
        };
        items.push(Item {
            folder: feature.folder.clone(),
            slug: feature.slug.clone(),
            kind: feature.kind,
            worktree: worktree.clone(),
            file: file.name.clone(),
            ask,
            waiting_line: file.waiting_line.clone(),
            address,
        });
    }
    items
}

/// The report of a finished feature whose pull request is open, to review: the mode shows only
/// while the pull request is open, and not once the human sent their comments, which are the
/// agent's turn.
fn pull_request_item(repo: &str, feature: &Feature, worktree: &Path) -> Option<Item> {
    let pull_request = feature.pull_request.as_ref()?;
    let shown = matches!(
        feature.step.name,
        StepName::PullRequest | StepName::Push | StepName::CatchUp
    );
    if !feature.is_finished() || !shown || feature.pr_review_asks_changes() {
        return None;
    }
    Some(Item {
        folder: feature.folder.clone(),
        slug: feature.slug.clone(),
        kind: feature.kind,
        worktree: worktree.to_path_buf(),
        file: format!("{}.md", feature.folder),
        ask: Ask::PullRequest(pull_request.number),
        waiting_line: Some(format!(
            "Pull request #{} is ready, about 10 minutes.",
            pull_request.number
        )),
        address: format!("{repo}/{}/review/record", feature.folder),
    })
}

/// A feature a page is about, read now.
#[derive(Clone, Debug)]
pub struct Located {
    /// The worktree the feature is checked out in, absolute: where its files are read and written.
    pub root: PathBuf,
    /// The repository's main checkout.
    pub main: PathBuf,
    pub feature: Feature,
}

#[derive(Debug, thiserror::Error)]
pub enum LocateError {
    /// No such repository, or no such feature checked out.
    #[error("not found")]
    NotFound,
    #[error("{0}")]
    Read(String),
}

/// Reads the pull requests of the repository named `repo` again, when the last read is older than
/// 30 seconds. It may wait on `gh`: call it from a blocking thread, holding no lock.
pub fn refresh_for(settings: &Settings, repo: &str) {
    if let Some((_, path)) = repository_names(settings)
        .into_iter()
        .find(|(name, _)| name == repo)
        && let Ok(git) = Git::open(&path)
    {
        refresh_pull_requests(&git.main_root());
    }
}

/// The feature `folder` of the repository named `repo`, as checked out in a worktree. Blocks on
/// disk.
pub fn locate(settings: &Settings, repo: &str, folder: &str) -> Result<Located, LocateError> {
    let (_, path) = repository_names(settings)
        .into_iter()
        .find(|(name, _)| name == repo)
        .ok_or(LocateError::NotFound)?;
    if folder.is_empty() || folder.contains(['/', '\\']) || folder.starts_with('.') {
        return Err(LocateError::NotFound);
    }
    let git = Git::open(&path).map_err(|e| LocateError::Read(e.to_string()))?;
    let workspace =
        Workspace::read_folder(&git, folder).map_err(|e| LocateError::Read(e.to_string()))?;
    let main = git.main_root();
    let feature = workspace
        .features
        .into_iter()
        .find(|f| f.folder == folder && f.worktree.is_some())
        .ok_or(LocateError::NotFound)?;
    let root = main.join(feature.worktree.as_deref().unwrap_or("."));
    Ok(Located {
        root,
        main,
        feature,
    })
}

/// `recurring-tasks` as "Recurring tasks".
pub fn readable(slug: &str) -> String {
    let text = slug.replace(['-', '_'], " ");
    let mut chars = text.chars();
    match chars.next() {
        Some(first) => first.to_uppercase().chain(chars).collect(),
        None => String::new(),
    }
}

/// An `obsidian://` link opening a file of the vault named `vault`.
pub fn obsidian(vault: &str, path: &str) -> String {
    format!(
        "obsidian://open?vault={}&file={}",
        encode(vault),
        encode(path)
    )
}

/// Text in a link's query: every byte but letters, digits, and `-_.~` written as `%XX`.
fn encode(text: &str) -> String {
    text.bytes()
        .map(|b| match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                (b as char).to_string()
            }
            _ => format!("%{b:02X}"),
        })
        .collect()
}

/// The home page's body. With the vault's name, each card links its file in Obsidian, and each
/// repository its board of proposals.
pub fn render(waiting: &Waiting, vault: Option<&str>) -> String {
    let mut out = String::from(
        "<main class=\"home\"><header class=\"home-head\"><h1>What waits on you</h1>\
         <a class=\"button refresh\" href=\"./\"><svg viewBox=\"0 0 24 24\" width=\"18\" \
         height=\"18\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"2\" \
         stroke-linecap=\"round\" stroke-linejoin=\"round\" aria-hidden=\"true\">\
         <path d=\"M21 12a9 9 0 1 1-2.64-6.36\"/><path d=\"M21 3v6h-6\"/></svg>Refresh</a></header>",
    );
    if waiting.is_empty() && waiting.repositories.iter().all(|r| r.problem.is_none()) {
        out.push_str(
            "<p class=\"waiting-empty\">Nothing waits on you.</p>\
             <p class=\"muted\">New questions and specs to review appear here.</p>",
        );
    }
    // A repository with nothing waiting and nothing wrong takes no place on the page.
    let shown: Vec<&Repository> = waiting
        .repositories
        .iter()
        .filter(|r| !r.items.is_empty() || r.problem.is_some())
        .collect();
    let grouped = shown.len() > 1;
    for repository in shown {
        if grouped {
            out.push_str(&format!(
                "<section class=\"waiting-repo\"><h2>{}</h2>",
                escape(&repository.name)
            ));
        }
        if let Some(problem) = &repository.problem {
            out.push_str(&format!(
                "<p class=\"waiting-problem\">This repository could not be read: {}</p>",
                escape(problem)
            ));
        }
        if !repository.items.is_empty() {
            out.push_str("<ul class=\"waiting-list\">");
            for item in &repository.items {
                out.push_str(&card(item, &repository.name, vault));
            }
            out.push_str("</ul>");
        }
        if grouped {
            out.push_str("</section>");
        }
    }
    if let Some(vault) = vault {
        let boards: Vec<String> = waiting
            .repositories
            .iter()
            .map(|r| {
                let path = format!("projects/{}/Board.base", r.name);
                format!(
                    "<a href=\"{}\">{}</a>",
                    escape(&obsidian(vault, &path)),
                    escape(&r.name)
                )
            })
            .collect();
        out.push_str(&format!(
            "<p class=\"waiting-boards small\">Proposals, in Obsidian: {}</p>",
            boards.join(", ")
        ));
    }
    out.push_str("</main>");
    out
}

fn card(item: &Item, repo: &str, vault: Option<&str>) -> String {
    let line = item
        .waiting_line
        .as_deref()
        .map(|l| format!("<span class=\"waiting-line\">{}</span>", escape(l)))
        .unwrap_or_default();
    let open = vault
        .filter(|_| !matches!(item.ask, Ask::PullRequest(_)))
        .map(|vault| {
            let path = format!("projects/{repo}/specs/{}/{}", item.folder, item.file);
            format!(
                "<a class=\"waiting-obsidian small\" href=\"{}\">Open in Obsidian</a>",
                escape(&obsidian(vault, &path))
            )
        })
        .unwrap_or_default();
    format!(
        "<li><a class=\"waiting-card\" href=\"{}\">\
         <span class=\"waiting-name\">{}</span>\
         <span class=\"waiting-ask\">{}</span>{line}</a>{open}</li>",
        escape(&item.address),
        escape(&readable(&item.slug)),
        escape(&item.ask.words()),
    )
}
