import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { getToolDefinitions, runTool } from "./librarianTools.js";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
const MODEL = "gemini-3.5-flash-lite"; // check AI Studio for the current free model name

function systemPrompt(user) {
  return `You are a friendly assistant for a college library management system.
You are talking to ${user.name}, who is a ${user.role}.
Use the provided tools to answer questions about issued books, due dates and fines.
Never guess; always use a tool. If a tool returns nothing, say so honestly.
This library has no online catalog, so you cannot check how many copies of a book exist.
Amounts are in rupees. Keep answers short and clear.`;
}

export async function chat(messages, user) {
  const contents = messages.map((m) => ({
    role: m.role === "assistant" ? "model" : "user",
    parts: [{ text: m.content }],
  }));

  for (let round = 0; round < 5; round++) {
    const response = await ai.models.generateContent({
      model: MODEL,
      contents,
      config: {
        systemInstruction: systemPrompt(user),
        tools: [{ functionDeclarations: getToolDefinitions(user.role) }],
      },
    });

    const calls = response.functionCalls;
    if (!calls || calls.length === 0) return response.text;

    contents.push(response.candidates[0].content);

    const resultParts = [];
    for (const call of calls) {
      const output = await runTool(call.name, call.args || {}, user);
      resultParts.push({
        functionResponse: { name: call.name, response: { result: output } },
      });
    }
    contents.push({ role: "user", parts: resultParts });
  }

  return "Sorry, I couldn't complete that request. Please try again.";
}