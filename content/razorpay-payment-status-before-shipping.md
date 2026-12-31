---
title: "Razorpay payment status: when should a store ship?"
seoTitle: "Razorpay payment status: when should a store ship?"
slug: "razorpay-payment-status-before-shipping"
primaryKeyword: "how to verify Razorpay payment status before shipping"
excerpt: "Use a prepaid order checklist to distinguish authorised from captured payments, investigate mismatches and prevent duplicate dispatch."
seoDescription: "Use a prepaid order checklist to distinguish authorised from captured payments, investigate mismatches and prevent duplicate dispatch."
featuredImage: "/assets/images/blog/razorpay-payment-status-before-shipping-cover.jpg"
featuredImageAlt: "Before the parcel leaves: Payment to Confirm capture; Order to Match the total; Dispatch to Release once"
featuredImageCaption: "Before the parcel leaves. Original Kawaki Studios illustration."
imageType: "diagram"
featuredImageWidth: 1376
featuredImageHeight: 768
tags: ["Ecommerce", "Field Notes"]
author: "Kawaki Studios"
date: "2026-12-31T15:51:16.380Z"
updated: "2026-12-31T15:51:16.380Z"
status: "published"
autoPublish: false
citations: ["https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps", "https://razorpay.com/docs/webhooks/validate-test"]
relatedSlugs: ["payment-gateway-outage-ecommerce-website", "upi-payment-integration-ecommerce-website"]
---

For a fully prepaid Razorpay order, check that the payment is **captured**, belongs to your exact order and covers the expected amount in the right currency. Then check that the order is still open and has not already shipped. A screenshot, a debit notification or an authorised payment alone is not enough to release a parcel.

This checklist is for a single full payment on a physical order. Deposits, split payments, cash on delivery and partial shipments need separate rules.

## A customer says the payment went through

Start with your store’s order record. Find the Razorpay order ID saved when checkout began. Open your own merchant Dashboard directly and use the matching payment record. Check that you are looking at live transactions, not test data. A buyer may supply a payment reference to help locate the record, but it should not replace your store’s own order reference.

Read the payment and order states together. [Razorpay’s integration guide](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps) distinguishes authorisation from capture. An authorised payment can remain uncaptured and later be refunded automatically. A captured payment is also different from settlement to the merchant’s bank account.

<figure>
<img src="/assets/images/blog/razorpay-payment-status-before-shipping-example.webp" srcset="/assets/images/blog/razorpay-payment-status-before-shipping-example-720.webp 720w, /assets/images/blog/razorpay-payment-status-before-shipping-example.webp 1376w" sizes="(max-width: 760px) 100vw, 760px" width="1376" height="768" loading="lazy" decoding="async" alt="A prepaid order for ₹1,250: Authorised only to Wait for capture; Captured ₹1,200 to Hold for review; Captured ₹1,250 to Check order ID" />
<figcaption>A prepaid order for ₹1,250. Original Kawaki Studios illustration.</figcaption>
</figure>

Consider a fictional ₹1,250 order. A captured ₹1,200 payment leaves a mismatch. Do not change the order total to clear the queue. Check whether a discount was already applied, whether shipping was included and whether the customer paid against a different order. Compare the final amount due at checkout, not the current catalogue price.

If the amount matches but the order ID differs, hold it. Two people can buy the same item at the same price within minutes. A name and timestamp are weak evidence for deciding which parcel should move.

## Make the decision visible to the packing desk

Use three labels with a clear owner for each decision.

- **Waiting for payment confirmation:** no matching captured payment yet. Support checks the provider record again before requesting another payment.
- **Needs review:** conflicting amount, unexpected second capture, refund, dispute, cancellation or an unclear order reference. Ask the person responsible for reconciliation to decide.
- **Ready to pack:** the payment matches, the order is eligible and no prior fulfilment exists. Ordinary inventory, address and risk checks still apply.

A useful internal note reads: “Order 1842, full amount matched, capture confirmed in live Dashboard, no previous dispatch, released by shift lead.” Use internal references rather than forwarding a customer’s financial screenshot to a group chat.

## What if checkout closes before the thank-you page?

The customer’s browser can disappear after payment. Your store needs a way to reconcile without relying on that tab. A developer should verify checkout responses on the server using the order reference stored there, validate incoming webhook signatures and check the provider’s current record when events disagree. Keep credentials server-side.

[Razorpay’s webhook guide](https://razorpay.com/docs/webhooks/validate-test) explains how to recognise duplicate deliveries. There are two decisions here: has this notification already been processed, and has this order already generated a shipment? A second, different notification can refer to the same order. Filtering repeated event IDs alone does not answer the second question.

<figure>
<img src="/assets/images/blog/razorpay-payment-status-before-shipping-test.webp" srcset="/assets/images/blog/razorpay-payment-status-before-shipping-test-720.webp 720w, /assets/images/blog/razorpay-payment-status-before-shipping-test.webp 1376w" sizes="(max-width: 760px) 100vw, 760px" width="1376" height="768" loading="lazy" decoding="async" alt="Two events, one parcel: First valid event to Record payment; Duplicate event to Skip repeat work; Second payment to Review separately" />
<figcaption>Two events, one parcel. Original Kawaki Studios illustration.</figcaption>
</figure>

## Run a dispatch drill before launch

Use test mode and a simulated courier queue. Never buy a real label during this drill. Ask the developer to demonstrate four cases while the person who packs orders watches:

1. An authorised payment stays out of the packing list until capture is confirmed.
2. A matching captured payment appears once even if the customer never returns to the website.
3. The same notification arrives twice. The packing list still has one entry and the simulated courier receives one job.
4. A cancelled order receives a late capture. It moves to review rather than reopening automatically.

Ask for a daily exception list with the oldest unresolved order, the reason it is held and who owns the next check. If a courier request times out, look for an existing shipment before retrying. A slow response does not tell you whether a label was created.

Include these demonstrations in your [ecommerce development brief](/ecommerce-development). For a wider disruption, use the [payment gateway outage guide](/blog/payment-gateway-outage-ecommerce-website) to plan customer communication.

## Frequently asked questions

### Should a customer pay again if an order still shows pending?

First reconcile the original attempt with the merchant record. Asking for another payment too early can create two successful payments for a single order.

### Does a captured payment rule out fraud?

No. Capture is a payment state, not proof of identity or a guarantee against later disputes. Apply your normal risk checks separately.

### Can a small store run this process manually?

Yes, if a designated person can check each order and maintain a shared dispatch record. When two shifts can release the same order, add a system control that prevents a second release.
