//! A round's notes: its free notes, and the comments on its settled points, written at their end.

use super::{AnswerError, NOTES, check_lines, closed, replace_after};

/// The `**Notes:**` line and its text, when the file has one. Its code blocks are kept as written:
/// a heading in one does not end the notes.
pub fn notes(text: &str) -> Option<(usize, String)> {
    let mut found: Option<(usize, String)> = None;
    let mut in_code = false;
    for (index, line) in text.lines().enumerate() {
        let fence = crate::files::is_fence(line);
        let code = in_code || fence;
        in_code ^= fence;
        if !code && line.starts_with('#') {
            if found.is_some() {
                break;
            }
            continue;
        }
        let marker = (!code)
            .then(|| NOTES.iter().find_map(|marker| line.strip_prefix(marker)))
            .flatten();
        if let Some(rest) = marker {
            found = Some((index + 1, rest.trim().to_string()));
        } else if let Some((_, notes)) = found.as_mut() {
            notes.push('\n');
            notes.push_str(line);
        }
    }
    found.map(|(line, notes)| (line, notes.trim().to_string()))
}

/// The bold subject a top-level bullet starts with, `- **<subject>**`, trimmed, and the text after
/// it, without the `:` that follows the subject.
fn comment_bullet(line: &str) -> Option<(&str, &str)> {
    let (subject, rest) = line.strip_prefix("- **")?.split_once("**")?;
    let rest = rest.strip_prefix(':').unwrap_or(rest);
    Some((subject.trim(), rest.trim()))
}

/// Whether a line of the notes continues the bullet above it: indented, and not blank.
fn continues(line: &str) -> bool {
    line.starts_with([' ', '\t']) && !line.trim().is_empty()
}

/// The notes split into the free notes and the comments on settled points: the top-level bullets
/// whose bold start is one of `subjects`, as `(subject, text)`, in order. A comment's further lines
/// are its indented lines, and the blank lines between them; every other line is free notes.
pub fn split_notes(notes: &str, subjects: &[String]) -> (String, Vec<(String, String)>) {
    let lines: Vec<&str> = notes.lines().collect();
    let mut free: Vec<&str> = Vec::new();
    let mut comments = Vec::new();
    let mut in_code = false;
    // Whether the free notes' last line came before a comment taken out of them.
    let mut after_comment = false;
    let mut index = 0;
    while index < lines.len() {
        let line = lines[index];
        index += 1;
        if crate::files::is_fence(line) {
            in_code = !in_code;
        }
        let bullet = comment_bullet(line).filter(|(subject, _)| {
            !in_code && subjects.iter().any(|known| known.trim() == *subject)
        });
        let Some((subject, first)) = bullet else {
            let blank = line.trim().is_empty();
            // The blank lines around a comment taken out of the free notes are kept once.
            if !(blank && after_comment && free.last().is_none_or(|last| last.trim().is_empty())) {
                free.push(line);
            }
            after_comment &= blank;
            continue;
        };
        let mut text = vec![first.to_string()];
        while index < lines.len() {
            let blanks = lines[index..]
                .iter()
                .take_while(|line| line.trim().is_empty())
                .count();
            if !lines
                .get(index + blanks)
                .is_some_and(|line| continues(line))
            {
                break;
            }
            text.extend((0..blanks).map(|_| String::new()));
            let line = lines[index + blanks];
            let unindented = line
                .strip_prefix("  ")
                .or_else(|| line.strip_prefix('\t'))
                .unwrap_or_else(|| line.trim_start());
            text.push(unindented.to_string());
            index += blanks + 1;
        }
        comments.push((subject.to_string(), text.join("\n").trim().to_string()));
        after_comment = true;
    }
    (free.join("\n").trim().to_string(), comments)
}

/// The notes from the free notes and the comments on settled points: the free notes, a blank line,
/// then one bullet per comment, `- **<subject>**: <text>`, its further lines indented by two
/// spaces, and a comment starting with a code block on the line below its bullet. A fence the free notes or a comment leave open is closed at their end, so the comments
/// and the sections after the notes are not code.
pub fn join_notes(free: &str, comments: &[(String, String)]) -> String {
    let bullets: Vec<String> = comments
        .iter()
        .map(|(subject, text)| {
            let text = closed(text.trim()).replace('\n', "\n  ");
            if text.lines().next().is_some_and(crate::files::is_fence) {
                // A fence is one only at the start of its line: a code block starts below the
                // bullet.
                format!("- **{subject}**:\n  {text}")
            } else {
                format!("- **{subject}**: {text}")
            }
        })
        .collect();
    let free = closed(free.trim());
    match (free.is_empty(), bullets.is_empty()) {
        (_, true) => free,
        (true, false) => bullets.join("\n"),
        (false, false) => format!("{free}\n\n{}", bullets.join("\n")),
    }
}

