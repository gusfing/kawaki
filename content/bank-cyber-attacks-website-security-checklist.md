---
title: "Bank Cyber Attacks: Website Security Checklist"
seoTitle: "Website Security Checklist: 7 Checks for Businesses"
slug: "bank-cyber-attacks-website-security-checklist"
primaryKeyword: "website security checklist"
seoKeywords: "website security checklist, website security for businesses, cyber attacks on banks, secure ecommerce payments, website security hardening"
excerpt: "What Indian banking cyber incidents can teach business owners: seven website security checks for accounts, software, payments, approvals, monitoring, backups and incident response."
seoDescription: "A seven-point website security checklist for businesses after Indian bank cyber incidents. Check MFA, software, payments, alerts, backups and response."
tags: ["Website Security","Engineering","Maintenance"]
featuredImage: "/assets/images/blog/bank-cyber-attacks-website-security-checklist-bank-photo-cover.jpg"
featuredImageAlt: "Bank of India main branch in Mumbai, a historic sandstone building with blue bank signage"
featuredImageCaption: "Bank of India main branch, Mumbai (2023 archival photo; not an image of the attempted cyber incident). Photograph: DesiBoy101, CC BY-SA 4.0; cropped and resized."
imageType: "photo"
featuredImageWidth: "1376"
featuredImageHeight: "768"
featuredImageSource: "https://commons.wikimedia.org/wiki/File:Bank_of_India,_Mumbai_main_branch_as_viewed_from_left_side.jpg"
featuredImageLicense: "https://creativecommons.org/licenses/by-sa/4.0/"
relatedSlugs: ["nextjs-patching-maintenance-workflow","website-maintenance-services-what-they-include-and-cost","website-launch-qa-checklist-before-going-live"]
citations: ["https://nsearchives.nseindia.com/corporate/BANKINDIA2_24122026194751_SKM_36726122414200.pdf","https://www.cert-in.org.in/s2cMainServlet?VLCODE=CIAD-2026-0062&pageid=PUBVLNOTES02","https://www.cisa.gov/sites/default/files/publications/CISA%20Insights_Guidance-for-MSPs-and-Small-and-Mid-sized-Businesses_S508C.pdf","https://cybercrime.gov.in/"]
author: "Kunal Sharma"
date: "2026-12-27T04:00:00+05:30"
updated: "2026-12-27T20:02:23+05:30"
status: "published"
---

A **website security checklist** is a repeatable review of the controls that protect a business website, its accounts and its customer workflows. The seven checks are administrator access and multi-factor authentication (MFA), software updates, server-side payment verification, independent approval of sensitive changes, monitoring, tested backups and an incident-response plan.

Recent Indian bank cyber incident disclosures underline why these controls matter: a working homepage does not prove that the application behind it is secure. A small business does not need to defend a bank's entire infrastructure. Start with the accounts, payments, enquiries or records that could cause real harm if compromised.

## What should a business check first?

Use this checklist to ask for evidence, not to assume a breach or certify security. Prioritise any control you cannot verify, identify who owns the fix, then set a review date.

| Security check | First action | Evidence to ask for |
| --- | --- | --- |
| Administrator access | Remove unnecessary access and enable MFA | Named administrators and MFA status |
| Software and plugins | Identify deployed versions and apply urgent patches safely | Update record and staging tests |
| Customer payments | Match money received to the expected order on the server | Sandbox confirmation and duplicate-notification test |
| Sensitive changes | Independently verify new privileged users, refunds or payout changes | Permission matrix and approval record |
| Monitoring | Route critical alerts to a responsible person | Successful test alert and acknowledgement |
| Backups | Restore a protected copy in a separate environment | Restore test, recovery time and documented gaps |
| Incident response | Keep official escalation contacts and a containment plan | Dated response plan and rehearsal |

If your site does not accept payments, mark that check as not applicable and verify the enquiry or booking workflow instead. The table is a practical starting point, not a compliance certification.

## What happened in India in December 2026?

