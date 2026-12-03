# Dev notes — Baileys gotchas

## 1. Silent message drop (fake newsletter contextInfo)

### The Rule
Never add `forwardedNewsletterMessageInfo` with unverified/fake newsletter JIDs to outgoing messages. WhatsApp verifies newsletter JIDs server-side and silently drops messages with invalid ones — no error thrown, `sendMessage()` resolves OK, but user never receives the message.

**Why:** Reactions worked (no contextInfo) but image/text replies with `forwardingScore: 999 + forwardedNewsletterMessageInfo` were silently dropped by WhatsApp. Confirmed by comparing `react-ok` (no contextInfo, delivered) vs `reply-ok status=1` but user sees nothing.

**How to apply:** Keep `buildChannelForwardContext()` returning only `{ mentionedJid: [] }` (or just omit contextInfo entirely). Do NOT add `forwardingScore`, `isForwarded`, or `forwardedNewsletterMessageInfo` to messages unless the channel JID is a real, verified WhatsApp channel.

### Image send reliability
Use `sendImage()` (downloads via axios first → sends buffer → falls back to text) instead of `sock.sendMessage(jid, { image: { url: '...' } })` inline. Inline URL sends let Baileys handle the download, which can fail silently. The `sendImage()` pattern gives proper error logging and text fallback.

## 2. Group admin / LID matching for moderation

When building group moderation features (anti-flood, anti-link, etc.) that need to
check "is this sender an admin/owner", never rely solely on strict `participant.id === senderJid`
equality against `groupMetadata()` results.

**Why:** WhatsApp participant IDs can appear as either `@s.whatsapp.net` or `@lid` depending on
privacy settings, and the two forms for the same person don't string-match. This codebase already
has separate LID-mapping logic elsewhere for this reason. A strict-equality admin check silently
fails to recognize real admins/owners, causing moderation actions (deletes, warns, kicks) to hit
users who shouldn't be penalized.

**How to apply:** Compare by phone digits (`id.replace(/\D/g, '')`) as a fallback alongside direct
ID equality. Also treat `groupMetadata()` failures as "assume exempt" (fail open), not "assume
non-admin" (fail closed) — an API hiccup should never cause a moderation action against an
innocent user. Any per-user async read-modify-write group-settings state (e.g. warn counters) that
can be triggered by rapid concurrent events should be serialized per group+sender key to avoid
lost-update races when multiple events land before the previous write finishes.
