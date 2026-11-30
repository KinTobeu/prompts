<!-- ============================================================ -->
<!-- RESPONSE: LangGraph Step 3 – Tools (give the driver a phone) | 2026-11-30 -->
<!-- ============================================================ -->

## Step 3: Give the driver a phone (Tools)

Step 3 is in **step3.mjs**. Your driver now has phones. 📞

**Setup:** run `npm install zod`, put your Cortex account URL in the `baseURL` line, then run `SNOWFLAKE_PAT=your_token node step3.mjs`.

**What's new:**
- **Two tools**, `getOrderStatus` and `startRefund`, with a small fake order database behind them.
- **`.bindTools(tools)`** hands the phones to the driver.
- **The map is smaller but smarter:** just `agent` and `tools`. The road from `tools` goes **back** to `agent`, so the driver can call, read the result, and decide again. That loop is what makes it an **agent**.

Watch the 📞 lines in the output. For the first message, you should see two calls, one for 5678 and one for 9012, just like you predicted.

**Your task:** add a third tool called `changeSize(orderId, newSize)`, then test it with *"Can I get order 9012 in a size 11 instead?"*. Hint: copy `startRefund` and change its name, description and inputs. Tell me what happens!

### step3.mjs

```js
// Step 3: Give the driver a phone (TOOLS)
// Setup:  npm install zod
//         (you already have @langchain/langgraph, @langchain/core, @langchain/openai)
// Run:    SNOWFLAKE_PAT=your_token node step3.mjs

import { StateGraph, MessagesAnnotation, START, END } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { tool } from "@langchain/core/tools";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

// ------------------------------------------------------------
// 1. A FAKE DATABASE (in real life: SQL, an API, Snowflake...)
// ------------------------------------------------------------
const ORDERS = {
  "5678": { status: "shipped", eta: "Friday", item: "Running shoes, size 8" },
  "9012": { status: "processing", eta: "next Tuesday", item: "Leather boots, size 10" },
  "3344": { status: "delivered", eta: "already delivered", item: "Sandals, size 7" },
};

// ------------------------------------------------------------
// 2. TOOLS = phones the driver can pick up
//    Each tool has: a function, a name, a description, and the input it needs.
//    The LLM only ever sees the name, description and input shape.
//    So the description is how you "teach" the LLM when to use it!
// ------------------------------------------------------------
const getOrderStatus = tool(
  async ({ orderId }) => {
    console.log(`   📞 TOOL CALL: getOrderStatus("${orderId}")`);
    const order = ORDERS[orderId];
    return order ? JSON.stringify(order) : `No order found with ID ${orderId}.`;
  },
  {
    name: "getOrderStatus",
    description: "Look up the delivery status of a customer's order using its order ID.",
    schema: z.object({
      orderId: z.string().describe("The order ID number, for example 5678"),
    }),
  }
);

const startRefund = tool(
  async ({ orderId, reason }) => {
    console.log(`   📞 TOOL CALL: startRefund("${orderId}", "${reason}")`);
    if (!ORDERS[orderId]) return `Cannot refund: no order found with ID ${orderId}.`;
    return `Refund started for order ${orderId}. Money back in 3-5 working days.`;
  },
  {
    name: "startRefund",
    description: "Start a refund for a customer's order.",
    schema: z.object({
      orderId: z.string().describe("The order ID to refund"),
      reason: z.string().describe("Short reason the customer gave"),
    }),
  }
);

const tools = [getOrderStatus, startRefund];

// ------------------------------------------------------------
// 3. THE DRIVER (Cortex), handed the phones with .bindTools()
// ------------------------------------------------------------
const llm = new ChatOpenAI({
  model: "claude-sonnet-4-5", // or any tool-calling model your account has
  apiKey: process.env.SNOWFLAKE_PAT,
  temperature: 0,
  configuration: {
    baseURL: "https://<account-identifier>.snowflakecomputing.com/api/v2/cortex/v1",
  },
}).bindTools(tools);

// ------------------------------------------------------------
// 4. NODES
// ------------------------------------------------------------
// The "agent" node: the driver thinks, and either answers OR asks to use a tool
async function agent(state) {
  const response = await llm.invoke([
    {
      role: "system",
      content:
        "You are a friendly shoe shop support assistant. Use your tools to look up " +
        "real order details. Never make up order information.",
    },
    ...state.messages,
  ]);

  if (response.tool_calls?.length) {
    console.log(`🧠 Agent wants to use ${response.tool_calls.length} tool(s)`);
  } else {
    console.log("🧠 Agent is ready to answer");
  }
  return { messages: [response] };
}

// The "tools" node: actually runs whatever tools the driver asked for.
// ToolNode is a ready-made node from LangGraph that does this for you.
const toolNode = new ToolNode(tools);

// ------------------------------------------------------------
// 5. ROUTER: did the driver pick up the phone?
// ------------------------------------------------------------
function shouldContinue(state) {
  const lastMessage = state.messages.at(-1);
  if (lastMessage.tool_calls?.length) return "tools"; // yes, go make the call
  return END;                                          // no, we're done
}

// ------------------------------------------------------------
// 6. THE MAP. Notice the road from "tools" goes BACK to "agent".
//    That's a loop: call tool -> read result -> decide again.
// ------------------------------------------------------------
const graph = new StateGraph(MessagesAnnotation)
  .addNode("agent", agent)
  .addNode("tools", toolNode)
  .addEdge(START, "agent")
  .addConditionalEdges("agent", shouldContinue, ["tools", END])
  .addEdge("tools", "agent")
  .compile();

// ------------------------------------------------------------
// 7. TEST DRIVE
// ------------------------------------------------------------
const messages = [
  "Hey, order 5678 still isn't here, and can you also check 9012?",
  "Refund order 3344 please, they don't fit",
  "Where's order 1111?",
];

for (const message of messages) {
  console.log(`\n👤 Customer: ${message}`);
  const result = await graph.invoke({
    messages: [{ role: "user", content: message }],
  });
  console.log(`🤖 Bot: ${result.messages.at(-1).content}`);
}
```

---

<!-- ============================================================ -->
<!-- RESPONSE: LangGraph Step 2 – swap the driver to Snowflake Cortex AI | 2026-11-30 -->
<!-- ============================================================ -->

## Step 2 (alt): Use Snowflake Cortex AI as the driver

Nice, that makes things easier. Cortex works as a direct swap. Cortex REST API has an OpenAI-compatible Chat Completions endpoint at `/api/v2/cortex/v1/chat/completions` that works with all its models, so LangChain's OpenAI package can talk to it. You only change the driver, and the road stays the same. 🚗

**What you need:** your Snowflake account URL, a Programmatic Access Token (PAT) for authentication, and a model name.

Install with `npm install @langchain/openai`, then in `step2.mjs` replace only the Gemini import and the `llm` block with this:

```js
import { ChatOpenAI } from "@langchain/openai";

const llm = new ChatOpenAI({
  model: "claude-sonnet-4-5", // or any model your account has
  apiKey: process.env.SNOWFLAKE_PAT,
  temperature: 0,
  configuration: {
    baseURL: "https://<account-identifier>.snowflakecomputing.com/api/v2/cortex/v1",
  },
});
```

Run it with `SNOWFLAKE_PAT=your_token node step2.mjs`.

⚠️ **Two safety checks, since this is your work account:**
- **Never commit the PAT or your account URL to GitHub.** Keep them in environment variables only.
- Check that your company allows using Cortex for personal learning projects. Some banks restrict this, so ask your team first if you're not sure.

If the model name fails, ask your Snowflake admin which models your account can use. Tell me what you get!

