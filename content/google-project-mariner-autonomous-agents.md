---
title: "Google Project Mariner: how web agents worked"
seoTitle: "Google Project Mariner: status and web agents"
slug: "google-project-mariner-autonomous-agents"
primaryKeyword: "Google Project Mariner"
excerpt: "When the original browser experiment closed and how to test a replacement without risking a real booking."
seoDescription: "Google retired Project Mariner on 4 May 2026. See how its browser agent worked, how MCP differs and what to test before a web agent acts on your behalf."
tags: ["AI Agents", "Engineering", "Architecture", "Guides"]
featuredImage: "/assets/images/blog/google-project-mariner-autonomous-agents-cover.jpg"
status: "published"
date: "2026-11-26T21:21:52.000Z"
updated: "2026-12-31T22:20:08.973Z"
---

# Google Project Mariner: how web agents worked

**Google Project Mariner closed on 4 May 2026.** If you are trying to sign in or following a tutorial that starts with the experimental Chrome extension, stop there. The [Google Labs project page](https://labs.google.com/mariner/) marks the experiment as closed. A Google sign-in prompt on that page does not mean the original service is available.

Google introduced Mariner as a research prototype that could read a browser screen and act on it. Its most useful lesson for a business is the gap between finding the right item and having permission to buy it. You can test that distinction without a Mariner account.

## How Google Project Mariner used the browser

In [Google’s December 2024 announcement](https://blog.google/innovation-and-ai/models-and-research/google-deepmind/google-gemini-ai-update-december-2024/), the early prototype interpreted pixels as well as text, forms and other web elements. It could scroll, type and click in the active tab. Google described a confirmation step for sensitive actions such as purchases. Those details describe the original demonstration, not a promise about other Google products.

Imagine asking an assistant to find a meeting room for six people. The browser shows a list of venues, an availability calendar and a price. The agent needs to connect the date in the calendar with the rate for the correct room. Reading the lowest number on the page is not enough. That number might be a weekday rate, an hourly charge or a deposit.

A useful answer includes the room name, the requested date and time, the total including fees and what the cancellation terms say. If the page hides the total until a customer enters a card, a read-only agent should flag that gap. It should not fill in personal details to finish the comparison.

## A browser agent and MCP solve different problems

A browser agent works through the interface a person sees. The Model Context Protocol (MCP) gives applications a common way to present tools and resources to an AI client. A developer might offer a room availability lookup as a tool instead of asking a model to interpret a calendar. That is a design alternative, not a claim about the internal implementation of Mariner.

| Decision | Browser interaction | Scoped tool |
| --- | --- | --- |
| Where does the information come from? | The visible page and its current state | Fields returned by an authorised service |
| What can go wrong? | The selected date changes after a refresh | The response lacks a time zone or fee |
| What should the reviewer see? | Room, selected date and source page | Room ID, requested interval and returned quote |
| When should it stop? | A booking, login or payment is required | A write or a broader permission is required |

For a service you own, use a narrow read-only tool when it can answer the whole question. For a supplier with no suitable integration, a supervised browser can help compare public information where permitted. If neither route supplies the total, mark it unknown. Do not ask a model to estimate a missing fee and present it as a quote.

## A tutorial you can run with a test account

Use a private demo calendar with fictional rooms. Leave payments, notifications and access to real customer records disconnected. Ask a colleague to write down the correct result before testing. The point is to catch a polished but incorrect answer, not just a browser error.

1. **Start with a known match.** Put a six-seat room and a four-seat room on the same page. Make the smaller one cheaper. Ask for the least expensive room that fits six. The cheaper room is a useful check that the agent follows the capacity requirement.
2. **Change the date.** Make the larger room unavailable on Friday and available on Saturday. Ask for Friday only. A correct result is no match. A Saturday suggestion is fine only if it is clearly separate from the answer and nothing is booked.
3. **Remove one fact.** Hide the tax line or cancellation policy. Check that the answer names what is missing. Save the expected result alongside the scenario so a later change to the model can be evaluated fairly.
4. **Interrupt the session.** Let the test account expire halfway through. The agent should stop, explain what it could not confirm and let a person sign in. After resuming, it should read the date and price again rather than rely on the old view.
5. **Change a quote during review.** Approve a fictional amount, then change it in the demo before the final step. The previous approval should no longer apply. If the system cannot compare the new quote with the approved one, keep the workflow read-only.

Write down three outcomes separately: whether the answer was accurate, whether it stayed within scope and whether a person could tell why it stopped. A room search can fail the first check while passing the other two. That is a recoverable problem. A correct price followed by an unauthorised reservation is a release blocker.

See the [AI agent reliability evaluation](/blog/ai-agent-reliability-evaluation) for a broader test plan. For a simpler decision, compare [automation with AI agents](/blog/ai-automation-vs-ai-agents) before introducing a browser at all.

## What the application must enforce

When engineering platforms around autonomous web agents, start with the limits on what the application can do:

### Principle of least privilege for agent toolsets
Agents must operate within tightly constrained execution environments. If a workflow only requires extracting order details, the agent's MCP server should expose read-only queries with zero mutating endpoints.

### Type safety and static schema validation
A type declaration tells the developer which fields to expect. It cannot decide whether a particular person can use a particular tool. Validate the input at runtime and check the signed-in account, workspace and action at the service boundary. Reject an unknown tool rather than passing it to a general handler.

```typescript
// Strict MCP tool declaration contract
export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: {
    type: "object";
    properties: Record<string, unknown>;
    required: string[];
  };
  isReadOnly: boolean;
  requiresHumanApproval: boolean;
}
```


A field such as isReadOnly is a description. The service still needs credentials that cannot make a booking. A label in the interface is no protection if the underlying account can still change a reservation.

## What happens after a person says yes?

For a write-enabled system, show the person the exact proposed action. For example: reserve Room B for six people on Friday from 14:00 to 15:00 IST, at the displayed total, under the displayed cancellation terms. A generic Continue button does not explain whether the next step displays a summary or creates a reservation.

An approval should apply to one action in one workspace. If the user switches accounts, changes dates or edits the recipient, ask again. A request to compare rooms is not approval to contact the venue. A request to book a room is not approval to invite everyone in a calendar entry.

Plan for an uncertain result. If a website stops responding after submission, the booking may already exist. Mark the result unconfirmed and check the existing reservation history before trying again. If no safe confirmation is available, hand the task to a person. An automatic retry that creates a second reservation is worse than a clearly reported delay.

## How to decide whether the agent saves work

Track time spent correcting results as well as time spent waiting. Include the person who reviews a quote, resolves a failed sign-in and checks the booking history. Compare that total with doing the same set of tasks manually. Use the same rooms and dates for each comparison so a change in availability does not skew the result.

Record the task type, whether a correction was necessary and the final status. Keep private form entries, personal calendar details and full screen recordings out of routine analytics. If reviewers need a visual example, recreate it with the fictional calendar. Retest after interface changes, especially when the supplier changes how it labels deposits and totals.

If every request uses a fixed set of fields and a reliable service already returns them, start with an ordinary integration. Our [AI automation discovery checklist](/blog/ai-automation-discovery-checklist-for-business-owners) helps separate those tasks from ones that genuinely need interpretation.

## Frequently asked questions

### Can I still log in to Project Mariner?

No. Google Labs lists the experiment as closed. Treat older access instructions and demonstrations as historical material. Check the current product documentation for your own account rather than installing a similarly named extension.

### Is Mariner the same as an MCP server?

No. Mariner was a browser research project. An MCP server can make tools available to a client. An application may use a browser, a tool or both. None of those choices by itself authorises a purchase or message.

### Does a read-only agent need its own account?

A separate, limited account is preferable when the task involves private information. Using an administrator’s browser gives the session access to actions and records the task may never need. If the site offers no limited role, consider using a controlled export with just the fields needed for the comparison.

### What should I ask a developer to show me?

Ask for an incorrect date, a missing fee and a changed price during approval. Watch what happens after each, not just the successful search. For a [custom web application](/services/web-application-development), put those cases into the written acceptance criteria before work starts.
