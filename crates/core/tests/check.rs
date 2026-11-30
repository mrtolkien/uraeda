mod common;

use std::fs;
use std::path::{Path, PathBuf};

use common::repository_file;
use common::texts::record;
use tempfile::TempDir;
use uraeda_core::check;
use uraeda_core::files::markdown::{Document, slug};
use uraeda_core::workspace::{Problem, Severity};

/// A copy of the skill's example `specs/` folder, valid as written.
struct Example {
    dir: TempDir,
}

const FEATURE: &str = "specs/2026-10-06-recurring-tasks";
const RECORD: &str = "specs/done/2026-10-06-recurring-tasks.md";

impl Example {
    fn new() -> Example {
        let dir = TempDir::new().unwrap();
        let source = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
            .join("../../skills/uraeda/assets/example/specs");
        copy(&source, &dir.path().join("specs"));
        Example { dir }
    }

    fn root(&self) -> &Path {
        self.dir.path()
    }

    fn read(&self, path: &str) -> String {
        fs::read_to_string(self.root().join(path)).unwrap()
    }

    fn write(&self, path: &str, text: &str) {
        let file = self.root().join(path);
        fs::create_dir_all(file.parent().unwrap()).unwrap();
        fs::write(file, text).unwrap();
    }

    fn edit(&self, path: &str, from: &str, to: &str) {
        let text = self.read(path);
        assert!(text.contains(from), "{path} has no {from:?}");
        self.write(path, &text.replacen(from, to, 1));
    }

    /// Moves the level-2 section headed `heading`, up to the next level-2 heading, to just before
    /// the heading `before`.
    fn move_section(&self, path: &str, heading: &str, before: &str) {
        let text = self.read(path);
        let start = text.find(&format!("{heading}\n")).unwrap();
        let end = text[start + heading.len()..]
            .find("\n## ")
            .map_or(text.len(), |at| start + heading.len() + at + 1);
        let section = &text[start..end];
        let rest = format!("{}{}", &text[..start], &text[end..]);
        let at = rest.find(&format!("{before}\n")).unwrap();
        self.write(path, &format!("{}{section}{}", &rest[..at], &rest[at..]));
    }

    fn problems(&self) -> Vec<Problem> {
        check::check(self.root(), &self.root().join("specs")).unwrap()
    }
}

fn copy(from: &Path, to: &Path) {
    fs::create_dir_all(to).unwrap();
    for entry in fs::read_dir(from).unwrap() {
        let entry = entry.unwrap();
        let target = to.join(entry.file_name());
        if entry.file_type().unwrap().is_dir() {
            copy(&entry.path(), &target);
        } else {
            fs::copy(entry.path(), target).unwrap();
        }
    }
}

/// The problems as `ura check` prints them, a warning's prefixed `warning: `.
fn summary(problems: &[Problem]) -> Vec<String> {
    problems
        .iter()
        .map(|p| {
            let prefix = match p.severity {
                Severity::Error => "",
                Severity::Warning => "warning: ",
            };
            match p.line {
                Some(line) => format!("{prefix}{}:{line}: {}", p.file, p.message),
                None => format!("{prefix}{}: {}", p.file, p.message),
            }
        })
        .collect()
}