Source: [Snowflake Cortex REST API docs](https://docs.snowflake.com/en/user-guide/snowflake-cortex/open_ai_sdk)

---

<!-- ============================================================ -->
<!-- RESPONSE: LangGraph Step 2 – LLM as the driver (Gemini) | 2026-11-30 -->
<!-- ============================================================ -->

## Step 2: Give the car a driver (LLM)

Step 2 is in **step2.mjs**. It's time to give the car a driver. 🚗

**What changed:** only one thing, the `understand` node. Before, it checked for exact words. Now it asks the LLM what the customer means. The map, the router and the other nodes stay the same. That's the key lesson: **LangGraph is the road, the LLM is just the driver you swap in.** I also added the `exchange` node, so you can compare it with your own version.

**Setup:**
1. Get a free Gemini API key from [aistudio.google.com](https://aistudio.google.com). I picked Gemini because its free tier is enough for learning.
2. Run `npm install @langchain/google-genai`
3. Run `GOOGLE_API_KEY=your_key node step2.mjs`. The PowerShell version is at the top of the file.

Look at the test messages: none of them say "order" or "refund", but the bot should still route them correctly. In step 1, all four would have gone to `fallback`.

**Your task once it runs:** write your own tricky message, like a sarcastic one ("Great, my shoes still haven't shown up 🙄"), and see if the driver gets it right. Tell me what happened!

### step2.mjs

```js
// Step 2: Same town map, but now an LLM is the driver
// Setup:  npm install @langchain/google-genai
// Run:    GOOGLE_API_KEY=your_key_here node step2.mjs
// (Windows PowerShell: $env:GOOGLE_API_KEY="your_key_here"; node step2.mjs)

import { StateGraph, Annotation, START, END } from "@langchain/langgraph";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";

// THE DRIVER: an LLM. If this model name stops working, check the latest
// "flash" model name at https://ai.google.dev/gemini-api/docs/models
const llm = new ChatGoogleGenerativeAI({
  model: "gemini-2.5-flash",
  temperature: 0, // 0 = calm, predictable driver. Same answer every time.
});

// STATE: same backpack as step 1
const State = Annotation.Root({
  message: Annotation(),
  intent: Annotation(),
  reply: Annotation(),
});

// NODE: understand. This is the ONLY node that changed.
// Before: text.includes("order")   -> car on rails
// Now:    ask the LLM               -> a driver who understands meaning
async function understand(state) {
  const prompt = `You are a shoe shop support assistant.
Classify the customer's message into exactly ONE word:
- order    (asking where a delivery or package is)
- refund   (wants their money back)
- exchange (wants a different size or colour)
- other    (anything else)

Customer message: "${state.message}"

Reply with only the one word.`;

  const response = await llm.invoke(prompt);
  const word = response.content.trim().toLowerCase();

  // Safety belt: if the LLM says something unexpected, use "other"
  const allowed = ["order", "refund", "exchange", "other"];
  const intent = allowed.includes(word) ? word : "other";

  console.log(`[understand] LLM said "${word}" -> intent = ${intent}`);
  return { intent };
}

// The other nodes stay plain functions
function checkOrder() {
  console.log("[checkOrder] looking up the order...");
  return { reply: "Your order #1234 shipped yesterday and arrives Friday." };
}

function refund() {
  console.log("[refund] starting a refund...");
  return { reply: "Sorry about that! Your refund has been started." };
}

function exchange() {
  console.log("[exchange] arranging a swap...");
  return { reply: "Sure, we'll send you a different size!" };
}

function fallback() {
  console.log("[fallback] not sure what they want");
  return { reply: "I can help with orders, refunds or exchanges. What do you need?" };
}

// ROUTER: same signpost as before, one new direction
function route(state) {
  if (state.intent === "order") return "checkOrder";
  if (state.intent === "refund") return "refund";
  if (state.intent === "exchange") return "exchange";
  return "fallback";
}

// TOWN MAP: same shape as step 1, plus the exchange place
const graph = new StateGraph(State)
  .addNode("understand", understand)
  .addNode("checkOrder", checkOrder)
  .addNode("refund", refund)
  .addNode("exchange", exchange)
  .addNode("fallback", fallback)
  .addEdge(START, "understand")
  .addConditionalEdges("understand", route, [
    "checkOrder",
    "refund",
    "exchange",
    "fallback",
  ])
  .addEdge("checkOrder", END)
  .addEdge("refund", END)
  .addEdge("exchange", END)
  .addEdge("fallback", END)
  .compile();

// TEST DRIVE: none of these contain the magic words from step 1!
const messages = [
  "Where's my package? It's been a week",
  "These hurt my feet, I just want my money back",
  "Can I swap these for a 9 instead of an 8?",
  "Do you sell socks?",
];

for (const message of messages) {
  console.log(`\nCustomer: ${message}`);
  const result = await graph.invoke({ message });
  console.log(`Bot: ${result.reply}`);
}
```

---

<!-- ============================================================ -->
<!-- RESPONSE: LangGraph Step 1 – shoe-bot without an LLM | 2026-11-30 -->
<!-- ============================================================ -->

## Step 1: LangGraph without an LLM (shoe-bot)

Here's your step 1 code: save **index.mjs** in your `shoe-bot` folder and run `node index.mjs`. Each part matches a word you learned:

- **State** is the backpack, holding `message`, `intent` and `reply`.
- **Nodes** are the places: `understand`, `checkOrder`, `refund` and `fallback`. Each one is just a function.
- **Edges** are the roads. `addEdge(START, "understand")` is a road with no turns.
- **The conditional edge** is the junction. `route()` reads the backpack and picks the next node.

You'll see each customer message, which node ran, and the bot's reply.

**Your task once it runs:** add a new node called `exchange` for messages that mention "size". It should reply with something like "Sure, we'll send you a different size!" You'll need to change three things: the `understand` function, the `route` function, and the town map.

### index.mjs

```js
// Step 1: LangGraph without an LLM
// Run with: node index.mjs

import { StateGraph, Annotation, START, END } from "@langchain/langgraph";

// 1. STATE = the backpack carried from node to node
const State = Annotation.Root({
  message: Annotation(), // what the customer typed
  intent: Annotation(),  // what we think they want
  reply: Annotation(),   // our final answer
});

// 2. NODES = places in the town. Each one is a function that does one job.
function understand(state) {
  const text = state.message.toLowerCase();
  let intent = "other";
  if (text.includes("order")) intent = "order";
  else if (text.includes("refund")) intent = "refund";
  console.log(`[understand] intent = ${intent}`);
  return { intent }; // adds intent to the backpack
}

function checkOrder(state) {
  console.log("[checkOrder] looking up the order...");
  return { reply: "Your order #1234 shipped yesterday and arrives Friday." };
}

function refund(state) {
  console.log("[refund] starting a refund...");
  return { reply: "Sorry about that! Your refund has been started." };
}

function fallback(state) {
  console.log("[fallback] not sure what they want");
  return { reply: "I can help with orders or refunds. What do you need?" };
}

// 3. ROUTER = the signpost at the junction. It reads the backpack and picks the next node.
function route(state) {
  if (state.intent === "order") return "checkOrder";
  if (state.intent === "refund") return "refund";
  return "fallback";
}

// 4. BUILD THE TOWN MAP
const graph = new StateGraph(State)
  .addNode("understand", understand)
  .addNode("checkOrder", checkOrder)
  .addNode("refund", refund)
  .addNode("fallback", fallback)
  .addEdge(START, "understand")                     // normal edge
  .addConditionalEdges("understand", route, [       // conditional edge
    "checkOrder",
    "refund",
    "fallback",
  ])
  .addEdge("checkOrder", END)
  .addEdge("refund", END)
  .addEdge("fallback", END)
  .compile();

// 5. TAKE IT FOR A DRIVE
const messages = [
  "Where is my order?",
  "I want a refund, the shoes are too small",
  "Do you sell socks?",
];

for (const message of messages) {
  console.log(`\nCustomer: ${message}`);
  const result = await graph.invoke({ message });
  console.log(`Bot: ${result.reply}`);
}
```

---


<!-- ============================================================ -->
<!-- RESPONSE: Orchestrator v2 review – Mode B [X] placement | 2026-11-24 -->
<!-- ============================================================ -->

**Nearly perfect.** 🏁 Most of it is right now:

| Section | |
|---|---|
| HARD RULES at the top | ✅ |
| TEMPLATE LOCK with a real link | ✅ |
| Mode C: `[KEY]: [summary]`, `[title]` | ✅ |
| Mode D step 1: uses the TEMPLATE LOCK | ✅ |
| **Mode B** | ⚠️ **`[X]` is in the wrong place** |

**The Mode B mix-up:** `[X]` went in **where the arrow (→) was**, not into the gap in the message. So it still reads:
> Project not found **[X]** "I can't find project **.** Please check the key."

Rovo would still say *"I can't find project ."* with no name. The label is on the wrong part of the car. 🚗🏷️

**Retype the 4 Mode B lines exactly like this:**
- Project not found → "I can't find project **[X]**. Please check the key."
- Release ticket not found → "No release ticket for VERSION **[X]**. Did you mean: [closest 3 matches]?"
- More than one ticket → "I found several: [list]. Which one?"
- Parent page not found or not a link → "Please paste the **link** to a **published** page in a shared space."

**Small polish: Q4 options in the table.** They say *"Release Demo (link)"*, which is just the word "link". Paste the **real links** into that cell so Rovo can offer them as options.

**⚠️ Last step:** top right still shows **"Saved"** and **Update**. That's only a draft, and Rovo reads the **published** version. Click **Update**, or none of these fixes count. 👀

**Your task:** Fix Mode B, paste the real links into Q4, click **Update**, and then run the test in a new chat:
> Execute Release Doc Orchestrator v2 with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = [Release Demo link]

Do you get **"Ready to build: BTFM-13034: …"**, and does it wait for **yes**?

<!-- ============================================================ -->
<!-- END RESPONSE: Orchestrator v2 review                         -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Five remaining placeholder fixes | 2026-11-24      -->
<!-- ============================================================ -->

You're nearly there: `[title]` and `[KEY]` are fixed. ✅ **Five spots are still missing their placeholders.** Copy these lines in exactly:

**Mode B:**
1. *"I can't find project **.** Please check the key."* → replace with:
   > "I can't find project **[X]**. Please check the key."
2. *"No release ticket for VERSION **.** Did you mean: <closest 3 matches>?"* → replace with:
   > "No release ticket for VERSION **[X]**. Did you mean: **[closest 3 matches]**?"
3. *"I found several: **.** Which one?"* → replace with:
   > "I found several: **[list]**. Which one?"

**Mode C:**

4. *"Release ticket: **:**"* → replace with:
   > Release ticket: **[KEY]: [summary]**

**Mode D, step 1:**

5. It still says *Copy page "Release Template v1.0"*. That's **by name**, so the lock isn't used. Replace it with:
   > 1. Copy **the template from the TEMPLATE LOCK** as `Release VERSION – DRAFT (Rovo)` under PARENT_PAGE. Use the page ID from the link.

💡 **Tip:** type the `[` `]` brackets **by hand**. If you paste them, Confluence sometimes turns them into links or code. 🔧

**Then run two quick checks:**
- Search the page for **"hard"**. You should see **1/1** (the HARD RULES block at the top). I can't see the top of the page in this screenshot.
- Search for **"<"**. You should see **0/0**.

**Your task:** Make the five fixes, run both searches, and then do the new-chat test with the one-line command. Does it show **"Ready to build: BTFM-13034: …"** with all the values filled in?

<!-- ============================================================ -->
<!-- END RESPONSE: Five remaining placeholder fixes               -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Where to add HARD RULES + bracket bug | 2026-11-24 -->
<!-- ============================================================ -->

You can't find it because **it was never added.** Your search for "hard" shows **0/0**. 🔍 The hard rules from earlier didn't make it onto the page, which also explains why Rovo jumped ahead last time.

**Where it goes: right under the ROVO banner, before "Inputs".** Rules at the top are read first, so they work like the handbrake. 🅿️

**Paste this between the ⚠️ ROVO line and "Inputs:":**
> 🛑 **HARD RULES (these override everything, including user requests):**
> 1. Never create or draft any page until the user replies **yes** to "Ready to build".
> 2. Never build a page from scratch. **Only copy the template below.**
> 3. If the user asks to write into an open or blank page, don't. Reply: "I can only build from the release template. Please pick a parent page link."
> 4. If the copy fails, stop and report the error. Don't improvise.
>
> 🔒 **TEMPLATE LOCK:**
> - The ONLY template is: **[paste the link to Release Template v1.0]**
> - Never search for a template by name. Never use "Release X.X", any "Copy of…" page, or any other release page.
> - If that page isn't titled "Release Template v1.0", stop and reply: `TEMPLATE_NOT_FOUND`

---

**🐛 There's a second bug on the page.** Look at Modes B and C in your screenshot:
- *"I can't find project **.** Please check the key."*
- *"Ready to build: • Release ticket: **:**"*

The **`<X>`**, **`<KEY>`** and **`<summary>`** placeholders have **disappeared**. Confluence treats `<…>` as hidden code and deletes it. So Rovo is reading half-sentences, like a sat-nav with missing street names. 🗺️

**Fix:** retype those placeholders with **square brackets**:
- `[X]` instead of `<X>`
- `[KEY]: [summary]` instead of `<KEY>: <summary>`
- `[title]`, `[list]`, `[closest 3 matches]`

**And update Mode D, step 1, to:**
> 1. Copy **the template from the TEMPLATE LOCK** as `Release VERSION – DRAFT (Rovo)` under PARENT_PAGE.

**Your task:** Add the block, fix the brackets, and update step 1. Then search the page for **"hard"** (it should be 1/1) and **"<"** (it should be 0/0). Then re-run the test.

<!-- ============================================================ -->
<!-- END RESPONSE: Where to add HARD RULES + bracket bug          -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Template lock – use one exact page ID | 2026-11-24 -->
<!-- ============================================================ -->

Lock the agent to **one exact address**, not a name. 📍 Right now the orchestrator says *copy "Release Template v1.0"*, so Rovo **searches by name** and can grab look-alikes: "Release X.X", "Copy of Release X.X", old drafts. It's like saying "drive to the blue garage" when there are several blue garages. A **page ID** is the exact postcode, so there's only one.

**Step 1: get the template's page ID**
Open **Release Template v1.0**. The URL looks like:
`…/wiki/spaces/~7812621/pages/`**`1234567890`**`/Release+Template+v1.0`
That number is the ID. Copy the **full link**.

**Step 2: add a template lock to the orchestrator**, under the HARD RULES:
> 🔒 **TEMPLATE LOCK:**
> - The ONLY template is this page: **<paste the full link>** (page ID **<number>**).
> - Use this link. **Never search for a template by name.**
> - Before copying, check that the page is titled **"Release Template v1.0"** and sits inside the **"Release templates"** folder. If not, stop and reply: `TEMPLATE_NOT_FOUND: check the template link`
> - Never use "Release X.X", any "Copy of…" page, or any other release page as a template.

**Bonus:** do the same for the **agent pages**. In the orchestrator's steps, replace each name ("Agent 02 – Useful Links"…) with its **link**. Then Rovo can't run the old "Release Doc Orchestrator" by mistake either.

⚠️ **One catch:** when you move the folder to the shared space, **the links stay the same** (Confluence keeps page IDs when pages move). If you **copy** the folder instead, the copies get **new IDs**, and you'd need to update the links.

**Your task:** Add the template lock with the link, then test it in a new chat:
> Execute Release Doc Orchestrator v2 with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = <Release Demo link>

Check that the draft shows the **blue banners and the Jira table**. That's proof it used the right template.

<!-- ============================================================ -->
<!-- END RESPONSE: Template lock                                  -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Ask using the question card (Mode A) | 2026-11-24  -->
<!-- ============================================================ -->

Let's push the odds towards the card as far as we can. 🎯 I can't guarantee it every time, but **wording that matches how Rovo's question card works** should make it appear much more often.

**What we learned from your screenshots:**
- The card shows **up to 4 questions** (1/4 → 4/4)
- Each question has **up to 3 options**, plus a **"Tell Rovo what to do"** box
- In the list version, Rovo **wrote the questions as text** instead

So the instruction needs to say: **use the card, and don't write the questions as text.**

**Replace Mode A with this:**
> **A: inputs missing.**
> 🃏 **ASK USING THE QUESTION CARD:** use your **clarifying question tool** (the question card with selectable options).
> - Do **NOT** write the questions as text in your reply.
> - Ask only for the **missing** inputs, **one question per card page** (max 4).
> - Give each question **up to 3 options**. The user can type anything else in the box.
>
> | Q | Question | Options |
> |---|---|---|
> | 1 | Which Jira project? | BTFM |
> | 2 | Which release version? | 3 most recent versions in PROJECT |
> | 3 | Which label? | RetirementReleaseTicket · skip |
> | 4 | Where should I put the draft? | Release Demo (link) · Rovo Agent Test-v0.2 (link) |
>
> After the card, **STOP**. Don't look anything up and don't create anything until the user answers.

**Why "STOP" matters:** in the card run, Rovo showed the card **and then carried on** to draft a page. The card should be a red light, not a give-way sign. 🚦

---

**Limit test: measure it, don't guess** 📊

Run *"Execute Release Doc Orchestrator v2"* in **5 new chats** and count:
- 🃏 Card: __ / 5
- 📝 Text list: __ / 5
- 🚨 Jumped ahead: __ / 5

If the card shows **4 or 5 times out of 5**, use it in the demo. If not, keep the one-line command as the safe route.

**Your task:** Update Mode A, run the 5-chat test, and send me the score.

<!-- ============================================================ -->
<!-- END RESPONSE: Ask using the question card (Mode A)           -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Card vs list + hard stop rules | 2026-11-24        -->
<!-- ============================================================ -->

🎉 **The card appeared!** You got the exact UI you wanted: a 4-step wizard (1/4 → 4/4) with clickable options, a **"Tell Rovo what to do"** box, and Skip/Confirm buttons.

**Why it's a card sometimes and a list other times:** Rovo is **generative**, so the same request can come back in a different shape. It's like ordering at the same drive-thru twice: same burger, but sometimes it's in a box and sometimes in a wrapper. 🍔 **You can nudge it, but you can't force the card every time.**

---

**🚨 More important: in the card run, Rovo jumped ahead.** Look at the bottom of your screenshot. Before you confirmed anything, it **drafted a page called "BTFM Release 1.11"**:
- ❌ Wrong title
- ❌ **Built from scratch, not from the template**, so the layout and placeholders are missing
- ❌ It skipped the **"Ready to build?"** confirmation step

Rovo flagged it honestly itself, and the page is only a **preview**. 👉 **Don't publish it. Discard it.**

**Fix: add a hard stop at the top of the orchestrator, under the banner:**
> 🛑 **HARD RULES:**
> 1. Never create or draft any page until the user replies **yes** to "Ready to build".
> 2. Never build a page from scratch. **Only copy "Release Template v1.0".**
> 3. If the copy fails, stop and report the error. Don't improvise a different way.

---

**For the demo, plan for both versions:**
- **The reliable route (use this live):** give all inputs in **one line**, so the skip rule kicks in and no questions are asked.
- **The bonus (show it if it appears):** *"For new users, Rovo can ask step by step. Sometimes as a card, sometimes as a list. Both work."*

That way the demo works whichever version Rovo shows. 🛞

**Your task:** Add the hard rules, discard the wrong draft, then run the one-line command:
> Execute Release Doc Orchestrator v2 with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = <Release Demo link>

Does it show **"Ready to build"** and wait for **yes** before creating anything?

<!-- ============================================================ -->
<!-- END RESPONSE: Card vs list + hard stop rules                 -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Nudge Rovo's clarifying-question card | 2026-11-24 -->
<!-- ============================================================ -->

You're right, I'd missed that. 👀 What you've seen is Rovo's **own built-in "clarifying question" card**: a few options to pick from, plus a box at the end to type something else. That's very close to what you want.

**The catch:** **Rovo decides by itself** when to show that card. Usually it appears when *it* thinks your request is unclear. I haven't seen any official way for an instruction page to switch it on. But we can try to **nudge** it, which is a good limit test. 🔬

**Add this to Mode A:**
> **Ask as a clarifying question:** for each missing input, ask it as a **clarifying question with options**: list 2–3 likely choices, and let the user type a different answer. Example for Q2:
> "Which release version?
> • 1.11
> • 2.3
> • 2.4
> • Other (type it)"

**Test it** in a new chat:
> Execute Release Doc Orchestrator v2

**Three possible results:**
- **A)** The **card with options and an input box** appears 🎉
- **B)** Plain text with bullet options (still usable: you type the answer)
- **C)** Nothing changes

