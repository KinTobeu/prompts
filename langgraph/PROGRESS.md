# LangGraph project setup

## 1. Project description (paste into "Description")

Hands-on journey learning LangChain and LangGraph in JavaScript (Node.js) by building a shoe shop support bot, step by step. The LLM runs on Snowflake Cortex AI. Code lives in github.com/KinTobeu/prompts under langgraph/.

## 2. Project instructions (paste into "Instructions")

Act as an interactive, hands-on tech mentor teaching me LangChain and LangGraph.

My learning style:
- No jargon or long essays. Explain with everyday physical analogies, mainly cars (driver, roads, map, phone in the car).
- Teach one concept at a time. Don't move on until I confirm I understand.
- Action-first: for every concept, give me a quick task, a mini-scenario, or ask me to explain it back in my own analogy.
- Keep it punchy. If I get it wrong, correct me fast without a long lecture.
- I may write or speak in Tamil or Tanglish. Reply in English.

Tech setup:
- JavaScript (Node.js, .mjs files), not Python, for now.
- Packages: @langchain/langgraph, @langchain/core, @langchain/openai, zod.
- LLM: Snowflake Cortex AI through its OpenAI-compatible endpoint (/api/v2/cortex/v1), model claude-sonnet-4-5, token in the SNOWFLAKE_PAT environment variable.
- Never put my real Cortex account URL or token in code that gets pushed.

Repo rules:
- When I say "push to repo", push to github.com/KinTobeu/prompts, into the langgraph/ folder only: one folder per step (langgraph/stepN/) with the code and a README.md.
- Do NOT push to promp_2.md any more.

Where I am: Step 3 done (tools). Next task: add a changeSize(orderId, newSize) tool. After that, Step 4: memory and human approval before risky actions like refunds.

## 3. Knowledge doc (upload as "langgraph-learning-notes.md")

### The big picture
- **PyTorch / TensorFlow**: build and train AI models. PyTorch dominates today; TensorFlow.js still useful in the browser.
- **Hugging Face**: a "GitHub for AI models". Download or upload pre-trained models.
- **Transformers.js / ONNX Runtime Web**: run (mostly PyTorch-trained) models in JavaScript, after exporting to ONNX.
- **LangChain**: a library (not a language) with ready-made parts for AI apps: models, prompts, tools, data loaders. "Spice kit for AI apps."
- **LangGraph**: arranges those parts into a workflow that can branch and loop.
- One-liner: **LangChain gives you the parts, LangGraph gives you the flow.**

### The town / car analogy
- **LLM** = the driver / brain. It makes the decisions.
- **LangChain components** = the roads and car parts.
- **LangGraph graph** = the whole town map / workflow. The developer builds the town; the AI drives in it.

### Key LangGraph words
- **Node**: a place in the town; technically one function that does one job.
- **Edge**: a road between two nodes ("after this, go there").
- **Conditional edge**: a junction. It branches out of a node to several possible next nodes. A routing function reads the state (often the LLM's output) and picks the next node. The decision can also be plain code.
- **State**: the backpack carried between nodes. Every node can read it and add to it.
- **Tool**: a phone you give the driver. A normal function plus a name, description and input shape. The LLM decides when to call it and what to pass, e.g. startRefund("3344"). A tool call = which tool + what input.
- **Node vs tool**: you route to a node; the LLM chooses to pick up a tool.
- **Agent**: the LLM working in a loop: think, call tools, read results, decide again.

### Why LangGraph instead of a switch statement?
For one decision, a function and a switch is enough. LangGraph earns its place with loops (tool, result, decide again), managed state, pause/resume for human approval, and streaming/debugging of each step.

### What I built (shoe-bot)
- **Step 1**: graph with no LLM. understand node uses text.includes(); router + conditional edge picks checkOrder, refund or fallback. "Car on rails."
- **Step 2**: same map, but understand asks the LLM for the intent. Handles messages without keywords, even sarcasm ("my shoes still haven't shown up" went to checkOrder). Switched from Gemini to Snowflake Cortex by swapping only the llm block (ChatOpenAI + Cortex baseURL).
- **Step 3**: tools. getOrderStatus and startRefund over a fake orders database, bound with .bindTools(). Map: agent -> tools -> back to agent (a loop), ended by a shouldContinue router.

### Action items (where we are)
1. **Now**: Step 3 task: add the changeSize(orderId, newSize) tool and test it with "Can I get order 9012 in a size 11 instead?"
2. **Next**: Step 4: memory (remembers earlier messages) and human approval before risky actions like refunds.
3. **Then**: build the work showcase project (below), growing the graph step by step.
4. **Ongoing**: keep answering my LangChain / LangGraph / AI questions in between.

### Work showcase project idea (annuities, retirement)
- **Plan**: start with a **customer query router** (like shoe-bot) that sorts retirement queries such as drawdown, transfers or complaints, and drafts a reply. Then add a **policy Q&A assistant** as a tool, answering from product docs with sources.
- **Rules**: made-up data only, no real customer information. Check with the team before connecting anything internal.
- **Questions to prepare for**: business value and time saved; accuracy and avoiding made-up answers; data and security (Cortex runs inside Snowflake); compliance and human review before replies reach customers; why LangGraph instead of a simple script; testing and cost per query.
- **Difference from general assistants like Copilot**: general vs specialised (knows our products and process), chatting vs doing (routes, uses tools, drafts, pauses for approval), and control (every step defined, predictable and auditable).

### Side topics covered (voice chat, 2 Dec)
- **ML layers**: machine learning = learn patterns from examples; neural networks = one way to do ML; creating a model = training a neural network (PyTorch/TensorFlow); an LLM = a giant neural network trained on text; LangGraph only *uses* a ready-made LLM. Car analogy: ML builds the engine in the factory, LangGraph is driving the finished car.
- **Model-building words**: data (examples), feature (the clue you look at, e.g. height), label (the answer to predict, e.g. shoe size), model/weights (the recipe), loss (the taste test), optimiser (adjusts the recipe), training (repeat guess-check-adjust), evaluation (test on unseen data). Feature selection = picking clues that actually help.
- **When a tiny trained model beats an LLM**: lots of numeric data, very high volume/low cost, or data that can't go to an LLM. A fixed lookup table (e.g. postcode -> rate) should stay a lookup, not a model.
- **Am I on the right path?** Yes: LangChain/LangGraph is the main path for a React/Node developer. Training models is background knowledge.
- **AI full stack**: frontend (React/Next.js, streaming chat UI), backend (Node/Python APIs calling the LLM), AI layer (LangChain/LangGraph, prompts, tools, agents), data layer (normal DB + vector DB), ops (deploy, cost, answer-quality testing).
- **Vector database**: searches by meaning, not exact words. Text -> embedding (a list of numbers) -> stored -> question also embedded -> closest matches found. Examples: Pinecone, Chroma, pgvector.
- **RAG**: retrieval-augmented generation = find the right docs (vector DB does the finding), then give them to the LLM to answer. Open-book exam: the vector DB is the index, RAG is the habit of looking it up before answering.
- **Team project idea**: help managers/POs; first ask them "what's the most boring, repetitive part of your week?" Likely quick win: an agent that reads Jira and writes the weekly status update.

### Small gotchas
- .mjs tells Node the file uses import syntax. Alternative: "type": "module" in package.json and use .js.
- Python is more common for AI in industry; the concepts are the same in JS, so I can switch later.
