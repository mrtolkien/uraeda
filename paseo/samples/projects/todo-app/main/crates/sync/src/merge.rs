use crate::history::{Change, History};

/// Merges what two devices did while they were apart.
pub fn merge(mine: &History, theirs: &History) -> History {
    let mut all = mine.clone();
    for change in theirs.after(mine.last_shared()) {
        match all.same_field(change) {
            None => all.push(change),
            Some(other) if change.at > other.at => all.replace(other, change),
            Some(other) => all.keep_aside(other, change),
        }
    }
    all
}