/// A round's notes: the `**Notes:**` line, the free notes, the comments on settled points as
/// `(subject, text)`, and the subjects of the settled points, which take comments.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct RoundNotes {
    pub line: usize,
    pub free: String,
    pub comments: Vec<(String, String)>,
    pub subjects: Vec<String>,
    /// The subjects of the top-level bullets of the block under the title, in order, which take
    /// comments too: empty for a bullet with no words.
    pub bullets: Vec<String>,
}

/// The subject a comment on the round's `> [!IMPORTANT]` or `> [!NOTE]` block under its title is
/// written with: the callout's kind, as a word, `Important` or `Note`. A block after the first `##`
/// heading, or in a code block, is none.
pub fn block_subject(text: &str) -> Option<String> {
    let mut in_code = false;
    for line in text.lines() {
        let fence = crate::files::is_fence(line);
        in_code ^= fence;
        if in_code || fence {
            continue;
        }
        if line.starts_with("## ") {
            return None;
        }
        if let Some(kind) = line
            .strip_prefix("> [!")
            .and_then(|rest| rest.split_once(']'))
            .map(|(kind, _)| kind.trim().to_lowercase())
            .filter(|kind| !kind.is_empty())
        {
            let mut letters = kind.chars();
            let first = letters.next()?.to_uppercase();
            return Some(format!("{first}{}", letters.as_str()));
        }
    }
    None
}