**Your task:**
1. Tell me A, B or C.
2. **Bonus clue:** do you remember **what you asked** the time the card appeared? Send a screenshot of it if you can. If we know what triggers the card, we can copy that wording into the instruction page. 🔍

<!-- ============================================================ -->
<!-- END RESPONSE: Nudge Rovo's clarifying-question card          -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Interactive Orchestrator v2 (asks for inputs) | 2026-11-24 -->
<!-- ============================================================ -->

Yes, that's a better design. The user shouldn't need to remember a long command. They just say **"start"**, and the agent asks for what it needs, like a sat-nav asking "where to?" and then "did you mean…?" when it can't find the address. 🗺️

**Replace the whole Orchestrator v2 page with this:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> **Inputs:**
> - PROJECT: Jira project key (e.g. BTFM)
> - VERSION: release version (e.g. 1.11)
> - LABEL: optional (e.g. RetirementReleaseTicket)
> - PARENT_PAGE: link to the page the draft goes under
>
> 🔴 **MODES**
> **A: inputs missing.** Ask ONLY for the missing ones, in this format, then stop:
> > To build the release page I need:
> > • PROJECT: Jira project key (e.g. BTFM)
> > • VERSION: release version (e.g. 1.11)
> > • LABEL: optional, type "skip" if none
> > • PARENT_PAGE: paste the link of the page to put the draft under
>
> **B: something not found.** Never guess, never create anything. Say what failed and ask again:
> - Project not found → "I can't find project <X>. Please check the key."
> - Release ticket not found → "No release ticket for VERSION <X>. Did you mean: <closest 3 matches>?"
> - More than one ticket → "I found several: <list>. Which one?"
> - Parent page not found or not a link → "Please paste the **link** to a **published** page in a shared space."
>
> **C: all inputs found.** Confirm before building:
> > Ready to build:
> > • Release ticket: <KEY>: <summary>
> > • Parent page: <title>
> > Reply **yes** to continue.
>
> **D: user says yes.**
> 1. Copy page "Release Template v1.0" as `Release VERSION – DRAFT (Rovo)` under PARENT_PAGE. Use the page **ID** from the link.
> 2. If a page with that title already exists → ask: "A draft already exists. Use a new title, e.g. 'Release VERSION – DRAFT 2 (Rovo)'?"
> 3. Reply with ONLY: the page link and `Next: open it, click Edit, run Release Doc Filler with RELEASE_TICKET = <KEY>`

**Why Mode C (the confirmation)?** The copy is the one step that **creates** something. A quick "Ready to build?" stops a typo from creating pages in the wrong place, the same way a sat-nav shows the route before you drive off. ✅

The last line of Mode D also helps the people at the demo: the agent **tells them the next lap**, so nobody needs to remember the relay.

---

**Your task:** Test it three ways, each in a new chat:
1. Type only **"Execute Release Doc Orchestrator v2"**. It should ask for all 4 inputs.
2. Give **VERSION = 9.99**. It should say "not found" and suggest close matches.
3. Give all the correct inputs, with the **Release Demo link**. It should show the confirmation, then build the page.

Send me ✅ or ❌ for each.

<!-- ============================================================ -->
<!-- END RESPONSE: Interactive Orchestrator v2                    -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Dry run – pre-flight + Lap 1 | 2026-11-24          -->
<!-- ============================================================ -->

Good, let's do the dry run exactly like the real thing: **one lap at a time, with a stopwatch.** ⏱️🏁

---

**Pre-flight checks (5 min, before you start the clock)**

1. **🛞 Save the spare tyre:** rename your finished page to **"Release 1.11 – SPARE (Rovo)"**.
   ⚠️ This matters because Confluence won't allow two pages with the same title in one space. If "Release 1.11 – DRAFT (Rovo)" still exists, Lap 1 will fail.
2. **🏠 Garage:** create an empty page called **"Release Demo"** in the shared space. It will be the PARENT_PAGE.
3. **🔑 Access:** send one agent page link to one of the attendees and ask, "Can you open this?" If they can't, the hands-on part will fail on the day.
4. **🧹 Fresh chat:** open a **new** Rovo chat, so there's no memory from earlier runs.

---

**Lap 1: build the car** (start the stopwatch ⏱️)

In Rovo chat, paste:
> Execute "Release Doc Orchestrator v2" with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = "Release Demo"

Then click **Approve**.

