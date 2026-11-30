//! The skill's tables of steps, as a function of a feature's files.

use serde::Serialize;

use crate::files::items::TaskItem;
use crate::files::plan;
use crate::workspace::{Feature, FileKind, Kind, first_file};

mod discovery;

use discovery::{latest_discovery, lost_round};

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum StepName {
    HumanGate,
    /// The proposal is not committed: commit it alone, first on its branch.
    Proposal,
    /// A round asked in a session and lost: its discovery file, and neither its questions' file
    /// nor a spec of it. Ask it again, or write it as a file.
    LostRound,
    Discovery,
    /// A feature with UI work, its round answered or none asked, and no `views.md` yet: draw the
    /// first draft of the views, then stop at the gate it opens.
    UiIteration,
    Spec,
    SpecRevision,
    Plan,
    PlanRevision,
    Implementation,
    FinalReview,
    PullRequestChanges,
    /// An open pull request lacks the branch's latest commits: push them.
    Push,
    /// An open pull request's branch lacks changes of the default branch: catch it up with them.
    CatchUp,
    PullRequest,
    /// Past its last task, while `gh` cannot tell its pull request's state.
    PullRequestUnknown,
    /// Write the record, or open the pull request or mark it ready, after the final review.
    Finish,
    /// A change's agent: investigate, ask, fix, and open the pull request.
    Change,
    /// Merged into the default branch.
    Done,
    None,
}

impl StepName {
    pub fn as_str(&self) -> &'static str {
        match self {
            StepName::HumanGate => "human-gate",
            StepName::Proposal => "proposal",
            StepName::LostRound => "lost-round",
            StepName::Discovery => "discovery",
            StepName::UiIteration => "ui-iteration",
            StepName::Spec => "spec",
            StepName::SpecRevision => "spec-revision",
            StepName::Plan => "plan",
            StepName::PlanRevision => "plan-revision",
            StepName::Implementation => "implementation",
            StepName::FinalReview => "final-review",
            StepName::PullRequestChanges => "pull-request-changes",
            StepName::Push => "push",
            StepName::CatchUp => "catch-up",
            StepName::PullRequest => "pull-request",
            StepName::PullRequestUnknown => "pull-request-unknown",
            StepName::Finish => "finish",
            StepName::Change => "change",
            StepName::Done => "done",
            StepName::None => "none",
        }
    }

    /// The step of this name, as `as_str` writes it: none for a name no step has.
    pub fn parse(name: &str) -> Option<StepName> {
        StepName::ALL.into_iter().find(|step| step.as_str() == name)
    }

    /// Every step, in the enum's order.
    const ALL: [StepName; 20] = [
        StepName::HumanGate,
        StepName::Proposal,
        StepName::LostRound,
        StepName::Discovery,
        StepName::UiIteration,
        StepName::Spec,
        StepName::SpecRevision,
        StepName::Plan,
        StepName::PlanRevision,
        StepName::Implementation,
        StepName::FinalReview,
        StepName::PullRequestChanges,
        StepName::Push,
        StepName::CatchUp,
        StepName::PullRequest,
        StepName::PullRequestUnknown,
        StepName::Finish,
        StepName::Change,
        StepName::Done,
        StepName::None,
    ];
}

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum WaitsOn {
    Human,
    Agent,
    /// Nothing is left to do: the feature is merged.
    Nobody,
}

/// The state of a branch's pull request.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum PullRequest {
    /// Open and ready for review: its head holds the branch's latest commit.
    Open,
    /// Open, its head lacking the branch's latest commit.
    Unpushed,
    /// Open, ready or unpushed, its branch lacking changes of the default branch beyond its own
    /// files, as [`crate::behind`] decides.
    Behind,
    /// Open as a draft: the final review is done, and the feature is being finished.
    Draft,
    ChangesRequested,
    #[serde(rename = "none")]
    NoPullRequest,
    Unknown,
}

