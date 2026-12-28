---
title: "What Should a Website Maintenance Agreement Include?"
seoTitle: "Website Maintenance Agreement: AMC Checklist and SLA"
slug: "what-should-website-maintenance-agreement-include"
primaryKeyword: "what should a website maintenance agreement include"
excerpt: "A buyer’s checklist for maintenance contracts and annual maintenance contracts (AMCs): scope, support, recovery, pricing, ownership and handoff."
featuredImage: "/assets/images/blog/what-should-website-maintenance-agreement-include-cover.jpg"
tags: ["Web Development", "Maintenance", "Security", "Guides"]
seoKeywords: "what should website maintenance include, website maintenance agreement checklist, web maintenance SLA, monthly website maintenance cost, website support retainer"
seoDescription: "Review a website maintenance agreement or AMC before signing: scope, response times, backups, reporting, extra costs and account ownership."
status: "published"
author: "Kunal Sharma"
scheduledDate: "2026-11-03"
date: "2026-11-11T11:39:40.612Z"
updated: "2026-12-27T21:42:17.000Z"
---

# What Should a Website Maintenance Agreement Include?

A website maintenance agreement, sometimes called an annual maintenance contract (AMC) in India, should define the website and integrations covered, recurring tasks, support hours, incident response targets, backups and restoration, cost, approval of extra work, reporting, account ownership and how the agreement ends. A maintenance retainer does not automatically cover every new development request; write the services and exceptions down.

Start by identifying what needs to keep working. For a boutique business, that might be the enquiry form and project gallery. For a store, it might be the checkout and order data. A custom application may need sign-in, external API and database checks. The contract should name the journeys and systems that matter to the business instead of using a general promise to keep everything updated.

What should a website maintenance agreement include in practice? This article focuses on the written commitments to review in a quote, rather than on the range of website maintenance services themselves. See our separate [website maintenance scope and cost guide](/blog/website-maintenance-services-what-they-include-and-cost) for maintenance tasks, site types and pricing factors.

> ### The agreement at a glance
> Name the tasks, frequency, limits, support window, recovery targets, evidence of completed work, who owns the accounts and how handoff works.

---

## 1. The Core Difference: Proactive Maintenance vs. Reactive Break-Fix

Agree which work is preventive and which is incident response. They are different services and can have different schedules.

| Dimension | Ad hoc support | Recurring maintenance |
| --- | --- | --- |
| Trigger | A specific fault or request | Scheduled checks and updates |
| Response | Provider availability and quote | As defined in the support agreement |
| Security work | Agreed remediation for a known problem | Regular review and prioritised fixes |
| Budget | Price for identified repair | Agreed recurring charge and extras |
| Documentation | Discovery may be needed on each issue | Logs and handoff can be agreed up front |

A recurring arrangement gives the owner a regular review point, but it does not remove every risk. Make the difference between prevention, incident handling and new development explicit.

Explore our dedicated capabilities: [Website Maintenance Services](/website-maintenance).

---

## 2. The 6 Non-Negotiable Pillars of a Maintenance Contract

A maintenance contract should describe each of these technical areas in enough detail to check whether the work has actually been done. The list is a starting point and each schedule or task must match your site.

### 1. Security Patching and Dependency Audits
Software libraries receive continuous security updates. For Node.js and Next.js applications, ask how dependency advisories are reviewed, prioritised and tested before a fix is released.

For content management systems, core files and third-party extensions must be updated in an isolated staging environment before deployment to production. For changes that could break important functionality, specify staging verification and a rollback plan.