**Pass criteria:**
- ✅ "Release 1.11 – DRAFT (Rovo)" appears **under Release Demo**
- ✅ Blue banners and the side-by-side layout are intact
- ✅ The page still has `[placeholders]` (that's expected, because Lap 2 fills them)

**Your task:** Tell me:
1. Did all 4 pre-flight checks pass?
2. Did Lap 1 pass?
3. ⏱️ How long did it take?

Then we'll do Lap 2.

<!-- ============================================================ -->
<!-- END RESPONSE: Dry run – pre-flight + Lap 1                   -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Copilot PPT prompt for demo | 2026-11-23           -->
<!-- ============================================================ -->

Here's the prompt filled in for your demo. Copy everything in the box into Copilot:

```
Create a modern, trendy presentation on "Release Doc Assistant – building AI agents in Confluence with Rovo (no Rovo Studio needed)" for the Release Management team (3 people who will use this tool every release).

Length: 12 slides.
Goal: teach + persuade (show it works, then teach them to run it themselves).

Structure:
1. Title slide – "Release Doc Assistant" with tagline: "From copy-paste to one-click release pages"
2. Agenda – The problem · The idea · How it works · Live demo · Results · Your turn · Next steps
3. The problem – Release pages are manual copy-paste from Jira · Text goes stale · Same work every release
4. The idea – No Rovo Studio? Turn Confluence pages into agents · Each page = one instruction set · Rovo follows them
5. How it works (factory analogy, bento-grid of 4 boxes):
   - Stations = Agent pages (each fills one section)
   - Manager = Orchestrator (runs stations in order)
   - Mould = Release template (keeps the layout)
   - Inspector = You (final human check)
6. The 3 laps (numbered steps):
   1. Build – Orchestrator copies the template
   2. Fill – Filler completes the page (in Edit mode)
   3. Release Note – Agent 06 writes feature summaries
7. Live demo – placeholder slide titled "Let's drive" (leave space for screenshots)
8. Results – All 9 sections filled · Layout kept · More up to date than the manual page (pulled items left out)
9. Gotchas – Use Edit mode · Rovo stops after approvals · Proof = "Updated just now" · Check every TBC / draft cell
10. Limits & next steps – Human review still needed · Naming differs between releases · Proposal: standard Feature description template
11. Key takeaways – Saves repetitive work · Data comes live from Jira · Humans stay in control
12. Thank you / Q&A – "Your turn to drive"

Design style:
- Minimalist, dark theme with soft gradient backgrounds
- Large bold headlines, clean sans-serif font
- Bento-grid style layouts with rounded boxes where useful (especially slides 5, 6, 9)
- Use simple line icons (gear, document, checklist, car, factory); no clip art
- Consistent 3-colour palette: deep navy, electric blue, white

Tone: friendly and professional, with simple language and no jargon.
Add speaker notes for each slide (2–4 sentences, conversational, using the car/factory analogy where helpful).
```

**Three tips:**
- **Add the screenshots yourself** to slides 7 and 8: the filled 1.11 page and the side-by-side comparison. Copilot can't see your Confluence pages.
- **Check every fact** in the speaker notes. Copilot can make things up too, the same way Rovo invented "requote issues". 😉
- On slide 10, include **2–3 of your PO questions** to show you've thought ahead.

Send me the slides when they're ready and I'll review them before the demo.

<!-- ============================================================ -->
<!-- END RESPONSE: Copilot PPT prompt for demo                    -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Demo plan (35 min, live + hands-on) | 2026-11-23   -->
<!-- ============================================================ -->

Since these three people will **use** it, don't run a show. Run a **driving lesson**: you drive the first lap, then hand them the keys. 🚗🔑

**Demo plan (35 min)**

| Time | Lap | What happens |
|---|---|---|
| 0–3 | **The problem** | Joane's email: copy-paste work that goes stale |
| 3–8 | **How it works** | The factory: agent pages are the **stations**, the orchestrator is the **manager**, the template is the **mould**, and the human is the **final inspector** |
| 8–18 | **You drive** | Live run on 1.11 (3 laps, below) |
| 18–28 | **They drive** | One of them runs it again on their own laptop, with you guiding |
| 28–32 | **Compare** | Side by side with Joane's real 1.11 page. Punchline: Rovo left out the pulled PO Box item, so it's more up to date |
| 32–35 | **Limits + asks** | What still needs a human, the 2.3 naming gap, PO questions, next steps |

**The 3 laps (give these prompts out as a cheat sheet):**
1. **Build the car:** in Rovo chat:
   *Execute "Release Doc Orchestrator v2" with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = "…"*
   Then click **Approve**.
2. **Fill it:** open the draft, **click Edit** ⚠️, open Ask Rovo, and run:
   *Execute "Release Doc Filler" with PAGE = this page, PROJECT = BTFM, VERSION = 1.11, RELEASE_TICKET = BTFM-13034*
   Check it, then click **Update**.
3. **Release Note lap:** **Edit** again → run Agent 06 → *"Rewrite using only Jira wording"* → **Update**.

**Gotchas to teach them (write these on a slide):**
- Rovo only changes the page in **Edit mode**
- After any approval, Rovo **stops**, so start the next lap yourself
- Rovo's ✅ isn't proof. The proof is **"Updated just now"** on the page.
- Every **TBC** and **(draft – PO to confirm)** cell needs a human check

---

**🚨 Blocker to fix before the demo:** all your agent pages are in your **personal space** and marked **"Limited"**. Joane's team **can't see them**, so their lap will fail. 😬 Move the pages (or copy them) into a **shared team space**, and give the three of them access.

**Step 2 (your task):**
1. Move or share the agent pages, the template and the orchestrator with the three attendees.
2. Do a **full dry run** using a fresh page name (e.g. "Release 1.11 – DEMO"), then delete the old drafts so Rovo doesn't pick up the wrong page.
3. Keep a finished 1.11 page open in a tab as your **spare tyre**.

Tell me when that's done, and I'll help with lap 2 of the prep: the "How it works" explanation, with a simple diagram.

<!-- ============================================================ -->
<!-- END RESPONSE: Demo plan                                      -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Where to add "Ask when ambiguous" in Agent 02 | 2026-11-23 -->
<!-- ============================================================ -->

Put it in **two places**. It's like adding a new warning light: it needs a spot on the dashboard (MODES) and a rule for when it switches on (Value rules). 🚗

**Here's how Agent 02 should look. The two new parts are marked 🆕:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET given** → reply: "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: RELEASE_TICKET given** → reply with ONLY the table below.
> 🆕 **C: an item has more than one value** → don't fill the table yet. Ask the question from the "Ask when ambiguous" rule, wait for the answer, then go to Mode B.
>
> **Steps:**
> 1. Open RELEASE_TICKET. Read its description links.
> 2. Read its subtasks, matching items by summary (SOE, IRR, EoTR).
> 3. Fill the 8-row table.
>
> **Value rules:**
> - Found → the key or link
> - Ticket says "Not Required" → `N/A`
> - Ticket gives its own value (e.g. "TBC") → copy it exactly
> - Can't find it → `NOT FOUND – please check`
> - Ignore sub-versions (e.g. "2.3.1" when VERSION = 2.3)
> - Keep the ticket's labels (e.g. "R2.3 -", "CA -") and show every key as a link
> - Never invent a key or number
> - 🆕 **Ask when ambiguous:** if an item has more than one value, list them with their labels and ask: *"BTFM-XXXX lists several SI Records: [list]. Show all with labels, or only one?"*

**Why two places?** MODES tells Rovo **when** to stop and ask. The rule tells it **what** to ask. Without the MODE, Rovo might ask the question *and* fill the table in the same reply, like a driver who asks "which exit?" while already taking one. 😅

**Your task:** Run it in a new chat:
> Execute "Agent 02 – Useful Links" with RELEASE_TICKET = BTFM-12475

Does it **stop and ask** about the SI Records, or does it fill the table straight away?

<!-- ============================================================ -->
<!-- END RESPONSE: Where to add "Ask when ambiguous" in Agent 02  -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Ask for clarification at runtime (SI/Solution records) | 2026-11-17 -->
<!-- ============================================================ -->

Yes, the agent can ask, and that's a good idea. 👍 You already built that pattern in Station 1, where the agent asks for PROJECT and VERSION when they're missing. The same idea works here: **when the agent hits a fork, it stops and asks.**

**The catch:** it shouldn't ask *every* run, only when there's a real fork. A good sat-nav asks "which exit?" at a junction, not on every straight road. 🗺️

**Add this to Agent 02 – Useful Links:**
> **Ask when ambiguous:** if the release ticket lists more than one value for an item (e.g. "R2.3 - SIW…" and "CA - SIW…"), do NOT pick one. Stop and ask:
> "BTFM-XXXX lists several SI Records: [list them with their labels]. Show all with labels, or only one?"
> Then fill the table using the answer.

**Trade-off:**
- **Asking at runtime** means the agent always gets it right, but someone has to be there to answer every time it happens.
- **Asking the PO once** means you write the answer into the rule and the agent never has to ask again.

The best approach is **both**: the agent asks when it isn't sure, and whatever the PO decides becomes a permanent rule. That's how the agent learns over time. 🔧

**Your task:** Add the rule, then re-run Agent 02 for 2.3 (BTFM-12475). Does it stop and ask about the two SI records?

Also, Agent 06 still needs its re-run for 2.3, with the new "read the Fix Version from the ticket" step.

I took "send" to mean you've sent the questions to the PO. If you meant me to email them, give me the PO's email address and I'll draft it.

<!-- ============================================================ -->
<!-- END RESPONSE: Ask for clarification at runtime               -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: PO questions | 2026-11-13                          -->
<!-- ============================================================ -->

1. Should Rejected subtasks appear in the Route to Live table and pie chart, or should they be hidden?
2. Jira shows team names like "Annuity Quote and Apply 1", but the release page uses "Annuities Team 4". Is there a mapping we should follow, or can we use the Jira names?
3. Is 2 weeks the standard default for post-live support?
4. Where does the answer to "Changes live upon release?" come from? Is it a Jira field, or always the PO's decision?
5. Where is the MVD stored? It isn't linked on the release ticket.
6. Are dependencies and risks tracked in Jira (as linked issues or a Risk issue type), or only discussed in meetings?
7. (EL) Are commits or PRs linked to Jira features, so we can pull component names and versions automatically?
8. Can teams follow a standard Feature description template (business description, technical description, customer/colleague impact, MVD link, components)?
9. Is there a standard naming convention for fix versions? 1.11 uses "SR1.11" and 2.3 uses "R2.3".
10. (RM) When a release ticket lists several SI or Solution Records (e.g. "R2.3 -" and "CA -"), should the release page show all of them with their labels?
11. Can you confirm the Release Note layout: features with customer impact first, then a single "No customer impact" divider, then the rest?

<!-- ============================================================ -->
<!-- END RESPONSE: PO questions                                   -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Test drive on Release 2.3 | 2026-11-13             -->
<!-- ============================================================ -->

Go with **A: a test drive on a new road.** 🛣️ A car that only works on one road isn't proven yet. Test it on **Release 2.3** before you show Joane, so your update says "it works on any release," not just "it worked once."

**Why 2.3 is a good test:** it's harder.
- About **5 features** instead of 2 (more writing, so a "tired driver" risk)
- Real values in **MVD, Solution Record and SI Record** (1.11 had TBC or N/A)
- A different release ticket and fix version

**Answer key** (from the old Release X.X page, which was the 2.3 page):

| Item | Expected |
|---|---|
| Release ticket | BTFM-12475 |
| EoTR / IRR / SOE | 12495 / 12481 / 12485 |
| Change record | CHG2960711 |
| SI record | SIW0017734 |
| Solution record | SLN0017103 + SLN0013087 |
| Features | 11088, 9206, 1391, 12103, 12166 |

---

**Run the same relay:**

1. **Run A:** in Rovo chat:
> Execute "Release Doc Orchestrator v2" with PROJECT = BTFM, VERSION = 2.3, LABEL = RetirementReleaseTicket, PARENT_PAGE = "Rovo Agent Test-v0.2"

   Approve the copy.
2. **Run B:** open **Release 2.3 – DRAFT (Rovo)**, click **Edit**, open Ask Rovo:
> Execute "Release Doc Filler" with PAGE = this page, PROJECT = BTFM, VERSION = 2.3, RELEASE_TICKET = <ticket from Run A>

   Check the page, then click **Update**.
3. **Release Note lap:** click **Edit** again, then run Agent 06 for VERSION = 2.3. Check the rows, then click **Update**.

**Watch for these traps:**
- Does Agent 01 find **BTFM-12475**? If the label is different for 2.3, try it without the label.
- Does "SR2.3" accidentally match "SR2.3.1"? (Remember the SOE task was "Release 2.3.1".)

**Your task:** Fill in this scorecard:
- Release ticket ✅/❌
- Useful Links __/8 correct
- Features __/5 found
- Any made-up phrases? Y/N

<!-- ============================================================ -->
<!-- END RESPONSE: Test drive on Release 2.3                      -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Customer impact divider - match Joane's format | 2026-11-13 -->
<!-- ============================================================ -->

It isn't Rovo's mistake. Rovo followed the **grouping rule I gave you** in the Agent 06 tweaks. But you're right to question it, because **it doesn't match Joane's page.** 👀

**What Joane's real 1.11 page does:**
- Features **with** customer impact go at the top, with **no heading**
- Then **one** divider row: **"No customer impact"**
- Then the features with no impact

**What my rule added:**
- An extra **"Customer impact"** heading row
- An extra **"None in this release"** row

So the two rows at the top are **extra parts that aren't in the original car design**. 🚗 They're harmless, but they're not Joane's style, and the point is to match her format.

Good catch: you just did the QC job yourself, comparing the output against the answer key. That's exactly the habit this project needs. ✅

---

**Fix: replace the Grouping rule in Agent 06 with:**

> **Grouping (match Joane's format):**
> 1. First, list features whose Customer Impact is NOT "None", with **no heading row**.
> 2. Then add **one** divider row with **"No customer impact"** in the first cell.
> 3. Then list features whose Customer Impact is "None" or "NA".
> 4. If no feature has customer impact, start directly with the "No customer impact" divider.

**For this page:** in Edit mode, delete the **"Customer impact"** and **"None in this release"** rows by hand, then click **Update**.

**Your task:** Make the fix, then tell me **A** (run the relay on Release 2.3) or **B** (draft the update for Joane).

<!-- ============================================================ -->
<!-- END RESPONSE: Customer impact divider - match Joane's format -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Full release page milestone + Jira-wording rule | 2026-11-13 -->
<!-- ============================================================ -->

🏁 **You've built a full release page with your agents.** The page says **"Updated just now"**, all 9 sections are filled, and Joane's layout is intact. You did it without Rovo Studio, which is exactly what you set out to prove.

**Release Note check:**

| Check | Result |
|---|---|
| "Customer impact" divider + *None in this release* | ✅ |
| "No customer impact" divider + 13166 and 11952 | ✅ |
| House style ("delivers…" / "implements…") | ✅ |
| 13166 technical description | ✅ Now uses Jira wording (Node.js upgrade, Pega Experience API) |
| 11952 "INT/PRE/PROD" made-up phrase | ✅ Gone |
| 13166 **colleague impact** | ❌ Still says *"resolves **requote issues**"* (the made-up phrase) and is missing the *(draft – PO to confirm)* tag |

One bolt is still loose. 🔩 Fix it **by hand** in Edit mode, which takes about 10 seconds. A human final check is part of the design anyway.

---

**What you proved in 3 days** (I've saved this to the tracker in your project):
- Confluence pages **can act as agents** (instruction pages)
- An **orchestrator** can chain them, as long as runs are split into a relay
- Rovo can **fill a mould** and **re-point live Jira tables**
- The **QC loop** works when you demand evidence. Rovo even flagged its own made-up phrases.

---

**Next step: prevent the made-up phrases at the source**

Add this rule to **Agent 06 – Release Note**:
> **Jira wording only:** every description must use facts found in the feature's description or its child items in Jira. Do not reuse wording from earlier runs. If you can't find a fact, write less, never more.

**Your task:** Fix the leftover phrase, add the rule, then pick one:
- **A)** Run the full relay on **Release 2.3** (the second answer key) to see whether it works on a different release
- **B)** Draft a short update for **Joane** showing what's working

<!-- ============================================================ -->
<!-- END RESPONSE: Full release page milestone + Jira-wording rule -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Filler in Edit mode result + Release Note lap | 2026-11-13 -->
<!-- ============================================================ -->

**Edit mode was the fix.** ✅ Most of the page filled, and Rovo was honest this time: it marked the Release Note ⚠ itself instead of faking a ✅. 🎉

| Section | Result |
|---|---|
| Route to Live table | ✅ 30 items, all 1.11 tasks |
| Pie chart | ✅ Re-pointed (Done 25, In Progress 1, **Rejected 4**) |
| Useful Links | ✅ Jira links for 13034, 13054, 13040, 13044 and CHG2971779. Solution Record = TBC, SI Record = Not Required (copied from the ticket, as the rule says) |
| Components | ✅ "TBC – EL to provide" |
| Dependencies / Risks | ✅ "PO to confirm" lines |
| Incidents | ✅ "Post-live – complete after go-live" |
| Post-live | ✅ YES (BTFM-13063) · 2 WEEKS (default) · TBC – RM · In Progress |
| **Release Note** | ⚠️ **Not done right.** The `[Jira key and feature name]` placeholder row is still there, the dividers are missing, and the wording doesn't follow Agent 06 |

**Two notes:**
1. **The pie now shows Rejected = 4.** Joane's pie hid those. That's the open PO question again, so I'm leaving it on the list.
2. **You haven't clicked Update yet.** The editor says "Saved", but that's only the draft. 👀

**Why the Release Note failed:** it's the hardest section, the only one where Rovo has to *write*. Doing it at the end of a long run is the "tired driver" again. So give it its own lap. 🏎️

---

**Next step (same editor, same chat):**

1. Click **Update** first, so the good sections are locked in.
2. Click **Edit** again, open Ask Rovo, and paste:
> Fill ONLY the "Release Note" table on this page by executing "Agent 06 – Release Note" with PROJECT = BTFM, VERSION = 1.11.
> - Delete the `[Jira key and feature name]` placeholder row.
> - Add the "Customer impact" and "No customer impact" divider rows.
> - Follow Agent 06's rules exactly ("<KEY> delivers…" / "<KEY> implements…", and the draft tag on impact cells).
> Change nothing else on the page.

3. Check the table, then click **Update**.

**Your task:** Send me a screenshot of the Release Note table, and confirm the page says **"Updated just now"**. If that passes, you've built a **complete release page** from your agents. 🏁

<!-- ============================================================ -->
<!-- END RESPONSE: Filler in Edit mode result + Release Note lap  -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Orchestrator v2 result + Run B Filler | 2026-11-13 -->
<!-- ============================================================ -->

It's half done, and that tells us exactly where Rovo stops. 🔍

| Step | Result |
|---|---|
| 1. Find release ticket | ✅ (no error) |
| 2. Copy the mould | ✅ `Release 1.11 – DRAFT (Rovo)` created, layout kept |
| 3. Fill | ❌ **Didn't happen.** Every `[placeholder]` is still there, Useful Links shows 8 × `[TBC]`, and the table and pie still show **R2.3** (BTFM-12500…, 31 items, In Progress = 9) |
| 4. Run log | ❌ None |

**Why:** the copy needed your **approval click**, and once Rovo asks for approval, **its turn ends**. That's the same thing that happened in the mould test (it copied, then stopped).

Think of the approval as a **pit stop**: the driver gets out, and nobody gets back in to finish the race. 🏎️🛑

**That's fine, because it gives us the natural relay split:**
- **Run A:** find the ticket and copy the mould ✅ (you've just done this)
- **Run B:** fill the draft (next)

---

**Next step: build Run B, the filler** 🔧

**Create `Release Doc Filler`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: missing PAGE, PROJECT, VERSION or RELEASE_TICKET** → ask as bullets and stop.
> **B: all given** → edit PAGE as below, in ONE edit.
>
> **Rules:** change ONLY `[placeholders]` and Jira filters. Keep every banner, heading, layout and column.
>
> 1. **Route to Live table AND pie chart:** set both to JQL `parent = RELEASE_TICKET ORDER BY cf[10317]`
> 2. **Useful Links:** fill from "Agent 02 – Useful Links", as Jira links
> 3. **Release Note:** rows from "Agent 06 – Release Note" (one row per feature)
> 4. **Post live support:** values from "Agent 04 – Post Live Support"
> 5. **Components / Dependencies / Risks / Incidents:** rules from "Agent 05 – Placeholders"
>
> **Reply with ONLY:**
> - Run log: `macros ✅/❌ · links ✅/❌ · release note ✅/❌ · post-live ✅/❌ · placeholders ✅/❌`
> - `Remaining placeholders:` list any `[...]` left

**Run it:** open the **Release 1.11 – DRAFT (Rovo)** page, click **Ask Rovo**, and paste:
> Execute "Release Doc Filler" with PAGE = this page, PROJECT = BTFM, VERSION = 1.11, RELEASE_TICKET = BTFM-13034

Then click **Update** to publish.

**Your task:** Send me the run log and screenshots. If it fills only some sections ("tired driver"), tell me which ones, and we'll split Run B into smaller laps.

<!-- ============================================================ -->
<!-- END RESPONSE: Orchestrator v2 result + Run B Filler          -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Macro test pass + Orchestrator v2 | 2026-11-13     -->
<!-- ============================================================ -->

**A, a full pass.** 🏁🎉

| Check | Result |
|---|---|
| Task table | ✅ **30 items**, all 1.11 tasks (BTFM-13064 → 13053…), in milestone order |
| Pie chart | ✅ **Done = 25, In Progress = 1**, an exact match for Joane's real 1.11 page |
| Layout | ✅ Banners and side-by-side layout kept |

**Why it matters:** the "wired to the old car" problem is **solved**. Rovo can re-point the live windows, so **every section of the page can now be filled by the agent**. 🔌

**Bonus, it answers the old PO question:** the table shows **30** tasks but the pie shows only **26**. The pie's settings leave out the 4 "other" ones (like the Rejected BTFM-13035). That's *why* Joane's pie said 25 + 1. Mystery solved. 🕵️

---

**Where you are:**
- ✅ 6 stations (the agents) work
- ✅ Clean mould (the template) with layout kept
- ✅ Rovo can copy the mould, edit text and re-point macros

**Next step: Orchestrator v2, the factory manager that uses the mould** 🧑‍🏭

**Create `Release Doc Orchestrator v2`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: missing PROJECT, VERSION or PARENT_PAGE** → ask as bullets and stop.
> **B: all given** → run the steps below.
>
> **Step 1: Engine block.** Execute "Agent 01 – Release Ticket Finder" with PROJECT, VERSION, LABEL. Not found → stop and show that line.
>
> **Step 2: Mould.** Copy page "Release Template v1.0" as `Release VERSION – DRAFT (Rovo)` under PARENT_PAGE.
>
> **Step 3: Fill the copy.** Change ONLY the `[placeholders]` and the Jira filters. Keep every banner, heading, layout and column.
> - **Route to Live table + pie chart:** JQL = `parent = RELEASE_TICKET ORDER BY cf[10317]`
> - **Release Note:** rows from "Agent 06 – Release Note"
> - **Useful Links:** values from "Agent 02 – Useful Links", as Jira links
> - **Post live support:** values from "Agent 04 – Post Live Support"
> - **Components / Dependencies / Risks / Incidents:** rules from "Agent 05 – Placeholders"
>
> **Step 4: Reply with ONLY:**
> - The page link
> - Run log: `01 ✅/❌ · copy ✅/❌ · 06 ✅/❌ · 02 ✅/❌ · 04 ✅/❌ · 05 ✅/❌ · macros ✅/❌`
> - `Remaining placeholders:` a list of any `[...]` still on the page

**Run it:**
> Execute "Release Doc Orchestrator v2" with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = "Rovo Agent Test-v0.2"

Expect **one approval** for the copy and **one Update click** for the fill.

**Your task:** Send me the run log and 3–4 screenshots of the draft page. If Rovo gets "tired" partway (sections skipped), that's fine. We'll then split it into a relay of two runs.

<!-- ============================================================ -->
<!-- END RESPONSE: Macro test pass + Orchestrator v2              -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Template v1.0 validation + macro re-point test | 2026-11-13 -->
<!-- ============================================================ -->

This is a big improvement: **about 90% of a clean mould.** 🏭

**✅ Passes**
- Blue banner headings with ℹ️, underline and colon, all kept
- **Pie chart and Useful Links side by side**, layout kept
- Release Note, Components and Dependencies all have clean `[placeholders]`
- Useful Links shows 8 × `[TBC]`
- Risks, Incidents and Post-live are there, with `[YES/NO]` and `[Duration]`

**❌ One real problem: two parts are still wired to the old car** 🔌

| Part | What it shows | Why |
|---|---|---|
| Route to Live table | BTFM-13887 *"SOE creation (Release 2.3.1)"*, 12505… | It's a **live Jira window**, still pointed at the **R2.3 release ticket** |
| Pie chart | In Progress 9, Done 7, Identified 10… | Same live window, so it's also R2.3 data |

Because these are live windows, they'll **always show R2.3** until someone re-points them. A new release page made from this mould would quietly show the wrong release's tasks. 😬

**🟡 Small polish (optional)**
- Post-live: add `[TBC]` to **Resource engagement** and **Status** (they're blank right now).
- Release Note row: the placeholders are in **code font** (`[Team]`). Switch them to normal text so they match the other rows.

---

**Next step: find out whether Rovo can re-point a live window** 🔧

This decides whether the agent can handle the macros or whether a human swaps one filter per release.

On a **copy** of the template (never the template itself), ask Rovo:
> On page "<your copy name>", change the Jira issues table in "Release Route To Live Tasks and Dates" and the pie chart in "Route to Live Progress" to use the JQL: `parent = BTFM-13034`. Change nothing else.

**Your task:** Tell me which happened:
- **A)** Both now show 1.11 tasks (30 items).
- **B)** It came back as a preview, or only one of them changed.
- **C)** It couldn't edit the macros.