/// What a bullet's first line says, without its markdown: links keep their text, and emphasis and
/// code marks go.
fn plain_line(line: &str) -> String {
    let mut out = String::new();
    let mut rest = line;
    while let Some(c) = rest.chars().next() {
        if c == ']'
            && let Some(target) = rest.strip_prefix("](")
            && let Some((_, after)) = target.split_once(')')
        {
            rest = after;
            continue;
        }
        rest = &rest[c.len_utf8()..];
        if !matches!(c, '*' | '`' | '[' | ']' | '_') {
            out.push(c);
        }
    }
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

/// The subject a comment on a bullet is written with: its words before the first `:` when they
/// are few, else its first five words.
fn bullet_subject(first_line: &str) -> String {
    let text = plain_line(first_line);
    let head = text.split_once(':').map_or("", |(head, _)| head.trim());
    let words = if (1..=6).contains(&head.split_whitespace().count()) {
        head.to_string()
    } else {
        text.split_whitespace()
            .take(5)
            .collect::<Vec<_>>()
            .join(" ")
    };
    words
        .trim_end_matches(|c: char| !c.is_alphanumeric())
        .chars()
        .take(48)
        .collect()
}

/// The subjects of the top-level bullets of the round's `> [!IMPORTANT]` or `> [!NOTE]` block, in
/// order, each a comment on one bullet is written with. A subject that is in `taken`, or that an
/// earlier bullet has, gets a number after it, and a bullet without words has none, so a subject
/// names one part of the round.
pub fn block_bullets(text: &str, taken: &[String]) -> Vec<String> {
    let mut in_code = false;
    let mut in_block = false;
    let mut subjects: Vec<String> = Vec::new();
    for line in text.lines() {
        let fence = crate::files::is_fence(line);
        in_code ^= fence;
        if in_code || fence {
            continue;
        }
        if line.starts_with("## ") {
            break;
        }
        if !in_block {
            in_block = line.starts_with("> [!");
            continue;
        }
        let Some(inner) = line.strip_prefix('>') else {
            break;
        };
        let Some(first) = inner.strip_prefix(" - ") else {
            continue;
        };
        let base = bullet_subject(first);
        if base.is_empty() {
            subjects.push(String::new());
            continue;
        }
        let mut subject = base.clone();
        let mut number = 1;
        while taken.contains(&subject) || subjects.contains(&subject) {
            number += 1;
            subject = format!("{base} {number}");
        }
        subjects.push(subject);
    }
    subjects
}

/// The notes of a round, split, when the file has a `**Notes:**` line.
pub fn round_notes(text: &str) -> Option<RoundNotes> {
    let (line, notes) = notes(text)?;
    let document = crate::files::document::parse(text, "");
    let mut subjects: Vec<String> = crate::files::items::settled_points(&document, line)
        .into_iter()
        .map(|point| point.subject)
        .collect();
    // The block's own subject, unless a settled point already has it.
    if let Some(subject) = block_subject(text)
        && !subjects.contains(&subject)
    {
        subjects.push(subject);
    }
    let bullets = block_bullets(text, &subjects);
    subjects.extend(bullets.iter().filter(|b| !b.is_empty()).cloned());
    let (free, comments) = split_notes(&notes, &subjects);
    Some(RoundNotes {
        line,
        free,
        comments,
        subjects,
        bullets,
    })
}

/// Writes the notes as the free notes, then the comments on settled points, as `join_notes` does.
pub fn set_notes(
    text: &str,
    free: &str,
    comments: &[(String, String)],
) -> Result<String, AnswerError> {
    let free = free.replace("\r\n", "\n");
    check_lines(&free)?;
    for (_, comment) in comments {
        check_lines(comment)?;
    }
    crate::files::with_unix_newlines(text, |text| {
        let (line, _) = notes(text).ok_or(AnswerError::NoNotesLine)?;
        let comments: Vec<(String, String)> = comments
            .iter()
            .map(|(subject, comment)| (subject.clone(), comment.replace("\r\n", "\n")))
            .collect();
        let joined = join_notes(&free, &comments);
        // Notes starting with a comment start on the line after the marker, as a list.
        let notes = if free.trim().is_empty() && !comments.is_empty() {
            format!("\n\n{joined}")
        } else {
            joined
        };
        Ok(replace_after(text, line, NOTES[0], &notes))
    })
}

#[cfg(test)]
mod tests {
    use super::{join_notes, round_notes, set_notes, split_notes};
    use crate::files::clarifications::set_answer;

    /// A notes text, its free notes, and its comments as `(subject, text)`.
    type Row<'a> = (&'a str, &'a str, &'a [(&'a str, &'a str)]);

    #[test]
    fn notes_split_into_free_notes_and_comments_and_join_back() {
        let subjects = ["Undoing a completion".to_string()];
        let rows: [Row; 5] = [
            ("Overall fine.", "Overall fine.", &[]),
            (
                "Overall fine.\n\n- **Undoing a completion**: Keep the undo.",
                "Overall fine.",
                &[("Undoing a completion", "Keep the undo.")],
            ),
            (
                "- **Undoing a completion**: Keep the undo.\n  Also for deletes.",
                "",
                &[("Undoing a completion", "Keep the undo.\nAlso for deletes.")],
            ),
            (
                "- **Nothing matches**: stays free.",
                "- **Nothing matches**: stays free.",
                &[],
            ),
            (
                "Intro\n- **Undoing a completion**: written by hand\nOutro",
                "Intro\nOutro",
                &[("Undoing a completion", "written by hand")],
            ),
        ];
        for (notes, free, comments) in rows {
            let comments: Vec<(String, String)> = comments
                .iter()
                .map(|(subject, text)| (subject.to_string(), text.to_string()))
                .collect();
            let split = split_notes(notes, &subjects);
            assert_eq!(split, (free.to_string(), comments.clone()), "{notes:?}");
            // What is written reads back as the same parts.
            let joined = join_notes(free, &comments);
            assert_eq!(
                split_notes(&joined, &subjects),
                (free.to_string(), comments),
                "{joined:?}"
            );
        }
    }

    #[test]
    fn the_block_under_the_title_takes_a_comment_under_its_kind() {
        let round =
            "# Round\n\n> [!IMPORTANT]\n>\n> 2 questions.\n\n## Context\n\nText.\n\n**Notes:**\n";
        assert_eq!(super::block_subject(round).as_deref(), Some("Important"));
        let note = round.replace("IMPORTANT", "NOTE");
        assert_eq!(super::block_subject(&note).as_deref(), Some("Note"));
        // A callout after the first section, or in code, is no round block.
        let late = "# Round\n\n## Context\n\n> [!NOTE]\n\n**Notes:**\n";
        assert_eq!(super::block_subject(late), None);
        let code = "# Round\n\n```\n> [!NOTE]\n```\n\n**Notes:**\n";
        assert_eq!(super::block_subject(code), None);
        let written = set_notes(round, "", &owned(&[("Important", "Too long.")])).unwrap();
        let read = round_notes(&written).unwrap();
        assert_eq!(read.comments, owned(&[("Important", "Too long.")]));
        assert_eq!(read.free, "");
    }

    #[test]
    fn each_bullet_of_the_block_takes_a_comment_under_its_first_words() {
        let round = "# Round\n\n> [!IMPORTANT]\n>\n> 2 questions.\n>\n\
            > - Verdict: worth building,\n>   with changes.\n\
            > - Open the [five mockups](mockups/compare.html) before the questions.\n\
            > - **Verdict**: again.\n> - Three answers last beyond this feature, and more.\n\
            \n## Context\n\nText.\n\n**Notes:**\n";
        let taken = owned_subjects(&["Important"]);
        assert_eq!(
            super::block_bullets(round, &taken),
            owned_subjects(&[
                "Verdict",
                "Open the five mockups before",
                "Verdict 2",
                "Three answers last beyond this"
            ])
        );
        let written = set_notes(round, "", &owned(&[("Verdict 2", "Same.")])).unwrap();
        let read = round_notes(&written).unwrap();
        assert_eq!(read.comments, owned(&[("Verdict 2", "Same.")]));
        assert_eq!(read.free, "");
    }

    fn owned_subjects(subjects: &[&str]) -> Vec<String> {
        subjects.iter().map(ToString::to_string).collect()
    }

    /// Free notes and comments written, then the free notes and comments they read back as.
    type Written<'a> = (
        &'a str,
        &'a [(&'a str, &'a str)],
        &'a str,
        &'a [(&'a str, &'a str)],
    );

    fn owned(comments: &[(&str, &str)]) -> Vec<(String, String)> {
        comments
            .iter()
            .map(|(subject, text)| (subject.to_string(), text.to_string()))
            .collect()
    }

    #[test]
    fn code_blocks_in_the_notes_are_kept_as_written() {
        let round = "## Settled without the human\n\n- **A point** settled.\n\n**Notes:**\n";
        let code = "See:\n\n```\n## Not a heading\n- **A point**: not a comment\n```\n\nAfter.";
        let fenced = "```sh\n# a shell comment\n```\n\nAfter.";
        let rows: [Written; 8] = [
            // Code in the free notes, a heading and a bullet in it, with no comment.
            (code, &[], code, &[]),
            // Code in the free notes, then a comment.
            (
                code,
                &[("A point", "Keep it.")],
                code,
                &[("A point", "Keep it.")],
            ),
            // Code in a comment.
            (
                "Fine.",
                &[(
                    "A point",
                    "Try:\n\n```\nlet x = 1;\n\n  indented\n```\n\nThen.",
                )],
                "Fine.",
                &[(
                    "A point",
                    "Try:\n\n```\nlet x = 1;\n\n  indented\n```\n\nThen.",
                )],
            ),
            // An unclosed fence in the free notes is closed before the comments, which it hid.
            (
                "See:\n\n~~~\ncode",
                &[("A point", "Keep it.")],
                "See:\n\n~~~\ncode\n~~~",
                &[("A point", "Keep it.")],
            ),
            // An unclosed fence with no comment after it is closed too: a section may follow.
            ("See:\n\n```\ncode", &[], "See:\n\n```\ncode\n```", &[]),
            // Notes starting with a code block, which starts on the line after the marker.
            (fenced, &[], fenced, &[]),
            (
                fenced,
                &[("A point", "Keep it.")],
                fenced,
                &[("A point", "Keep it.")],
            ),
            // A comment starting with a code block, which starts on the line below its bullet.
            (
                "Fine.",
                &[("A point", fenced)],
                "Fine.",
                &[("A point", fenced)],
            ),
        ];
        for (free, comments, read_free, read_comments) in rows {
            let written = set_notes(round, free, &owned(comments)).unwrap();
            let read = round_notes(&written).unwrap();
            assert_eq!(
                (read.free.as_str(), read.comments),
                (read_free, owned(read_comments)),
                "{written:?}"
            );
            // Saving the free notes read keeps the file as it is.
            assert_eq!(set_answer(&written, "notes", read_free).unwrap(), written);
        }
    }

    #[test]
    fn a_fence_left_open_in_the_notes_is_closed_before_what_follows() {
        let round = "## Settled without the human\n\n- **A point** settled.\n\n**Notes:**\n\n## Later\n\nKept.\n";
        let rows: [Written; 4] = [
            ("See:\n\n```\ncode", &[], "See:\n\n```\ncode\n```", &[]),
            (
                "Fine.",
                &[("A point", "Try:\n\n~~~\ncode")],
                "Fine.",
                &[("A point", "Try:\n\n~~~\ncode\n~~~")],
            ),
            (
                "```\ncode",
                &[("A point", "Try:\n\n```\nmore")],
                "```\ncode\n```",
                &[("A point", "Try:\n\n```\nmore\n```")],
            ),
            (
                "",
                &[("A point", "```\ncode\n```")],
                "",
                &[("A point", "```\ncode\n```")],
            ),
        ];
        for (free, comments, read_free, read_comments) in rows {
            let written = set_notes(round, free, &owned(comments)).unwrap();
            assert!(written.ends_with("\n\n## Later\n\nKept.\n"), "{written:?}");
            let read = round_notes(&written).unwrap();
            assert_eq!(
                (read.free.as_str(), read.comments.clone()),
                (read_free, owned(read_comments)),
                "{written:?}"
            );
            // Saving the notes read keeps the file as it is, the section after them too.
            assert_eq!(
                set_notes(&written, &read.free, &read.comments).unwrap(),
                written
            );
        }
    }
}
