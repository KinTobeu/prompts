## Step 1: LangGraph without an LLM (shoe-bot)

Here's your step 1 code: save **index.mjs** in your `shoe-bot` folder and run `node index.mjs`. Each part matches a word you learned:

- **State** is the backpack, holding `message`, `intent` and `reply`.
- **Nodes** are the places: `understand`, `checkOrder`, `refund` and `fallback`. Each one is just a function.
- **Edges** are the roads. `addEdge(START, "understand")` is a road with no turns.
- **The conditional edge** is the junction. `route()` reads the backpack and picks the next node.

You'll see each customer message, which node ran, and the bot's reply.

**Your task once it runs:** add a new node called `exchange` for messages that mention "size". It should reply with something like "Sure, we'll send you a different size!" You'll need to change three things: the `understand` function, the `route` function, and the town map.

## Run it

```bash
npm init -y
npm install @langchain/langgraph @langchain/core
node index.mjs
```

The code is in [index.mjs](./index.mjs).