### 2. Automated Offsite Backup Protocols
A professional agreement must define three backup dimensions:
- **Frequency:** Agree a schedule for database, media and code backups according to how often important data changes.
- **Storage Isolation:** Keep an appropriately protected copy independent of the primary environment.
- **Restoration Verification:** Agree a periodic test restoration and document its date and result. The [WordPress backup handbook](https://developer.wordpress.org/advanced-administration/security/backup/) explains the need for both database and site files where applicable.

Review our technical recovery capabilities: [Website Security & Maintenance Services](/website-security-maintenance).

### 3. Continuous Uptime and Telemetry Monitoring
An agreement should name the monitoring method, review schedule and recipient of alerts:
- Agreed checks for important URLs and customer journeys, not just a server response.
- Certificate and domain renewal responsibilities and notification window.
- Performance reviews of named pages and what happens when an important regression appears.

### 4. Codebase Maintenance & Staging Verification
For changes that could affect customers, agree a test and release workflow:
\`\`\`
Feature / Patch Branch ──> Staging Environment Test ──> Automated Build Gate ──> Production Release
\`\`\`
This sequence makes it possible to check that the affected journey still behaves as expected after a change and to identify a rollback point.

### 5. Third-Party API & Webhook Health Checks
Modern websites rely heavily on connected microservices (CRM endpoints, email dispatchers, payment processors, transactional SMS). Maintenance agreements must include periodic verification of API authentication tokens, webhook delivery logs, and error recovery queues.

### 6. Support hours, incident response and recovery targets

The service level agreement (SLA) should define when support is available, how an incident is reported, what is acknowledged and how recovery is measured. Response time and recovery time are separate: an engineer can acknowledge an incident well before the affected service is restored.

| Severity example | What is affected | What to agree |
| --- | --- | --- |
| Critical | Site unavailable, checkout unavailable or security incident | Incident channel, coverage hours, acknowledgment and mitigation targets |
| High | Serious problem with lead forms or an important user journey | Acknowledgment, workaround or repair target |
| Standard | Non-blocking issue, copy update or minor layout change | Request queue, approval and planned release |

These categories are examples, not delivery promises. Put the times in the written scope and confirm whether weekends and holidays count. If a provider quotes a response within an interval, ask whether it means someone acknowledges the request, starts work or completes the fix. A third-party outage may need escalation to a separate supplier.

## What should a website maintenance agreement include to make SLAs testable?

Use this buyer's checklist when comparing quotes. Ask for each answer in writing, before approving the proposal.

| Contract question | What would make the answer useful |
| --- | --- |
| Which system is covered? | Named website, hosting environment, key integrations and customer journeys |
| When does an incident clock start? | A written trigger and agreed channel, with support hours and timezone |
| What data is recoverable? | Named backup sources, recovery point target (acceptable data age), recovery time target (target restoration duration), last test result |
| How can I verify a successful update? | A dated test result for the affected journey, such as test data reaching a form's agreed destination |
| Who owns the accounts? | Business-held administrative access; separate delegated access for the provider |
| How do we exit? | Current appropriate backups, documentation, account inventory and removal of provider access |

For example, a storefront checkout test should verify the intended result without creating a real customer transaction. A form test should check the enquiry reaches its intended test endpoint rather than only showing a success message. State what evidence the report can contain without disclosing customer information.

---

## 3. What Maintenance Agreements Should NOT Include

Equally important as what is covered is what constitutes out-of-scope work. Misunderstanding scope boundaries causes friction between clients and agencies:

1. **Major Feature Re-Architectures:** Commissioning a brand-new customer dashboard, rebuilding an entire checkout funnel, or developing a custom mobile app is considered project work, not routine maintenance.
2. **Extensive Creative Redesigns:** While minor CSS adjustments and banner updates fall under monthly hours, full template overhauls require separate design sprints.
3. **Third-Party Infrastructure Fees:** Hosting server compute fees, domain registrations, and third-party SaaS licenses (like CRM or transactional email subscriptions) may be billed separately from the maintenance fee. Confirm who pays and who owns each account.
4. **Post-Malware Forensic Eradication:** Recovering a site that was neglected prior to contract signing and suffered extensive database injection typically requires an initial remediation sprint. Read our incident guide on [WordPress Malicious Redirects Cleanup](/blog/wordpress-malicious-redirects-cleanup).

---

## 4. Pricing and extra work in a maintenance agreement

The fee depends on what is maintained and what support is included. An hourly maintenance request, a fixed monthly allowance and a separately contracted on-call arrangement are different commercial models. Ask which one you are comparing, whether unused time can be carried forward, and how additional tasks are priced and approved.

Kawaki's published Essential package is ₹10,000/month for website care and local SEO. The Growth package is ₹20,000/month for SEO, website updates and content. New builds and tailored work are quoted after discovery and billed by milestone. These are Kawaki's published package prices, not a market-wide hourly rate or a promise of a particular incident-response window.

See [pricing](/pricing) for the current scope, and [website maintenance services and costs](/blog/website-maintenance-services-what-they-include-and-cost) to compare what maintenance includes. Infrastructure subscriptions, extra work and emergency cover should be stated separately if applicable. Specify that additional work requires written approval before it starts.

---

## 5. Maintenance Checklist Before Signing an Agreement

Before executing an ongoing technical agreement, confirm that your contract satisfies these eight criteria:

1. **Explicit Unused Hour Policy:** Do unused monthly retainer hours roll over to the following month, or do they expire at month-end?
2. **Dedicated Staging Server:** Does the agency test all updates on a separate staging environment before touching production?
3. **Git Version Control Mandate:** Are all changes committed to your organization's version-controlled repository with clean commit messages?
4. **Emergency Contact Channel:** Which channel receives critical incident reports? Is there separate out-of-hours coverage, and what does it cost?
5. **Detailed Monthly Reporting:** Does the agreement mandate a monthly executive report detailing completed updates, security scans, uptime percentage, and Core Web Vitals health?
6. **No Host Lock-In:** Does your organization maintain administrative ownership of domain names, hosting accounts, and third-party service credentials?
7. **Clear Termination Clause:** What notice, renewal, termination and handoff terms apply?
8. **Transparent Out-of-Scope Hourly Rates:** What is the agreed hourly rate for feature development exceeding monthly retainer hours?

---

## 6. Frequently Asked Questions (FAQ)

### Why do custom Next.js websites need maintenance if they don't use WordPress plugins?
While modern Next.js and static platforms do not suffer from fragile WordPress plugin conflicts, they still depend on underlying npm libraries, browser rendering standards, Node.js runtimes, and third-party API endpoints that change over time. Ongoing maintenance helps address dependency advisories, API changes and performance regressions.

### Can our internal team handle maintenance instead of an agency?
If your organization employs full-time software engineers with bandwidth allocated for routine patching, monitoring, and backups, internal maintenance is viable. However, growing teams often find delegating routine maintenance to an external studio frees their core developers to focus on revenue-generating product features.

### What happens if our website goes down over the weekend?
Weekend response depends on the contracted support hours. A monitoring system may detect an incident outside that period without creating an obligation for immediate engineer response. Agree the contact method, coverage and targets before signing.

### Does website maintenance help SEO?
Maintenance can help keep pages accessible, monitor broken URLs and improve user experience. [Google’s page experience guidance](https://developers.google.com/search/docs/appearance/page-experience) recommends good Core Web Vitals but makes clear they do not guarantee top rankings.

### What is the difference between response time and recovery time?
Response time measures the agreed acknowledgment or start of incident handling. Recovery time measures when the affected service is restored to the agreed usable state. Set both targets independently in the SLA, including what counts as recovery.

### What should you ask for in a WordPress support SLA before signing?
Ask how plugin and core updates are tested (staging site first, never straight on production), whether appropriately scheduled offsite backups and recovery tests are included, how quickly active malware or redirect incidents are triaged, what response window applies to critical outages, and whether you keep full admin access to hosting and repositories if you leave.

### What is the difference between website maintenance packages and hosting-only plans?
Hosting plans keep server hardware online and handle operating-system patches, whereas website maintenance packages cover application-level work: dependency and CMS updates, broken form or checkout fixes, security hardening, Core Web Vitals checks, and small content or layout updates by engineering staff.

---

## Conclusion: Protect Your Digital Investment

Your website is a critical commercial asset that directly drives revenue, customer trust, and brand reputation. Treating ongoing maintenance as defined work gives both the business and provider a clear way to review reliability and agree next steps.

If your team is seeking a reliable technical partner for ongoing website support, [schedule an architectural consultation with Kawaki Studios](/contact) or explore our [Website Maintenance Services](/website-maintenance).