#[test]
fn the_example_has_no_problems() {
    let example = Example::new();

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// A feature that is only a look has no questions for its round: its spec counts the discovery's
/// number, and a spec ahead of every discovery is still reported.
#[test]
fn a_spec_counts_the_round_of_a_discovery_that_asks_none() {
    let example = Example::new();
    let discovery = example.read(&format!("{FEATURE}/discovery-01.md"));
    example.write(
        &format!("{FEATURE}/discovery-02.md"),
        &discovery.replace("ui: true", "ui: true\nround: none"),
    );
    example.edit(
        &format!("{FEATURE}/spec.md"),
        "clarifications: 1",
        "clarifications: 2",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());

    example.edit(
        &format!("{FEATURE}/spec.md"),
        "clarifications: 2",
        "clarifications: 3",
    );

    assert_eq!(
        summary(&example.problems()),
        [format!(
            "{FEATURE}/spec.md:4: clarifications is 3, but the last round is 02"
        )]
    );
}

/// US1 1: a spec whose `## Decisions` comes after its stories, as the old format had it, reports
/// the order.
#[test]
fn decisions_after_the_stories_are_out_of_order() {
    let example = Example::new();
    let spec = format!("{FEATURE}/spec.md");
    example.move_section(&spec, "## Decisions", "## Architecture");

    let problems = summary(&example.problems());

    let line = example
        .read(&spec)
        .lines()
        .position(|l| l == "## Decisions")
        .unwrap()
        + 1;
    let expected = format!(
        "{spec}:{line}: \"## Decisions\" must come before \"## User stories\", as in the template"
    );
    assert!(problems.contains(&expected), "{expected}\nin {problems:#?}");
}

/// US1 more 1: the old format's `## Details` and `## Mockups` are unknown sections.
#[test]
fn a_spec_with_details_or_mockups_has_an_unknown_section() {
    for section in ["Details", "Mockups"] {
        let example = Example::new();
        let spec = format!("{FEATURE}/spec.md");
        example.edit(
            &spec,
            "## Risk tier",
            &format!("## {section}\n\nThe old format.\n\n## Risk tier"),
        );

        let problems = example.problems();

        let unknown = problems
            .iter()
            .find(|p| p.rule == "sections.unknown")
            .map(|p| p.message.as_str());
        assert_eq!(
            unknown,
            Some(format!("unknown section \"## {section}\"").as_str())
        );
    }
}

/// A `####` heading in a round's Context or settled section is dropped from its page, so it is an
/// unknown section; one in a quote is the quote's.
#[test]
fn a_deeper_heading_in_a_round_is_an_unknown_section() {
    let rows = [
        ("### Goal", "#### Detail\n\nA detail.\n\n", true),
        ("### Goal", "> #### Quoted\n\n", false),
        (
            "## Settled without the human",
            "#### Detail\n\nA detail.\n\n",
            true,
        ),
    ];
    for (after, heading, reported) in rows {
        let example = Example::new();
        example.edit(
            ROUND,
            &format!("{after}\n\n"),
            &format!("{after}\n\n{heading}"),
        );

        let unknown: Vec<String> = example
            .problems()
            .into_iter()
            .filter(|p| p.rule == "sections.unknown")
            .map(|p| p.message)
            .collect();

        assert_eq!(
            unknown,
            if reported {
                vec!["unknown section \"#### Detail\"".to_string()]
            } else {
                vec![]
            },
            "{heading}"
        );
    }
}

/// US6 4: a decision's change is made in place, so a `## Proposed change` section is unknown.
#[test]
fn a_proposed_change_section_is_unknown_in_a_decision() {
    let example = Example::new();
    let decision = "specs/decisions/task-storage.md";
    let text = example.read(decision);
    example.write(
        decision,
        &format!("{text}\n## Proposed change (2026-10-06-recurring-tasks)\n\nA change.\n"),
    );

    let problems = summary(&example.problems());

    let line = text.lines().count() + 2;
    let expected = format!(
        "{decision}:{line}: unknown section \"## Proposed change (2026-10-06-recurring-tasks)\""
    );
    assert!(problems.contains(&expected), "{expected}\nin {problems:#?}");
}

/// One row per rule without a test of its own: how to break the example, and the problem expected.
#[test]
#[expect(
    clippy::too_many_lines,
    reason = "over the limit before the code quality decision: split the rows by file checked"
)]
fn each_rule() {
    let clarifications = format!("{FEATURE}/clarifications-01.md");
    let spec = format!("{FEATURE}/spec.md");
    type Break = fn(&Example);
    let rows: Vec<(&str, Break, String)> = vec![
        (
            "unknown status",
            |e| e.edit(&format!("{FEATURE}/clarifications-01.md"), "status: answered", "status: done"),
            format!("{clarifications}:2: status \"done\" is not one of awaiting-human, answered"),
        ),
        (
            "blank answer",
            |e| {
                e.edit(
                    &format!("{FEATURE}/clarifications-01.md"),
                    "**Answer:** A, but if that date is already past, use the next one in the future.",
                    "**Answer:**",
                )
            },
            format!("{clarifications}:{}: Q3 has no answer", answer_line(3)),
        ),
        (
            "missing section",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "## Constitution check", "Constitution check"),
            format!("{spec}: missing section \"## Constitution check\""),
        ),
        (
            "missing heading",
            |e| {
                e.edit(
                    &format!("{FEATURE}/clarifications-01.md"),
                    "(discovery-01.md#next-due-date)",
                    "(discovery-01.md#git-backend)",
                )
            },
            format!("{clarifications}:{}: no heading \"git-backend\" in discovery-01.md", link_line("(discovery-01.md#next-due-date)")),
        ),
        (
            "missing file",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "(proposal.md)", "(missing.md)"),
            format!("{spec}:{}: no file missing.md", spec_line("(proposal.md)")),
        ),
        (
            "impossible date",
            |e| e.write("specs/2026-13-99-x/proposal.md", "# X\n"),
            "specs/2026-13-99-x: \"2026-13-99-x\" is not a feature folder: YYYY-MM-DD-<slug>, with a real date".into(),
        ),
        (
            "round with one digit",
            |e| {
                let text = e.read(&format!("{FEATURE}/discovery-01.md"));
                e.write(&format!("{FEATURE}/discovery-1.md"), &text);
            },
            format!("{FEATURE}/discovery-1.md: rounds have two digits: discovery-01.md"),
        ),
        (
            "waiting without a block",
            |e| {
                e.edit(&format!("{FEATURE}/spec.md"), "status: approved", "status: awaiting-human");
            },
            format!("{spec}: a file waiting for the human opens with a \"> [!IMPORTANT]\" block"),
        ),
        (
            "unknown field",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "risk-tier: high", "risk-tier: high\nowner: me"),
            format!("{spec}:6: unknown field \"owner\""),
        ),
        (
            "unknown discovery effort",
            |e| e.edit(&format!("{FEATURE}/proposal.md"), "discovery: high", "discovery: deep"),
            format!("{FEATURE}/proposal.md:2: discovery \"deep\" is not one of low, medium, high"),
        ),
        (
            "unknown proposal field",
            |e| e.edit(&format!("{FEATURE}/proposal.md"), "discovery: high", "effort: high"),
            format!("{FEATURE}/proposal.md:2: unknown field \"effort\""),
        ),
        (
            "plan review not a boolean",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "plan-review: true", "plan-review: often"),
            format!("{spec}:6: plan-review \"often\" is not true or false"),
        ),
        (
            "ui not a boolean",
            |e| e.edit(&format!("{FEATURE}/discovery-01.md"), "ui: true", "ui: sometimes"),
            format!("{FEATURE}/discovery-01.md:2: ui \"sometimes\" is not true or false"),
        ),
        (
            "unknown discovery round",
            |e| e.edit(&format!("{FEATURE}/discovery-01.md"), "ui: true", "ui: true\nround: skip"),
            format!("{FEATURE}/discovery-01.md:3: round \"skip\" is not one of none"),
        ),
        (
            "unknown views status",
            |e| e.edit(&format!("{FEATURE}/views.md"), "status: approved", "status: done"),
            format!("{FEATURE}/views.md:2: status \"done\" is not one of awaiting-human, approved"),
        ),
        (
            "views waiting without a block",
            |e| e.edit(&format!("{FEATURE}/views.md"), "status: approved", "status: awaiting-human"),
            format!("{FEATURE}/views.md: a file waiting for the human opens with a \"> [!IMPORTANT]\" block"),
        ),
        (
            "views without their walk",
            |e| e.edit(&format!("{FEATURE}/views.md"), "## Persona walk", "Persona walk"),
            format!("{FEATURE}/views.md: missing section \"## Persona walk\""),
        ),
        (
            "spec ahead of its rounds",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "clarifications: 1", "clarifications: 3"),
            format!("{spec}:4: clarifications is 3, but the last round is 01"),
        ),
        (
            "sections out of order",
            |e| {
                let text = e.read(&format!("{FEATURE}/spec.md"));
                let text = text.replace("## Edge cases", "## Swap").replace("## Success criteria", "## Edge cases").replace("## Swap", "## Success criteria");
                e.write(&format!("{FEATURE}/spec.md"), &text);
            },
            format!("{spec}:{}: \"## Edge cases\" must come before \"## Success criteria\", as in the template", spec_line("## Success criteria")),
        ),
        (
            "numbered heading without its colon",
            |e| e.edit(&format!("{FEATURE}/clarifications-01.md"), "## Q4: How", "## Q4 How"),
            format!("{clarifications}:{}: unknown section \"## Q4 How should the app store due dates?\"", link_line("## Q4: How")),
        ),
        (
            "unknown section",
            |e| e.edit(&format!("{FEATURE}/spec.md"), "## Assumptions", "## Notes\n\nA note.\n\n## Assumptions"),
            format!("{spec}:{}: unknown section \"## Notes\"", spec_line("## Assumptions")),
        ),
        (
            "review without a comment",
            |e| e.write(&format!("{FEATURE}/spec-review.md"), "---\nverdict: changes-requested\ncommit: a1b2c3d\n---\n\n# Review: Spec, Recurring tasks\n"),
            format!("{FEATURE}/spec-review.md: a request for changes needs at least one comment"),
        ),
        (
            "line comment without its quote",
            |e| e.write(&format!("{FEATURE}/spec-review.md"), "---\nverdict: pending\ncommit: a1b2c3d\n---\n\n# Review: Spec, Recurring tasks\n\n## C1: Line 3, under \"US1: Make a task repeat (P1)\"\n\nName it.\n"),
            format!("{FEATURE}/spec-review.md:8: C1 quotes no line"),
        ),
        (
            "decision comment without its quote",
            |e| e.write(&format!("{FEATURE}/spec-review.md"), "---\nverdict: pending\ncommit: a1b2c3d\n---\n\n# Review: Spec, Recurring tasks\n\n## C1: Decision task-storage, lines 15–16 removed, under \"Rules\"\n\nKeep it.\n"),
            format!("{FEATURE}/spec-review.md:8: C1 quotes no line"),
        ),
        (
            "record without kind",
            |e| e.edit(RECORD, "kind: feature\n", ""),
            format!("{RECORD}: no \"kind\" field"),
        ),
        (
            "record kind",
            |e| e.edit(RECORD, "kind: feature", "kind: chore"),
            format!("{RECORD}:2: kind \"chore\" is not one of feature, change"),
        ),
        (
            "record finished date",
            |e| e.edit(RECORD, "finished: 2026-10-13", "finished: 2026-13-01"),
            format!("{RECORD}:3: finished \"2026-13-01\" is not a date: YYYY-MM-DD"),
        ),
        (
            "record numbering",
            |e| e.edit(RECORD, "#### Q2: When does", "#### Q3: When does"),
            format!("{RECORD}:{}: Q3 should be Q2", record_line("#### Q2: When does")),
        ),
        (
            "record title",
            |e| e.edit(RECORD, "# Record: ", "# Done: "),
            format!("{RECORD}:{}: the title starts with \"Record: \"", record_line("# Record: ")),
        ),
        (
            "record name",
            |e| e.write("specs/done/web-ui.md", &e.read(RECORD)),
            "specs/done/web-ui.md: \"web-ui.md\" is not a record's name: YYYY-MM-DD-<slug>.md".into(),
        ),
        (
            "record without its note",
            |e| e.edit(RECORD, "> [!NOTE]", "> [!TIP]"),
            format!("{RECORD}: a record opens with a \"> [!NOTE]\" block"),
        ),
        (
            "supersedes a record that does not exist",
            |e| e.edit(RECORD, PULL_REQUEST, &with_fields("supersedes: [2026-10-01-nothing]")),
            format!("warning: {RECORD}:5: supersedes names \"2026-10-01-nothing\", which is not a record"),
        ),
        (
            "superseded-by a record that does not exist",
            |e| e.edit(RECORD, PULL_REQUEST, &with_fields("superseded-by: [2026-10-01-nothing]")),
            format!("warning: {RECORD}:5: superseded-by names \"2026-10-01-nothing\", which is not a record"),
        ),
        (
            "superseded-by a record that does not name this one",
            |e| {
                e.write("specs/done/2026-10-20-newer.md", &linked_record("Newer", ""));
                e.edit(RECORD, PULL_REQUEST, &with_fields("superseded-by: [2026-10-20-newer]"));
            },
            format!("warning: {RECORD}:5: 2026-10-20-newer does not name this record in its supersedes"),
        ),
        (
            "supersedes a name written with .md",
            |e| e.edit(RECORD, PULL_REQUEST, &with_fields("supersedes: [2026-10-19-fix-testing.md]")),
            format!("warning: {RECORD}:5: supersedes names \"2026-10-19-fix-testing.md\", which is not a record: write its name without \".md\""),
        ),
        (
            "supersedes is not a list",
            |e| e.edit(RECORD, PULL_REQUEST, &with_fields("supersedes: x")),
            format!("{RECORD}:5: supersedes \"x\" is not a list of records"),
        ),
        (
            "superseded-by is not a list",
            |e| e.edit(RECORD, PULL_REQUEST, &with_fields("superseded-by: x")),
            format!("{RECORD}:5: superseded-by \"x\" is not a list of records"),
        ),
        (
            "a decision's rule with no case",
            |e| with_rules(e, "- A rule holds. _So:_ a case.\n- A rule holds.\n"),
            format!("warning: {DECISION}:{}: a rule with no case: add one after _So:_, as an agent would meet it", line_of(DECISION, "## Rules") + 3),
        ),
    ];
    for (name, break_it, expected) in rows {
        let example = Example::new();
        break_it(&example);

        let problems = summary(&example.problems());

        assert!(
            problems.contains(&expected),
            "{name}: {expected}\nin {problems:#?}"
        );
    }
}

const PULL_REQUEST: &str = "pull-request: https://github.com/example/todo/pull/42\n";

/// The example record's `pull-request` line, with `fields` on the lines after it.
fn with_fields(fields: &str) -> String {
    format!("{PULL_REQUEST}{fields}\n")
}

/// A record with `fields` after its `pull-request` line, for the lists that link records.
fn linked_record(title: &str, fields: &str) -> String {
    let text = record("feature", title);
    let line = "pull-request: https://github.com/owner/repo/pull/1\n";
    let fields = if fields.is_empty() {
        String::new()
    } else {
        format!("{fields}\n")
    };
    text.replacen(line, &format!("{line}{fields}"), 1)
}

