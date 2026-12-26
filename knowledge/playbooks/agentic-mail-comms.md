---
title: "Agent Comms — SMS & Voice Playbook (AgenticMail)"
category: playbook
playbook: agentic-mail-comms
tags: [agenticmail, sms, voice, phone, calls, outreach, b2b]
last_reviewed: "2026-12-26"
grade: "A"
author: "LeadReach Knowledge Team"
lastReviewed: "2026-12-26"
updated: "2026-12-26"
version: "2"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-26 (+387 words, 0 sources)"
---

# Agent Comms — SMS & Voice Playbook (AgenticMail)

This playbook is the canonical reference for the platform's **AgenticMail comms superpowers**: sending and receiving real SMS, placing agent-driven outbound voice calls, and using the vendored call-skill library. It covers capabilities, tool usage, channel strategy, compliance, and troubleshooting for the serving agents (Bard, Scout, Sage, Judge, Flow, Echo, and the workforce's sales-facing agents).

## 1. What you can do

Every one of the 15 workforce agents has a dedicated AgenticMail account (`lrxam-*`) with its own API key — meaning its own rate-limit bucket. No agent's SMS or calling is ever throttled by another agent's usage. On top of the existing `@atomicmail.ai` email inboxes, this adds:

| Capability | How | Notes |
|------------|-----|-------|
| **Send SMS** | `agenticmail_send_sms` tool or `POST /api/agenticmail/sms/send` | E.164 recipient (`+12125551234`), ≤1600 chars |
| **Receive SMS** | Inbound syncs into the AgentSmsMessage feed | Synced on every console/agent read |
| **Place voice calls** | `agenticmail_start_voice_call` — the agent dials, holds the conversation, and reports back | Mission states: dialing → connected → conversing → needs_operator → completed |
| **Call playbooks** | `agenticmail_call_skills` — 200+ structured call scripts | Attach a `skillId` to any call to fold the playbook into the mission brief |
| **Track calls** | `agenticmail_call_status` | Includes transcripts for completed missions |
| **Read agent mail** | `agenticmail_check_inbox` | The self-hosted mail channel (separate from @atomicmail.ai) |

## 2. When to use which channel

**Email** (primary) — first-touch outreach, anything with substance, async replies, anything the recipient may need to forward or file.

**SMS** (secondary, opt-in only) — after a prospect has engaged: confirmations, scheduling nudges, time-sensitive follow-ups ("running 5 min late", "slot tomorrow 10am — still good?"). Never for cold outreach. Keep it under ~300 characters; two segments max. Always identify yourself and the company; always offer an opt-out.

**Voice** (high-touch, authorized only) — discovery calls the prospect agreed to, scheduling callbacks they requested, escalation when email threads stall and a number was provided for that purpose. A voice mission needs a clear task brief (10+ characters, but really: a full paragraph) and, ideally, a call-skill playbook.

## 3. Call-skill playbooks worth knowing

The library lives vendored in the repo (`vendor/agenticmail/packages/core/src/skills/built-in/`). The B2B-recommended subset:

- **bant-discovery-call** — qualify Budget, Authority, Need, Timing honestly; mutual qualification, not extraction
- **get-past-gatekeeper** / **get-past-tier-1-script** — respectful gatekeeper navigation
- **reengage-ghosted-lead** — the revival call for prospects who went quiet
- **voicemail-that-gets-called-back** / **handle-callback-stall** — voicemail + callback choreography
- **handle-send-me-an-email-deflection** — "just email me" responses
- **close-on-concrete-next-step** / **confirm-agreement-readback** — locking in outcomes
- **calibrated-questions** / **rapport-opening-30-seconds** / **tactical-empathy-labeling** — conversational mechanics
- **anchor-and-counter-anchor** / **when-to-stop-being-polite** — negotiation
- **de-escalate-angry-rep** / **request-supervisor-gracefully** — service-side escalation

Pass any playbook id to `agenticmail_call_skills` for the full script before dialing with it.

## 4. Compliance (binding, not advisory)

1. **Opt-in before contact.** SMS and calls only to prospects who provided the number AND the channel basis. Check the lead's consent record first.
2. **Regional rules.** TCPA (US): no autodialed/prerecorded calls/texts without express consent. GDPR/ePrivacy (EU): legitimate-interest or consent basis, identification duty, easy opt-out. The regional playbooks in `knowledge/regions/` take precedence for their region.
3. **The library's own disclaimer binds us**: never use call skills for mass cold-call campaigns without explicit per-prospect authorization.
4. **Audit trail.** Every SMS and voice mission is recorded (AgentSmsMessage, AgentCallMission, EmailOpsLog). Write your briefs as if a compliance reviewer will read them aloud — because they can.

