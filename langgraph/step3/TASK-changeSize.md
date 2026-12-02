# Step 3 task: add the changeSize tool 🔧

Copy the `startRefund` tool in `step3.mjs` and change three things:

1. **Name**: `changeSize`
2. **Description**: tell the driver what it's for, e.g. "Change the shoe size on an existing order."
3. **Inputs**: `orderId` and `newSize`, each with a `.describe()`.

Then do two more small things:

- Add it to the list: `const tools = [getOrderStatus, startRefund, changeSize];`
- Add a test message: `"Can I get order 9012 in a size 11 instead?"`

When you run it, look for this 📞 line:

```
📞 TOOL CALL: changeSize("9012", "11")
```
