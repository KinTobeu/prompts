## Step 2: Give the car a driver (LLM)

Step 2 is in **step2.mjs**. It's time to give the car a driver. 🚗

**What changed:** only one thing, the `understand` node. Before, it checked for exact words. Now it asks the LLM what the customer means. The map, the router and the other nodes stay the same. That's the key lesson: **LangGraph is the road, the LLM is just the driver you swap in.** I also added the `exchange` node, so you can compare it with your own version.

**Setup:**
1. Get a free Gemini API key from [aistudio.google.com](https://aistudio.google.com). I picked Gemini because its free tier is enough for learning.
2. Run `npm install @langchain/google-genai`
3. Run `GOOGLE_API_KEY=your_key node step2.mjs`. The PowerShell version is at the top of the file.

Look at the test messages: none of them say "order" or "refund", but the bot should still route them correctly. In step 1, all four would have gone to `fallback`.

**Your task once it runs:** write your own tricky message, like a sarcastic one ("Great, my shoes still haven't shown up 🙄"), and see if the driver gets it right. Tell me what happened!

## Run it

```bash
npm install @langchain/langgraph @langchain/core @langchain/google-genai
GOOGLE_API_KEY=your_key node step2.mjs
```

The code is in [step2.mjs](./step2.mjs).