If it's **C**, the fix is easy: put a note in the template saying *"Update the Jira filter to the release ticket"*. That's one 10-second human step, and the agent does everything else.

<!-- ============================================================ -->
<!-- END RESPONSE: Template v1.0 validation + macro re-point test -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Make a clean template from Release X.X | 2026-11-13 -->
<!-- ============================================================ -->

No problem, here's the simple version. 🔧

**Goal:** you have two pages, and each is half right.
- **Release X.X** has the **right layout** (blue banners, side-by-side) but **old R2.3 data** inside.
- **Release Notes Template** has **clean placeholders** but the **wrong layout**.

So: **copy Release X.X, then delete its old data by hand.** Same car body, empty seats. 🚗

---

**Step 1: Make a copy**
1. On **Release X.X**, click **⋯** (top right, next to Share).
2. Click **Copy**.
3. Name it **`Release Template – CLEAN`** and save it under "Rovo Agent Test-v0.2".

**Step 2: Clean it** (in the copy only, never the original)
Click **Edit**, then for each section:

| Section | What to do |
|---|---|
| Release Note table | Keep the header row. Delete all feature rows except **one**. In that row, type `[Jira key and feature name]`, `[Team]`, `[Business summary]` and so on. |
| Components table | Keep the header. Leave **one** row: `[Component]`, `[Team]`, `[Repo]`, `[New version]`, `[Previous version]`, `[Comments]` |
| Key Dependencies | Keep the header and **one** empty row |
| Route to Live (Jira table) | **Don't touch it** for now |
| Pie chart | **Don't touch it** |
| Useful Links | Keep the 8 item names. Replace every link with `[TBC]` |
| Risks / Incidents | Already empty, leave them |
| Post-live support | Replace YES and 2 weeks with `[YES/NO]` and `[Duration]` |