/// What a feature waits for next.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "kebab-case")]
pub struct Step {
    pub name: StepName,
    pub waits_on: WaitsOn,
    /// The skill file to follow, like `skills/uraeda/references/spec.md`.
    pub reference: Option<String>,
    /// The file waiting for the human, at a gate.
    pub file: Option<String>,
    /// The task `progress` names, as `Task N: title`, for implementation.
    pub task: Option<String>,
    /// Where the implementation is in the plan's tasks, for implementation.
    pub progress: Option<TaskProgress>,
    /// Whether the implementation is over: for a feature, every task of the plan is done, and it is
    /// past them, at its final review or after; for a change, it is past its gates, at its `change`
    /// step or after.
    pub implemented: bool,
    pub pull_request: Option<PullRequest>,
    /// The approved spec's `plan-review`, for the steps before the plan is approved: whether the
    /// plan waits for the human's review.
    pub plan_review: Option<bool>,
    /// The default branch's commit to catch up with, at `catch-up` only.
    pub catch_up: Option<CatchUp>,
    /// Whether the human's answers or review are on disk, uncommitted: the step commits them
    /// alone first, as the skill's "the human's work is committed first" says.
    pub commit_first: bool,
}

/// What a branch behind the default branch catches up with.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct CatchUp {
    /// The default branch's name, like `main`.
    pub branch: String,
    /// The full hash of the default branch's tip to catch up with.
    pub commit: String,
    /// That commit's subject line.
    pub subject: String,
}

/// The plan's progress during the implementation: the tasks done, and the first task left.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TaskProgress {
    /// The tasks whose boxes are all checked, at the branch's tip or on their task branch.
    pub done: u32,
    /// The number of tasks in the plan.
    pub total: u32,
    /// The first task done nowhere, else the first left unchecked at the tip: its title, as written
    /// after `## Task N:`.
    pub title: String,
}

impl Step {
    fn new(name: StepName, waits_on: WaitsOn) -> Step {
        Step {
            name,
            waits_on,
            reference: None,
            file: None,
            task: None,
            progress: None,
            implemented: false,
            pull_request: None,
            plan_review: None,
            catch_up: None,
            commit_first: false,
        }
    }

    fn gate(file: &str) -> Step {
        Step {
            file: Some(file.to_string()),
            ..Step::new(StepName::HumanGate, WaitsOn::Human)
        }
    }

    fn agent(name: StepName, reference: &str) -> Step {
        Step {
            reference: Some(format!("skills/uraeda/references/{reference}.md")),
            ..Step::new(name, WaitsOn::Agent)
        }
    }

    /// Commit the proposal alone, as starting a feature does; a gate while there is none.
    fn proposal(feature: &Feature) -> Step {
        if feature.file(FileKind::Proposal).is_none() {
            return Step::gate(first_file(feature.kind));
        }
        Step {
            reference: Some("skills/uraeda/references/projects.md#starting-a-feature".to_string()),
            ..Step::new(StepName::Proposal, WaitsOn::Agent)
        }
    }

    pub fn none() -> Step {
        Step::new(StepName::None, WaitsOn::Agent)
    }

    /// The step of a feature merged into the default branch.
    pub fn done() -> Step {
        Step {
            implemented: true,
            ..Step::new(StepName::Done, WaitsOn::Nobody)
        }
    }

    /// Whether the pull request's state decides this step.
    pub fn depends_on_pull_request(&self) -> bool {
        self.pull_request.is_some()
    }

    /// Its position in the workflow, from the proposal's gate, 0, to `none`, 15: a gate is placed
    /// by the file it waits on, and a change's agent step with the implementation.
    pub fn order(&self) -> u32 {
        match self.name {
            StepName::HumanGate => match self.file.as_deref().and_then(FileKind::of) {
                Some((FileKind::Views, _)) => 4,
                Some((FileKind::Spec, _)) => 6,
                Some((FileKind::Plan, _)) => 8,
                Some((FileKind::Clarifications, _)) => 2,
                _ => 0,
            },
            StepName::Proposal => 0,
            StepName::Discovery | StepName::LostRound => 1,
            StepName::UiIteration => 3,
            StepName::Spec | StepName::SpecRevision => 5,
            StepName::Plan | StepName::PlanRevision => 7,
            StepName::Implementation | StepName::Change => 9,
            StepName::FinalReview => 10,
            StepName::Finish => 11,
            StepName::PullRequestChanges => 12,
            StepName::Push
            | StepName::CatchUp
            | StepName::PullRequest
            | StepName::PullRequestUnknown => 13,
            StepName::Done => 14,
            StepName::None => 15,
        }
    }
}

/// The step of a feature or a change, from the skill's tables.
pub fn step(feature: &Feature, pull_request: PullRequest) -> Step {
    if !feature.problems.is_empty() {
        return Step::none();
    }
    if feature.is_finished() {
        return finished_step(feature, pull_request);
    }
    match feature.kind {
        Kind::Feature => feature_step(feature, pull_request),
        Kind::Change => change_step(feature, pull_request),
    }
}

