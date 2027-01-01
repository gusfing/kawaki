---
title: "AI toy safety: privacy checks for parents and developers"
seoTitle: "AI toy safety: privacy and voice controls"
slug: "ai-toy-safety-compliance-architecture"
primaryKeyword: "AI toy safety"
excerpt: "What to check before a child talks to a connected toy, from the microphone switch to what happens after you delete a recording."
seoDescription: "Does a smart toy keep your child’s voice? Check the microphone, recording history and deletion controls before play, and know how to report a problem."
tags: ["Engineering", "Architecture", "Guides"]
featuredImage: "/assets/images/blog/ai-toy-safety-compliance-architecture-cover.jpg"
status: "published"
date: "2026-11-28T18:51:31.000Z"
updated: "2026-12-31T22:20:36.290Z"
---

# AI toy safety: privacy checks for parents and developers

**Start an AI toy safety check with three questions.** Can you tell when the toy is listening? Can you stop it listening without opening an app? Can you find and delete what it has kept? If you cannot answer those questions, leave the connected features off while you check.

A toy can tell a story without needing your child's name, school or location. Try it yourself first, using a fictional name. If the setup asks for more information than the activity seems to need, check whether those fields are optional. A simple offline toy may be a better fit if all you want is a bedtime story.

## AI toy safety checks before you buy

An age label on a box does not tell you what happens to a conversation. Read the instructions for the exact model and its companion app. Two toys from the same range may use different microphone controls or online services. If you cannot find the manual until after purchase, ask the seller to show you the relevant page.

| Check | Look for | If the answer is unclear |
| --- | --- | --- |
| Listening | A visible indicator and a physical mute or power switch | Leave voice features off |
| Recordings | A clear explanation of where audio and transcripts go | Ask whether a copy remains after speech recognition |
| Parent controls | An adult account for settings, deletion and purchases | Check who can change those settings |
| Offline play | A list of features that work without Wi-Fi | Decide whether those features alone are worth buying |
| Support | A named manufacturer, update policy and reporting channel | Confirm someone can help if the app stops working |

