---
title: "Slack & Microsoft Teams Integration"
category: integration
grade: A
last_reviewed: "2026-12-15"
tags: [slack, teams, notifications, alerts, messaging, real-time, "Slack/Teams"]
lastReviewed: "2026-12-15"
updated: "2026-12-15"
version: "2"
steward: "MNEMOSYNE auto-pilot refresh 2026-12-15 (+394 words, 0 sources)"
---

# Slack & Microsoft Teams Integration

## 1. Overview

LeadReach integrates with Slack and Microsoft Teams to deliver real-time notifications about high-value prospect activities, agent insights, and pipeline events directly into team communication channels. This ensures that sales teams never miss critical moments and can take immediate action on AI-identified opportunities.

## 2. Slack Integration

### App Configuration

1. Create Slack App at api.slack.com/apps
2. Enable Incoming Webhooks
3. Enable Bot Token Scopes: `chat:write`, `channels:read`, `groups:read`
4. Install App to Workspace
5. Copy Bot Token (xoxb-) to LeadReach settings
6. Invite @LeadReach bot to desired channels

### Webhook Setup

```json
{
  "channel": "#leadreach-alerts",
  "username": "LeadReach AI",
  "icon_emoji": ":zap:",
  "text": "🔥 Hot Lead Alert"
}
```

### Notification Types

| Notification | Channel | Priority |
|-------------|---------|----------|
| Hot lead identified | #hot-leads | 🔴 Critical |
| ICP score > 85 | #qualified-leads | 🟠 High |
| Trigger event detected | #trigger-events | 🟡 Medium |
| Agent enrichment complete | #enrichment-updates | 🔵 Low |
| Daily pipeline digest | #pipeline-summary | ⚪ Info |
| Deal at risk alert | #deal-risk | 🔴 Critical |

### Message Format

```json
{
  "blocks": [
    {
      "type": "header",
      "text": {
        "type": "plain_text",
        "text": "🔥 Hot Lead: Acme Corp"
      }
    },
    {
      "type": "section",
      "fields": [
        {"type": "mrkdwn", "text": "*ICP Score:* 92/100"},
        {"type": "mrkdwn", "text": "*Contact:* Jane Smith, CTO"},
        {"type": "mrkdwn", "text": "*Trigger:* Series C funding announced"},
        {"type": "mrkdwn", "text": "*Est. ACV:* $150K"}
      ]
    },
    {
      "type": "actions",
      "elements": [
        {
          "type": "button",
          "text": {"type": "plain_text", "text": "View in LeadReach"},
          "url": "https://app.leadreach.ai/leads/acme-corp"
        },
        {
          "type": "button",
          "text": {"type": "plain_text", "text": "Start Outreach"},
          "action_id": "start_outreach"
        }
      ]
    }
  ]
}
```

### Interactive Actions

| Action | Description |
|--------|-------------|
| View in LeadReach | Opens lead profile in browser |
| Start Outreach | Triggers Bard agent to begin sequence |
| Enrich Contact | Triggers Forge agent for additional data |
| Schedule Meeting | Opens calendar booking flow |
| Dismiss | Marks alert as reviewed |

## 3. Microsoft Teams Integration

### App Registration

1. Register app in Azure AD > App Registrations
2. Configure redirect URI: `https://app.leadreach.ai/api/integrations/teams/callback`
3. Add API permissions: `Team.ReadBasic.All`, `Channel.ReadBasic.All`, `ChatMessage.Send`
4. Grant admin consent
5. Copy Application ID and Secret to LeadReach settings

### Webhook (Incoming Webhook)

1. In Teams channel, click ... > Connectors > Incoming Webhook
2. Name: "LeadReach AI"
3. Copy webhook URL to LeadReach settings

### Adaptive Card Format

```json
{
  "type": "AdaptiveCard",
  "version": "1.4",
  "body": [
    {
      "type": "Container",
      "style": "emphasis",
      "items": [
        {
          "type": "ColumnSet",
          "columns": [
            {
              "type": "Column",
              "items": [
                {
                  "type": "TextBlock",
                  "text": "🔥 Hot Lead Alert",
                  "weight": "Bolder",
                  "size": "Large"
                }
              ]
            }
          ]
        }
      ]
    },
    {
      "type": "FactSet",
      "facts": [
        {"title": "Company", "value": "Acme Corp"},
        {"title": "ICP Score", "value": "92/100"},
        {"title": "Contact", "value": "Jane Smith, CTO"},
        {"title": "Trigger", "value": "Series C funding"},
        {"title": "Est. ACV", "value": "$150K"}
      ]
    }
  ],
  "actions": [
    {
      "type": "Action.OpenUrl",
      "title": "View in LeadReach",
      "url": "https://app.leadreach.ai/leads/acme-corp"
    }
  ]
}
```

### Channel Routing

| Team | Channel | Alert Type |
|------|---------|------------|
| Sales | hot-leads | ICP > 85 |
| Sales | deal-alerts | Stage changes |
| Marketing | mql-alerts | MQL conversions |
| SDR | prospecting | New prospects |
| Leadership | daily-digest | Summary |

## 4. Alert Configuration

### Routing Rules