/// A feature or change whose folder was replaced by its record: what is left of finishing, then the
/// pull request, whose changes its own step's reference handles.
fn finished_step(feature: &Feature, pull_request: PullRequest) -> Step {
    let changes = match feature.kind {
        Kind::Feature => "implementation",
        Kind::Change => "change",
    };
    let step = match pull_request {
        PullRequest::NoPullRequest | PullRequest::Draft => Step::agent(StepName::Finish, "finish"),
        PullRequest::ChangesRequested => Step::agent(StepName::PullRequestChanges, changes),
        // The human reviewed the report in `ura serve`, or by hand, and asked for changes.
        PullRequest::Open if feature.pr_review_asks_changes() => {
            Step::agent(StepName::PullRequestChanges, changes)
        }
        PullRequest::Open => Step::new(StepName::PullRequest, WaitsOn::Human),
        PullRequest::Unpushed => Step::agent(StepName::Push, changes),
        PullRequest::Behind => Step::agent(StepName::CatchUp, changes),
        PullRequest::Unknown => Step::agent(StepName::PullRequestUnknown, "finish"),
    };
    Step {
        implemented: true,
        pull_request: Some(pull_request),
        ..step
    }
}

fn feature_step(feature: &Feature, pull_request: PullRequest) -> Step {
    if !feature.proposal_committed {
        return Step::proposal(feature);
    }
    if let Some(gate) = waiting_gate(feature) {
        return gate;
    }
    if lost_round(feature) {
        return Step::agent(StepName::LostRound, "discovery");
    }
    let files = &feature.files;
    let latest = files
        .iter()
        .filter(|file| file.kind == FileKind::Clarifications)
        .max_by_key(|file| file.round);
    let discovery = latest_discovery(feature);
    let questions_round = latest.and_then(|file| file.round).unwrap_or(0);
    // A feature that is only a look asks no round: its latest discovery says `round: none`, with no
    // questions of that round.
    let look_only = discovery
        .as_ref()
        .filter(|found| found.no_round && found.round > questions_round);
    if latest.is_none() && look_only.is_none() {
        return Step::agent(StepName::Discovery, "discovery");
    }
    let round = look_only.map_or(questions_round, |found| found.round);
    let spec = feature.file(FileKind::Spec);
    let spec_status = spec.and_then(|file| file.status.as_deref());
    let spec_text = feature.text("spec.md");
    let spec_number = |key: &str| {
        spec_text.and_then(|text| crate::files::frontmatter::parse(text).ok()?.integer(key))
    };
    // A round answered to continue the implementation leaves the approved spec as it is, and still
    // does once the build it resumed checked its last step.
    let resumes = latest
        .and_then(|file| feature.text(&file.name))
        .and_then(|text| crate::files::frontmatter::parse(text).ok())
        .is_some_and(|front| front.text("resumes") == Some("implementation"))
        && planned(feature);
    let settled = look_only.is_some()
        || (latest.and_then(|file| file.status.as_deref()) == Some("answered") && !resumes);
    if settled && (spec.is_none() || spec_number("clarifications").unwrap_or(0) < i64::from(round))
    {
        // The first spec of a feature with UI work waits for its views, settled with the human.
        let views = spec.is_none()
            && discovery.is_some_and(|found| found.ui)
            && feature.file(FileKind::Views).is_none();
        return if views {
            Step::agent(StepName::UiIteration, "ui")
        } else {
            Step::agent(StepName::Spec, "spec")
        };
    }
    match spec_status {
        Some("changes-requested") => return Step::agent(StepName::SpecRevision, "spec"),
        Some("approved") => {}
        _ => return Step::none(),
    }
    // A spec without `plan-review` has `false`.
    let plan_review = spec_text
        .and_then(|text| crate::files::frontmatter::parse(text).ok())
        .and_then(|front| match front.get("plan-review") {
            Some(crate::files::frontmatter::Value::Bool(value)) => Some(*value),
            _ => None,
        })
        .unwrap_or(false);
    let before_the_plan = |name: StepName, reference: &str| Step {
        plan_review: Some(plan_review),
        ..Step::agent(name, reference)
    };
    let Some(plan_file) = feature.file(FileKind::Plan) else {
        return before_the_plan(StepName::Plan, "plan");
    };
    let plan_text = feature.text("plan.md").unwrap_or_default();
    let plan_revision = crate::files::frontmatter::parse(plan_text)
        .ok()
        .and_then(|front| front.integer("spec-revision"))
        .unwrap_or(0);
    if plan_revision < spec_number("revision").unwrap_or(1) {
        return before_the_plan(StepName::PlanRevision, "plan");
    }
    match plan_file.status.as_deref() {
        Some("changes-requested") => return before_the_plan(StepName::PlanRevision, "plan"),
        Some("approved" | "auto-approved") => {}
        _ => return Step::none(),
    }
    let tasks = plan::tasks(plan_text, &feature.path);
    let Some(unchecked) = tasks.iter().find(|task| !task.is_done()) else {
        return after_the_last_step(pull_request, StepName::FinalReview, "implementation");
    };
    // Done at the tip, or on its task branch before it is merged.
    let done = |task: &&TaskItem| {
        task.is_done()
            || feature
                .task_branch_done
                .contains(&(task.number, task.title.clone()))
    };
    let current = tasks.iter().find(|task| !done(task)).unwrap_or(unchecked);
    Step {
        task: Some(format!("Task {}: {}", current.number, current.title)),
        progress: Some(TaskProgress {
            done: tasks.iter().filter(done).count() as u32,
            total: tasks.len() as u32,
            title: current.title.clone(),
        }),
        ..Step::agent(StepName::Implementation, "implementation")
    }
}

