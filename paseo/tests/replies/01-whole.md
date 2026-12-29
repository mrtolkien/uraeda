# The week view shows all seven days on the phone
Swipe to change the week.

:::ask What should a short stay say?
Two boats can share the same two letters.
- The name | A long name is cut at two days | shots/name.png
- Two letters | It always fits, and two boats can read the same | shots/letters.png
Pick: The name, because a cut name still says which boat it is
:::

:::ask Shall I put it on the site now?
- Yes | Everybody has it in five minutes
- No | It stays on the branch `week-view`
Pick: No. The harbour master did not see it yet
:::

:::show
shots/week.png | The week view, 390 wide, iPhone
ui/week/Week.story.tsx#Seven | The week view, to try
:::

:::run Open the week view
harbour open --week | tail -3
:::

:::measure
First open | 480 ms | 90 ms
Weeks on screen | 1 | 1
:::

:::chart Time to draw a week
10 boats | 18 ms
50 | 41 ms
100 | 88 ms
100, now | **9 ms**
:::

The berths stay in place while the days move.

:::changed Rule 4 of the harbour
-A boat leaves before 11:00.
+A boat leaves before noon.
:::

:::missing
- A stay that begins in one year and ends in the next was not tried.
:::