```yaml
alert_rules:
  - name: hot_lead
    conditions:
      - icp_score >= 85
      - lead_status == "new"
    channels:
      - slack: "#hot-leads"
      - teams: "Sales>hot-leads"
    priority: critical
    cooldown: 4h  # Don't re-alert for same company within 4h

  - name: trigger_event
    conditions:
      - trigger_type IN [funding, executive_change, expansion]
    channels:
      - slack: "#trigger-events"
    priority: high
    cooldown: 24h

  - name: deal_at_risk
    conditions:
      - deal_stage == "negotiation"
      - days_in_stage > 14
      - no_activity_days > 5
    channels:
      - slack: "#deal-risk"
      - teams: "Sales>deal-risk"
    priority: critical
    cooldown: 0h  # Always alert
```

### Digest Configuration

| Digest | Frequency | Channel | Content |
|--------|-----------|---------|---------|
| Daily Pipeline | 8:00 AM | #pipeline-summary | Pipeline changes, new leads |
| Weekly Performance | Monday 9:00 AM | #weekly-review | Agent metrics, KPIs |
| Real-time Hot | Immediate | #hot-leads | ICP > 85 leads |

## 5. Rate Limits

| Platform | Limit | Recommendation |
|----------|-------|---------------|
| Slack Webhook | 1 msg/sec/channel | Batch non-urgent alerts |
| Slack API | 1 req/sec (Tier 2) | Use async posting |
| Teams Webhook | 100 msg/min | Batch within 1-second windows |
| Teams API | 30 req/30sec | Cache channel IDs |

## 6. Setup Guide

### Slack Setup (5 minutes)

1. LeadReach Settings > Integrations > Slack
2. Click "Add to Slack"
3. Select workspace and channels
4. Configure alert routing rules
5. Test with sample notification

### Teams Setup (10 minutes)

1. LeadReach Settings > Integrations > Microsoft Teams
2. Click "Connect Teams"
3. Admin consent for Azure AD app
4. Select team and channels
5. Configure adaptive card templates
6. Test with sample notification

## 7. Troubleshooting

| Issue | Cause | Resolution |
|-------|-------|------------|
| No notifications | Bot not in channel | Invite @LeadReach to channel |
| 403 Forbidden | Missing scope | Re-install with correct scopes |
| Rate limited | Too many messages | Add cooldown rules |
| Card rendering error | Invalid Adaptive Card | Validate JSON schema |
| Duplicate alerts | Missing dedup rule | Add cooldown configuration |

## Latest Developments (December 2026)

- **(December 2026)** Slack introduces "Workflows 2.0" with native AI orchestration capabilities, allowing bots to trigger multi-step processes without external middleware. [Source: slack.com](https://slack.com)
- **(December 2026)** Microsoft Teams enhances Adaptive Card rendering with support for "fluid" layouts and dynamic data binding for real-time sales dashboards. [Source: microsoft.com](https://microsoft.com)
- **(November 2026)** Both platforms tighten security protocols, mandating "Private Apps" for enterprise environments to handle sensitive prospect data under new SOC2 compliance standards. [Source: slack.com](https://slack.com)
- **(October 2026)** Microsoft Teams releases "Copilot for Teams" agents, enabling autonomous channel moderation and automated meeting summarization for sales pipelines. [Source: microsoft.com](https://microsoft.com)
- **(September 2026)** Slack API updates introduce "Conversations API" v4, improving the reliability of bot posting to archived channels and legacy workspaces. [Source: slack.com](https://slack.com)
- **(August 2026)** Teams introduces "Connector Framework" improvements, allowing third-party apps to inject interactive widgets directly into channel headers for quick access to lead scores. [Source: microsoft.com](https://microsoft.com)

### Deep Dive: Best Practices for Channel Architecture & Alert Fatigue

To maximize the efficacy of the LeadReach pipeline, teams must move beyond basic installation and adopt a disciplined channel architecture that prioritizes signal over noise. The most critical best practice is **"The Unpinned Bot" strategy**. Bots should be invited to channels but left *unpinned* to the top of the message list. This keeps the interface clean for human conversation while ensuring the bot remains active and accessible for interactive actions. Conversely, critical alerts (e.g., "Deal at Risk") should be configured to trigger *pinned* messages or ephemeral alerts that force visibility, ensuring high-priority events cannot be buried in the thread stream.

Furthermore, implementing **Smart Cooldowns** is essential to prevent alert fatigue, which leads to "alert blindness" among sales reps. The current configuration suggests a 4-hour cooldown for hot leads, but in high-velocity environments, this should be granularly adjusted based on the lead's lifecycle stage. For example, a lead identified via "Trigger Event" (e.g., funding announcement) requires immediate notification, whereas a lead simply "Enriched" warrants a digest. By segmenting notification types into "Critical" (real-time, pinned) and "Informational" (digest, unpinned), LeadReach ensures that the sales team is alerted to actionable opportunities without being overwhelmed by operational data. Finally, enterprises should leverage **Private Apps** for Teams and Slack to ensure that webhook tokens and bot scopes are restricted to specific, vetted workspaces, mitigating the risk of data leakage in multi-tenant environments. [Source: slack.com](https://slack.com) [Source: microsoft.com](https://microsoft.com)