use crate::date::{next_after, split, Date};

/// What a person typed as a due date, and why it was refused.
pub enum Refusal {
    TooManyWords(usize),
    NoSuchDay { day: u8, month: u8 },
}

pub enum Due {
    None,
    On(Date),
}

/// Reads a due date the same way in the command line and in the pages.
pub fn parse_due(text: &str, today: Date) -> Result<Due, Refusal> {
    match split(text).as_slice() {
        [] => Ok(Due::None),
        [day, month] => next_after(today, day, month),
        words => Err(Refusal::TooManyWords(words.len())),
    }
}