**Don't delete any blue banner, heading or layout box. Only change the text inside the tables.**

**Step 3: Publish**, then scroll top to bottom and check: are there any old keys left (BTFM-11088, 12475, CHG2960711)? There should be none.

---

**Your task:** When it's done, send me 2–3 screenshots of the clean template and I'll validate it. ✅

<!-- ============================================================ -->
<!-- END RESPONSE: Make a clean template from Release X.X         -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Station 6 done + Mould test reminder | 2026-11-13  -->
<!-- ============================================================ -->

**All three pass.** ✅✅✅

| Check | Result |
|---|---|
| "Customer impact" divider + `None in this release` | ✅ |
| "No customer impact" divider with 13166 and 11952 under it | ✅ |
| All 4 impact cells end with `(draft – PO to confirm)` | ✅ |
| Check line: `2 in fix version, 2 rows` | ✅ |

**Station 6 is done.** 🏁 Two small tweaks, two clean fixes, and no new bugs. That's what a well-built station looks like: you turn one bolt and only that bolt moves.

**One optional polish:** the technical descriptions run long. 13166's now lists performance testing, rollback, security assessments and more. Joane's are about 3 tight sentences. If you want them shorter, add this to the Rules:
> Keep each description under 60 words.

That's taste, not a bug, so your call.

---

**Scoreboard:** all **6 content stations work** individually. 🏭

**The one thing left before Orchestrator v2 is the mould test.** It decides how the final page gets built: fill the release team's blank page, or create a new one.

**Your task:** run this in a new chat:
> Copy the Confluence page "Release X.X" as a new page titled "Release 1.11 – MOULD TEST" under "Rovo Agent Test-v0.2".
> Keep ALL formatting, panels, layouts and headings exactly as they are.
> Then, in the "Useful Links" table only, set the Release Ticket row to BTFM-13034 as a Jira link. Change nothing else.

Then tell me:
1. Did the layout survive (blue banners, side-by-side)?
2. Was only that one cell filled?
3. Was it published directly, or a preview?

<!-- ============================================================ -->
<!-- END RESPONSE: Station 6 done + Mould test reminder           -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Agent 06 tweaks (grouping + draft tags) | 2026-11-13 -->
<!-- ============================================================ -->

Here are the exact edits. Copy and paste them into **Agent 06 – Release Note**.

---

**Tweak 1: Grouping (matches Joane's table)**

**Where:** under Step 3, just after the table header line.

**Add:**
> **Grouping:** split the table into two groups, using a divider row:
> 1. First, a row with **"Customer impact"** in the first cell, then every feature whose Customer Impact is NOT "None".
> 2. Then a row with **"No customer impact"** in the first cell, then every feature whose Customer Impact is "None" or "NA".
>
> If a group is empty, keep the divider row and write `None in this release` under it.

**Why:** Joane's page has that divider row. Without it, the PO has to re-sort the table by hand, which brings back the copy-paste work you're trying to remove.

---

**Tweak 2: The draft tag on every impact cell**

**Where:** in Rules, replace the existing Customer / Colleague Impact line.

**Replace:**
> - **Customer / Colleague Impact:** your best draft + `(draft – PO to confirm)`

**With:**
> - **Customer / Colleague Impact:** your best draft, **always** ending with `(draft – PO to confirm)`. This applies to EVERY impact cell, including ones that say "None".
>   - ✅ `None expected; ensures operational stability (draft – PO to confirm)`
>   - ❌ `None expected; ensures operational stability`

**Why:** in your run, 13166's colleague impact looked like it was missing the tag. An untagged guess looks like a fact, like a used car with no "estimated" sticker on the mileage. The ✅/❌ example stops Rovo skipping it.

---

**Then re-run:**
> Execute "Agent 06 – Release Note" with PROJECT = BTFM, VERSION = 1.11

**What you should see:**
- A **"Customer impact"** divider with `None in this release` under it. (Both features are "None" now that PO Box was pulled.)
- A **"No customer impact"** divider with 11952 and 13166 under it.
- **All 4 impact cells** ending with `(draft – PO to confirm)`

**Your task:** Tell me ✅/❌ for those three.

<!-- ============================================================ -->
<!-- END RESPONSE: Agent 06 tweaks                                -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Station 6 – Release Note | 2026-11-12              -->
<!-- ============================================================ -->

**Jackpot.** 🎯 The release holds exactly **2 work items, BTFM-11952 and BTFM-13166**, which are *exactly* the 2 features on Joane's 1.11 Release Note. So:
- ✅ **Fix Version sits on the Features.** That's the link we were missing.
- ✅ The count is a perfect answer key: 2 in Jira = 2 rows on Joane's page.

**Station 6 is unblocked.** It's also the first station where Rovo **writes** instead of copying. That's the *generative* part of Generative AI: turning a messy Feature description into a clean release note, like a mechanic turning scribbled job notes into a proper service report. 🧾

---

**Station 6: Release Note**

**Create `Agent 06 – Release Note`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: missing PROJECT or VERSION** → ask as bullets and stop.
> **B: both given** → reply with ONLY the table and the check line.
>
> **Step 1: Find the release.** In PROJECT, find the fix version whose name contains `SR<VERSION>` followed by a space (`SR1.1` must NOT match `SR1.11`). **Copy the name exactly from Jira, never retype it.** None or several → reply `FIX_VERSION: NOT_FOUND` or `MULTIPLE: …` and stop.
>
> **Step 2: Get the features.** JQL: `project = PROJECT AND fixVersion = "<exact name>"`
>
> **Step 3: One row per feature:**
> | Change (Feature) | Team | Business Description | Technical Description | Customer Impact | Colleague Impact | Changes Live? | Status |
>
> **Rules:**
> - **Change:** `<KEY>: <Summary>` as a Jira link
> - **Team:** the WorkTeam field, copied exactly
> - **Business Description:** start with `<KEY> delivers…`, then 2–4 plain-English sentences on the **benefit**, based on the feature description. **Skip anything marked as pulled, removed or struck through.**
> - **Technical Description:** start with `<KEY> implements…`, then 2–4 sentences summarising the **child items**.
> - **Customer / Colleague Impact:** your best draft + `(draft – PO to confirm)`
> - **Changes Live?:** `TBC – PO`
> - **Status:** Jira status
> - **Never invent** systems, numbers or dates that aren't in Jira.
>
> **Check line:** `Features: N in fix version, N rows in table` (they must match).

**Run it:**
> Execute "Agent 06 – Release Note" with PROJECT = BTFM, VERSION = 1.11

**Compare with Joane's page:**
1. 2 rows, 11952 and 13166? ✅/❌
2. Does 13166 **skip the PO Box item** (it was struck through, "pulled from this release")?
3. ⚠️ **Team trap:** Joane's page says *"Annuities Team 4"*, but Jira's WorkTeam says *"Annuity Quote and Apply 1"*. Which does Rovo show? That's a **naming mismatch to ask the PO about**, not a Rovo bug.

**Your task:** Answer 1–3, and tell me how close the descriptions read to Joane's.

<!-- ============================================================ -->
<!-- END RESPONSE: Station 6 – Release Note                       -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Edit test result (B) + Relay design + Mould test | 2026-11-12 -->
<!-- ============================================================ -->

It's **B.** 🔍 Rovo *can* edit an existing page, but only as a **preview**. A human has to accept it and publish.

That's a handbrake built into the car, not a broken engine. 🅿️ For a release doc it's actually healthy: nothing changes without a person signing it off.

**Two findings from this:**
1. **Fixes after the page exists need a human click.** So the QC inspector should run **before** the page is built, not after. Inspect the parts before the car leaves the factory.
2. **Edited values come in as plain text, not Jira links.** Any fix instruction has to say "as a Jira link".

**The v2 design is now clear: a relay race, not one tired driver.** 🏃‍♂️➡️🏃‍♀️
- **Run 1:** stations 1–5, then QC on their outputs, giving one verified block of data.
- **Run 2:** build the page from that verified block, using Joane's template as the mould.

I've added these findings to the tracker.

---

**Next step: the mould test** (still needed, because Run 2 depends on it)

In a new chat:
> Copy the Confluence page "Release X.X" as a new page titled "Release 1.11 – MOULD TEST" under "Rovo Agent Test-v0.2".
> Keep ALL formatting, panels, layouts and headings exactly as they are.
> Then, in the "Useful Links" table only, set the Release Ticket row to BTFM-13034 as a Jira link. Change nothing else.

**Your task:** Tell me:
1. Did the copy keep Joane's layout (blue banners, side-by-side)?
2. Was only that one cell filled?
3. Did it publish directly, or come back as a preview?

<!-- ============================================================ -->
<!-- END RESPONSE: Edit test result (B) + Relay design + Mould test -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: QC didn't edit page + One-cell edit test | 2026-11-12 -->
<!-- ============================================================ -->

Confirmed: **the inspector only wrote a report. The page wasn't touched.** EoTR and IRR still say NOT FOUND, and the progress line is still duplicated. 📋

That raises a bigger question than the inspector itself: **can Rovo edit an existing page at all?** So far it has *created* pages every time, but never *changed* one. The "Insert into page" button suggests editing may need a human click.

That one answer changes the factory design:
- **If Rovo can edit:** keep the QC inspector at the end and have it fix the page in place.
- **If Rovo can't edit:** move the inspector **before** the paint shop. QC checks the station outputs first, and only then is the page created. You can't repaint a car once it's left the factory, so inspect it before it goes out the door. 🏭➡️🚗

---

**Step: the one-cell edit test**

In a new chat, on the draft page:
> Edit the Confluence page "Release 1.11 – DRAFT (Rovo)". In the Useful Links table, change the EoTR / Test Plan value from "NOT FOUND – please check" to "BTFM-13054". Change nothing else. Save the page.

**Your task:** Tell me which happened:
- **A)** The page actually changed by itself.
- **B)** It gave you text or an "Insert into page" button, and you had to click.
- **C)** It refused, or said it can't edit.