/// A record's lists: an older record replaced in two parts pairs with both newer records, and each
/// record reports its own side only.
#[test]
fn a_record_superseded_twice_pairs_with_both() {
    const OLDER: &str = "specs/done/2026-10-01-older.md";
    const A: &str = "specs/done/2026-10-05-a.md";
    const B: &str = "specs/done/2026-10-06-b.md";
    let example = Example::new();
    let newer = |title| linked_record(title, "supersedes: [2026-10-01-older]");
    example.write(A, &newer("A"));
    example.write(B, &newer("B"));
    example.write(
        OLDER,
        &linked_record("Older", "superseded-by: [2026-10-05-a, 2026-10-06-b]"),
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());

    // An older record, frozen once merged, need not name the newer ones.
    example.write(OLDER, &linked_record("Older", ""));
    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// The optional sections of replaced behaviour and gotchas: a spec and a record may hold them where
/// the template puts them, and one out of place is reported.
#[test]
fn replaced_behaviour_and_gotchas_are_optional_sections_in_their_place() {
    let example = Example::new();
    let spec = format!("{FEATURE}/spec.md");
    example.edit(
        &spec,
        "## Architecture\n",
        "## Replaced behaviour\n\n- **A behaviour** goes, guarded by `a test`.\n\n## Architecture\n",
    );
    // The example's record has its Gotchas already: Replaced behaviour goes before them.
    example.edit(
        RECORD,
        "## Gotchas\n",
        "## Replaced behaviour\n\n- A behaviour.\n\n## Gotchas\n",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());

    example.edit(&spec, "## Replaced behaviour\n", "## Swap\n");
    example.edit(&spec, "## Architecture\n", "## Replaced behaviour\n");
    example.edit(&spec, "## Swap\n", "## Architecture\n");

    assert!(
        summary(&example.problems())
            .iter()
            .any(|problem| problem.ends_with(
                "\"## Replaced behaviour\" must come before \"## Architecture\", as in the template"
            ))
    );
}

/// `specs/ui/`, the project's UI guides, is a folder of its own, free form, as `proposals/` is.
#[test]
fn a_ui_folder_has_no_problem() {
    let example = Example::new();
    example.write(
        "specs/ui/README.md",
        "# UI\n\nHow the views read and behave.\n",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// `specs/guides/`, the guides of the areas other than the UI, is a folder of its own, free form,
/// its links checked as any file of `specs/`.
#[test]
fn a_guides_folder_is_free_form_and_its_links_are_checked() {
    let example = Example::new();
    example.write(
        "specs/guides/git.md",
        "# Git\n\n> \"Keep the history readable.\"\n\n| Habit | Why |\n| --- | --- |\n\
         | One commit per step | [Due dates](../decisions/due-dates.md) |\n",
    );
    example.write("specs/guides/runs/agents.md", "Free form, no title.\n");

    assert_eq!(summary(&example.problems()), Vec::<String>::new());

    example.write(
        "specs/guides/git.md",
        "# Git\n\nSee [the hooks](../decisions/hooks.md).\n",
    );

    assert_eq!(
        summary(&example.problems()),
        ["specs/guides/git.md:3: no file ../decisions/hooks.md"]
    );
}

/// SC-003: a story link is a plain markdown link, and a spec holding one checks without problem.
#[test]
fn a_spec_with_a_story_link_has_no_problem() {
    let example = Example::new();
    example.edit(
        &format!("{FEATURE}/spec.md"),
        "### US1: Make a task repeat (P1)\n",
        "### US1: Make a task repeat (P1)\n\n[Repeat menu, open](/src/tasks/RepeatMenu.stories.tsx#Open)\n",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// US6.4, the preview decision's fields: one row per field value.
#[test]
fn the_preview_decisions_fields() {
    const PREVIEW: &str = "specs/decisions/preview.md";
    let decision = |fields: &str| {
        format!(
            "---\n{fields}---\n\n# Preview\n\n## Rules\n\n- A rule. _So:_ a case.\n\n\
             ## Why\n\nWhy.\n\n## Alternatives considered\n\n- None.\n\n\
             ## Applies to\n\n- `src/`\n"
        )
    };
    let rows: &[(&str, String, Option<String>)] = &[
        (
            "both fields",
            decision(
                "preview-folder: packages/web\npreview-command: pnpm exec storybook dev --port {port}\n",
            ),
            None,
        ),
        ("neither field", decision(""), None),
        (
            "the root",
            decision("preview-folder: .\npreview-command: npx storybook dev -p {port}\n"),
            None,
        ),
        (
            "no {port}",
            decision("preview-folder: packages/web\npreview-command: npx storybook dev\n"),
            Some(format!("{PREVIEW}: \"preview-command\" has no {{port}}")),
        ),
        (
            "no command",
            decision("preview-folder: packages/web\n"),
            Some(format!("{PREVIEW}: no \"preview-command\" field")),
        ),
        (
            "no folder",
            decision("preview-command: x --port {port}\n"),
            Some(format!("{PREVIEW}: no \"preview-folder\" field")),
        ),
        (
            "a folder outside",
            decision("preview-folder: ../web\npreview-command: x {port}\n"),
            Some(format!(
                "{PREVIEW}: \"preview-folder\" \"../web\" is not a folder of the repository"
            )),
        ),
        (
            "an absolute folder",
            decision("preview-folder: /web\npreview-command: x {port}\n"),
            Some(format!(
                "{PREVIEW}: \"preview-folder\" \"/web\" is not a folder of the repository"
            )),
        ),
    ];
    for (case, text, expected) in rows {
        let example = Example::new();
        example.write(PREVIEW, text);

        let problems: Vec<String> = summary(&example.problems())
            .into_iter()
            .filter(|p| p.starts_with(PREVIEW))
            .collect();

        assert_eq!(
            problems,
            expected.iter().cloned().collect::<Vec<_>>(),
            "{case}"
        );
    }
}

/// The preview fields anywhere but the preview decision are unknown fields.
#[test]
fn preview_fields_belong_to_the_preview_decision() {
    let example = Example::new();
    example.edit(
        "specs/decisions/due-dates.md",
        "# Due dates\n",
        "---\npreview-folder: web\n---\n\n# Due dates\n",
    );

    assert_eq!(
        summary(&example.problems()),
        ["specs/decisions/due-dates.md:2: unknown field \"preview-folder\""]
    );
}

/// A decision has no field of its own: `icon`, which nothing draws any more, is an unknown field,
/// in the preview decision too.
#[test]
fn a_decision_has_no_icon() {
    let decision = |title: &str, fields: &str| {
        format!(
            "---\n{fields}---\n\n# {title}\n\n## Rules\n\n- A rule. _So:_ a case.\n\n\
             ## Why\n\nWhy.\n\n## Applies to\n\n- `src/`\n"
        )
    };
    let example = Example::new();
    example.write("specs/decisions/topic.md", &decision("Topic", ""));
    assert_eq!(summary(&example.problems()), Vec::<String>::new());

    example.write(
        "specs/decisions/topic.md",
        &decision("Topic", "icon: git-branch\n"),
    );
    example.write(
        "specs/decisions/preview.md",
        &decision("Preview", "icon: eye\n"),
    );
    assert_eq!(
        summary(&example.problems()),
        [
            "specs/decisions/preview.md:2: unknown field \"icon\"",
            "specs/decisions/topic.md:2: unknown field \"icon\""
        ]
    );
}

#[test]
fn plan_review_on_any_tier() {
    let example = Example::new();
    example.edit(
        &format!("{FEATURE}/spec.md"),
        "risk-tier: high",
        "risk-tier: low",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// Break caught: a task with no checkbox, which nothing tracks, read as done at once.
#[test]
fn a_task_of_a_plan_needs_a_step() {
    let example = Example::new();
    let plan = format!("{FEATURE}/plan.md");
    let text = example.read(&plan);
    let line = text.lines().count() + 2;
    example.write(
        &plan,
        &format!("{text}\n## Task 6: Clean up\n\nRemove the old menu.\n"),
    );

    assert_eq!(
        summary(&example.problems()),
        [format!(
            "{plan}:{line}: Task 6 has no step: write its steps as checkboxes, \"- [ ]\""
        )]
    );
}

#[test]
fn a_proposal_needs_no_frontmatter() {
    let example = Example::new();
    example.edit(
        &format!("{FEATURE}/proposal.md"),
        "---\ndiscovery: high\n---\n\n",
        "",
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

fn line_of(file: &str, needle: &str) -> usize {
    let text = repository_file(&format!("skills/uraeda/assets/example/{file}"));
    text.lines().position(|line| line.contains(needle)).unwrap() + 1
}

fn answer_line(question: usize) -> usize {
    let text = repository_file(&format!(
        "skills/uraeda/assets/example/{FEATURE}/clarifications-01.md"
    ));
    let heading = text
        .lines()
        .position(|line| line.starts_with(&format!("## Q{question}:")))
        .unwrap();
    heading
        + text
            .lines()
            .skip(heading)
            .position(|line| line.starts_with("**Answer:**"))
            .unwrap()
        + 1
}

fn record_line(needle: &str) -> usize {
    line_of(RECORD, needle)
}

fn link_line(needle: &str) -> usize {
    line_of(&format!("{FEATURE}/clarifications-01.md"), needle)
}

fn spec_line(needle: &str) -> usize {
    line_of(&format!("{FEATURE}/spec.md"), needle)
}

#[test]
fn a_follow_up_of_a_comment_alone_needs_no_answer() {
    let example = Example::new();
    example.edit(
        &format!("{FEATURE}/clarifications-01.md"),
        "**Answer:** C, we want a simple feature.",
        "**Answer:** keep it simple",
    );

    let problems = summary(&example.problems());

    assert_eq!(problems, Vec::<String>::new());
}

#[test]
fn a_file_outside_specs() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let rows = [
        ("clarifications-01.md", "no frontmatter"),
        (
            "clarifications-02.md",
            "frontmatter is not valid YAML: line 1 column 9: unclosed bracket '['",
        ),
        ("clarifications-03.md", "no \"status\" field"),
        (
            "clarifications-04.md",
            "status 3 is not one of awaiting-human, answered",
        ),
        (
            "clarifications-05.md",
            "status \"approved\" is not one of awaiting-human, answered",
        ),
        (
            "clarifications-06.md",
            "status \"Approved\" is not one of awaiting-human, answered",
        ),
        ("clarifications-07.md", "not UTF-8"),
        ("spec.md", "missing section \"## User stories\""),
    ];
    for (file, expected) in rows {
        let problems = check::check(&root, &root.join("fixtures/broken").join(file)).unwrap();

        assert!(
            problems.iter().any(|p| p.message == expected),
            "{file}: {expected}\nin {:#?}",
            summary(&problems)
        );
    }
}

/// US1.2
#[test]
fn a_record_keeps_the_anchors_of_its_questions() {
    let example = Example::new();
    let record = Document::parse(&example.read(RECORD)).anchors();
    let questions: Vec<String> =
        Document::parse(&example.read(&format!("{FEATURE}/clarifications-01.md")))
            .headings
            .iter()
            .filter(|h| h.level == 2 && h.text.starts_with('Q'))
            .map(|h| slug(&h.text))
            .collect();

    assert_eq!(questions.len(), 7);
    for anchor in questions {
        assert!(record.contains(&anchor), "{anchor}");
    }
}

#[test]
fn a_change_record_needs_no_questions() {
    let example = Example::new();
    example.write(
        "specs/done/2026-10-14-tasks-reappear.md",
        &record("change", "Completed tasks reappear"),
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

#[test]
fn a_missing_image_into_specs_is_a_problem() {
    let example = Example::new();
    let proposal = format!("{FEATURE}/proposal.md");
    example.write(&format!("{FEATURE}/images/login.webp"), "RIFF");
    let text = example.read(&proposal);
    let line = text.lines().count() + 4;
    example.write(
        &proposal,
        &format!("{text}\n![Login](images/login.webp)\n\n![Gone](images/gone.webp)\n"),
    );

    assert_eq!(
        summary(&example.problems()),
        [format!("{proposal}:{line}: no file images/gone.webp")]
    );
}

#[test]
fn embeds_web_images_and_images_outside_specs_are_not_checked() {
    let example = Example::new();
    let proposal = format!("{FEATURE}/proposal.md");
    let text = example.read(&proposal);
    example.write(
        &proposal,
        &format!(
            "{text}\n![[gone.png]]\n\n![u](https://e.com/x.png)\n\n![o](/docs/missing.png)\n\n![d](data:image/png;base64,AAAA)\n"
        ),
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

#[test]
fn a_percent_encoded_image_is_found() {
    let example = Example::new();
    let proposal = format!("{FEATURE}/proposal.md");
    example.write(&format!("{FEATURE}/images/my shot.webp"), "RIFF");
    let text = example.read(&proposal);
    example.write(
        &proposal,
        &format!("{text}\n![Shot](images/my%20shot.webp)\n"),
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// Review focus 1
#[test]
fn files_of_done_that_are_not_markdown_are_ignored() {
    let example = Example::new();
    example.write("specs/done/.gitkeep", "");
    example.write("specs/done/notes.txt", "notes");

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

const CHANGE: &str = "specs/changes/2026-10-14-tasks-reappear";

/// A change's folder holds its proposal, rounds, rulings, images, mockups, and screenshots, and
/// nothing of a feature's or of the old bug flow.
#[test]
fn a_changes_folder_holds_only_its_files() {
    for (path, allowed) in [
        ("proposal.md", true),
        ("clarifications-01.md", true),
        ("rulings.md", true),
        ("images/a.webp", true),
        ("mockups/InvoiceList.stories.tsx", true),
        ("screenshots/page.webp", true),
        ("spec.md", false),
        ("plan.md", false),
        ("discovery-01.md", false),
        ("report.md", false),
        ("assessment.md", false),
        ("notes/a.md", false),
    ] {
        let example = Example::new();
        if path != "proposal.md" {
            example.write(&format!("{CHANGE}/{path}"), "x\n");
        }

        let flagged: Vec<String> = example
            .problems()
            .into_iter()
            .filter(|p| p.rule == "names.change-file")
            .map(|p| format!("{}: {}", p.file, p.message))
            .collect();

        let name = path.split('/').next().unwrap();
        let expected = if allowed {
            vec![]
        } else {
            vec![format!(
                "{CHANGE}/{name}: \"{name}\" has no place in a change: its folder holds proposal.md, clarifications-NN.md, rulings.md, images/, mockups/, and screenshots/."
            )]
        };
        assert_eq!(flagged, expected, "{path}");
    }
}

/// Edge case: a project with a `specs/bugs/` folder from an older `ura init`.
#[test]
fn an_old_bugs_folder_says_how_to_move_it() {
    let example = Example::new();
    example.write("specs/bugs/.gitkeep", "");

    assert_eq!(
        summary(&example.problems()),
        vec![
            "specs/bugs: specs/bugs/ is no longer used: bugs are changes. Move its folders to specs/changes/, and delete it if empty."
        ]
    );
}

const ROUND: &str = "specs/2026-10-06-recurring-tasks/clarifications-01.md";

/// The line of the first line of `text` that is `needle`, from 1.
fn line_in(text: &str, needle: &str) -> usize {
    text.lines().position(|line| line == needle).unwrap() + 1
}

/// US1.2, US1.3, and the edge case on `###` headings: one row per break of the example round,
/// with every problem it causes.
#[test]
fn the_rounds_parts() {
    type Break = fn(&str) -> String;
    type Expected = fn(&str) -> Vec<String>;
    let rows: Vec<(&str, Break, Expected)> = vec![
        (
            "no Sources",
            |text| text.replacen("### Sources\n\n", "", 1),
            |_| vec![format!("{ROUND}: missing section \"### Sources\"")],
        ),
        (
            "a group of settled points, as the old format had them",
            |text| {
                text.replacen(
                    "## Settled without the human\n\n",
                    "## Settled without the human\n\n### Behaviour\n\n",
                    1,
                )
            },
            |text| {
                vec![format!(
                    "{ROUND}:{}: unknown section \"### Behaviour\"",
                    line_in(text, "### Behaviour")
                )]
            },
        ),
        (
            "an unknown part of the Context",
            |text| text.replacen("### Sources\n", "### Risks\n\nNone.\n\n### Sources\n", 1),
            |text| {
                vec![format!(
                    "{ROUND}:{}: unknown section \"### Risks\"",
                    line_in(text, "### Risks")
                )]
            },
        ),
        (
            "a heading among the settled points",
            |text| {
                text.replacen(
                    "**Notes:**",
                    "### Risks\n\n- **A risk** none.\n\n**Notes:**",
                    1,
                )
            },
            |text| {
                vec![format!(
                    "{ROUND}:{}: unknown section \"### Risks\"",
                    line_in(text, "### Risks")
                )]
            },
        ),
        (
            "a quoted heading in the Context and in a settled point's source",
            |text| {
                text.replacen(
                    "### Sources\n",
                    "> ### Risks\n>\n> A quoted source.\n\n### Sources\n",
                    1,
                )
                .replacen(
                    "## Settled without the human\n\n",
                    "## Settled without the human\n\n> ### Risks\n>\n> A quoted source.\n\n",
                    1,
                )
            },
            |_| vec![],
        ),
    ];
    for (name, break_it, expected) in rows {
        let example = Example::new();
        let text = break_it(&example.read(ROUND));
        example.write(ROUND, &text);

        assert_eq!(summary(&example.problems()), expected(&text), "{name}");
    }
}

/// US4.2: `## Check these` comes between the Context and the first question.
#[test]
fn check_these_before_the_questions() {
    let example = Example::new();
    example.move_section(
        ROUND,
        "## Check these",
        "## Q2: When does the next occurrence appear?",
    );
    let text = example.read(ROUND);
    let q1 = text.lines().find(|l| l.starts_with("## Q1:")).unwrap();

    assert_eq!(
        summary(&example.problems()),
        vec![format!(
            "{ROUND}:{}: \"## Check these\" must come before \"{q1}\", as in the template",
            line_in(&text, "## Check these")
        )]
    );
}

/// US4.3: `### Check these` under the settled section is the old format, an unknown heading.
#[test]
fn check_these_under_settled_is_unknown() {
    let example = Example::new();
    example.edit(
        ROUND,
        "## Settled without the human\n",
        "## Settled without the human\n\n### Check these\n\n- **An old point** to check.\n",
    );
    let text = example.read(ROUND);

    assert_eq!(
        summary(&example.problems()),
        vec![format!(
            "{ROUND}:{}: unknown section \"### Check these\"",
            line_in(&text, "### Check these")
        )]
    );
}

/// The points to check are list items with no sub-heading: any heading under `## Check these` is
/// unknown.
#[test]
fn a_heading_under_check_these_is_unknown() {
    let example = Example::new();
    example.edit(
        ROUND,
        "## Q1:",
        "### Points\n\n- **A point** to check.\n\n#### Details\n\nMore.\n\n## Q1:",
    );
    let text = example.read(ROUND);

    assert_eq!(
        summary(&example.problems()),
        vec![
            format!(
                "{ROUND}:{}: unknown section \"### Points\"",
                line_in(&text, "### Points")
            ),
            format!(
                "{ROUND}:{}: unknown section \"#### Details\"",
                line_in(&text, "#### Details")
            ),
        ]
    );

    let example = Example::new();
    example.edit(
        ROUND,
        "## Q1:",
        "### Behaviour\n\n- **A point** to check.\n\n## Q1:",
    );
    let text = example.read(ROUND);
    let unknown = format!(
        "{ROUND}:{}: unknown section \"### Behaviour\"",
        line_in(&text, "### Behaviour")
    );
    let problems = summary(&example.problems());
    assert!(problems.contains(&unknown), "{problems:?}");
}

/// Review focus 2: a round whose only settled points are to check leaves the settled section out.
#[test]
fn check_these_alone() {
    let example = Example::new();
    let text = example.read(ROUND);
    let start = text.find("## Settled without the human").unwrap();
    let notes = text.find("**Notes:**").unwrap();
    example.write(ROUND, &format!("{}{}", &text[..start], &text[notes..]));
    let problems: Vec<Problem> = example
        .problems()
        .into_iter()
        .filter(|p| p.file == ROUND)
        .collect();

    assert_eq!(summary(&problems), Vec::<String>::new());
}

/// `settled.subject`: every top-level list item of `## Check these` and `## Settled without the
/// human` starts with its bold subject, or the page draws no point for it. Items nested in a point,
/// a quote's items, and the notes' are not points.
#[test]
fn a_settled_point_without_its_bold_subject() {
    type Edit = fn(&str) -> String;
    fn line_starting(text: &str, start: &str) -> usize {
        text.lines()
            .position(|line| line.starts_with(start))
            .unwrap()
            + 1
    }
    type Expected = fn(&str) -> Vec<usize>;
    let rows: Vec<(&str, Edit, Expected)> = vec![
        (
            "the example as written",
            |text| text.to_string(),
            |_| vec![],
        ),
        (
            "a point to check in plain text",
            |text| {
                text.replacen(
                    "- **Skipping one occurrence** gets",
                    "- Skipping one occurrence gets",
                    1,
                )
            },
            |text| vec![line_starting(text, "- Skipping one occurrence gets")],
        ),
        (
            "a settled point bold only after its start",
            |text| {
                text.replacen(
                    "- **Monthly repeats on the 29th to 31st** fall",
                    "- Then **monthly repeats on the 29th to 31st** fall",
                    1,
                )
            },
            |text| vec![line_starting(text, "- Then **monthly repeats")],
        ),
        (
            "a settled point in plain text, a nested item, and a quote's item",
            |text| {
                text.replacen(
                    "\n**Notes:**",
                    "- **Dates** are stored as ISO strings.\n  - a nested line\n\n> - a quoted item\n\n- plain point.\n\n**Notes:**",
                    1,
                )
            },
            |text| vec![line_starting(text, "- plain point.")],
        ),
    ];
    for (name, edit, expected) in rows {
        let example = Example::new();
        let text = edit(&example.read(ROUND));
        example.write(ROUND, &text);

        let problems = example.problems();
        let lines: Vec<usize> = problems
            .iter()
            .filter(|p| p.rule == "settled.subject")
            .filter_map(|p| p.line)
            .collect();

        assert_eq!(lines, expected(&text), "{name}");
        assert!(
            problems
                .iter()
                .filter(|p| p.rule == "settled.subject")
                .all(|p| p.message.contains("**")),
            "{name}: the message says how to fix it"
        );
    }
}

/// A round after the first opens its Context with what happened since the last round.
#[test]
fn a_later_round_says_what_happened_since_the_last() {
    let later = format!("{FEATURE}/clarifications-02.md");
    let since = "### Since the last round\n\nRound 01 was answered.\n\n";
    type Edit = fn(&str, &str) -> String;
    type Expected = fn(&str) -> Vec<String>;
    let rows: Vec<(&str, Edit, Expected)> = vec![
        (
            "without it",
            |text, _| text.to_string(),
            |_| vec!["missing section \"### Since the last round\"".to_string()],
        ),
        (
            "first",
            |text, since| text.replacen("### Goal\n", &format!("{since}### Goal\n"), 1),
            |_| vec![],
        ),
        (
            "after the goal",
            |text, since| text.replacen("### Today\n", &format!("{since}### Today\n"), 1),
            |text| {
                vec![format!(
                    "{}: \"### Since the last round\" must come before \"### Goal\", as in the template",
                    line_in(text, "### Since the last round")
                )]
            },
        ),
    ];
    for (name, edit, expected) in rows {
        let example = Example::new();
        let text = edit(&example.read(ROUND), since);
        example.write(&later, &text);

        let problems: Vec<String> = example
            .problems()
            .into_iter()
            .filter(|p| p.file == later)
            .map(|p| match p.line {
                Some(line) => format!("{line}: {}", p.message),
                None => p.message,
            })
            .collect();

        assert_eq!(problems, expected(&text), "{name}");
    }
}

/// The text without the section of `heading`, down to the next heading of its level or above.
fn without_section(text: &str, heading: &str) -> String {
    let level = heading.chars().take_while(|c| *c == '#').count();
    let mut inside = false;
    let mut kept = Vec::new();
    for line in text.lines() {
        let hashes = line.chars().take_while(|c| *c == '#').count();
        if line == heading {
            inside = true;
        } else if inside && (1..=level).contains(&hashes) && line[hashes..].starts_with(' ') {
            inside = false;
        }
        if !inside {
            kept.push(line);
        }
    }
    kept.join("\n") + "\n"
}

/// A narrow later round leaves out what round 01 said: the sections a first round must have.
#[test]
fn a_later_round_may_leave_out_what_the_first_said() {
    let rows = [
        ("clarifications", "### Today"),
        ("clarifications", "### Scope"),
        ("discovery", "## The proposal"),
        ("discovery", "### The proposal's path and existing actions"),
    ];
    for (kind, heading) in rows {
        let example = Example::new();
        let first = format!("{FEATURE}/{kind}-01.md");
        let later = format!("{FEATURE}/{kind}-02.md");
        let whole = example.read(&first);
        let mut text = without_section(&whole, heading);
        assert_ne!(text, whole, "{heading}: the example has it");
        if kind == "clarifications" {
            text = text.replacen(
                "### Goal\n",
                "### Since the last round\n\nRound 01 was answered.\n\n### Goal\n",
                1,
            );
        }
        let missing = |file: &str| -> Vec<String> {
            example
                .problems()
                .into_iter()
                .filter(|p| p.file == file && p.rule == "sections.missing")
                .map(|p| p.message)
                .collect()
        };

        example.write(&later, &text);
        assert_eq!(missing(&later), Vec::<String>::new(), "{heading}, later");

        example.write(&first, &text);
        assert_eq!(
            missing(&first),
            [format!("missing section \"{heading}\"")],
            "{heading}, first"
        );
    }
}

/// R4: a round recorded at finish keeps its parts as `#####` headings, under `#### Context` and
/// `#### Settled without the human`.
#[test]
fn a_record_keeps_a_rounds_parts() {
    let example = Example::new();
    let text = record("feature", "Recurring tasks").replacen(
        "### Round 01\n\n",
        "### Round 01\n\n#### Context\n\n##### Goal\n\nA goal.\n\n##### Sources\n\n- The code.\n\n\
         #### Settled without the human\n\n- **A point** settled.\n\n",
        1,
    );
    example.write("specs/done/2026-10-20-recurring-tasks.md", &text);

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// A waiting round of `questions` questions, the first with `follow_ups` follow-ups, each with
/// options A and B, whose block opens with `first_line`.
fn waiting_round(first_line: &str, questions: usize, follow_ups: usize) -> String {
    let answers = vec![""; questions];
    let mut text = common::texts::clarifications("awaiting-human", first_line, &answers);
    let follow_up = |letter: char| {
        format!(
            "\n### Q1.{letter}: Then what?\n\nOnly if you picked {letter} in Q1.\n\n\
             - **A (recommended). Yes.**\n  - [pro] p\n- **B. No.**\n  - [con] c\n\n**Answer:**\n"
        )
    };
    let added: String = ['A', 'B', 'C'][..follow_ups]
        .iter()
        .map(|l| follow_up(*l))
        .collect();
    if let Some(at) = text.find("\n## Q2:").or_else(|| text.find("\n## Settled")) {
        text.insert_str(at, &added);
    }
    text
}

/// The problems of the round at `ROUND`, in the example, when it holds `text`.
fn round_problems(text: &str) -> Vec<Problem> {
    let example = Example::new();
    example.write(ROUND, text);
    example
        .problems()
        .into_iter()
        .filter(|p| p.file == ROUND)
        .collect()
}

/// A sentence of `n` words, with its full stop.
fn sentence(n: usize) -> String {
    let words: Vec<String> = (1..=n).map(|i| format!("word{i}")).collect();
    format!("{}.", words.join(" "))
}

/// US1.4 and R3: the block's counts against the round's, a warning that does not fail the check.
#[test]
fn the_blocks_counts_are_the_rounds() {
    let rows = [
        (
            "3 questions and 1 follow-up, about 15 minutes.",
            vec!["the block says 1 follow-up, the round has 2"],
        ),
        ("3 questions and 2 follow-ups, about 15 minutes.", vec![]),
        (
            "2 questions and 2 follow-ups, about 15 minutes.",
            vec!["the block says 2 questions, the round has 3"],
        ),
        (
            "3 questions, about 15 minutes.",
            vec!["the block says 0 follow-ups, the round has 2"],
        ),
        ("Three questions, about 15 minutes.", vec![]),
        // A round sent back for blank answers names them, and counts only those.
        ("2 questions still need an answer: Q1 and Q3.", vec![]),
    ];
    for (first_line, expected) in rows {
        let text = waiting_round(first_line, 3, 2);
        let line = line_in(&text, &format!("> {first_line}"));
        let expected: Vec<String> = expected
            .iter()
            .map(|message| format!("warning: {ROUND}:{line}: {message}"))
            .collect();

        let problems = round_problems(&text);

        assert_eq!(summary(&problems), expected, "{first_line}");
        assert!(
            problems.iter().all(|p| p.rule == "block.count"),
            "{problems:?}"
        );
    }
}

/// US1.5, R2, and review focus 4: a sentence over 25 words, on its own line, outside quotes,
/// tables, code, links' text, and the answers.
#[test]
fn a_long_sentence_is_reported_on_its_line() {
    // Each row replaces a text of the round, `LONG` standing for the sentence of 31 words, and
    // gives the start of the line the warning is on, or none.
    let rows: [(&str, &str, &str, Option<&str>); 14] = [
        (
            "an option",
            "**A (recommended). One.**",
            "**A (recommended). LONG**",
            Some("- **A (recommended). "),
        ),
        (
            "a nested item, second in its list",
            "  - [pro] p\n",
            "  - [pro] p\n  - [con] LONG\n",
            Some("  - [con] word1"),
        ),
        (
            "the second line of a paragraph",
            "A goal.\n",
            "A goal. Short.\nLONG\n",
            Some("word1 "),
        ),
        (
            "a line after a sentence holding the first word",
            "A goal.\n",
            "Short word1 here.\nLONG\n",
            Some("word1 "),
        ),
        (
            "a line after code holding the first word in a longer one",
            "A goal.\n",
            "Short here. `password1s`\nLONG\n",
            Some("word1 "),
        ),
        (
            "the block",
            "> - A point.\n",
            "> - A point. LONG\n",
            Some("> - A point. "),
        ),
        (
            "a settled point",
            "- **A point** settled.",
            "- **A point** settled. LONG",
            Some("- **A point** "),
        ),
        (
            "a question's example",
            "Why.\n",
            "Why.\n\nExample: short. LONG\n",
            Some("Example: short. word1"),
        ),
        ("a quote", "Why.\n", "Why.\n\n> LONG\n", None),
        (
            "a table",
            "Why.\n",
            "Why.\n\n| A |\n| - |\n| LONG |\n",
            None,
        ),
        ("code", "Why.\n", "Why.\n\n```\nLONG\n```\n", None),
        (
            "a link's text",
            "Why.\n",
            "Why it matters: [LONG](proposal.md).\n",
            None,
        ),
        ("an answer", "**Answer:**\n", "**Answer:** LONG\n", None),
        ("the notes", "**Notes:**\n", "**Notes:** LONG\n", None),
    ];
    for (name, from, to, line_start) in rows {
        let text = waiting_round("2 questions, about 10 minutes.", 2, 0).replacen(
            from,
            &to.replace("LONG", &sentence(31)),
            1,
        );
        let expected: Vec<String> = line_start
            .map(|start| {
                let line = text.lines().position(|l| l.starts_with(start)).unwrap() + 1;
                format!("warning: {ROUND}:{line}: a sentence of 31 words: split it at 25")
            })
            .into_iter()
            .collect();

        let problems = round_problems(&text);

        assert_eq!(summary(&problems), expected, "{name}");
        assert!(
            problems.iter().all(|p| p.rule == "writing.sentence"),
            "{name}: {problems:?}"
        );
    }
}

/// A sentence of 25 words is at the limit, and is not reported.
#[test]
fn a_sentence_of_25_words_is_kept() {
    let text = waiting_round("1 question, about 5 minutes.", 1, 0).replacen(
        "A goal.\n",
        &format!("{}\n", sentence(25)),
        1,
    );

    assert_eq!(summary(&round_problems(&text)), Vec::<String>::new());
}

/// US1.6: a block of 8 items, reported on the eighth.
#[test]
fn a_block_of_more_than_7_items_is_reported() {
    let items: String = (2..=8).map(|i| format!("> - Point {i}.\n")).collect();
    let text = waiting_round("1 question, about 5 minutes.", 1, 0).replacen(
        "> - A point.\n",
        &format!("> - A point.\n{items}"),
        1,
    );
    let line = line_in(&text, "> - Point 8.");

    let problems = round_problems(&text);

    assert_eq!(
        summary(&problems),
        [format!(
            "warning: {ROUND}:{line}: the block has 8 items: keep at most 7"
        )]
    );
    assert_eq!(problems[0].rule, "block.items");
    let seven = text.replacen("> - Point 8.\n", "", 1);
    assert_eq!(summary(&round_problems(&seven)), Vec::<String>::new());
}

/// The warnings run on waiting rounds only.
#[test]
fn an_answered_round_has_no_warning() {
    let items: String = (2..=8).map(|i| format!("> - Point {i}.\n")).collect();
    let text = common::texts::clarifications("answered", "Answered on 2026-10-18.", &["A"])
        .replacen(
            "> - A point.\n",
            &format!("> - A point. {}\n{items}", sentence(31)),
            1,
        )
        .replacen("A goal.", &sentence(40), 1);

    assert_eq!(summary(&round_problems(&text)), Vec::<String>::new());
}

/// The fixture rounds checked by `every_fixture_round_passes`, from the repository's top level.
/// The repository-branch copies of the example, under `fixtures/repo/branches/`, are checked in
/// place, where their fixture repository lacks the discovery, the priorities, and the
/// constitution they link to: for them only, `links.file` problems are left out. So are those of
/// the merge-chats round, copied from this repository's history, whose folder lacks the discovery
/// and the files it links to. The layout-look round, trimmed to Q4 and Q5 for the tests that name
/// them, is checked by `the_trimmed_round_fails_only_its_numbering`. The rounds of
/// `fixtures/specs/` are stubs for the workspace's tests, and `fixtures/broken/` is broken on
/// purpose: neither is listed.
const FIXTURE_ROUNDS: [&str; 8] = [
    "fixtures/round-mockup/clarifications-01.md",
    "fixtures/round-merge-chats/clarifications-01.md",
    "fixtures/settled-comments/clarifications-01.md",
    "fixtures/preview/feature/specs/2026-10-20-sidebar-resize/clarifications-01.md",
    "fixtures/repo/branches/2026-10-06-recurring-tasks/specs/2026-10-06-recurring-tasks/clarifications-01.md",
    "fixtures/repo/branches/2026-10-11-web-ui/specs/2026-10-11-web-ui/clarifications-01.md",
    "fixtures/repo/branches/2026-10-12-cli-tuis/specs/2026-10-12-cli-tuis/clarifications-01.md",
    "fixtures/repo/branches/2026-10-13-plan-review/specs/2026-10-13-plan-review/clarifications-01.md",
];

/// The layout-look round keeps its block, Context, Q4, Q5, and settled points: its count and its
/// numbering are the only problems, but for its links, as the merge-chats round's.
#[test]
fn the_trimmed_round_fails_only_its_numbering() {
    let repository = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let path = "fixtures/round-layout-look/clarifications-01.md";
    let problems: Vec<Problem> = check::check(&repository, &repository.join(path))
        .unwrap()
        .into_iter()
        .filter(|p| p.rule != "links.file")
        .collect();

    assert_eq!(
        summary(&problems),
        [
            format!("warning: {path}:9: the block says 12 questions, the round has 2"),
            format!("{path}:84: Q4 should be Q1"),
            format!("{path}:116: Q5 should be Q2"),
        ]
    );
}

/// US1.8 and SC-002: the example round, the templates, and every fixture round report neither a
/// problem nor a warning. The template is checked in the example, which covers the
/// rounds template itself; the fixture rounds in place, as `FIXTURE_ROUNDS` says.
#[test]
fn every_fixture_round_passes() {
    let repository = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    for path in FIXTURE_ROUNDS {
        let in_branch = path.starts_with("fixtures/repo/branches/")
            || path.starts_with("fixtures/round-merge-chats/");
        let problems: Vec<Problem> = check::check(&repository, &repository.join(path))
            .unwrap()
            .into_iter()
            .filter(|p| !(in_branch && p.rule == "links.file"))
            .collect();

        assert_eq!(summary(&problems), Vec::<String>::new(), "{path}");
    }
    let example = Example::new();
    let template = repository_file(
        "skills/uraeda/assets/templates/specs/YYYY-MM-DD-feature-slug/clarifications-01.md",
    )
    .replace("#topic", "#next-due-date")
    .replace("#finding", "#next-due-date");
    example.write(ROUND, &template);
    let template_problems: Vec<Problem> = example
        .problems()
        .into_iter()
        .filter(|p| p.file == ROUND)
        .collect();
    assert_eq!(
        summary(&template_problems),
        Vec::<String>::new(),
        "template"
    );
    assert_eq!(summary(&Example::new().problems()), Vec::<String>::new());
}

/// SC-005: the example round, measured as if it waited, has no sentence over 25 words and at most
/// 7 block items.
#[test]
fn the_example_round_holds_to_the_writing_limits() {
    let example = Example::new();
    let text = example
        .read(ROUND)
        .replacen("status: answered", "status: awaiting-human", 1)
        .replacen("> [!NOTE]", "> [!IMPORTANT]", 1);

    assert_eq!(summary(&round_problems(&text)), Vec::<String>::new());
}

/// US1.8, for a change: the example change's round waits for the human, and reports neither a
/// problem nor a warning. A change has no discovery file, so its Sources link none.
#[test]
fn the_example_change_round_passes() {
    let example = Example::new();
    let path = format!("{CHANGE}/clarifications-01.md");
    let text = example.read(&path);
    let problems: Vec<Problem> = example
        .problems()
        .into_iter()
        .filter(|p| p.file == path)
        .collect();

    assert_eq!(summary(&problems), Vec::<String>::new());
    assert!(text.contains("status: awaiting-human"));
    assert!(text.contains("> [!IMPORTANT]"));
    assert!(!text.contains("discovery-0"), "a change has no discovery");
}

const SPEC: &str = "specs/2026-10-06-recurring-tasks/spec.md";

impl Example {
    /// Sets the example spec waiting for the human, its block an `> [!IMPORTANT]` one.
    fn waiting(&self, path: &str) {
        self.edit(path, "status: approved", "status: awaiting-human");
        self.edit(path, "> [!NOTE]", "> [!IMPORTANT]");
        self.edit(path, "> Approved on 2026-10-09.", "> About 10 minutes.");
    }

    /// Adds a paragraph of `count` words at the end of the level-2 section `heading`.
    fn append_words(&self, path: &str, heading: &str, count: usize) {
        let text = self.read(path);
        let start = text.find(&format!("\n{heading}\n")).unwrap() + 1;
        let end = text[start..]
            .find("\n## ")
            .map_or(text.len(), |at| start + at + 1);
        let words = vec!["word"; count].join(" ");
        let text = format!("{}{words}\n\n{}", &text[..end], &text[end..]);
        self.write(path, &text);
    }

    fn warnings(&self) -> Vec<String> {
        let warnings: Vec<Problem> = self
            .problems()
            .into_iter()
            .filter(|p| p.severity == Severity::Warning)
            .collect();
        summary(&warnings)
    }
}

/// US1 2: a waiting spec whose reviewed part runs past 2,500 words warns, with the count.
#[test]
fn a_long_waiting_spec_is_reported() {
    let example = Example::new();
    example.waiting(SPEC);
    let words = check::reviewed_words(&example.read(SPEC));
    example.append_words(SPEC, "## Architecture", 3_100 - words);

    let problems = example.problems();

    assert_eq!(check::reviewed_words(&example.read(SPEC)), 3_100);
    assert_eq!(
        summary(&problems),
        [format!(
            "warning: {SPEC}: the spec's reviewed part is 3,100 words: aim at 2,000"
        )]
    );
    assert_eq!(problems[0].rule, "spec.length");
}

/// A spec at the limit, or an answered one past it, does not warn.
#[test]
fn a_spec_at_the_limit_or_approved_is_not_reported() {
    let at_limit = Example::new();
    at_limit.waiting(SPEC);
    let words = check::reviewed_words(&at_limit.read(SPEC));
    at_limit.append_words(SPEC, "## Architecture", check::SPEC_WORDS - words);
    let approved = Example::new();
    approved.append_words(SPEC, "## Architecture", 3_000);

    assert_eq!(at_limit.warnings(), Vec::<String>::new());
    assert_eq!(approved.warnings(), Vec::<String>::new());
}

/// US1: the reviewed part leaves out the "More scenarios" lists and `## History`.
#[test]
fn more_scenarios_and_history_are_not_reviewed() {
    let example = Example::new();
    let before = check::reviewed_words(&example.read(SPEC));
    let more = format!("\n2. {}\n", vec!["word"; 600].join(" "));
    example.edit(
        SPEC,
        "\n1. **Given** a repeating task, **When** the user picks \"never\", **Then** it stops repeating, keeps\n   its due date, and loses the icon.\n",
        &format!("\n1. **Given** a repeating task, **When** the user picks \"never\", **Then** it stops repeating, keeps\n   its due date, and loses the icon.{more}"),
    );
    example.append_words(SPEC, "## History", 600);

    assert_eq!(check::reviewed_words(&example.read(SPEC)), before);
    example.append_words(SPEC, "## Risk tier", 600);
    assert_eq!(check::reviewed_words(&example.read(SPEC)), before + 600);
}

/// The reviewed part counts a link's text, as a decision's title in its item is read: code and
/// images are left out.
#[test]
fn a_links_text_is_reviewed() {
    let example = Example::new();
    let before = check::reviewed_words(&example.read(SPEC));

    example.append_words(SPEC, "## Risk tier", 0);
    example.edit(
        SPEC,
        "## Risk tier\n",
        "## Risk tier\n\nSee [the task storage decision](../decisions/task-storage.md) and `code words here`.\n",
    );

    assert_eq!(check::reviewed_words(&example.read(SPEC)), before + 6);
}

/// US1 more 2: a waiting spec's block of 8 items warns on the eighth, and its first line is no
/// round's count.
#[test]
fn a_spec_block_of_8_items() {
    let example = Example::new();
    example.waiting(SPEC);
    example.edit(
        SPEC,
        "> - Risk tier `high`",
        "> - One more point.\n> - Another point.\n> - Risk tier `high`",
    );
    example.edit(
        SPEC,
        "> About 10 minutes.",
        "> About 10 minutes, 3 questions.",
    );
    let line = example
        .read(SPEC)
        .lines()
        .position(|l| l.starts_with("> - Risk tier `high`"))
        .unwrap()
        + 1;

    let problems = example.problems();

    assert_eq!(
        summary(&problems),
        [format!(
            "warning: {SPEC}:{line}: the block has 8 items: keep at most 7"
        )]
    );
    assert_eq!(problems[0].rule, "block.items");
}

/// US8 more 1: an edge case's importance is high, normal, or niche, whatever its case.
#[test]
fn an_edge_case_of_unknown_importance() {
    let example = Example::new();
    example.edit(
        SPEC,
        "| Normal     | A repeating task is deleted",
        "| Urgent     | A repeating task is deleted",
    );
    let line = example
        .read(SPEC)
        .lines()
        .position(|l| l.starts_with("| Urgent"))
        .unwrap()
        + 1;

    let problems = example.problems();

    assert_eq!(
        summary(&problems),
        [format!(
            "{SPEC}:{line}: importance is high, normal, or niche"
        )]
    );
    assert_eq!(problems[0].rule, "edges.importance");
    assert_eq!(problems[0].severity, Severity::Error);
}

/// The line of the edited example's spec starting with `start`.
fn edited_line(example: &Example, start: &str) -> usize {
    let spec = example.read(SPEC);
    spec.lines().position(|l| l.starts_with(start)).unwrap() + 1
}

/// An item of `## Your review` the page cannot read, a bare "Done." or a comment number not in
/// bold, is reported, since the page would draw nothing for it.
#[test]
fn an_answer_the_page_cannot_read() {
    for (written, line) in [
        ("- Done.", "- Done."),
        (
            "- C3 (a sync option): declined. Local-only.",
            "- C3 (a sync",
        ),
    ] {
        let example = Example::new();
        example.edit(
            SPEC,
            "- **C2** (undo too short): done.",
            &format!("{written}\n- **C2** (undo too short): done."),
        );
        let at = edited_line(&example, line);

        let problems = example.problems();

        assert_eq!(
            summary(&problems),
            [format!(
                "{SPEC}:{at}: an answer reads **C1** (the comment in a few words): done or declined"
            )]
        );
        assert_eq!(problems[0].rule, "review.answer");
        assert_eq!(problems[0].severity, Severity::Error);
    }
}

/// An item of `## Decisions` the page cannot read is reported: a wikilink in place of the link to
/// the decision's file, an unknown lead, or a removed decision without its file name in code.
#[test]
fn a_decision_item_the_page_cannot_read() {
    for (written, line) in [
        (
            "- **New: [[repeating-tasks]]**. A repeating task is one task.",
            "- **New: [[repeating",
        ),
        (
            "- **Dropped: [Due dates](../decisions/due-dates.md)**. No.",
            "- **Dropped",
        ),
        ("- **Removed: Due dates**. It goes.", "- **Removed"),
        ("- Due dates change.", "- Due dates"),
    ] {
        let example = Example::new();
        example.edit(
            SPEC,
            "- **New: [Due dates]",
            &format!("{written}\n- **New: [Due dates]"),
        );
        let at = edited_line(&example, line);

        let problems = example.problems();

        assert_eq!(
            summary(&problems),
            [format!(
                "{SPEC}:{at}: a decision item opens with a bold New:, Changed:, or Removed:, and links its file in specs/decisions/"
            )],
            "{written}"
        );
        assert_eq!(problems[0].rule, "decisions.item");
        assert_eq!(problems[0].severity, Severity::Error);
    }
}

const DECISION: &str = "specs/decisions/task-storage.md";

/// `count` rules, each with its case, one with a nested item.
fn rules(count: usize) -> String {
    (1..=count)
        .map(|n| format!("- Rule {n} holds. _So:_ a case.\n"))
        .collect::<String>()
        .replacen(
            "- Rule 1 holds. _So:_ a case.\n",
            "- Rule 1 holds. _So:_ a case.\n  - A nested point.\n  - Another.\n",
            1,
        )
}

fn with_rules(example: &Example, rules: &str) {
    let text = example.read(DECISION);
    let start = text.find("## Rules\n\n").unwrap() + "## Rules\n\n".len();
    let end = text.find("\n## Why").unwrap();
    example.write(
        DECISION,
        &format!("{}{rules}{}", &text[..start], &text[end..]),
    );
}

/// A decision of more rules than its limit warns on its `## Rules` heading, saying to cut or to move
/// them to a guide; nested items are no rules.
#[test]
fn a_decision_of_too_many_rules() {
    let example = Example::new();
    with_rules(&example, &rules(check::DECISION_RULES + 2));
    let line = line_in(&example.read(DECISION), "## Rules");

    let problems = example.problems();

    assert_eq!(
        summary(&problems),
        [format!(
            "warning: {DECISION}:{line}: 10 rules: a decision this long holds a spec or a guide, so \
             cut rules or move them to a guide"
        )]
    );
    assert_eq!(problems[0].rule, "decision.rules");
    let at_the_limit = Example::new();
    with_rules(&at_the_limit, &rules(check::DECISION_RULES));
    assert_eq!(at_the_limit.warnings(), Vec::<String>::new());
}

/// A rule with no case after `_So:_` warns on its line; a case in emphasis of either mark counts,
/// and "So:" outside emphasis or in code does not.
#[test]
fn a_rule_with_no_case() {
    let example = Example::new();
    with_rules(
        &example,
        "- A rule holds. _So:_ a case.\n- Another holds. *So:* a case.\n- A third holds.\n\
         - A fourth holds. So: not emphasized.\n- A fifth holds. `_So:_` in code.\n",
    );
    let text = example.read(DECISION);
    let lines = [
        "- A third holds.",
        "- A fourth holds. So: not emphasized.",
        "- A fifth holds. `_So:_` in code.",
    ]
    .map(|rule| line_in(&text, rule));

    let problems = example.problems();

    assert_eq!(
        summary(&problems),
        lines.map(|line| format!(
            "warning: {DECISION}:{line}: a rule with no case: add one after _So:_, as an agent \
             would meet it"
        ))
    );
    assert!(problems.iter().all(|p| p.rule == "decision.example"));
}

/// A decision that opens with no quote, the human's words, is not a problem.
#[test]
fn a_decision_without_a_quote_has_no_problem() {
    let example = Example::new();
    let text = example.read(DECISION);
    let quote = text
        .lines()
        .find(|line| line.starts_with("> "))
        .expect("the example's decision opens with a quote");
    example.write(DECISION, &text.replace(&format!("{quote}\n\n"), ""));

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// Replaces the body of the decision's `heading` section, up to the next level-2 heading.
fn with_section(example: &Example, heading: &str, body: &str) {
    let text = example.read(DECISION);
    let start = text.find(&format!("{heading}\n\n")).unwrap() + heading.len() + 2;
    let end = text[start..]
        .find("\n## ")
        .map_or(text.len(), |at| start + at + 1);
    example.write(
        DECISION,
        &format!("{}{body}\n{}", &text[..start], &text[end..]),
    );
}

/// `count` words, each its own, as one sentence.
fn words(count: usize) -> String {
    let words: Vec<String> = (1..=count).map(|n| format!("word{n}")).collect();
    format!("{}.\n", words.join(" "))
}

/// `count` items of a list.
fn items(count: usize) -> String {
    (1..=count).map(|n| format!("- Item {n}.\n")).collect()
}

/// Each limit warns one past it, on the section to cut, saying to cut and never to split the
/// topic, and a decision at every limit warns nothing.
#[test]
fn each_decision_limit() {
    type Break = fn(&Example);
    let rows: Vec<(&str, Break, &str, String)> = vec![
        (
            "decision.why",
            |e| {
                with_section(
                    e,
                    "## Why",
                    &format!("{}\n{}\n- {}", words(40), words(30), words(11)),
                )
            },
            "## Why",
            "81 words: keep the reason under 80, and cut the rest or move it to a guide".into(),
        ),
        (
            "decision.alternatives",
            |e| with_section(e, "## Alternatives considered", &items(4)),
            "## Alternatives considered",
            "4 alternatives: keep at most 3, the ones an agent could propose again, and cut the rest"
                .into(),
        ),
        (
            "decision.rules",
            |e| with_rules(e, &format!("> ## A quoted heading\n\n{}", rules(9))),
            "## Rules",
            "9 rules: a decision this long holds a spec or a guide, so cut rules or move them to a guide"
                .into(),
        ),
    ];
    for (rule, break_it, at, message) in rows {
        let example = Example::new();
        break_it(&example);
        let line = line_in(&example.read(DECISION), at);

        let problems = example.problems();

        let found: Vec<&Problem> = problems.iter().filter(|p| p.rule == rule).collect();
        assert_eq!(
            summary(&found.into_iter().cloned().collect::<Vec<_>>()),
            [format!("warning: {DECISION}:{line}: {message}")],
            "{rule}"
        );
        assert!(!message.contains("split"), "{rule}");
    }
    let limits = Example::new();
    let why = words(79).replace(".\n", "");
    with_section(
        &limits,
        "## Why",
        &format!("{why} [history](../2026-10-06-recurring-tasks/discovery-01.md#date-handling).\n"),
    );
    with_section(
        &limits,
        "## Alternatives considered",
        &items(check::DECISION_ALTERNATIVES),
    );
    with_rules(
        &limits,
        "- Code never calls `So:` directly. _So:_ a lint refuses it.\n",
    );
    assert_eq!(limits.warnings(), Vec::<String>::new());
}

/// US1 3: the example spec and its data model report neither a problem nor a warning, the spec
/// measured as if it waited too.
#[test]
fn the_example_and_its_data_model_have_no_problem_nor_warning() {
    let example = Example::new();
    let data_model = format!("{FEATURE}/data-model.md");
    assert!(example.root().join(&data_model).is_file());
    let mine = |problems: Vec<Problem>| -> Vec<String> {
        let mine: Vec<Problem> = problems
            .into_iter()
            .filter(|p| p.file == SPEC || p.file == data_model)
            .collect();
        summary(&mine)
    };

    assert_eq!(mine(example.problems()), Vec::<String>::new());
    let waiting = Example::new();
    waiting.waiting(SPEC);
    assert_eq!(mine(waiting.problems()), Vec::<String>::new());
}

/// SC-001: the example spec's reviewed part is at most 2,000 words.
#[test]
fn the_example_spec_is_at_most_2000_words() {
    let text = repository_file(&format!("skills/uraeda/assets/example/{SPEC}"));

    let words = check::reviewed_words(&text);

    assert!(words <= 2_000, "{words} words");
}

/// US3 1, SC-001, SC-004: the repository's decisions warn nothing on their shape, and each Why
/// links one record at most. Each decision is held short by its shape's limits, not by a budget
/// over the whole ledger.
#[test]
fn the_ledger_reads_alone() {
    let repository = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("../..");
    let decisions = repository.join("specs/decisions");

    let problems = check::check(&repository, &decisions).unwrap();

    let shape: Vec<&Problem> = problems
        .iter()
        .filter(|p| p.rule.starts_with("decision.") && p.rule != "decision.unapproved")
        .collect();
    assert!(shape.is_empty(), "{shape:#?}");
    for entry in fs::read_dir(&decisions).unwrap() {
        let path = entry.unwrap().path();
        let text = fs::read_to_string(&path).unwrap();
        let why = text.split("\n## Why\n").nth(1).unwrap_or_default();
        let why = why.split("\n## ").next().unwrap();
        let records = why.matches("](../done/").count() + why.matches("](/specs/done/").count();
        // The UI look's Why links the reading pass's question as well as its history, as the reading
        // pass approved it: the human's to trim or keep.
        let most = if path.ends_with("ui-look.md") { 2 } else { 1 };
        assert!(
            records <= most,
            "{records} records linked from a Why:\n{why}"
        );
    }
}

/// The library check runs only for a hard piece that many projects need: a discovery without its
/// **Libraries** finding is no problem, so a round written before the check stays valid.
#[test]
fn a_discovery_without_a_libraries_finding_is_no_problem() {
    let example = Example::new();
    let path = format!("{FEATURE}/discovery-01.md");
    let discovery = example.read(&path);
    let start = discovery.find("### Libraries\n").unwrap();
    let end = discovery.find("## The code\n").unwrap();
    example.write(
        &path,
        &format!("{}{}", &discovery[..start], &discovery[end..]),
    );

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// A record is history: a link to a file removed since is no problem.
#[test]
fn a_records_link_to_a_removed_file_is_no_problem() {
    let example = Example::new();
    let record = example.read(RECORD);
    let linked =
        format!("{record}\nThe [old guide](/docs/removed.md) and [a spec](/specs/gone.md).\n");
    example.write(RECORD, &linked);

    assert_eq!(summary(&example.problems()), Vec::<String>::new());
}

/// What the workflow no longer keeps in git is reported where it is: the priorities, the inbox and
/// its triage, the proposals and notes folders, and a review's findings file.
#[test]
fn what_the_workflow_removed_is_reported() {
    let example = Example::new();
    for path in [
        "specs/PRIORITIES.md",
        "specs/INBOX.md",
        "specs/INBOX-TRIAGE.md",
        "specs/proposals/tags.md",
        "specs/notes/idea.md",
        &format!("{FEATURE}/findings-01.md"),
    ] {
        example.write(path, "# Old\n");
    }

    let problems = example.problems();
    let removed: Vec<&str> = problems
        .iter()
        .filter(|p| p.rule == "layout.removed")
        .map(|p| p.file.as_str())
        .collect();

    assert_eq!(
        removed,
        [
            "specs/2026-10-06-recurring-tasks/findings-01.md",
            "specs/INBOX-TRIAGE.md",
            "specs/INBOX.md",
            "specs/PRIORITIES.md",
            "specs/notes",
            "specs/proposals",
        ]
    );
    assert_eq!(problems.len(), removed.len(), "{problems:?}");
}