In a December 24 stock-exchange disclosure, [Bank of India](https://nsearchives.nseindia.com/corporate/BANKINDIA2_24122026194751_SKM_36726122414200.pdf) reported an attempted cyber incident affecting its digital application. It suspected that some customer credentials had been compromised and temporarily paused certain fund-transfer and beneficiary services while assessing the issue. The bank's statement said the information available at that stage indicated no material effect on domestic operations, financial performance or business continuity.

Separately, [CERT-In's November 20 advisory](https://www.cert-in.org.in/s2cMainServlet?VLCODE=CIAD-2026-0062&pageid=PUBVLNOTES02) addressed risks around payment workflows, including risks involving outside technology providers. It recommends restricting access to sensitive functions and independently validating important changes.

These are distinct reports. They do not establish that every banking incident has the same cause, that the advisory describes the Bank of India incident, or that a particular business website has been compromised. The practical lesson is to identify what an account or application is allowed to do, how the business detects a problem, and what recoverable evidence exists.

## A website security checklist: seven practical checks

Start by naming the system owner and someone who can implement fixes. An unanswered check is a task, not an automatic finding that the website has been breached. Record a date, the observed evidence, the person responsible and the next step. The following seven checks apply to common business websites without assuming that every site handles payments or user accounts.

### 1. Know who can change your website

Make a list of the places where someone can change how your website works: the domain registrar, hosting control panel, WordPress or CMS, source-code repository, business email, and payment dashboard where applicable. Identify a named owner for each.

Remove obsolete agency and employee access after confirming the person no longer needs it. Separate ordinary editing accounts from administrators. Enable multi-factor authentication (MFA) wherever supported, use individual accounts instead of one shared password, and keep account recovery methods current. A person updating project photos should not automatically be able to edit the domain or issue customer refunds.

Start with the accounts that could block recovery. If only a former contractor can reset the hosting password, ask them to transfer ownership through the provider's official access process before an emergency. Keep a business-controlled recovery contact. Avoid collecting everyone's passwords in a document.

<figure>
<img src="/assets/images/blog/bank-cyber-attacks-website-security-checklist-mfa-keys.webp" srcset="/assets/images/blog/bank-cyber-attacks-website-security-checklist-mfa-keys-720.webp 720w, /assets/images/blog/bank-cyber-attacks-website-security-checklist-mfa-keys.webp 1280w" sizes="(max-width: 760px) 100vw, 760px" width="1280" height="873" loading="lazy" decoding="async" alt="Three physical FIDO hardware security keys for multi-factor authentication" />
<figcaption>Hardware security keys are one way to secure privileged accounts when the provider supports them. Photograph: <a href="https://commons.wikimedia.org/wiki/File:U2F_Hardware_Authentication_Security_Keys_(Yubico_Yubikey_4_and_Feitian_MultiPass_FIDO)_(42286852310).jpg">Tony Webster via Wikimedia Commons</a>, <a href="https://creativecommons.org/licenses/by/2.0/">CC BY 2.0</a>, resized and converted to WebP.</figcaption>
</figure>

**Evidence to retain:** a dated list of current administrators, their business roles and confirmation of MFA. Do not include passwords, recovery codes or private keys.

### 2. Keep deployed software current

Record the WordPress core, themes, plugins, application dependencies and server software that are actually deployed. A list in a development repository is not necessarily the same as the version running on your live site. Remove software that is genuinely unused after checking dependencies and taking a backup.

Test updates on a staging version before making changes to the live service. Exercise the site features a customer depends on: sign-in if present, product selection and the contact form. For a shop, include checkout and order updates in the payment provider's sandbox. In a custom application, include one protected data operation and a check that access restrictions still work.

Assign someone to review official security advisories, apply urgent fixes promptly and schedule routine updates. For teams using Next.js, our [maintenance workflow](/blog/nextjs-patching-maintenance-workflow) explains how to triage advisories separately from planned upgrades. Even a simple marketing website needs a person responsible for renewal dates, dependencies and notices from the host.

**Evidence to retain:** the actual deployed versions, review date, staging smoke-test results and a documented rollback plan.

### 3. Verify payments on the server

A customer clicks Pay and their browser loses connection. Should the order be sent out? The website cannot determine that simply from what appeared on the customer's screen.

For an ecommerce website, reconcile the expected order with the payment provider using authenticated server-side confirmations, such as the provider's documented webhook or verification interface. Check the expected order identifier, amount and currency before confirming an order for fulfilment. Make repeated notifications safe to process without creating a duplicate order or fulfilment request.

Keep payment credentials out of browser code and source repositories. Test your own integration in the provider's test environment, not with an unsuspecting customer or an actual charge. If money is shown as paid in your website but no matching confirmation appears in the provider's dashboard, the order needs investigation rather than an automatic dispatch.

<figure>
<img src="/assets/images/blog/bank-cyber-attacks-website-security-checklist-payment-flow.webp" srcset="/assets/images/blog/bank-cyber-attacks-website-security-checklist-payment-flow-720.webp 720w, /assets/images/blog/bank-cyber-attacks-website-security-checklist-payment-flow.webp 1200w" sizes="(max-width: 760px) 100vw, 760px" width="1200" height="850" loading="lazy" decoding="async" alt="Payment verification flow: pending order, payment provider, server verification, then verified payment or manual review." />
<figcaption>Kawaki Studios diagram: only server-verified payment state should trigger fulfilment, not a browser success message.</figcaption>
</figure>

**Evidence to retain:** a sandbox payment with a matching amount and order, an unsuccessful attempt that did not mark the order paid, and a repeated notification handled without duplication. If your business never accepts payments through its site, record that this check is not applicable and apply similar validation to the form or booking workflow.

### 4. Confirm high-impact changes independently

An ordinary business dashboard might allow staff to edit products, add discounts, issue refunds, change payout details or grant another person access. These actions carry different risks. Give staff only the permissions their role needs and require a second approval for high-impact changes where the system supports it.

For instance, if someone emails a business claiming that its settlement bank details must be changed, the person receiving the request should confirm it using an established contact channel, not the reply address or phone number supplied in the unexpected message. The same rule applies to a request to add a new privileged administrator.

Record important changes so the owner can see the original request, who approved it and the resulting state. A business with a single operator may not have a second person every time. In that case, establish a review step that uses the official provider channel and a documented record before making an unusually sensitive change.

**Evidence to retain:** a permissions matrix and dated approval record for changes with financial or administrative consequences. A short written procedure is useful even before a dedicated approval interface exists.

### 5. Watch for the problems customers cannot see

Ask your developer to make important website failures visible to the person responsible. Relevant signals can include repeated sign-in failures, unexpected administrator changes, errors in payment processing, sudden traffic anomalies and site downtime. The right signals depend on what the site does.

An alert must go somewhere useful. A dashboard with a red dot is no help if nobody opens it. Route notifications to a monitored channel, identify a backup contact and agree who investigates them. Test the path with a harmless event, rather than attempting suspicious activity against the live site.

Logs should record what happened without collecting passwords, card details or unnecessary personal information. Restrict access and retain them according to the business's actual needs and applicable obligations. A useful record might identify an order by its internal reference and a status transition, while leaving sensitive customer details in the protected application rather than an unrestricted notification.

**Evidence to retain:** a test alert, its delivery timestamp and the responsible person's acknowledgement. If an alert is noisy enough to be ignored, revise the rule and document the change.

### 6. Demonstrate that you can recover

A green backup badge in a hosting dashboard does not show whether a website can be restored. Keep protected copies of essential data, configuration and code separate from the live environment. Assign clear roles for restoring the website, database and any separate asset storage.

Restore a copy into an isolated, non-production environment. Confirm that the application starts, representative pages load and critical features work. If a site relies on outside services, make sure the recovery environment uses suitable test settings so that a rehearsal does not send live emails, charge customers or modify production data.

Record what changed after the backup was taken, how much data could be lost and which restore steps required manual action. Repeating the rehearsal after infrastructure changes may uncover configuration that existed only in the previous host.

[CISA's guidance for small and midsized businesses and service providers](https://www.cisa.gov/sites/default/files/publications/CISA%20Insights_Guidance-for-MSPs-and-Small-and-Mid-sized-Businesses_S508C.pdf) discusses protected backups and managing service provider access. Ask your provider what the backup includes and who can access it.

**Evidence to retain:** a dated successful restore, elapsed recovery time, tested features and any unresolved dependencies. Never overwrite the production website simply to prove that a backup exists.

### 7. Decide the first response before an incident

Write down who contacts the host, developer and payment provider. Keep official contact details available somewhere other than the affected website. Agree who can temporarily restrict a service, who can recover accounts and who communicates with customers if that becomes necessary.

If there are signs of compromise, preserve relevant records and get qualified help to investigate and contain the affected system. Use a trusted device for recovery. Avoid deleting suspicious logs or making improvised changes that might destroy useful evidence. Settle the immediate incident before deciding whether a redesign or migration is warranted.

For financial fraud in India, use your bank's official contact channel and the [National Cyber Crime Reporting Portal](https://cybercrime.gov.in) or helpline 1930. Where applicable incident reporting requirements exist, follow the relevant official guidance and consult an appropriately qualified specialist.

**Evidence to retain:** a current escalation contact list, the first-response procedure and a rehearsal date. The procedure should be accessible during an outage, not stored exclusively inside the application it describes.

## Run a one-hour review with your team

This exercise finds work rather than certifying that a website is safe. Review evidence that already exists; do not run intrusive tests against production simply because a checklist includes one.

| Time | Check | Record |
| --- | --- | --- |
| First 15 minutes | Active accounts and MFA | Ownership and exceptions |
| Next 15 minutes | Deployed versions and backups | Last update and restore date |
| Next 15 minutes | Order or enquiry-form verification | Test evidence or a gap |
| Last 15 minutes | Alerts, escalation and response | Recipient and next action |

Put each finding into one of three categories: urgent investigation, planned improvement or verified. Assign each unresolved item to a person and a review date. A missing record suggests that you have not yet demonstrated the control; it is not automatically a confirmed vulnerability.

The priority depends on the business. An architecture practice might start with its portfolio, enquiry form, domain and business email. A jewellery shop is likely to care about order verification and refunds. A school or members' portal should prioritise who can access protected records. Begin with the part of your own website whose failure would cause the most harm.

For a small team, keep this review short enough that it can be repeated. Add the checks to the maintenance agreement rather than leaving them to an occasional emergency. Businesses in India and elsewhere can use the same engineering principles; the applicable notification and privacy requirements should be checked for the jurisdictions in which they operate.

## Frequently asked questions

### Does HTTPS mean my website is secure?

HTTPS protects data in transit between browser and server. It does not correct application permissions, fix outdated software, verify payment state or establish that your backups can be restored.

### Is a payment gateway enough to protect an online store?

No. A payment provider can handle its part of payment processing, but your website still has to validate its own orders, permissions and account changes. Ask your developer to demonstrate how failed payments and repeated notifications are handled safely in the provider's sandbox.

### How often should website security checks run?

Review important access changes and urgent advisories when they occur. Keep a recurring maintenance review for software versions, account access, backup evidence and alert ownership. The interval should reflect the sensitivity of the system and how often it changes.

### Should I redesign my website after a security incident?

Not automatically. First contain and investigate the affected service, preserve useful evidence and recover securely. If the existing architecture cannot be maintained safely, a redesign may be appropriate later, but it is not itself a cleanup.

### What are the most important website security checks after a cyber incident?

Preserve relevant records, contact qualified responders and the affected service providers, and investigate privileged access and transaction integrity before attempting recovery. Do not treat a working homepage as proof that the incident is resolved.

## Sources and image credits

- [Bank of India stock exchange disclosure, 24 December 2026](https://nsearchives.nseindia.com/corporate/BANKINDIA2_24122026194751_SKM_36726122414200.pdf): context for the reported attempted incident.
- [CERT-In advisory, 20 November 2026](https://www.cert-in.org.in/s2cMainServlet?VLCODE=CIAD-2026-0062&pageid=PUBVLNOTES02): separate guidance about payment workflows and third-party risks.
- [CISA guidance for small and midsized businesses](https://www.cisa.gov/sites/default/files/publications/CISA%20Insights_Guidance-for-MSPs-and-Small-and-Mid-sized-Businesses_S508C.pdf): protected backups and service provider access.
- [National Cyber Crime Reporting Portal](https://cybercrime.gov.in): official Indian financial-fraud reporting resource.
- Cover photograph: [DesiBoy101, Bank of India Mumbai main branch (2023)](https://commons.wikimedia.org/wiki/File:Bank_of_India,_Mumbai_main_branch_as_viewed_from_left_side.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Cropped, resized and converted; these derivatives retain the same license. This archival photograph does not depict the attempted incident.

## Start with what you can verify

Kawaki Studios builds and maintains websites and web applications from New Delhi for clients in India and internationally. Our [website security hardening](/services/website-security-hardening) service is an option when a site needs a scoped review and implementation. If your WordPress website is already showing suspicious redirects or unfamiliar administrator accounts, see our [WordPress malware removal](/services/wordpress-malware-removal) service.

The useful starting point is to [discuss your website](/contact), describe what it does and identify which systems matter most before deciding on the scope of work. No website can be made invulnerable. Evidence collected while it is working can make faults easier to identify and recovery less uncertain.
