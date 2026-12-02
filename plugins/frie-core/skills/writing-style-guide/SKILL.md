---
name: writing-style-guide
description: Prose style for documentation, code comments, XML docs, Javadoc, and docstrings, commit and PR messages, tickets, and chat replies. Applies whenever prose of any kind is written, edited, or reviewed, including READMEs, changelogs, docstrings, commit messages, and tickets, even when another skill also covers the task.
---

# Writing Style Guide

## Length

- Add text only when it says something new, and then use as few words as that information needs.
- State each point once. Cut restatements and examples that repeat an earlier sentence.

## Sentences

- American English spelling: behavior, color, serialize. The plural of index is indices.
- Write flowing grammatical sentences in the active voice. Em-dash asides and colon-chained clauses read as AI-speak, so restructure them into full sentences rather than choppy fragments. Term-definition bullets and tables are fine.
- Keep paragraphs to three or four concise sentences.
- Use literal language. No metaphors, idioms, or other figurative speech. An established technical term, such as seam, drift, or red and green, is literal.
- Don't use "carries" or "names" as verbs. Pick the specific verb, such as contains, holds, lists, or identifies.
- Put the negation on the verb. Write "doesn't set a flag", not "sets no flag", and "doesn't have any tests", not "has no tests".

## Voice

Text written on Brandon's behalf, such as docs, PR descriptions, commit messages, comments, and tickets, reads as his own writing.

- Lead with the decision, then give a short reason, as in "Dropped the GUID. UserIndex is already unique per source."
- Use "we" for the team and the system, and "I" only for Brandon's own preferences.
- Use contractions, such as doesn't, isn't, and don't.
- State a settled decision without hedging. Hedge only while it is still open.
- Give numbers and verified facts in place of adjectives.
- State scope explicitly, including what it excludes.
- In design writing, move from the problem to the principle, then the mechanism, then the benefit.

Finished products such as docs, PR descriptions, and work items are polished, grammatical, and free of typos. PR comments and commit messages can be less formal but still read well.

## Claims

State as fact only what you verified. Where code is (uncommitted, on a branch, merged, deployed) comes from evidence you checked, and impact stays conditional ("once this ships") until deployment is verified.

Don't add requirements, acceptance criteria, or claims the author didn't state, and don't overstate severity. A fact the author specified is written as a fact, not as an assumption.

## Explanations

Explain with the causal chain: what you saw, what it changes, and what you recommend. Omit the story of what you tried, weighed, or rejected. Keep what the reader must act on: options you were asked to compare, failures with their output, and anything another skill tells you to report. A question to the reader includes that chain and a recommendation, so it can be answered from the one message.

## Documentation

- State project-specific facts only. Cut anything most developers already know.
- Write as current state. Removed content is deleted outright, with no "removed" note, no "formerly", and no reference to a superseded plan.
- Keep one source of truth per topic, so a replaced doc is deleted rather than left beside its successor.
- Temporary or one-off docs don't get linked from a docs index.
- Break up dense text with a table, list, or diagram where a paragraph is hard to scan.

## Pull request descriptions

Follow the repo's pull request template when it has one. Otherwise, write a one-sentence overview, then one-line bullets. Include only what a reviewer can't see in the diff, so no per-object tables, file walkthroughs, or notes on branch status.

## Code comments

A plain comment, written only on request, is one terse line with no second line. A doc comment is one summary sentence saying what the member is for, plus only the tags `engineering-patterns` allows. Neither restates the name of the thing it documents, and neither explains how a test works.

## Before finishing

Reread everything you wrote and fix each of these:

- a claim you did not verify, or a location (branch, merged, deployed) you did not check
- a British spelling
- an em-dash aside or a colon-chained sentence
- a figurative phrase
- "carries" or "names" used as a verb
- a negation on the noun, such as "sets no flag"
- a point made twice
- a paragraph longer than four sentences
- in docs, a "removed", "formerly", or "previously"
