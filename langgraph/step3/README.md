## Step 3: Give the driver a phone (Tools)

Step 3 is in **step3.mjs**. Your driver now has phones. 📞

**Setup:** run `npm install zod`, put your Cortex account URL in the `baseURL` line, then run `SNOWFLAKE_PAT=your_token node step3.mjs`.

**What's new:**
- **Two tools**, `getOrderStatus` and `startRefund`, with a small fake order database behind them.
- **`.bindTools(tools)`** hands the phones to the driver.
- **The map is smaller but smarter:** just `agent` and `tools`. The road from `tools` goes **back** to `agent`, so the driver can call, read the result, and decide again. That loop is what makes it an **agent**.

Watch the 📞 lines in the output. For the first message, you should see two calls, one for 5678 and one for 9012, just like you predicted.

**Your task:** add a third tool called `changeSize(orderId, newSize)`, then test it with *"Can I get order 9012 in a size 11 instead?"*. Hint: copy `startRefund` and change its name, description and inputs. Tell me what happens!

## Run it

```bash
npm install @langchain/langgraph @langchain/core @langchain/openai zod
SNOWFLAKE_PAT=your_token node step3.mjs
```

The code is in [step3.mjs](./step3.mjs).
