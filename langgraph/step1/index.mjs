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