/// Whether a feature's spec and plan are both approved: it is being built, or built. A round's
/// `resumes` key counts from then on.
fn planned(feature: &Feature) -> bool {
    let status = |kind| feature.file(kind).and_then(|file| file.status.as_deref());
    status(FileKind::Spec) == Some("approved")
        && matches!(status(FileKind::Plan), Some("approved" | "auto-approved"))
}

/// Whether a feature is being built: its spec is approved, and its approved plan has an unchecked
/// step. A round asked then may be answered to continue the implementation.
pub fn building(feature: &Feature) -> bool {
    planned(feature)
        && plan::tasks(feature.text("plan.md").unwrap_or_default(), &feature.path)
            .iter()
            .any(|task| !task.is_done())
}

fn after_the_last_step(pull_request: PullRequest, without: StepName, reference: &str) -> Step {
    let step = match pull_request {
        PullRequest::NoPullRequest => Step::agent(without, reference),
        PullRequest::Draft => Step::agent(StepName::Finish, "finish"),
        PullRequest::ChangesRequested => Step::agent(StepName::PullRequestChanges, reference),
        PullRequest::Open => Step::new(StepName::PullRequest, WaitsOn::Human),
        PullRequest::Unpushed => Step::agent(StepName::Push, reference),
        PullRequest::Behind => Step::agent(StepName::CatchUp, reference),
        PullRequest::Unknown => Step::agent(StepName::PullRequestUnknown, reference),
    };
    Step {
        implemented: true,
        pull_request: Some(pull_request),
        ..step
    }
}

/// The gate on the last file waiting for the human, if any.
fn waiting_gate(feature: &Feature) -> Option<Step> {
    feature
        .files
        .iter()
        .rev()
        .find(|file| file.status.as_deref() == Some("awaiting-human"))
        .map(|file| Step::gate(&file.name))
}

/// A change's step: a gate until its proposal is committed, and on a round waiting for the human;
/// otherwise its agent's, then the pull request's, as a feature's after its last task. An unknown
/// pull request is the agent's step, `change`, since a change's agent opens its draft pull request
/// itself.
fn change_step(feature: &Feature, pull_request: PullRequest) -> Step {
    if !feature.proposal_committed {
        return Step::proposal(feature);
    }
    if let Some(gate) = waiting_gate(feature) {
        return gate;
    }
    let known = match pull_request {
        PullRequest::Unknown => PullRequest::NoPullRequest,
        known => known,
    };
    Step {
        pull_request: Some(pull_request),
        ..after_the_last_step(known, StepName::Change, "change")
    }
}

/// The skill's target rule: the first feature whose step waits on an agent.
pub fn next_target(workspace: &crate::workspace::Workspace) -> Option<usize> {
    workspace.features.iter().position(|feature| {
        let step = &feature.step;
        step.waits_on == WaitsOn::Agent && step.name != StepName::None
    })
}