The [NSW Government guide for parents and carers](https://www.nsw.gov.au/education-and-training/digital-citizenship/parents-and-carers/ai-toys) explains why a friendly voice deserves particular care. A child may treat a response as advice from a trusted friend rather than words produced by software. Privacy settings alone do not solve that problem.

## Follow one recording from the toy to the app

Suppose a child asks for a story about a purple elephant. The toy might process the request locally or send audio to a speech service. That service might turn it into text, then pass the text to a separate service that writes a reply. A parent might later see a story title in the app. Those are different pieces of information with potentially different lifetimes.

Look for separate answers about the original sound, the transcript and any profile built from previous requests. A statement that the company deletes audio does not tell you whether the transcript survives. A switch that clears the visible history may not remove a profile. Ask what the manufacturer keeps, which other companies receive it and whether any of it is used to train a model.

Try a harmless request yourself. Note whether the app shows it, how you can remove it and whether it returns after you sign out and back in. The test tells you what the app displays. It cannot prove what happens on a remote server. For that, you need the provider's retention policy and, where available, confirmation of deletion.

A useful question for support is: “If I delete a story from the parent app, what happens to the voice recording, the written request and any saved preferences?” Ask for separate answers and the time each removal takes. You do not need to send a recording of your child to ask this.

## Set a household rule before the first conversation

Use plain language. You might say, “This toy makes up answers. It can get things wrong. You can always turn it off and come to me.” Practise ending a conversation together. Give the child a chance to point to the mute switch or ask for help instead of expecting them to remember a settings menu.

Keep early sessions in a shared space and stay close enough to hear both sides. Agree not to share names, the school, private family details or where anyone lives. Think about other people in the room too. A sibling or visitor may not realise that a device on a shelf can hear them.

Notice how the toy ends a session. A simple goodbye lets the child choose when to stop. A response that suggests the toy will feel abandoned puts pressure on the child to continue. Treat requests for secrecy, personal contact details or unsupervised purchases as reasons to stop using the connected feature and review what happened.

### If the toy gives an upsetting answer

Turn the toy off and listen to the child. Reassure them they are not in trouble. There is no need to make them repeat the conversation to reproduce a fault. If a response appears to put someone in immediate danger, get appropriate local help rather than relying on the device.

For a product report, write down the model, app version, approximate time and the feature in use. Describe the problem in your own words. Use the manufacturer's official support channel. Avoid posting a child's name, voice or identifiable conversation in a public review. Ask how to remove the relevant data and how you will be told about a fix. If the concern is unresolved, consider the appropriate consumer safety or privacy authority in your jurisdiction.

## What a product team should demonstrate

When evaluating [AI automation services](/services/ai-automation) for a child-facing product, ask to see an interrupted session, not just a successful one. A good demonstration covers a lost connection, a parent withdrawing permission and a request the system cannot safely answer. Use synthetic conversations and adult testers rather than real children's recordings.

### Start with the microphone

Draw the path from microphone to speaker. Mark where a recording first exists and where a copy can be created, including diagnostic logs. Assign an owner to each step. If a switch is described as a hardware mute, verify what it physically disconnects. If it is a software control, describe that accurately.

Test mute during a request as well as before one. Does it stop new capture? Is an earlier upload already in progress? What happens to audio waiting to be sent when the device reconnects? Make the difference visible to the parent. A microphone icon that goes dark while the app queues old audio can be misleading.

### Choose a response before the network fails

A toy designed for stories can offer a small library of reviewed offline stories. If an online response cannot be checked, play a familiar local option or stop. Do not speak the first part of an unchecked reply while waiting for the rest to be assessed. Once a speaker has played a sentence, a later filter cannot take it back.

A word list alone can confuse “tell me about a school of fish” with a request for a school name. Include both examples in a test set, alongside interrupted sentences, quiet speech and different accents. Measure inappropriate replies and unnecessary refusals separately. A system that refuses every harmless story has not met the product brief either.

### Make deletion a testable feature

Create a fictional family account and a sample request. Withdraw permission, delete the request and then reconnect a second device that has been offline. Check whether its older copy returns. Confirm how deletion requests reach external providers and how the team handles backup retention. Record the test result without copying the original conversation into a ticket.

For a supplier review, use a [vendor evaluation checklist](/blog/ai-vendor-evaluation-checklist-small-business) to assign responsibility for each stored copy. A test that ends at the app's success message misses the part a family cannot see.

## Privacy rules and design choices are different

For US services covered by COPPA, the [Federal Trade Commission’s guidance](https://www.ftc.gov/business-guidance/resources/complying-coppa-frequently-asked-questions) addresses personal information including recordings of a child's voice. Covered operators generally need verifiable parental consent before collecting personal information from children under 13, subject to specific exceptions. The details of the service and use of the recording matter.

A short retention period, a parent dashboard or a checkbox alone is not evidence that a product meets every applicable rule. Product teams should identify where they plan to sell the toy and have the actual data flow reviewed for those markets. Parents can ask for a plain-language explanation without needing to interpret a legal standard.

## Frequently asked questions

### Why are parents wary of AI toys?

A toy can sound confident while being wrong, and the child may not realise a conversation leaves the room. Check both the content of replies and what is saved. A toy that stores nothing can still give a poor answer.

### Does turning off Wi-Fi stop recording?

Not necessarily. A device may process sound locally or store it for later. Check the manual for offline behaviour. If you need the microphone off and cannot verify the mute setting, power the device down.

### Is deleting the phone app enough?

Removing an app does not establish that the manufacturer's account, recordings or transcripts have been deleted. Use the account controls or contact support before uninstalling. Keep a copy of the deletion confirmation, not the conversation itself.

### What should I do before giving the toy away?

Remove linked profiles, revoke access from the companion app and follow the manufacturer's reset instructions. Check that the toy no longer appears in your account and that the new owner will have to set it up from scratch. If the service has closed, do not pass on a connected device containing personal information you cannot remove.
