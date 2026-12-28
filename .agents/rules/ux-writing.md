# Product Language & UX Writing Rules

Mandatory rules for all user-facing text in Referenzo. Companion to [product-vocabulary.md](./product-vocabulary.md).

## Communication Contexts

Keep these five contexts separate—never use them interchangeably:

| Surface | Language |
|---|---|
| Application UI | User-oriented product language |
| MCP tool names | Domain-oriented capability vocabulary |
| MCP descriptions | Precise machine-readable capability explanations |
| API / Code / Docs / Logs | Conventional technical terminology |
| Product marketing | Positioning and value-oriented language |

## 1. User-Facing Language Principles

**Prioritise:**
- Clarity over technical detail.
- Conciseness over lengthy explanations.
- Natural, calm, professional wording over robotic phrasing.
- Consistent terminology over arbitrary synonyms.
- Action-oriented language over implementation descriptions.
- User intent over internal system behaviour.

**Avoid:**
- Raw implementation details, database terms, API terms, or protocol names in UI copy.
- Unnecessary explanations of how the software works internally.
- Generic AI marketing language, fake urgency, excessive exclamation marks, emojis, or overly apologetic wording.
- Vague labels (`Proceed`, `Execute`, `Process`, `Submit`, `No data found`).

## 2. Separate Implementation from Presentation

Internal mechanics stay in docs, code comments, and diagnostics—not in UI copy.

- **Bad:** `"Login with your browser using OAuth PKCE."`
- **Good:** Heading `Sign in to Referenzo` · Subtitle `Continue securely with your browser.` · Button `Continue`

Expose technical details in the UI only when users genuinely need them to make an informed decision.

## 3. UX Content Hierarchy

- **Page titles:** Describe the user's goal (`Sign in`, `Connected agents`, `Workspace settings`, `Context spaces`, `Access permissions`).
- **Section headings:** Describe the group of information or capability (`Connected agents`, `Access and permissions`, `Recent activity`, `Workspace details`).
- **Descriptions:** Concise explanation of purpose/value. Never repeat the title as a sentence.
- **Buttons:** Clear action verbs (`Continue`, `Connect agent`, `Create workspace`, `Save changes`, `Revoke access`, `View details`).
- **Helper text:** State requirements, constraints, or consequences only when necessary. Never use placeholders as substitutes for form labels.
- **Error messages:** State (1) what happened, (2) whether action is required, and (3) how to recover. Never expose stack traces, SQL errors, raw server responses, internal IDs, or secrets.
- **Empty states:** Explain what is missing and offer a relevant next action.

## 4. Authentication & Security Copy

| Technical event | User-facing copy |
|---|---|
| OAuth authorization required | Continue in your browser to sign in. |
| PKCE verification pending | Complete sign-in in your browser. |
| Authorization callback successful | You're signed in. |
| Authorization expired | Your sign-in request expired. Try again. |
| Invalid session | Your session is no longer valid. Sign in again. |
| Refresh token rejected | Your session has expired. |
| Device authorization pending | Waiting for you to complete sign-in. |

- Never claim an action succeeded until confirmed by the application.
- Never hide important security consequences behind vague wording.

## 5. Vocabulary & Domain Honesty

- Use canonical UI terms from [product-vocabulary.md](./product-vocabulary.md) (`Workspace`, `Space`, `Graph`, `Node`, `Agent`, `Connection`, `Key`/`Credential`, `Access`/`Scope`, `Observatory`, `Trace`/`Activity`, `Desktop Session`).
- Do not surface future concepts (`Directive`, `Asset`) in active UI copy until their backing domain models exist.

## 6. Pre-Completion Review Checklist

Before finishing any UI change, check every new or modified string:

1. Would a user understand this without knowing the implementation?
2. Does it describe the user's goal rather than how the code works?
3. Is the terminology consistent with `product-vocabulary.md`?
4. Is it concise enough for its component without repeating across title, description, and button?
5. Does it accurately reflect actual application behaviour?
6. Is technical detail omitted unless genuinely needed for a user decision?
7. Does it communicate the right action and consequence?
