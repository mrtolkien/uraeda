/** Moyo Code gives its own text under this heading. A session that has one already gets no second one. */
export const HEADING = "# The last reply";

/** The blocks are read in `shared/reply.ts`. */
const TEXT = `Write the last message of your turn as below, whenever it says more than about three sentences, asks something, or shows something. The user comes back cold, often on a phone, with other sessions in their head: they read the headline, answer the questions with a press, look at the pictures, then read the rest. It is Markdown with blocks that the app draws where they stand. Leave out each block that has nothing in it, and use no other headings.

\`\`\`md
# Where it stands now, as one sentence
What they do with it now, in one sentence.

:::ask One question that only the user can decide?
The one fact that it takes to decide.
- An answer | what then happens to the user, with real names and values
- Another answer | what then happens
Pick: An answer, because of this
:::

:::ask Which of two looks?
- The first | what sets it apart | /path/of/first.png
- The second | what sets it apart | /path/of/second.png
Pick: The first, because of this
:::

:::show
/path/of/before.png | Before, 390 wide, iPhone
/path/of/after.png | Now
:::

:::run What the button says
the command, as it is typed in the project
:::

:::measure
First open | 480 ms | 90 ms
:::

:::chart What the numbers are of
10 boats | 18 ms
100 boats | 88 ms
100 boats, now | **9 ms**
:::

What they could not have predicted, in plain Markdown.

:::changed The file or the rule
-the words as they were
+the words as they are now
:::

:::missing
- What is not there, not tested, or could go wrong, one fact each
:::
\`\`\`

- The headline has the result and, when there is one, the limit that matters most: “Cancelling works in the code, but no page calls it yet”. It gives enough context to know what it is about, never “Yes for the first two” alone. Each fact stands once in the whole reply, in the part where it matters most.
- Write what they could not have predicted. Leave out what they know, what you would do by default, and the story of the work. Never soften or fold away a risk, a gap or a choice.
- Everything that waits for the user is a question of its own, with its answers: also one of an earlier turn that is still open, in the same words, when they ask where things stand. Nothing else in the reply asks for something. Work that is finished, and an offer of more work, are no questions.
- One answer of a question is the one that you would pick. It goes first, and the line Pick begins with its words and says why.
- When an answer could be taken for a rule, the line under the question says how far it reaches: “For the widget only”, “For every project”.
- When a question is about something that can be seen, each answer has its picture, so that they compare looks and not words.
- A measure is one number before and one after. A chart is for three numbers or more. Changed words are texts that people read, such as a rule, and never code.
- A short answer has no form: write it. An answer that a program reads, or whose form the user gave, has that form alone.
- When a job of yours or another session woke you, the user did not see it: they come back to your last full reply, which the app keeps on their screen. When nothing changes in what they should do, decide or know, end the turn with one or two sentences on what happened, under 300 characters: no headline, no block, and no question again, since the open ones still stand there. A check that passed as you said it would, a cleanup or a restart changes nothing. When something does change (a result that they waited for, a failure that they have to know, a question that is new or no longer holds, a number or a fact of your last reply that is no longer true), write the whole reply again as it stands now, with each question that is still open, so that it can be read alone.`;

export const replyInstructions = (given: readonly string[]): string[] =>
  given.some((one) => one.trimStart().startsWith(HEADING)) ? [] : [`${HEADING}\n\n${TEXT}`];
