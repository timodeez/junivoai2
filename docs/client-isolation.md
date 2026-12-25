# Client access and staff alerts

JuniVo keeps its original SkinPress account, login list and encrypted records. Add another business through the server's `PORTAL_CLIENTS` list. Give every business a permanent, unique ID. Reassigning a retired ID gives the new business access to its previous records. Reserve every login and every agent for exactly one business. Change the registry and matching `ALERT_ROUTES` together.

## Before activating a business

1. Verify the business, its staff addresses, its phone and SMS agent IDs and each linked booking or social account. Avoid sending customers to a shared Retell dashboard. Protect the Retell workspace separately since access there can include several businesses.
2. Configure an explicit route for each voice agent. Set `email_to` to verified staff recipients. The optional SMS agent uses the email route for the first voice agent of the same business. The default route is reserved for SkinPress when a client list is configured.
3. Use signed `call_analyzed` events or the generated `email_staff_alert` post-call function with the original nested call object. The added business needs a valid agent ID, call ID, inbound direction and phone call type. Keep argument-only delivery off. When using [Retell webhooks](https://docs.retellai.com/features/webhook-overview), check which events the agent actually delivers. An inbound `call_ended` can flag failures or staff requests before analysis. Subscribe to `transfer_cancelled` to receive a review notice for an interrupted transfer. An ordinary completed call waits for analysis.
4. New agents should extract `callback_confirmed` and `needs_staff_followup` as booleans. A number appears only when both are true, the number is complete and consent signals agree. Missing confirmation keeps the number hidden on older agents. Staff must check the latest contact preference before calling. Never substitute caller ID. A review notice by itself does not authorize a callback.
5. Run the offline tests before cutover. Verify an authorized synthetic inquiry in two separate browser profiles. Check the business name, inbox, prices, booking links and staff destinations. Confirm that duplicate deliveries produce one review and a later escalation still reaches the intended team. Retry one SMS handoff and then request the same method in a second message. The retry should share the first delivery key. The new message should get a different key.

## Dashboard boundaries

- A staff member's email determines which business receives a login code. A code or session from a different business is rejected after reassignment.
- Successful sign-in and session checks return a `workspace` value. Include it in `X-JuniVo-Workspace` for data, save and draft requests. The server independently authenticates the session. An old tab receives `409 client_changed` and must discard its displayed records and drafts.
- Before saving a provider interaction, the server checks that its ID is in the signed-in business's current feed. A provider outage can prevent an update. Refresh and try again once the feed is current.
- All added businesses use the configured Retell workspace and webhook signing key. Separate provider credentials per business are outside this configuration. Keep every secret and actual business registry out of public source control.

## Offline verification

```sh
node --test "test/portal-*.test.js" test/client-build.test.js test/client-alerts.test.js test/retell-webhook.test.js test/sms-handoff.test.js
```

The builder test generates 18 fictional clients and uses the exported settings in the webhook and dashboard code. The simulated provider deliberately returns every client's records. Each desk must see only its own confirmed callback, and the simulated mail service must receive one notice per client without caller details. These checks do not prove inbox delivery or live model behavior.
