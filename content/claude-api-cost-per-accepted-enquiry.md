---
title: "Claude API cost control: budget per accepted enquiry"
seoTitle: "Claude API cost control: budget per accepted enquiry"
slug: "claude-api-cost-per-accepted-enquiry"
primaryKeyword: "Claude API cost control"
excerpt: "Compare two enquiry workflows using successful handoffs, failed attempts and human review time. Set a spending boundary before scaling."
seoDescription: "Compare two enquiry workflows using successful handoffs, failed attempts and human review time. Set a spending boundary before scaling."
featuredImage: "/assets/images/blog/claude-api-cost-per-accepted-enquiry-cover.jpg"
featuredImageAlt: "What counts as a useful result?: Received to A new enquiry; Processed to A proposed brief; Accepted to Ready for the team"
featuredImageCaption: "What counts as a useful result?. Original Kawaki Studios illustration."
imageType: "diagram"
featuredImageWidth: 1376
featuredImageHeight: 768
tags: ["AI operations", "Field Notes"]
author: "Kawaki Studios"
date: "2026-12-31T15:51:16.380Z"
updated: "2026-12-31T15:51:16.380Z"
status: "published"
autoPublish: false
citations: ["https://platform.claude.com/docs/en/about-claude/pricing", "https://platform.claude.com/docs/en/api/rate-limits"]
relatedSlugs: ["ai-agent-reliability-evaluation", "openai-api-for-business-automation"]
---

Control Claude API costs by setting a spending limit and measuring the cost of each result your team accepts. For a lead desk, divide the entire workflow’s model spend, including unsuccessful attempts, by the number of usable briefs. A cheaper call can still leave you paying more per brief.

## Define an accepted enquiry before choosing a model

Imagine a team that receives forms and wants a short sales brief. A useful output names the requested service, retains the buyer’s deadline and flags missing details. If the buyer gives no budget, the correct value is unknown. Inventing a budget fails the review even if the rest reads well.

Give every incoming enquiry a reference number. Keep attempts separate from results. Three attempts against one enquiry can create at most one accepted brief. Mark each final outcome as accepted without edits, corrected by staff, escalated or failed. Choose one definition for your comparison and do not change it between runs.

In this example only unedited briefs count as accepted. A corrected brief still has value, but the time spent fixing it belongs in a separate labour calculation.

<figure>
<img src="/assets/images/blog/claude-api-cost-per-accepted-enquiry-example.webp" srcset="/assets/images/blog/claude-api-cost-per-accepted-enquiry-example-720.webp 720w, /assets/images/blog/claude-api-cost-per-accepted-enquiry-example.webp 1376w" sizes="(max-width: 760px) 100vw, 760px" width="1376" height="768" loading="lazy" decoding="async" alt="Example: follow 100 enquiries: Incoming enquiries to 100; Usable responses to 75; Accepted briefs to 60" />
<figcaption>Example: follow 100 enquiries. Original Kawaki Studios illustration.</figcaption>
</figure>

## Price the same batch two ways

The following numbers are invented for arithmetic, not Anthropic rates or measured client savings. Use the same 100 anonymised enquiries, including incomplete requests and messages in more than one language. Have a reviewer assess outputs without seeing the model name.

- **Workflow A:** 100 inputs, 75 usable responses, 60 accepted without changes. Total model spend including retries is $3.60. Each accepted brief costs $0.06.
- **Workflow B:** the model spend falls to $3.00, but only 40 briefs pass unchanged. The cost per accepted brief rises to $0.075.

B costs less for the batch but 25% more for each unedited result. Whether A wins overall depends on what happens to the remaining work. If staff must review every response, measure time for accepted briefs too. Track the minutes spent on exceptions separately, then compare total staff time and model spend for the full batch.

If no briefs pass, report zero accepted and the actual spend. A zero cost per success would conceal a broken workflow.

## Reconcile the bill with the workflow

Look up the actual model and processing mode in [Anthropic’s pricing documentation](https://platform.claude.com/docs/en/about-claude/pricing). Track input, output and any applicable cache or tool charges separately. A single price per total token can mislead when the mix changes. If a feature is billed separately, include it once, not both in a reported total and again as an estimate.

For each attempt record the task reference, workflow version, model, usage counts, completion state and retry reason. Do not put full enquiries or API keys in a cost spreadsheet. Compare totals over the same time zone and billing window. Separate testing from customer traffic so a developer replay does not look like new demand.

<figure>
<img src="/assets/images/blog/claude-api-cost-per-accepted-enquiry-test.webp" srcset="/assets/images/blog/claude-api-cost-per-accepted-enquiry-test-720.webp 720w, /assets/images/blog/claude-api-cost-per-accepted-enquiry-test.webp 1376w" sizes="(max-width: 760px) 100vw, 760px" width="1376" height="768" loading="lazy" decoding="async" alt="When spend climbs: More requests to Check duplicates; Longer prompts to Trim old context; More corrections to Review the rubric" />
<figcaption>When spend climbs. Original Kawaki Studios illustration.</figcaption>
</figure>

## Put a limit where the work starts

Check your organisation’s [Claude API limits](https://platform.claude.com/docs/en/api/rate-limits). Spend limits and request-rate limits solve different problems. A low request rate can still produce an expensive month if each request includes a long conversation. A monthly spending limit can also stop legitimate work once reached.

For a small pilot, set a batch allowance below the available budget. Reserve a conservative amount for work already in progress before admitting another job. Bound attempts and response length. When the next request cannot fit, save the enquiry for staff rather than repeatedly resubmitting it. A model failure must not become a missing sales lead.

Test this deliberately on a staging queue with a tiny application allowance. Submit two enquiries at once. Confirm that the second waits when necessary, that both originals are recoverable and that restarting the worker does not bill the completed task again.

For [AI automation consulting](/ai-automation-consulting), bring an anonymised sample, your acceptance rules and an example your team rejected. Those three inputs make a pilot estimate more meaningful than a token count alone.

## Frequently asked questions

### How much do 10,000 tokens cost?

There is no single figure without the model, input and output split and applicable billing features. Multiply each category by its current unit rate and add separate charges.

### Should I always use a smaller model?

Test it against the same acceptance rules. Compare missed details, manual correction time and cost per accepted output before switching.

### What should I check first after a sudden increase?

Compare unique enquiries with total attempts. If attempts rise while enquiries stay flat, inspect retries and duplicate triggers before changing the model.