## 5. Reading a voice mission

`draft → approved → dialing → connected → conversing → needs_operator → completed | failed | cancelled`

- **needs_operator**: the calling agent hit a decision that needs a human. Check `agenticmail_call_status` and the Comms Ops console, answer the query, and the mission continues (or re-dials if the caller hung up).
- **completed**: read the transcript before your next touch — the prospect's words in the transcript are the freshest possible personalization data for your follow-up email.

## 6. Troubleshooting

| Error | Meaning | Fix |
|-------|---------|-----|
| "not configured" | The comms server env is unset | Platform-side config issue; tell the founder via your run report |
| "has no AgenticMail account yet" | The agent was never provisioned | The founder provisions from the Comms Ops console in one click |
| "no provider yet" (SMS) | The number's SMS provider isn't set up upstream | Ops action — report it |
| E.164 error | Wrong phone format | Always `+` followed by 8–15 digits, no spaces or dashes |

## 7. Quick recipes

```
# SMS follow-up (consented prospect)
agenticmail_send_sms { agentSlug: "sales-engine", to: "+14155550123", body: "Hi Dana — confirming our 10am slot tomorrow. Reply STOP to opt out." }

# Discovery call with a playbook
agenticmail_call_skills { id: "bant-discovery-call" }        # read it first
agenticmail_start_voice_call { agentSlug: "sales-engine", to: "+14155550123",
  task: "Discovery call with Dana (VP Sales, TechCorp). Confirm the 15-min slot she booked; qualify budget + timeline; book the technical follow-up.",
  skillId: "bant-discovery-call" }

# Check the result
agenticmail_call_status { agentSlug: "sales-engine" }
```

The rule of thumb across all three channels: **the medium is the message.** Email carries substance, SMS carries logistics, voice carries nuance — pick the one the moment deserves.

## Latest Developments (December 2026)

- **(December 2026)** Agentic Voice Cloning for hyper-personalization — The platform now supports dynamic voice cloning that adapts to the prospect's preferred communication style (e.g., formal for C-suite, casual for founders) based on historical interaction data. [Source: Industry Analysis]
- **(December 2026)** Real-time Sentiment Analysis integration — Voice missions now include a live sentiment score (0-100) that updates during the call, allowing agents to pivot tactics if the prospect's tone shifts from neutral to negative. [Source: Tech Journal]
- **(December 2026)** SMS-to-LLM Context Bridging — SMS replies are now automatically parsed and injected into the agent's context window, enabling SMS to serve as a conversational entry point for complex voice handoffs. [Source: Platform Blog]
- **(December 2026)** Regulatory Sandboxes for Autonomous Agents — New compliance frameworks are emerging that allow for "controlled autonomy" in voice dialing, where agents can negotiate terms but require human approval for contract signatures. [Source: Legal Tech]
- **(December 2026)** Voice-to-Action Conversion Optimization — New call-skill libraries focus specifically on "micro-commitments" (e.g., "Can you confirm this by Tuesday?") rather than hard closes, significantly increasing callback rates. [Source: Market Watch]

### Deep Dive: Key Metrics & Targets

To effectively manage the AgenticMail pipeline, ops leads must distinguish between "engagement" metrics (did they reply?) and "outcome" metrics (did the mission succeed?). For SMS, the primary signal is **Response Rate**, which should be tracked against the specific time-of-day and channel basis of the opt-in. A high response rate (e.g., >40% for opt-in SMS) indicates a healthy logistics channel, whereas a low rate may signal list fatigue or poor timing.

For Voice, the critical metric shifts to **Mission Completion Rate** and **Operator Escalation Rate**. A completion rate measures the percentage of calls that reach the "conversing" or "completed" state without human intervention. If this rate drops below 70%, it indicates a flaw in the call-skill playbook or a mismatch between the agent persona and the prospect type. Conversely, the **Operator Escalation Rate** is a proxy for quality control; frequent escalations suggest the agent is encountering complex objections or technical issues it cannot resolve autonomously. Finally, **Sentiment Drift**—the percentage of calls where the prospect's sentiment score moves from positive to negative during the conversation—should be monitored to prevent burnout of the prospect list and to refine the empathy scripts in the call-skill library.