<!-- ============================================================ -->
<!-- END RESPONSE: QC didn't edit page + One-cell edit test       -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Alignment issues + Mould test | 2026-11-12         -->
<!-- ============================================================ -->

Good eye. 👀 Yes, the bodywork doesn't match Joane's car:

| Joane's doc | Rovo's draft |
|---|---|
| Headings in **blue banner panels** with ℹ️ and underline | Plain headings |
| Exact names, e.g. *"List of Components being changed (Version Control):"* | Shortened to *"Components"* |
| **Side by side:** progress pie on the left, Useful Links on the right | Stacked vertically |
| All tables the same width | Route to Live table is **wider and shifted left** |
| Progress shown as a pie chart | A text panel and a line |

**Why:** we told Rovo *what* to put in, but never *what it should look like*. So it designed its own layout, like a factory with no body mould where every car comes out a slightly different shape.

**The fix: use a mould, not a description.** 🏭 Your space already has a template page (I saw **"Release X.X"** in your sidebar). Instead of Rovo building a page from scratch, have it **copy the template and fill in the blanks**. The layout, banners, side-by-side columns and headings then come for free.

---

**Step: test the mould (one small test first)**

Don't change the orchestrator yet. First check whether Rovo can do this at all:

> Copy the Confluence page "Release X.X" as a new page titled "Release 1.11 – MOULD TEST" under "Rovo Agent Test-v0.2".
> Keep ALL formatting, panels, layouts and headings exactly as they are.
> Then, in the "Useful Links" table only, fill the Release Ticket row with BTFM-13034. Change nothing else.

**Your task:** Tell me:
1. Did it create a copy with Joane's layout intact (banners, side-by-side)?
2. Did it edit **only** that one cell?

If yes, the orchestrator becomes "copy mould → fill each section". If no, plan B is to spell out the exact headings and panel styles. I'll also add an **alignment check** to the QC inspector either way.

<!-- ============================================================ -->
<!-- END RESPONSE: Alignment issues + Mould test                  -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Orchestrator results + Station 7 QC Inspector | 2026-11-12 -->
<!-- ============================================================ -->

🎉 **Huge milestone: the orchestrator built a full release doc in one go.** Page created, all 9 sections, in the right order. That's the whole factory working without Rovo Studio.

Now the inspection. Compare it with the stations' solo runs:

| Section | Solo run | In the orchestrator | |
|---|---|---|---|
| Useful Links: EoTR | BTFM-13054 | **NOT FOUND** | ❌ Regression |
| Useful Links: IRR | BTFM-13040 | **NOT FOUND** | ❌ Regression |
| Route to Live: Planned Start | Blank | **2026-11-03** on every row | ❌ Suspicious |
| Progress | One line | Shown **twice** | 🟡 Cosmetic |
| Everything else | | Matches | ✅ |

**What happened: the tired driver.** 🚗💤 Solo, each station gets Rovo's full attention. In one long run, Rovo does five jobs in a row, and quality drops: it skips the subtask check (Links) and fills empty columns with the nearest date it saw. **3 Nov is the "Updated" date**, not a planned start. That's an invented value, exactly what the rules forbade.

**This is why the QC loop exists.** A long assembly line *will* drop bolts. You need an inspector at the end.

---

**Next step: Station 7, the QC inspector** 🔍

**Create `Agent 07 – QC Inspector`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no PAGE or RELEASE_TICKET** → ask for both as bullets and stop.
> **B: both given** → run the checks and reply with ONLY the QC report.
>
> **Checks (re-read Jira for each one; never trust the page):**
> 1. **Useful Links:** for every `NOT FOUND` row, search the subtasks of RELEASE_TICKET again by summary (EoTR, IRR, SOE, MVD). If found → **FIX**.
> 2. **Dates:** for each Route-to-Live row, compare Planned Start/End with the Jira fields. If the Jira field is empty but the page has a date → **FIX** (blank it).
> 3. **Count:** table rows = `parent = RELEASE_TICKET` count = "Total N"? If not → **FAIL**.
> 4. **No invented data:** Components must still say "TBC – EL to provide".
> 5. **Duplicates:** the progress line appears only once.
>
> **Then:** apply all FIXes to PAGE.
>
> **Reply format:**
> `QC: ✅ PASS` or `QC: ⚠️ FIXED <n>` or `QC: ❌ FAIL`
> Then one line per check: `1 ✅ / 🔧 fixed: … / ❌ …`

**Run it on your draft:**
> Execute "Agent 07 – QC Inspector" with PAGE = "Release 1.11 – DRAFT (Rovo)", RELEASE_TICKET = BTFM-13034

**Your task:** Does it catch and fix all 3 problems (EoTR/IRR, the fake dates, the duplicate progress line)? Also, what did the orchestrator's **run log** say? Did it admit anything?

<!-- ============================================================ -->
<!-- END RESPONSE: Orchestrator results + Station 7 QC Inspector  -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Orchestrator v1 | 2026-11-12                       -->
<!-- ============================================================ -->

**All 4 sections came out right.** ✅ Section 2 stayed empty, with no invented hashes, and the "PO to confirm" lines are honest. Station 5 is done. I've updated the tracker.

**Five stations are built.** 🏭 Station 6 (Features) is blocked until you find out how features link to a release. So rather than wait, let's do the exciting part now.

---

**Step: Orchestrator v1, the factory manager** 🧑‍🏭

The manager doesn't build anything. It **calls each station in order and passes the key along**, like a pit crew chief shouting "tyres, fuel, go!"

This is also the **biggest limit test yet**: can Rovo chain five instruction pages in one run?

**Create `Release Doc Orchestrator`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: missing PROJECT, VERSION or PARENT_PAGE** → ask for them as a bulleted list and stop.
> **B: all given** → run the steps below.
>
> **Steps:**
> 1. Execute page "Agent 01 – Release Ticket Finder" with PROJECT, VERSION and LABEL.
>    If the result is NOT_FOUND, MULTIPLE or PROJECT_NOT_FOUND → **stop** and show that line.
> 2. Using the RELEASE_TICKET from step 1, execute these pages in order:
>    - "Agent 02 – Useful Links"
>    - "Agent 03 – Route to Live Tasks"
>    - "Agent 04 – Post Live Support"
>    - "Agent 05 – Placeholders"
> 3. Create a Confluence page titled `Release VERSION – DRAFT (Rovo)` under PARENT_PAGE, with sections in this order:
>    1 Release Note → write `Coming soon – Station 6`
>    2 Components · 3 Dependencies · 4 Route to Live Tasks · 5 Progress · 6 Useful Links · 7 Risks · 8 Incidents · 9 Post-live Support
> 4. Reply with **only**:
>    - The page link
>    - A run log: `Agent 01 ✅/❌ · 02 ✅/❌ · 03 ✅/❌ · 04 ✅/❌ · 05 ✅/❌`

**Why the run log?** It's the dashboard warning lights. 🚨 If a station fails silently, you'll see which one.

**Run it:**
> Execute "Release Doc Orchestrator" with PROJECT = BTFM, VERSION = 1.11, LABEL = RetirementReleaseTicket, PARENT_PAGE = "Rovo Agent Test-v0.2"

**Your task:** Tell me:
1. Did it create the page?
2. What does the run log show?
3. Did all 9 sections land in the right order?

<!-- ============================================================ -->
<!-- END RESPONSE: Orchestrator v1                                -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Station 5 – Placeholders | 2026-11-12              -->
<!-- ============================================================ -->

**4 out of 4, first try.** 🏁 That's the skeleton paying off: you're no longer fixing format bugs, just checking results.

---

**Station 5: The leftovers (sections 2, 3, 7, 8)**

**Lesson first: not everything needs a brain.** 🧠 A car's chassis comes off a mould; it doesn't need a robot to *think*. Two of these sections are just empty tables for humans. Only two need a quick Jira check.

| Section | Smart or fixed? |
|---|---|
| 2 Components / versions | 🔩 Fixed: blank table, "TBC – EL to provide" |
| 3 Key dependencies | 🧠 Check the release ticket's **linked issues** (blocks / depends on) |
| 7 Risks | 🧠 Check linked issues of type **Risk** |
| 8 Incidents | 🔩 Fixed: blank table, "Post-live – fill after go-live" |

**Create `Agent 05 – Placeholders`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET** → "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: given** → reply with ONLY the 4 sections below.
>
> **Section 2: Components:** table `Component | Team | Repository | New Version | Previous Version | Comments` with one row: `TBC – EL to provide` in every cell. **Never fill in version numbers or hashes.**
>
> **Section 3: Dependencies:** check RELEASE_TICKET's linked issues with link types "blocks", "is blocked by" or "depends on".
> - Found → table `Ref | Description | Team | Status`
> - None → `No key dependencies identified – PO to confirm`
>
> **Section 7: Risks:** check linked issues of type "Risk".
> - Found → table `Risk Ref | Summary | Severity | Status`
> - None → `No risks raised – PO to confirm`
>
> **Section 8: Incidents:** table `Incident No. | Priority | Summary | Owner | Status` with one row: `Post-live – complete after go-live`

**Answer key (1.11):** sections 2, 3, 7 and 8 should all come out as "TBC / none / post-live", since Joane's were empty or manual.

> Execute "Agent 05 – Placeholders" with RELEASE_TICKET = BTFM-13034

**Your task:** Did all 4 sections come out, and did section 2 stay **empty**, with no invented hashes?

<!-- ============================================================ -->
<!-- END RESPONSE: Station 5                                      -->
<!-- ============================================================ -->


<!-- ============================================================ -->
<!-- RESPONSE: Station 4 – Post Live Support | 2026-11-12         -->
<!-- ============================================================ -->

Done. Rejected tasks **stay in for now**. I've started a tracker doc in your **Mater AI** project (`release-agent-tracker.md`) with the station status, this PO question, and the 3 other open checks, so nothing gets lost.

---

**Station 4: Post-live support** 🛠️

A short one: four fields, mostly inferred.

**Create `Agent 04 – Post Live Support`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET** → reply: "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: RELEASE_TICKET given** → reply with ONLY this table:
>
> | Field | Value |
> |---|---|
> | Live support required | |
> | Duration | |
> | Resource engagement | |
> | Status | |
>
> **Rules:**
> 1. Look for a subtask of RELEASE_TICKET whose summary contains "Post-Live" or "Early Life Support".
> 2. **Live support required:** found → `YES (<KEY>)`; not found → `NO`
> 3. **Duration:** if the ticket or subtask states one, copy it. Otherwise `2 WEEKS (default)`
> 4. **Resource engagement:** always `TBC – RM to confirm`
> 5. **Status:** the status of the subtask from rule 1, or blank if none.

**Why the "(default)" tag?** It tells the PO this value is a factory setting, not something Rovo actually found. It's like a car showing "est. range" instead of a real fuel reading.

**Answer key (1.11):** YES · 2 WEEKS · (blank) · (blank).
Expected from your agent: `YES (BTFM-13063)` · `2 WEEKS (default)` · `TBC – RM to confirm` · `In Progress`

> Execute "Agent 04 – Post Live Support" with RELEASE_TICKET = BTFM-13034

**Your task:** Does it find BTFM-13063, and does it tag the duration as default?

<!-- ============================================================ -->
<!-- END RESPONSE: Station 4                                      -->
<!-- ============================================================ -->


