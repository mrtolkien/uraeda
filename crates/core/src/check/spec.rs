//! A spec's own rules: its edge cases' importance, at any status, and, while it waits for the
//! human, the length of its page and the items of its block, as warnings.

use super::File;
use super::writing::{check_block_items, is_word};
use crate::files::document::Span;
use crate::files::document::{Block, BlockKind, Document, parse};
use crate::files::spec::{items, unread_items};
use crate::workspace::Problem;

/// The most words a waiting spec's page holds before `spec.length` warns.
pub const SPEC_WORDS: usize = 1_500;

/// The level-2 heading that ends the page the human reviews: what follows is the build's.
const BUILD: &str = "For the build";

/// The importances an edge case may have, compared lowercased.
const IMPORTANCES: [&str; 3] = ["high", "normal", "niche"];

/// The words of a spec's page, what the human reviews: every heading, paragraph, item, and cell
/// between the title and `## For the build`, tables included, without the block and code. A link's
/// text counts, as a decision's title in its item is read; code spans and images count for nothing.
pub fn reviewed_words(text: &str) -> usize {
    let document = parse(text, "");
    let spec = items(&document);
    let title = document
        .blocks
        .iter()
        .find(|b| b.parent.is_none() && b.kind == BlockKind::Heading && b.level == Some(1))
        .map_or(0, |b| b.id + 1);
    let end = spec
        .parts
        .iter()
        .find(|part| part.title == BUILD)
        .map_or(u32::MAX, |part| part.heading);
    document
        .blocks
        .iter()
        .filter(|b| (title..end).contains(&top_level(&document, b).id))
        .filter(|b| is_reviewed(&document, spec.block, b))
        .map(|b| {
            reviewed_text(&b.spans)
                .split_whitespace()
                .filter(|w| is_word(w))
                .count()
        })
        .sum()
}

/// The text of spans a reviewer reads: all but code spans and images.
fn reviewed_text(spans: &[Span]) -> String {
    spans
        .iter()
        .map(|span| {
            if span.code || span.image.is_some() {
                " "
            } else {
                span.text.as_str()
            }
        })
        .collect()
}

/// Whether a block's text is read by default: a heading, a paragraph, an item, or a cell, outside
/// code, HTML, and the spec's `callout`, its block.
fn is_reviewed(document: &Document, callout: Option<u32>, block: &Block) -> bool {
    if !matches!(
        block.kind,
        BlockKind::Heading | BlockKind::Paragraph | BlockKind::Item | BlockKind::Cell
    ) {
        return false;
    }
    let mut current = Some(block);
    while let Some(block) = current {
        if callout == Some(block.id) || matches!(block.kind, BlockKind::Code | BlockKind::Html) {
            return false;
        }
        current = block.parent.and_then(|id| document.blocks.get(id as usize));
    }
    true
}

/// The top-level block holding a block.
fn top_level<'a>(document: &'a Document, block: &'a Block) -> &'a Block {
    let mut current = block;
    while let Some(parent) = current
        .parent
        .and_then(|id| document.blocks.get(id as usize))
    {
        current = parent;
    }
    current
}

/// Reports an edge case of unknown importance (`edges.importance`), an item of `## Your review` or
/// `## Decisions` the page cannot read (`review.answer`, `decisions.item`), and, on a waiting spec, warns
/// on a page past `SPEC_WORDS` words (`spec.length`) and a block past its items
/// (`block.items`).
pub(super) fn check_spec(file: &File<'_>, waiting: bool, problems: &mut Vec<Problem>) {
    let document = parse(file.text, &folder_of(&file.path));
    let spec = items(&document);
    for edge in &spec.edges {
        if !IMPORTANCES.contains(&edge.importance.as_str()) {
            let line = document.blocks[edge.row as usize].start_line as usize;
            problems.push(file.problem(
                Some(line),
                "edges.importance",
                "importance is high, normal, or niche",
            ));
        }
    }
    let (answers, decisions) = unread_items(&document);
    for (blocks, rule, message) in [
        (
            answers,
            "review.answer",
            "an answer reads **C1** (the comment in a few words): done or declined",
        ),
        (
            decisions,
            "decisions.item",
            "a decision item opens with a bold New:, Changed:, or Removed:, and links its file in specs/decisions/",
        ),
    ] {
        for block in blocks {
            let line = document.blocks[block as usize].start_line as usize;
            problems.push(file.problem(Some(line), rule, message));
        }
    }
    if !waiting {
        return;
    }
    let words = reviewed_words(file.text);
    if words > SPEC_WORDS {
        problems.push(file.warning(
            None,
            "spec.length",
            format!(
                "the spec is {} words above \"## {BUILD}\": aim at 1,000",
                thousands(words)
            ),
        ));
    }
    if let Some(block) = spec.block {
        check_block_items(file, &document, block, problems);
    }
}

/// The folder of a file's path, from the root: where its links are relative to.
fn folder_of(path: &str) -> String {
    path.rsplit_once('/')
        .map_or_else(String::new, |(folder, _)| folder.to_string())
}

/// A number with a comma between its thousands, `3,100`.
fn thousands(number: usize) -> String {
    let digits = number.to_string();
    let mut written = String::new();
    for (index, digit) in digits.chars().enumerate() {
        if index > 0 && (digits.len() - index).is_multiple_of(3) {
            written.push(',');
        }
        written.push(digit);
    }
    written
}
