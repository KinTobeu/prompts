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