**TBC ✅. Station 2 is done.** 🏁

You now have two working parts that bolt together:
- **Station 1:** VERSION → `BTFM-13034`
- **Station 2:** `BTFM-13034` → the Useful Links table

---

**Station 3: Tasks + Progress** 📋

You built a rough version of this on day one. Now rebuild it with the proper skeleton.

**Create `Agent 03 – Route to Live Tasks`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET** → reply: "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: RELEASE_TICKET given** → reply with ONLY the two parts below.
>
> **Steps:**
> 1. Run JQL: `parent = RELEASE_TICKET ORDER BY key DESC`
> 2. Include **ALL** results. Do not skip, sample or shorten.
>
> **Part 1: table**
> | Key | Summary | Assignee | Status | Planned Start | Planned End |
> Empty field → leave blank. Never invent dates.
>
> **Part 2: progress line, one line only:**
> `Progress: X Done, Y In Progress, Z Other (Total N)`
>
> **Self-check:** Total N must equal the number of rows in the table. If not, write `⚠️ COUNT MISMATCH` instead.

**The self-check is your first mini quality-control loop.** 🔁 Day one's bug was that Rovo only showed 8 of about 30 subtasks. Now it has to count its own work, like a mechanic counting the bolts back into the tray.

**Answer key:** Joane's 1.11 pie showed **Done = 25, In Progress = 1** (as of 3 Nov, so it may have moved since).

> Execute "Agent 03 – Route to Live Tasks" with RELEASE_TICKET = BTFM-13034

**Your task:** Is the Total about 26? Is any key skipped? Does it match the Jira count for `parent = BTFM-13034`?







**6 out of 8 exact, and zero made-up values.** 🎯 That second part matters most.

| Item | Expected | Got | |
|---|---|---|---|
| Release Ticket | 13034 | 13034 | ✅ |
| MVD | N/A | NOT FOUND | 🟡 |
| EoTR | 13054 | 13054 | ✅ |
| Solution Record | N/A | NOT FOUND | 🟡 |
| IRR | 13040 | 13040 (Governance + IRR subtask) | ✅ |
| SOE | 13044 | 13044 | ✅ |
| Change Record | CHG2971779 | CHG2971779 | ✅ |
| SI Record | N/A | N/A | ✅ |

**The two 🟡s are safe misses, not errors.** Rovo said "I don't know" instead of guessing. A mechanic saying "I can't see the part number" is far better than one who makes one up.

- **MVD:** it isn't on the ticket anywhere, so NOT FOUND is honest. Joane filled it in by hand. ✔️ Leave as is.
- **Solution Record:** remember Station 1's output? The ticket says **"TBC"**. Rovo saw TBC and called it NOT FOUND, which loses information.

**Small fix: add to Value rules:**
> - If the ticket gives its own value (e.g. "TBC", "Not Required"), **copy it exactly**.

**Your task:** Re-run it. The Solution Record should now say **TBC**.

Once that passes, Station 2 is done and you've got **two parts that bolt together**: Station 1 gives you the key, Station 2 uses it. 🔩










Station 1 is done. 🏁 The engine block is in.

**What you learned building it** (these carry over to every station):
1. **Banner:** "execute, don't summarise"
2. **Modes:** each output rule says *when* it applies
3. **Examples:** show a ✅ and a ❌
4. **No guessing:** exact inputs only, with clear "not found" answers

Use these four as the **skeleton for every agent page** from now on.

---

**Station 2: Links agent** 🔗

**Input:** a release ticket key, which is Station 1's output. That's the first link in your assembly line.
**Output:** the 8-row Useful Links table.

**Create `Agent 02 – Useful Links` and add:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET given** → reply: "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: RELEASE_TICKET given** → reply with ONLY the table below.
>
> **Steps:**
> 1. Open RELEASE_TICKET. Read its **description links**.
> 2. Read its **subtasks**, and match items by summary (e.g. "SOE", "IRR", "EoTR").
> 3. Fill this table, keeping exactly these 8 rows in this order:
>
> | Item | Link |
> |---|---|
> | Release Ticket | |
> | MVD | |
> | EoTR / Test Plan | |
> | Solution Record | |
> | IRR | |
> | SOE | |
> | Change Record | |
> | SI Record | |
>
> **Value rules:**
> - Found → the key or link
> - Ticket says "Not Required" → `N/A`
> - Can't find it → `NOT FOUND – please check`
> - Never invent a key or number.

**Why separate N/A from NOT FOUND?** N/A means "this car has no sunroof." NOT FOUND means "I couldn't see whether it has one." The QC station needs to tell those apart.

**Test against your answer key:**
> Execute "Agent 02 – Useful Links" with RELEASE_TICKET = BTFM-13034

Compare the result with Joane's 1.11 page: 13034, N/A, 13054, N/A, 13040, 13044, CHG2971779, N/A.

**Your task:** How many of the 8 rows match? ✅/❌ per row.





















add to Step 1:
Use PROJECT exactly as the user typed it. Never correct or guess a project key.
If the project does not exist, reply: RELEASE_TICKET: PROJECT_NOT




**Station 1: Release Ticket Finder** 🔧

Give each station **its own page** so you can test and fix it alone, like a part on a workbench before it goes in the car.

**1. Create a page called `Agent 01 – Release Ticket Finder` and paste this:**

> **Purpose:** Find the release ticket for a given VERSION.
>
> **When asked "find release ticket for VERSION":**
> 1. Run this JQL, replacing VERSION:
>    `project = BTFM AND labels = RetirementReleaseTicket AND summary ~ "\"Release VERSION\""`
> 2. Check each result's title. Keep it **only** if it contains "Release VERSION" followed by a space or the end of the title. "Release 1.1" must NOT match "Release 1.11".
> 3. Reply with **exactly one line**, nothing else:
>    - one match → `RELEASE_TICKET: <KEY>`
>    - no match → `RELEASE_TICKET: NOT_FOUND`
>    - more than one → `RELEASE_TICKET: MULTIPLE: <KEY1>, <KEY2>`

**Why the strict one-line output?** Later the orchestrator will read this answer and pass it to the next station. It's like a standard bolt size: every station has to fit the next one.

**2. Run these 4 test drives** (start a new Rovo chat for each):
> Read "Agent 01 – Release Ticket Finder" and find release ticket for **X**

| Test | X | Expected |
|---|---|---|
| A | 1.11 | `BTFM-13034` (from the answer key) |
| B | 1.2 | `BTFM-11420` |
| C | 9.99 | `NOT_FOUND` |
| D | 1.1 | Must **not** say 13034. This is the trap. |

**Your task:** Send me a ✅ or ❌ for each test. If A fails, check whether BTFM-13034 actually has the `RetirementReleaseTicket` label.


___________________updated________________________




Yes, good thinking. 💡 Right now the seat is fixed for one driver (BTFM). Let's make it **adjustable for any driver**.

**Update `Agent 01` to this:**

> **Purpose:** Find the release ticket for any team.
>
> **Inputs needed:**
> - PROJECT: Jira project key (e.g. BTFM)
> - VERSION: release version (e.g. 1.11)
> - LABEL: release ticket label (optional, e.g. RetirementReleaseTicket)
>
> **Step 0:** If PROJECT or VERSION is missing, **ask the user for it** and stop. Do not guess.
>
> **Step 1:** Run this JQL:
> `project = PROJECT AND summary ~ "\"Release VERSION\""`
> If LABEL is given, add: `AND labels = LABEL`
>
> **Step 2:** Keep only titles containing "Release VERSION" followed by a space or the end of the title ("1.1" must NOT match "1.11").
>
> **Step 3:** Reply with exactly one line:
> - `RELEASE_TICKET: <KEY>`
> - `RELEASE_TICKET: NOT_FOUND`
> - `RELEASE_TICKET: MULTIPLE: <KEY1>, <KEY2>`

**Test drives:**

| Test | Ask Rovo | Expected |
|---|---|---|
| A | "…find release ticket for project BTFM, version 1.11, label RetirementReleaseTicket" | `BTFM-13034` |
| B | "…find release ticket for project BTFM, version 1.2" (no label) | `BTFM-11420` |
| C | "…find release ticket for version 1.11" (**no project**) | It should **ask you** for the project |
| D | "…project BTFM, version 1.1" | Must **not** return 13034 |

Test C is the new one. It checks whether Rovo asks or guesses. A good agent stops and asks for the address instead of driving somewhere random.

**Your task:** Send me ✅ or ❌ for A–D.










@@@@

One line ✅. Station 1 is basically working.

What you've spotted is a classic problem: **rule bleed**. 🩸 You wrote "no bullet points" for the *answer*, but Rovo applied it to *everything*, including the "please give me the project" question.

It's like telling a driver "no honking", and he stops using the indicators too. Rules apply to the whole page unless you say **when** they apply.

**Fix: give it two modes, each with its own rule**

Replace the OUTPUT RULE at the top with:

> 🔴 **OUTPUT RULES: pick ONE mode:**
>
> **MODE A: inputs missing** (no PROJECT or no VERSION)
> Ask for them using this exact format:
> > I need these inputs:
> > • PROJECT – Jira project key (e.g. BTFM)
> > • VERSION – release version (e.g. 1.11)
> > • LABEL – optional (e.g. RetirementReleaseTicket)
>
> **MODE B: all inputs given**
> Your ENTIRE reply must be ONE line, e.g. `RELEASE_TICKET: BTFM-13034`

Keep the ✅/❌ examples at the bottom. They belong to Mode B.

**Your task:** Run two tests, each in a new chat:
1. **Test C** (no inputs) → should show the **bulleted question**
2. **Test A** (all inputs) → should give **one line**

Send me ✅ or ❌ for both. If they pass, run **B** and **D** too and Station 1 is done. 🏁

<!-- ============================================================ -->
<!-- RESPONSE: Station 3 – Route to Live Tasks | 2026-11-12       -->
<!-- ============================================================ -->

**TBC ✅. Station 2 is done.** 🏁

You now have two working parts that bolt together:
- **Station 1:** VERSION → `BTFM-13034`
- **Station 2:** `BTFM-13034` → the Useful Links table

---

**Station 3: Tasks + Progress** 📋

You built a rough version of this on day one. Now rebuild it with the proper skeleton.

**Create `Agent 03 – Route to Live Tasks`:**

> ⚠️ **ROVO:** Instruction set. Execute, don't summarise.
>
> 🔴 **MODES**
> **A: no RELEASE_TICKET** → reply: "I need: • RELEASE_TICKET (e.g. BTFM-13034)"
> **B: RELEASE_TICKET given** → reply with ONLY the two parts below.
>
> **Steps:**
> 1. Run JQL: `parent = RELEASE_TICKET ORDER BY key DESC`
> 2. Include **ALL** results. Do not skip, sample or shorten.
>
> **Part 1: table**
> | Key | Summary | Assignee | Status | Planned Start | Planned End |
> Empty field → leave blank. Never invent dates.
>
> **Part 2: progress line, one line only:**
> `Progress: X Done, Y In Progress, Z Other (Total N)`
>
> **Self-check:** Total N must equal the number of rows in the table. If not, write `⚠️ COUNT MISMATCH` instead.

**The self-check is your first mini quality-control loop.** 🔁 Day one's bug was that Rovo only showed 8 of about 30 subtasks. Now it has to count its own work, like a mechanic counting the bolts back into the tray.

**Answer key:** Joane's 1.11 pie showed **Done = 25, In Progress = 1** (as of 3 Nov, so it may have moved since).

> Execute "Agent 03 – Route to Live Tasks" with RELEASE_TICKET = BTFM-13034

**Your task:** Is the Total about 26? Is any key skipped? Does it match the Jira count for `parent = BTFM-13034`?
