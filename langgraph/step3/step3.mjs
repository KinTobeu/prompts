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
